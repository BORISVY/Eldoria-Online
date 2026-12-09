import {
  BookOpen,
  Castle,
  Coins,
  Map,
  MessagesSquare,
  ScrollText,
  Sparkles,
  Swords,
  Terminal,
  Users,
} from "lucide-react";

/*
 * Mesa de jogo: navegação agrupada como nas mesas digitais atuais
 * (cena/mundo, ficha, journal/campanha sempre no mesmo lugar).
 * Três grupos curtos substituem a fileira de 8 links sem hierarquia:
 *   Mesa       -> onde a cena acontece (Mundo, Comandos, Chat, Combate)
 *   Personagem -> a ficha e o que é do personagem (Ficha, Missões, Economia)
 *   Histórias  -> Campanhas com mestre humano
 */
export const NAV_GROUPS = [
  {
    label: "Mesa",
    items: [
      { to: "/room", label: "Sala", icon: Castle },
      { to: "/world", label: "Mundo", icon: Map },
      { to: "/commands", label: "Comandos", icon: Terminal },
      { to: "/chat", label: "Chat", icon: MessagesSquare },
      { to: "/combat", label: "Combate", icon: Swords },
    ],
  },
  {
    label: "Personagem",
    items: [
      { to: "/characters", label: "Ficha", icon: Users },
      { to: "/quests", label: "Missões", icon: ScrollText },
      { to: "/economy", label: "Economia", icon: Coins },
    ],
  },
  {
    label: "Histórias",
    items: [
      { to: "/campaigns", label: "Campanhas", icon: BookOpen },
      { to: "/ai-settings", label: "IA", icon: Sparkles },
    ],
  },
] as const;

// Barra inferior mobile: as 5 ações mais usadas na mesa, sempre ao alcance do polegar.
export const MOBILE_ITEMS = [
  { to: "/room", label: "Sala", icon: Castle },
  { to: "/characters", label: "Ficha", icon: Users },
  { to: "/combat", label: "Combate", icon: Swords },
  { to: "/quests", label: "Missões", icon: ScrollText },
  { to: "/chat", label: "Chat", icon: MessagesSquare },
] as const;

export function isNavActive(pathname: string, to: string): boolean {
  if (to === "/characters") {
    return pathname.startsWith("/characters") || pathname.startsWith("/character/");
  }
  return pathname === to || pathname.startsWith(`${to}/`);
}
