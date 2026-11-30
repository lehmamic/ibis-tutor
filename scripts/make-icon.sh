#!/bin/zsh
# make-icon.sh – Makes the app icon files from resources/icon.svg.
#   icon.png  (1024 px) – Electron uses it for the window and the Dock.
#   icon.icns           – the macOS icon format, for a packaged app later.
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
echo "resources/icon.png and resources/icon.icns are ready"
