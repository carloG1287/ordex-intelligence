# Estado de implementación

## Fase 5.1 · Preparación de la demostración

La presentación en español vive en /, el dashboard de siete vistas en /dashboard y la explicación técnica en /architecture. El diagnóstico /estado pertenece al entorno local. La web usa un adaptador de consultas de origen fijo. El lector opcional bloquea mutaciones y requiere autenticación de servicio. La configuración de referencia está en apps/web/netlify.toml, docker-compose.demo.yml y la [decisión 0004](docs/decisions/0004-public-demo.md).

La demostración utiliza datos sintéticos. La base de prueba es temporal y separada. La compilación y los ensayos locales no representan un despliegue. Quedan pendientes autorización de publicación, aprovisionamiento del lector, configuración de dominios, TLS y pruebas entre proveedores. No iniciar la fase 6 antes de la revisión.

## Capacidades disponibles

| Fase  | Resultado                                                                              | Referencia                                    |
| ----- | -------------------------------------------------------------------------------------- | --------------------------------------------- |
| 0–2   | Monorepo pnpm, TypeScript estricto, Next.js, NestJS y Compose                          | [Desarrollo](docs/local-development.md)       |
| 3–3.1 | Esquema, migraciones, semilla reproducible y comprobación SQL                          | [Modelo](docs/database.md)                    |
| 4     | Motor transaccional, pagos, reversiones, concurrencia y consultas históricas           | [Reglas](docs/business-rules.md)              |
| 5     | Filtros, indicadores al corte, gráficos, series mensuales y tablas de lectura          | [Dashboard](docs/decisions/0003-dashboard.md) |
| 5.1   | Presentación, adaptación de servidor, protección de consultas y documentación bilingüe | [Pruebas](docs/testing.md)                    |

La selección de sucursales admite cien opciones. Los límites de solicitudes se aplican por proceso. La aplicación no ofrece sesiones individuales, edición en la web, importación de datos ni procesamiento de documentos. Ver [hoja de ruta](ROADMAP.md).
