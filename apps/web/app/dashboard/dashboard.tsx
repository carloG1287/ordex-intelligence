'use client';
import { Brand } from '../brand';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  Calendar,
  ChartNoAxesColumnIncreasing,
  ChevronDown,
  CreditCard,
  Database,
  Layers,
  LayoutGrid,
  Menu,
  Moon,
  RotateCcw,
  Store,
  Sun,
  UserRound,
  X,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { shortDate, validDay, branchPattern } from './format';
import type { Filters } from './contracts';
import { useReport } from './query';
import { Overview, Performance, Analytics } from './panels';
import { Records } from './records';

const menu = [
  ['resumen', 'Resumen', LayoutGrid],
  ['analitica', 'Analítica', ChartNoAxesColumnIncreasing],
  ['sucursales', 'Sucursales', Store],
  ['clientes', 'Clientes', UserRound],
  ['financiamientos', 'Financiamientos', Layers],
  ['cuotas', 'Cuotas', Calendar],
  ['pagos', 'Pagos', CreditCard],
] as const;
export type View = (typeof menu)[number][0];
export type Navigate = (view: View, filters?: Filters, upcoming?: boolean) => void;

function DateControl({
  filters,
  onChange,
  defaultDate,
}: {
  filters: Filters;
  onChange: (date: string) => void;
  defaultDate: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<{ date: string }>();
  return (
    <>
      <button
        className="filter date-trigger"
        aria-haspopup="dialog"
        aria-label={'Fecha de corte, ' + shortDate(filters.asOfDate)}
        onClick={() => {
          reset({ date: filters.asOfDate });
          dialog.current?.showModal();
        }}
      >
        <Calendar />
        {shortDate(filters.asOfDate)}
        <ChevronDown />
      </button>
      <dialog ref={dialog} aria-labelledby="date-heading" className="date-dialog">
        <form
          onSubmit={handleSubmit(({ date }) => {
            onChange(date);
            dialog.current?.close();
          })}
        >
          <div className="flex items-center justify-between">
            <h2 id="date-heading">Fecha de corte</h2>
            <button
              className="icon-button"
              type="button"
              aria-label="Cerrar calendario"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <label htmlFor="cutoff">Cierre comercial de Caracas</label>
          <input
            id="cutoff"
            type="date"
            min="2000-01-01"
            max="2099-12-31"
            required
            {...register('date', { validate: validDay })}
          />
          {errors.date && <p role="alert">Selecciona una fecha válida.</p>}
          <div className="flex justify-between gap-2">
            <button className="action" type="button" onClick={() => reset({ date: defaultDate })}>
              Fecha demo
            </button>
            <button className="action primary" type="submit">
              Aplicar
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

function Controls({
  filters,
  defaultDate,
  change,
}: {
  filters: Filters;
  defaultDate: string;
  change: (f: Filters) => void;
}) {
  const branches = useReport('branches', { asOfDate: filters.asOfDate });
  const changed = filters.branchId || filters.asOfDate !== defaultDate;
  const selected = branches.data?.data.find((b) => b.id === filters.branchId);
  return (
    <div className="controls">
      {changed && (
        <button
          className="icon-button reset"
          title="Restablecer filtros"
          aria-label="Restablecer filtros"
          onClick={() => change({ asOfDate: defaultDate })}
        >
          <RotateCcw size={20} />
        </button>
      )}
      {branches.isError ? (
        <button className="filter" onClick={() => branches.refetch()}>
          Reintentar sucursales
        </button>
      ) : (
        <label className="filter branch-filter">
          <Store />
          <span>
            {filters.branchId
              ? (selected?.name ?? (branches.isPending ? 'Cargando…' : 'Sucursal sin datos'))
              : 'Todas las sucursales'}
          </span>
          <ChevronDown />
          <select
            aria-label="Sucursal"
            value={filters.branchId ?? ''}
            disabled={branches.isPending}
            onChange={(event) => change({ ...filters, branchId: event.target.value || undefined })}
          >
            <option value="">Todas las sucursales</option>
            {filters.branchId && !selected && (
              <option value={filters.branchId}>Sucursal sin datos</option>
            )}
            {branches.data?.data.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <DateControl
        filters={filters}
        defaultDate={defaultDate}
        onChange={(asOfDate) => change({ ...filters, asOfDate })}
      />
    </div>
  );
}

function Shell({ defaultDate, diagnostics }: { defaultDate: string; diagnostics: boolean }) {
  const params = useSearchParams();
  const view = menu.find((row) => row[0] === params.get('vista')) ?? menu[0];
  const date = params.get('asOfDate') ?? '';
  const branch = params.get('branchId') ?? '';
  const filters: Filters = {
    asOfDate: validDay(date) ? date : defaultDate,
    branchId: branchPattern.test(branch) ? branch : undefined,
  };
  const [compact, setCompact] = useState(false);
  const [dark, setDark] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    try {
      setDark(localStorage.getItem('ordex-theme') === 'dark');
    } catch {
      /* Storage may be disabled in private browsing. */
    }
    const media = window.matchMedia('(min-width: 901px)');
    const close = () => drawer.current?.close();
    media.addEventListener('change', close);
    return () => media.removeEventListener('change', close);
  }, []);
  function theme() {
    setDark(!dark);
    try {
      localStorage.setItem('ordex-theme', dark ? 'light' : 'dark');
    } catch {
      /* Storage may be disabled in private browsing. */
    }
  }
  function href(next: View, f: Filters) {
    const qs = new URLSearchParams({ asOfDate: f.asOfDate });
    if (f.branchId) qs.set('branchId', f.branchId);
    if (next !== 'resumen') qs.set('vista', next);
    return '/dashboard?' + qs;
  }
  const navigate: Navigate = (next, f = filters, upcoming = false) => {
    drawer.current?.close();
    window.history.pushState(null, '', href(next, f) + (upcoming ? '&ventana=30' : ''));
    window.scrollTo({ top: 0 });
    if (next !== view[0]) title.current?.focus({ preventScroll: true });
  };
  const sidebar = (
    <>
      <Brand />
      <nav aria-label="Navegación principal">
        {menu.map(([key, text, Icon], index) => (
          <div key={key}>
            {index === 3 && <hr />}
            <a
              href={href(key, filters)}
              aria-current={view[0] === key ? 'page' : undefined}
              title={text}
              aria-label={text}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                  e.preventDefault();
                  navigate(key);
                }
              }}
            >
              <Icon strokeWidth={1.7} />
              <span>{text}</span>
            </a>
          </div>
        ))}
      </nav>
      <footer>Kavod Tech Solutions</footer>
    </>
  );
  const selected = view[0];
  const upcoming = selected === 'cuotas' && params.get('ventana') === '30';
  return (
    <div className={'dashboard' + (compact ? ' compact' : '') + (dark ? ' dark' : '')}>
      <a href="#content" className="skip">
        Saltar al contenido
      </a>
      <aside id="sidebar" className="sidebar desktop">
        {sidebar}
      </aside>
      <dialog
        ref={drawer}
        className="drawer"
        aria-label="Menú"
        onClick={(e) => {
          if (e.target === drawer.current) drawer.current.close();
        }}
      >
        <div className="sidebar">
          <button
            aria-label="Cerrar menú"
            className="icon-button"
            onClick={() => drawer.current?.close()}
          >
            <X />
          </button>
          {sidebar}
        </div>
      </dialog>
      <div className="workspace">
        <header className="top">
          <button
            className="icon-button desktop"
            aria-controls="sidebar"
            aria-expanded={!compact}
            aria-label={compact ? 'Expandir menú' : 'Contraer menú'}
            onClick={() => setCompact(!compact)}
          >
            <Menu />
          </button>
          <button
            className="icon-button mobile"
            aria-haspopup="dialog"
            aria-label="Abrir menú"
            onClick={() => drawer.current?.showModal()}
          >
            <Menu />
          </button>
          <strong>Panel de control</strong>
          <button
            title={dark ? 'Modo claro' : 'Modo oscuro'}
            aria-label={dark ? 'Modo claro' : 'Modo oscuro'}
            className="icon-button theme"
            onClick={theme}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <a
            className="demo"
            href={diagnostics ? '/estado' : '/architecture'}
            title={diagnostics ? 'Consultar estado del sistema' : 'Arquitectura del proyecto'}
          >
            <Database strokeWidth={1.7} />
            <span>Datos de demostración</span>
          </a>
          <div
            className="author"
            title="Autor de la demostración"
            aria-label="Autor de la demostración, Carlos Delgado"
          >
            <span>CD</span>
            <span>Carlos Delgado</span>
          </div>
        </header>
        <main id="content">
          <div className="heading">
            <div>
              <h1 ref={title} tabIndex={-1}>
                {selected === 'resumen' ? 'Resumen ejecutivo' : view[1]}
              </h1>
              <p>{selected === 'clientes' ? 'Directorio de demostración' : 'Cifras en USD'}</p>
            </div>
            <Controls
              filters={filters}
              defaultDate={defaultDate}
              change={(next) => navigate(selected, next, upcoming)}
            />
          </div>
          {selected === 'resumen' ? (
            <Overview filters={filters} navigate={navigate} />
          ) : selected === 'analitica' ? (
            <Analytics filters={filters} />
          ) : selected === 'sucursales' ? (
            <Performance filters={filters} detail navigate={navigate} />
          ) : (
            <Records
              key={selected + filters.asOfDate + branch + upcoming}
              view={selected}
              filters={filters}
              soon={upcoming}
              toggleSoon={() => navigate(selected, filters, !upcoming)}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function Dashboard({
  defaultDate,
  diagnostics,
}: {
  defaultDate: string;
  diagnostics: boolean;
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 60000, retry: false, refetchOnWindowFocus: false },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <Shell diagnostics={diagnostics} defaultDate={defaultDate} />
    </QueryClientProvider>
  );
}
