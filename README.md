# Monitor · Práctica 3.5

Dashboard Bootstrap 5 del Chat contextual TIC. HTML, CSS y módulos JavaScript sin compilación, dependencias remotas ni credenciales.

- Sitio: https://metrasta214.github.io/pc35-monitor/
- Chat: https://metrasta214.github.io/pc35-chat/
- HTTP API: https://dvbx0tc7fb.execute-api.us-east-1.amazonaws.com
- WebSocket: wss://2vrzganc4g.execute-api.us-east-1.amazonaws.com/demo

Desde la actualización54, métricas, actividad, temas y listado corresponden al mismo navegador, sus conversaciones activas y los mismos filtros. El transporte envía X-Browser-Token en las cuatro lecturas. Stats y topics filtran por propietario, estado activa, tema y fecha de creación, igual que conversations. Las métricas cuentan todas las páginas y excluyen archivados; la actividad agrupa todos los mensajes de las conversaciones que coinciden. Las consultas sin capacidad conservan las métricas globales históricas para compatibilidad; esa vía no la usa la interfaz.

Los filtros usan la fecha de creación UTC; Hasta incluye todo el día seleccionado mediante el límite exclusivo del día siguiente. La paginación conserva los filtros asociados al cursor. Las fechas y horas del historial se presentan en la zona local del navegador; la gráfica conserva días UTC. La gráfica muestra los últimos 14 días con actividad y su tabla todos los días registrados.

WSS se abre directamente, sin JWT ni tickets. Solo acepta el contrato mínimo de notificación, valida sus identificadores/fecha, deduplica hasta 1000 `event_id` y agrupa ráfagas durante 300 ms. Los eventos disparan nuevas consultas REST; nunca incrementan contadores por su cuenta. La reconexión usa espera de 1, 2, 4, 8, 16 y 30 segundos más hasta 499 ms de variación. Cada apertura resincroniza REST porque no existe reproducción de eventos perdidos. El botón Desconectar detiene reintentos. El historial propio se sincroniza entre pestañas mediante BroadcastChannel, sin compartir contenido ni identificadores. Como respaldo, todas las consultas también se actualizan cada 30 s con la pestaña visible: los chats privados no publican sus identificadores en el canal DEMO.

Actualizar, reconectar o recibir eventos vuelve a la primera página de los listados; los filtros y la conversación seleccionada se conservan. Peticiones reemplazadas se cancelan y no pueden sobrescribir resultados nuevos. Los errores conservan las métricas anteriores con aviso de posible desactualización; no se simulan valores. La caducidad de la sesión Academy puede dejar los servicios temporalmente fuera de línea.

El contenido externo se inserta mediante nodos de texto. Los bloques de código se presentan y copian sin ejecutar HTML. CSP restringe conexiones a los dos servicios públicos; no se utiliza `X-Lab-Key` ni se distribuyen claves. Bootstrap 5.3.9 se conserva localmente bajo licencia MIT en `assets/vendor/BOOTSTRAP-LICENSE.txt`.

Para servir localmente: `python -m http.server 8095 --directory practica_3_5/monitor`. El backend permite CORS del origen GitHub Pages; la aceptación de conexión se realiza en la URL publicada.

Autor: Álvaro Madrid Morales · Tecnológico Nacional de México, campus Pachuca · Ingeniería en Tecnologías de la Información y Comunicaciones.

En teléfonos, los filtros ocupan una columna y cada conversación se presenta como tarjeta con su fecha y número de mensajes. Volver al historial facilita regresar desde el detalle. Los bloques de código se desplazan dentro de su propio contenedor.

La actualización53 etiqueta expresamente los totales y las gráficas como globales. La sección de conversaciones aclara que solo lista el historial activo del navegador y que Limpiar retira los filtros. El acceso a historiales de otros navegadores conserva sus comprobaciones de propietario.

La actualización54 reúne stats, topics y la primera página antes de actualizar la vista. Comprueba la suma por temas, conversaciones y mensajes; ante un cambio simultáneo vuelve a consultar una vez. Si no logra una vista coherente, muestra un error sin reciclar métricas anteriores. Filtrar o Limpiar actualiza todo el panel. Cargar más solo amplía la lista: el indicador muestra cargadas de total.
