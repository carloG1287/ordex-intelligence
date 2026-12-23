# 0004 · Separar la demostración del entorno de desarrollo

La web conserva Next.js App Router para servir la presentación, el dashboard y la página técnica. /consulta/[resource] es el único adaptador de datos del navegador. Selecciona las once [lecturas](0003-dashboard.md) mediante una tabla interna, rechaza destinos arbitrarios, parámetros duplicados y redirecciones, valida las respuestas y no transmite cabeceras del usuario.

La variante local admite únicamente el origen de desarrollo en loopback o el servicio interno de Compose. La variante de Netlify exige activación explícita, el origen HTTPS exacto configurado en el código y un token de servicio. Una configuración incompleta devuelve 503 en las consultas. El indicador de compilación de Netlify impide recuperar el modo privado al eliminar variables de ejecución.

El servicio demo-api usa el mismo código NestJS en un proceso distinto. Requiere una credencial aleatoria de 32 bytes codificada en hexadecimal, exclusiva de la demo. El lector y la web comparten este secreto por canales de configuración independientes. No se necesitan CORS ni secretos en JavaScript del navegador. La clave de escritura privada es incompatible con esta modalidad. La cuenta SQL propuesta sólo necesita SELECT sobre las seis tablas comerciales.

No hay operaciones financieras públicas ni autenticación personal. El perfil de lector no publica puertos. La configuración Caddy y el nombre de servicio son plantillas para una red nueva. PostgreSQL no se conecta a esa red.
