import { useQuery } from '@tanstack/react-query';
import { fetchPage } from '../lib/scraper';
import { parseHome } from '../lib/parsers/home';

export function useHome() {
  return useQuery({
    queryKey: ['home'],
    queryFn: async () => parseHome(await fetchPage('/')),
    staleTime: 5 * 60 * 1000,
  });
}
