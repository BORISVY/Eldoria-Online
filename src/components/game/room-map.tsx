// Mapa estilizado da sala: cenário SVG determinístico gerado do local real
// (ou imagem de IA quando gerada, apenas como fundo) com tokens dos
// presentes por cima. Movimento livre por clique/toque/arrastar/teclado;
// a posição oficial é persistida pela RPC move_room_token.
import { useMemo, useRef } from "react";
import type { RoomPresentCharacter, RoomState } from "@/features/room/database";
import {
  clampTokenPosition,
  locationSeed,
  mapThemeForKind,
  seededRandom,
  type TokenPosition,
} from "@/features/room/rules";
import { portraits } from "./art";

type RoomMapProps = {
  location: RoomState["location"];
  present: RoomPresentCharacter[];
  selfPosition: TokenPosition;
  backgroundImage?: string | null;
  backgroundLabel: string;
  onPreview: (position: TokenPosition) => void;
  onCommit: (position: TokenPosition) => void;
};

function decorations(seed: number, kind: string) {
  const random = seededRandom(seed);
  return Array.from({ length: 52 }, (_, index) => ({
    id: index,
    x: 3 + random() * 94,
    y: 6 + random() * 88,
    size: 1.2 + random() * 3.4,
    opacity: 0.25 + random() * 0.55,
    kind,
  }));
}

export function RoomMap({
  location,
  present,
  selfPosition,
  backgroundImage,
  backgroundLabel,
  onPreview,
  onCommit,
}: RoomMapProps) {
  const theme = mapThemeForKind(location.kind);
  const items = useMemo(
    () => decorations(locationSeed(location.id, location.name), theme.decoration),
    [location.id, location.name, theme.decoration],
  );
  const frameRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  function positionFromEvent(event: React.PointerEvent): TokenPosition | null {
    const frame = frameRef.current;
    if (!frame) return null;
    const rect = frame.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return clampTokenPosition({
      x: ((event.clientX - rect.left) / rect.width) * 100,
      y: ((event.clientY - rect.top) / rect.height) * 100,
    });
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    const step = event.shiftKey ? 6 : 2;
    const moves: Record<string, TokenPosition> = {
      ArrowLeft: { x: selfPosition.x - step, y: selfPosition.y },
      ArrowRight: { x: selfPosition.x + step, y: selfPosition.y },
      ArrowUp: { x: selfPosition.x, y: selfPosition.y - step },
      ArrowDown: { x: selfPosition.x, y: selfPosition.y + step },
    };
    const next = moves[event.key];
    if (!next) return;
    event.preventDefault();
    const clamped = clampTokenPosition(next);
    onPreview(clamped);
    onCommit(clamped);
  }

  return (
    <div className="room-map-wrap">
      <div
        ref={frameRef}
        className="room-map"
        role="application"
        aria-label={`Mapa de ${location.name}. Clique, arraste ou use as setas do teclado para mover seu personagem.`}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={(event) => {
          const position = positionFromEvent(event);
          if (!position) return;
          draggingRef.current = true;
          (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
          onPreview(position);
        }}
        onPointerMove={(event) => {
          if (!draggingRef.current) return;
          const position = positionFromEvent(event);
          if (position) onPreview(position);
        }}
        onPointerUp={(event) => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          const position = positionFromEvent(event);
          if (position) onCommit(position);
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        style={{
          background: backgroundImage
            ? undefined
            : `radial-gradient(ellipse at 50% 38%, ${theme.groundAlt} 0%, ${theme.ground} 68%)`,
        }}
      >
        {backgroundImage ? (
          <img src={backgroundImage} alt="" className="room-map-background" draggable={false} />
        ) : (
          <svg
            className="room-map-svg"
            viewBox="0 0 100 62"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <ellipse
              cx="50"
              cy="31"
              rx="34"
              ry="20"
              fill="none"
              stroke={theme.accent}
              strokeOpacity="0.35"
              strokeWidth="0.5"
              strokeDasharray="2 1.6"
            />
            <ellipse cx="50" cy="31" rx="20" ry="11" fill={theme.accent} fillOpacity="0.08" />
            {items.map((item) =>
              theme.decoration === "trees" ? (
                <path
                  key={item.id}
                  d={`M ${item.x} ${item.y - item.size} L ${item.x + item.size * 0.55} ${item.y + item.size * 0.6} L ${item.x - item.size * 0.55} ${item.y + item.size * 0.6} Z`}
                  fill={theme.accent}
                  opacity={item.opacity}
                />
              ) : theme.decoration === "waves" ? (
                <path
                  key={item.id}
                  d={`M ${item.x - item.size} ${item.y} q ${item.size / 2} ${-item.size / 2} ${item.size} 0 q ${item.size / 2} ${item.size / 2} ${item.size} 0`}
                  fill="none"
                  stroke={theme.accent}
                  strokeWidth="0.35"
                  opacity={item.opacity}
                />
              ) : theme.decoration === "crystals" ? (
                <path
                  key={item.id}
                  d={`M ${item.x} ${item.y - item.size} L ${item.x + item.size * 0.4} ${item.y} L ${item.x} ${item.y + item.size * 0.5} L ${item.x - item.size * 0.4} ${item.y} Z`}
                  fill={theme.accent}
                  opacity={item.opacity}
                />
              ) : theme.decoration === "ruins" ? (
                <rect
                  key={item.id}
                  x={item.x - item.size / 2}
                  y={item.y - item.size}
                  width={item.size * 0.55}
                  height={item.size * 1.7}
                  fill={theme.accent}
                  opacity={item.opacity * 0.8}
                />
              ) : (
                <circle
                  key={item.id}
                  cx={item.x}
                  cy={item.y}
                  r={item.size * 0.42}
                  fill={theme.accent}
                  opacity={item.opacity}
                />
              ),
            )}
          </svg>
        )}
        <div className="room-map-title" aria-hidden="true">
          <strong>{location.name}</strong>
          <span>{location.safe ? "local seguro" : theme.label}</span>
        </div>
        {present.map((person) => {
          const position = person.is_self ? selfPosition : { x: person.x, y: person.y };
          const portrait = portraits[person.class_id];
          return (
            <div
              key={person.character_id}
              className="room-token"
              data-self={person.is_self || undefined}
              data-status={person.status}
              style={{ left: `${position.x}%`, top: `${position.y}%` }}
              title={`${person.character_name} · nível ${person.level}`}
            >
              <span className="room-token-face">
                {portrait ? (
                  <img src={portrait} alt="" draggable={false} />
                ) : (
                  person.character_name.slice(0, 1).toUpperCase()
                )}
              </span>
              <span className="room-token-name">
                {person.character_name}
                {person.is_self ? " (você)" : ""}
              </span>
            </div>
          );
        })}
      </div>
      <p className="room-map-origin">
        Fundo: {backgroundLabel}. Clique/arraste no mapa ou use as setas para andar.
      </p>
    </div>
  );
}
