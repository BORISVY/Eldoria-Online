import { z } from "zod";

const characterId = z.string().uuid();

export const getSocialStateSchema = z.object({ character_id: characterId });

export const searchCharactersSchema = z.object({
  character_id: characterId,
  query: z.string().trim().min(2).max(60),
});

export const targetCharacterSchema = z.object({
  character_id: characterId,
  target_character_id: characterId,
});

export const respondFriendshipSchema = z.object({
  character_id: characterId,
  friendship_id: z.string().uuid(),
  accept: z.boolean(),
});

export const removeFriendshipSchema = z.object({
  character_id: characterId,
  friendship_id: z.string().uuid(),
});

export const createGuildSchema = z.object({
  character_id: characterId,
  name: z.string().trim().min(3).max(40),
  tag: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{2,5}$/, "A tag deve ter de 2 a 5 letras ou números"),
  description: z.string().trim().max(500).optional(),
});

export const respondGuildInviteSchema = z.object({
  character_id: characterId,
  invite_id: z.string().uuid(),
  accept: z.boolean(),
});

export const leaveGuildSchema = z.object({ character_id: characterId });

export const transferLeadershipSchema = z.object({
  character_id: characterId,
  new_leader_character_id: characterId,
});

export const setGuildRoleSchema = z.object({
  character_id: characterId,
  target_character_id: characterId,
  role: z.enum(["officer", "member"]),
});

export const createTradeSchema = z.object({
  character_id: characterId,
  target_character_id: characterId,
  from_coins: z.number().int().min(0).max(1_000_000_000),
  to_coins: z.number().int().min(0).max(1_000_000_000),
  items: z
    .array(
      z.object({
        side: z.enum(["from", "to"]),
        item_id: z.string().min(1).max(120),
        quantity: z.number().int().min(1).max(999),
      }),
    )
    .max(20),
  message: z.string().trim().max(300).optional(),
});

export const respondTradeSchema = z.object({
  character_id: characterId,
  offer_id: z.string().uuid(),
  accept: z.boolean(),
});

export const cancelTradeSchema = z.object({
  character_id: characterId,
  offer_id: z.string().uuid(),
});
