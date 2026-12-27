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

// --- Occasions ------------------------------------------------------------------------------

const OCCASIONS = {
  everyday: { label: "Czyżyk", motion: "hop" },
  santa: { label: "Czyżyk w czapce Mikołaja", hat: santaHat, startBack: snow, motion: "hop" },
  "new-years-eve": { label: "Czyżyk świętuje Nowy Rok", hat: partyHat, back: confetti, front: blower, motion: "hop" },
  sleeping: { label: "Śpiący czyżyk", hat: nightcap, front: snore, asleep: true, motion: "breathe" },
  crown: { label: "Czyżyk w koronie", hat: crown, back: bethlehemStar, motion: "hop" },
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
  .guide-star { animation: twinkle 1.6s ease-in-out infinite; transform-origin: 326px 50px; }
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
  .guide-star { animation: twinkle 1.6s ease-in-out infinite; transform-origin: 334px 72px; }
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
  ${markBands}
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
    ${MARK_EXTRAS[key] ?? ""}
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
