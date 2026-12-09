import { z } from "zod";

export const getRoomStateSchema = z.object({
  character_id: z.string().uuid(),
  limit: z.number().int().min(1).max(100).optional(),
});

export const moveRoomTokenSchema = z.object({
  character_id: z.string().uuid(),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
});
