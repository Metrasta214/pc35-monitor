# Monitor · Práctica 3.5

Dashboard Bootstrap 5 del Chat contextual TIC. HTML, CSS y módulos JavaScript sin compilación, dependencias remotas ni credenciales.

- Sitio: https://metrasta214.github.io/pc35-monitor/
- Chat: https://metrasta214.github.io/pc35-chat/
- HTTP API: https://dvbx0tc7fb.execute-api.us-east-1.amazonaws.com
- WebSocket: wss://2vrzganc4g.execute-api.us-east-1.amazonaws.com/demo

Al abrir consulta `/monitor/stats`, `/monitor/topics` y `/monitor/conversations`. Las métricas son globales, incluyendo conversaciones archivadas y las separadas por cookie. El listado y `/monitor/conversations/{id}/messages` exponen únicamente el historial ficticio del usuario DEMO 101. El Monitor no lee cookies del Chat, no escribe datos ni llama a OpenAI. Los conteos de las tarjetas y del listado tienen alcances distintos, indicados en pantalla.

Los filtros usan la fecha de creación UTC; Hasta incluye todo el día seleccionado mediante el límite exclusivo del día siguiente. La paginación conserva los filtros asociados al cursor. Las fechas y horas del historial se presentan en la zona local del navegador; la gráfica conserva días UTC. La gráfica muestra los últimos 14 días con actividad y su tabla todos los días registrados.

WSS se abre directamente, sin JWT ni tickets. Solo acepta el contrato mínimo de notificación, valida sus identificadores/fecha, deduplica hasta 1000 `event_id` y agrupa ráfagas durante 300 ms. Los eventos disparan nuevas consultas REST; nunca incrementan contadores por su cuenta. La reconexión usa espera de 1, 2, 4, 8, 16 y 30 segundos más hasta 499 ms de variación. Cada apertura resincroniza REST porque no existe reproducción de eventos perdidos. El botón Desconectar detiene reintentos. Las métricas globales también se consultan cada 30 s con la pestaña visible: los chats privados no publican sus identificadores en el canal DEMO.

Actualizar, reconectar o recibir eventos vuelve a la primera página de los listados; los filtros y la conversación seleccionada se conservan. Peticiones reemplazadas se cancelan y no pueden sobrescribir resultados nuevos. Los errores conservan las métricas anteriores con aviso de posible desactualización; no se simulan valores. La caducidad de la sesión Academy puede dejar los servicios temporalmente fuera de línea.

El contenido externo se inserta mediante nodos de texto. Los bloques de código se presentan y copian sin ejecutar HTML. CSP restringe conexiones a los dos servicios públicos; no se utiliza `X-Lab-Key` ni se distribuyen claves. Bootstrap 5.3.9 se conserva localmente bajo licencia MIT en `assets/vendor/BOOTSTRAP-LICENSE.txt`.

Para servir localmente: `python -m http.server 8095 --directory practica_3_5/monitor`. El backend permite CORS del origen GitHub Pages; la aceptación de conexión se realiza en la URL publicada.

Autor: Álvaro Madrid Morales · Tecnológico Nacional de México, campus Pachuca · Ingeniería en Tecnologías de la Información y Comunicaciones.
