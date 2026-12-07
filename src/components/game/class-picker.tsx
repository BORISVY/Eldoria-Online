import { Check, Swords, Sparkles, Crosshair, Shield, Footprints } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { classInfo } from '@/features/characters/schema';
import { portraits } from './art';
const icons={warrior:Swords,mage:Sparkles,archer:Crosshair,paladin:Shield,rogue:Footprints};
export function ClassPicker({value,onSelect}:{value?:string;onSelect:(id:typeof classInfo[number]['id'])=>void}) {return <div className="class-grid">{classInfo.map(c=>{const Icon=icons[c.id];return <article key={c.id} className="class-tile" data-selected={value===c.id}><img src={portraits[c.id]} alt={`${c.name} de Eldoria`}/>{value===c.id&&<Check className="selected-check"/>}<div className="class-copy"><Icon size={20}/><h3>{c.name}</h3><p>{c.detail}</p></div><Button type="button" variant="ghost" className="select-class" aria-label={`Escolher ${c.name}`} aria-pressed={value===c.id} onClick={()=>onSelect(c.id)}/></article>;})}</div>}
