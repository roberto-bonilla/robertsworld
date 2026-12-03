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
