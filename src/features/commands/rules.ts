// Regras de autorização para comandos (Fase 03 — Comandos).
// Nada aqui toca o banco: apenas valida se uma ação é permitida dado o estado atual.

export type TravelAuthorization = {
  characterLevel: number;
  targetLevel: number;
  adjacent: boolean;
  sameLocation: boolean;
};

export function authorizeTravel({
  characterLevel,
  targetLevel,
  adjacent,
  sameLocation,
}: TravelAuthorization): { ok: true } | { ok: false; reason: string } {
  if (sameLocation) {
    return { ok: false, reason: "Você já está nesse local." };
  }
  if (!adjacent) {
    return { ok: false, reason: "Não existe caminho direto até esse destino." };
  }
  if (characterLevel < targetLevel) {
    return { ok: false, reason: `É preciso nível ${targetLevel} para percorrer essa rota.` };
  }
  return { ok: true };
}

export type ExamineAuthorization = { targetExists: boolean };

export function authorizeExamine({
  targetExists,
}: ExamineAuthorization): { ok: true } | { ok: false; reason: string } {
  if (!targetExists) {
    return { ok: false, reason: "Não encontrei esse alvo em Eldoria." };
  }
  return { ok: true };
}
