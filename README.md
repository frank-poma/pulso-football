# Pulso

Agenda y análisis de fútbol en español para LaLiga, Bundesliga, Premier League, Serie A y Champions League. React con Vite y API de solo lectura en Python. Los favoritos se guardan en el navegador.

## Ejecución

Con Python 3.11+ y la carpeta dist incluida basta con ejecutar `python3 server.py`. El servidor escucha en el puerto 3000 o el que indique la variable PORT. Para recompilar con Node 22.12 o posterior, usa `npm ci` y `npm run build`. Para probar el modelo, usa `npm test`.

## Fuentes y actualización

- ESPN. La API pública de marcadores y resúmenes aporta el calendario, goles, formaciones, estadísticas y escudos. Durante la ejecución se consulta el calendario aproximadamente cada 30 minutos. La ficha de cada partido consulta las alineaciones durante las dos horas anteriores al inicio. Se muestra el último once del torneo hasta recibir once titulares del proveedor.
- FotMob. El archivo data/clubs.json relaciona los identificadores de ESPN con las páginas de plantillas de los clubes. Los técnicos se consultan aproximadamente cada tres días. Si falta el técnico de plantilla se indica la procedencia alternativa. Revisar las correspondencias con cada nueva temporada y al incorporarse clubes.
- La caché inicial está en data. Se retiene la última agenda válida ante errores de red. Para renovar manualmente los datos con el servicio detenido, ejecutar `python3 sync.py` y después `python3 coaches.py`.
- GET /api/fixtures entrega los próximos partidos y la comprobación histórica. GET /api/fixtures/{id} devuelve el detalle de uno de ellos.

Son fuentes externas sin garantía de continuidad. La extracción de plantillas depende de la estructura pública del sitio de FotMob. La fotografía de estadio es ilustrativa, de https://images.unsplash.com/photo-1489944440615-453fc2b6a9a9 . Los escudos pertenecen a sus titulares. Antes de una publicación comercial conviene revisar los derechos de uso y contratar fuentes con cobertura garantizada.

## Modelo

El código de model.py utiliza medias de goles de local y visitante de hasta 300 partidos previos de cada competición, con una referencia inicial de 25 partidos. Para cada equipo pondera hasta 15 partidos de la temporada actual, aplica un decaimiento de 0,95 por partido y da mayor peso a la misma condición de local o visitante. Suaviza los cocientes con seis goles de referencia y eleva el producto de ataque y defensa a 0,8. Limita la media a cuatro goles por club.

Se calculan dos distribuciones de Poisson independientes. La web muestra probabilidades a 90 minutos y redondea 1X2 para que sume 100. El control retrospectivo excluye el propio encuentro y los posteriores, y requiere tres partidos de cada club en el torneo. No es una validación prospectiva ni una medición de beneficio. En eliminatorias, revisar si el proveedor incluye goles de la prórroga en el marcador histórico.

La estimación individual es condicional a jugar y no corrige por minutos. Si faltan apariciones o no hay participación reciente aparece un guion. El historial por formación incluye todos los técnicos del club en la competición. Los sistemas se dibujan por líneas a partir de los roles publicados por ESPN. Son esquemas ilustrativos, sin seguimiento de posición en vivo.

## Directo y retratos

El módulo live.py consulta el marcador diario de ESPN en las cinco competiciones y revisa cada 30 segundos los días de partido activos. Descarga también el resumen de cada encuentro en curso. El navegador consulta la agenda cada 20 segundos y al recuperar el foco. Puede haber retrasos. Los últimos datos llevan hora de consulta. Ante una interrupción superior a 95 segundos se ocultan los pronósticos. La ficha abierta permanece disponible al terminar el partido durante unas horas desde el saque inicial.

El modelo parte de los goles ya marcados y aplica el modelo de Poisson al tiempo restante. Desde el minuto 10 modera la intensidad de acuerdo con tiros y tiros a puerta, con un ajuste adicional por diferencia de expulsiones. Son parámetros heurísticos sin calibración en vivo. Los mercados resueltos salen del ranking. El ranking ordena las opciones por probabilidad marginal y descarta combinaciones sin ningún marcador final compatible. Los porcentajes no se deben multiplicar para evaluar una combinada. Las estadísticas individuales permanecen identificadas como previas.

Los identificadores de jugador se vinculan dentro de cada club usando la plantilla de FotMob. Se verifica nombre normalizado o coincidencia parcial con el mismo dorsal. Los retratos disponibles se almacenan en data/portraits. Ante ausencia de coincidencia fiable o de un retrato descargable aparece una silueta con el dorsal. Ejecutar npm test incluye las pruebas del modelo en vivo y de las transiciones del marcador.

La vista previa de Codex Cloud se inicia con `python3 server.py --cloud`. Esa opción configura el proxy administrado sin credenciales y el almacén de certificados del sistema si el lanzador no los hereda. Para ejecutar en otro entorno se debe omitir la opción. El registro de sincronización rotativo se guarda en data/sync.log, fuera del directorio público.
