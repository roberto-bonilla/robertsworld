# Robert's World

Blog de tecnología y cultura geek. Es un sitio estático: rápido, seguro y **gratis** de alojar.

## Qué incluye

- Portada con buscador y paginación
- Páginas de artículos con tiempo de lectura, botones para compartir y enlaces anterior/siguiente
- Temas (etiquetas), página "Sobre mí" y página 404
- Modo claro/oscuro (respeta la preferencia del sistema)
- RSS (`/rss.xml`), sitemap y etiquetas para Google y redes sociales
- Se ve bien en el celular
- Sección **Anime** con catálogo, fichas, horario en vivo, géneros y listas personales (datos de AniList)

## Estructura

```
content/posts/     ← tus artículos (.md)
content/images/    ← tus imágenes (se publican en /images/...)
content/about.md   ← página "Sobre mí"
site.config.json   ← nombre, descripción, URL y redes sociales
public/            ← estilos (styles.css), favicon y scripts
build.mjs          ← el generador (no hace falta tocarlo)
```

## Panel de administración (como Wix)

Entra a **https://robertsworld.pages.dev/admin/** para crear, editar y borrar artículos,
wallpapers y descargas, cambiar la página "Sobre mí" y los ajustes del sitio, sin tocar archivos.
Al guardar, el sitio se vuelve a publicar solo en un minuto.

**Primera vez (iniciar sesión con un token de GitHub):**
1. En GitHub ve a **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Nombre: `Panel Robert's World`. Expiración: la que prefieras (por ejemplo, 1 año).
3. **Repository access → Only select repositories →** `robertsworld`.
4. **Permissions → Repository permissions → Contents → Read and write**.
5. **Generate token**, cópialo y pégalo en el panel con **Sign In with Token**.
   El navegador lo recuerda; no lo compartas con nadie.

**Diseño del sitio** (panel → «Diseño del sitio», se guarda en `content/design.json`): tema claro/oscuro, colores,
letras, anchos y esquinas, logo y encabezado, barra de aviso, menú, **portada por bloques** (nota destacada, lista o
cuadrícula de artículos, tarjetas de secciones, banner con imagen, texto libre, últimos wallpapers, espacio) que se
agregan, quitan y ordenan arrastrando, opciones de la página de artículo, pie de página, CSS propio y código extra en `<head>`.

