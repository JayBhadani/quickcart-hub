// Generates simple illustrated pack shots (no brand logos) for demo products.
// Run: node scripts/make-images.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function wrap(text, max) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > max) {
      if (line) lines.push(line);
      line = w;
    } else line = (line + " " + w).trim();
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

const shapes = {
  pouch: (c) => `<path d="M70 40 h100 l10 20 v120 q0 14 -14 14 h-92 q-14 0 -14 -14 v-120 z" fill="${c}"/><rect x="70" y="40" width="100" height="10" fill="#0002"/>`,
  bottle: (c) => `<rect x="105" y="22" width="30" height="22" rx="4" fill="#0003"/><path d="M98 44 h44 q8 14 18 24 v112 q0 14 -14 14 h-52 q-14 0 -14 -14 v-112 q10 -10 18 -24z" fill="${c}"/>`,
  box: (c) => `<path d="M60 60 l30 -22 h90 v140 q0 12 -12 12 h-96 q-12 0 -12 -12z" fill="${c}"/><path d="M60 60 l30 -22 h90 l-30 22z" fill="#fff4"/>`,
  jar: (c) => `<rect x="80" y="36" width="80" height="22" rx="6" fill="#0004"/><rect x="70" y="56" width="100" height="134" rx="18" fill="${c}"/>`,
  bag: (c) => `<path d="M60 70 h120 l-8 116 q-1 10 -11 10 h-82 q-10 0 -11 -10z" fill="${c}"/><path d="M95 70 q0 -36 25 -36 q25 0 25 36" stroke="${c}" stroke-width="8" fill="none"/>`,
  tube: (c) => `<path d="M50 110 l140 -40 v60 l-140 40z" fill="${c}"/><rect x="186" y="84" width="16" height="32" rx="4" fill="#0004"/>`,
  can: (c) => `<rect x="85" y="30" width="70" height="160" rx="14" fill="${c}"/><rect x="85" y="30" width="70" height="14" rx="7" fill="#0003"/>`,
  produce: (c) => `<ellipse cx="120" cy="120" rx="62" ry="58" fill="${c}"/><path d="M120 64 q8 -22 26 -24" stroke="#3f7a2a" stroke-width="7" fill="none" stroke-linecap="round"/>`,
};

function svg({ kind, color, bg, brand, name, qty }) {
  const lines = wrap(name, 16);
  const text = lines
    .map((l, i) => `<text x="120" y="${130 + i * 15}" text-anchor="middle" font-size="12.5" font-weight="600" fill="#1f2937">${esc(l)}</text>`)
    .join("");
  const label =
    kind === "produce"
      ? `<rect x="58" y="196" width="124" height="28" rx="14" fill="#fff"/><text x="120" y="215" text-anchor="middle" font-size="13" font-weight="700" fill="#1f2937">${esc(qty)}</text>`
      : `<rect x="70" y="${92}" width="100" height="${lines.length * 15 + 48}" rx="10" fill="#fffffff0"/>
         <text x="120" y="112" text-anchor="middle" font-size="11" font-weight="800" letter-spacing="1" fill="${color}">${esc(brand.toUpperCase())}</text>
         ${text}
         <text x="120" y="${136 + lines.length * 15}" text-anchor="middle" font-size="11" fill="#6b7280">${esc(qty)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" role="img" aria-label="${esc(name)}">
  <rect width="240" height="240" rx="24" fill="${bg}"/>
  <ellipse cx="120" cy="204" rx="70" ry="8" fill="#0000000f"/>
  ${shapes[kind](color)}
  ${label}
</svg>`;
}

const COMPARE = {
  "amul-taaza-toned-milk-500ml": ["pouch", "#2563eb", "#e0edff"],
  "tata-salt-1kg": ["pouch", "#1d4ed8", "#e6f0ff"],
  "aashirvaad-atta-5kg": ["bag", "#c2410c", "#fff1e6"],
  "fortune-sunflower-oil-1l": ["bottle", "#ca8a04", "#fff8db"],
  "maggi-masala-noodles-70g": ["box", "#eab308", "#fffbe0"],
  "amul-butter-100g": ["box", "#facc15", "#fff9dc"],
  "britannia-white-bread-400g": ["bag", "#dc2626", "#ffecec"],
  "parle-g-biscuits-250g": ["box", "#f59e0b", "#fff5e0"],
  "tata-tea-premium-500g": ["box", "#b91c1c", "#fdecec"],
  "coca-cola-750ml": ["bottle", "#dc2626", "#ffe9e9"],
  "lays-classic-salted-52g": ["pouch", "#facc15", "#fff9db"],
  "surf-excel-easy-wash-1kg": ["bag", "#2563eb", "#e5efff"],
  "colgate-strong-teeth-200g": ["tube", "#dc2626", "#ffeaea"],
  "dettol-handwash-200ml": ["bottle", "#15803d", "#e7f7ec"],
  "onion-1kg": ["produce", "#b4536b", "#fbecef"],
  "banana-robusta-6pc": ["produce", "#facc15", "#fdf8dc"],
};

const prices = JSON.parse(readFileSync(join(root, "data/prices.json"), "utf8"));
mkdirSync(join(root, "public/img/compare"), { recursive: true });
for (const p of prices.products) {
  const [kind, color, bg] = COMPARE[p.slug] ?? ["box", "#4b5563", "#f3f4f6"];
  const name = p.name.replace(new RegExp(`^${p.brand}\\s*`, "i"), "");
  writeFileSync(join(root, `public/img/compare/${p.slug}.svg`), svg({ kind, color, bg, brand: p.brand, name, qty: p.quantity }));
}

const SHOP = [
  ["basmati-rice", "bag", "#16a34a", "#e9f8ee", "FreshMart", "Organic Basmati Rice", "1 kg"],
  ["groundnut-oil", "bottle", "#ca8a04", "#fff8db", "FreshMart", "Cold Pressed Groundnut Oil", "1 L"],
  ["cow-ghee", "jar", "#f59e0b", "#fff6e0", "FreshMart", "Desi Cow Ghee", "500 ml"],
  ["multigrain-atta", "bag", "#a16207", "#fbf3e2", "FreshMart", "Multigrain Atta", "5 kg"],
  ["mango-pickle", "jar", "#ea580c", "#fff0e5", "FreshMart", "Kesar Mango Pickle", "500 g"],
  ["jaggery", "pouch", "#92400e", "#f9efe3", "FreshMart", "Jaggery Powder", "1 kg"],
  ["steel-bottle", "can", "#64748b", "#eef2f6", "Daily Needs", "Steel Water Bottle", "1 L"],
  ["kitchen-towels", "box", "#0d9488", "#e3f6f4", "Daily Needs", "Cotton Kitchen Towels", "Set of 3"],
  ["neem-soap", "box", "#16a34a", "#e8f7ec", "Daily Needs", "Herbal Neem Soap", "Pack of 4"],
  ["bamboo-brush", "box", "#65a30d", "#eff7e2", "Daily Needs", "Bamboo Toothbrush", "Pack of 2"],
  ["copper-tumbler", "can", "#c2410c", "#fdeee4", "Daily Needs", "Copper Tumbler", "300 ml"],
  ["placeholder", "box", "#6366f1", "#eef0ff", "QuickCart", "New Product", ""],
];
mkdirSync(join(root, "public/img/shop"), { recursive: true });
for (const [file, kind, color, bg, brand, name, qty] of SHOP) {
  writeFileSync(join(root, `public/img/shop/${file}.svg`), svg({ kind, color, bg, brand, name, qty }));
}
console.log("images written");
