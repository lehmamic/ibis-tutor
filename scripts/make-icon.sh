#!/bin/zsh
# make-icon.sh – Makes the app icon files from resources/icon.svg (which frames the drawing resources/ibis.svg).
#   icon.png  (1024 px) – Electron uses it for the window and the Dock.
#   icon.icns           – the macOS icon format, for the packaged app.
#   src/renderer/src/assets/app-icon.png – the tile without margin and shadow, for AppIcon inside the app.
# Needs rsvg-convert (brew install librsvg) and iconutil (comes with macOS).
set -e
cd "$(dirname "$0")/../resources"
rsvg-convert -w 1024 -h 1024 icon.svg -o icon.png
set=$(mktemp -d)/icon.iconset
mkdir -p "$set"
for s in 16 32 128 256 512; do
  rsvg-convert -w $s -h $s icon.svg -o "$set/icon_${s}x${s}.png"
  rsvg-convert -w $((s * 2)) -h $((s * 2)) icon.svg -o "$set/icon_${s}x${s}@2x.png"
done
iconutil -c icns "$set" -o icon.icns
rm -r "$(dirname "$set")"
# The tile alone: crop the 824 px square out of the SVG and render it at 256 px (sharp up to 128 px on Retina).
mkdir -p ../src/renderer/src/assets
sed 's/viewBox="0 0 1024 1024"/viewBox="100 100 824 824"/; /filter="url(#shadow)"/d' icon.svg > tile.svg
rsvg-convert -w 256 -h 256 tile.svg -o ../src/renderer/src/assets/app-icon.png
rm tile.svg
echo "resources/icon.png, resources/icon.icns and src/renderer/src/assets/app-icon.png are ready"
