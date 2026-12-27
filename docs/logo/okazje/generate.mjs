// Builds the occasion variants of the bird (apps/pwa/public/bird) from the base logos in docs/logo.
// Which variant shows on which day: apps/pwa/src/lib/bird.ts.
// Usage: node docs/logo/okazje/generate.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const OUT = new URL("../../../apps/pwa/public/bird/", import.meta.url);
mkdirSync(OUT, { recursive: true });
const write = (name, svg) => writeFileSync(new URL(name, OUT), svg);
const between = (text, from, to) => {
  const start = text.indexOf(from);
  const end = text.indexOf(to, start);
  if (start < 0 || end < 0) throw new Error(`Base logo changed: "${from}" … "${to}" not found`);
  return text.slice(start, end);
};

const INK = "#1b1b18";
const OUTLINE = `stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;

// --- Parts of the base drawings -------------------------------------------------------------

const logo = read("czyzyk-logo.svg");
const defs = between(logo, "<defs>", "<rect");
const bands = between(logo, '<g filter="url(#rough)">', '<g filter="url(#roughSoft)">');
const body = between(logo, "<!-- tail -->", "<!-- head -->");
const head = between(logo, "<!-- head -->", "<!-- black bib -->");
const face = between(logo, "<!-- black bib -->", "<!-- eye -->");
const legs = between(logo, "<!-- legs -->", '<path d="M104.95');
const wordmark = logo.slice(logo.indexOf('<path d="M104.95'), logo.indexOf("</svg>"));

const OPEN_EYE = `<g class="eye"><circle cx="160" cy="102" r="6.5" fill="${INK}"/><circle cx="158" cy="100" r="2" fill="#fff"/></g>`;
const CLOSED_EYE = `<path d="M150 105 C154 112 164 112 168 105" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/>`;

// --- Props, all drawn in the coordinates of the detailed logo (head: 176,104 r40) -----------

const star = (cx, cy, r, inner = 0.45, points = 5) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const radius = i % 2 ? r * inner : r;
    const angle = (Math.PI * i) / points - Math.PI / 2;
    return `${i ? "L" : "M"}${(cx + radius * Math.cos(angle)).toFixed(1)} ${(cy + radius * Math.sin(angle)).toFixed(1)}`;
  }).join(" ") + " Z";

const santaHat = `<g ${OUTLINE}>
  <path d="M140 84 C138 52 166 24 204 24 C232 24 254 40 264 62 C250 54 236 56 226 64 C220 70 218 76 216 80 Z" fill="#d62828"/>
  <path d="M226 64 C236 56 250 54 264 62 C252 60 240 62 230 70 Z" fill="#a61e1e" stroke="none"/>
  <path d="M130 92 C148 74 196 64 222 72 C228 78 228 86 223 91 C198 82 158 88 136 104 C128 101 126 96 130 92 Z" fill="#fbfaf5"/>
  <circle cx="266" cy="66" r="11" fill="#fbfaf5"/>
</g>`;

const partyHat = `<g ${OUTLINE}>
  <path d="M144 86 L195 24 L215 80 C192 70 166 73 144 86 Z" fill="#e5487a"/>
  <g stroke="none">
    <path d="M160.300 66.200 L171.500 52.600 L208 60.400 L212.500 73 C196 66 178 63 160.300 66.200 Z" fill="#f7d117"/>
    <path d="M181.700 40.200 L188.500 31.900 L198.600 34 L202.500 45 Z" fill="#22b3a6"/>
  </g>
  <path d="M144 86 L195 24 L215 80 C192 70 166 73 144 86 Z" fill="none"/>
  <path d="M138 88 C158 71 196 66 219 77 C223 81 222 87 218 89 C196 79 164 84 144 98 C137 96 135 92 138 88 Z" fill="#fbfaf5"/>
  <path d="${star(195, 27, 12, 0.5, 8)}" fill="#f7d117"/>
</g>`;

const blower = `<g class="blower" ${OUTLINE}>
  <path d="M112 104 L92 101 L92 117 L112 112 Z" fill="#f7d117"/>
  <path d="M93 101 L48 97 C27 95 20 112 30 121 C38 128 50 122 48 113 L93 117 Z" fill="#e5487a"/>
  <path d="M82 100 L82 116 M70 99 L70 115 M58 98 L58 114" stroke="#fbfaf5" stroke-width="4" stroke-linecap="butt"/>
  <path d="M48 113 C46 106 36 107 37 113" fill="none"/>
</g>`;

const nightcap = `<g ${OUTLINE}>
  <path d="M140 84 C140 48 172 26 206 32 C246 40 268 74 266 112 C254 96 238 84 216 80 Z" fill="#3f4f9e"/>
  <path d="M216 80 C238 84 254 96 266 112 C258 90 240 78 220 75 Z" fill="#2d3973" stroke="none"/>
  <g fill="#f7d117" stroke="none">
    <path d="${star(170, 58, 8)}"/><path d="${star(199, 48, 7)}"/><path d="${star(232, 66, 6.5)}"/>
  </g>
  <path d="M130 92 C148 74 196 64 222 72 C228 78 228 86 223 91 C198 82 158 88 136 104 C128 101 126 96 130 92 Z" fill="#a8ddd6"/>
  <circle cx="266" cy="118" r="11" fill="#f7d117"/>
