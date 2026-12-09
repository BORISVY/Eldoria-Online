import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, LogOut, Shield, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useIdentity } from "@/features/authentication/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { sceneUrl } from "./art";
import { isNavActive, MOBILE_ITEMS, NAV_GROUPS } from "./nav";

export function GameHeader() {
  const { user } = useIdentity();
  const client = useQueryClient();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <>
      <header className="game-header">
        <Link to="/" className="wordmark" aria-label="Eldoria — início">
          <Shield aria-hidden="true" />
          <span>ELDORIA</span>
        </Link>
        {user ? (
          <>
            <nav className="game-nav" aria-label="Navegação principal">
              {NAV_GROUPS.map((group) => (
                <div key={group.label} className="game-nav-group">
                  <span className="game-nav-group-label" aria-hidden="true">
                    {group.label}
                  </span>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = isNavActive(pathname, item.to);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        className="game-nav-link"
                        data-active={active || undefined}
                        aria-current={active ? "page" : undefined}
                      >
                        <Icon aria-hidden="true" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>
            <div className="game-header-actions">
              <Button asChild variant="ghost" size="icon" title="Meu perfil">
                <Link to="/profile" aria-label="Meu perfil">
                  <UserRound />
                </Link>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                title="Sair"
                aria-label="Sair"
                onClick={async () => {
                  await client.cancelQueries();
                  client.clear();
                  await supabase.auth.signOut();
                  await navigate({ to: "/auth", replace: true });
                }}
              >
                <LogOut />
              </Button>
            </div>
          </>
        ) : (
          <nav aria-label="Navegação principal">
            <Button asChild variant="outline">
              <Link to="/auth">
                Entrar <ArrowUpRight />
              </Link>
            </Button>
          </nav>
        )}
      </header>
      {user && (
        <nav className="mobile-tabbar" aria-label="Ações rápidas da mesa">
          {MOBILE_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(pathname, item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className="mobile-tabbar-link"
                data-active={active || undefined}
                aria-current={active ? "page" : undefined}
              >
                <Icon aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </>
  );
}

export function Scene({
  children,
  compact = false,
}: {
  children: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <section className={compact ? "scene scene-compact" : "scene"}>
      <img
        src={sceneUrl}
        alt="A fortaleza de Valtherion entre montanhas e florestas"
        className="scene-image"
      />
      <div className="scene-shade" />
      <div className="scene-content">{children}</div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="game-footer">
      <span>
        ELDORIA <span className="text-muted-foreground">/</span> A ERA APÓS A RUPTURA
      </span>
      <span>Um legado começa com um nome.</span>
    </footer>
  );
}
