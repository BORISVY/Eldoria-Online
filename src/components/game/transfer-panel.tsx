import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, UserPlus } from "lucide-react";
import { transferCoins, type EconomyResult } from "@/features/economy/economy.functions";
import { transferSchema } from "@/features/economy/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type TransferPanelProps = {
  fromCharacterId: string;
  toCharacterId: string;
  fromCharacterName: string;
  toCharacterName: string;
  onSuccess?: () => void;
};

export function TransferPanel({
  fromCharacterId,
  toCharacterId,
  fromCharacterName,
  toCharacterName,
  onSuccess,
}: TransferPanelProps) {
  const transfer = useServerFn(transferCoins);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<EconomyResult | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setResult(null);
    const parsed = transferSchema.safeParse({
      from_character_id: fromCharacterId,
      to_character_id: toCharacterId,
      amount: Number(amount),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Confira os dados.");
      return;
    }
    setBusy(true);
    try {
      const r = await transfer({ data: parsed.data });
      setResult(r);
      if (r.kind === "transfer" && r.ok) {
        onSuccess?.();
      }
    } catch {
      setError("Não foi possível concluir a transferência.");
    } finally {
      setBusy(false);
    }
  }

  if (fromCharacterId === toCharacterId) {
    return (
      <section className="transfer-panel" aria-label="Transferência de moeda">
        <p className="form-status">Selecione dois personagens diferentes para transferir moeda.</p>
      </section>
    );
  }

  return (
    <section className="transfer-panel" aria-label="Transferência de moeda">
      <div className="transfer-header">
        <UserPlus size={18} aria-hidden="true" />
        <div>
          <span className="section-label">Transferir moeda</span>
          <h2>
            {fromCharacterName} → {toCharacterName}
          </h2>
        </div>
      </div>

      <form onSubmit={submit} className="transfer-form">
        <div className="form-row">
          <label>
            Quantia (moedas)
            <Input
              name="amount"
              type="number"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={busy}
            />
          </label>
        </div>
        {error && (
          <p className="form-status" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy} size="sm">
          <ArrowRight size={16} aria-hidden="true" />
          Transferir
        </Button>
      </form>

      {result && result.kind === "transfer" && (
        <p className="form-status" role="status">
          {result.message} Saldo atual: {result.fromBalance} moedas.
        </p>
      )}
    </section>
  );
}
