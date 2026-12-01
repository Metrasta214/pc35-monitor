# Monitor global · Práctica 3.5

El Monitor reúne las métricas y la actividad de todos los navegadores del laboratorio, incluyendo conversaciones archivadas. El Chat conserva su historial por cookies.

Las consultas GET usan scope=global sin enviar cookies ni capacidades. Los filtros de tema y creación se aplican a tarjetas, gráficas y listado; los totales abarcan todas las páginas. La actualización conjunta valida que los conteos concuerden antes de presentar datos.

El listado global usa etiquetas de tema e identificador, sin títulos privados ni nombres. El detalle muestra únicamente ID de mensaje, rol, estado y fecha. El texto de preguntas y respuestas permanece en el Chat del propietario. No existe una ruta global que devuelva contenido.

WSS recibe metadatos mínimos de eventos de todos los usuarios (UUID, tipo, conversación, fecha e ID de mensaje), sin texto ni credenciales. Deduplica por event_id y resincroniza REST. El respaldo consulta cada5s cuando la pestaña está visible. BroadcastChannel acelera cambios del mismo navegador.

Se conservan las consultas históricas sin scope para compatibilidad. Las rutas de escritura, lectura personal y archivado del Chat siguen validando la propiedad. No se alteraron esquema, roles IAM ni credenciales.

Sitio: https://metrasta214.github.io/pc35-monitor/
Chat: https://metrasta214.github.io/pc35-chat/
Autor: Álvaro Madrid Morales · TecNM campus Pachuca · Ingeniería en Tecnologías de la Información y Comunicaciones.
