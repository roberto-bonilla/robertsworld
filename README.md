# Robert's World

Blog de tecnología y cultura geek. Es un sitio estático: rápido, seguro y **gratis** de alojar.

## Qué incluye

- Portada con buscador y paginación
- Páginas de artículos con tiempo de lectura, botones para compartir y enlaces anterior/siguiente
- Temas (etiquetas), página "Sobre mí" y página 404
- Modo claro/oscuro (respeta la preferencia del sistema)
- RSS (`/rss.xml`), sitemap y etiquetas para Google y redes sociales
- Se ve bien en el celular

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

Entra a **https://robertsworldcr.com/admin/** para crear, editar y borrar artículos,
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

### Comentarios en los artículos
Los comentarios se guardan en una base de datos D1 de Cloudflare y cada uno espera tu aprobación. El aviso llega por correo con Resend (gratis).
La sección aparece sola cuando el proyecto de Pages tiene estas tres cosas en **Settings** (Production):
- **Bindings → D1 database**: nombre de variable `DB`, conectada a una base nueva (por ejemplo `robertsworld-comentarios`). La tabla se crea sola.
- **Variables and Secrets → Secret** `RESEND_API_KEY`: la clave de <https://resend.com> (nunca la pongas en el repositorio).
- **Variables and Secrets → Secret** `AVISO_CORREO`: el correo donde quieres los avisos. Debe ser el mismo con el que creaste la cuenta de Resend.

Después de agregarlas hay que volver a publicar (**Deployments → Retry deployment**). Para apagar los comentarios: panel → Diseño → artículos → «Permitir comentarios».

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
