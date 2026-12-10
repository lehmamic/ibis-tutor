// avatars.ts – The ready-made profile pictures: cute animals, drawn as SVG in the same style as the
// pictures Claude draws (a little scene behind, big shiny eyes, pink cheeks). Inspired by anime and
// Japan, but all our own figures: no characters from films, games or comics.
//
// Each picture is a small SVG (160×160). The colours are picture content, so hex values are fine here
// (see docs/design-system.md).

export type GalleryAvatar = { id: string; name: string; svg: string };

// ---------- Small building blocks that many faces share ----------
// Big anime eyes with two shiny dots.
const eye = (x: number, y: number, r = 5) =>
  `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.25}" fill="#2b2233"/>` +
  `<circle cx="${x + r * 0.35}" cy="${y - r * 0.45}" r="${r * 0.42}" fill="#fff"/><circle cx="${x - r * 0.4}" cy="${y + r * 0.5}" r="${r * 0.18}" fill="#fff"/>`;
const eyes = (x1: number, x2: number, y: number, r = 5) => eye(x1, y, r) + eye(x2, y, r);
const cheeks = (x1: number, x2: number, y: number, color = '#ff8fab') =>
  `<ellipse cx="${x1}" cy="${y}" rx="6" ry="3.5" fill="${color}" opacity=".75"/><ellipse cx="${x2}" cy="${y}" rx="6" ry="3.5" fill="${color}" opacity=".75"/>`;
// The little "w" mouth of cats, bunnies and foxes.
const catMouth = (x: number, y: number) =>
  `<path d="M${x - 6} ${y} q3 4 6 0 q3 4 6 0" fill="none" stroke="#2b2233" stroke-width="1.8" stroke-linecap="round"/>`;
const smile = (x: number, y: number, w = 6) =>
  `<path d="M${x - w} ${y} q${w} ${w * 0.8} ${w * 2} 0" fill="none" stroke="#2b2233" stroke-width="2" stroke-linecap="round"/>`;
const sky = (top: string, bottom: string) =>
  `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="160" height="160" fill="url(#bg)"/>`;
const stars = (points: [number, number, number][]) =>
  points.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`).join('');
// A cherry blossom with five petals.
const blossom = (x: number, y: number, s = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})">` +
  [0, 72, 144, 216, 288]
    .map((a) => `<ellipse cx="0" cy="-5" rx="3.6" ry="5" fill="#ffb7d0" transform="rotate(${a})"/>`)
    .join('') +
  `<circle r="2" fill="#ff7aa8"/></g>`;
const bamboo = (x: number) =>
  `<rect x="${x}" y="0" width="9" height="160" fill="#8bc34a"/><rect x="${x - 1}" y="38" width="11" height="3" fill="#689f38"/><rect x="${x - 1}" y="92" width="11" height="3" fill="#689f38"/>`;
const sea = (y: number) =>
  `<rect y="${y}" width="160" height="${160 - y}" fill="#2a8fd8"/><path d="M0 ${y} q10 -6 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" fill="none" stroke="#e3f4ff" stroke-width="3"/>`;

// The four-pointed sparkle from manga pictures.
const sparkle = (x: number, y: number, s = 6, color = '#fff') =>
  `<path d="M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s}z" fill="${color}"/>`;
// Happy closed eyes, like ^^ in a manga.
const happyEyes = (x1: number, x2: number, y: number) =>
  [x1, x2]
    .map(
      (x) =>
        `<path d="M${x - 6} ${y + 2} q6 -8 12 0" fill="none" stroke="#2b2233" stroke-width="2.6" stroke-linecap="round"/>`,
    )
    .join('');
// A Japanese paper lantern.
const lantern = (x: number, y: number) =>
  `<line x1="${x}" y1="0" x2="${x}" y2="${y - 14}" stroke="#5d4037" stroke-width="1.5"/><rect x="${x - 8}" y="${y - 16}" width="16" height="4" rx="1" fill="#3b3040"/>` +
  `<ellipse cx="${x}" cy="${y}" rx="12" ry="14" fill="#e53935"/><path d="M${x - 12} ${y} h24 M${x - 10} ${y - 7} h20 M${x - 10} ${y + 7} h20" stroke="#b71c1c" stroke-width="1.2"/>` +
  `<rect x="${x - 8}" y="${y + 12}" width="16" height="4" rx="1" fill="#3b3040"/>`;

// A kitten: ears, body, head, then the parts that make each one different.
type KittenParts = {
  fur: string;
  inner: string;
  line?: string;
  marks?: string;
  outfit?: string;
  face?: string;
  over?: string;
};
const kitten = (k: KittenParts) => {
  const edge = k.line ? ` stroke="${k.line}" stroke-width="2"` : '';
  return (
    `<defs><clipPath id="hc"><ellipse cx="80" cy="98" rx="38" ry="32"/></clipPath></defs>` +
    `<polygon points="48,82 50,40 78,62"${edge} fill="${k.fur}"/><polygon points="112,82 110,40 82,62"${edge} fill="${k.fur}"/>` +
    `<polygon points="54,72 55,50 70,63" fill="${k.inner}"/><polygon points="106,72 105,50 90,63" fill="${k.inner}"/>` +
    `<ellipse cx="80" cy="150" rx="34" ry="22"${edge} fill="${k.fur}"/>` +
    (k.outfit || '') +
    `<ellipse cx="80" cy="98" rx="38" ry="32"${edge} fill="${k.fur}"/>` +
    (k.marks ? `<g clip-path="url(#hc)">${k.marks}</g>` : '') +
    (k.face ??
      eyes(66, 94, 98, 6) + cheeks(55, 105, 110) + `<path d="M77 106 h6 l-3 3z" fill="#ff8fab"/>` + catMouth(80, 111)) +
    `<path d="M44 104 h-14 M44 110 h-12 M116 104 h14 M116 110 h12" stroke="${k.line || '#8a7f8e'}" stroke-width="1.3" stroke-linecap="round"/>` +
    (k.over || '')
  );
};

const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">${body}</svg>`;

