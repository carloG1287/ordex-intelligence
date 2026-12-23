# 0001 · Base tecnológica de la demostración

Elegimos Node 22.23.3, dentro de una [línea LTS de Node](https://nodejs.org/en/about/previous-releases) compatible con [Prisma 6](https://www.prisma.io/docs/orm/v6/reference/system-requirements). Docker utiliza la imagen node:22.23.3-bookworm.

| Componente   | Selección                                                                               |
| ------------ | --------------------------------------------------------------------------------------- |
| Gestor       | pnpm 10.28.2                                                                            |
| Herramientas | TypeScript 5.9.3, ESLint 9.39.4, typescript-eslint 8.59.1, Prettier 3.8.3               |
| Web          | Next.js 15.5.31, React y React DOM 19.2.8, Tailwind 4.1.12, Geist 1.4.2, Lucide 0.544.0 |
| API          | NestJS 11.1.11, Swagger 11.2.3, Zod 3.25.76                                             |
| Datos        | Prisma y cliente 6.19.3, postgres:17-bookworm                                           |
| Pruebas      | Node test, PGlite 0.4.3, Jest 29.7.0 y Supertest 7.2.2                                  |

Las versiones directas están en los manifiestos. El archivo pnpm-lock.yaml conserva las resoluciones transitivas. Construir siempre con instalación congelada. El registro señaló obsolescencia de ESLint 9, glob 7.2.3 e inflight 1.0.6. Planificar la actualización compatible sin cambiar el conjunto de referencia durante esta validación.

[PGlite](https://pglite.dev/docs/api) permite probar SQL de forma aislada y sin sockets. El servicio PostgreSQL de Compose se verifica por separado con migraciones de Prisma, consultas de sólo lectura y solicitudes HTTP. Cada prueba embebida dispone de una base nueva y nunca modifica el volumen de la demostración.

La semilla SQL ejecuta operaciones en conjunto con parámetros de sesión locales a la transacción. Así se prueba el mismo bloque SQL que ejecutará Prisma sin duplicar reglas en otro lenguaje. El generador depende de PostgreSQL.
