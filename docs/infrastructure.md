# Infraestructura de referencia

## Desarrollo local

El proyecto Compose ordex-bi usa tres servicios. La web Next.js recibe tráfico en loopback y sólo comparte la red de aplicación con NestJS. La API se conecta por una segunda red interna a PostgreSQL 17. El volumen de datos es persistente. Reservar los nombres de los recursos para una única copia local. Si hay colisiones, usar un entorno Docker aislado.

Los límites de memoria y CPU, la rotación de logs, los puertos locales y las sondas se definen en docker-compose.yml. Los procesos de aplicación se ejecutan sin privilegios. Construir las imágenes secuencialmente. Las pruebas financieras crean su propio PostgreSQL con almacenamiento temporal, sin volúmenes compartidos ni puertos publicados.

## Demostración web

El proyecto Next.js se puede compilar por separado. En la topología propuesta, el navegador consulta el mismo origen y el servidor hace solicitudes HTTPS autenticadas a un lector NestJS. Un proxy limita los métodos y rutas. El lector usa una cuenta exclusiva con permisos de consulta. El servidor de desarrollo y su documentación no forman parte del recorrido público.

Ver [operación](deployment.md), [seguridad](security.md) y [arquitectura](architecture.md). La configuración del proxy es una propuesta sin aplicar.
