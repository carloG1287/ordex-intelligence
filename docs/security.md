# Seguridad del entorno privado

- El generador local crea dos valores aleatorios de 32 bytes y se niega a sobrescribir .env. En Linux solicita modo 0600. Sólo PostgreSQL recibe su contraseña administrativa. La API usa ordex_demo con permisos de migración en public. Separar credenciales de migración y ejecución antes de publicar.
- No hay credenciales de usuarios, registros reales, autenticación ni RBAC operativos. No publicar este entorno. No activar CORS para la consulta entre servidores.
- Las aplicaciones corren como node sin capacidades adicionales, con no-new-privileges. La imagen oficial de PostgreSQL prepara el volumen y baja privilegios. No hay montajes del socket Docker, redes compartidas ni publicación de la base.
- La carga requiere ALLOW_DEMO_SEED=yes fuera del entorno habitual y comprueba la URL completa de la base interna. El bloque SQL verifica nombre, rol y esquema y bloquea tablas mientras comprueba que están vacías. Los parámetros se enlazan mediante Prisma. No introducir SQL procedente de entradas externas.
- No guardar salidas de Compose con interpolación, entornos, copias de datos o logs en Git. Revisar cambios y archivos ignorados antes de cada commit. Usar config --quiet y consultar sólo los metadatos de infraestructura necesarios.
- Las imágenes se probaron en el entorno privado. Revisar avisos de dependencias, reducir las imágenes y separar credenciales antes de considerar una publicación. No se hizo una auditoría exhaustiva de seguridad.

## Escrituras en desarrollo

Las lecturas se limitan por aislamiento de red. No hay autorización por usuario. El modo predeterminado production no registra Swagger ni permite mutaciones. El archivo docker-compose.private.yml habilita Swagger en el proceso compilado al seleccionar private-development. Sin PRIVATE_WRITE_KEY configurada, incluso en este modo, todo POST o PATCH devuelve 403.

Sólo para una instancia privada de desarrollo independiente, el operador puede generar un secreto local. Ejecutar una vez en esa copia con Node 22, antes de crear la API. El comando se niega a reemplazar el archivo y no imprime su valor.

```sh
node -e "require('node:fs').writeFileSync('.env.private','PRIVATE_WRITE_KEY='+require('node:crypto').randomBytes(32).toString('hex')+'\\n',{flag:'wx',mode:0o600})"
```

El archivo queda excluido del contexto Docker y de Git. Los perfiles dev y private lo leen al crear la API. Usar sólo una variable, PRIVATE_WRITE_KEY, de 32 a 256 caracteres. No enviarla en URL, logs, repositorio ni frontend. El servidor compara X-Private-Key en tiempo constante para longitudes iguales y rechaza campos adicionales como actorId. La clave identifica a un único operador técnico compartido. La atribución personal, autenticación, RBAC y limitación de solicitudes quedan pendientes de la fase 7. Mantener el acceso en loopback y no habilitar escrituras en la semilla de referencia.

## Demostración de consulta

La [decisión 0004](decisions/0004-public-demo.md) especifica la separación. NestJS rechaza métodos distintos de GET y rutas fuera de la lista antes del controlador. La comparación de la credencial de servicio usa timingSafeEqual. Las respuestas de error son genéricas. El modo público impide iniciar la aplicación con documentación, clave privada o modo de desarrollo habilitados.

Se aplican dos cuotas por proceso y ventana fija de un minuto en las rutas permitidas. Se admiten 240 consultas con autenticación y 60 solicitudes inválidas antes de responder 429 con Retry-After. No se confía en la IP que declara el navegador. La cuota es compartida y se reinicia con el proceso. Evaluar límites por visitante en el perímetro antes de ampliar el tráfico. Los permisos de lectura no deben alcanzar usuarios, auditoría ni respuestas idempotentes.

La credencial de servicio se configura únicamente del lado servidor. No usar NEXT_PUBLIC, URLs, registros de peticiones ni variables de compilación con datos secretos. Rotar de forma coordinada y comprobar el rechazo de la anterior. Mantener el acceso de diagnóstico exclusivamente en la variante local.
