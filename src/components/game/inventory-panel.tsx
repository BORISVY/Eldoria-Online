import { type EconomyResult } from "@/features/economy/economy.functions";
import { Package } from "lucide-react";

export function InventoryPanel({ result }: { result: EconomyResult | null }) {
  if (!result || result.kind !== "inventory") {
    return null;
  }

  return (
    <section className="inventory-panel" aria-label="Inventário">
      <div className="inventory-header">
        <Package size={18} aria-hidden="true" />
        <div>
          <span className="section-label">Inventário</span>
          <h2 className="inventory-count">{result.items.length} item(ns)</h2>
        </div>
      </div>

      {result.items.length === 0 ? (
        <p className="inventory-empty">Seu inventário está vazio.</p>
      ) : (
        <ul className="inventory-list">
          {result.items.map((entry) => (
            <li key={entry.item.id} className="inventory-item">
              <div className="inventory-item-info">
                <span className="inventory-item-name">{entry.item.name}</span>
                <span className="inventory-item-kind">{entry.item.kind}</span>
                <span className="inventory-item-value">{entry.item.value} moedas</span>
              </div>
              <div className="inventory-item-meta">
                <span className="inventory-item-qty">x{entry.quantity}</span>
                {entry.equipped && <span className="inventory-item-equipped">Equipado</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
