# Pruebas de Ordex Intelligence

## Resultado de la fase 3.1

El 22 de diciembre de 2026 se validó la instalación congelada con Node 22.23.3 y pnpm 10.28.2 en Docker. Pasaron Prisma validate y generate, la compilación secuencial de NestJS y Next.js, ESLint y el chequeo estricto de tipos de ambas aplicaciones. El lint se ejecutó por separado del build de Next.

| Suite              | Resultado | Duración observada |
| ------------------ | --------- | -----------------: |
| Node Test          | 4/4       |            22,70 s |
| Jest con Supertest | 2/2       |            15,44 s |

Node avisó de la detección automática de módulos al ejecutar los tests TypeScript. El registro marcó ESLint 9 y dos dependencias transitivas como obsoletas. Estos avisos no interrumpieron la ejecución.

En la variante compilada, los tres contenedores respondieron a sus sondas. Dos transacciones de sólo lectura en PostgreSQL 17.12 validaron 12 016 registros y una migración aplicada. La API contó 500 clientes por Prisma. Hubo respuestas HTTP 200 desde el host y desde la red de la aplicación. Al probar TCP sobre la dirección interna del mismo PostgreSQL, la API pudo conectarse y la web agotó el tiempo de espera. La inspección de redes confirmó que sólo la API pertenece a ambas.

## Reproducción en un contenedor de pruebas

Desde la raíz y tras comprobar que los nombres pertenezcan a este proyecto, construir la etapa tools y ejecutar los comandos en un contenedor temporal sin montajes, sin conexiones externas y con límites de recursos. La URL de validación sólo identifica el proveedor y el esquema para Prisma. Esta ejecución no tiene acceso al servicio de datos.

```sh
docker build -f infrastructure/docker/Dockerfile --target tools -t ordex-bi-tools:5.1 .
docker run --rm --name ordex-bi-verify-4 --network none --cpus=1 --memory=1900m --cap-drop ALL --security-opt no-new-privileges:true ordex-bi-tools:5.1 sh -ec 'DATABASE_URL=postgresql://ordex_demo@postgres:5432/ordex_bi_demo pnpm db:validate && pnpm build && pnpm lint && pnpm typecheck && pnpm test'
```

## Pruebas aisladas

Tras instalar las dependencias y generar el cliente, ejecutar `pnpm test:db` para las cuatro pruebas sin red. La suite Node abre un PostgreSQL 17.5 de PGlite en memoria, crea su propia base, aplica la migración con el rol limitado, carga la semilla y comprueba el contenido. No requiere DATABASE_URL ni se conecta a la base del servicio. Cubre parámetros, rechazo de base y rol equivocados, repetición, fecha bisiesta, sumas exactas, orden de pagos, cuotas parciales, vencidas, FK, importes inválidos, referencias duplicadas y respuestas de salud simuladas. `pnpm test` añade la prueba Nest con Supertest. Las pruebas financieras con PostgreSQL requieren el procedimiento independiente de la fase 4. En la fase 5 se incorporó Playwright para la interfaz.

La copia embebida de la fase 3 se excluye de Git. El script inspect-demo.mjs sólo es aplicable cuando se dispone de esa copia. Ningún contenedor del entorno la utiliza.

## Verificación de Compose

Con Docker Compose instalado se puede verificar la configuración sin contactar al daemon. El siguiente comando usa sólo valores de ejemplo.

```sh
for mode in dev prod; do
  docker compose -p ordex-bi --env-file .env.example -f docker-compose.yml -f docker-compose.$mode.yml config --format json | node scripts/check-compose.mjs "$mode"
done
```

La salida renderizada se pasa al verificador, que comprueba aislamiento, privilegios, red interna, publicaciones, memoria, CPU, rotación y destinos de build. El resultado no sustituye la verificación de los contenedores.

## Aceptación con PostgreSQL real

Seguir [operación privada](deployment.md). El script tests/verify-demo.sql se ejecuta con psql en una transacción de sólo lectura. Comprueba el destino y el rol de conexión, el historial de Prisma, los conteos de las nueve tablas originales, la semilla y la fecha originales, doce meses de actividad y las conciliaciones entre contratos, cuotas, pagos y asignaciones. Cualquier diferencia debe interrumpir la aceptación. No ejecutar la suite de escritura sobre el volumen persistente.

La respuesta de /api/v1/health debe ser HTTP 200 con status=ok, database=up y fecha ISO. La página /estado debe confirmar los tres servicios y la web debe alcanzar la API por el nombre interno. Verificar también el aislamiento de red y los puertos publicados.

## Fase 4 · Motor financiero con PostgreSQL real

