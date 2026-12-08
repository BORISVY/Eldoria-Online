import { callRpc } from "@/integrations/rpc";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { characterSchema, profileSchema } from "./schema";

export const getCharacters = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [characters, profile, settings, attributes] = await Promise.all([
      context.supabase
        .from("characters")
        .select("*")
        .eq("owner_id", context.userId)
        .order("created_at"),
      context.supabase.from("profiles").select("*").eq("id", context.userId).single(),
      context.supabase.from("game_settings").select("value").eq("key", "character_limit").single(),
      // Antes do SQL 0010 a tabela pode não existir: a ficha mostra aviso em
      // vez de quebrar a lista de personagens.
      context.supabase.from("character_attributes").select("*"),
    ]);
    if (characters.error || profile.error || settings.error) {
      throw new Error("Não foi possível carregar seus personagens.");
    }
    return {
      characters: characters.data,
      profile: profile.data,
      limit: settings.data.value,
      attributes: attributes.error ? [] : attributes.data,
    };
  });

export const createCharacter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(characterSchema)
  .handler(async ({ data, context }) => {
    const result = await callRpc(context.supabase, "create_character", {
      p_name: data.name,
      p_race: data.race,
      p_class_id: data.class_id,
      p_appearance: data.appearance,
      p_history: data.history,
    });
    if (result.error) {
      const message = result.error.message;
      if (message.includes("Limite")) throw new Error("Limite de personagens atingido.");
      if (message.includes("duplicate")) {
        throw new Error("Você já tem um personagem com esse nome.");
      }
      throw new Error("Não foi possível criar o personagem. Confira os dados e tente novamente.");
    }
    return result.data;
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(profileSchema)
  .handler(async ({ data, context }) => {
    const result = await context.supabase
      .from("profiles")
      .update(data)
      .eq("id", context.userId)
      .select("*")
      .single();
    if (result.error) throw new Error("Não foi possível salvar o perfil.");
    return result.data;
  });
