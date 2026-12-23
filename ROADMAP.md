# Hoja de ruta de Ordex Intelligence

Cada casilla representa trabajo verificable. Los bloqueos y las evidencias se detallan en PROGRESS.md. La fase 3.1 verifica las tareas pendientes de las fases 0 a 3. La fase 5 cubre el dashboard de lectura aprobado. Se requiere revisión antes de iniciar la 6.

## 0 · Auditoría

- [x] Comprobar directorio, permisos, sistema, CPU, carga, RAM, swap, disco, inodos y herramientas.
- [x] Confirmar puertos del host e inventariar proyectos, contenedores, redes, volúmenes y consumo de Docker.
- [x] Registrar límites, estimaciones y resultados sanitizados.

## 1 · Inicialización

- [x] Crear repositorio Git propio y comprobar identidad antes de confirmar hitos.
- [x] Estructurar workspaces pnpm, TypeScript estricto, ESLint, Prettier y scripts.
- [x] Resolver dependencias, guardar pnpm-lock.yaml y reproducir instalación congelada.
- [x] Configurar variables validadas, secretos independientes y exclusiones.
- [x] Implementar NestJS con GET /api/v1/health y consulta desde Next.js.
- [x] Verificar lint, tipos, pruebas y compilación de ambos servicios.

## 2 · Infraestructura Docker

- [x] Configurar web, api y postgres con builds por etapas, persistencia, límites, logs, reinicios y sondas.
- [x] Validar Compose dev y prod, aislamiento de redes y publicaciones de loopback.
- [x] Verificar ausencia de colisiones, construir en serie y levantar ordex-bi.
- [x] Probar salud, consumo y persistencia y contrastar el inventario externo anterior y posterior.

## 3 · Modelo y demostración

- [x] Definir esquema Prisma, migración, restricciones, índices y diagrama ER.
- [x] Crear semilla protegida configurable con 500 clientes, 5 sucursales, 700 financiamientos y doce meses de historia.
- [x] Verificar importes, cuotas, pagos, asignaciones, vencidos y estados con PostgreSQL aislado.
- [x] Ejecutar Prisma migrate deploy y seed en Compose y contrastar conteos y salud.

## 3.1 · Estabilización privada

- [x] Confirmar rama, identidad local, exclusiones, puertos y ausencia de colisiones.
- [x] Resolver dependencias con Node 22 y pnpm en Docker y verificar la instalación congelada.
- [x] Compilar ambos servicios, ejecutar lint, tipos y seis pruebas y construir las imágenes en serie.
- [x] Arrancar PostgreSQL vacío, aplicar la migración y verificar las 12 016 filas de la semilla de referencia.
- [x] Comprobar HTTP, redes, puertos, límites, recursos y estado de los servicios preexistentes.

## 4 · Backend financiero

- [x] 4.1. Implementar módulos NestJS, DTO, validación, precisión decimal, días de Caracas, auditoría y migración aditiva.
- [x] 4.2. Verificar clientes, desactivación, sucursales, financiamientos, cronogramas sin intereses y listas con búsqueda, filtros, orden y paginación.
- [x] 4.3. Probar asignación por antigüedad, parciales, duplicados, sobrepagos, reversiones, idempotencia y exclusión concurrente.
- [x] 4.4. Conciliar cartera, flujos, mora, recuperación, promedios, períodos, variación, cumplimiento, sucursales y antigüedad contra SQL.
- [x] 4.5. Habilitar Swagger sólo en desarrollo privado, exportar OpenAPI y documentar ejemplos y errores.
- [x] 4.6. Probar la API con Jest y Supertest en PostgreSQL aislado, medir cobertura, revisar planes y comprobar el entorno privado.

## 5 · Dashboard

- [x] Implementar la composición aprobada con React, Next.js, Geist, Tailwind, Shadcn UI, Lucide, SVG y controles nativos accesibles.
- [x] Integrar Recharts, TanStack Query y Table, React Hook Form y Zod con la API de consulta. Mantener salud en /estado.
- [x] Probar menú colapsable y móvil, tema persistente, filtros en URL, teclado, diseño adaptable, carga, vacío y reintento.
- [x] Verificar KPI, clientes activos, evolución, distribución, estados, movimientos y alertas contra consultas reales y rotular datos ficticios.
- [x] Comprobar siete vistas de lectura, capturas de Chromium y actualización aislada de web sin cambios en los demás servicios.

