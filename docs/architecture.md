# Arquitectura actual

```mermaid
flowchart LR
  browser[Navegador local] -->|3100 en loopback| web[Next.js]
  browser -->|4100 en loopback| api[NestJS]
  web -->|HTTP interno por app| api
  api -->|Prisma por data| pg[(PostgreSQL)]
  pg --- vol[(ordex-bi-postgres-data)]
```

El navegador solicita el dashboard en /dashboard y sus consultas a /consulta/[resource] en el mismo origen. La página de diagnóstico se conserva en /estado. El servidor de Next valida la respuesta del API con Zod y distingue un fallo de conectividad de una caída de PostgreSQL. No envía la URL interna al cliente. El contrato HealthResponse se comparte sólo como tipo. La API mantiene una instancia de Prisma y libera su conexión al cerrar.

El Dockerfile parametriza los destinos web-dev, api-dev, web-prod y api-prod, con una base común de herramientas. Las imágenes finales todavía incluyen herramientas de desarrollo para poder verificar y migrar. Antes de publicación se debe separar un ejecutor de migraciones y reducir las imágenes. La especificación de redes sigue la [referencia de Compose](https://docs.docker.com/reference/compose-file/networks/).

## Backend financiero

NestJS registra CustomersModule, BranchesModule, FinancingsModule, InstallmentsModule, PaymentsModule, PaymentAllocationsModule, DashboardModule, AnalyticsModule y AuditModule. CoreModule comparte Prisma y la gestión de solicitudes financieras. ReportsModule comparte lecturas y resúmenes. Cada petición entra por un controlador, se valida con DTO y pasa a un servicio. El filtro de errores responde sin detalles del motor SQL.

- `domain.ts` implementa fechas, períodos, cronograma y aritmética decimal. `commercial.ts` administra clientes y emisión de contratos.
- `payments.ts` bloquea el contrato, distribuye los pagos y revierte sin borrar asignaciones. `infrastructure.ts` vincula la respuesta idempotente y el evento de auditoría a la misma transacción.
- `ledger.ts` prepara expresiones comunes parametrizadas con Prisma.sql. Reconstruye recibos, deuda y eventos válidos al corte. Se agrega por contrato y por cuota antes de combinar resultados. Los indicadores usan una sentencia por conjunto de métricas.
- `records.ts` aplica filtros, conteos y paginación en PostgreSQL. Los campos de orden se validan contra una lista fija. Una página vacía posterior a la primera puede requerir un conteo adicional. El detalle del pago carga sus asignaciones con una consulta de conjunto.
- `metrics.ts` agrupa por sucursal, antigüedad y calendario en PostgreSQL. El servicio calcula ratios sobre agregados. No hay consultas individuales por cada fila del listado.
- `http.ts` configura prefijo, validación, errores y OpenAPI privado. Las escrituras requieren una clave independiente. El operador técnico se determina en el servidor.

La red interna de pruebas ordex-bi-tests separa la API de integración y su PostgreSQL efímero de las dos redes de la demostración. El [dashboard](decisions/0003-dashboard.md) incorpora un adaptador web de lectura, indicadores y listados. Las sesiones, el proxy externo, las tareas asíncronas y los proveedores de IA siguen pendientes.

## Web y consultas de fase 5

```mermaid
flowchart LR
  ui["Dashboard React"] -->|GET con corte y sucursal| handler["Next.js /consulta"]
  handler -->|Origen fijo y rutas permitidas| api["NestJS /api/v1"]
  api -->|Prisma| db[(PostgreSQL)]
  handler -->|Zod| cache["TanStack Query"]
  cache --> ui
  health["Next.js /estado"] -->|GET health| api
```

El cliente solicita seis recursos en el dashboard. Las tablas de consulta y el desglose de vencimientos sólo se leen al navegar a sus vistas. Consultar los [criterios del adaptador](decisions/0003-dashboard.md) para conocer el alcance de los filtros y la política de caché.

## Variante de consulta por HTTPS

La [decisión 0004](decisions/0004-public-demo.md) separa la web alojada del servicio de consultas. El navegador obtiene la portada en /, la explicación en /architecture y el dashboard en /dashboard. La compilación no necesita una conexión a la base de datos ni la API.

```mermaid
flowchart LR
  client[Browser] -->|Same origin| app[Next.js]
  app -->|Authenticated HTTPS| proxy[Caddy]
  proxy -->|GET only| reader[NestJS reader]
  reader -->|SELECT via Prisma| data[(PostgreSQL)]
```
