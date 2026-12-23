# Historial

## Sin publicar · 2026-12-23

- Fase 5.1. Portada bilingüe del repositorio, presentación web, arquitectura, dashboard en /dashboard, build separado para Netlify y perfil opcional de consultas autenticadas. Parche Next.js 15.5.31. La configuración HTTPS queda como propuesta.

## Sin publicar · 2026-12-22

- Fase 0. Auditoría limitada, presupuesto de recursos y planificación de las fases 0 a 14.
- Fase 1. Monorepo, página de estado, sonda de API, configuración y pruebas de contrato.
- Fase 2. Compose aislado con perfiles de construcción para desarrollo y producción privada.
- Fase 3. Migración inicial, semilla sintética protegida y validación de integridad sobre PostgreSQL embebido.
- Fase 3.1. Instalación congelada en Docker con Node 22 y pnpm, pruebas completas del alcance inicial, primera migración y semilla en PostgreSQL de Compose, verificación SQL de sólo lectura y comprobación HTTP del entorno privado.
- Fase 4.1 y 4.2. API comercial con validación de DTO, desactivación lógica, cronogramas en centavos y migración incremental sin sustituir la semilla.
- Fase 4.3. Pagos distribuidos por antigüedad, bloqueo por contrato, respuestas idempotentes persistentes y reversión con auditoría.
- Fase 4.4. Consultas históricas de cartera, series temporales, rendimiento por sucursal y antigüedad en cinco tramos.
- Fase 4.5 y 4.6. Swagger privado, exportación de OpenAPI, pruebas de concurrencia y rollback sobre PostgreSQL independiente y conciliación automática por HTTP y SQL.
- Fase 5. Dashboard ejecutivo con cifras reales de la API, consultas por sucursal y corte, antigüedad, cumplimiento, evolución mensual, decisiones de cartera basadas en reglas y listados de consulta. Diagnóstico en /estado, tema oscuro y pruebas de aceptación con Chromium.
