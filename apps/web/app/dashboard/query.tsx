import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import type { Filters, Resource, Result } from './contracts';

export function useReport<R extends Resource>(
  key: R,
  filters: Filters,
  page?: number,
  search?: string,
) {
  const params = new URLSearchParams({ asOfDate: filters.asOfDate });
  if (filters.branchId) params.set('branchId', filters.branchId);
  if (page) params.set('page', String(page));
  if (search) params.set('q', search);
  return useQuery<Result<R>>({
    queryKey: [key, params.toString()],
    queryFn: async ({ signal }) => {
      const response = await fetch('/consulta/' + key + '?' + params, { signal });
      if (!response.ok) throw new Error('No se pudo consultar el panel');
      return response.json();
    },
  });
}
export type Report<R extends Resource> = UseQueryResult<Result<R>>;
export function Pending({ query }: { query: UseQueryResult<unknown> }) {
  if (query.isError)
    return (
      <div className="notice" role="alert">
        No se pudo obtener la información.
        <button className="action" onClick={() => query.refetch()}>
          <RefreshCw size={16} />
          Reintentar
        </button>
      </div>
    );
  return (
    <div className="notice" role="status">
      <span className="loader" />
      Cargando datos…
    </div>
  );
}
export function Empty({
  children = 'Sin resultados para este corte.',
}: {
  children?: React.ReactNode;
}) {
  return <p className="notice">{children}</p>;
}
