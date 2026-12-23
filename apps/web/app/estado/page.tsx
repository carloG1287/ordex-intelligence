import { notFound } from 'next/navigation';
import { privateMode } from '../service';
import { Activity, Database, Globe, Server, RefreshCw } from 'lucide-react';
import { readHealth } from '../health';

export function generateMetadata() {
  return privateMode() ? { title: 'Estado del sistema · Ordex Intelligence' } : {};
}
export const dynamic = 'force-dynamic';

export default async function Home() {
  if (!privateMode()) notFound();
  const health = await readHealth();
  const rows = [
    { name: 'Aplicación web', detail: 'Interfaz de usuario', icon: Globe, up: true },
    { name: 'API', detail: '/api/v1/health', icon: Server, up: health !== null },
    {
      name: 'PostgreSQL',
      detail: 'Base de datos',
      icon: Database,
      up: health ? health.database === 'up' : null,
    },
  ];
  return (
    <div className="system-health">
      <header>
        <div className="wrap flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="brand" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <strong>
              Ordex <span>Intelligence</span>
            </strong>
          </div>
          <span className="tag">Demostración</span>
        </div>
      </header>
      <main className="wrap">
        <div className="eyebrow flex items-center gap-2">
          <Activity size={17} /> Infraestructura
        </div>
        <h1>Estado del sistema</h1>
        <p>Entorno privado de desarrollo con datos ficticios.</p>
        <section aria-label="Servicios">
          <div className="flex flex-wrap gap-4 items-center justify-between p-6">
            <div>
              <h2>
                {health?.status === 'ok'
                  ? 'Todos los servicios disponibles'
                  : health
                    ? 'Base de datos sin conexión'
                    : 'No se pudo verificar la API'}
              </h2>
              <p className="text-sm mt-1">
                {health
                  ? 'Consulta de la API a las ' +
                    new Date(health.checkedAt).toLocaleTimeString('es-VE', {
                      timeZone: 'America/Caracas',
                    }) +
                    ' · Caracas'
                  : 'Comprueba que el backend esté en ejecución.'}
              </p>
            </div>
            <form action="/estado" method="get">
              <button className="flex items-center gap-2">
                <RefreshCw size={16} /> Volver a comprobar
              </button>
            </form>
          </div>
          <ul>
            {rows.map(({ name, icon: Icon, up, detail }) => (
              <li key={name} className="flex items-center gap-4 px-6 py-5">
                <div className="icon">
                  <Icon size={21} />
                </div>
                <div className="grow">
                  <h3>{name}</h3>
                  <p className="text-sm">{detail}</p>
                </div>
                <span className="status" data-state={String(up)}>
                  {up === null ? 'Sin verificar' : up ? 'En línea' : 'Sin conexión'}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <footer>
          <a className="underline" href="/dashboard">
            Volver al panel
          </a>{' '}
          · Kavod Tech Solutions
        </footer>
      </main>
    </div>
  );
}
