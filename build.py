"""Bygg @matildasbilder lokalt med python build.py och Pillow."""
import json
import re
import unicodedata
from io import BytesIO
from hashlib import sha256
from pathlib import Path
from urllib.parse import quote

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "docs"
ORIGINAL = ROOT / "original"
CACHE = ROOT / ".build-cache.json"
PHOTOGRAPHER = "@matildasbilder"
VARIANTS = [("", 1600, 88), ("-thumb", 800, 78)]


def read(path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def write(path, data):
    # Byt fil först när hela innehållet är skrivet.
    if path.exists() and path.read_bytes() == data:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def encode(data):
    return (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode()


def convert(source, targets):
    with Image.open(source) as raw:
        # Läs orienteringen innan vi tar bort metadata, inklusive GPS.
        img = ImageOps.exif_transpose(raw)
        profile = img.info.get("icc_profile") if img.mode == "RGB" else None
        img = img.convert("RGBA" if img.has_transparency_data else "RGB")
        img.info.clear()
        # Skapa ny EXIF med bara fotografens namn.
        exif = Image.Exif()
        exif[315] = PHOTOGRAPHER  # Artist
        for target, (_, size, quality) in zip(targets, VARIANTS):
            small = img.copy()
            small.thumbnail((size, size), Image.Resampling.LANCZOS)
            buf = BytesIO()
            small.save(buf, "WEBP", quality=quality, method=6, exif=exif.tobytes(),
                       icc_profile=profile or b"")
            write(target, buf.getvalue())


def nfc(name):
    # Samma bokstav kan lagras som ett eller flera Unicode-tecken.
    return unicodedata.normalize("NFC", name)


def web_name(name, identity):
    # Behåll enkla URL:er. Särskilj t.ex. "sjo", "sjö" och "sjå".
    if re.fullmatch(r"[a-zA-Z0-9._-]+", name):
        return name
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^a-zA-Z0-9._-]+", "-", plain).strip("._-") or "foto"
    code = sha256(nfc(identity).encode()).hexdigest()[:10]
    return f"{slug[:180]}-{code}"


def main():
    ORIGINAL.mkdir(exist_ok=True)
    files = sorted(p for p in ORIGINAL.glob("*/*") if p.is_file()
                   and not any(s.startswith(".") for s in p.parts[-2:])
                   and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"})
    if not files:
        raise SystemExit("Lägg foton i original/<kategori>/ och kör igen. docs är oförändrad.")
    assets = {name: (SRC / name).read_bytes() for name in ("index.html", "stil.css", "galleri.js")}
    cache = read(CACHE, {})
    photos, metadata, jobs = [], {}, []
    used = set()
    # Behåll den befintliga stavningen i metadata även efter byte av filsystem.
    paths = {nfc(p.stem): p for p in (ROOT / "metadata").glob("*.json")}
    keys = {}
    for source in files:
        folder = nfc(source.parent.name)
        path = paths.get(folder, ROOT / "metadata" / (folder + ".json"))
        if path not in metadata:
            metadata[path] = read(path, {"namn": folder.capitalize(), "ordning": 1, "bilder": {}})
            keys[path] = {nfc(k): k for k in metadata[path]["bilder"]}
        category = metadata[path]
        name = keys[path].get(nfc(source.name), nfc(source.name))
        entry = category["bilder"].setdefault(name, {
            "titel": "", "alt": "", "datum": "", "plats": "", "utvald": False
        })
        web_folder = web_name(folder, folder)
        stem = web_name(source.stem, source.name)
        targets = [OUT / "bilder" / web_folder / (stem + suffix + ".webp")
                   for suffix, _, _ in VARIANTS]
        for target in targets:
            key = str(target).casefold()
            if key in used:
                raise SystemExit(f"Namnkrock vid {target}. Byt namn på en av bilderna.")
            used.add(key)
        jobs.append((source, targets))
        title = entry.get("titel") or source.stem.replace("_", " ")
        # Publicera bara de avsedda fälten.
        photos.append(dict(fil=quote(targets[0].relative_to(OUT).as_posix()),
                           thumb=quote(targets[1].relative_to(OUT).as_posix()),
                           titel=title, alt=entry.get("alt") or title,
                           kategori=category["namn"], ordning=category.get("ordning", 1),
                           utvald=entry.get("utvald", False), datum=entry.get("datum", ""),
                           plats=entry.get("plats", "")))

    count = 0
    for source, targets in jobs:
        key = source.relative_to(ORIGINAL).as_posix()
        with source.open("rb") as stream:
            digest = sha256(str((VARIANTS, PHOTOGRAPHER, targets[0].relative_to(OUT).as_posix())).encode())
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(chunk)
        if cache.get(key) != digest.hexdigest() or not all(p.is_file() for p in targets):
            convert(source, targets)
            cache[key] = digest.hexdigest()
            count += 1

    for path, data in metadata.items():
        write(path, encode(data))
    photos.sort(key=lambda p: (p["ordning"], p["kategori"]))
    write(OUT / "bilder.json", encode(photos))
    # Behåll formatet för den första versionen av galleri.js.
    rows = [[p["fil"].removeprefix("bilder/"), p["titel"], p["kategori"], p["alt"],
             p["thumb"].removeprefix("bilder/"), p["utvald"]]
            for p in photos]
    write(OUT / "bilder.js", b"const bilder = " + encode(rows) + b";\n")
    for name, data in assets.items():
        write(OUT / name, data)
    write(CACHE, encode(cache))
    print(f"{len(photos)} foton, {count} konverterade. Kontrollera docs före publicering.")


if __name__ == "__main__":
    main()
