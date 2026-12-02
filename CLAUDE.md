# Reglas para Claude en Robert's World

Este archivo lo lee Claude cada vez que trabaja en este sitio. Las reglas de aquí se siguen siempre.

## Imágenes: siempre con descripción (texto alternativo)

Toda imagen que se agregue al sitio debe llevar un texto alternativo (`alt`) que describa lo que se ve. Ayuda a que el sitio aparezca en Google Imágenes y a las personas que usan lectores de pantalla.

- **Al subir o insertar una imagen** (en un artículo, descarga, juego, tienda, estreno o wallpaper), escribe siempre su descripción. Nunca dejes `alt=""` ni `![](...)` vacío en Markdown.
- **Cómo escribirla:** una frase corta (unas 5 a 15 palabras) que diga qué se ve, en español, con los nombres que alguien buscaría en Google (serie, personaje, modelo de la figura, juego).
  - Bien: `![SDF-1 Macross DX Chogokin en modo fortaleza con las luces encendidas](/images/sdf1-dx-luces.webp)`
  - Mal: `![](/images/sdf1-dx-luces.webp)`, `![imagen](...)`, `![foto 1](...)`
- No empieces con "imagen de" o "foto de", y no repitas la misma descripción en varias fotos del mismo artículo.
- **Al cambiar el código** (`build.mjs`, `lib/*.mjs`): cada `<img>` que se genere debe tener un `alt` con el título o una descripción del elemento (por ejemplo `alt="${esc(x.titulo)}"`). Solo se permite `alt=""` en imágenes puramente decorativas que no aportan información.
- **Antes de terminar** cualquier cambio que agregue imágenes, revisa que ninguna haya quedado sin descripción.
