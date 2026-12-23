# Reglas del motor financiero

## Importes y contratos

Se opera en USD sin intereses. La API recibe texto positivo con dos decimales y hasta doce cifras enteras, sin separador de miles, exponente ni signo. Ejemplo válido `"1000.00"`. Las columnas monetarias usan NUMERIC(14,2). El reparto del principal usa centavos enteros BigInt. Las asignaciones y los cálculos posteriores usan Decimal y NUMERIC. Las respuestas expresan importes y porcentajes mediante cadenas con dos decimales.

El cliente debe estar activo para emitir un contrato. La sucursal se obtiene de su ficha y queda fijada en el contrato. No se admite emisión futura ni anterior al alta. Un cliente desactivado conserva sus contratos y puede pagar deudas existentes. No hay borrado físico.

Cada contrato tiene entre 1 y 120 mensualidades y al menos un centavo por cuota. Se divide el capital en centavos entre el plazo con cociente entero. Se agrega un centavo a cada una de las últimas cuotas hasta consumir el residuo. Para 1000,00 USD en tres cuotas el resultado es 333,33 + 333,33 + 333,34. Ningún par difiere en más de un centavo. La semilla histórica distribuyó el residuo desde la primera cuota. Sus importes se conservan sin recalcular.

La primera cuota vence al emitir salvo que se indique firstDueOn igual o posterior. El día del primer vencimiento es el ancla. Si un mes es más corto se usa su último día y se recupera el día original al mes siguiente. Un 31 de enero de 2024 da lugar al 29 de febrero y al 31 de marzo.

## Tiempo, vencimientos y corte

Los eventos se guardan en timestamptz y se exponen en UTC. La emisión y los vencimientos son DATE. El día comercial usa America/Caracas. El corte incluye los instantes anteriores a la medianoche local del día siguiente. Una cuota con saldo sólo está vencida cuando dueOn es anterior al corte. La lista de próximos vencimientos incluye hoy y todas las fechas siguientes dentro del rango solicitado. El indicador de próximos vencimientos abarca el día de corte y los 29 siguientes.

Los campos paidOn y reversedOn son fechas efectivas opcionales. Por defecto rige el reloj del servidor. Para una fecha anterior se usa su inicio comercial, respetando la hora de cualquier evento previo del mismo contrato ese día. Se impiden fechas futuras, anteriores a la emisión o a la última operación efectiva del contrato. El registro de auditoría conserva además el instante real de escritura. El corte reconstruye efectos económicos, no una versión de los datos personales en el momento de captura. La ficha y la condición administrativa del cliente son actuales.

## Pagos, reversiones e integridad

1. La clave Idempotency-Key es obligatoria para contratos, pagos y reversiones. Abarca todas esas operaciones. Se validan DTO planos y se calcula una huella SHA-256 de su representación con campos ordenados. La operación y el identificador del pago a revertir también deben coincidir.
2. En READ COMMITTED se toma primero un bloqueo asesor de transacción por clave. Otra solicitud con la misma clave espera. En la sentencia siguiente ve el resultado ya confirmado y lo recupera sin volver a ejecutar la operación. Una clave reutilizada con otro contenido u operación produce 409. La clave primaria de FinancialRequest impide entradas duplicadas. Los fallos no consumen la clave.
3. La emisión bloquea el cliente. Para cobros y reversiones se bloquea la fila del contrato con SELECT FOR UPDATE antes de calcular el saldo o cambiar el estado. Distintas claves que compiten por la misma deuda se serializan en PostgreSQL. Los saldos se consultan tras el bloqueo. La referencia de pago es única incluso después de una reversión.
4. Se recorren las cuotas pendientes por dueOn y number, incluidas las futuras, aplicando el mínimo entre remanente y saldo. Si queda dinero sin asignar se rechaza el pago completo. Sobre tres cuotas de 100,00 USD, un pago de 250,00 USD asigna 100,00, 100,00 y 50,00.
5. Se conservan Payment y PaymentAllocation. El estado PAID, PARTIAL o PENDING se deriva de asignaciones vigentes. Se actualiza la marca de las cuotas afectadas y el estado del contrato. El contrato queda SETTLED sólo si su saldo es cero. El evento de auditoría y la respuesta idempotente se confirman en la misma transacción.
6. La reversión total guarda motivo, fecha efectiva, identificador original y operador definido por el servidor. Una actualización condicionada a reversedAt nulo evita doble reversión. Se reabren sólo los importes asignados al pago original. Los demás recibos conservan sus asignaciones. El siguiente pago vuelve a priorizar cualquier cuota reabierta más antigua. Una reversión posterior al corte no afecta una consulta histórica.

