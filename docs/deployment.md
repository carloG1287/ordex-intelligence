# Operación privada con imágenes compiladas

La variante docker-compose.prod.yml ejecuta los artefactos compilados, mantiene web y API en loopback y deshabilita Swagger. La demostración no necesita proxy, publicación, HTTPS ni cambios de red externos. No combinar las variantes dev y prod sobre la misma instancia.

## Primera puesta en marcha

Completar la [preparación](local-development.md) y las [pruebas](testing.md). Confirmar nombres, puertos y recursos antes de ejecutar los siguientes pasos desde la raíz. Detenerse si falla un comando.

```sh
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.prod.yml config --quiet
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.prod.yml build api
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.prod.yml build web
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.prod.yml up -d --no-deps --wait postgres
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.prod.yml run --rm --no-deps api pnpm exec prisma migrate deploy
```

Sólo para la primera carga de la base de demostración vacía, usar la autorización puntual de la semilla. No persistir ALLOW_DEMO_SEED en .env.

```sh
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.prod.yml run --rm --no-deps -e ALLOW_DEMO_SEED=yes api pnpm seed
```

La verificación SQL está destinada a la semilla 42307 con corte 2026-12-22. Usar Bash para la redirección. En PowerShell se puede usar `Get-Content -Raw tests/verify-demo.sql` y canalizar el resultado al comando de Compose en lugar de la redirección.

```sh
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.prod.yml exec -T postgres psql -X -U ordex_demo -d ordex_bi_demo < tests/verify-demo.sql
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.prod.yml up -d --wait api web
```

## Comprobaciones del operador

```sh
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.prod.yml ps
curl -fsS http://127.0.0.1:4100/api/v1/health
curl -fsS http://127.0.0.1:3100/dashboard | grep -o 'Resumen ejecutivo'
curl -fsS http://127.0.0.1:3100/estado | grep -o 'Todos los servicios disponibles'
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.prod.yml stats --no-stream
```

Confirmar las publicaciones exclusivas de loopback y comparar estado y consumo externos con el registro previo. Ante degradación detener sólo ordex-bi mediante `docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.prod.yml stop`, conservar el volumen y revisar los registros del proyecto sin exponer secretos. Una nueva puesta en marcha sobre el mismo volumen sólo requiere `up -d --wait` de la misma variante si no hay cambios de código o migración. Omitir la semilla.

## Variantes locales

Para consultar Swagger en una instalación propia añadir docker-compose.private.yml después de docker-compose.prod.yml en los comandos de Compose. Nunca conectar esa API al proxy de la demostración. La interfaz está en /dashboard, la presentación en / y la explicación técnica en /architecture.

## Compilación independiente con Netlify

Configurar el [monorepo](https://docs.netlify.com/build/configure-builds/monorepos/) con la base predeterminada en la raíz y seleccionar apps/web como Package directory en la interfaz. El archivo apps/web/netlify.toml define el comando y la salida relativos a la base.

| Parámetro              | Configuración                                          |
| ---------------------- | ------------------------------------------------------ |
| Runtime de compilación | Node.js 22.23.3 y pnpm 10.28.2 mediante packageManager |
| Instalación automática | pnpm install --frozen-lockfile --shamefully-hoist      |
| Build                  | pnpm --filter @ordex-bi/web build                      |
| Publish                | apps/web/.next                                         |
| Rama propuesta         | main                                                   |

El [adaptador de Next.js](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/) conserva los Route Handlers. No exportar HTML estático ni servir el directorio de compilación directamente. La [instalación de dependencias](https://docs.netlify.com/build/configure-builds/manage-dependencies/) parte del lockfile en la raíz. No requiere generar Prisma para compilar la web.

Configurar PUBLIC_DEMO_MODE, API_BASE_URL, DEMO_API_TOKEN y DEMO_DATE en el contexto de producción, con alcance de [Functions](https://docs.netlify.com/build/functions/environment-variables/). Limitar los secretos a ejecución de funciones si el plan lo permite. Desactivar despliegues de otras ramas y vistas previas de contribuciones sin revisar. No compartir secretos con builds no confiables. El archivo TOML no contiene credenciales.

## Lector de demostración

docker-compose.demo.yml añade un servicio optativo con el perfil demo. Requiere un rol PostgreSQL independiente con permisos SELECT y credenciales de servicio nuevas. El proxy dedicado se conecta únicamente a la red demo-proxy del lector. Nunca publicar directamente un puerto para este servicio. La [propuesta Caddy](../infrastructure/caddy/Caddyfile.proposed) restringe método y rutas. Validar por separado y después junto con la configuración efectiva en un entorno de ensayo. Hacer copia y preparar restauración antes de cambiar un proxy. La validación local no implica activación ni emisión de certificados.

Comprobar acceso autenticado a una lectura, rechazo sin credencial, denegación de mutaciones, diagnósticos y documentación y ausencia de secretos en el cliente. Para revertir, retirar el tráfico del lector, restaurar la configuración de proxy previamente validada, detener sólo el lector, revocar sus credenciales y restaurar la revisión anterior de la web. Conservar la base y el entorno local.
