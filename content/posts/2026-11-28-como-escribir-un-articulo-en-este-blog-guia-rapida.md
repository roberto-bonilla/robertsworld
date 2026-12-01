---
title: Cómo escribir un artículo en este blog (guía rápida)
date: 2026-11-28
description: Chuleta de Markdown para escribir artículos en Robert's World. Bórralo o ponle draft cuando ya no lo necesites.
tags:
  - guías
  - blog
cover: ''
cover_focus: centro
cover_zoom: '100'
cover_effect: ninguno
cover_size: completa
cover_completa: false
cover_alt: ''
draft: true
---

Cada artículo es un archivo `.md` dentro de la carpeta `content/posts/`. El nombre del archivo define la dirección del artículo:

```
content/posts/2026-12-05-mi-review-del-nuevo-gadget.md
→ tusitio.com/posts/mi-review-del-nuevo-gadget/
```

## La cabecera

Arriba de todo va este bloque entre guiones:

```
---
title: Mi review del nuevo gadget
date: 2026-12-05
description: Una frase que resuma el artículo (sale en Google y en la portada).
tags: [reviews, gadgets]
cover: /images/mi-foto.jpg
draft: false
---
```

- `cover` es opcional: pon la imagen en `content/images/`.
- Con `draft: true` el artículo no se publica (útil para borradores).

## Formato básico

- `**negrita**` → **negrita**
- `*cursiva*` → *cursiva*
- `[un enlace](https://ejemplo.com)` → [un enlace](https://ejemplo.com)
- `## Subtítulo` para secciones
- `- elemento` para listas
- `> cita` para citas
- Tres comillas invertidas para bloques de código:

```js
console.log("Hola desde Robert's World");
```

## Imágenes

```
![Descripción de la imagen](/images/foto.jpg)
```

¡Y listo! Guarda, sube el cambio a GitHub y en un minuto estará publicado.