Los estados PARTIAL y overdue son dimensiones independientes. Una cuota parcial puede estar vencida. Las asignaciones compuestas impiden cruces entre contratos. Los saldos financieros se derivan de los movimientos para evitar mantener un segundo registro de deuda.

## Indicadores de saldo y cartera

asOfDate define la foto de cartera. Si se omite se usa endDate o, en su ausencia, hoy en Caracas. Un filtro de estado en BI selecciona contratos según su estado reconstruido al corte. El período de flujo no limita el saldo a los contratos nuevos. Una operación de un contrato excluido por el filtro tampoco participa en sus series.

| Campo                                     | Cálculo al corte                                                                                                      |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| totalCustomers                            | Altas hasta el corte, incluidas las inactivas. Si se filtra estado financiero, sólo clientes con contrato coincidente |
| activeCustomers                           | Clientes distintos con algún contrato con saldo                                                                       |
| principal                                 | Capital emitido hasta el corte, una vez por contrato                                                                  |
| collected                                 | Pagos efectivos hasta el corte aún no revertidos en ese momento                                                       |
| outstanding                               | Principal menos pagos netos aplicados                                                                                 |
| overdue                                   | Suma del saldo de cuotas vencidas, excluyendo las pagadas                                                             |
| recoveryPct                               | 100 × collected / principal                                                                                           |
| delinquencyPct                            | 100 × overdue / outstanding                                                                                           |
| averageFinancing                          | principal / cantidad de contratos                                                                                     |
| averagePayment                            | collected / cantidad de pagos vigentes al corte                                                                       |
| activeFinancings y settledFinancings      | Conteos con saldo positivo y saldo cero                                                                               |
| partialInstallments y overdueInstallments | Conteos de cuotas con pago parcial y cuotas vencidas con saldo                                                        |
| upcomingAmount y upcomingInstallments     | Saldo y número de cuotas con saldo dentro de la ventana de 30 días                                                    |

La antigüedad se mide en días de calendario desde el vencimiento hasta el corte. Sólo se incluyen saldos positivos. Los cinco tramos excluyentes son sin vencer (edad ≤ 0), 1–30, 31–60, 61–90 y 91 o más. Cada tramo cuenta cuotas y clientes distintos y calcula 100 × saldo del tramo / saldo total. La suma de saldos coincide con outstanding. Los cuatro últimos tramos suman overdue. Un cliente puede figurar en varios tramos. El redondeo puede hacer que los porcentajes no sumen exactamente 100,00.

## Flujos y períodos

El intervalo startDate a endDate es inclusivo, debe terminar a más tardar en el corte y no superar 3660 días en BI. Por defecto empieza el primer día del mes de once meses atrás y termina en el corte. Los flujos se agrupan por fecha efectiva en Caracas. Se incluyen intervalos sin movimientos con importe cero. La semana comienza el lunes. La etiqueta bucketOn es el inicio natural del grupo, aunque el primer o último grupo sea parcial.

| Campo                          | Definición de período                                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| placed                         | Principal emitido en el intervalo                                                                                  |
| gross y refunds                | Ingresos registrados y reversiones efectivas en el intervalo, cada uno positivo                                    |
| net                            | gross menos refunds. Puede ser negativo si se revierten pagos de períodos precedentes                              |
| period.averagePayment          | gross / cantidad de cobros recibidos en el intervalo                                                               |
| scheduled y applied            | Suma de cuotas que vencen dentro del intervalo y suma aplicada a ellas al corte, incluso si el pago fue anticipado |
| compliancePct                  | 100 × applied / scheduled. No equivale a la recaudación de caja del mes                                            |
| netChangePct y placedChangePct | 100 × (actual − anterior) / valor absoluto del anterior                                                            |

Para meses completos se compara con el mismo número de meses completos inmediatamente anteriores. Para intervalos parciales se usan los mismos días de duración inmediatamente anteriores. En las series se compara cada grupo con el grupo visible anterior y el primero devuelve null. Todos los promedios, razones y variaciones con denominador cero devuelven null. Sumas y conteos sin movimientos devuelven cero. Los cocientes se redondean a dos decimales al presentar el resultado.
