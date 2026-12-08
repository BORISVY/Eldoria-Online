// Validação de entradas da Economia (Fase 05).
import { z } from "zod";

export const itemKinds = [
  "arma",
  "armadura",
  "poção",
  "comida",
  "material",
  "joia",
  "chave",
  "livro",
  "outro",
] as const;

export const transactionKinds = [
  "pagamento",
  "doação",
  "compra",
  "venda",
  "recompensa",
  "multa",
] as const;

export const transferSchema = z.object({
  from_character_id: z.string().uuid("Personagem de origem inválido."),
  to_character_id: z.string().uuid("Personagem de destino inválido."),
  amount: z.number().int().positive("Quantia inválida.").max(10_000_000, "Quantia muito grande."),
});

export type TransferInput = z.infer<typeof transferSchema>;

export const addCoinsSchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
  amount: z.number().int().positive("Quantia inválida.").max(10_000_000, "Quantia muito grande."),
});

export type AddCoinsInput = z.infer<typeof addCoinsSchema>;
