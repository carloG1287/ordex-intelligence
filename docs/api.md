# API REST financiera v1

Base privada `http://127.0.0.1:4100/api/v1` en [desarrollo local](deployment.md). Las fechas comerciales usan YYYY-MM-DD (años 2000 a 2099) y America/Caracas. Los instantes se devuelven en UTC. Los identificadores de ruta y las relaciones son UUID. Los importes se expresan en USD como cadenas con dos decimales. Consultar las [fórmulas y reglas de corte](business-rules.md).

## Contrato y acceso

En modo privado, abrir [Swagger](http://127.0.0.1:4100/docs). Se puede exportar desde /docs-json o /docs-yaml. La copia versionada [OpenAPI](openapi.json) describe parámetros, DTO, respuestas y errores. El modo de producción deshabilita la documentación interactiva.

GET funciona por la red privada. POST y PATCH requieren `APP_MODE=private-development` y la cabecera X-Private-Key correspondiente al secreto independiente del operador. La demostración de referencia se mantiene sin esa clave. Usar las escrituras en una copia privada independiente. Cada POST financiero exige además Idempotency-Key, de 1 a 128 caracteres del conjunto `[A-Za-z0-9_.:-]`. Asignar una clave nueva por intención de negocio. Ante una respuesta perdida, repetir ruta, clave y contenido. Se recupera el JSON original incluso si luego hubo una reversión. Una clave con distinto contenido u operación genera 409. No incluir credenciales ni datos personales en la clave.

## Operaciones

Todas las rutas de la tabla se añaden al prefijo /api/v1. Las listas anidadas respetan el alcance del identificador padre.

| Método      | Rutas                                                                           | Resultado                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| GET         | /health                                                                         | SELECT 1 mediante Prisma. HTTP 200 con status ok, database up y checkedAt. HTTP 503 con unavailable y down si falla la conexión |
| GET         | /customers, /customers/:id                                                      | Lista y ficha                                                                                                                   |
| POST, PATCH | /customers (POST), /customers/:id (PATCH)                                       | Alta o actualización de nombre, correo o active                                                                                 |
| GET         | /customers/:id/financings, /customers/:id/payments, /customers/:id/summary      | Contratos, recibos y resumen del cliente                                                                                        |
| GET         | /branches, /branches/:id, /branches/:id/summary                                 | Lista, ficha y resumen de sucursal                                                                                              |
| GET         | /financings, /financings/:id, /financings/:id/summary                           | Lista, detalle y resumen del contrato                                                                                           |
| POST        | /financings                                                                     | Contrato y cronograma completo                                                                                                  |
| GET         | /financings/:id/installments, /financings/:id/payments                          | Cuotas y recibos del contrato                                                                                                   |
| GET         | /installments, /installments/:id, /installments/overdue, /installments/upcoming | Lista, ficha, vencidas y próximas con saldo                                                                                     |
| GET         | /payments, /payments/:id                                                        | Lista y detalle con asignaciones históricas                                                                                     |
| POST        | /payments, /payments/:id/reverse                                                | Registro o reversión total con asignaciones y saldo actualizado                                                                 |
| GET         | /dashboard/summary, /analytics/portfolio                                        | Cartera al corte y objeto period con flujos comparables                                                                         |
| GET         | /dashboard/revenue, /analytics/trends                                           | Serie de colocación, cobros brutos, reversiones, neto y variación                                                               |
| GET         | /dashboard/branches, /analytics/collection-performance                          | Saldos, flujos y cumplimiento por sucursal                                                                                      |
| GET         | /dashboard/overdue, /dashboard/recent-payments                                  | Listas de vencimientos impagos y recibos por fecha                                                                              |
| GET         | /dashboard/financing-status                                                     | Cantidad, principal y saldo por estado de contrato                                                                              |
| GET         | /analytics/aging                                                                | Cinco tramos de antigüedad con clientes distintos, cuotas, saldo y participación                                                |

## Consultas

Las fichas admiten asOfDate. Las listas responden con `{data, page, limit, total, asOfDate}`. page empieza en 1 y llega a 100000, limit vale 20 por defecto y acepta 1 a 100. q busca una subcadena de 1 a 100 caracteres sin distinguir mayúsculas en nombres y códigos, además del correo de clientes o referencia de pagos. branchId restringe la sucursal. El rango inclusivo startDate y endDate acota la columna indicada abajo. asOfDate fija el corte de la deuda y toma endDate u hoy por defecto. En cuotas la fecha final del filtro sólo limita vencimientos y el corte predeterminado es hoy.

| Lista      | Fecha       | status                                    | sortBy permitido                             |
| ---------- | ----------- | ----------------------------------------- | -------------------------------------------- |
| Clientes   | Alta        | ACTIVE, INACTIVE                          | name, code, email, createdAt                 |
| Sucursales | Alta        | Omitir                                    | name, code, createdAt                        |
| Contratos  | Emisión     | ACTIVE, SETTLED                           | issuedOn, principal, code, outstanding, term |
| Cuotas     | Vencimiento | PENDING, PARTIAL, PAID, OVERDUE, UPCOMING | dueOn, number, amount, outstanding           |
| Pagos      | Cobro       | POSTED, REVERSED                          | paidAt, reference, amount                    |

Por defecto se usa el primer campo con order=asc, salvo pagos con desc. El UUID desempata. En dashboard y analytics, incluso en listas, status selecciona el estado financiero ACTIVE o SETTLED al corte. Los resúmenes aceptan branchId, asOfDate, startDate, endDate y status. Los indicadores de saldo usan el corte. Las fechas del intervalo acotan sólo flujos y cumplimiento. Las series admiten granularity=day, week o month (predeterminado). Las razones indefinidas son null.

```sh
curl -fsS 'http://127.0.0.1:4100/api/v1/dashboard/summary?asOfDate=2026-12-22'
curl -fsS 'http://127.0.0.1:4100/api/v1/installments/overdue?page=1&limit=10&sortBy=dueOn'
curl -fsS 'http://127.0.0.1:4100/api/v1/analytics/trends?startDate=2026-01-01&endDate=2026-12-22&granularity=month'
```

Extracto de la primera respuesta de la semilla de referencia

```json
{
  "currency": "USD",
  "principal": "907415.50",
  "collected": "527859.53",
  "outstanding": "379555.97"
}
```

## Ejemplos de escritura en una base de desarrollo independiente

Enviar application/json y los encabezados anteriores. Usar UUID reales de la copia local en lugar de los identificadores ilustrativos. Para un cliente, indicar code, name, email y branchId. PATCH acepta al menos uno entre name, email y active. El código y la sucursal del cliente no cambian.

```http
POST /api/v1/customers
Content-Type: application/json

{"code":"CLI-1","name":"Persona de prueba","email":"persona@example.test","branchId":"00000000-0000-4000-8000-000000000001"}
```

```http
POST /api/v1/financings
Idempotency-Key: demo-contract-1
Content-Type: application/json

{"code":"FIN-1","customerId":"00000000-0000-4000-8000-000000000002","principal":"300.00","term":3,"issuedOn":"2026-12-22","firstDueOn":"2027-01-31"}
```

```http
POST /api/v1/payments
Idempotency-Key: demo-payment-1
Content-Type: application/json

{"financingId":"00000000-0000-4000-8000-000000000003","reference":"REC-1","amount":"250.00","paidOn":"2026-12-22"}
```

La respuesta 201 contiene las asignaciones de 100,00, 100,00 y 50,00 y el objeto `"financing":{"outstanding":"50.00","status":"ACTIVE"}`. Conservar el id del pago para una eventual reversión.

```http
POST /api/v1/payments/00000000-0000-4000-8000-000000000004/reverse
Idempotency-Key: demo-reversal-1
Content-Type: application/json

{"reason":"Corrección del recibo","reversedOn":"2026-12-22"}
```

firstDueOn, paidOn y reversedOn son opcionales. El motivo requiere entre 3 y 300 caracteres. El servidor establece el operador. La respuesta 201 incluye la evidencia de reversión y el saldo restaurado.

## Errores

Las lecturas y PATCH devuelven 200 en caso de éxito y los POST devuelven 201. Los errores de operación usan statusCode, code y message (texto o lista). HTTP 400 indica parámetros, campos adicionales, clave de idempotencia o importes inválidos. 403 deniega escrituras, 404 indica recurso inexistente, 409 señala duplicado, sobrepago o conflicto de estado, 422 rechaza fechas o plazos financieramente imposibles y 500 oculta los detalles internos. La sonda de salud usa su contrato propio.

```json
{ "statusCode": 409, "code": "Conflict", "message": "Pago superior al saldo pendiente" }
```

## Servicio de lectura de demostración

En el perfil demo se exige una credencial Bearer de servicio. Sólo el servidor web realiza esta solicitud. Consultar la [lista de once rutas](decisions/0003-dashboard.md) y la [política de acceso](security.md). Una solicitud sin autenticación devuelve 401 en rutas de lectura válidas. Un método o recurso ajeno a la lista devuelve 404. Se devuelve 429 al agotar la cuota. Swagger y las exportaciones de OpenAPI sólo están disponibles en desarrollo privado.
