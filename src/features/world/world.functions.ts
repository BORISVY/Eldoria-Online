import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { worldClient } from "./database";
import type { CharacterLocation, TravelEntry } from "./database";
import { movementSchema } from "./schema";
import type { WorldRoute } from "./rules";

export const getWorldMap = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const world = worldClient(context.supabase);

    const [continents, regions, locations, connections, population, party] = await Promise.all([
      world.from("continents").select("*").order("name"),
      world.from("regions").select("*").order("danger_level").order("name"),
      world.from("locations").select("*").order("name"),
      world.from("location_connections").select("*"),
      world.rpc("world_population", {}),
      context.supabase
        .from("characters")
        .select("id,name,race,class_id,appearance,level")
        .eq("owner_id", context.userId)
        .order("created_at"),
    ]);

    if (
      continents.error ||
      regions.error ||
      locations.error ||
      connections.error ||
      population.error ||
      party.error
    ) {
      throw new Error("Não foi possível carregar o mapa de Eldoria.");
    }

    const characterIds = (party.data ?? []).map((character) => character.id);
    let positions: CharacterLocation[] = [];
    let travels: TravelEntry[] = [];

    if (characterIds.length > 0) {
      const [positionRows, travelRows] = await Promise.all([
        world.from("character_locations").select("*").in("character_id", characterIds),
        world
          .from("character_travel_log")
          .select("*")
          .in("character_id", characterIds)
          .order("travelled_at", { ascending: false })
          .limit(12),
      ]);

      if (positionRows.error || travelRows.error) {
        throw new Error("Não foi possível carregar a posição dos seus personagens.");
      }

      positions = positionRows.data ?? [];
      travels = travelRows.data ?? [];
    }

    return {
      continents: continents.data ?? [],
      regions: regions.data ?? [],
      locations: locations.data ?? [],
      connections: (connections.data ?? []) as WorldRoute[],
      population: population.data ?? [],
      characters: party.data ?? [],
      positions,
      travels,
    };
  });

export const moveCharacter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(movementSchema)
  .handler(async ({ data, context }) => {
    const world = worldClient(context.supabase);
    const result = await world.rpc("move_character", {
      p_character_id: data.character_id,
      p_location_id: data.location_id,
    });

    if (result.error) {
      const message = result.error.message;
      if (message.includes("já está")) throw new Error("Você já está nesse local.");
      if (message.includes("caminho"))
        throw new Error("Não existe caminho direto até esse destino.");
      if (message.includes("Nível")) {
        const level = /Nível (\d+)/.exec(message)?.[1];
        throw new Error(
          level
            ? `É preciso nível ${level} para percorrer essa rota.`
            : "Seu nível ainda não permite essa rota.",
        );
      }
      if (message.includes("indisponível"))
        throw new Error("Este personagem não está disponível na sua conta.");
      if (message.includes("Destino")) throw new Error("Destino desconhecido no mapa de Eldoria.");
      throw new Error("Não foi possível concluir a viagem. Tente novamente.");
    }

    return result.data;
  });
