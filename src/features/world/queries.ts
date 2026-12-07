import { queryOptions } from '@tanstack/react-query';
import { getWorldMap } from './world.functions';

export const worldQuery = queryOptions({ queryKey: ['world-map'], queryFn: () => getWorldMap() });