</g>`;

const crown = `<g class="crown" ${OUTLINE}>
  <path d="M139 86 L131 42 L153 60 L170 26 L188 54 L213 28 L217 77 C190 67 162 72 139 86 Z" fill="#f7b917"/>
  <path d="M188 54 L213 28 L217 77 C208 74 200 72 192 72 Z" fill="#dc9410" stroke="none" opacity=".55"/>
  <path d="M139 86 L131 42 L153 60 L170 26 L188 54 L213 28 L217 77 C190 67 162 72 139 86 Z" fill="none"/>
  <path d="M136 84 C158 68 194 62 219 72 C222 77 222 84 219 88 C196 79 162 84 141 98 C136 95 134 89 136 84 Z" fill="#f7d117"/>
  <circle cx="131" cy="41" r="6" fill="#d62828"/><circle cx="170" cy="25" r="6.500" fill="#22b3a6"/><circle cx="213" cy="27" r="6" fill="#d62828"/>
  <ellipse cx="157" cy="82" rx="5" ry="4" fill="#d62828"/><ellipse cx="180" cy="76" rx="5.500" ry="4.500" fill="#22b3a6"/><ellipse cx="203" cy="76" rx="5" ry="4" fill="#d62828"/>
</g>`;

const CONFETTI = [
  [72, 40, "#e5487a", 20], [104, 62, "#22b3a6", -30], [118, 24, "#f7b917", 45], [66, 160, "#e5487a", 70],
  [112, 186, "#f7b917", 15], [84, 214, "#e5487a", -20], [262, 34, "#22b3a6", 30], [296, 66, "#e5487a", -40],
  [330, 28, "#f7b917", 10], [352, 92, "#e5487a", 60], [318, 136, "#fbfaf5", -15], [374, 172, "#e5487a", 25],
  [392, 66, "#22b3a6", 80], [356, 222, "#f7b917", -50], [46, 196, "#fbfaf5", 35], [250, 88, "#fbfaf5", 65],
];
const confetti = `<g class="confetti">${CONFETTI.map(
  ([x, y, fill, angle], i) =>
    `<g class="bit" style="animation-delay:-${((i * 0.37) % 2.6).toFixed(2)}s"><rect x="${x - 5}" y="${y - 3}" width="11" height="7" rx="1.5" fill="${fill}" stroke="${INK}" stroke-width="1.4" transform="rotate(${angle} ${x} ${y})"/></g>`,
).join("")}</g>`;

const Z = (x, y, size, i) =>
  // Light halo under each letter, so it reads over the black zigzag.
  `<g class="z" style="animation-delay:${i * 0.8}s" fill="none" stroke-linecap="round" stroke-linejoin="round">${[
    ["#fffdf6", size / 4.5 + 7],
    ["#3f4f9e", size / 4.5],
  ]
    .map(([color, width]) => `<path d="M${x} ${y} h${size} l${-size} ${(size * 1.1).toFixed(1)} h${size}" stroke="${color}" stroke-width="${width.toFixed(1)}"/>`)
    .join("")}</g>`;
const snore = `<g>${Z(100, 72, 14, 0)}${Z(66, 42, 20, 1)}${Z(26, 10, 26, 2)}</g>`;

const bethlehemStar = `<g class="guide-star" ${OUTLINE}>
  <path d="M334 44 C362 40 392 50 420 74 C392 66 366 66 338 62 Z" fill="#fbe98a"/>
  <path d="${star(326, 50, 27, 0.42, 8)}" fill="#f7d117"/>
</g>`;

const snow = `<g class="snow" fill="#fff" stroke="#5fb8ad" stroke-width="2.5">${[
  [58, 30], [98, 70], [70, 128], [108, 190], [284, 30], [324, 80], [366, 40], [348, 140], [392, 104], [378, 208], [46, 220],
]
  .map(([x, y], i) => `<circle class="bit" style="animation-delay:-${((i * 0.43) % 2.6).toFixed(2)}s" cx="${x}" cy="${y}" r="${7 + (i % 3) * 1.6}"/>`)
  .join("")}</g>`;

// --- Polish holidays --------------------------------------------------------------------------

const heart = (x, y, s) =>
  `M${x} ${y + s} C${x - s * 1.7} ${y - s * 0.1} ${x - s * 0.9} ${y - s * 1.2} ${x} ${y - s * 0.35} C${x + s * 0.9} ${y - s * 1.2} ${x + s * 1.7} ${y - s * 0.1} ${x} ${y + s} Z`;
const drop = (x, y, s) =>
  `M${x} ${y - s * 1.5} C${x + s * 0.4} ${y - s * 0.7} ${x + s} ${y - s * 0.2} ${x + s} ${y + s * 0.35} A${s} ${s} 0 0 1 ${x - s} ${y + s * 0.35} C${x - s} ${y - s * 0.2} ${x - s * 0.4} ${y - s * 0.7} ${x} ${y - s * 1.5} Z`;

const bunnyEars = `<g ${OUTLINE}>
  <g transform="translate(26 14) scale(.85)">
  <g class="ear"><path d="M184 70 C178 40 188 10 208 6 C224 8 222 44 204 72 Z" fill="#fbfaf5"/><path d="M193 62 C190 40 196 22 206 18 C213 24 210 46 201 63 Z" fill="#f4a3b8" stroke="none"/></g>
  <path d="M150 74 C136 48 136 14 154 6 C172 8 180 40 174 68 Z" fill="#fbfaf5"/><path d="M157 64 C147 44 147 24 155 18 C165 24 170 44 167 62 Z" fill="#f4a3b8" stroke="none"/></g>
  <path d="M136 86 C156 66 194 60 217 73 C221 77 220 82 217 85 C194 76 162 80 140 97 C135 94 133 90 136 86 Z" fill="#e5487a"/>
