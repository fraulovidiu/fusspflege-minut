#!/usr/bin/env bash
# Fetches free portrait stock clips from Pexels (scraped from public search
# pages, no API key) for each scene of reel2.html into assets/src/.
# Usage: ./fetch-stock.sh
set -uo pipefail
cd "$(dirname "$0")"
mkdir -p assets/src
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"

# scene -> search query (portrait videos)
declare -A Q=(
  [s1]="candle%20flame%20dark"
  [s2]="spa%20relax%20woman"
  [s3]="foot%20bath%20spa"
  [s4]="hair%20washing%20salon"
  [s5]="hot%20stone%20massage"
  [s6]="spa%20towels%20candles"
  [s7]="zen%20stones%20water"
)

fetch_scene() {
  local scene="$1" query="$2" out="assets/src/${1}.mp4"
  [ -s "$out" ] && { echo "$scene: already have $out"; return 0; }
  echo "$scene: searching pexels for '$query'"
  local html urls
  html=$(curl -sL --max-time 30 -A "$UA" \
    "https://www.pexels.com/search/videos/${query}/?orientation=portrait" | sed 's|\\/|/|g')
  # portrait files: filename encodes WIDTH_HEIGHT; keep height > width, prefer hd
  urls=$(echo "$html" \
    | grep -oE 'https://videos\.pexels\.com/video-files/[0-9]+/[0-9]+-(hd|uhd|sd)_[0-9]+_[0-9]+_[0-9]+fps\.mp4' \
    | sort -u \
    | awk -F'_' '{ w=$(NF-2); h=$(NF-1); if (h>w && h>=1500) print }')
  local n=0
  while read -r u; do
    [ -z "$u" ] && continue
    n=$((n+1))
    echo "$scene: trying $u"
    if curl -sL --max-time 120 -A "$UA" -o "$out" "$u" && [ "$(stat -c%s "$out" 2>/dev/null || echo 0)" -gt 500000 ]; then
      echo "$scene: OK ($(du -h "$out" | cut -f1))"
      return 0
    fi
    rm -f "$out"
    [ $n -ge 3 ] && break
  done <<< "$urls"
  echo "$scene: WARN no portrait video found"
  return 1
}

for s in s1 s2 s3 s4 s5 s6 s7; do
  fetch_scene "$s" "${Q[$s]}"
done
ls -la assets/src/
