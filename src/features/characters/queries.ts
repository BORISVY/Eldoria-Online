import { queryOptions } from '@tanstack/react-query';
import { getCharacters } from './characters.functions';
export const charactersQuery = queryOptions({queryKey:['my-characters'],queryFn:()=>getCharacters()});
