# Datos de demostración

El esquema vive en `apps/api/prisma/schema.prisma`. La migración `202612220001_initial` se generó con Prisma desde cero y se completó con transacción y restricciones CHECK. Presupone una base UTF-8 con esquema public. El script de inicialización de PostgreSQL crea el rol de aplicación sin privilegios administrativos en el primer arranque de un volumen vacío.

```mermaid
erDiagram
    Role ||--o{ User : grants
    User o|--o{ AuditLog : acts
    Branch ||--o{ Customer : registers
    Branch ||--o{ Financing : issues
    Customer ||--o{ Financing : signs
    Financing ||--|{ Installment : schedules
    Financing ||--o{ Payment : receives
    Payment ||--|{ PaymentAllocation : distributes
    Installment ||--o{ PaymentAllocation : receives
    Customer {
        uuid id PK
        uuid branchId FK
        boolean active
    }
    FinancialRequest {
        string key PK
        string operation
        string fingerprint
        jsonb response
        timestamptz createdAt
    }
    Financing {
        uuid id PK
        uuid customerId FK
        uuid branchId FK
        decimal principal
        date issuedOn
        int term
    }
    Installment {
        uuid id PK
        uuid financingId FK
        int number
        date dueOn
        decimal amount
    }
    Payment {
        uuid id PK
        uuid financingId FK
        string reference UK
        decimal amount
        timestamptz paidAt
        timestamptz reversedAt
        string reversalReason
        string reversedBy
    }
    PaymentAllocation {
        uuid financingId FK
        uuid paymentId PK,FK
        uuid installmentId PK,FK
        decimal amount
    }
```

Las claves foráneas compuestas de PaymentAllocation impiden aplicar un pago a un contrato diferente. Los índices cubren sucursal, cliente, estado y fechas, vencimiento, fecha de pago, asignaciones y auditoría. La sucursal del contrato conserva el lugar de emisión aunque cambie la ficha del cliente. Prisma gestiona updatedAt al actualizar objetos. Las cargas SQL asignan fechas explícitas.

## Resultado de referencia

Para DEMO_SEED=42307 y DEMO_DATE=2026-12-22 se verificaron tanto en PostgreSQL 17.12 de Compose como en PostgreSQL embebido 5 sucursales, 500 clientes ficticios, 700 financiamientos, 5244 cuotas, 2781 pagos, 2781 asignaciones, 4 roles, 0 usuarios y 1 evento de semilla. Hubo emisiones y pagos en cada mes de enero a diciembre de 2026. Se obtuvieron 227 contratos liquidados y 473 activos. De las cuotas, 2689 estaban pagadas, 92 parcialmente pagadas y 775 vencidas con saldo. El conteo de vencidas puede incluir parciales.

En total son 12 016 filas de dominio. Prisma migrate deploy aplicó la migración inicial y migrate status confirmó el estado del esquema. La tabla técnica \_prisma_migrations se verifica aparte. Para reproducir la conciliación de la semilla original usar tests/verify-demo.sql como indica la [guía de operación](deployment.md).

Para cambiar parámetros iniciales editar DEMO_SEED y DEMO_DATE en el entorno local antes de la primera carga. Se acepta un entero de hasta nueve dígitos y una fecha ISO de 2001 a 2099. En una base ya poblada la carga se rechaza. No borra ni reemplaza registros. Las pruebas de semilla trabajan en instancias nuevas en memoria y ensayan también el 29 de febrero de 2024.

ImportBatch, ImportRow, Document, Notification y AutomationJob se añadirán en sus respectivas fases. Los roles están sembrados y la tabla de usuarios permanece vacía. Las operaciones de escritura generan eventos en AuditLog.

## Migración incremental 202612230001_financial_engine

La segunda migración añade Customer.active con valor inicial verdadero, Payment.reversalReason, Payment.reversedBy e índice por reversedAt. El CHECK reversal_evidence exige motivo y operador al revertir. Se declara NOT VALID para evitar escanear el histórico al agregar la restricción. Se aplica a toda inserción o actualización posterior. El CHECK inicial valid_reversal obliga a que la fecha de reversión sea igual o posterior al cobro. El DDL usa una transacción y un tiempo máximo de espera por bloqueo de cinco segundos.

La tabla FinancialRequest tiene una clave primaria global. Conserva la respuesta serializada para que una repetición sea estable aunque cambie el saldo posteriormente. No representa una nueva entidad económica ni participa en las sumas. El operador de desarrollo queda registrado en los metadatos de AuditLog sin inventar una fila de usuario. Véase la [decisión de concurrencia](decisions/0002-financial-engine.md).

En la demostración se aplicaron ambas migraciones. No se volvió a cargar la semilla. Las pruebas de escritura se ejecutan en una base temporal distinta con las mismas dos migraciones. La conciliación de la referencia es de sólo lectura.
