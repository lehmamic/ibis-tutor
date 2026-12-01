#!/bin/zsh
# make-icon.sh – Makes the app icon files from resources/icon.svg (which frames resources/icon-source.png).
#   icon.png  (1024 px) – Electron uses it for the window and the Dock.
#   icon.icns           – the macOS icon format, for the packaged app.
#   src/renderer/src/assets/app-icon.png – the tile without margin and shadow, for AppIcon inside the app.
#   src/renderer/src/assets/ibis-head.png – the head without the book (resources/ibis-head.svg), for the Ibis mascot.
# Needs rsvg-convert (brew install librsvg) and iconutil (comes with macOS).
set -e
cd "$(dirname "$0")/../resources"
rsvg-convert -w 1024 -h 1024 icon.svg -o icon.png
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
set="$tmp/icon.iconset"
mkdir -p "$set"
for s in 16 32 128 256 512; do
  rsvg-convert -w $s -h $s icon.svg -o "$set/icon_${s}x${s}.png"
  rsvg-convert -w $((s * 2)) -h $((s * 2)) icon.svg -o "$set/icon_${s}x${s}@2x.png"
done
iconutil -c icns "$set" -o icon.icns
# The tile alone (no margin, no shadow) at 256 px, sharp up to 128 px on Retina. Same corners as in icon.svg.
mkdir -p ../src/renderer/src/assets
cp icon-source.png "$tmp/"
cat > "$tmp/tile.svg" <<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 824 824">
  <clipPath id="tile"><rect width="824" height="824" rx="185"/></clipPath>
  <image href="icon-source.png" width="824" height="824" clip-path="url(#tile)"/>
</svg>
SVG
rsvg-convert -w 256 -h 256 "$tmp/tile.svg" -o ../src/renderer/src/assets/app-icon.png
# The mascot head: 4x the biggest size in the app (70 px), so it stays sharp on Retina with room to grow.
rsvg-convert -w 280 -h 280 ibis-head.svg -o ../src/renderer/src/assets/ibis-head.png
echo "resources/icon.png, resources/icon.icns and the pictures in src/renderer/src/assets are ready"