// ---------- The figures ----------
const sakuraBunny = svg(
  sky('#ffe6f0', '#ffd0e2') +
    blossom(24, 28, 1.3) +
    blossom(132, 22) +
    blossom(140, 76, 1.2) +
    blossom(18, 96, 0.9) +
    `<ellipse cx="80" cy="168" rx="70" ry="30" fill="#ffc2d8"/>` +
    `<ellipse cx="62" cy="46" rx="11" ry="30" fill="#fff" stroke="#f4b5cb" stroke-width="2" transform="rotate(-12 62 46)"/><ellipse cx="62" cy="48" rx="5" ry="21" fill="#ffc0d6" transform="rotate(-12 62 48)"/>` +
    `<ellipse cx="98" cy="46" rx="11" ry="30" fill="#fff" stroke="#f4b5cb" stroke-width="2" transform="rotate(12 98 46)"/><ellipse cx="98" cy="48" rx="5" ry="21" fill="#ffc0d6" transform="rotate(12 98 48)"/>` +
    `<ellipse cx="80" cy="146" rx="32" ry="22" fill="#fff" stroke="#f4b5cb" stroke-width="2"/>` +
    `<ellipse cx="80" cy="96" rx="38" ry="32" fill="#fff" stroke="#f4b5cb" stroke-width="2"/>` +
    blossom(104, 72, 1.1) +
    eyes(66, 94, 94) +
    cheeks(56, 104, 106) +
    catMouth(80, 106) +
    `<ellipse cx="80" cy="102" rx="3" ry="2" fill="#ff8fab"/>`,
);

const moonBunny = svg(
  sky('#1d2357', '#3b2f75') +
    stars([
      [22, 24, 1.6],
      [48, 14, 1.1],
      [30, 70, 1.2],
      [142, 104, 1.4],
      [12, 120, 1.1],
    ]) +
    `<circle cx="116" cy="44" r="26" fill="#fff3b0"/><circle cx="106" cy="38" r="4" fill="#f2e08a"/><circle cx="124" cy="54" r="3" fill="#f2e08a"/>` +
    `<ellipse cx="66" cy="50" rx="10" ry="28" fill="#ece8fb" transform="rotate(-18 66 50)"/><ellipse cx="66" cy="52" rx="4.5" ry="19" fill="#d7c8ff" transform="rotate(-18 66 52)"/>` +
    `<ellipse cx="94" cy="50" rx="10" ry="28" fill="#ece8fb" transform="rotate(10 94 50)"/><ellipse cx="94" cy="52" rx="4.5" ry="19" fill="#d7c8ff" transform="rotate(10 94 52)"/>` +
    `<ellipse cx="80" cy="148" rx="34" ry="22" fill="#ece8fb"/>` +
    `<circle cx="42" cy="146" r="10" fill="#fff"/><circle cx="54" cy="148" r="10" fill="#ffd6e6"/><circle cx="48" cy="137" r="9" fill="#d6f5d0"/>` +
    `<ellipse cx="80" cy="98" rx="37" ry="31" fill="#ece8fb"/>` +
    eyes(67, 93, 96) +
    cheeks(57, 103, 108) +
    catMouth(80, 108) +
    `<ellipse cx="80" cy="104" rx="3" ry="2" fill="#c99bff"/>`,
);

const ninjaFox = svg(
  sky('#d4f0d0', '#a6dba6') +
    [
      [20, 30, 30],
      [140, 40, -40],
      [26, 120, 60],
      [136, 126, -20],
    ]
      .map(
        ([x, y, a]) =>
          `<path d="M${x} ${y - 10} q10 10 0 20 q-10 -10 0 -20z" fill="#5bae5b" transform="rotate(${a} ${x} ${y})"/>`,
      )
      .join('') +
    `<ellipse cx="80" cy="150" rx="34" ry="22" fill="#f57c00"/><path d="M62 140 q18 -10 36 0 v20 h-36z" fill="#2f3d55"/>` +
    `<polygon points="48,82 54,36 80,66" fill="#f57c00"/><polygon points="112,82 106,36 80,66" fill="#f57c00"/>` +
    `<polygon points="54,74 57,48 72,66" fill="#4e342e"/><polygon points="106,74 103,48 88,66" fill="#4e342e"/>` +
    `<ellipse cx="80" cy="96" rx="38" ry="33" fill="#fb8c00"/>` +
    `<path d="M44 100 q16 30 36 26 q20 4 36 -26 q-16 10 -36 8 q-20 2 -36 -8z" fill="#fff3e0"/>` +
    `<path d="M112 74 q20 -4 28 6 q-10 2 -16 0 q8 8 6 16 q-8 -8 -18 -12z" fill="#2f5fd8"/>` +
    `<rect x="42" y="68" width="76" height="12" rx="4" fill="#2f5fd8"/><rect x="66" y="66" width="28" height="16" rx="3" fill="#cfd8e3" stroke="#90a4ae" stroke-width="1.5"/>` +
    `<path d="M80 69 l2.4 4.8 5.3 .8 -3.8 3.7 .9 5.2 -4.8 -2.5 -4.8 2.5 .9 -5.2 -3.8 -3.7 5.3 -.8z" fill="#90a4ae" transform="translate(0 -2) scale(1) "/>` +
    eyes(66, 94, 96) +
    cheeks(56, 104, 108) +
    `<ellipse cx="80" cy="108" rx="4" ry="3" fill="#2b2233"/>` +
    catMouth(80, 113),
);

const ninjaFrog = svg(
  sky('#e6f5d8', '#c5e6a6') +
    bamboo(10) +
    bamboo(140) +
    bamboo(28) +
    `<ellipse cx="80" cy="150" rx="36" ry="22" fill="#43a047"/><ellipse cx="80" cy="154" rx="20" ry="14" fill="#c5e1a5"/>` +
    `<circle cx="58" cy="70" r="16" fill="#4caf50"/><circle cx="102" cy="70" r="16" fill="#4caf50"/>` +
    `<ellipse cx="80" cy="100" rx="44" ry="32" fill="#4caf50"/>` +
    `<path d="M36 64 q44 -6 88 0 v14 q-44 -6 -88 0z" fill="#6a1b9a"/><path d="M124 66 q14 -6 20 4 q-10 0 -14 4z" fill="#6a1b9a"/>` +
    `<circle cx="58" cy="74" r="10" fill="#fff"/><circle cx="102" cy="74" r="10" fill="#fff"/>` +
    eyes(58, 102, 75, 5.5) +
    cheeks(50, 110, 106) +
    smile(80, 108, 9),
);

