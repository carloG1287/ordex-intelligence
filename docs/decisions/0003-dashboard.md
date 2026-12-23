# Decisión 0003 · Dashboard financiero de consulta

## Datos

El navegador llama al mismo origen web. La ruta GET /consulta/[resource] de Next.js mapea un conjunto cerrado de nombres a lecturas de la API privada. Valida filtros y respuestas, descarta campos ajenos a la vista, prohíbe destinos variables y no reenvía cabeceras de usuario. El cliente no necesita conocer el nombre del contenedor ni enviar claves.

| Recurso web                                   | GET bajo /api/v1                                  | Uso                                                                                                         |
| --------------------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| branches                                      | /branches                                         | Catálogo por código al corte, hasta 100 opciones                                                            |
| summary                                       | /dashboard/summary                                | Saldos, recaudación acumulada, clientes, contratos y ventana de vencimientos                                |
| aging                                         | /analytics/aging                                  | Cinco saldos y participaciones. La concentración usa el monto de 91 días o más sobre el vencido del resumen |
| performance                                   | /dashboard/branches                               | Cumplimiento y detalle de sucursales. El período se toma de la respuesta                                    |
| trends                                        | /analytics/trends                                 | Doce meses hasta el corte con colocación y neto por mes                                                     |
| recent                                        | /dashboard/recent-payments                        | Últimos cinco recibos                                                                                       |
| customers, financings, installments, payments | /customers, /financings, /installments, /payments | Búsqueda y páginas de diez registros                                                                        |
| upcoming                                      | /installments/upcoming                            | Detalle desde el corte hasta 29 días después, inclusive                                                     |

Los recursos performance y trends ya contienen lo necesario para evitar consultas adicionales a /analytics/collection-performance y /dashboard/revenue. Los indicadores agregados provienen de PostgreSQL. El detalle paginado de próximos vencimientos no participa en el cálculo del importe ni del conteo de la franja.

## Estado de la interfaz

El corte inicial procede de DEMO_DATE y se puede cambiar en el selector. asOfDate y branchId viajan en la URL y en las claves de caché. La vista se identifica con vista y el detalle a treinta días con ventana=30. El catálogo siempre consulta todas las sucursales del corte. Cambiar filtros crea consultas independientes, sin conservar valores de otra selección. Se puede reintentar cada fallo. El tema se guarda en localStorage cuando el navegador lo permite.

Los importes de la API conservan los centavos en texto. Para la concentración se usan enteros BigInt y redondeo a la centésima porcentual. Sólo las coordenadas de gráficos usan números de presentación. Fechas sin hora se tratan como días comerciales y las marcas de pago se convierten a America/Caracas. Una razón sin denominador se indica con raya y explicación. Las consultas anteriores a la semilla muestran estados vacíos. No se usa IA para los mensajes.

## Dependencias y componentes

Se conservan Next.js, React, Geist local, Tailwind, Lucide y Zod. TanStack Query gestiona peticiones, cancelación y caché de un minuto. TanStack Table organiza los listados paginados por el servidor. React Hook Form gestiona la edición y validación del corte. Recharts y su dependencia de pares react-is representan la evolución mensual. Playwright es una dependencia de desarrollo para validar la aplicación desde Chromium.

Las tarjetas conservan su posición durante la carga con una adaptación local de [Skeleton de shadcn/ui](https://ui.shadcn.com/r/styles/new-york-v4/skeleton.json). La licencia se conserva junto al componente en apps/web/app/ui. El símbolo de la marca se dibuja con SVG. La dona usa círculos SVG proporcionales y una leyenda de botones con texto. Las barras son enlaces de consulta mediante botones con una escala común. Se utilizan controles HTML nativos para selección y diálogos, con estilos propios. La referencia y las evidencias de pruebas se excluyen de Git. Desde la fase 5.1 se publican únicamente dos capturas seleccionadas de datos sintéticos.

## Límites

La demostración tiene cinco sucursales. Para un catálogo mayor de cien se necesitará paginar el selector. Los controles de clientes, contratos, cuotas y pagos sólo consultan información. La autoría visible no autentica al visitante. La web se mantiene en loopback.
