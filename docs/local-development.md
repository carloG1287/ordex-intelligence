# Desarrollo local

Abrir la raíz en VS Code con un terminal Bash o PowerShell y Docker Compose v2 o superior. En Windows usar Docker Desktop con contenedores Linux. Mantener LF en los scripts. La imagen proporciona Node 22.23.3 y pnpm 10.28.2. No se requiere cambiar las instalaciones globales.

## Preparación

1. Revisar el [inventario y el margen de recursos](infrastructure.md). Comprobar que la instancia de Docker sea la prevista. No arrancar con nombres o puertos ocupados por terceros.
2. En una copia nueva sin .env ejecutar `node scripts/setup.mjs` desde la raíz. El script genera las dos contraseñas y evita sobrescribir el archivo. No incluirlo en Git ni regenerar las contraseñas de un volumen inicializado. Los puertos de host se ajustan con WEB_PORT y API_PORT.
3. Usar el pnpm-lock.yaml del repositorio. No mezclar dependencias de cachés provisionales ni copiar node_modules de otro equipo. Para verificar con Docker, seguir [pruebas](testing.md). Con Node 22 y pnpm disponibles en una copia limpia, ejecutar desde la raíz los siguientes comandos.

```sh
pnpm install --frozen-lockfile
pnpm db:generate
pnpm build
pnpm lint
pnpm typecheck
pnpm test
```

## Desarrollo con recarga de código

Para el ensayo con aplicaciones compiladas seguir [operación privada](deployment.md). Elegir una variante de Compose por vez. Ambas comparten proyecto, redes, volumen y puertos. No utilizar los comandos de desarrollo sobre una instancia compilada en ejecución.

```sh
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.dev.yml config --quiet
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.dev.yml build api
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.dev.yml build web
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.dev.yml up -d --wait postgres
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.dev.yml run --rm --no-deps api pnpm exec prisma migrate deploy
```

Sólo para la primera carga con tablas vacías, ejecutar el siguiente comando.

```sh
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.dev.yml run --rm --no-deps -e ALLOW_DEMO_SEED=yes api pnpm seed
```

Arrancar el resto del entorno y verificar su estado.

```sh
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.dev.yml up -d --wait api web
docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.dev.yml ps
```

Probar el dashboard en http://127.0.0.1:3100, el diagnóstico en http://127.0.0.1:3100/estado y http://127.0.0.1:4100/api/v1/health. La conexión interna se inyecta en la API. La base no posee puerto de host. Los montajes de código son de sólo lectura. Para cambios en contratos o manifiestos, reconstruir las imágenes.

Para detener sólo el proyecto usar `docker compose -p ordex-bi -f docker-compose.yml -f docker-compose.dev.yml stop`. Conservar el volumen.

Para ver la documentación de la API con la variante dev, configurar ENABLE_DOCS=true antes de crear el servicio. La variante compilada privada tiene una [configuración separada](deployment.md). Las escrituras se habilitan únicamente en una copia independiente según la [guía de seguridad](security.md). La suite financiera utiliza su propio entorno de [integración](testing.md).

El dashboard toma DEMO_DATE de la configuración de web. La fecha inicial de referencia es 2026-12-22. Tras cambiar esa variable en una copia propia, recrear sólo web para actualizar su entorno. La URL admite asOfDate y branchId para abrir un corte específico. Desde Next.js fuera de Docker, el origen predeterminado de la API es http://127.0.0.1:4100. En Compose lo establece la red de aplicación. No se requieren variables públicas de credenciales. Ver [pruebas de navegador](testing.md).
