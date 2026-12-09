// HUD paper-doll de equipamentos inspirado em inventários clássicos de RPG:
// retrato no topo, slots ao redor do corpo, grade de inventário abaixo com
// ícones, peso/capacidade e moedas reais. Equipar/desequipar passa pela RPC
// validada no backend (SQL 0014); antes dela, o painel é prévia honesta.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Coins, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { equipItem, unequipItem } from "@/features/equipment/equipment.functions";
import { equipmentQuery } from "@/features/equipment/queries";
import {
  EQUIPMENT_SLOTS,
  SLOT_GLYPHS,
  SLOT_LABELS,
  formatWeight,
  itemGlyph,
  type EquipmentSlot,
} from "@/features/equipment/rules";
import { portraits } from "./art";

const LEFT_SLOTS: EquipmentSlot[] = ["head", "chest", "legs", "feet", "cape"];
const RIGHT_SLOTS: EquipmentSlot[] = ["main_hand", "off_hand", "ring", "mount", "bag"];

export function EquipmentPanel({ characterId }: { characterId: string }) {
  const queryClient = useQueryClient();
  const equip = useServerFn(equipItem);
  const unequip = useServerFn(unequipItem);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [sortByName, setSortByName] = useState(true);

  const query = useQuery(equipmentQuery(characterId));
  const state = query.data?.ok ? query.data.state : null;
  const error =
    query.data && !query.data.ok
      ? query.data.reason
      : query.isError
        ? "Não foi possível carregar os equipamentos."
        : "";

  const items = useMemo(() => {
    const list = [...(state?.items ?? [])];
    return sortByName
      ? list.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      : list.sort((a, b) => b.value - a.value);
  }, [state?.items, sortByName]);

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["equipment", characterId] });
  }

  async function handleEquip(itemId: string, name: string) {
    setBusy(itemId);
    setMessage("");
    try {
      const result = await equip({ data: { character_id: characterId, item_id: itemId } });
      setMessage(result.ok ? `${name} equipado.` : result.reason);
      if (result.ok) await refresh();
    } catch {
      setMessage("Não foi possível equipar o item.");
    } finally {
      setBusy(null);
    }
  }

  async function handleUnequip(slot: EquipmentSlot) {
    setBusy(slot);
    setMessage("");
    try {
      const result = await unequip({ data: { character_id: characterId, slot } });
      setMessage(result.ok ? `Slot ${SLOT_LABELS[slot]} liberado.` : result.reason);
      if (result.ok) await refresh();
    } catch {
      setMessage("Não foi possível desequipar o item.");
    } finally {
      setBusy(null);
    }
  }

  if (!state) {
    return <p className="form-status">{error || "Carregando equipamentos…"}</p>;
  }

  const equippedBySlot = new Map(
    state.items
      .filter((item) => item.equipped && item.equipped_slot)
      .map((item) => [item.equipped_slot as EquipmentSlot, item]),
  );
  const portrait = portraits[state.character.class_id];
  const weightPercent = Math.min(
    100,
    state.capacity_kg > 0 ? (state.total_weight_kg / state.capacity_kg) * 100 : 0,
  );

  function slotCell(slot: EquipmentSlot) {
    const item = equippedBySlot.get(slot);
    return (
      <div key={slot} className="doll-slot" data-filled={item ? true : undefined}>
        <span className="doll-slot-glyph" aria-hidden="true">
          {item ? itemGlyph(item.kind, slot) : SLOT_GLYPHS[slot]}
        </span>
        <span className="doll-slot-label">{SLOT_LABELS[slot]}</span>
        <span className="doll-slot-item">{item ? item.name : "vazio"}</span>
        {item && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy === slot}
            onClick={() => void handleUnequip(slot)}
          >
            Desequipar
          </Button>
        )}
      </div>
    );
  }

  return (
    <section aria-label="Equipamentos e inventário">
      {state.degraded && state.degraded_reason && (
        <p className="form-status" role="status">
          {state.degraded_reason}
        </p>
      )}
      {message && (
        <p className="form-status" role="status">
          {message}
        </p>
      )}
      <div className="doll">
        <div className="doll-column">{LEFT_SLOTS.map(slotCell)}</div>
        <div className="doll-center">
          <div className="doll-portrait">
            {portrait ? (
              <img src={portrait} alt={`Retrato de ${state.character.name}`} />
            ) : (
              <span aria-hidden="true">{state.character.name.slice(0, 1)}</span>
            )}
          </div>
          <strong>{state.character.name}</strong>
          <span>
            {state.character.race} · nível {state.character.level}
          </span>
          <span className="doll-coins">
            <Coins size={15} aria-hidden="true" /> {state.coins} moedas
          </span>
          <span className="doll-weight">
            <Scale size={15} aria-hidden="true" /> {formatWeight(state.total_weight_kg)} de{" "}
            {formatWeight(state.capacity_kg)}
          </span>
          <div
            className="doll-weight-bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={state.capacity_kg}
            aria-valuenow={Math.round(state.total_weight_kg)}
            aria-label="Peso carregado"
          >
            <span style={{ width: `${weightPercent}%` }} />
          </div>
        </div>
        <div className="doll-column">{RIGHT_SLOTS.map(slotCell)}</div>
      </div>

      <div className="doll-grid-head">
        <h3>Inventário</h3>
        <div>
          <Button size="sm" variant="outline" onClick={() => setSortByName((value) => !value)}>
            Classificar: {sortByName ? "nome" : "valor"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => void refresh()}>
            Atualizar
          </Button>
        </div>
      </div>
      {items.length === 0 ? (
        <p className="form-status">
          Mochila vazia. Compre suprimentos com a Mira na Praça do Juramento (aba Economia).
        </p>
      ) : (
        <ul className="doll-grid">
          {items.map((item) => (
            <li key={item.inventory_id} className="doll-cell" title={item.description}>
              <span className="doll-cell-glyph" aria-hidden="true">
                {itemGlyph(item.kind, item.equipment_slot)}
              </span>
              <strong>{item.name}</strong>
              <span>
                ×{item.quantity} · {formatWeight(item.weight)} · {item.value} moedas
              </span>
              {item.equipment_slot && (
                <span>
                  Slot: {SLOT_LABELS[item.equipment_slot as EquipmentSlot] ?? item.equipment_slot}
                </span>
              )}
              {item.equipped ? (
                <span className="doll-equipped">Equipado</span>
              ) : item.equipment_slot ? (
                <Button
                  size="sm"
                  disabled={busy === item.item_id}
                  onClick={() => void handleEquip(item.item_id, item.name)}
                >
                  Equipar
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <p className="room-map-origin">
        Slots disponíveis: {EQUIPMENT_SLOTS.map((slot) => SLOT_LABELS[slot]).join(", ")}.
        Equipamento é visual/organizacional nesta fase e não altera dano ou defesa.
      </p>
    </section>
  );
}