const samuraiPanda = svg(
  sky('#fff4dc', '#ffe3b0') +
    `<circle cx="80" cy="74" r="56" fill="#ff7043" opacity=".85"/>` +
    bamboo(8) +
    bamboo(144) +
    `<ellipse cx="80" cy="150" rx="36" ry="22" fill="#2b2233"/><path d="M58 136 l22 16 22 -16 v24 h-44z" fill="#c62828"/>` +
    `<circle cx="48" cy="66" r="14" fill="#2b2233"/><circle cx="112" cy="66" r="14" fill="#2b2233"/>` +
    `<ellipse cx="80" cy="98" rx="40" ry="34" fill="#fff"/>` +
    `<rect x="40" y="70" width="80" height="10" rx="4" fill="#c62828"/><path d="M118 72 q16 -2 22 8 q-10 0 -18 -2z" fill="#c62828"/>` +
    `<ellipse cx="64" cy="98" rx="11" ry="13" fill="#2b2233" transform="rotate(20 64 98)"/><ellipse cx="96" cy="98" rx="11" ry="13" fill="#2b2233" transform="rotate(-20 96 98)"/>` +
    `<circle cx="65" cy="97" r="4.5" fill="#fff"/><circle cx="95" cy="97" r="4.5" fill="#fff"/><circle cx="66" cy="96" r="2.4" fill="#2b2233"/><circle cx="94" cy="96" r="2.4" fill="#2b2233"/>` +
    cheeks(54, 106, 114) +
    `<ellipse cx="80" cy="112" rx="5" ry="3.5" fill="#2b2233"/>` +
    catMouth(80, 117),
);

const pirateCat = svg(
  sky('#bfe9ff', '#e6f7ff') +
    `<circle cx="132" cy="28" r="12" fill="#fff59d"/>` +
    sea(124) +
    `<polygon points="58,74 52,38 78,60" fill="#ffcc80"/><polygon points="102,74 108,38 82,60" fill="#ffcc80"/>` +
    `<polygon points="60,66 57,46 72,60" fill="#ffab91"/><polygon points="100,66 103,46 88,60" fill="#ffab91"/>` +
    `<ellipse cx="80" cy="150" rx="34" ry="22" fill="#ffcc80"/><path d="M56 140 h48 v20 h-48z" fill="#d32f2f"/><path d="M76 140 h8 v20 h-8z" fill="#ffe082"/>` +
    `<ellipse cx="80" cy="98" rx="38" ry="32" fill="#ffcc80"/>` +
    `<path d="M52 84 q6 -4 10 0 M98 84 q6 -4 10 0 M76 72 q4 -6 8 0" fill="none" stroke="#f0a35e" stroke-width="3" stroke-linecap="round"/>` +
    `<ellipse cx="80" cy="62" rx="52" ry="11" fill="#f2c94c"/><path d="M50 62 q2 -30 30 -30 q28 0 30 30z" fill="#f2c94c"/>` +
    `<path d="M51 56 q29 7 58 0 v-6 q-29 7 -58 0z" fill="#d32f2f"/>` +
    `<path d="M40 64 q40 8 80 0 M58 44 l4 4 M98 44 l-4 4" fill="none" stroke="#d9a82e" stroke-width="1.5"/>` +
    eyes(67, 93, 98) +
    cheeks(56, 104, 110) +
    `<path d="M77 106 h6 l-3 3z" fill="#e57373"/>` +
    catMouth(80, 111) +
    `<path d="M42 104 h-14 M42 110 h-12 M118 104 h14 M118 110 h12" stroke="#b77a3e" stroke-width="1.5" stroke-linecap="round"/>`,
);