</g>`;

const egg = (x, y, fill, tilt, pattern) =>
  `<g transform="translate(${x} ${y}) rotate(${tilt})"><path d="M0 -21 C11 -21 17 -5 17 4 C17 14 9 20 0 20 C-9 20 -17 14 -17 4 C-17 -5 -11 -21 0 -21 Z" fill="${fill}"/>${pattern}</g>`;
const easterBasket = `<g ${OUTLINE}>
  <path d="M38 212 C36 150 124 150 122 212" fill="none" stroke-width="9"/><path d="M38 212 C36 150 124 150 122 212" fill="none" stroke="#c98a4b" stroke-width="4.500"/>
  ${egg(58, 200, "#e5487a", -14, '<path d="M-16 0 L-8 -7 L0 0 L8 -7 L16 0" fill="none" stroke="#fbfaf5" stroke-width="3.500"/>')}
  ${egg(102, 200, "#22b3a6", 14, '<g fill="#fbfaf5" stroke="none"><circle cx="-7" cy="-4" r="3"/><circle cx="6" cy="-4" r="3"/><circle cy="-13" r="3"/></g>')}
  ${egg(80, 194, "#f7d117", 0, '<path d="M-15 -4 H15 M-17 4 H17" fill="none" stroke="#d62828" stroke-width="3.500"/>')}
  <path d="M32 209 H128 L117 248 C115 253 45 253 43 248 Z" fill="#c98a4b"/>
  <path d="M38 223 H122 M41 237 H119 M56 211 L60 250 M80 211 V251 M104 211 L100 250" stroke="#7d4f24" stroke-width="2.600" fill="none"/>
  <path d="M29 205 C36 214 44 214 50 206 C58 216 66 216 72 206 C78 216 86 216 92 206 C98 216 106 216 112 206 C118 214 125 213 131 205 L129 216 H31 Z" fill="#8dc63f"/>
</g>`;

const rainHat = `<g ${OUTLINE}>
  <path d="M142 84 C138 44 168 28 190 32 C216 36 226 58 219 82 C194 70 166 72 142 84 Z" fill="#f7d117"/>
  <path d="M190 32 C216 36 226 58 219 82 C212 78 204 76 197 75 C204 58 202 42 190 32 Z" fill="#e8a91a" stroke="none"/>
  <path d="M172 34 C164 46 161 60 162 75" fill="none"/>
  <path d="M120 98 C136 74 194 60 226 74 C246 82 258 98 262 116 C240 98 220 90 198 87 C172 84 146 90 126 104 C120 105 117 102 120 98 Z" fill="#f7d117"/>
</g>`;
const DROPS = [[46, 36], [92, 60], [60, 118], [112, 150], [280, 30], [322, 66], [372, 34], [346, 128], [396, 100], [384, 196]];
const drops = `<g fill="#49b6e8" ${OUTLINE}>${DROPS.map(
  ([x, y], i) => `<path class="bit" style="animation-delay:-${((i * 0.43) % 2.6).toFixed(2)}s" d="${drop(x, y, 8 + (i % 3) * 2)}"/>`,
).join("")}</g>`;
const bucket = `<g ${OUTLINE}>
  <path d="M42 200 C46 168 114 168 118 200" fill="none" stroke-width="3.500"/>
  <path d="M38 200 H122 L112 250 C104 255 56 255 48 250 Z" fill="#e5487a"/><path d="M100 200 H122 L112 250 C108 252 102 253 96 253 Z" fill="#b52f5c" stroke="none"/>
  <path d="M43 222 C64 228 96 228 117 222" fill="none" stroke="#fbfaf5" stroke-width="5"/>
  <path d="M38 200 H122 L112 250 C104 255 56 255 48 250 Z" fill="none"/>
  <ellipse cx="80" cy="200" rx="42" ry="10" fill="#49b6e8"/><path d="M58 200 C66 196 72 204 80 200 C88 196 94 204 102 200" fill="none" stroke="#fbfaf5" stroke-width="3"/>
</g>`;

const FLAG = "M312 22 C332 10 350 32 390 18";
const polishFlag = `<g ${OUTLINE}>
  <g class="flag"><path d="${FLAG} L390 47 C350 61 332 39 312 51 Z" fill="#fff"/><path d="M312 51 C332 39 350 61 390 47 L390 76 C350 90 332 68 312 80 Z" fill="#dc143c"/></g>
  <path d="M310 20 V250" stroke-width="8"/><path d="M310 20 V250" stroke="#d8a868" stroke-width="3.600"/><circle cx="310" cy="17" r="5" fill="#f7d117"/>
