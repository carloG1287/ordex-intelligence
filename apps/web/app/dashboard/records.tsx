import { useState } from 'react';
import { flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { Filters, Result } from './contracts';
import { useReport, Empty, Pending } from './query';
import { shortDate, money, localDay } from './format';

const sources = {
  clientes: 'customers',
  financiamientos: 'financings',
  pagos: 'payments',
  cuotas: 'installments',
} as const;
const labels = {
  customers: ['Código', 'Cliente', 'Correo', 'Estado'],
  payments: ['Fecha', 'Referencia', 'Cliente', 'Importe', 'Estado'],
  financings: ['Contrato', 'Cliente', 'Emisión', 'Capital', 'Saldo', 'Estado'],
  installments: ['Contrato', 'Cuota', 'Cliente', 'Vencimiento', 'Saldo', 'Estado'],
};
type Data = Result<(typeof sources)[keyof typeof sources]>['data'][number];
function fields(item: Data) {
  if ('active' in item)
    return [item.code, item.name, item.email, item.active ? 'Activo' : 'Inactivo'];
  if ('reference' in item)
    return [
      shortDate(localDay(item.paidAt)),
      item.reference,
      item.customerName,
      money(item.amount),
      item.status === 'POSTED' ? 'Registrado' : 'Revertido',
    ];
  if ('principal' in item)
    return [
      item.code,
      item.customerName,
      shortDate(item.issuedOn),
      money(item.principal),
      money(item.outstanding),
      item.status === 'ACTIVE' ? 'Activo' : 'Liquidado',
    ];
  return [
    item.financingCode,
    String(item.number),
    item.customerName,
    shortDate(item.dueOn),
    money(item.outstanding),
    { PAID: 'Pagada', PARTIAL: 'Parcial', PENDING: 'Pendiente' }[item.status] +
      (item.overdue ? ' · Vencida' : ''),
  ];
}

export function Records({
  view,
  filters,
  soon,
  toggleSoon,
}: {
  view: keyof typeof sources;
  filters: Filters;
  soon: boolean;
  toggleSoon: () => void;
}) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');

  const key = sources[view];
  const query = useReport(soon ? 'upcoming' : key, filters, page, search);
  const result = query.data;
  const table = useReactTable<Data>({
    data: result?.data ?? [],
    columns: labels[key].map((header, index) => ({
      header,
      accessorFn: (row) => fields(row)[index],
    })),
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
  });
  return (
    <section className="panel section-card records">
      <div className="toolbar flex flex-wrap items-center justify-between gap-3">
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setSearch(String(new FormData(event.currentTarget).get('search') ?? '').trim());
            setPage(1);
          }}
          onReset={() => {
            setPage(1);
            setSearch('');
          }}
        >
          <input
            type="search"
            name="search"
            aria-label="Buscar registros"
            placeholder="Nombre o código"
            maxLength={100}
          />
          <button className="action primary" aria-label="Buscar">
            <Search size={19} />
          </button>
          {search && (
            <button type="reset" className="action">
              Limpiar
            </button>
          )}
        </form>
        {view === 'cuotas' && (
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={soon} onChange={toggleSoon} />
            Próximos 30 días
          </label>
        )}
      </div>
      {result ? (
        result.total ? (
          <>
            <table>
              <thead>
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id}>
                    {group.headers.map((h) => (
                      <th key={h.id}>{flexRender(h.column.columnDef.header, h.getContext())}</th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((row) => (
                  <tr key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} data-label={cell.column.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="pagination flex flex-wrap gap-3 items-center justify-end">
              <span aria-live="polite">
                {result.total} registros · Página {page} de {Math.ceil(result.total / result.limit)}
              </span>
              <button
                className="action"
                aria-label="Página anterior"
                onClick={() => setPage(page - 1)}
                disabled={page === 1}
              >
                <ChevronLeft />
              </button>
              <button
                className="action"
                aria-label="Página siguiente"
                onClick={() => setPage(page + 1)}
                disabled={page * result.limit >= result.total}
              >
                <ChevronRight />
              </button>
            </div>
          </>
        ) : (
          <Empty />
        )
      ) : (
        <Pending query={query} />
      )}
    </section>
  );
}
