// Tipos do paper-doll (docs/sql/0014_eldoria_equipamentos_visuais.sql).
// Antes do SQL 0014, o servidor monta o estado a partir do inventário
// legado (degraded=true): HUD visível, equipar aguardando o SQL.

export type EquipmentItem = {
  inventory_id: string;
  item_id: string;
  name: string;
  description: string;
  kind: string;
  value: number;
  weight: number;
  equipment_slot: string | null;
  quantity: number;
  equipped: boolean;
  equipped_slot: string | null;
};

export type EquipmentState = {
  character: {
    id: string;
    name: string;
    level: number;
    class_id: string;
    race: string;
    appearance: string | null;
  };
  coins: number;
  capacity_kg: number;
  total_weight_kg: number;
  items: EquipmentItem[];
  degraded: boolean;
  degraded_reason?: string;
};
