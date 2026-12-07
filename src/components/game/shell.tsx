import { Link, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Shield, LogOut, UserRound, Swords, ArrowUpRight, Map, Terminal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useIdentity } from '@/features/authentication/auth-context';
import { supabase } from '@/integrations/supabase/client';
import { sceneUrl } from './art';
export function GameHeader(){const {user}=useIdentity();const client=useQueryClient();const navigate=useNavigate();return <header className="game-header"><Link to="/" className="wordmark"><Shield/><span>ELDORIA</span></Link><nav aria-label="Navegação principal">{user?<><Button asChild variant="ghost"><Link to="/characters"><Swords/>Personagens</Link></Button><Button asChild variant="ghost"><Link to="/world"><Map/>Mundo</Link></Button><Button asChild variant="ghost"><Link to="/commands"><Terminal/>Comandos</Link></Button><Button asChild variant="ghost" size="icon" title="Meu perfil"><Link to="/profile" aria-label="Meu perfil"><UserRound/></Link></Button><Button variant="ghost" size="icon" title="Sair" aria-label="Sair" onClick={async()=>{await client.cancelQueries();client.clear();await supabase.auth.signOut();await navigate({to:'/auth',replace:true});}}><LogOut/></Button></>:<Button asChild variant="outline"><Link to="/auth">Entrar <ArrowUpRight/></Link></Button>}</nav></header>}
export function Scene({children,compact=false}:{children:React.ReactNode;compact?:boolean}){return <section className={compact?'scene scene-compact':'scene'}><img src={sceneUrl} alt="A fortaleza de Valtherion entre montanhas e florestas" className="scene-image"/><div className="scene-shade"/><div className="scene-content">{children}</div></section>}
export function Footer(){return <footer className="game-footer"><span>ELDORIA <span className="text-muted-foreground">/</span> A ERA APÓS A RUPTURA</span><span>Um legado começa com um nome.</span></footer>}
