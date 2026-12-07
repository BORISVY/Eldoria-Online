import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GameHeader, Scene, Footer } from '@/components/game/shell';
import { ClassPicker } from '@/components/game/class-picker';
import { useIdentity } from '@/features/authentication/auth-context';
import { pageHead } from '@/lib/metadata';
import { sceneUrl } from '@/components/game/art';
export const Route=createFileRoute('/')({head:()=>pageHead('Eldoria — o início do seu legado','Escolha sua classe e crie seu personagem no universo medieval de Eldoria, na era após A Ruptura.',sceneUrl),component:Index});
function Index(){const {user}=useIdentity();const navigate=useNavigate();return <><GameHeader/><main><Scene><div className="eyebrow">A era após a ruptura</div><h1>ELDORIA</h1><p>Antigos reinos. Novos destinos.<br/>A sua história ainda está por ser escrita.</p><Button asChild size="lg"><Link to={user?'/characters':'/auth'}><SwordsIcon/> {user?'Meus personagens':'Entrar em Eldoria'} <ArrowRight/></Link></Button></Scene><section className="content-wrap"><div className="section-heading"><div><span className="section-label">O primeiro capítulo</span><h2>Escolha o seu legado</h2><p>Cinco caminhos. Uma jornada que pertence a você.</p></div><span className="text-xs text-muted-foreground flex items-center gap-2"><Sparkles size={14} className="text-primary"/>Classes de Eldoria</span></div><ClassPicker onSelect={id=>{void navigate({to:'/characters/new',search:{class:id}});}}/></section></main><Footer/></>}
function SwordsIcon(){return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m4 3 13 13m3-13L7 16M3 3l1 5 4-4-5-1Zm18 0-1 5-4-4 5-1ZM3 16l5 5m-3-2-2 2m13-5 5 5m-2-2 2 2"/></svg>}