</g>`;
const cockade = `<g ${OUTLINE}>
  <path d="M168 176 L156 212 L168 206 L174 216 L180 180 Z" fill="#dc143c"/><path d="M176 178 L180 216 L188 207 L199 211 L186 174 Z" fill="#fff"/>
  <path d="${star(176, 164, 25, 0.84, 12)}" fill="#dc143c"/><circle cx="176" cy="164" r="13" fill="#fff"/>
</g>`;

const propellerCap = `<g ${OUTLINE}>
  <path d="M142 86 C140 50 164 34 184 36 C206 38 220 56 217 78 C192 68 166 72 142 86 Z" fill="#d62828"/>
  <path d="M184 36 C166 42 158 60 160 77 C172 72 186 71 198 73 C202 56 196 42 184 36 Z" fill="#f7d117"/>
  <path d="M184 36 C196 42 202 56 198 73 C205 74 211 75 217 78 C220 56 206 38 184 36 Z" fill="#22b3a6"/>
  <path d="M112 97 C122 82 150 74 176 73 C194 72 210 74 219 78 C222 82 221 86 218 88 C196 80 166 84 142 98 C130 103 118 104 112 97 Z" fill="#2f6fd0"/>
  <g transform="translate(0 12)"><path d="M184 26 V20" stroke-width="5"/>
  <g class="propeller"><path d="M184 19 C172 4 150 6 146 16 C150 26 172 28 184 19 Z" fill="#e5487a"/><path d="M184 19 C196 4 218 6 222 16 C218 26 196 28 184 19 Z" fill="#8dc63f"/></g>
  <circle cx="184" cy="19" r="4.500" fill="#f7d117"/></g>
</g>`;
const balloon = (x, y, fill) =>
  `<path d="M${x} ${y + 24} C${x - 4} ${y + 80} 336 160 330 236" fill="none"/><path d="M${x - 5} ${y + 29} L${x} ${y + 21} L${x + 5} ${y + 29} Z" fill="${fill}"/><ellipse cx="${x}" cy="${y}" rx="20" ry="24" fill="${fill}"/><path d="M${x - 11} ${y - 4} C${x - 11} ${y - 11} ${x - 8} ${y - 15} ${x - 4} ${y - 17}" fill="none" stroke="#fff" stroke-width="4"/>`;
const balloons = `<g class="balloons" ${OUTLINE}>${balloon(284, 66, "#e5487a")}${balloon(362, 74, "#f58a1f")}${balloon(323, 44, "#2f6fd0")}</g>`;

const tulip = (x, y, tilt, fill) =>
  `<g transform="translate(${x} ${y}) rotate(${tilt})"><path d="M0 14 C-15 12 -17 -4 -14 -17 L-6 -8 L0 -20 L6 -8 L14 -17 C17 -4 15 12 0 14 Z" fill="${fill}"/></g>`;
const bouquet = `<g class="bouquet" ${OUTLINE}>
  <g fill="none" stroke-width="7"><path d="M134 128 C112 110 92 88 78 66"/><path d="M136 122 C108 112 80 104 52 104"/><path d="M130 116 C110 116 90 126 70 142"/></g>
  <g fill="none" stroke="#5a9e2f" stroke-width="3.400"><path d="M134 128 C112 110 92 88 78 66"/><path d="M136 122 C108 112 80 104 52 104"/><path d="M130 116 C110 116 90 126 70 142"/></g>
  <path d="M96 90 C96 74 104 64 112 60 C116 74 110 86 100 95 Z" fill="#8dc63f"/><path d="M92 126 C92 142 100 150 110 152 C112 140 106 130 97 122 Z" fill="#8dc63f"/>
  ${tulip(72, 54, -32, "#e5487a")}${tulip(42, 103, -88, "#f7b917")}${tulip(60, 150, -130, "#d62828")}
  <path d="M108 100 L124 106 L122 120 L106 116 Z" fill="#fbfaf5"/>
</g>`;
const HEARTS = [[258, 30, 13], [306, 62, 17], [356, 32, 14], [388, 88, 16], [350, 134, 13], [396, 176, 12]];
const hearts = `<g fill="#e5487a" ${OUTLINE}>${HEARTS.map(
  ([x, y, s], i) => `<path class="rising" style="animation-delay:-${(i * 0.7).toFixed(1)}s" d="${heart(x, y, s)}"/>`,
).join("")}</g>`;

const chefHat = `<g ${OUTLINE}>
  <path d="M148 78 C126 70 124 40 146 36 C150 14 180 8 192 24 C212 12 236 30 226 50 C230 64 222 72 214 74 Z" fill="#fff"/>
  <path d="M214 74 C222 72 230 64 226 50 C236 30 212 12 192 24 C210 28 214 50 200 72 Z" fill="#dfe6e4" stroke="none"/>
  <path d="M164 52 L168 70 M186 46 L187 66" fill="none"/>
  <path d="M148 78 C126 70 124 40 146 36 C150 14 180 8 192 24 C212 12 236 30 226 50 C230 64 222 72 214 74" fill="none"/>
  <path d="M138 80 C158 64 196 60 218 70 L219 86 C196 77 164 81 142 97 Z" fill="#fff"/>
