import { createFileRoute, Link } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { charactersQuery } from '@/features/characters/queries';
import { GameHeader, Scene, Footer } from '@/components/game/shell';
import { portraits, sceneUrl } from '@/components/game/art';
import { Button } from '@/components/ui/button';
import { classInfo } from '@/features/characters/schema';
import { pageHead } from '@/lib/metadata';
export const Route=createFileRoute('/_authenticated/character/$id')({loader:({context})=>context.queryClient.ensureQueryData(charactersQuery),head:()=>pageHead('Ficha do personagem','Seu personagem, sua origem e seu legado em Eldoria.',sceneUrl),component:Sheet});
function Sheet(){const {id}=Route.useParams();const {data}=useSuspenseQuery(charactersQuery);const c=data.characters.find(x=>x.id===id);return <><GameHeader/><main><Scene compact><div className="eyebrow">Seu legado em Eldoria</div><h1>{c?.name??'Personagem não encontrado'}</h1>{c&&<p>{c.race} · {classInfo.find(x=>x.id===c.class_id)?.name} · Nível {c.level}</p>}</Scene><section className="content-wrap"><Button asChild variant="link" className="px-0 text-muted-foreground"><Link to="/characters"><ArrowLeft/>Meus personagens</Link></Button>{c?<div className="character-sheet"><img src={portraits[c.appearance]} alt={c.name}/><div><span className="section-label">Identidade</span><h2 className="text-3xl mt-2 mb-7">{c.name}</h2><dl className="grid grid-cols-3 gap-6 border-y border-border py-6 text-sm"><div><dt className="text-muted-foreground mb-2">Raça</dt><dd>{c.race}</dd></div><div><dt className="text-muted-foreground mb-2">Classe</dt><dd>{classInfo.find(x=>x.id===c.class_id)?.name}</dd></div><div><dt className="text-muted-foreground mb-2">Nível</dt><dd>{c.level}</dd></div></dl><h3 className="text-xl mt-7 mb-3">Sua história</h3><p className="text-sm text-muted-foreground leading-7 whitespace-pre-wrap break-words">{c.history||'Um passado ainda envolto em mistério.'}</p></div></div>:<p className="form-status mt-8">Este personagem não está disponível na sua conta.</p>}</section></main><Footer/></>}