const pirateOtter = svg(
  sky('#ffcf8c', '#ffe9c7') +
    `<circle cx="80" cy="120" r="34" fill="#ffb74d"/>` +
    sea(118) +
    `<path d="M14 118 h26 l-4 10 h-18z" fill="#6d4c41"/><path d="M26 118 v-34 l14 26z" fill="#fff"/>` +
    `<circle cx="50" cy="74" r="10" fill="#8d6e63"/><circle cx="110" cy="74" r="10" fill="#8d6e63"/>` +
    `<ellipse cx="80" cy="150" rx="34" ry="22" fill="#8d6e63"/><ellipse cx="80" cy="154" rx="18" ry="14" fill="#d7ccc8"/>` +
    `<ellipse cx="80" cy="98" rx="38" ry="32" fill="#8d6e63"/><ellipse cx="80" cy="110" rx="22" ry="16" fill="#d7ccc8"/>` +
    `<path d="M44 82 q36 -30 72 0 q-4 -24 -36 -26 q-32 2 -36 26z" fill="#c62828"/>` +
    [
      [62, 66],
      [80, 62],
      [98, 66],
      [72, 74],
      [90, 74],
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2" fill="#fff"/>`)
      .join('') +
    `<path d="M116 80 q12 2 14 12 q-8 -4 -14 -4z" fill="#c62828"/>` +
    eye(66, 96) +
    `<path d="M48 82 L112 104" stroke="#2b2233" stroke-width="2"/><ellipse cx="94" cy="96" rx="9" ry="8" fill="#2b2233"/>` +
    cheeks(56, 106, 110) +
    `<ellipse cx="80" cy="104" rx="5" ry="3.5" fill="#4e342e"/>` +
    catMouth(80, 110),
);

const babyDragon = svg(
  sky('#ffe0b2', '#ffccbc') +
    `<polygon points="100,124 128,64 156,124" fill="#8d6e63"/><path d="M120 66 q8 -16 0 -30 q14 10 8 30z" fill="#ff7043"/>` +
    `<rect y="124" width="160" height="36" fill="#a1887f"/>` +
    `<path d="M40 130 q-30 -20 -20 -50 q14 20 32 22z" fill="#4db6ac"/><path d="M120 130 q30 -20 20 -50 q-14 20 -32 22z" fill="#4db6ac"/>` +
    `<ellipse cx="80" cy="148" rx="34" ry="24" fill="#26a69a"/><ellipse cx="80" cy="152" rx="20" ry="16" fill="#fff59d"/>` +
    `<path d="M60 70 q-6 -20 4 -30 q2 14 10 22z" fill="#ffca28"/><path d="M100 70 q6 -20 -4 -30 q-2 14 -10 22z" fill="#ffca28"/>` +
    `<ellipse cx="80" cy="96" rx="40" ry="32" fill="#26a69a"/>` +
    `<path d="M74 66 l6 -10 6 10z M64 70 l4 -8 5 8z M87 70 l5 -8 4 8z" fill="#80cbc4"/>` +
    eyes(66, 94, 94, 5.5) +
    cheeks(55, 105, 108) +
    `<circle cx="74" cy="104" r="1.8" fill="#00695c"/><circle cx="86" cy="104" r="1.8" fill="#00695c"/>` +
    smile(80, 110, 7) +
    `<path d="M86 114 q4 6 0 10 q-2 -5 -4 -6z" fill="#fff" opacity=".9"/>`,
);

const luckyCat = svg(
  sky('#fff0f0', '#ffd8d8') +
    [
      [24, 30],
      [136, 34],
      [20, 120],
      [142, 116],
    ]
      .map(
        ([x, y]) =>
          `<circle cx="${x}" cy="${y}" r="9" fill="#ffca28" stroke="#f9a825" stroke-width="2"/><rect x="${x - 2}" y="${y - 2}" width="4" height="4" fill="#f9a825"/>`,
      )
      .join('') +
    `<ellipse cx="80" cy="150" rx="36" ry="24" fill="#fff" stroke="#f3c4c4" stroke-width="2"/>` +
    `<ellipse cx="118" cy="78" rx="11" ry="16" fill="#fff" stroke="#f3c4c4" stroke-width="2"/><path d="M112 68 q6 -4 12 0" fill="none" stroke="#f3c4c4" stroke-width="2"/>` +
    `<polygon points="50,78 52,40 78,62" fill="#fff" stroke="#f3c4c4" stroke-width="2"/><polygon points="106,70 108,40 84,60" fill="#fff" stroke="#f3c4c4" stroke-width="2"/>` +
    `<polygon points="55,70 56,50 70,62" fill="#ff9e9e"/><polygon points="102,64 103,50 90,60" fill="#ff9e9e"/>` +
    `<ellipse cx="80" cy="96" rx="38" ry="32" fill="#fff" stroke="#f3c4c4" stroke-width="2"/>` +
    `<path d="M54 74 q10 -10 20 -2 q-8 8 -20 2z" fill="#ff9800"/><path d="M96 70 q8 -6 14 2 q-8 6 -14 -2z" fill="#2b2233"/>` +
    `<path d="M54 124 q26 10 52 0 v6 q-26 10 -52 0z" fill="#d32f2f"/><circle cx="80" cy="134" r="7" fill="#ffca28" stroke="#f9a825" stroke-width="1.5"/>` +
    `<path d="M60 92 q6 6 12 0 M88 92 q6 6 12 0" fill="none" stroke="#2b2233" stroke-width="2.6" stroke-linecap="round"/>` +
    cheeks(56, 104, 106) +
    catMouth(80, 108) +
    `<ellipse cx="80" cy="103" rx="3" ry="2" fill="#ff8fab"/>`,
);

const tanuki = svg(
  sky('#dcedc8', '#aed581') +
    `<path d="M0 132 q40 -16 80 0 t80 0 v28 h-160z" fill="#8bc34a"/>` +
    `<circle cx="50" cy="70" r="12" fill="#8d6e63"/><circle cx="110" cy="70" r="12" fill="#8d6e63"/><circle cx="50" cy="70" r="6" fill="#5d4037"/><circle cx="110" cy="70" r="6" fill="#5d4037"/>` +
    `<ellipse cx="80" cy="150" rx="36" ry="24" fill="#a1887f"/><ellipse cx="80" cy="154" rx="20" ry="16" fill="#efebe9"/>` +
    `<ellipse cx="80" cy="98" rx="40" ry="33" fill="#a1887f"/><ellipse cx="80" cy="112" rx="20" ry="14" fill="#efebe9"/>` +
    `<path d="M48 92 q16 -14 28 4 q-12 14 -28 -4z M112 92 q-16 -14 -28 4 q12 14 28 -4z" fill="#4e342e"/>` +
    `<path d="M80 50 q-20 -6 -26 10 q12 6 26 -10z" fill="#43a047"/><path d="M80 50 q-12 2 -24 8" fill="none" stroke="#2e7d32" stroke-width="1.5"/>` +
    `<circle cx="64" cy="96" r="5" fill="#fff"/><circle cx="96" cy="96" r="5" fill="#fff"/><circle cx="65" cy="96" r="3" fill="#2b2233"/><circle cx="95" cy="96" r="3" fill="#2b2233"/>` +
    cheeks(54, 106, 110) +
    `<ellipse cx="80" cy="106" rx="4.5" ry="3.5" fill="#2b2233"/>` +
    catMouth(80, 112),
);

const shiba = svg(
  sky('#cfe8ff', '#eef7ff') +
    `<polygon points="20,124 70,52 120,124" fill="#7e9cc4"/><path d="M58 70 l12 -18 12 18 -6 -4 -6 6 -6 -6z" fill="#fff"/>` +
    `<rect y="122" width="160" height="38" fill="#a5d6a7"/>` +
    blossom(136, 30, 1.2) +
    blossom(146, 60) +
    `<polygon points="48,80 52,40 78,62" fill="#ef9a51"/><polygon points="112,80 108,40 82,62" fill="#ef9a51"/>` +
    `<polygon points="54,72 56,50 70,62" fill="#fff3e0"/><polygon points="106,72 104,50 90,62" fill="#fff3e0"/>` +
    `<ellipse cx="80" cy="150" rx="34" ry="22" fill="#ef9a51"/>` +
    `<ellipse cx="80" cy="98" rx="40" ry="33" fill="#ef9a51"/>` +
    `<path d="M42 104 q10 26 38 26 q28 0 38 -26 q-14 4 -24 -4 q-6 10 -14 10 q-8 0 -14 -10 q-10 8 -24 4z" fill="#fff8ee"/>` +
    `<ellipse cx="64" cy="82" rx="5" ry="3" fill="#fff8ee"/><ellipse cx="96" cy="82" rx="5" ry="3" fill="#fff8ee"/>` +
    `<path d="M48 126 q32 14 64 0 l2 8 q-34 14 -68 0z" fill="#e53935"/><path d="M98 132 l10 16 -12 -4z" fill="#e53935"/>` +
    eyes(66, 94, 96) +
    cheeks(56, 104, 108) +
    `<ellipse cx="80" cy="106" rx="5" ry="3.5" fill="#2b2233"/>` +
    catMouth(80, 111),
);

const axolotl = svg(
  sky('#c9f0ff', '#8fd6f5') +
    `<circle cx="28" cy="36" r="6" fill="none" stroke="#fff" stroke-width="2"/><circle cx="40" cy="20" r="3.5" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="132" cy="44" r="5" fill="none" stroke="#fff" stroke-width="2"/>` +
    `<path d="M0 140 q20 -12 30 0 q14 -16 26 0 v20 h-56z M110 146 q12 -14 24 -2 q12 -12 26 0 v16 h-50z" fill="#4db6ac"/>` +
    `<ellipse cx="80" cy="150" rx="30" ry="20" fill="#f8bbd0"/>` +
    [-1, 1]
      .map((d) =>
        [
          [-26, 0],
          [-12, -10],
          [-30, 14],
        ]
          .map(
            ([dy, rot], i) =>
              `<path d="M${80 + d * 40} ${92 + i * 12 - 12} q${d * 20} ${dy * 0.3} ${d * 26} ${dy * 0.6 + rot * 0.2}" fill="none" stroke="#ec407a" stroke-width="7" stroke-linecap="round"/>`,
          )
          .join(''),
      )
      .join('') +
    `<ellipse cx="80" cy="98" rx="44" ry="32" fill="#f8bbd0"/>` +
    eyes(62, 98, 94, 4.5) +
    cheeks(52, 108, 106, '#f06292') +
    smile(80, 104, 10),
);

const owl = svg(
  sky('#252f73', '#4a3b8f') +
    stars([
      [18, 22, 1.5],
      [142, 26, 1.3],
      [128, 60, 1],
      [24, 64, 1.1],
      [70, 14, 1],
    ]) +
    `<path d="M0 138 q80 -12 160 4 v6 q-80 -16 -160 -4z" fill="#6d4c41"/>` +
    `<path d="M44 58 l6 -20 14 14z M116 58 l-6 -20 -14 14z" fill="#8d6e63"/>` +
    `<ellipse cx="80" cy="100" rx="42" ry="44" fill="#8d6e63"/><ellipse cx="80" cy="118" rx="26" ry="24" fill="#d7ccc8"/>` +
    `<path d="M68 112 q4 4 8 0 M84 112 q4 4 8 0 M76 124 q4 4 8 0" fill="none" stroke="#a1887f" stroke-width="2"/>` +
    `<circle cx="62" cy="86" r="16" fill="#ffe082"/><circle cx="98" cy="86" r="16" fill="#ffe082"/>` +
    eyes(62, 98, 86, 7) +
    `<path d="M74 98 l6 10 6 -10z" fill="#ff9800"/>` +
    cheeks(46, 114, 102) +
    `<ellipse cx="64" cy="142" rx="7" ry="4" fill="#ff9800"/><ellipse cx="96" cy="142" rx="7" ry="4" fill="#ff9800"/>`,
);

const penguin = svg(
  sky('#e3f2fd', '#bbdefb') +
    `<path d="M0 132 q80 -14 160 0 v28 h-160z" fill="#fff"/>` +
    stars([
      [24, 30, 2.4],
      [136, 24, 2],
      [120, 70, 1.6],
      [30, 90, 1.8],
      [146, 104, 2],
    ]).replace(/#fff/g, '#ffffff') +
    `<ellipse cx="80" cy="140" rx="36" ry="24" fill="#263238"/><ellipse cx="80" cy="146" rx="22" ry="16" fill="#fff"/>` +
    `<ellipse cx="80" cy="96" rx="40" ry="34" fill="#263238"/>` +
    `<path d="M48 104 q0 -26 32 -22 q32 -4 32 22 q0 20 -32 22 q-32 -2 -32 -22z" fill="#fff"/>` +
    `<path d="M42 72 q38 -40 76 0z" fill="#29b6f6"/><rect x="40" y="68" width="80" height="10" rx="5" fill="#0288d1"/><circle cx="80" cy="40" r="8" fill="#fff"/>` +
    `<path d="M46 124 q34 12 68 0 l2 8 q-36 12 -72 0z" fill="#e53935"/><path d="M100 130 l6 18 -12 -4z" fill="#e53935"/>` +
    eyes(66, 94, 98) +
    `<path d="M74 106 l6 6 6 -6z" fill="#ffa000"/>` +
    cheeks(55, 105, 110),
);

// ---------- Kittens ----------
const sakuraKitten = svg(
  sky('#ffe6f0', '#ffcfe0') +
    blossom(22, 30, 1.2) +
    blossom(138, 26) +
    blossom(144, 96, 1.1) +
    blossom(16, 110, 0.9) +
    sparkle(36, 64, 6) +
    sparkle(128, 58, 5) +
    kitten({
      fur: '#fffaf6',
      inner: '#ffc0d6',
      line: '#f1c3cf',
      marks: `<ellipse cx="54" cy="78" rx="22" ry="18" fill="#ffa64d"/><ellipse cx="110" cy="80" rx="14" ry="12" fill="#3b3040"/>`,
      outfit: `<ellipse cx="80" cy="128" rx="20" ry="5" fill="#ff7aa8"/><circle cx="80" cy="134" r="5" fill="#ffd54f"/>`,
      over: `<path d="M98 56 l12 -10 v20z M122 56 l-12 -10 v20z" fill="#ff5c93"/><circle cx="110" cy="56" r="4.5" fill="#ff8fb3"/>`,
    }),
);

const ninjaKitten = svg(
  sky('#1f1d47', '#4b2d6b') +
    `<circle cx="124" cy="36" r="18" fill="#fff3b0"/>` +
    stars([
      [24, 22, 1.4],
      [56, 14, 1],
      [20, 70, 1.2],
    ]) +
    `<path d="M0 128 h40 l6 -12 h-52z M118 128 l8 -14 h34 v14z" fill="#141233"/><rect y="126" width="160" height="34" fill="#141233"/>` +
    kitten({
      fur: '#2f2b3a',
      inner: '#ff8fab',
      outfit: `<path d="M46 140 q34 -12 68 0 v20 h-68z" fill="#3b3550"/>`,
      face:
        `<path d="M44 102 q36 -6 72 0 v10 q-6 14 -36 16 q-30 -2 -36 -16z" fill="#c62828"/><path d="M114 104 q16 0 24 10 q-12 2 -22 -2z" fill="#c62828"/>` +
        [66, 94]
          .map(
            (x) =>
              `<ellipse cx="${x}" cy="90" rx="7" ry="8" fill="#ffd54f"/><ellipse cx="${x}" cy="90" rx="2.6" ry="6" fill="#1a1722"/><circle cx="${x + 2.5}" cy="86.5" r="2" fill="#fff"/>`,
          )
          .join(''),
      over: sparkle(30, 96, 5, '#fff3b0'),
    }),
);

const moonKitten = svg(
  sky('#232a6b', '#5a3f8f') +
    stars([
      [20, 26, 1.4],
      [44, 12, 1],
      [140, 20, 1.3],
      [146, 70, 1],
      [16, 84, 1.1],
    ]) +
    sparkle(130, 44, 7, '#fff3b0') +
    `<path d="M6 160 a60 60 0 0 1 60 -60 a46 46 0 0 0 -32 60z" fill="#fff3b0"/>` +
    kitten({
      fur: '#c3c8dc',
      inner: '#f3b4d0',
      marks: `<path d="M68 66 q4 10 0 16 M80 66 v18 M92 66 q-4 10 0 16" stroke="#9aa1bb" stroke-width="3" fill="none"/>`,
      face:
        happyEyes(66, 94, 96) +
        cheeks(55, 105, 108) +
        `<path d="M77 104 h6 l-3 3z" fill="#ff8fab"/>` +
        catMouth(80, 109),
      over: `<path d="M56 64 q-6 -26 22 -30 q-12 10 -10 28z" fill="#5c6bc0"/><circle cx="60" cy="36" r="5" fill="#fff"/>`,
    }),
);

const schoolKitten = svg(
  sky('#cfeaff', '#fbe3f0') +
    blossom(20, 24) +
    blossom(144, 34, 1.2) +
    blossom(132, 120) +
    sparkle(30, 78, 6) +
    sparkle(140, 76, 4) +
    kitten({
      fur: '#ffb366',
      inner: '#ffd7b0',
      marks: `<path d="M68 66 q4 10 0 16 M80 66 v18 M92 66 q-4 10 0 16 M44 96 h10 M44 104 h8 M116 96 h-10 M116 104 h-8" stroke="#e08a35" stroke-width="3.2" fill="none" stroke-linecap="round"/>`,
      outfit:
        `<path d="M46 136 l34 18 34 -18 v24 h-68z" fill="#fff"/><path d="M50 132 l30 16 30 -16 l4 8 -34 18 -34 -18z" fill="#283593"/>` +
        `<path d="M72 148 l8 4 8 -4 -4 12 h-8z" fill="#e53935"/>`,
      face:
        [66, 94]
          .map(
            (x) =>
              `<ellipse cx="${x}" cy="98" rx="6.5" ry="8" fill="#2b2233"/>` +
              sparkle(x + 1, 95, 3.6) +
              `<circle cx="${x - 2.5}" cy="102" r="1.2" fill="#fff"/>`,
          )
          .join('') +
        cheeks(55, 105, 110) +
        `<path d="M77 106 h6 l-3 3z" fill="#ff8fab"/>` +
        catMouth(80, 111),
    }),
);

const ramenKitten = svg(
  sky('#fff0d6', '#ffd9a8') +
    `<rect width="160" height="26" fill="#c62828"/><path d="M52 0 v26 M108 0 v26" stroke="#fff0d6" stroke-width="3"/><circle cx="80" cy="13" r="7" fill="#fff0d6"/>` +
    kitten({
      fur: '#f3f0ec',
      inner: '#ffc0d6',
      line: '#d9cfc6',
      marks: `<ellipse cx="106" cy="76" rx="18" ry="14" fill="#9e9e9e"/>`,
      face:
        happyEyes(66, 94, 96) +
        cheeks(55, 105, 108) +
        `<path d="M77 104 h6 l-3 3z" fill="#ff8fab"/><path d="M72 110 q8 10 16 0z" fill="#e57373"/>`,
    }) +
    `<path d="M22 126 h116 q-6 34 -58 34 q-52 0 -58 -34z" fill="#e53935"/><path d="M30 136 h100" stroke="#ffcdd2" stroke-width="3" stroke-dasharray="6 5"/>` +
    `<ellipse cx="80" cy="126" rx="58" ry="8" fill="#ffcc80"/><path d="M40 126 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0" fill="none" stroke="#fff3c4" stroke-width="3"/>` +
    `<ellipse cx="54" cy="124" rx="9" ry="6" fill="#fff"/><ellipse cx="54" cy="124" rx="4.5" ry="3.5" fill="#ffb300"/>` +
    `<ellipse cx="104" cy="124" rx="9" ry="6" fill="#fff"/><path d="M104 124 m-5 0 a5 4 0 1 0 5 -4" fill="none" stroke="#f06292" stroke-width="1.6"/>` +
    `<path d="M118 92 L96 130 M128 96 L104 132" stroke="#8d6e63" stroke-width="3.5" stroke-linecap="round"/>`,
);

const rainKitten = svg(
  sky('#b9d3ea', '#dfeaf5') +
    [
      [14, 30],
      [40, 70],
      [26, 110],
      [136, 96],
      [146, 40],
      [120, 130],
      [50, 20],
    ]
      .map(([x, y]) => `<path d="M${x} ${y} l-4 10" stroke="#7aa6cf" stroke-width="2" stroke-linecap="round"/>`)
      .join('') +
    `<path d="M28 58 q52 -62 104 0z" fill="#d32f2f"/><path d="M80 4 v54 M54 30 q12 -18 26 -26 M106 30 q-12 -18 -26 -26 M28 58 q26 -20 52 -54 M132 58 q-26 -20 -52 -54" stroke="#9a1f1f" stroke-width="1.4" fill="none"/>` +
    `<path d="M28 58 q13 6 26 0 q13 6 26 0 q13 6 26 0 q13 6 26 0" fill="none" stroke="#9a1f1f" stroke-width="2"/>` +
    kitten({
      fur: '#ffffff',
      inner: '#ffc0d6',
      line: '#c9d6e3',
      outfit: `<path d="M46 140 q34 -14 68 0 v20 h-68z" fill="#ffd54f"/><circle cx="80" cy="146" r="2.5" fill="#f9a825"/><circle cx="80" cy="154" r="2.5" fill="#f9a825"/>`,
    }) +
    `<path d="M120 58 v76 q0 8 -8 8" fill="none" stroke="#6d4c41" stroke-width="3" stroke-linecap="round"/>`,
);

// ---------- More Japanese animals ----------
const kitsune = svg(
  sky('#ffb199', '#ffe0c2') +
    `<rect x="22" y="40" width="10" height="90" fill="#d84315"/><rect x="128" y="40" width="10" height="90" fill="#d84315"/>` +
    `<path d="M8 32 q72 -14 144 0 v9 q-72 -12 -144 0z" fill="#2b2233"/><rect x="14" y="52" width="132" height="7" fill="#d84315"/>` +
    `<rect y="130" width="160" height="30" fill="#e7b48a"/>` +
    `<polygon points="48,82 54,36 80,66" fill="#fffdf8" stroke="#f0d7c6" stroke-width="2"/><polygon points="112,82 106,36 80,66" fill="#fffdf8" stroke="#f0d7c6" stroke-width="2"/>` +
    `<polygon points="54,74 57,48 72,66" fill="#ff6e6e"/><polygon points="106,74 103,48 88,66" fill="#ff6e6e"/>` +
    `<ellipse cx="80" cy="150" rx="34" ry="22" fill="#fffdf8"/><path d="M60 132 l20 14 20 -14" fill="none" stroke="#d32f2f" stroke-width="5"/><circle cx="80" cy="146" r="5" fill="#ffd54f"/>` +
    `<ellipse cx="80" cy="96" rx="38" ry="33" fill="#fffdf8" stroke="#f0d7c6" stroke-width="2"/>` +
    `<path d="M80 68 q-5 8 0 14 q5 -6 0 -14z" fill="#e53935"/><path d="M56 88 q6 -6 14 -4 M104 88 q-6 -6 -14 -4" stroke="#e53935" stroke-width="3" stroke-linecap="round" fill="none"/>` +
    eyes(66, 94, 98) +
    cheeks(56, 104, 110) +
    `<ellipse cx="80" cy="108" rx="4" ry="3" fill="#2b2233"/>` +
    catMouth(80, 113) +
    sparkle(130, 100, 5, '#fff'),
);

const onigiriHamster = svg(
  sky('#d7f5e6', '#b8ead0') +
    sparkle(28, 30, 7) +
    sparkle(134, 36, 5) +
    sparkle(140, 120, 6) +
    `<circle cx="52" cy="66" r="12" fill="#f2b880"/><circle cx="108" cy="66" r="12" fill="#f2b880"/><circle cx="52" cy="66" r="6" fill="#ffc0d6"/><circle cx="108" cy="66" r="6" fill="#ffc0d6"/>` +
    `<ellipse cx="80" cy="112" rx="50" ry="46" fill="#f2b880"/><ellipse cx="80" cy="126" rx="30" ry="28" fill="#fff3e3"/>` +
    `<path d="M80 72 v14" stroke="#d99256" stroke-width="5" stroke-linecap="round"/>` +
    eyes(64, 96, 96, 5.5) +
    cheeks(50, 110, 108) +
    `<ellipse cx="80" cy="104" rx="3" ry="2" fill="#ff8fab"/>` +
    catMouth(80, 108) +
    `<path d="M80 114 l-22 34 h44z" fill="#fff" stroke="#e0e0e0" stroke-width="1.5" stroke-linejoin="round"/><rect x="66" y="136" width="28" height="12" fill="#2e4a3a"/>` +
    `<ellipse cx="58" cy="140" rx="8" ry="6" fill="#f2b880"/><ellipse cx="102" cy="140" rx="8" ry="6" fill="#f2b880"/>`,
);

const redPanda = svg(
  sky('#ffe5d0', '#fff4ea') +
    `<polygon points="18,124 70,56 122,124" fill="#8ea6c9"/><path d="M57 73 l13 -17 13 17 -6 -3 -7 6 -7 -6z" fill="#fff"/>` +
    `<rect y="122" width="160" height="38" fill="#9ccc65"/>` +
    blossom(136, 30, 1.1) +
    blossom(144, 66, 0.9) +
    `<path d="M120 160 q30 -10 26 -40 q-10 6 -12 14 q-6 -6 -14 -2 q6 8 0 28z" fill="#c8502a"/><path d="M134 136 l10 -4 M130 148 l12 -3" stroke="#7a2e14" stroke-width="4"/>` +
    `<polygon points="46,76 50,42 74,62" fill="#c8502a" stroke="#fff" stroke-width="3"/><polygon points="114,76 110,42 86,62" fill="#c8502a" stroke="#fff" stroke-width="3"/>` +
    `<ellipse cx="80" cy="150" rx="34" ry="22" fill="#5d2a1a"/>` +
    `<ellipse cx="80" cy="98" rx="40" ry="33" fill="#c8502a"/>` +
    `<path d="M42 104 q10 24 38 24 q28 0 38 -24 q-12 2 -22 -6 q-8 8 -16 8 q-8 0 -16 -8 q-10 8 -22 6z" fill="#fff8f0"/>` +
    `<ellipse cx="62" cy="80" rx="8" ry="5" fill="#fff8f0"/><ellipse cx="98" cy="80" rx="8" ry="5" fill="#fff8f0"/>` +
    `<path d="M60 92 q-4 14 -12 20 M100 92 q4 14 12 20" stroke="#7a2e14" stroke-width="5" stroke-linecap="round" fill="none"/>` +
    eyes(66, 94, 96) +
    cheeks(56, 104, 110) +
    `<ellipse cx="80" cy="106" rx="4.5" ry="3" fill="#2b2233"/>` +
    catMouth(80, 111),
);

const kimonoKoala = svg(
  sky('#2c2c5e', '#5b3f86') +
    lantern(22, 46) +
    lantern(138, 40) +
    sparkle(42, 90, 4, '#ffe082') +
    sparkle(124, 86, 5, '#ffe082') +
    `<circle cx="42" cy="78" r="22" fill="#9aa3b5"/><circle cx="118" cy="78" r="22" fill="#9aa3b5"/><circle cx="42" cy="78" r="12" fill="#f3d4e1"/><circle cx="118" cy="78" r="12" fill="#f3d4e1"/>` +
    `<path d="M44 160 v-22 q36 -14 72 0 v22z" fill="#3949ab"/><path d="M58 132 l22 26 22 -26" fill="none" stroke="#fff" stroke-width="6"/>` +
    `<path d="M58 132 l22 26" stroke="#e53935" stroke-width="3"/><rect x="44" y="150" width="72" height="10" fill="#ffca28"/>` +
    [
      [54, 146],
      [104, 144],
      [68, 156],
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#9fa8da"/>`)
      .join('') +
    `<ellipse cx="80" cy="98" rx="38" ry="33" fill="#aab3c5"/><ellipse cx="80" cy="112" rx="18" ry="12" fill="#e3e7ef"/>` +
    `<ellipse cx="80" cy="102" rx="9" ry="11" fill="#3b3550"/><ellipse cx="77" cy="98" rx="2.5" ry="3" fill="#6b6585"/>` +
    eyes(62, 98, 92) +
    cheeks(52, 108, 108) +
    smile(80, 116, 5) +
    `<path d="M96 66 q10 -10 18 -2 q-8 6 -18 2z" fill="#f48fb1"/><circle cx="104" cy="66" r="2.5" fill="#fff"/>`,
);

// The gallery in groups. The first one is the default for a new kid.
export const AVATAR_GALLERY: { group: string; avatars: GalleryAvatar[] }[] = [
  {
    group: 'Kätzchen',
    avatars: [
      { id: 'sakura-kitten', name: 'Sakura-Kätzchen', svg: sakuraKitten },
      { id: 'school-kitten', name: 'Schul-Kätzchen', svg: schoolKitten },
      { id: 'moon-kitten', name: 'Mond-Kätzchen', svg: moonKitten },
      { id: 'rain-kitten', name: 'Regen-Kätzchen', svg: rainKitten },
      { id: 'ramen-kitten', name: 'Ramen-Kätzchen', svg: ramenKitten },
      { id: 'ninja-kitten', name: 'Ninja-Kätzchen', svg: ninjaKitten },
    ],
  },
  {
    group: 'Herzig & japanisch',
    avatars: [
      { id: 'sakura-bunny', name: 'Sakura-Häschen', svg: sakuraBunny },
      { id: 'moon-bunny', name: 'Mond-Häschen', svg: moonBunny },
      { id: 'lucky-cat', name: 'Glückskatze', svg: luckyCat },
      { id: 'tanuki', name: 'Tanuki', svg: tanuki },
      { id: 'shiba', name: 'Shiba', svg: shiba },
      { id: 'kitsune', name: 'Kitsune', svg: kitsune },
      { id: 'onigiri-hamster', name: 'Onigiri-Hamster', svg: onigiriHamster },
      { id: 'red-panda', name: 'Roter Panda', svg: redPanda },
      { id: 'kimono-koala', name: 'Kimono-Koala', svg: kimonoKoala },
    ],
  },
  {
    group: 'Ninja & Samurai',
    avatars: [
      { id: 'ninja-fox', name: 'Ninja-Fuchs', svg: ninjaFox },
      { id: 'ninja-frog', name: 'Ninja-Frosch', svg: ninjaFrog },
      { id: 'samurai-panda', name: 'Samurai-Panda', svg: samuraiPanda },
    ],
  },
  {
    group: 'Piraten',
    avatars: [
      { id: 'pirate-cat', name: 'Piraten-Katze', svg: pirateCat },
      { id: 'pirate-otter', name: 'Piraten-Otter', svg: pirateOtter },
    ],
  },
  {
    group: 'Fantasie',
    avatars: [
      { id: 'baby-dragon', name: 'Baby-Drache', svg: babyDragon },
      { id: 'axolotl', name: 'Axolotl', svg: axolotl },
      { id: 'owl', name: 'Nacht-Eule', svg: owl },
      { id: 'penguin', name: 'Schnee-Pinguin', svg: penguin },
    ],
  },
];

export const avatarUrl = (svg: string): string => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
export const DEFAULT_AVATAR = avatarUrl(sakuraKitten);
