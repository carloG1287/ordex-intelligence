# Ordex Intelligence

**Inteligencia financiera para carteras de financiamiento** · Kavod Tech Solutions
Carlos Eduardo Delgado González · Full Stack Software Engineer

[English](README.md) · [Arquitectura](docs/architecture.md) · [Contrato API](docs/openapi.json) · [Guía de demostración](docs/demo-guide.md)

¿Cuánto capital falta por cobrar? ¿Qué parte ya está vencida? ¿Qué sucursales cumplieron con la recaudación prevista? Ordex Intelligence responde a partir de un mismo registro de operaciones. Elige sucursal y fecha para explorar **700 financiamientos sin intereses en cinco sucursales**. Todos los datos son ficticios.

![Captura real con saldos, antigüedad de cartera y cumplimiento](apps/web/public/dashboard.png)

<details>
<summary>Modo oscuro</summary>

![Ordex Intelligence en modo oscuro](apps/web/public/dashboard-dark.png)

</details>

## Estado del producto

La presentación y la guía técnica acompañan un dashboard de lectura con siete vistas. Incluye resumen ejecutivo, analítica, sucursales, clientes, financiamientos, cuotas y pagos. Los filtros se conservan al recargar. La serie mensual ofrece una alternativa tabular.

La API financiera ofrece escritura en desarrollo aislado. La modalidad de demostración alojada sólo admite lecturas autenticadas entre servicios. Quedan pendientes el alojamiento y la activación de dominios.

## Arquitectura

```mermaid
flowchart LR
  Navegador -->|GET al mismo origen| Next[Next.js App Router]
  Next -->|Red local| API[NestJS]
  Next -.->|HTTPS propuesto| Proxy[Caddy]
  Proxy -.-> Reader[Lector NestJS]
  API --> Prisma
  Reader --> Prisma
  Prisma --> Pg[(PostgreSQL)]
```

| Capa                 | Tecnología                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------- |
| Web                  | Next.js 15, React 19, Tailwind CSS, Geist, shadcn/ui, Lucide, Recharts                         |
| Interacción          | TanStack Query y Table, React Hook Form, Zod                                                   |
| Datos                | NestJS 11, Prisma 6, PostgreSQL 17, OpenAPI                                                    |
| Desarrollo y pruebas | Node.js 22, pnpm workspaces, TypeScript estricto, Docker Compose, Jest, Supertest y Playwright |

## Motor financiero

Un contrato de 1.000,00 USD produce tres cuotas de 333,33, 333,33 y 333,34 USD. Cada pago cubre primero la cuota pendiente más antigua. Una transacción de PostgreSQL guarda el recibo, las asignaciones, los saldos, el evento de auditoría y la respuesta idempotente.

El bloqueo asesor transaccional ordena las solicitudes con una misma clave. Repetir el contenido recupera el resultado anterior. Cambiarlo devuelve HTTP 409. El bloqueo de la fila del contrato protege el saldo frente a cobros concurrentes. La reversión conserva las asignaciones y afecta al histórico a partir de su fecha efectiva.

```mermaid
erDiagram
  Branch ||--o{ Customer : registra
  Branch ||--o{ Financing : emite
  Customer ||--o{ Financing : firma
  Financing ||--|{ Installment : programa
  Financing ||--o{ Payment : recibe
  Payment ||--|{ PaymentAllocation : distribuye
  Installment ||--o{ PaymentAllocation : recibe
```

Al 22 de diciembre de 2026, los 907.415,50 USD financiados menos los 527.859,53 USD recaudados dan **379.555,97 USD pendientes**. Los cinco tramos de antigüedad concilian con ese saldo. La cartera vencida era de 133.261,40 USD. [Modelo de datos](docs/database.md) · [Reglas](docs/business-rules.md)

## Instalación local

Usa una copia nueva con Node.js 22.23.3 y Docker Compose v2 para contenedores Linux. Reserva los puertos locales 3100 y 4100 y el nombre de proyecto ordex-bi. El generador crea credenciales aleatorias y se niega a sobrescribir la configuración. Aplica esta secuencia de migración y carga sólo a una base nueva.

```sh
git clone https://github.com/carloG1287/ordex-intelligence.git
cd ordex-intelligence
node scripts/setup.mjs
docker compose -p ordex-bi build api
docker compose -p ordex-bi build web
docker compose -p ordex-bi up -d --wait postgres
docker compose -p ordex-bi run --rm --no-deps api pnpm exec prisma migrate deploy
docker compose -p ordex-bi run --rm --no-deps -e ALLOW_DEMO_SEED=yes api pnpm seed
docker compose -p ordex-bi up -d --wait api web
```

Abre la [presentación](http://127.0.0.1:3100/), el [dashboard](http://127.0.0.1:3100/dashboard), la [guía técnica](http://127.0.0.1:3100/architecture) o el [estado local](http://127.0.0.1:3100/estado). Detén los servicios con `docker compose -p ordex-bi stop`. Para reiniciar usa `docker compose -p ordex-bi up -d --wait` y mantén el entorno y el volumen originales.

## API y verificación

Consulta la [guía REST](docs/api.md) y el [contrato OpenAPI](docs/openapi.json). Prueba [el resumen de cartera](http://127.0.0.1:4100/api/v1/dashboard/summary?asOfDate=2026-12-22) en local. Swagger interactivo requiere la variante de desarrollo privado.

Con pnpm 10.28.2, ejecuta desde la raíz. La integración requiere una terminal POSIX, OpenSSL y Docker. Sólo migra una base temporal independiente.

```sh
pnpm install --frozen-lockfile
pnpm db:generate
pnpm lint
pnpm typecheck
pnpm build
pnpm test
docker build --target tools -t ordex-bi-tools:5.1 -f infrastructure/docker/Dockerfile .
sh scripts/test-postgres.sh
```

Pasaron **12 pruebas de Node y 42 de Jest**, incluidas concurrencia, rollback y consultas autenticadas en PostgreSQL. Jest midió 95,69 % de cobertura de líneas de la API. Chromium verificó las siete vistas, filtros, espera, recuperación, teclado y temas. [Reproducción](docs/testing.md) · [Propuesta de alojamiento](docs/deployment.md)

## Próximos hitos

Flujos comerciales auditados, acceso individual, importación CSV validada y procesamiento de documentos con revisión humana. Consulta el alcance en la [hoja de ruta pública](ROADMAP.md).

© 2026 Kavod Tech Solutions. Todos los derechos reservados. Cada componente de terceros conserva sus avisos originales.
