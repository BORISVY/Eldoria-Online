import { MapPin, Shield, User, Users } from "lucide-react";
import type { PresentCharacter, PresenceStatus as Status } from "@/features/presence/database";
import { classInfo } from "@/features/characters/schema";

const statusLabels: Record<Status, string> = {
  online: "Online",
  idle: "Ausente",
  offline: "Offline",
  in_combat: "Em combate",
};

type PresenceStatusProps = {
  characterName: string;
  locationName: string;
  status: Status;
  present: PresentCharacter[];
};

function className(classId: string): string {
  return classInfo.find((entry) => entry.id === classId)?.name ?? classId;
}

export function PresenceStatus({
  characterName,
  locationName,
  status,
  present,
}: PresenceStatusProps) {
  const inCombat = status === "in_combat";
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
        <span className={`presence-value status-${status}`}>{statusLabels[status]}</span>
      </div>

      <div className="presence-detail">
        <span className="presence-label">
          <MapPin size={14} aria-hidden="true" /> Local
        </span>
        <span className="presence-value">{locationName}</span>
      </div>

      <div className="presence-detail">
        <span className="presence-label">
          <Shield size={14} aria-hidden="true" /> Combate
        </span>
        <span className={`presence-value ${inCombat ? "status-in_combat" : "status-offline"}`}>
          {inCombat ? "Sim" : "Não"}
        </span>
      </div>

      <div className="presence-present">
        <h3>
          <Users size={16} aria-hidden="true" /> Presentes neste local ({present.length})
        </h3>
        {present.length === 0 ? (
          <p className="chat-empty">Ninguém presente agora.</p>
        ) : (
          <ul className="presence-list">
            {present.map((entry) => (
              <li key={entry.character_id} className="presence-list-item">
                <span>
                  <strong>
                    {entry.character_name}
                    {entry.is_self ? " (você)" : ""}
                  </strong>
                  <small>
                    {className(entry.class_id)} · nível {entry.level}
                  </small>
                </span>
                <span className={`presence-value status-${entry.status}`}>
                  {statusLabels[entry.status]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
