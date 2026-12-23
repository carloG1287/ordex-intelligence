import { ChartPie, ChartNoAxesCombined, CalendarDays, Layers3 } from 'lucide-react';
import { Header, Explore, Footer } from './showcase';
import { Preview } from './preview';

const features = [
  [
    ChartPie,
    'Cartera al corte',
    'Distingue cuánto queda por cobrar y qué parte del saldo ya está vencida. Explora cinco tramos de antigüedad.',
  ],
  [
    ChartNoAxesCombined,
    'Desempeño por sucursal',
    'Compara el cumplimiento de cobro entre sucursales y sigue la evolución mensual del capital y los pagos.',
  ],
  [
    CalendarDays,
    'Próximos vencimientos',
    'Localiza las cuotas con saldo que vencen en los próximos 30 días y consulta sus importes pendientes en la tabla.',
  ],
] as const;
export default function Home() {
  return (
    <div className="showcase">
      <Header />
      <main>
        <section className="show-hero">
          <div className="frame show-grid">
            <div className="intro">
              <div className="show-label">
                <i /> Business Intelligence
              </div>
              <h1>
                Inteligencia financiera <span>para mejores decisiones.</span>
              </h1>
              <p>
                Analiza tu cartera de financiamientos, identifica la mora y compara la recaudación
                de cada sucursal en un solo panel.
              </p>
              <div className="links">
                <Explore />
                <a className="show-secondary" href="/architecture">
                  <Layers3 size={18} />
                  Arquitectura del proyecto
                </a>
              </div>
              <small>Datos ficticios · Solo lectura · Sin registro</small>
            </div>
            <Preview />
          </div>
        </section>
        <section aria-label="Funciones del dashboard" className="frame highlights">
          {features.map(([Icon, title, text]) => (
            <article key={title}>
              <Icon />
              <h2>{title}</h2>
              <p>{text}</p>
            </article>
          ))}
        </section>
      </main>
      <Footer />
    </div>
  );
}
