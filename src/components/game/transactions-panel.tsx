import { type EconomyResult } from "@/features/economy/economy.functions";
import { Clock } from "lucide-react";

export function TransactionsPanel({ result }: { result: EconomyResult | null }) {
  if (!result || result.kind !== "transactions") {
    return null;
  }

  return (
    <section className="transactions-panel" aria-label="Transações">
      <div className="transactions-header">
        <Clock size={18} aria-hidden="true" />
        <div>
          <span className="section-label">Transações recentes</span>
          <h2 className="transactions-count">{result.transactions.length}</h2>
        </div>
      </div>

      {result.transactions.length === 0 ? (
        <p className="transactions-empty">Nenhuma transação registrada ainda.</p>
      ) : (
        <ul className="transactions-list">
          {result.transactions.map((tx) => (
            <li key={tx.id} className="transaction-item">
              <div className="transaction-info">
                <span className="transaction-kind">{tx.kind}</span>
                <span className="transaction-direction">
                  {tx.from === null ? "Recebido" : "Enviado"}
                </span>
                <span className="transaction-amount">{tx.amount} moedas</span>
              </div>
              <time className="transaction-time" dateTime={tx.created_at}>
                {new Date(tx.created_at).toLocaleString("pt-BR", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
