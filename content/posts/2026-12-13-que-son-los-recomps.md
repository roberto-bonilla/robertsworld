---
title: "¿Qué son los recomps? Cómo jugar Ocarina of Time, Star Fox 64 y Jak and Daxter nativos en PC"
date: 2026-12-13T14:20:00Z
description: Explicado fácil, qué son los recomps y ports de fans, en qué se diferencian de un emulador, por qué se ven mejor que el original y cómo jugar Ocarina of Time, Star Fox 64 y Jak and Daxter en PC de forma legal.
tags: [videojuegos, recomps]
cover: /images/recomps-portada.webp
cover_focus: centro
cover_zoom: '100'
cover_effect: ninguno
cover_size: completa
cover_completa: false
cover_alt: Carátulas de The Legend of Zelda Ocarina of Time, Star Fox 64 y Jak and Daxter The Precursor Legacy
draft: false
---

Si alguna vez entraste a la sección de [Videojuegos](/videojuegos/#recomps) y viste esa lista de «Recomps y ports» con nombres raros y números de versión, y pensaste *«¿y esto qué es?»*, este artículo es para ti.

La idea es sencilla y casi mágica: **fans de todo el mundo están convirtiendo juegos clásicos en programas nativos para PC**. No es emular, ni un remaster oficial: es el juego original, funcionando directo en tu computadora, en pantalla ancha y a 60 cuadros por segundo o más.

Te explico qué son, por qué se ven mejor y cómo jugar tres de los más famosos: **Ocarina of Time**, **Star Fox 64** y **Jak and Daxter**.

## Primero lo básico: emulador vs. port nativo

Para entender un recomp, ayuda compararlo con algo que seguro ya conoces: **el emulador**.

- **Un emulador** es un programa que *se hace pasar* por la consola. Imita el procesador, la memoria y el chip de video del Nintendo 64 o del PlayStation 2, y le da de comer el juego original como si estuviera en la consola de verdad. Funciona, pero es como hablar con alguien a través de un traductor: hay un intermediario todo el tiempo, y a veces se le escapan detalles (gráficos que fallan, sonido que se corta, cosas que van lentas).
- **Un port nativo** elimina al traductor. El juego se convierte en un programa de PC de verdad, como cualquier juego de Steam. La computadora lo entiende directamente.

¿Y cómo se convierte un juego de 1997 en un programa de PC si Nintendo nunca publicó el código? Aquí entran los dos grandes trucos de la comunidad.

### Truco 1: la descompilación

Un grupo de fans toma el juego y, durante **años**, reescribe a mano su código en un lenguaje que los humanos pueden leer (C, normalmente). La regla de oro es que, al compilar ese código, el resultado tiene que ser **idéntico, byte por byte, al juego original**. Así saben que no se equivocaron en nada.

Una vez que existe ese código, otro equipo lo adapta para que corra en PC. Así nacieron **Ship of Harkinian** (Ocarina of Time) y **Starship** (Star Fox 64).

### Truco 2: la recompilación estática

Es el «recomp» en sentido estricto, y es más reciente. En lugar de reescribir todo a mano, una herramienta **traduce automáticamente** las instrucciones del juego original a código de PC. Es como pasar un libro entero por un traductor muy literal, pero hecho una sola vez y por adelantado, no mientras juegas.

El ejemplo más famoso es **Zelda 64: Recompiled**, que hizo esto con *Majora's Mask* usando la herramienta **N64: Recompiled**.

En la práctica, la gente le dice «recomp» a todo este mundo de ports hechos por fans, y así lo llamamos también en la sección. Lo importante para ti como jugador es el resultado: **juegos clásicos que corren nativos en PC**.

## ¿Por qué se ven (y se juegan) mejor?

Como el juego ya no depende de imitar una consola de hace casi 30 años, se le pueden agregar cosas que en el original eran imposibles:

| Mejora | Qué significa |
|:--|:--|
| **Pantalla ancha** | Adiós a las franjas negras: 16:9 y hasta ultrawide. |
| **Alta resolución** | 1080p, 1440p o 4K, con bordes nítidos en vez de la imagen borrosa del N64. |
| **60 cuadros o más** | El N64 corría muchos juegos a 20 o 30 cuadros por segundo; aquí se mueven fluidos. |
| **Cargas al instante** | Sin lectura de disco ni cartucho de por medio. |
| **Controles modernos** | Control de Xbox, PlayStation o Switch, teclado y mouse, y en algunos casos, cámara con el stick derecho. |
| **Mods y extras** | Paquetes de texturas en HD, trucos, modos de dificultad, randomizers y más. |

Y lo mejor: **no necesitas una computadora potente**. Son juegos pensados para consolas de los noventa y principios de los 2000, así que corren bien hasta en laptops sencillas.

## Lo legal: necesitas tu propia copia

Esto es lo más importante del artículo, así que va en negrita: **ninguno de estos proyectos incluye el juego**. Lo que descargas es solo «el motor»; los gráficos, la música y los niveles salen de **tu propia copia original** del juego, que el programa lee una sola vez para armar su versión de PC.

- Para los juegos de **Nintendo 64**, necesitas una copia (un «dump») de tu cartucho. Se hace con un lector de cartuchos que se conecta a la computadora.
- Para **Jak and Daxter**, necesitas tu disco de **PlayStation 2**, copiado a la computadora.

Los propios equipos lo repiten en todas sus páginas: no apoyan la piratería. Por eso aquí **no vas a encontrar enlaces a descargas de juegos**, solo a los proyectos oficiales.

## The Legend of Zelda: Ocarina of Time → Ship of Harkinian

**Ship of Harkinian** (o *SoH*, para los amigos) es el port de PC de *Ocarina of Time* hecho por el equipo **Harbour Masters**, sobre la descompilación del grupo **ZeldaRET**. Salió en 2022 y no ha parado de crecer: la versión más reciente es la **9.3.2**, del **7 de diciembre de 2026**.

**Qué trae:**

- Pantalla ancha, alta resolución y opción de jugar a 60 cuadros o más.
- Menú de mejoras con decenas de opciones: saltar escenas que ya viste, cambiar objetos más rápido, ajustes de dificultad y más.
- Compatibilidad con la versión **Master Quest**, la variante con mazmorras más difíciles.
- Soporte para mods y paquetes de texturas.
- *Randomizer* integrado: mezcla la ubicación de los objetos para que cada partida sea distinta.

**Cómo jugarlo:**

1. Revisa que tu copia sea compatible en la página oficial del proyecto, [ship.equipment](https://ship.equipment/).
2. Descarga la última versión desde la [página oficial en GitHub](https://github.com/HarbourMasters/Shipwright/releases).
3. Descomprime el archivo y abre `soh.exe`.
4. Cuando te lo pida, elige tu copia del juego. El programa arma sus archivos (tarda un par de minutos la primera vez) y arranca.

Con la tecla **Esc** abres el menú de opciones, donde está todo lo bueno.

> **¿Y el Ocarina of Time de Switch 2?** No hay que confundirlo: el remake oficial que Nintendo lanzó el **5 de noviembre** en exclusiva para **Switch 2** es otro juego, rehecho desde cero, y es justamente el que encabeza el [top 5 de Switch 2](/videojuegos/) esta semana. *Ship of Harkinian* es el juego original de 1998, mejorado por fans. Son dos formas muy distintas de volver a Hyrule, y cada una tiene su encanto.

## Star Fox 64 → Starship

**Starship** es el port de *Star Fox 64* (también conocido como *Lylat Wars*), del mismo equipo **Harbour Masters**, basado en la descompilación del juego. Salió a finales de 2024 y su versión más reciente es la **2.0.0**.

**Qué trae:**

- Pantalla ancha y ultrawide, alta resolución y 60 cuadros por segundo.
- Trucos integrados, como bombas o vidas infinitas, para los que solo quieren disfrutar el viaje.
- Opción de cambiar las voces por las de la versión europea o japonesa (si tienes esas copias).
- Soporte para mods.

**Cómo jugarlo:**

1. Necesitas tu copia de **Star Fox 64 de Estados Unidos** (versión 1.0 o 1.1), en formato `.z64`. Las versiones de Europa y Japón no sirven como base.
2. Descarga la última versión desde la [página oficial en GitHub](https://github.com/HarbourMasters/Starship/releases).
3. Descomprime todo en una carpeta, abre `starship.exe` y elige tu copia del juego.

¡Y a hacer *barrel rolls*!

## Jak and Daxter → OpenGOAL

*Jak and Daxter* es un caso especial y fascinante. **Naughty Dog** programó el juego en **GOAL**, un lenguaje inventado por ellos mismos. El equipo de **OpenGOAL** no solo tuvo que descompilarlo: tuvo que **reconstruir desde cero un compilador para ese lenguaje** para poder volver a convertirlo en un programa de PC. Un trabajo de locos.

<figure class="rw-img" data-size="100"><span class="rw-frame"><img src="/images/recomps-jak-samos.webp" alt="Cabaña de Samos el Sabio en Jak and Daxter con el portal azul, corriendo en PC con OpenGOAL"></span><figcaption>La cabaña de Samos en Sandover, en pantalla ancha y alta resolución. Captura: proyecto OpenGOAL. Juego: © Sony Interactive Entertainment / Naughty Dog.</figcaption></figure>

**Cómo está cada juego:**

- **Jak and Daxter: The Precursor Legacy:** completo y pulido desde hace años.
- **Jak II:** en beta, pero para el jugador normal ya está prácticamente completo.
- **Jak 3:** todavía en desarrollo.

La versión más reciente es la **0.3.9**, del **15 de octubre de 2026**.

<figure class="rw-img" data-size="100"><span class="rw-frame"><img src="/images/recomps-jak-jungla.webp" alt="Selva Prohibida de Jak and Daxter con árboles morados y plataformas, corriendo en PC con OpenGOAL"></span><figcaption>La Selva Prohibida, con todo su detalle a la vista. Captura: proyecto OpenGOAL. Juego: © Sony Interactive Entertainment / Naughty Dog.</figcaption></figure>

**Cómo jugarlo:**

1. Entra a la página oficial, [opengoal.dev](https://opengoal.dev/), y descargá el **launcher** (el programa que instala y actualiza todo).
2. Copia tu disco de **PlayStation 2** a la computadora. Sirven las versiones americana, europea y japonesa, incluso las de *Greatest Hits*. **No sirven** las reediciones de PS3, PS4 o PS5.
3. Abre el launcher, elige tu copia y deja que haga su magia. En la página oficial hay un video con el paso a paso.

## ¿Y qué otros juegos hay?

Estos tres son apenas la puerta de entrada. Hay ports de **Majora's Mask**, **Mario Kart 64**, **Perfect Dark**, **Sonic Unleashed**, **Twilight Princess** y muchos más, y cada semana aparece alguno nuevo.

En la sección de [Videojuegos](/videojuegos/#recomps) seguimos los proyectos más importantes, con su última versión y su actividad reciente. **Se actualiza sola cada 4 horas**, así que es la forma más fácil de enterarte cuando tu juego favorito recibe mejoras.

## En resumen

- **Un recomp o port** convierte un juego clásico en un programa nativo de PC, sin emulador de por medio.
- **Se ven mejor** porque se les puede agregar pantalla ancha, alta resolución, más cuadros por segundo, cargas instantáneas y mods.
- **Son legales de usar** con tu propia copia del juego: los proyectos no incluyen nada de Nintendo ni de Sony.
- **Para empezar**, *Ship of Harkinian* es la mejor opción: es el más pulido y el más fácil de instalar.

Si tienes guardados tus cartuchos del N64 o tus discos del PS2, este es el mejor momento para desempolvarlos.

*Versiones al 13 de diciembre de 2026, tomadas de las páginas oficiales de cada proyecto en GitHub. Carátulas: © Nintendo (Ocarina of Time y Star Fox 64) y © Sony Interactive Entertainment / Naughty Dog (Jak and Daxter).*
