// Validação de entradas da economia expandida (Fase 07).
import { z } from "zod";

export const claimCombatRewardSchema = z.object({
  reward_id: z.string().uuid("Recompensa inválida."),
  character_id: z.string().uuid("Personagem inválido."),
});

export type ClaimCombatRewardInput = z.infer<typeof claimCombatRewardSchema>;

export const purchaseFromVendorSchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
  vendor_item_id: z.string().uuid("Item do vendedor inválido."),
  quantity: z.number().int().positive("Quantidade inválida.").max(100, "Quantidade muito grande."),
});

export type PurchaseFromVendorInput = z.infer<typeof purchaseFromVendorSchema>;