Desde la raíz usar una terminal Bash con Docker Compose y OpenSSL. Confirmar que el nombre de la red de pruebas y los nombres de los contenedores estén libres o pertenezcan al proyecto. Construir la imagen actual antes de ejecutar la suite. En una copia con dependencias locales ejecutar también `pnpm format:check`. El contexto del Dockerfile omite documentos y archivos internos.

```sh
docker build --target tools -t ordex-bi-tools:5.1 -f infrastructure/docker/Dockerfile .
docker run --rm --name ordex-bi-check-4 --network none --memory=1800m --cpus=1 --cap-drop ALL --security-opt no-new-privileges:true ordex-bi-tools:5.1 sh -ec 'pnpm lint && pnpm typecheck && pnpm --filter @ordex-bi/api build && pnpm test:db'
sh scripts/test-postgres.sh
docker run --rm --name ordex-bi-check-4 --network none --memory=1800m --cpus=1 --cap-drop ALL --security-opt no-new-privileges:true ordex-bi-tools:5.1 pnpm --filter @ordex-bi/web build
```

El script lanza únicamente test-db y test-api en ordex-bi-tests, una red interna sin puertos publicados. No monta el volumen de demostración. Genera un secreto efímero, rechaza una instancia de pruebas ya activa y usa tmpfs para los datos. Antes de migrar exige NODE_ENV=test, INTEGRATION=true y el destino exacto del servicio temporal. Antes de crear datos Jest comprueba también la base y el rol mediante SQL. Al terminar se detiene test-db y se libera su almacenamiento temporal. El contenedor detenido puede figurar en el inventario de Compose.

La cobertura incluye todos los archivos TypeScript de src en la API. Jest verifica reglas de calendario y precisión, estados al corte, antigüedad y errores. Supertest usa el servidor Nest con PostgreSQL real para las transacciones. Se envían dos cobros simultáneos contra una misma deuda, dos reintentos con la misma clave y dos reversiones del mismo pago. En la prueba de rollback se fuerza un fallo SQL al escribir la auditoría, se comprueba que tampoco queden pagos, asignaciones ni claves y se verifica que el reintento tenga éxito. La sonda 503 se ensaya por separado con un doble.

### Conciliación de sólo lectura

La [instalación local](deployment.md) verifica primero tests/verify-demo.sql. Luego test/reconcile.mjs compara el JSON de la API compilada con sumas independientes de PostgreSQL en una transacción READ ONLY y REPEATABLE READ. Exige la base y rol de la demostración original. Las consultas HTTP usan conexiones separadas, por lo que se ejecuta sobre la referencia en reposo. El corte es 2026-12-22. La verificación falla si la semilla fue alterada. No recargarla para resolver diferencias.

Se verificaron 500 clientes, 700 contratos, 5244 cuotas, 2781 pagos y 2781 asignaciones. Las cinco sucursales y los doce meses conciliaron con 907 415,50 USD de principal y 527 859,53 USD cobrados. Los cinco tramos de antigüedad sumaron 379 555,97 USD. Los tramos vencidos sumaron 133 261,40 USD.

El verificador ejecuta EXPLAIN ANALYZE con BUFFERS para el resumen, una agrupación equivalente por edad y las cuotas de un contrato. En el conjunto sintético, PostgreSQL recorrió secuencialmente las tablas para las agregaciones globales. La consulta selectiva aprovechó claves de contrato, cliente, pagos, cuotas y asignaciones. Los resultados de latencia son muestras locales con acceso secuencial y caché caliente. No constituyen una prueba de estrés ni una garantía de capacidad.

### Resultados de fase 4

El 22 de diciembre de 2026 pasaron ESLint, tipos, compilaciones secuenciales NestJS y Next.js, 4 de 4 pruebas de Node (23,13 s) y 38 de 38 de Jest (37,16 s). De estas últimas, 13 son pruebas de dominio, 2 de salud y configuración y 23 de integración. La ejecución con PostgreSQL aplicó las dos migraciones en la base temporal.

| Cobertura Jest de apps/api/src | Porcentaje |
| ------------------------------ | ---------: |
| Sentencias                     |    95,50 % |
| Ramas                          |    88,67 % |
| Funciones                      |    98,46 % |
| Líneas                         |    95,42 % |

La medición incluye main.ts, que se ejecuta fuera de Jest en el contenedor de la API. No representa cobertura de frontend ni de SQL. Se verificaron por HTTP el estado de la web, la conexión de la API con PostgreSQL, Swagger y las exportaciones JSON y YAML.

