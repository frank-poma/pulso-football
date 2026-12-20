# Pulso

Pulso reúne la agenda, la forma de los clubes y los pronósticos de LaLiga, Bundesliga, Premier League, Serie A y Champions League. La interfaz está en español y adapta los horarios a la zona del dispositivo.

## Cómo usarlo

1. **Partidos.** El reloj de cada competición indica cuánto falta para su siguiente encuentro. Cada fila y cada ficha tienen su propia cuenta atrás en horas y minutos. Si el proveedor todavía no confirma la hora, aparece «Por definir». El reloj se revisa cada cinco segundos y al volver a la ventana.
2. **Pronósticos.** Filtra por fecha, liga y mercado. La columna 1 corresponde al local, X al empate y 2 al visitante. Los porcentajes pertenecen al modelo de Pulso. El top muestra hasta tres selecciones compatibles de mercados diferentes. Son probabilidades individuales y pueden estar correlacionadas.
3. **Análisis.** Abre la ficha pulsando los equipos. Puedes consultar los onces, promedios, resultados recientes, enfrentamientos directos, goleadores y entrenadores. Se distingue el último once del once publicado para el partido. Las cifras de cada formación se calculan para el club, que puede haber cambiado de entrenador.
4. **En vivo.** Cuando se detecta un partido en juego aparecen el minuto, el marcador, los principales eventos y las estadísticas acumuladas. Los pronósticos cambian con el juego. Las estimaciones de goleadores permanecen identificadas como previas.
5. **Favoritos.** La estrella guarda el encuentro en el almacenamiento local del navegador. Los favoritos no se sincronizan entre dispositivos.

## Combinadas del día

En **Combinadas** (`/#combinadas`) se abre la primera fecha disponible. Elige **Todas las ligas** o una competición para filtrar el calendario y las tres propuestas. Si tu fecha no tiene suficientes partidos, el filtro busca la siguiente jornada disponible de esa liga. El calendario usa la zona horaria del dispositivo. Cada propuesta incluye solo partidos de un mismo día, con hora confirmada, pendientes de inicio y con al menos tres partidos previos por club. Si quedan menos de dos, se ofrece otra fecha sin mezclar jornadas.

La cuota total de **Menor riesgo** debe ser de al menos 1,40. La de **Riesgo medio** debe superar 2,00. **Mayor riesgo** conserva sus criterios sin mínimo de cuota. Pulso busca las selecciones de mayor probabilidad que cumplan el mínimo de cada nivel y muestra un aviso si no encuentra una combinación válida.

Se generan hasta tres propuestas, con un máximo de dos, tres y cuatro partidos respectivamente. La primera considera doble oportunidad y totales de 1,5 o 3,5. La segunda usa victorias, ambos anotan y totales de 2,5. La tercera añade empates, hándicaps y mercados por equipo, limitando cada selección al 55 % como máximo. Dentro de cada grupo se priorizan las probabilidades más altas, con una sola selección por partido y sin repetir una selección entre tarjetas.

El orden final depende de la probabilidad conjunta. Por ejemplo, dos resultados estimados al 80 % y al 70 % dan un 56 % si se asumen independientes. El riesgo es relativo entre propuestas. El cálculo no garantiza aciertos ni rentabilidad.

Pulsa un partido para abrir su análisis o carga la propuesta completa en **Mi boleto**. Si ya tienes otras selecciones, confirma antes de sustituirlas. Si falta alguna cuota publicada, la simulación usa exclusivamente cuotas teóricas editables.

## Campo y jugadas

En la pestaña **En vivo** el campo sitúa el balón en la última acción con coordenadas de ESPN. Muestra su minuto, equipo y jugador cuando consta. El reloj del partido puede ir por delante de esa acción. Las flechas recorren eventos, el control de reproducción los muestra en secuencia y «Directo» vuelve al último disponible. Las coordenadas de ESPN se orientan con el local atacando hacia la derecha. En tiros con origen y destino conocidos se dibuja la conexión gráfica entre ambos puntos. No se reconstruyen trayectorias entre jugadas ni se simula la posición actual cuando faltan datos.

En **Estadísticas** también se puede pulsar un resultado anterior para reproducir los eventos disponibles. El servidor consulta los partidos terminados de la agenda mediante `GET /api/actions/{id}` y guarda en memoria hasta 80 repeticiones. El enlace de un encuentro terminado abre su repetición cuando sale de la lista de directos y sigue en el calendario.

