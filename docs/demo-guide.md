# Demostración técnica en tres minutos

Abrir la [aplicación local](deployment.md) y pulsar Explorar demostración. Todo el recorrido usa datos sintéticos y consultas de lectura.

## Primer minuto · Del capital al saldo vencido

Mostrar Resumen ejecutivo con todas las sucursales al 22 de diciembre de 2026. Del principal de 907 415,50 USD se han cobrado 527 859,53 USD. Los 379 555,97 USD pendientes incluyen 133 261,40 USD vencidos. La morosidad es el 35,11 % del saldo.

Recorrer la leyenda con el ratón o el teclado. Cada tramo muestra su porcentaje de cartera en el centro de la dona. Salir con Escape. El tramo de más de 90 días pesa 22,27 % sobre la cartera y 63,43 % sobre la deuda vencida. Explicar la diferencia de denominadores y señalar los 310 vencimientos de los próximos 30 días, incluido el corte.

## Segundo minuto · De una sucursal a un período

Seleccionar Centro en el filtro o en la barra correspondiente. Comprobar el saldo de 77 285,24 USD. El cumplimiento relaciona las cantidades aplicadas con las cuotas programadas en el período rotulado. Cambiar el corte al 30 de junio y comprobar el cambio de indicadores y la URL. Usar Restablecer filtros.

Abrir Analítica y desplegar Ver cifras mensuales. La serie de doce meses compara colocaciones y recaudación neta. El último mes es parcial cuando el corte precede al cierre del mes. Mostrar la tabla de movimientos en Resumen y abrir Pagos para buscar una referencia.

## Tercer minuto · Del navegador a los datos

Abrir /architecture. Sólo en modo local, comprobar las tres sondas en /estado. Volver al panel, alternar el tema y contraer la barra lateral. Carlos Delgado figura como autor de la demo.

En Swagger privado, consultar /dashboard/summary y /analytics/aging con asOfDate=2026-12-22. Contrastar los cinco saldos y la cartera total. Explicar que Next.js restringe y valida las lecturas antes de devolverlas, y que las [pruebas](testing.md) comprueban el aislamiento de consultas y los reintentos. Las escrituras y la gestión de sesiones quedan fuera de esta demostración.
