import { z } from "zod";
import { EQUIPMENT_SLOTS } from "./rules";

export const getEquipmentSchema = z.object({
  character_id: z.string().uuid(),
});

export const equipItemSchema = z.object({
  character_id: z.string().uuid(),
  item_id: z.string().min(1).max(120),
});

export const unequipItemSchema = z.object({
  character_id: z.string().uuid(),
  slot: z.enum(EQUIPMENT_SLOTS),
});
