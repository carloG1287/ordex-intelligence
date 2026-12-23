import {
  AppWindow,
  Server,
  Database,
  ArrowRight,
  Repeat2,
  ShieldCheck,
  Scale,
  FlaskConical,
} from 'lucide-react';
import { Header, Explore, Footer } from '../showcase';

export const metadata = { title: 'Arquitectura del proyecto · Ordex Intelligence' };
const pipeline = [
  [
    AppWindow,
    'Next.js',
    'El navegador consulta rutas del mismo origen. El servidor valida los filtros y las respuestas con Zod. TanStack Query separa cada sucursal y fecha en la caché.',
  ],
  [
    Server,
    'NestJS',
    'La API REST aplica reglas de negocio en módulos de clientes, financiamientos y pagos. El modo de demostración exige autenticación entre servidores y solo admite lecturas.',
  ],
  [
    Database,
    'PostgreSQL',
    'Prisma conecta la API con la base de datos. Las consultas SQL reconstruyen el saldo al corte y agrupan pagos y cuotas antes de calcular los indicadores.',
  ],
] as const;
const details = [
  [
    ShieldCheck,
    'Transacciones financieras',
    'El motor asigna un pago a las cuotas pendientes más antiguas. Guarda el recibo, las asignaciones, los saldos y la auditoría en una sola transacción. Si un paso falla, revierte todos los cambios.',
  ],
  [
    Repeat2,
    'Concurrencia e idempotencia',
    'Un bloqueo por contrato impide cobrar dos veces el mismo saldo. Repetir una clave con el mismo contenido recupera el resultado original. Si cambia el contenido, la API responde con un conflicto.',
  ],
  [
    Scale,
    'Conciliación de cartera',
    'El capital menos la recaudación neta debe coincidir con la suma de los cinco tramos de antigüedad. Una consulta SQL independiente contrasta esos resultados con la API. Los importes se calculan con precisión decimal.',
  ],
  [
    FlaskConical,
    'Pruebas automatizadas',
    'Jest y Supertest comprueban pagos simultáneos, reversiones y fallos transaccionales en PostgreSQL aislado. Playwright recorre filtros, gráficos, navegación y estados de error en Chromium.',
  ],
] as const;
export default function Architecture() {
  return (
    <div className="showcase">
      <Header technical />
      <main>
        <section className="show-hero">
          <div className="frame technical">
            <div className="show-label">
              <i />
              Arquitectura del proyecto
            </div>
            <h1>
              Del pago al <span>indicador.</span>
            </h1>
            <p>
              La capa de Business Intelligence distingue los saldos a una fecha de los flujos del
              período. El navegador recibe únicamente los datos que necesita cada vista.
            </p>
            <div className="pipeline">
              {pipeline.map(([Icon, title, body], i) => (
                <article key={title}>
                  <div>
                    <Icon />
                    <span>0{i + 1}</span>
                  </div>
                  <h2>{title}</h2>
                  <p>{body}</p>
                  {i < 2 && <ArrowRight aria-hidden="true" />}
                </article>
              ))}
            </div>
            <p className="docker-info">
              <strong>Docker</strong> separa los servicios y sus redes. La base de datos se mantiene
              en una red privada y el entorno de pruebas usa su propia instancia temporal.
            </p>
          </div>
        </section>
        <section className="frame mechanics">
          <h2>Cómo se protege la integridad financiera</h2>
          <p>
            Las operaciones de escritura se prueban en un entorno aislado. La demostración usa datos
            ficticios y es de solo lectura.
          </p>
          <div>
            {details.map(([Icon, title, body]) => (
              <article key={title}>
                <Icon />
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
          <Explore />
        </section>
      </main>
      <Footer />
    </div>
  );
}
