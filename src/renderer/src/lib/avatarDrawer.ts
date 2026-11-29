// avatarDrawer.ts – Draws an avatar from a description, without the internet.
//
// Ibis looks for keywords (animal, colours, accessories, place) and builds an SVG picture from them,
// like building with Lego. If Claude Code is available, Claude draws a real picture as well.
// The kid's text itself never goes into the picture, only the recognised building blocks.

type Rule = [RegExp, string];
const RULES: Record<"figure" | "colours" | "extras" | "scene", Rule[]> = {
  figure: [[/eule/, "🦉"], [/fuchs/, "🦊"], [/panda/, "🐼"], [/delfin/, "🐬"], [/dino|t-?rex/, "🦖"], [/tiger/, "🐯"], [/löwe|loewe/, "🦁"], [/wolf/, "🐺"],
    [/bär|baer/, "🐻"], [/frosch/, "🐸"], [/affe/, "🐵"], [/pinguin/, "🐧"], [/adler/, "🦅"], [/schildkröte/, "🐢"], [/krake|oktopus/, "🐙"], [/\bhai/, "🦈"],
    [/\bwal\b/, "🐳"], [/drache/, "🐉"], [/einhorn/, "🦄"], [/katze/, "🐱"], [/hund/, "🐶"], [/hase|kaninchen/, "🐰"], [/igel/, "🦔"], [/otter/, "🦦"],
    [/papagei/, "🦜"], [/roboter/, "🤖"], [/ninja/, "🥷"], [/pirat/, "🏴‍☠️"]],
  colours: [[/\brot/, "#d8443a"], [/orange/, "#ef8a2c"], [/gelb|gold/, "#f2c230"], [/grün|gruen/, "#3fa25a"], [/türkis/, "#22a8a8"], [/hellblau/, "#6fb5ff"],
    [/blau/, "#2f5fd8"], [/lila|violett/, "#8a4fd1"], [/pink|rosa/, "#e45a9a"], [/schwarz/, "#262a35"], [/weiss|weiß/, "#eef1f7"], [/braun/, "#8a5a33"]],
  extras: [[/strohhut|\bhut/, "👒"], [/krone|könig/, "👑"], [/schwert|katana/, "🗡️"], [/brille/, "👓"], [/kopfhörer|musik/, "🎧"], [/mütze|cap/, "🧢"],
    [/zauber|magie/, "🪄"], [/fussball|fußball/, "⚽"], [/blitz/, "⚡"], [/feuer|flamme/, "🔥"], [/stern/, "⭐"]],
  scene: [[/weltall|sterne|nacht/, "night"], [/meer|wasser|ozean/, "sea"], [/wald/, "forest"], [/vulkan|lava/, "fire"], [/regenbogen/, "rainbow"]],
};
const SCENES: Record<string, [string, string, string]> = {
  night: ["#1b2350", "#3b2a6b", '<circle cx="30" cy="34" r="2" fill="#fff"/><circle cx="128" cy="40" r="1.6" fill="#fff"/><circle cx="112" cy="20" r="1.2" fill="#fff"/>'],
  sea: ["#2a8fd8", "#0f4f8a", '<path d="M0 128 q20 -10 40 0 t40 0 t40 0 t40 0 v32 h-160z" fill="#fff" opacity=".25"/>'],
  forest: ["#3fa25a", "#1f5f35", '<path d="M14 160 l18 -46 l18 46z M110 160 l18 -40 l18 40z" fill="#164a28" opacity=".55"/>'],
  fire: ["#f2a23a", "#c23b1e", ""],
  rainbow: ["#ffd6e8", "#c6e2ff", '<path d="M10 150 a70 70 0 0 1 140 0" fill="none" stroke="#e45a9a" stroke-width="8" opacity=".6"/><path d="M26 150 a54 54 0 0 1 108 0" fill="none" stroke="#3fa25a" stroke-width="8" opacity=".6"/>'],
};
const matches = (list: Rule[], text: string): string[] => list.filter(([re]) => re.test(text)).map(([, v]) => v);

export function drawAvatar(description: string, variant: number): { url: string; found: string[] } {
  const text = description.toLowerCase();
  const figures = matches(RULES.figure, text), colours = matches(RULES.colours, text);
  const extras = [...new Set(matches(RULES.extras, text))], scene = matches(RULES.scene, text)[0];
  const figure = figures[variant % Math.max(figures.length, 1)] || ["🦉", "🦊", "🐉"][variant % 3];
  const c1 = colours[0] || ["#2f5fd8", "#ef8a2c", "#8a4fd1"][variant % 3], c2 = colours[1] || ["#6fb5ff", "#f2c230", "#e45a9a"][variant % 3];
  const [bg1, bg2, decoration] = scene ? SCENES[scene] : [c1, c2, ""];
  const extraSvg = extras.slice(0, 3).map((e, i) => {
    const [x, y, size] = [[80, 42, 42], [130, 122, 32], [32, 124, 30]][(i + variant) % 3];
    return `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}">${e}</text>`;
  }).join("");
  const frame = [`<circle cx="80" cy="80" r="76" fill="none" stroke="${c2}" stroke-width="6"/>`, '<circle cx="80" cy="80" r="74" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="6 6"/>', ""][variant % 3];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient></defs>` +
    `<rect width="160" height="160" fill="url(#g)"/>${decoration}<text x="80" y="104" text-anchor="middle" font-size="82">${figure}</text>${extraSvg}${frame}</svg>`;
  const found = [figures.length ? "Figur" : "", colours.length ? "Farben" : "", extras.length ? "Zubehör" : "", scene ? "Hintergrund" : ""].filter(Boolean);
  return { url: svgToUrl(svg), found };
}

export const svgToUrl = (svg: string): string => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);

// Make a photo square and small (160×160), so the profile file stays small.
export function shrinkPhoto(file: File, size = 160): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const s = Math.min(img.width, img.height);
      canvas.getContext("2d")!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = reject;
    img.src = url;
  });
}

export const AVATAR_GROUPS: [string, string[]][] = [
  ["Tiere", ["🦉", "🦊", "🐼", "🐬", "🦖", "🐯", "🦁", "🐺", "🐻", "🐨", "🐸", "🐵", "🐧", "🦅", "🐢", "🐙", "🦈", "🐳", "🦒", "🐘", "🦓", "🦄", "🐉", "🐱", "🐶", "🐰", "🦔", "🦦", "🦩", "🐝", "🦋", "🦥"]],
  ["Ninja", ["🥷", "🍥", "🍜", "🌀", "⚡", "🍃", "🔥", "💨", "🗡️", "📜", "⛩️", "🌙"]],
  ["Piraten", ["🏴‍☠️", "👒", "⚓", "🍖", "🦜", "🗺️", "⛵", "⚔️", "💰", "🍊", "🧭", "🌊"]],
  ["Sonstiges", ["🚀", "⚽", "🏀", "🎸", "🎮", "🎨", "🧩", "🤖", "🏔️", "🌈"]],
];
