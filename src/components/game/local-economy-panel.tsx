import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Coins, Store, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  claimCombatReward,
  purchaseFromVendor,
  type LocalEconomyResult,
  type LocalShopItem,
} from "@/features/economy_expanded/economy_expanded.functions";
import { localEconomyQuery } from "@/features/economy_expanded/queries";
import { hasSufficientStock, purchaseTotal } from "@/features/economy_expanded/rules";

function ShopItemRow({
  characterId,
  balance,
  item,
  onDone,
}: {
  characterId: string;
  balance: number;
  item: LocalShopItem;
  onDone: (message: string) => void;
}) {
  const [quantity, setQuantity] = useState(1);
  const total = purchaseTotal(item.price, quantity);
  const canBuy =
    Number.isInteger(quantity) &&
    quantity >= 1 &&
    quantity <= 100 &&
    hasSufficientStock(item.stock, quantity) &&
    balance >= total;

  const purchase = useMutation({
    mutationFn: () =>
      purchaseFromVendor({
        data: { character_id: characterId, vendor_item_id: item.id, quantity },
      }),
    onSuccess: (result) => {
      onDone(
        result.ok
          ? `${quantity}× ${item.name} comprado. Novo saldo: ${result.wallet.amount} moedas.`
          : result.reason,
      );
    },
    onError: () => onDone("Não foi possível concluir a compra."),
  });

  return (
    <li className="shop-item">
      <div className="shop-item-info">
        <span className="shop-item-name">{item.name}</span>
        <span className="shop-item-description">{item.description}</span>
        <span className="shop-item-meta">
          {item.price} moedas ·{" "}
          {item.stock === -1 ? "estoque ilimitado" : `${item.stock} em estoque`}
        </span>
      </div>
      <div className="shop-item-actions">
        <label>
          <span className="sr-only">Quantidade de {item.name}</span>
          <Input
            type="number"
            min={1}
            max={100}
            value={quantity}
            onChange={(event) => setQuantity(Number(event.target.value))}
            aria-label={`Quantidade de ${item.name}`}
          />
        </label>
        <Button
          type="button"
          size="sm"
          disabled={!canBuy || purchase.isPending}
          onClick={() => purchase.mutate()}
        >
          {purchase.isPending ? "Comprando…" : `Comprar · ${total}`}
        </Button>
      </div>
    </li>
  );
}

export function LocalEconomyPanel({ characterId }: { characterId: string }) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const local = useQuery(localEconomyQuery(characterId));

  const refreshEconomy = async (nextMessage: string) => {
    setMessage(nextMessage);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["local-economy", characterId] }),
      queryClient.invalidateQueries({ queryKey: ["wallet", characterId] }),
      queryClient.invalidateQueries({ queryKey: ["inventory", characterId] }),
      queryClient.invalidateQueries({ queryKey: ["transactions", characterId] }),
      queryClient.invalidateQueries({ queryKey: ["combat-rewards", characterId] }),
    ]);
  };

  const claim = useMutation({
    mutationFn: (rewardId: string) =>
      claimCombatReward({ data: { reward_id: rewardId, character_id: characterId } }),
    onSuccess: (result) => {
      void refreshEconomy(
        result.ok
          ? `Recompensa resgatada: ${result.reward.coins} moedas${result.reward.item_id ? " e 1 item" : ""}.`
          : result.reason,
      );
    },
    onError: () => setMessage("Não foi possível resgatar a recompensa."),
  });

  if (local.isLoading) {
    return (
      <section className="shop-panel" aria-label="Loja local e recompensas">
        <p className="form-status">Carregando loja do local atual…</p>
      </section>
    );
  }

  const result: LocalEconomyResult | undefined = local.data;
  if (!result || !result.ok) {
    return (
      <section className="shop-panel" aria-label="Loja local e recompensas">
        <div className="shop-header">
          <Store size={18} aria-hidden="true" />
          <div>
            <span className="section-label">Loja local</span>
            <h2>Comércio indisponível</h2>
          </div>
        </div>
        <p className="form-status">
          {result?.reason ?? "Não foi possível carregar a loja local. Verifique o SQL 0009."}
        </p>
        <Button type="button" size="sm" variant="outline" onClick={() => void local.refetch()}>
          Tentar novamente
        </Button>
      </section>
    );
  }

  const { economy } = result;
  return (
    <>
      <section className="shop-panel" aria-label="Loja local">
        <div className="shop-header">
          <Store size={18} aria-hidden="true" />
          <div>
            <span className="section-label">Loja · {economy.location.name}</span>
            <h2>Vendedores neste local</h2>
          </div>
        </div>
        <p className="shop-balance">
          <Coins size={15} aria-hidden="true" /> Saldo de {economy.character.name}:{" "}
          <strong>{economy.balance} moedas</strong>
        </p>
        {message ? <p className="form-status">{message}</p> : null}
        {economy.vendors.length === 0 ? (
          <p className="form-status">
            Não há vendedor em {economy.location.name}. A loja inicial fica na Praça do Juramento.
          </p>
        ) : (
          economy.vendors.map((vendor) => (
            <div key={vendor.id} className="shop-vendor">
              <h3>{vendor.name}</h3>
              <p>{vendor.description}</p>
              <ul className="shop-list">
                {vendor.items.map((item) => (
                  <ShopItemRow
                    key={item.id}
                    characterId={characterId}
                    balance={economy.balance}
                    item={item}
                    onDone={(nextMessage) => void refreshEconomy(nextMessage)}
                  />
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      <section className="rewards-panel" aria-label="Recompensas de combate pendentes">
        <div className="shop-header">
          <Trophy size={18} aria-hidden="true" />
          <div>
            <span className="section-label">Combate</span>
            <h2>Recompensas pendentes</h2>
          </div>
        </div>
        {economy.pending_rewards.length === 0 ? (
          <p className="form-status">
            Nenhuma recompensa pendente. Vitória por morte gera recompensa; fuga não gera.
          </p>
        ) : (
          <ul className="shop-list">
            {economy.pending_rewards.map((reward) => (
              <li key={reward.id} className="shop-item">
                <div className="shop-item-info">
                  <span className="shop-item-name">{reward.coins} moedas</span>
                  <span className="shop-item-meta">
                    {reward.item_name ? `+ 1× ${reward.item_name}` : "Somente moedas"} ·{" "}
                    {new Date(reward.created_at).toLocaleString("pt-BR")}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={claim.isPending}
                  onClick={() => claim.mutate(reward.id)}
                >
                  {claim.isPending ? "Resgatando…" : "Resgatar"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
