# Fußpflege Minut – Instagram Reel (9:16)

Ein 30-Sekunden-Reel (1080×1920, 30 fps, H.264 MP4) im Look der Website:
gleiche Farbpalette, gleiche Schriften (Cormorant Garamond + Lato), warme,
entspannende Stimmung. Keine Sprachausgabe – nur Text, sanfte Übergänge und
ein leiser generierter Ambient-Klangteppich.

## Ablauf (30 s)

| Zeit | Szene |
|------|-------|
| 0:00–0:04 | Intro – Logo & „Ihr Wohlfühlort für Körper & Seele“ |
| 0:04–0:09 | Fußpflege – € 42 |
| 0:09–0:13 | Fußreflexzonenmassage – € 33 · 30 Min. |
| 0:13–0:17 | Head Spa – ab € 49 (Classic · Premium · Luxus · Kids) |
| 0:17–0:22 | Massagen – ab € 39 (Wellness · Hot Stone · Ayurveda …) |
| 0:22–0:26 | Standort – Gartenstraße 88, Rottenburg + ★ 5,0 Google |
| 0:26–0:30 | Call-to-Action – Termin per WhatsApp |

## Dateien

- `reel.html` – die komplette Animation. Einfach im Browser öffnen für eine
  Live-Vorschau in Endlosschleife.
- `render.js` – rendert das Video Bild für Bild (Playwright + ffmpeg).
- `fusspflege-minut-reel.mp4` – das fertige Video.
- `assets/fonts/` – lokale Kopien der Google Fonts (OFL-Lizenz).
- `assets/img/` – optionale Fotos, siehe unten.

## Video neu erzeugen

```bash
cd reel
node render.js                 # Standard: 30 fps, CRF 17
node render.js --fps 60 --crf 15 --out reel-hq.mp4
```

Benötigt: Node mit `playwright` (Chromium) und ein ffmpeg mit
libx264 + AAC (Pfad ggf. über `FFMPEG_PATH` setzen, sonst wird
`@ffmpeg-installer/ffmpeg` bzw. das System-ffmpeg verwendet).

## Echte Fotos verwenden

Die Website verlinkt ihre Servicebilder als externe Unsplash-URLs; in der
Sandbox, in der dieses Reel erzeugt wurde, waren Bild-CDNs nicht erreichbar.
Die Szenen nutzen daher gemalte, markenkonforme Illustrationen. Wer die
echten Fotos möchte, legt sie einfach hier ab und rendert neu:

```
assets/img/fusspflege.jpg   → Szene „Fußpflege"
assets/img/reflex.jpg       → Szene „Fußreflexzonenmassage"
assets/img/headspa.jpg      → Szene „Head Spa"
assets/img/massage.jpg      → Szene „Massagen"
```

Vorhandene Bilder werden automatisch mit einem sanften Ken-Burns-Zoom
eingeblendet (Hochformat ≥ 1080×1300 empfohlen); fehlende Bilder fallen auf
die Illustrationen zurück.

## Musik

Die Tonspur ist ein bewusst leiser, GEMA-freier Ambient-Pad (generiert).
Beim Posten kann sie problemlos durch Instagram-/TikTok-Musik ersetzt werden.
