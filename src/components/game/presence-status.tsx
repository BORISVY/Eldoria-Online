import { User, Clock, MapPin, Shield } from "lucide-react";

type PresenceStatusProps = {
  characterName: string;
  locationName: string | null;
  status: string;
  inCombat: boolean;
};

export function PresenceStatus({
  characterName,
  locationName,
  status,
  inCombat,
}: PresenceStatusProps) {
  const statusLabels: Record<string, string> = {
    online: "Online",
    idle: "Ausente",
    offline: "Offline",
    in_combat: "Em combate",
  };

  return (
    <section className="presence-status" aria-label="Status de presença">
      <div className="presence-header">
        <User size={18} aria-hidden="true" />
        <div>
          <span className="section-label">Presença</span>
          <h2 className="presence-name">{characterName}</h2>
        </div>
      </div>

      <div className="presence-detail">
        <span className="presence-label">Status</span>
        <span className={`presence-value status-${status}`}>{statusLabels[status] ?? status}</span>
      </div>

      <div className="presence-detail">
        <span className="presence-label">Local</span>
        <span className="presence-value">{locationName ?? "Não registrado"}</span>
      </div>

      <div className="presence-detail">
        <span className="presence-label">Combate</span>
        <span className={`presence-value ${inCombat ? "status-in_combat" : "status-offline"}`}>
          {inCombat ? "Sim" : "Não"}
        </span>
      </div>
    </section>
  );
}