El panel es [Sveltia CMS](https://github.com/sveltia/sveltia-cms) y se configura en `public/admin/config.yml`.

## Escribir un artículo

Crea un archivo en `content/posts/` como `2026-12-05-mi-articulo.md`:

```
---
title: Mi artículo
date: 2026-12-05
description: Resumen corto para la portada y Google.
tags: [gadgets, reviews]
cover: /images/portada.jpg
draft: false
---

Aquí va el texto en **Markdown**.
```

El artículo de ejemplo "Cómo escribir un artículo" tiene la chuleta completa.

## Secciones

### Anime
La sección `/anime/` se arma sola con datos de [AniList](https://anilist.co) (gratis, sin cuenta ni clave):

| Página | Qué tiene |
|:--|:--|
| `/anime/` | Carrusel de destacados, próximos episodios con cuenta regresiva, episodios recientes, tus reseñas, la temporada actual, la próxima, lo más popular y lo mejor valorado |
| `/anime/catalogo/` | Unas 500 series y películas con buscador, filtros (tipo, género, año, temporada, estado), orden, letras A‑Z y páginas |
| `/anime/horario/` | Los estrenos de los próximos 7 días, en la hora local de cada visitante (se actualiza en vivo) |
| `/anime/generos/` | Una página por género |
| `/anime/mis-listas/` | Viendo, Pendiente, Visto, Abandonado y Favoritos. Se guarda en el navegador de cada visitante (sin cuentas) y se puede descargar o cargar una copia |
| `/anime/<serie>/` | Ficha: sinopsis, nota, **dónde verlo legalmente** (Crunchyroll, Netflix…), tráiler, episodios oficiales, relacionados, recomendaciones y tus artículos sobre esa serie |

> El sitio **no aloja ni inserta episodios**: cada ficha enlaza a los servicios oficiales.
> Las sinopsis de AniList están en inglés; puedes escribir la tuya en español (ver abajo).

**Tus artículos de anime.** Ponles la etiqueta `anime` para que salgan en `/anime/`. Si además pegas el enlace
de AniList en «Anime del que habla» (en el panel) o en la cabecera, el artículo aparece dentro de la ficha
y la ficha dentro del artículo:

```
tags: [anime, reseñas]
anime: https://anilist.co/anime/154587/Sousou-no-Frieren/
```

**Tus fichas** (panel → «Anime (mis fichas)», o un archivo en `content/anime/`). Solo hacen falta para personalizar:

```
---
title: Frieren
anilist: https://anilist.co/anime/154587/Sousou-no-Frieren/
destacado: true      # sale en el carrusel de /anime/
semana: true         # «Anime de la semana» en la portada (marca solo uno)
nota: 9.5            # tu nota, aparece junto a la de AniList
ocultar: false       # true = esconderlo de todo el sitio
---

Aquí tu sinopsis en español (reemplaza la de AniList).
```

Si un anime no está en el catálogo, crea su ficha y aparecerá en la siguiente publicación.

**Comentarios (opcional).** Las fichas pueden tener comentarios con [Giscus](https://giscus.app/es), que guarda
cada conversación en GitHub Discussions (gratis). En tu repositorio activa **Settings → Features → Discussions**,
entra a giscus.app, escribe `roberto-bonilla/robertsworld`, elige la categoría (por ejemplo «Announcements») y copia
los cuatro datos (`data-repo`, `data-repo-id`, `data-category`, `data-category-id`) en el panel →
«Ajustes del sitio» → «Comentarios en las fichas de anime». Si los dejas vacíos, no aparecen comentarios.

**Anime: actualización diaria.** Los datos se descargan cada vez que se publica el sitio. El horario se refresca
solo en el navegador, pero para que la temporada, las notas y los próximos episodios no se queden viejos, el
proyecto trae una tarea de GitHub (`.github/workflows/actualizar-anime.yml`) que vuelve a publicar el sitio cada día
a las 5:00 a. m. (Costa Rica). No hay que configurar nada: hace un commit vacío «Actualizar datos de anime» y
Cloudflare publica de nuevo. Para lanzarlo a mano: pestaña **Actions → Actualizar anime (diario) → Run workflow**.

> Opcional, para no crear esos commits: en Cloudflare crea un *deploy hook* (**Settings → Builds → Deploy hooks**)
> y guárdalo en GitHub como secreto `CLOUDFLARE_DEPLOY_HOOK`; la tarea lo usará en su lugar.

**Si AniList falla** al publicar, el sitio se publica igual: usa la última copia guardada (`.cache/`, solo en tu
compu) o, si no hay, deja la sección Anime solo con tus artículos. En tu compu puedes usar
`ANIME_OFFLINE=1 node build.mjs` para no consultar AniList, o `ANIME_REFRESH=1 node build.mjs` para forzar datos nuevos.

Cuántas series se descargan se puede cambiar en `site.config.json` con
`"anime": { "limites": { "populares": 300, "mejorValoradas": 100, "temporada": 100, "proxima": 50 } }`.

Puedes crear más secciones de etiqueta (por ejemplo "Videojuegos") en `site.config.json`, dentro de `"sections"`.

### Ver gratis (`/ver/`)
Series con capítulos completos que **sus propios estudios** suben gratis a YouTube (por ejemplo, el canal oficial
TMS Anime Latino). Se ven dentro del sitio con un reproductor de capítulos; no hay descarga. Cada serie es un archivo
`content/ver/<serie>.json` y se administra en el panel → «Ver gratis (episodios)». Si pones el enlace de AniList,
la serie toma póster y géneros, y su ficha en `/anime/` muestra el botón «Ver gratis aquí».

> Agrega solo videos de canales oficiales. Videos subidos por terceros pueden hacer que den de baja el sitio.

### Wallpapers
Pon imágenes (`.jpg`, `.png` o `.webp`) en `content/wallpapers/`. Si usas subcarpetas
(`content/wallpapers/anime/`, `content/wallpapers/minimalistas/`…) aparecen como filtros.
El nombre del archivo se convierte en el título: `ciudad-neon.jpg` → "Ciudad Neon".
La resolución y el tamaño se calculan solos.

> Comparte solo imágenes tuyas o con permiso para redistribuirlas.

### Descargas
1. Pon el archivo en `content/files/` (por ejemplo `content/files/guia.pdf`).
2. Crea una ficha en `content/descargas/`, por ejemplo `guia.md`:

```
---
title: Guía para principiantes
description: Una frase que explique qué es.
file: /files/guia.pdf
category: Guías
version: 1.0
date: 2026-12-01
---

Texto opcional que aparece en "Más información".
```

Para archivos pesados (más de 25 MB), súbelos a otro sitio (Google Drive, Mega…) y pon el enlace completo en `file:`.

---

## Publicarlo gratis en Cloudflare Pages (paso a paso)

### 1. Sube el proyecto a GitHub
1. Crea una cuenta gratis en <https://github.com>.
2. Haz clic en **New repository**, ponle de nombre `robertsworld` y créalo (puede ser privado).
3. En la página del repositorio, haz clic en **uploading an existing file** y arrastra **todo el contenido** de esta carpeta (no la carpeta `dist`). Luego **Commit changes**.

### 2. Conecta Cloudflare
1. Crea una cuenta gratis en <https://dash.cloudflare.com>.
2. Ve a **Workers & Pages → Create → Pages → Connect to Git** y elige tu repositorio.
3. Configura la compilación:
   - **Framework preset:** None
   - **Build command:** `node build.mjs`
   - **Build output directory:** `dist`
4. **Save and Deploy**. En un minuto tendrás tu blog en `https://robertsworld.pages.dev` (o un nombre parecido).

> Si Cloudflare solo te ofrece crear un *Worker* en vez de *Pages*, también funciona: usa
> build command `node build.mjs` y deploy command `npx wrangler deploy` (el archivo `wrangler.jsonc` ya está listo).

### 3. Ajusta la URL
Abre `site.config.json` y cambia `"url"` por la dirección real de tu blog (sirve para el RSS, el sitemap y al compartir en redes).

### 4. Publicar artículos nuevos
Cada vez que subas o edites un archivo en GitHub (puedes hacerlo directo desde la web con **Add file → Create new file** dentro de `content/posts/`), Cloudflare vuelve a publicar el blog automáticamente.

### Dominio propio (opcional)
Compra un dominio (por ejemplo `robertsworld.com`, unos $10–12 al año) y conéctalo en Cloudflare en **Custom domains**. El certificado HTTPS es gratis.

---

## Verlo en tu computadora (opcional)
Necesitas [Node.js](https://nodejs.org) 18 o superior:

```
node build.mjs
npx serve dist
```

## Personalizar
- **Color principal:** cambia `--accent` al inicio de `public/styles.css`.
- **Redes sociales:** pon tus enlaces en `site.config.json` y aparecerán en el pie de página.
