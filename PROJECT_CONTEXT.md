# Ordex Intelligence

Kavod Tech Solutions desarrolla una plataforma independiente de análisis de financiamientos y cobros. Carlos Eduardo Delgado González es su autor. Todo el recorrido usa datos sintéticos. Se separan la demostración de lectura, las operaciones de desarrollo y las pruebas con escritura.

La aplicación Next.js, la API NestJS y el contrato compartido viven en un monorepo pnpm. PostgreSQL almacena los hechos financieros. Prisma gestiona las migraciones y transacciones. La vista de Business Intelligence reconstruye la cartera a una fecha de corte.

La arquitectura admite Compose local y la compilación separada de Next.js para Netlify. Ver la [decisión sobre la demostración](docs/decisions/0004-public-demo.md). Mantener código e identificadores en inglés, interfaz y documentación técnica en español y ambos README sincronizados. Usar UTF-8, eventos UTC, calendario America/Caracas y decimales USD.

Revisar [reglas](AGENTS.md), [estado](PROGRESS.md) y [hoja de ruta](ROADMAP.md) antes de realizar cambios.