## Mi boleto

Toca un porcentaje o una cuota. El boleto se abre abajo a la derecha. Puedes editar cuotas, quitar selecciones y minimizarlo con la flecha, «Añadir otra selección» o Esc. Las selecciones se conservan al navegar entre partidos hasta recargar la página o vaciar el boleto. Se admiten coma y punto. Los botones de importe rápido fijan el valor y «Borrar» lo vacía. El boleto distingue la probabilidad implícita de la cuota y la estimación del modelo. Solo se combinan porcentajes de partidos diferentes, suponiendo independencia. Los cálculos se ejecutan en el navegador. Pulso no recibe dinero ni coloca apuestas.

- **Simple** aplica el mismo importe a cada selección y desglosa el cobro individual. El total supone que todas aciertan.
- **Combinada** se activa automáticamente al añadir una segunda selección. Aplica un solo importe y exige acertarlas todas. Para partidos distintos multiplica las cuotas sin redondear el cobro intermedio. Con 100 a cuotas 1,85 y 2,10, la cuota combinada es 3,885. El cobro sería 388,50 y la ganancia neta 288,50.
- **Mismo partido** requiere una cuota conjunta de tu casa porque los resultados pueden estar relacionados. Pulso comprueba que haya al menos un marcador compatible con las selecciones. La casa puede aplicar restricciones adicionales.

## Mercados y fichas de jugadores

En **Mercados** se muestran doble oportunidad, hándicaps de ±0,5, ±1,5 y ±2,5, totales de 0,5 a 5,5 goles, goles por equipo, portería a cero, par o impar y los doce marcadores exactos más probables. Las líneas de medio gol no tienen empate. Se consideran los 90 minutos. Pulso suma las probabilidades de los marcadores que cumplen cada condición según el modelo de goles. En directo se parte del marcador actual y se proyectan los goles restantes.

En **Alineaciones** pulsa una foto o un nombre y despliega cada encuentro. El historial muestra hasta cinco apariciones anteriores del jugador, incluidas las de suplente, en las cinco competiciones cubiertas durante la temporada. ESPN aporta las estadísticas disponibles, con ⚽ para goles y 👟 para asistencias. El resultado muestra primero al equipo del jugador. Los minutos son estimaciones a partir de cambios y expulsiones sin tiempo añadido. Si faltan partidos en el historial, se muestran solo los disponibles.

## Cómo se calculan los importes

| Dato | Cómo se calcula | Ejemplo |
|---|---|---|
| Importe | Cantidad introducida | 100 |
| Cuota decimal | Precio de la selección | 1,85 |
| Cobro si aciertas | Importe × cuota | 185 |
| Ganancia neta si aciertas | Cobro − importe | 85 |
| Pérdida si fallas | Importe completo | 100 |
| Probabilidad implícita | 100 ÷ cuota | 54,05 % |
| Cuota teórica de Pulso | 100 ÷ probabilidad estimada en porcentaje | 2,00 para 50 % |

Los cobros se redondean a céntimos. No se incluyen impuestos, comisiones, promociones ni devoluciones. La probabilidad implícita no descuenta el margen de la casa. Una probabilidad alta no asegura que la apuesta resulte rentable.

Las cuotas previas llegan desde el marcador de ESPN cuando está disponible el precio de DraftKings. La conversión de cuota americana a decimal es `1 + precio/100` para precios positivos y `1 + 100/abs(precio)` para negativos. Solo se toma la línea más reciente publicada, con una antigüedad máxima de una hora desde la consulta. Cada precio se asocia a su línea exacta de goles o hándicap. Los precios pueden cambiar antes del siguiente refresco.

En directo, Pulso consulta las líneas de ESPN identificadas como activas durante el juego. Solo usa cuotas de los últimos 45 segundos cuando coinciden el marcador y los equipos. Con tres o más goles de diferencia se retira el resultado final del top. Las líneas de hándicap y de goles se amplían según el marcador.

El top en vivo exige un 55 % de probabilidad estimada y una cuota mínima de 1,40. Prioriza las ofertas que superan la cuota teórica. Para ordenarlas suma a la probabilidad estimada hasta diez puntos de diferencia favorable frente a la probabilidad implícita. Si faltan ofertas, puede mostrar referencias marcadas como «Teórica». El top puede quedar vacío.

