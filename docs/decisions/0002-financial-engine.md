# Decisión 0002 · Consistencia de cartera y cortes históricos

Aceptada en fase 4 para la demostración privada.

## Escrituras

La aplicación registra hechos financieros en PostgreSQL. Una fila por solicitud idempotente almacena la operación, huella y respuesta. El bloqueo asesor de la clave y el bloqueo de fila del contrato, en ese orden, separan la repetición de una solicitud de dos cobros legítimos simultáneos. El aislamiento READ COMMITTED permite volver a leer tras esperar. Las restricciones de clave, referencia y relaciones compuestas se mantienen en PostgreSQL. Todos los escritores futuros deben respetar el mismo orden de bloqueo.

La reversión deja intactas las asignaciones originales. Los saldos se reconstruyen a partir de pagos efectivos. Un movimiento retroactivo anterior a la última operación de un contrato requeriría rehacer asignaciones posteriores, por lo que se rechaza. No hay purga automática de respuestas idempotentes. Evaluar retención y alcance por identidad antes de habilitar múltiples operadores.

## Lecturas

Los cierres de Caracas se convierten a límites exclusivos en UTC. Los cortes históricos se calculan con emisión, cobro y reversión efectivos. Los cambios actuales de nombre y activación no tienen historial temporal de perfil. Cada consulta agrega por separado las dimensiones de contrato, cuota y movimiento. Así se evita multiplicar el capital de un contrato al unir varias cuotas y pagos.

Se prioriza consistencia con consultas directas sobre el volumen actual. Antes de incrementar el volumen se deben volver a medir los planes con datos representativos y evaluar índices adicionales, paginación por cursor o resúmenes persistidos con reglas de invalidación explícitas.

## Alcance

Swagger sólo en desarrollo privado y escrituras con clave optativa del servidor. Pruebas de integración en una red aislada con PostgreSQL real y almacenamiento temporal. La base sintética de referencia sólo recibe migraciones incrementales y verificaciones de lectura.
