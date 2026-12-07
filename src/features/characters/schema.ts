import { z } from 'zod';
export const classIds = ['warrior','mage','archer','paladin','rogue'] as const;
export const characterSchema = z.object({name:z.string().trim().min(3,'Use pelo menos 3 letras.').max(24).regex(/^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ '\-]{2,23}$/,'Use letras, espaços, hífen ou apóstrofo.'),race:z.enum(['Humano','Elfo','Anão']),class_id:z.enum(classIds),appearance:z.enum(classIds),history:z.string().max(1500)});
export const profileSchema = z.object({display_name:z.string().trim().min(2).max(40),avatar_key:z.enum(classIds)});
export const classInfo = [
 {id:'warrior',name:'Guerreiro',detail:'Força e resistência',description:'Aço, coragem e uma vontade inabalável. A linha de frente é o seu lugar.'},
 {id:'mage',name:'Mago',detail:'Magia e inteligência',description:'Os segredos arcanos se revelam àqueles que ousam buscar o conhecimento.'},
 {id:'archer',name:'Arqueiro',detail:'Precisão e agilidade',description:'Entre as árvores e o silêncio, uma flecha encontra seu destino.'},
 {id:'paladin',name:'Paladino',detail:'Proteção e fé',description:'Um juramento sagrado. Um escudo entre a escuridão e os inocentes.'},
 {id:'rogue',name:'Ladino',detail:'Furtividade e astúcia',description:'As sombras guardam caminhos que poucos conseguem enxergar.'},
] as const;