Los mercados sin precio permiten escribir una cuota manual o simular con la cuota teórica. La calculadora identifica el origen. Cuando cambia el marcador o se cierra el mercado, vuelve a seleccionar la opción para evitar calcular con una situación anterior.

## Despliegue en Vercel

[Pulso en producción](https://pulso-football-woad.vercel.app/) usa un solo proyecto de Vercel. Vite publica la interfaz y `api/pulso.py` sirve las rutas de `/api` con Python 3.12. Para desplegar desde la raíz del repositorio, vincula el proyecto existente con `npx vercel link` y ejecuta `npx vercel deploy --prod`.

Con la página abierta, el navegador consulta la agenda cada 12 segundos. La función revisa el directo cuando recibe esas consultas. Una tarea diaria de Vercel solicita la agenda también en días sin visitas. Cuando han pasado 30 minutos desde la última actualización, la función refresca los calendarios y procesa lotes de historial y plantillas. La caché regional de Vercel puede caducar. Si falta, Pulso parte de los JSON incluidos en el despliegue y recupera las novedades de los proveedores. El primer acceso tras un período de inactividad puede mostrar la última copia disponible mientras se actualiza.

## Ejecución local

Se necesitan Python 3.11 o posterior, Node.js 22.12 o posterior y npm. El servidor usa la biblioteca estándar de Python. Desde una terminal con acceso al repositorio, ejecuta los siguientes comandos.

```sh
git clone https://github.com/frank-poma/pulso-football.git
cd pulso-football
npm ci
npm test
npm run build
npm start
```

Abre [Pulso local](http://localhost:3000). La variable PORT permite elegir otro puerto. Después de cambiar la interfaz vuelve a compilarla. La carpeta dist, las dependencias, los registros del servidor, los archivos de entorno y la caché de retratos quedan fuera de Git. El servidor descarga los retratos al solicitarlos y muestra una silueta cuando no consigue una coincidencia fiable. La agenda y las fichas iniciales sí se incluyen para poder arrancar sin esperar al proveedor.

## Cómo está construido

| Componente | Responsabilidad |
|---|---|
| `main.jsx`, `style.css` | Interfaz en React, agenda, filtros, favoritos, análisis y campos tácticos. Vite compila la aplicación y Lucide aporta los iconos. |
| `MarketTools.jsx`, `markets.css`, `expanded.css`, `calculation.js` | Reloj compartido, boleto y cálculo del cobro. |
| `daily.js`, `daily.css` | Calendario local, selección de mercados y presentación de combinadas por riesgo. |
| `options.js` | Probabilidades y compatibilidad de selecciones por marcador. |
| `player_history.py` | Historial por identificador de jugador y estimación de minutos. |
| `server.py` | API HTTP, publicación de la interfaz, refresco en segundo plano y lectura de datos locales. |
| `sync.py`, `prices.py` | Descarga de calendarios y resúmenes de ESPN. Normalización de resultados, cuotas y estadísticas. |
| `coaches.py`, `portraits.py` | Técnicos y plantillas de FotMob. Enlace de jugadores con sus retratos. |
| `model.py` | Predicción previa, estadísticas de cada ficha y prueba retrospectiva. |
| `ActionPitch.jsx`, `action.css`, `ball.py` | Campo en perspectiva, reproducción y normalización de coordenadas por jugada. |
| `liveMarkets.js` | Vigencia de cuotas y selección de mercados destacados durante el partido. |
| `live.py` | Detección del estado del partido, minuto, eventos y predicciones para el tiempo restante. |
| `test_*.py`, `calculation.test.js` | Pruebas del modelo, integridad de la muestra, transiciones en vivo, cuotas y cuentas atrás. |

## Fuentes y actualización

- ESPN. La API pública de marcadores y resúmenes aporta el calendario, goles, formaciones, estadísticas y escudos. Durante la ejecución se consulta el calendario aproximadamente cada 30 minutos. La ficha de cada partido consulta las alineaciones durante las dos horas anteriores al inicio. Se muestra el último once del torneo hasta recibir once titulares del proveedor.
- FotMob. El archivo data/clubs.json relaciona los identificadores de ESPN con las páginas de plantillas de los clubes. Los técnicos se consultan aproximadamente cada tres días. Si falta el técnico de plantilla se indica la procedencia alternativa. Revisar las correspondencias con cada nueva temporada y al incorporarse clubes.
- La caché inicial está en data. Se retiene la última agenda válida ante errores de red. Para renovar manualmente los datos con el servicio detenido, ejecutar `python3 sync.py` y después `python3 coaches.py`.
- GET /api/fixtures entrega los próximos partidos y la comprobación histórica. GET /api/fixtures/{id} devuelve el detalle de uno de ellos.

Son fuentes externas sin garantía de continuidad. La extracción de plantillas depende de la estructura pública del sitio de FotMob. La fotografía de estadio es ilustrativa, de https://images.unsplash.com/photo-1489944440615-453fc2b6a9a9 . Los escudos pertenecen a sus titulares. Antes de una publicación comercial conviene revisar los derechos de uso y contratar fuentes con cobertura garantizada.

## Modelo

El código de model.py utiliza medias de goles de local y visitante de hasta 300 partidos previos de cada competición, con una referencia inicial de 25 partidos. Para cada equipo pondera hasta 15 partidos de la temporada actual, aplica un decaimiento de 0,95 por partido y da mayor peso a la misma condición de local o visitante. Suaviza los cocientes con seis goles de referencia y eleva el producto de ataque y defensa a 0,8. Limita la media a cuatro goles por club.

Cada partido previo contribuye a ataque y defensa con un 50 % de goles y un 50 % de producción de tiro. Esta última combina un 70 % de tiros a puerta y un 30 % de tiros totales, relativos a los promedios anteriores de la competición en la misma condición de local o visitante, y se convierte a la escala de goles del torneo. Si faltan tiros o existen menos de diez observaciones válidas, se usan solo goles. Los pesos son heurísticos. La sección de ayuda compara ambas versiones mediante el error de Brier para 1X2 (suma sobre tres resultados), ambos anotan y más de 2,5 goles, además de la tasa de acierto del favorito.

Se calculan dos distribuciones de Poisson independientes. La web muestra probabilidades a 90 minutos y redondea 1X2 para que sume 100. El control retrospectivo excluye el propio encuentro y los posteriores, y requiere tres partidos de cada club en el torneo. No es una validación prospectiva ni una medición de beneficio. En eliminatorias, revisar si el proveedor incluye goles de la prórroga en el marcador histórico.

La estimación individual es condicional a jugar y no corrige por minutos. Si faltan apariciones o no hay participación reciente aparece un guion. El historial por formación incluye todos los técnicos del club en la competición. Los sistemas se dibujan por líneas a partir de los roles publicados por ESPN. Son esquemas ilustrativos, sin seguimiento de posición en vivo.

## Directo y retratos

El módulo live.py consulta el marcador diario de ESPN en las cinco competiciones y revisa los días de partido cada 15 segundos mientras hay encuentros en juego y cada 30 segundos en la ventana previa. Descarga también el resumen de cada encuentro en curso. El navegador consulta la agenda cada 12 segundos y al recuperar el foco. Puede haber retrasos. Los últimos datos llevan hora de consulta. Ante una interrupción superior a 95 segundos se ocultan los pronósticos. La ficha abierta permanece disponible al terminar el partido durante unas horas desde el saque inicial.

El modelo parte de los goles ya marcados y aplica el modelo de Poisson al tiempo restante. Desde el minuto 10 modera la intensidad de acuerdo con tiros y tiros a puerta, con un ajuste adicional por diferencia de expulsiones. Son parámetros heurísticos sin calibración en vivo. Los mercados resueltos salen del ranking. El ranking ordena las opciones por probabilidad marginal y descarta combinaciones sin ningún marcador final compatible. Las opciones del mismo partido pueden estar correlacionadas, por lo que no se multiplican sus probabilidades. Las estadísticas individuales permanecen identificadas como previas.

Los identificadores de jugador se vinculan dentro de cada club usando la plantilla de FotMob. Se verifica nombre normalizado o coincidencia parcial con el mismo dorsal. Los retratos disponibles se almacenan en data/portraits. Ante ausencia de coincidencia fiable o de un retrato descargable aparece una silueta con el dorsal. Ejecutar npm test incluye las pruebas del modelo en vivo y de las transiciones del marcador.

La vista previa de Codex Cloud se inicia con `python3 server.py --cloud`. Esa opción configura el proxy administrado sin credenciales y el almacén de certificados del sistema si el lanzador no los hereda. Para ejecutar en otro entorno se debe omitir la opción. El registro de sincronización rotativo se guarda en data/sync.log, fuera del directorio público.
