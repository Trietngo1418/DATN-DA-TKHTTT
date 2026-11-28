#!/usr/bin/env sh
# Dựng lại tài nguyên bản đồ tự phục vụ (đã commit sẵn, chỉ chạy khi cần làm mới):
#   - web/public/tiles/ueh.pmtiles: cắt từ bản build Protomaps, vừa ba Cơ sở A, B, N, zoom 0–15.
#   - web/public/glyphs/: glyph Noto Sans cho nhãn bản đồ, chỉ các dải Latin và tiếng Việt.
# Cần go-pmtiles (https://github.com/protomaps/go-pmtiles/releases) trong PATH hoặc biến PMTILES.
# Dùng: sh web/scripts/fetch-map-assets.sh [YYYYMMDD]   (mặc định 20261128, bản đang dùng)
set -eu
BUILD="${1:-20261128}"
PMTILES="${PMTILES:-pmtiles}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
# Khớp TILE_BOUNDS trong web/src/map/style.ts.
BBOX="106.625,10.695,106.712,10.795"

mkdir -p "$HERE/public/tiles"
"$PMTILES" extract "https://build.protomaps.com/$BUILD.pmtiles" "$HERE/public/tiles/ueh.pmtiles" \
  --bbox="$BBOX" --maxzoom=15

for font in "Noto Sans Regular" "Noto Sans Medium" "Noto Sans Italic"; do
  mkdir -p "$HERE/public/glyphs/$font"
  enc=$(printf '%s' "$font" | sed 's/ /%20/g')
  for range in 0-255 256-511 768-1023 7680-7935 8192-8447; do
    curl -fsSL -o "$HERE/public/glyphs/$font/$range.pbf" \
      "https://protomaps.github.io/basemaps-assets/fonts/$enc/$range.pbf"
  done
done
echo "Xong: tiles và glyphs ở $HERE/public"
