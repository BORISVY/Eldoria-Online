import { z } from "zod";

export const locationKinds = [
  "fortaleza",
  "vila",
  "estrada",
  "floresta",
  "ruina",
  "caverna",
  "lago",
  "acampamento",
  "porto",
  "costa",
] as const;

export const locationKindLabels: Record<string, string> = {
  fortaleza: "Fortaleza",
  vila: "Vila",
  estrada: "Estrada",
  floresta: "Floresta",
  ruina: "Ruína",
  caverna: "Caverna",
  lago: "Lago",
  acampamento: "Acampamento",
  porto: "Porto",
  costa: "Costa",
};

export const dangerLabels = ["", "Tranquilo", "Vigiado", "Perigoso", "Hostil", "Mortal"];

export const movementSchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
  location_id: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9-]+$/, "Destino inválido."),
});

export type MovementInput = z.infer<typeof movementSchema>;
