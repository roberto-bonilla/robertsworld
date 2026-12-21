# Genera miniaturas livianas para las galerías de Wallpapers.
# content/wallpapers/<carpeta>/<imagen>  →  content/wallpapers/<carpeta>/thumbs/<imagen>.webp (720 px de ancho)
# Solo rehace las que faltan o cuya imagen original cambió. Borra miniaturas huérfanas.
# Uso: python scripts/miniaturas.py
import os
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
BASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "content", "wallpapers")
ANCHO = 720
hechas = borradas = 0
for raiz, carpetas, archivos in os.walk(BASE):
    if os.path.basename(raiz) == "thumbs":
        continue
    imgs = [f for f in archivos if f.lower().endswith((".webp", ".jpg", ".jpeg", ".png"))]
    th = os.path.join(raiz, "thumbs")
    validas = set()
    for f in imgs:
        src = os.path.join(raiz, f)
        dst = os.path.join(th, os.path.splitext(f)[0] + ".webp")
        validas.add(os.path.basename(dst))
        if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
            continue
        os.makedirs(th, exist_ok=True)
        im = Image.open(src).convert("RGB")
        if im.width > ANCHO:
            im = im.resize((ANCHO, round(im.height * ANCHO / im.width)), Image.LANCZOS)
        im.save(dst, "WEBP", quality=80, method=6)
        hechas += 1
    if os.path.isdir(th):
        for f in os.listdir(th):
            if f not in validas:
                os.remove(os.path.join(th, f)); borradas += 1
print(f"Miniaturas nuevas: {hechas} · borradas: {borradas}")

# ---------- Imágenes de artículos: versiones de 160, 480 y 960 px ----------
# content/images/<ruta>  →  content/images/_160/, _480/ y content/images/_960/<ruta>.webp
# El sitio las usa con srcset: cada navegador baja solo el tamaño que necesita.
IMGS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "content", "images")
ANCHOS = (160, 480, 960)
hechas = borradas = 0
validas = {w: set() for w in ANCHOS}
for raiz, carpetas, archivos in os.walk(IMGS):
    carpetas[:] = [c for c in carpetas if not (c.startswith("_") and c[1:].isdigit())]
    for f in archivos:
        if not f.lower().endswith((".webp", ".jpg", ".jpeg", ".png")):
            continue
        src = os.path.join(raiz, f)
        rel = os.path.splitext(os.path.relpath(src, IMGS))[0] + ".webp"
        ancho = None
        for w in ANCHOS:
            dst = os.path.join(IMGS, f"_{w}", rel)
            if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
                validas[w].add(os.path.normcase(dst)); continue
            if ancho is None:
                with Image.open(src) as im0: ancho = im0.width
            if ancho < w * 1.15:  # no vale la pena: casi del mismo tamaño que la original
                continue
            im = Image.open(src)
            im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
            im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            im.save(dst, "WEBP", quality=80, method=6)
            validas[w].add(os.path.normcase(dst)); hechas += 1
for w in ANCHOS:
    base = os.path.join(IMGS, f"_{w}")
    for raiz, _, archivos in os.walk(base):
        for f in archivos:
            p = os.path.join(raiz, f)
            if os.path.normcase(p) not in validas[w]:
                os.remove(p); borradas += 1
print(f"Imágenes livianas nuevas: {hechas} · borradas: {borradas}")
