// Server functions para execução de comandos de texto (Fase 03 — Comandos).
// Toda validação de estado e escrita no banco acontece aqui, nunca no cliente.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { worldClient } from "@/features/world/database";
import { movementSchema } from "@/features/world/schema";
import { moveCharacter } from "@/features/world/world.functions";
import { commandSchema, normalize, parseCommand } from "./parser";
import { authorizeExamine, authorizeTravel } from "./rules";

export type CommandResult =
  | { ok: true; kind: "travel"; message: string; location: string }
  | { ok: true; kind: "look"; description: string; location: string; exits: string[] }
  | { ok: true; kind: "examine"; description: string; location: string }
  | { ok: true; kind: "status"; character: string; location: string; level: number }
  | { ok: true; kind: "help"; commands: string[] }
  | { ok: false; kind: "unknown"; reason: string };

export const executeCommand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(commandSchema)
  .handler(async ({ data, context }) => {
    const world = worldClient(context.supabase);
    const command = parseCommand(data.command);

    if (command.kind === "unknown") {
      return { ok: false, kind: "unknown", reason: command.reason };
    }

    const characterId = data.character_id;

    const [character, positions, locations, connections] = await Promise.all([
      context.supabase
        .from("characters")
        .select("id,name,level")
        .eq("id", characterId)
        .eq("owner_id", context.userId)
        .single(),
      world.from("character_locations").select("*").eq("character_id", characterId),
      world.from("locations").select("*"),
      world.from("location_connections").select("*"),
    ]);

    if (character.error || !character.data) {
      return {
        ok: false,
        kind: "unknown",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }

    const characterRow = character.data as { id: string; name: string; level: number };
    const currentPosition = positions.data?.[0];
    const currentLocationId = currentPosition?.location_id ?? null;
    const currentLocation = locations.data?.find((l) => l.id === currentLocationId);
    const routes = (connections.data ?? []) as Array<{
      from_id: string;
      to_id: string;
      travel_minutes: number;
      requires_level: number;
    }>;

    if (command.kind === "status") {
      const locationName = currentLocation?.name ?? "sem posição registrada";
      return {
        ok: true,
        kind: "status",
        character: characterRow.name,
        location: locationName,
        level: characterRow.level,
      };
    }

    if (command.kind === "look") {
      if (!currentLocationId || !currentLocation) {
        return {
          ok: true,
          kind: "look",
          description: "Você ainda não tem posição no mundo.",
          location: "—",
          exits: [],
        };
      }
      const exits = exitsFromWorld(routes, currentLocationId);
      const exitList = exits.map((e) => {
        const target = locations.data?.find((l) => l.id === e.location_id);
        return `— ${target?.name ?? e.location_id} (${e.travel_minutes} min, nível ${e.requires_level})`;
      });
      return {
        ok: true,
        kind: "look",
        description: currentLocation.description,
        location: currentLocation.name,
        exits: exitList,
      };
    }

    if (command.kind === "examine") {
      const target = locations.data?.find((l) => normalize(l.name) === normalize(command.target));
      const authorized = authorizeExamine({ targetExists: Boolean(target) });
      if (!authorized.ok) {
        return { ok: false, kind: "unknown", reason: authorized.reason };
      }
      return {
        ok: true,
        kind: "examine",
        description: target!.description,
        location: target!.name,
      };
    }

    if (command.kind === "help") {
      return {
        ok: true,
        kind: "help",
        commands: [
          "viajar <destino> — move seu personagem para um local vizinho",
          "olhar — descreve onde você está e lista os caminhos",
          "examinar <alvo> — descreve um local do mundo",
          "status — mostra onde seu personagem está e seu nível",
          "ajuda — mostra esta lista",
        ],
      };
    }

    if (command.kind === "travel") {
      if (!currentLocationId) {
        return {
          ok: false,
          kind: "unknown",
          reason: "Seu personagem não tem posição no mundo ainda.",
        };
      }

      const target = locations.data?.find((l) => normalize(l.name) === normalize(command.target));
      if (!target) {
        return {
          ok: false,
          kind: "unknown",
          reason: "Não encontrei esse destino no mapa de Eldoria.",
        };
      }

      const route = routes.find(
        (r) =>
          (r.from_id === currentLocationId && r.to_id === target.id) ||
          (r.from_id === target.id && r.to_id === currentLocationId),
      );
      const adjacent = Boolean(route);
      const sameLocation = target.id === currentLocationId;

      const authorized = authorizeTravel({
        characterLevel: characterRow.level,
        targetLevel: route?.requires_level ?? 0,
        adjacent,
        sameLocation,
      });
      if (!authorized.ok) {
        return { ok: false, kind: "unknown", reason: authorized.reason };
      }

      try {
        await moveCharacter({
          data: { character_id: characterId, location_id: target.id },
        });
      } catch (error) {
        return {
          ok: false,
          kind: "unknown",
          reason: error instanceof Error ? error.message : "Não foi possível concluir a viagem.",
        };
      }

      return {
        ok: true,
        kind: "travel",
        message: `Viagem concluída. ${characterRow.name} chegou a ${target.name}.`,
        location: target.name,
      };
    }

    return { ok: false, kind: "unknown", reason: "Comando não reconhecido." };
  });

function exitsFromWorld(
  routes: Array<{ from_id: string; to_id: string; travel_minutes: number; requires_level: number }>,
  locationId: string,
): Array<{ location_id: string; travel_minutes: number; requires_level: number }> {
  const exits: Array<{ location_id: string; travel_minutes: number; requires_level: number }> = [];
  for (const route of routes) {
    if (route.from_id === locationId) {
      exits.push({
        location_id: route.to_id,
        travel_minutes: route.travel_minutes,
        requires_level: route.requires_level,
      });
    } else if (route.to_id === locationId) {
      exits.push({
        location_id: route.from_id,
        travel_minutes: route.travel_minutes,
        requires_level: route.requires_level,
      });
    }
  }
  return exits;
}