En tres GET consecutivos por ruta sobre loopback, con corte 2026-12-22, las medianas fueron 136,62 ms para dashboard/summary, 66,17 ms para dashboard/branches, 53,04 ms para analytics/trends y 45,83 ms para analytics/aging. El plan de resumen midió 161,735 ms, la agrupación por edad 35,357 ms y la consulta selectiva de cuotas 0,626 ms. Las muestras SQL y HTTP son ejecuciones diferentes.

## Fase 5 · Aceptación del dashboard

Ejecutar desde la raíz con Node 22, pnpm y el lockfile instalado. Usar un entorno con las bibliotecas de Chromium ya disponibles. La descarga del navegador se limita a la carpeta ignorada del proyecto.

```sh
pnpm test:dashboard
export PLAYWRIGHT_BROWSERS_PATH="$PWD/.local/fase5/browsers"
pnpm exec playwright install chromium --only-shell
pnpm test:browser
```

En PowerShell se puede definir la variable mediante `$env:PLAYWRIGHT_BROWSERS_PATH = "$PWD/.local/fase5/browsers"`. La prueba usa la web en 127.0.0.1:3100 y admite DASHBOARD_ORIGIN para otro puerto de loopback. Presupone el corte de referencia del 22 de diciembre de 2026 con la semilla 42307. No lanza servidores ni modifica datos.

Las pruebas de Node validan precisión monetaria, fórmulas, fechas de Caracas, rechazo de respuestas incompletas y disponibilidad de lecturas en OpenAPI. La suite de navegador valida los cuatro indicadores, los tramos y cumplimientos, los dos mensajes, el cambio de sucursal y fecha, la restauración, la persistencia de URL y tema, los resultados vacíos, el teclado y la navegación de consulta. Para verificar la carga, Playwright retiene la primera petición de resumen y comprueba las cuatro tarjetas sin importes antes de liberar la consulta real. Para verificar un fallo parcial, Playwright intercepta una sola respuesta de antigüedad y comprueba el reintento con la API real.

Las capturas se guardan en .local/dashboard-tests y están excluidas del repositorio. Se comprueban escritorio a 1586 × 992 y 1366 × 768, móvil a 390 × 844, tema oscuro y desbordamiento en tamaños intermedios. La prueba de salud comprueba la ruta /estado y las tres respuestas «En línea».

### Resultados de fase 5

El 22 de diciembre de 2026 pasaron lint, typecheck, compilación de Next.js y la ejecución sin red de 4 pruebas Node de configuración, semilla y salud, 6 pruebas de dashboard y 15 de Jest. Las 23 pruebas de escritura con PostgreSQL de la fase 4 se omitieron en esta ejecución sin red. La API financiera permaneció sin cambios. El recorrido Playwright sobre la web compilada pasó con datos reales de la API de demostración. Se verificaron las siete vistas, el enlace a las cuotas de los próximos 30 días, la restauración de filtros y la protección de rutas del adaptador.

Se comparó el resultado de Chromium con el diseño aprobado. La franja de análisis quedó visible en ambas resoluciones de escritorio y las comprobaciones de desbordamiento pasaron entre 320 y 1586 px. Se mantuvieron los nombres de sucursales del backend y se añadió el período de cumplimiento junto al gráfico. No hay medición de cobertura del frontend ni pruebas en Firefox o WebKit en este hito.

## Fase 5.1 · Presentación y aislamiento

El 23 de diciembre de 2026 pasaron 4 pruebas de configuración, salud y semilla, 8 de interfaz y comunicación, y 42 de Jest, incluidas 24 con PostgreSQL temporal. Jest midió 95,61 % en sentencias, 88,39 % en ramas, 98,52 % en funciones y 95,69 % en líneas de la API. La cobertura no incluye interfaz, SQL ni infraestructura.

Tras compilar la aplicación web con el procedimiento anterior y disponer de Chromium, ejecutar `pnpm test:showcase`. Inicia una instancia temporal de Next.js en loopback en el puerto 3152. Genera un marcador aleatorio y usa una URL deliberadamente inválida para comprobar el cierre seguro sin contactar con ningún origen público. Comprueba los enlaces y la vista previa en ambos temas, la ausencia de diagnósticos y escrituras y los recursos del navegador. La prueba del dashboard requiere por separado una compilación local con la API de demostración en ejecución.

En Chromium se revisaron 127 respuestas y 22 archivos estáticos de la variante alojada. No se encontró el marcador del servidor. El dashboard conservó sus seis capturas de referencia de la fase 5. En la suite de integración, las once rutas de consulta devolvieron 200 con autenticación. Se verificaron también denegaciones, validaciones y límites de solicitudes. Caddy validó la propuesta de manera aislada. Las pruebas entre proveedores y la emisión de certificados requieren activar la infraestructura propuesta.