</g>`;
/** A Polish pączek: no hole, pale ring around the middle, icing with candied orange peel. */
const paczek = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">
  <path d="M-36 2 C-36 -20 -18 -28 0 -28 C18 -28 36 -20 36 2 C36 20 20 27 0 27 C-20 27 -36 20 -36 2 Z" fill="#b8692a"/>
  <path d="M-36 2 C-20 11 20 11 36 2 C36 6 35 9 34 11 C18 19 -18 19 -34 11 C-35 9 -36 6 -36 2 Z" fill="#f3d79b" stroke="none"/>
  <path d="M-32 -11 C-26 -24 -12 -28 0 -28 C14 -28 27 -23 32 -11 C28 -2 22 -8 17 -3 C12 3 7 -6 0 -2 C-7 3 -11 -6 -17 -2 C-23 2 -28 -4 -32 -11 Z" fill="#fff6ea"/>
  <path d="M-16 -17 l7 4 M-1 -20 l6 -3 M11 -13 l8 1 M-3 -11 l5 3" stroke="#f58a1f" stroke-width="4.500" fill="none"/>
</g>`;
const paczekInBeak = `<g ${OUTLINE}>${paczek(82, 108, 0.95)}</g>`;
const paczkiPile = `<g ${OUTLINE}>${paczek(52, 228, 0.72)}${paczek(104, 228, 0.72)}${paczek(78, 197, 0.72)}<path d="M18 244 H138 C132 256 24 256 18 244 Z" fill="#fff"/></g>`;

const paperHat = `<g ${OUTLINE}>
  <path d="M146 82 L186 14 L222 74 Z" fill="#fff"/><path d="M186 14 L222 74 L190 75 Z" fill="#a8ddd6" stroke="none"/><path d="M146 82 L186 14 L222 74 M186 14 L190 74" fill="none"/>
  <path d="M126 98 L140 74 C166 62 198 60 226 66 L240 88 C202 76 160 80 126 98 Z" fill="#49b6e8"/>
  <path d="${star(184, 50, 11)}" fill="#f7d117"/>
</g>`;
const crayon = (x, y, tilt, fill, dark, s = 1) => `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${s})">
  <path d="M-34 -9 H30 V9 H-34 Z" fill="${fill}"/><path d="M-34 -9 L-54 -3 V3 L-34 9 Z" fill="${dark}"/><path d="M-24 -9 V9 M20 -9 V9" fill="none"/></g>`;
const crayonInBeak = `<g class="crayon" ${OUTLINE}>${crayon(92, 114, -38, "#e5487a", "#b52f5c", 1.05)}</g>`;
const drawing = `<g ${OUTLINE}>
  <g class="sun"><path d="M338 24 V12 M338 112 V124 M294 68 H282 M382 68 H394 M307 37 L298 28 M369 37 L378 28 M307 99 L298 108 M369 99 L378 108" stroke-width="8"/><path d="M338 24 V12 M338 112 V124 M294 68 H282 M382 68 H394 M307 37 L298 28 M369 37 L378 28 M307 99 L298 108 M369 99 L378 108" stroke="#f58a1f" stroke-width="4"/>
  <circle cx="338" cy="68" r="32" fill="#f7d117"/><path d="M324 76 C330 86 346 86 352 76" fill="none" stroke-width="3.600"/><g fill="${INK}" stroke="none"><circle cx="327" cy="62" r="3.600"/><circle cx="349" cy="62" r="3.600"/></g></g>
  ${crayon(62, 232, 8, "#8dc63f", "#5a9e2f", 0.9)}${crayon(84, 212, -14, "#f58a1f", "#c4650b", 0.9)}
</g>`;

const HOLIDAY_MOTION = `
  .rising { animation: rising 4.2s ease-in-out infinite; }
  .propeller { animation: spin .9s linear infinite alternate; transform-origin: 184px 19px; }
  .balloons { animation: sway 4s ease-in-out infinite alternate; transform-origin: 330px 236px; }
  .flag { animation: wave 2.4s ease-in-out infinite alternate; transform-origin: 312px 50px; }
  .sun { animation: turn 5s ease-in-out infinite alternate; transform-origin: 338px 68px; }
  .ear { animation: sway 1.7s ease-in-out infinite alternate; transform-origin: 196px 70px; }
  .crayon { animation: sway 1.1s ease-in-out infinite alternate; transform-origin: 118px 108px; }
  .bouquet { animation: sway 2.2s ease-in-out infinite alternate; transform-origin: 118px 110px; }
  @keyframes rising { 0% { transform: translateY(35px); opacity: 0 } 25%, 70% { opacity: 1 } 100% { transform: translateY(-35px); opacity: 0 } }
  @keyframes spin { from { transform: scaleX(1) } to { transform: scaleX(-1) } }
  @keyframes sway { from { transform: rotate(-4deg) } to { transform: rotate(4deg) } }
  @keyframes turn { from { transform: rotate(-14deg) } to { transform: rotate(14deg) } }
  @keyframes wave { from { transform: skewY(-4deg) } to { transform: skewY(5deg) scaleX(.95) } }`;

// --- Occasions ------------------------------------------------------------------------------

