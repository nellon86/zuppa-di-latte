# Zuppa di latte 🥛

Plugin de [Nuvio](https://github.com/NuvioMedia/NuvioMobile) con fuentes de **películas, series y anime en español e italiano**. Cada enlace lleva la bandera del idioma:

| Bandera | Idioma |
|---|---|
| 🇪🇸 CASTELLANO | Doblaje en castellano |
| 🇲🇽 LATINO | Doblaje latino |
| 💬🇪🇸 SUB ESP (VOSE) | Versión original con subtítulos en español |
| 🇮🇹 ITA | Doblaje italiano |
| 💬🇮🇹 SUB ITA | Versión original con subtítulos en italiano |

## Instalación

En Nuvio → Ajustes → Plugins → Añadir repositorio:

```
https://raw.githubusercontent.com/nellon86/zuppa-di-latte/main/manifest.json
```

Cada web es un scraper aparte: se pueden activar y desactivar por separado.

## Scrapers

| Scraper | Idiomas | Cómo encuentra el título | Servidores |
|---|---|---|---|
| 🇲🇽 Cuevana · CineCalidad · Fanpelis | Latino | ID de TMDB (videoapp.zip) | Vimeos |
| 🇪🇸🇲🇽 FlixLatam · SoloLatino | Castellano, latino, VOSE | ID de IMDb (embed69) | VidHide, StreamWish, Voe |
| 🇪🇸🇲🇽 CineHax | Castellano, latino, VOSE | ID de TMDB (MovieMaster) | MovieMaster |
| 🇪🇸🇲🇽 PoseidonHD2 | Castellano, latino, VOSE | Búsqueda + ID de TMDB en la URL | StreamWish, Voe, Dood |
| 🇪🇸🇲🇽 Cine24h | Castellano, latino, VOSE | Búsqueda + año | Voe, Lulustream, StreamWish… |
| 🇪🇸🇲🇽 SeriesFlix (series) | Castellano, latino, VOSE | Búsqueda + año | Nupload, Voe |
| 🇪🇸🇲🇽 PelisflixHD | Castellano, latino, VOSE | Búsqueda + año | Nupload, Voe |
| 💬🇪🇸 SeriesTurcas (series) | VOSE | Búsqueda (título turco o español) + año | Esprinahy, Voe |
| 🇮🇹 StreamingCommunity | ITA, SUB ITA | Búsqueda + ID de TMDB de la ficha | VixCloud |
| 🇮🇹 CB01 | ITA, SUB ITA | Dirección directa (`/titolo-año/`, `/serietv/titolo/`) | MixDrop (vía StayOnline) |
| 🇮🇹 AnimeUnity | ITA, SUB ITA | Búsqueda + ID de AniList | VixCloud |
| 🇮🇹 AnimeSaturn | ITA, SUB ITA | Búsqueda + ID de AniList/MAL | Reproductor propio |
| 🇮🇹 AnimeWorld | ITA, SUB ITA | Búsqueda + ID de AniList/MAL | MP4 directo |

### Fuentes que no se incluyen

- **Altadefinizione01**: su reproductor (vidxgo) cifra la página y el enlace caduca a los pocos minutos; la app original lo renueva en segundo plano, cosa que un plugin no puede hacer. Su catálogo es el de StreamingCommunity.
- **euroStreaming**: MixDrop y DeltaBit pasan por clicka.cc (casilla de Cloudflare + captcha) y MaxStream por uprot (claves privadas).
- **GuardaSerie / GuardaFlix**: piden la casilla de verificación humana de Cloudflare.
- **Doramasflix**: la web cambió de plataforma y su API ya no responde.
- **MaxStream** (CB01 y otras): pasa por uprot, que necesita claves privadas.
- Servidores sin soporte: **VidMoly** (exige cookie de sesión) y **Filemoon** (ahora es una aplicación web).

## Dominios

Los dominios de cada web están en [`domains.json`](domains.json), en orden de preferencia: cada scraper usa el primero que responde y los demás son alternativas.

La action **dominios** los revisa cada lunes. También se puede lanzar a mano en *Actions → dominios → Run workflow*, indicando las webs (`cb01,seriesflix`) o dejándolo vacío para revisarlas todas. Para cada web:

1. **Primera fuente: [Streamflix Reborn](https://git.gay/streamflix-reborn2/streamflix)**, que actualiza sus dominios casi a diario. Si usa el mismo dominio, no hay nada que buscar.
2. Abre cada dominio, sigue las redirecciones y comprueba que la página es la web correcta (expresión `marker`), no un dominio aparcado o un clon.
3. Un dominio nuevo verificado se guarda directamente en `main`, con nueva versión del plugin para que Nuvio lo descargue. Si el anterior también funciona, se queda como alternativa; si estaba muerto, se quita.
4. Si la web bloquea a los servidores de GitHub (Cine24h, AnimeUnity) y Streamflix usa otro dominio que existe, se añade **sin verificar como alternativa detrás del actual**: en el dispositivo el scraper prueba primero el de siempre y, si falla, el de Streamflix. Si el actual deja de existir, el de Streamflix pasa a ser el principal. Se avisa en la incidencia para probar esa web en Nuvio.
5. Si todos los dominios conocidos están muertos y Streamflix no ayuda, prueba el mismo nombre con otras terminaciones (.lol, .site…).
6. Antes de guardar, prueba el scraper con el dominio nuevo; si no encuentra ninguna fuente, deja el anterior.
7. Los avisos (web que no funciona, dominio añadido sin verificar, cambio deshecho) van a una incidencia con la etiqueta `dominios`; una revisión completa sin avisos la cierra.

## Desarrollo

```
npm install
npm run build        # genera providers/*.js y manifest.json
npm test             # prueba todos los scrapers con tests/cases.json
node tools/test.mjs cb01,embed69   # solo algunos
TV=1 npm test        # simula Nuvio TV (sin setTimeout)
node tools/check-domains.mjs cb01  # revisa dominios (STREAMFLIX_DIR=… para usar Streamflix Reborn)
```

- El código está en `src/` y se empaqueta con esbuild en un archivo por scraper (`providers/`). No editar `providers/` a mano.
- `src/core/` es el núcleo compartido con el plugin de anime de `nellon86/bulto`: peticiones, extractores de servidores, formato de las fuentes y mapeo de anime (AniList).
- `src/core/tmdb.js` resuelve títulos, año e ID de IMDb desde TMDB para películas y series.
- **Ojo con las pruebas desde servidores**: varias webs bloquean IPs de centros de datos (Cine24h, AnimeUnity, Voe) y varios servidores atan el enlace a la IP que lo pidió (MovieMaster, VidHide, StreamWish, MixDrop). Desde un servidor con IP variable salen falsos negativos; en el dispositivo funcionan.
- El botón "Probar" de Nuvio (Matrix, TMDB 603) muestra un diagnóstico del scraper con un título real.
