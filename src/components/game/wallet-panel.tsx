import { type EconomyResult } from "@/features/economy/economy.functions";
import { Coins } from "lucide-react";

export function WalletPanel({ result }: { result: EconomyResult | null }) {
  if (!result || result.kind !== "wallet") {
    return null;
  }

  return (
    <section className="wallet-panel" aria-label="Carteira">
      <div className="wallet-header">
        <Coins size={18} aria-hidden="true" />
        <div>
          <span className="section-label">Carteira</span>
          <h2 className="wallet-amount">{result.amount} moedas</h2>
        </div>
      </div>
      <p className="wallet-hint">Seu saldo está registrado na carteira do personagem.</p>
    </section>
  );
}