const OCCASIONS = {
  everyday: { label: "Czyżyk", motion: "hop" },
  santa: { label: "Czyżyk w czapce Mikołaja", hat: santaHat, startBack: snow, motion: "hop" },
  "new-years-eve": { label: "Czyżyk świętuje Nowy Rok", hat: partyHat, back: confetti, front: blower, motion: "hop" },
  sleeping: { label: "Śpiący czyżyk", hat: nightcap, front: snore, asleep: true, motion: "breathe" },
  crown: { label: "Czyżyk w koronie", hat: crown, back: bethlehemStar, motion: "hop" },
  "fat-thursday": { label: "Czyżyk z pączkiem", hat: chefHat, back: paczkiPile, front: paczekInBeak, motion: "hop", holiday: true },
  easter: { label: "Wielkanocny czyżyk", hat: bunnyEars, back: easterBasket, motion: "hop", holiday: true },
  "wet-monday": { label: "Czyżyk w lany poniedziałek", hat: rainHat, back: drops + bucket, markBack: bucket, motion: "hop", holiday: true },
  poland: { label: "Czyżyk z flagą Polski", back: polishFlag, front: cockade, motion: "hop", holiday: true },
  "childrens-day": { label: "Czyżyk na Dzień Dziecka", hat: propellerCap, back: balloons, motion: "hop", holiday: true },
  family: { label: "Czyżyk z kwiatami", back: hearts, markBack: "", front: bouquet, motion: "hop", holiday: true },
  preschool: { label: "Czyżyk na Dzień Przedszkolaka", hat: paperHat, back: drawing, front: crayonInBeak, motion: "hop", holiday: true },
};

const headTilt = (asleep, cx, cy) => (asleep ? ` transform="rotate(-13 ${cx} ${cy})"` : "");

function bird({ hat = "", front = "", asleep }, filter) {
  return `<g${filter ? ' filter="url(#roughSoft)"' : ""}>
    ${body}
    <g${headTilt(asleep, 190, 130)}>
      ${head}${hat}
      ${face}${asleep ? CLOSED_EYE : OPEN_EYE}
    </g>
    ${front}
  </g>`;
}

/** Login and app start with reduced motion: bird with the wordmark. */
const loginSvg = (o) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 460" role="img" aria-label="Czyżyk">
  ${defs}
  ${bands}
  ${o.back ?? ""}
  ${bird(o, true)}
  ${legs}
  ${wordmark}
</svg>
`;

// --- App start and login: the four bands paint in, the bird flies in and lands on them ---------------

const TOUCHDOWN = 1.35; // seconds

const bodyOnly = between(body, "<!-- tail -->", "<!-- wing -->");
const foldedWing = body.slice(body.indexOf("<!-- wing -->"));
const group = (from, to) => between(bands, from, to).replace(/<\/g>\s*<g[^>]*>\s*$/, "").replace(/<\/g>\s*$/, "");
const rough = (inner) => `<g filter="url(#rough)">${inner}</g>`;
const dots = between(bands, `<g fill="${INK}">`, "</g>") + "</g>";
const scribble = bands.slice(bands.indexOf('<path d="M66 250'));
const ELEMENTS = [
  rough(group("<!-- lime band + zigzag -->", "<!-- yellow band + dots -->")),
  rough(between(bands, "<!-- yellow band + dots -->", "</g>")) + dots,
  rough(group("<!-- teal band + wave -->", "<!-- pale aqua band (air) -->")),
  rough(between(bands, "<!-- pale aqua band (air) -->", "</g>")) + scribble,
];

const nearWing = `<g class="flap">
  <path d="M204 140 C206 96 232 44 292 14 C300 40 306 60 302 80 C304 96 300 108 294 118 C292 136 282 150 268 160 C246 170 214 164 204 140 Z" fill="#2a3318"/>
  <path d="M222 138 C232 104 254 74 290 52 L296 68 C268 86 248 112 240 144 Z" fill="#f2d21b"/>
  <path d="M250 148 C258 124 274 104 298 92 L294 110 C280 120 270 134 264 154 Z" fill="#f2d21b"/>
