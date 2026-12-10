#!/bin/zsh
set -e
DIR=${0:A:h}
VOICE=${1:-Thomas}
mkdir -p "$DIR/audio"
TMP=$(mktemp -d)
sed -n '/<script>/,/<\/script>/p' "$DIR/lernstation.html" | sed '1d;$d' > "$TMP/ls.js"
cat > "$TMP/x.js" <<'EOF'
const src = require("fs").readFileSync(process.argv[2], "utf8").split("/* ---------- Zustand und Datenbank")[0];
const mk = () => ({ setAttribute() {}, append() {}, addEventListener() {} });
const document = { createElement: mk, createElementNS: mk, createTextNode: () => ({}) };
var S = { fokus: [], sessions: [] };
eval(src + "; for (const [k, t] of Object.entries(audioTexts())) console.log(k + '\\t' + t);");
EOF
node "$TMP/x.js" "$TMP/ls.js" | while IFS=$'\t' read -r key text; do
  say -v "$VOICE" -r 150 -o "$TMP/$key.aiff" -- "$text"
  afconvert -f mp4f -d aac -b 48000 "$TMP/$key.aiff" "$DIR/audio/$key.mp4"
done
rm -rf "$TMP"
ls "$DIR/audio" | wc -l