La espera de los cuatro indicadores usa Skeleton de Shadcn UI y conserva la cuadrícula en todos los tamaños.

## 5.1 · Portafolio y demostración de lectura

- [x] Separar portada, dashboard y guía de arquitectura.
- [x] Preparar el build web por separado y proponer proxy HTTPS con autenticación entre servidores.
- [x] Revisar privacidad, documentación bilingüe e historial de publicación independiente.
- [ ] Autorizar el primer envío, aprovisionar el lector y verificar los dominios después de la activación.

## 6 · Operaciones

- [ ] Implementar CRUD, ficha e historial de cliente y consulta de saldos.
- [ ] Registrar contratos, generar cuotas, cobrar y revertir pagos.
- [ ] Comprobar persistencia y actualización de consultas e indicadores tras cada cambio.

## 7 · Acceso y auditoría

- [ ] Implementar usuarios, JWT, hash, sesiones, expiración y RBAC ADMIN, ANALYST, OPERATOR y DEMO.
- [ ] Probar permisos en servidor, límites de solicitudes, CORS, CSRF cuando aplique, auditoría y registros sanitizados.
- [ ] Aislar interacciones de visitantes para impedir cambios permanentes compartidos.

## 8 · Data Hub

- [ ] Crear ImportBatch e ImportRow, plantillas y muestras CSV válidas e inválidas de clientes, financiamientos y pagos.
- [ ] Previsualizar, mapear, normalizar, validar relaciones y duplicados y confirmar antes de escribir.
- [ ] Probar reimportación idempotente, historial, informes de errores y protección contra fórmulas.

## 9 · Document Intelligence

- [ ] Crear Document, validar tamaño y tipos y tratar contenido como datos no confiables.
- [ ] Implementar OcrProvider y LlmProvider con MockOcrProvider y MockLlmProvider por defecto, simulación visible y sin envíos externos.
- [ ] Validar JSON con referencia, fecha, importe, moneda, cliente y emisor, conservar ausencias y marcar inconsistencias.
- [ ] Exigir revisión humana y confirmación explícita antes de persistir cualquier operación.

## 10 · Automatizaciones e informes

- [ ] Incorporar Notification, AutomationJob, worker, Redis interno persistente y BullMQ al necesitar cola.
- [ ] Probar vencimientos, alertas internas, resúmenes mensuales, reintentos limitados, historial e idempotencia sin envíos reales.
- [ ] Exportar CSV seguro y PDF.

## 11 · Pruebas y optimización

- [ ] Ejecutar Jest, Supertest y Playwright con base separada para altas, redondeos, pagos parciales, completos, duplicados, concurrentes, excesos y reversiones.
- [ ] Cubrir morosidad, ETL repetido, accesos, permisos, documentos y filtros de dashboard.
- [ ] Revisar N+1, índices y paginación y documentar rendimiento moderado medido en aislamiento.

## 12 · Preparación de HTTPS

- [x] Redactar propuesta Caddy en infrastructure/caddy para el subdominio de API, con diagnósticos y documentación bloqueados con red de proxy sin almacenes.
- [ ] Documentar DNS, certificados, conectividad entre contenedores, despliegue, reversión y verificación externa. Requerir autorización para intervenir.

## 13 · Git, GitHub y VS Code

- [x] Revisar historial local, exclusiones y secretos. Mantener Conventional Commits sin push.
- [ ] Probar clonación, Docker Desktop y VS Code en Windows con rutas relativas, entorno, migraciones, seed, pruebas y builds.
- [ ] Validar GitHub Actions con instalación congelada, lint, tipos, pruebas y build sin despliegue.

## 14 · Portafolio

- [ ] Completar README con problema, solución, arquitectura, stack, datos, ETL, OCR/LLM, API, instalación, pruebas, límites y decisiones.
- [x] Incorporar capturas reales y guía técnica de tres minutos. Revisar privacidad y evidencia.

## Cierre de cada fase

- [ ] En cada hito revisar cambios, secretos, estado Git, lint, tipos, pruebas, build aplicable, salud, consumo y servicios externos. Actualizar memoria y registrar cualquier comprobación pendiente.