</g>`;
const farWing = `<g class="flap"><path d="M196 134 C186 92 194 46 232 6 C246 28 254 50 252 72 C256 90 252 104 244 116 C238 132 222 142 196 134 Z" fill="#1f2612"/></g>`;

// With reduced motion the app shows logo-*.svg instead: the media query is not reliable inside an <img>.
const landingMotion = (o) => `<style>
  .band { animation: paint .5s ease-out both; }
  .jolt { animation: jolt .5s ease-out ${TOUCHDOWN}s; }
  .flight { animation: fly ${TOUCHDOWN}s cubic-bezier(.3, .5, .4, 1) both; transform-origin: 212px 170px; }
  .squash { animation: squash .55s ease-out ${TOUCHDOWN}s; transform-origin: 212px 244px; }
  .idle { animation: ${o.motion === "hop" ? "hop 10s ease-in-out 11.7s" : "breathe 3.6s ease-in-out 2.6s"} infinite; transform-origin: 212px 244px; }
  .flap { animation: flap .22s ease-in-out infinite alternate; transform-origin: 220px 146px; }
  .airborne { animation: vanish .01s linear ${TOUCHDOWN - 0.04}s forwards; }
  .landed { animation: appear .01s linear ${TOUCHDOWN - 0.04}s both; }
  .hat { animation: tip .6s ease-out ${TOUCHDOWN + 0.03}s; transform-origin: 176px 90px; }
  .props { animation: appear .4s ease-out ${TOUCHDOWN + 0.05}s both; }
  .word { animation: rise .5s ease-out 1.05s both; }
  .nod { animation: nod .7s ease-in-out 1.95s both; transform-origin: 190px 130px; }
  .awake { animation: vanish .01s linear 2.2s forwards; }
  .asleep { animation: appear .01s linear 2.2s both; }
  .eye { animation: blink 3.4s 1s infinite; transform-origin: 160px 102px; }
  .bit { animation: fall 2.6s linear infinite; }
  .blower { animation: blow 10s ease-in-out 1.7s infinite both; transform-origin: 112px 108px; }
  .z { animation: snooze 3.6s ease-in-out infinite both; }
  .guide-star { animation: twinkle 1.6s ease-in-out infinite; transform-origin: 326px 50px; }${o.holiday ? HOLIDAY_MOTION : ""}
  @keyframes paint { from { clip-path: inset(-20% 100% -20% 0) } to { clip-path: inset(-20% -5% -20% 0) } }
  @keyframes jolt { 25% { transform: translateY(7px) } 60% { transform: translateY(-3px) } }
  @keyframes fly {
    0% { transform: translate(440px, -300px) rotate(-14deg) scale(.65) }
    45% { transform: translate(130px, -70px) rotate(-8deg) scale(.9) }
    78% { transform: translate(14px, -26px) rotate(16deg) scale(1) }
    100% { transform: none }
  }
  @keyframes squash { 22% { transform: scale(1.07, .88) } 55% { transform: scale(.98, 1.04) } }
  @keyframes flap { from { transform: scaleY(1) } to { transform: scaleY(-.55) } }
  @keyframes vanish { to { opacity: 0 } }
  @keyframes appear { from { opacity: 0 } to { opacity: 1 } }
  @keyframes tip { 30% { transform: translateY(-13px) rotate(7deg) } 65% { transform: translateY(2px) } }
  @keyframes rise { from { opacity: 0; transform: translateY(16px) } to { opacity: 1; transform: none } }
  @keyframes nod { from { transform: none } to { transform: rotate(-13deg) } }
  @keyframes hop { 0%, 10%, 100% { transform: none } 2% { transform: scale(1.03, .96) } 5.5% { transform: translateY(-9px) scale(.99, 1.02) } }
  @keyframes breathe { 50% { transform: scale(1.02, 1.03) } }
  @keyframes blink { 0%, 92%, 100% { transform: none } 96% { transform: scaleY(.1) } }
  @keyframes fall { 0% { transform: translateY(-45px); opacity: 0 } 20%, 75% { opacity: 1 } 100% { transform: translateY(50px); opacity: 0 } }
  @keyframes blow { 0%, 12%, 100% { transform: scaleX(.45) } 5.5% { transform: none } }
  @keyframes snooze { 0% { opacity: 0; transform: translate(6px, 8px) } 35%, 70% { opacity: 1; transform: none } 100% { opacity: 0; transform: translate(-4px, -6px) } }
  @keyframes twinkle { 50% { transform: scale(1.12) rotate(6deg) } }
</style>`;

// 1.5x the logo's canvas around the same centre: room to fly in, and the logo lines up with logo-*.svg.
const startSvg = (o) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-110 -115 660 690" role="img" aria-label="Czyżyk">
  ${landingMotion(o)}
  ${defs}
  ${ELEMENTS.map(
    (element, i) =>
      `<g class="jolt" style="animation-delay:${(TOUCHDOWN + (3 - i) * 0.05).toFixed(2)}s"><g class="band" style="animation-delay:${(i * 0.13).toFixed(2)}s">${element}</g></g>`,
  ).join("\n  ")}
  <g class="props">${o.back ?? o.startBack ?? ""}</g>
  <g class="flight"><g class="squash"><g class="idle">
    <g class="airborne">${farWing}</g>
    ${bodyOnly}
    <g class="landed">${foldedWing}${legs}</g>
    <g${o.asleep ? ' class="nod"' : ""}>
      ${head}<g class="hat">${o.hat ?? ""}</g>
      ${face}${o.asleep ? `<g class="awake">${OPEN_EYE}</g><g class="asleep">${CLOSED_EYE}</g>` : OPEN_EYE}
    </g>
    <g class="airborne">${nearWing}</g>
    ${o.asleep ? "" : `<g class="props">${o.front ?? ""}</g>`}
  </g></g></g>
  ${o.asleep ? `<g class="props" style="animation-delay:2.4s">${o.front}</g>` : ""}
  <g class="word">${wordmark}</g>
</svg>
`;

// --- Simple mark (header) -------------------------------------------------------------------

const simple = read("czyzyk-logo-prosty.svg");
const markBands = between(simple, '<g stroke-linecap="round" stroke-width="16"', '<path d="M276 196');
const markBody = between(simple, '<path d="M276 196', '<circle cx="200" cy="118"');
const markHead = between(simple, '<circle cx="200" cy="118"', '<path d="M168 118');
const TO_MARK = 'transform="translate(200 118) scale(0.85) translate(-176 -104)"';
const markZ = `<g transform="translate(66 44) scale(.95)">${Z(52, 34, 15, 0)}${Z(14, 4, 24, 0)}</g>`.replace(/ class="z" style="[^"]*"/g, ' class="snore"');

