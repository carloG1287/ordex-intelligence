import { Skeleton } from '../ui/skeleton';
import { useState } from 'react';
import { Clock, TrendingUp, TriangleAlert, Wallet, ArrowRight } from 'lucide-react';
import {
  Line,
  LineChart,
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { buckets, type Filters, type Result } from './contracts';
import type { Navigate } from './dashboard';
import {
  cents,
  concentration,
  upcoming,
  money,
  percent,
  incomplete,
  monthLabel,
  periodLabel,
  localDay,
  shortDate,
} from './format';
import { useReport, Empty, Pending, type Report } from './query';

type Scope = { filters: Filters };
type Navigation = Scope & { navigate: Navigate };
function Cards({ summary }: { summary: Report<'summary'> }) {
  if (summary.isPending)
    return (
      <div className="cards" role="status" aria-label="Cargando indicadores">
        {Array.from({ length: 4 }, (_, i) => (
          <div className="panel kpi flex flex-col justify-center gap-4" key={i} aria-hidden="true">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        ))}
      </div>
    );
  const s = summary.data;
  if (!s)
    return (
      <div className="panel kpi-loading">
        <Pending query={summary} />
      </div>
    );
  const cards = [
    [
      'Capital financiado',
      s.principal,
      s.financingCount + (s.financingCount === 1 ? ' financiamiento' : ' financiamientos'),
      Wallet,
    ],
    [
      'Recaudación neta',
      s.collected,
      s.recoveryPct === null ? '— Sin capital financiado' : percent(s.recoveryPct) + ' recuperado',
      TrendingUp,
    ],
    [
      'Saldo pendiente',
      s.outstanding,
      s.activeFinancings + (s.activeFinancings === 1 ? ' contrato activo' : ' contratos activos'),
      Clock,
    ],
    [
      'Cartera vencida',
      s.overdue,
      s.delinquencyPct === null
        ? '— Sin saldo pendiente'
        : percent(s.delinquencyPct) + ' de morosidad',
      TriangleAlert,
    ],
  ] as const;
  return (
    <section className="cards" aria-label="Indicadores al corte">
      {cards.map(([title, value, note, Icon]) => {
        const text = money(value);
        return (
          <article className="panel kpi" key={title}>
            <h2>
              <span>
                <Icon strokeWidth={1.75} />
              </span>
              {title}
            </h2>
            <strong
              className="amount"
              style={{
                fontSize:
                  'min(var(--max-amount,44px), ' + Math.min(16.65, 182 / text.length) + 'cqi)',
              }}
            >
              {text}
            </strong>
            <p>{note}</p>
          </article>
        );
      })}
    </section>
  );
}

const bucketText = ['Sin vencer', '1 a 30 días', '31 a 60 días', '61 a 90 días', 'Más de 90 días'];
const colors = ['#0661ff', '#69c4ff', '#ffca20', '#ff8d13', '#ff5b65'];
function Donut({ aging, summary }: { aging: Result<'aging'>; summary: Report<'summary'> }) {
  const [highlight, setHighlight] = useState<number | null>(null);
  if (cents(aging.outstanding) === 0n) return <Empty>Sin saldo pendiente al corte.</Empty>;
  const rows = buckets.map((name) => aging.data.find((row) => row.bucket === name)!);
  const fractions = rows.map((r) => Number(r.outstanding) / Number(aging.outstanding));
  const active = highlight === null ? undefined : rows[highlight];
  return (
    <div className="aging-content">
      <div className="donut" onMouseLeave={() => setHighlight(null)}>
        <svg viewBox="0 0 300 300" aria-hidden="true">
          {fractions.map((fraction, i) => {
            const offset = fractions.slice(0, i).reduce((sum, n) => sum + n, 0);
            const gap = fraction === 1 ? 0 : Math.min(0.0028, fraction * 0.1);
            return (
              fraction > 0 && (
                <circle
                  key={buckets[i]}
                  r="122"
                  cx="150"
                  cy="150"
                  fill="none"
                  stroke={colors[i]}
                  strokeWidth={highlight === i ? 56 : 54}
                  pathLength="1"
                  strokeDasharray={fraction - gap + ' 1'}
                  strokeDashoffset={-offset - gap / 2}
                  transform="rotate(-90 150 150)"
                  onMouseEnter={() => setHighlight(i)}
                />
              )
            );
          })}
        </svg>
        <div className="center">
          <strong>
            {active
              ? percent(active.portfolioPct)
              : summary.data
                ? percent(summary.data.delinquencyPct)
                : '—'}
          </strong>
          <span>
            {active ? bucketText[highlight!] : summary.data ? 'Morosidad' : 'Sin indicador'}
          </span>
        </div>
      </div>
      <ul className="legend">
        {rows.map((row, index) => (
          <li key={row.bucket}>
            <button
              onMouseEnter={() => setHighlight(index)}
              onMouseLeave={() => setHighlight(null)}
              onFocus={() => setHighlight(index)}
              onBlur={() => setHighlight(null)}
              onClick={() => setHighlight(index)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setHighlight(null);
              }}
              aria-label={
                bucketText[index] +
                ', ' +
                money(row.outstanding) +
                ', ' +
                percent(row.portfolioPct) +
                ' de la cartera'
              }
            >
              <i style={{ background: colors[index] }} />
              <span>{bucketText[index]}</span>
              <strong>{money(row.outstanding)}</strong>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
function Aging({ aging, summary }: { aging: Report<'aging'>; summary: Report<'summary'> }) {
  return (
    <article className="panel chart aging">
      <h2>Antigüedad de cartera</h2>
      {aging.data ? (
        <Donut
          key={aging.data.asOfDate + aging.data.outstanding}
          aging={aging.data}
          summary={summary}
        />
      ) : (
        <Pending query={aging} />
      )}
    </article>
  );
}

export function Performance({
  filters,
  navigate,
  detail = false,
}: Navigation & { detail?: boolean }) {
  const query = useReport('performance', filters);
  const report = query.data;
  const best = report?.data.reduce(
    (high, row) =>
      row.compliancePct !== null && cents(row.compliancePct) > high
        ? cents(row.compliancePct)
        : high,
    -1n,
  );
  return (
    <article className={'panel chart performance' + (detail ? ' full' : '')}>
      <h2>Cumplimiento por sucursal</h2>
      {report ? (
        <>
          <p className="period">{periodLabel(report.startDate, report.endDate)}</p>
          {report.data.length ? (
            <div className="bars">
              {report.data.map((row) => (
                <button
                  className="branch-row"
                  key={row.branchId}
                  onClick={() => navigate('resumen', { ...filters, branchId: row.branchId })}
                  title={'Ver resumen de ' + row.name}
                >
                  <span>{row.name}</span>
                  <span className="track">
                    {row.compliancePct !== null && (
                      <span
                        className={cents(row.compliancePct) === best ? 'best' : ''}
                        style={{ width: row.compliancePct + '%' }}
                      />
                    )}
                  </span>
                  <strong>{percent(row.compliancePct)}</strong>
                </button>
              ))}
              {report.data.some((row) => row.compliancePct === null) && (
                <p className="muted">— Sin cuotas programadas en el período.</p>
              )}
            </div>
          ) : (
            <Empty />
          )}
          {detail && !!report.data.length && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Sucursal</th>
                    <th>Programado</th>
                    <th>Aplicado</th>
                    <th>Pendiente</th>
                    <th>Vencido</th>
                  </tr>
                </thead>
                <tbody>
                  {report.data.map((row) => (
                    <tr key={row.branchId}>
                      <th>{row.name}</th>
                      <td data-label="Programado">{money(row.scheduled)}</td>
                      <td data-label="Aplicado">{money(row.applied)}</td>
                      <td data-label="Pendiente">{money(row.outstanding)}</td>
                      <td data-label="Vencido">{money(row.overdue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <Pending query={query} />
      )}
    </article>
  );
}

function Insights({
  summary,
  aging,
  navigate,
}: {
  summary: Report<'summary'>;
  aging: Report<'aging'>;
  navigate: Navigate;
}) {
  const s = summary.data;
  const oldest = aging.data?.data.find((row) => row.bucket === 'DAYS_91_PLUS');
  return (
    <section className="insights">
      <h2>
        <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
          <path
            d="M17 2Q19.5 14 31.5 17Q20 19 17 32Q14 20 2 17Q14 14 17 2Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinejoin="round"
          />
        </svg>
        Ordex Insights
      </h2>
      <div className="insight-content">
        <div>
          <h3>Concentración de mora</h3>
          {s && oldest ? (
            <p>{concentration(oldest.outstanding, s.overdue)}</p>
          ) : (
            <Pending query={!s ? summary : aging} />
          )}
        </div>
        <div>
          <h3>
            <button
              onClick={() => navigate('cuotas', undefined, true)}
              title="Consultar cuotas y próximos vencimientos"
            >
              Próximos vencimientos
            </button>
          </h3>
          {s ? (
            <p>{upcoming(s.upcomingInstallments, s.upcomingAmount)}</p>
          ) : (
            <Pending query={summary} />
          )}
        </div>
      </div>
    </section>
  );
}

function Trends({ filters }: Scope) {
  const query = useReport('trends', filters);
  const report = query.data;
  const rows = report?.data.map((r) => ({
    ...r,
    label: monthLabel(r.bucketOn),
    capital: Number(r.placed),
    revenue: Number(r.net),
  }));
  return (
    <article className="panel section-card">
      <h2>Evolución mensual</h2>
      {report && rows ? (
        <>
          <p className="muted">
            {periodLabel(report.startDate, report.endDate)}
            {incomplete(report.endDate) && ' · Último mes incompleto'}
          </p>
          {rows.some((row) => row.capital || row.revenue) ? (
            <>
              <div className="series-key">
                <span>Capital colocado</span>
                <span>Recaudación neta</span>
              </div>
              <div className="lines">
                <ResponsiveContainer
                  initialDimension={{ width: 640, height: 250 }}
                  width="100%"
                  height="100%"
                >
                  <LineChart data={rows} margin={{ left: 6, right: 12, top: 8, bottom: 0 }}>
                    <CartesianGrid stroke="var(--line)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      stroke="var(--muted)"
                      minTickGap={12}
                    />
                    <YAxis
                      width={65}
                      tickLine={false}
                      axisLine={false}
                      stroke="var(--muted)"
                      tickFormatter={(value) =>
                        '$' + Intl.NumberFormat('es-VE', { notation: 'compact' }).format(value)
                      }
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--surface)',
                        border: '1px solid var(--line)',
                        borderRadius: 10,
                      }}
                      formatter={(_v, name, item) =>
                        money(name === 'Capital colocado' ? item.payload.placed : item.payload.net)
                      }
                    />
                    <Line
                      name="Capital colocado"
                      dataKey="capital"
                      stroke="var(--accent)"
                      strokeWidth={3}
                      dot={{ r: 3 }}
                      isAnimationActive={false}
                    />
                    <Line
                      name="Recaudación neta"
                      dataKey="revenue"
                      stroke="var(--green)"
                      strokeWidth={3}
                      dot={{ r: 3 }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <details>
                <summary>Ver cifras mensuales</summary>
                <table>
                  <thead>
                    <tr>
                      <th>Mes</th>
                      <th>Capital colocado</th>
                      <th>Recaudación neta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.bucketOn}>
                        <th>{row.label}</th>
                        <td data-label="Capital colocado">{money(row.placed)}</td>
                        <td data-label="Recaudación neta">{money(row.net)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </>
          ) : (
            <Empty />
          )}
        </>
      ) : (
        <Pending query={query} />
      )}
    </article>
  );
}
function Recent({ filters, navigate }: Navigation) {
  const query = useReport('recent', filters);
  return (
    <article className="panel section-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>Pagos recientes</h2>
        <button className="action" onClick={() => navigate('pagos')}>
          Ver pagos <ArrowRight size={17} />
        </button>
      </div>
      {query.data ? (
        query.data.total ? (
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Referencia</th>
                <th>Importe</th>
              </tr>
            </thead>
            <tbody>
              {query.data.data.map((row) => (
                <tr key={row.reference}>
                  <td data-label="Fecha">{shortDate(localDay(row.paidAt))}</td>
                  <td data-label="Referencia">
                    {row.reference}
                    {row.status === 'REVERSED' && ' · Revertido'}
                  </td>
                  <td data-label="Importe">{money(row.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty />
        )
      ) : (
        <Pending query={query} />
      )}
    </article>
  );
}
function Portfolio({ summary }: { summary: Report<'summary'> }) {
  const s = summary.data;
  return (
    <article className="panel section-card">
      <h2>Clientes y financiamientos al corte</h2>
      {s ? (
        <dl className="totals">
          {[
            ['Clientes', s.totalCustomers],
            ['Con financiamiento activo', s.activeCustomers],
            ['Contratos activos', s.activeFinancings],
            ['Contratos liquidados', s.settledFinancings],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <Pending query={summary} />
      )}
    </article>
  );
}
export function Analytics({ filters }: Scope) {
  const summary = useReport('summary', filters);
  return (
    <div className="stack">
      <Trends filters={filters} />
      <Portfolio summary={summary} />
    </div>
  );
}
export function Overview(props: Navigation) {
  const summary = useReport('summary', props.filters);
  const aging = useReport('aging', props.filters);
  return (
    <>
      <Cards summary={summary} />
      <div className="charts">
        <Aging summary={summary} aging={aging} />
        <Performance {...props} />
      </div>
      <Insights summary={summary} aging={aging} navigate={props.navigate} />
      <div className="stack lower">
        <Trends filters={props.filters} />
        <Recent {...props} />
        <Portfolio summary={summary} />
      </div>
    </>
  );
}