/** Places a prop drawn for the detailed logo on the simple mark. */
const onMark = (prop) => `<g transform="translate(-2 5)"><g ${TO_MARK}>${prop}</g></g>`;
const MARK_EXTRAS = {
  "new-years-eve": `<g transform="translate(-2 5)"><g ${TO_MARK}>${blower}</g></g>`,
  sleeping: markZ,
  crown: `<path class="guide-star" d="${star(334, 72, 25, 0.42, 8)}" fill="#f7d117" ${OUTLINE}/>`,
};

/** Falling bits drawn large: the header badge shows the whole mark about 36 px wide. */
const falling = (shape) =>
  `<g>${[[86, 80], [128, 165], [306, 70], [352, 130]]
    .map(([x, y], i) => `<g class="bit" style="animation-delay:-${(i * 0.9).toFixed(1)}s">${shape(x, y, i)}</g>`)
    .join("")}</g>`;
const MARK_FALLING = {
  santa: falling((x, y) => `<circle cx="${x}" cy="${y}" r="15" fill="#fff" stroke="#5fb8ad" stroke-width="6"/>`),
  "wet-monday": falling((x, y) => `<path d="${drop(x, y, 14)}" fill="#49b6e8" stroke="${INK}" stroke-width="3"/>`),
  family: falling((x, y, i) => (i < 2 ? "" : `<path d="${heart(x, y, 20)}" fill="#e5487a" stroke="${INK}" stroke-width="3"/>`)),
  "new-years-eve": falling(
    (x, y, i) =>
      `<rect x="${x - 13}" y="${y - 8}" width="26" height="16" rx="3" fill="${["#e5487a", "#22b3a6", "#f7b917", "#e5487a"][i]}" stroke="${INK}" stroke-width="3" transform="rotate(${i * 40 - 30} ${x} ${y})"/>`,
  ),
};
const markMotion = (o) => `<style>
  .idle { animation: ${o.motion === "hop" ? "hop 10s ease-in-out 5s" : "breathe 3.6s ease-in-out"} infinite; transform-origin: 232px 234px; }
  .eye { animation: blink 3.4s 1s infinite; transform-origin: 188px 120px; }
  .bit { animation: fall 3.6s linear infinite; }
  .blower { animation: blow 10s ease-in-out 1s infinite both; transform-origin: 112px 108px; }
  .snore { animation: snooze 3.6s ease-in-out infinite; }
  .guide-star { animation: twinkle 1.6s ease-in-out infinite; transform-origin: 334px 72px; }${o.holiday ? HOLIDAY_MOTION : ""}
  @keyframes hop { 0%, 10%, 100% { transform: none } 2% { transform: scale(1.03, .96) } 5.5% { transform: translateY(-14px) scale(.99, 1.02) } }
  @keyframes breathe { 50% { transform: scale(1.03, 1.04) } }
  @keyframes blink { 0%, 92%, 100% { transform: none } 96% { transform: scaleY(.1) } }
  @keyframes fall { 0% { transform: translateY(-45px); opacity: 0 } 20%, 75% { opacity: 1 } 100% { transform: translateY(60px); opacity: 0 } }
  @keyframes blow { 0%, 12%, 100% { transform: scaleX(.45) } 5.5% { transform: none } }
  @keyframes snooze { 0%, 100% { opacity: 0; transform: translate(6px, 8px) } 35%, 75% { opacity: 1; transform: none } }
  @keyframes twinkle { 50% { transform: scale(1.18) rotate(8deg) } }
</style>`;

/** Still for reduced motion, moving otherwise. */
const markSvg = (key, o, moving) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="54 40 332 210" role="img" aria-label="Czyżyk">
  ${moving ? markMotion(o) : ""}
  ${markBands}${o.holiday ? onMark(o.markBack ?? o.back ?? "") : ""}
    ${moving ? '<g class="idle">' : ""}
    ${markBody}
    <g${headTilt(o.asleep, 212, 142)}>
      ${markHead}
      ${o.hat ? `<g ${TO_MARK}>${o.hat}</g>` : ""}
      <path d="M168 118 L140 126 L168 132 Z" fill="${INK}"/>
      ${
        o.asleep
          ? `<path d="M179 122 C182 129 192 129 195 122" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`
          : `<circle class="eye" cx="188" cy="120" r="5.5" fill="${INK}"/>`
      }
    </g>
    ${o.asleep && moving ? "</g>" : ""}
    ${o.holiday ? onMark(o.front ?? "") : (MARK_EXTRAS[key] ?? "")}
    ${!o.asleep && moving ? "</g>" : ""}
    ${moving ? (MARK_FALLING[key] ?? "") : ""}
  </g>
</svg>
`;

for (const [key, occasion] of Object.entries(OCCASIONS)) {
  write(`mark-${key}.svg`, markSvg(key, occasion, false));
  write(`mark-moving-${key}.svg`, markSvg(key, occasion, true));
  write(`logo-${key}.svg`, loginSvg(occasion));
  write(`start-${key}.svg`, startSvg(occasion));
}
