// Lee tokens.json y escribe los estilos de las demos y el tema de Tailwind. Comprueba el contraste.
//   node docs/identidad/build.mjs           escribe los archivos
//   node docs/identidad/build.mjs --check   no escribe: falla si algo está desfasado, sin contraste o fuera de los tokens
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const at = p => new URL(p, import.meta.url), read = p => readFileSync(at(p), 'utf8'), check = process.argv.includes('--check');
const T = JSON.parse(read('tokens.json')), color = Object.fromEntries(T.color.tokens.map(t => [t.name, t.value.sala])), styles = T.type.groups.flatMap(g => g.styles), errors = [];
const list = k => T[k].tokens, rem = px => `${+(parseFloat(px) / 16).toFixed(4)}rem`;

/* ── Contraste: [texto o marca, fondos, mínimo] ── */
const ROOMS = ['brass', 'indigo', 'teal', 'plum'], DARK = ['bg', 'panel', 'raise'];
const PAIRS = [['ink', DARK, 7], ['soft', DARK, 4.5], ['edge', DARK, 3], ['action', DARK, 3], ['on-color', ['action', 'verdict-ok', 'verdict-no', 'seat-sold', ...ROOMS], 4.5],
  ['on-ink', ['ink', 'warn'], 7], ['on-ink-soft', ['ink'], 4.5], ['verdict-no', ['ink'], 4.5], ['on-ink', ['danger', 'ok'], 4.5],
  ...['ok', 'warn', 'danger'].flatMap(s => [[s, DARK, 4.5], [`${s}-ink`, [`${s}-bg`], 7], [s, [`${s}-bg`], 3]]),
  ['seat-taken', ROOMS.map(r => `${r}-glow`), 3], ...ROOMS.map(r => [`${r}-edge`, [`${r}-glow`, 'panel'], 3])];
const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).reduce((s, c, i) => s + [.2126, .7152, .0722][i] * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4), 0);
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const rows = PAIRS.flatMap(([a, grounds, min]) => grounds.map(b => [a, b, contrast(color[a], color[b]), min]));
for (const [a, b, r, min] of rows) if (r < min) errors.push(`contraste ${a} sobre ${b}: ${r.toFixed(2)}, mínimo ${min}`);

/* ── Estilos de las demos ── */
const css = `/* Generado desde docs/identidad/tokens.json. No se edita a mano. */
:root{
${T.color.tokens.map(t => `  --${t.name}:${t.value.sala};`).join('\n')}
${styles.map(s => `  --text-${s.name}:${s.name === 'display' ? 'clamp(2rem,4.6vw,3rem)' : rem(s.fontSize)};`).join('\n')}
${['spacing', 'radius', 'shadow', 'size', 'motion'].flatMap(list).map(t => `  --${t.name}:${t.value};`).join('\n')}
  --font-sans:${T.type.families.sans};
  --font-mono:${T.type.families.mono};
}
`;

/* ── Tema de Tailwind 4, con los nombres que espera shadcn/ui ── */
const SHADCN = { background: 'bg', foreground: 'ink', card: 'panel', 'card-foreground': 'ink', popover: 'raise', 'popover-foreground': 'ink', primary: 'action', 'primary-foreground': 'on-color', secondary: 'raise', 'secondary-foreground': 'ink', muted: 'raise', 'muted-foreground': 'soft', accent: 'raise', 'accent-foreground': 'ink', destructive: 'danger', border: 'line', input: 'edge', ring: 'ink' };
const theme = `/* Generado desde docs/identidad/tokens.json. No se edita a mano.
   Va en packages/ui, después de @import "tailwindcss". Los colores, tamaños y esquinas de fábrica quedan apagados. */
@theme {
  --color-*: initial;
  --text-*: initial;
  --radius-*: initial;
  --shadow-*: initial;
  --breakpoint-*: initial;
${T.color.tokens.map(t => `  --color-${t.name}: ${t.value.sala};`).join('\n')}

${styles.map(s => `  --text-${s.name}: ${s.name === 'display' ? 'clamp(2rem, 4.6vw, 3rem)' : rem(s.fontSize)};\n  --text-${s.name}--line-height: ${s.lineHeight};\n  --text-${s.name}--font-weight: ${s.fontWeight};${s.letterSpacing ? `\n  --text-${s.name}--letter-spacing: ${s.letterSpacing};` : ''}`).join('\n')}

${list('radius').filter(t => t.name !== 'radius-full').map(t => `  --${t.name}: ${t.value};`).join('\n')}
${list('shadow').map(t => `  --${t.name}: ${t.value};`).join('\n')}
${list('breakpoint').map(t => `  --breakpoint-${t.name}: ${rem(t.value)};`).join('\n')}
  --container-content: ${T.size.tokens.find(t => t.name === 'content').value};
  --font-sans: ${T.type.families.sans};
  --font-mono: ${T.type.families.mono};

  /* Nombres de shadcn/ui */
${Object.entries(SHADCN).map(([k, v]) => `  --color-${k}: var(--color-${v});`).join('\n')}
  --color-black: #000000;
  --color-white: var(--color-on-color);
  --text-xs: var(--text-micro);
  --text-sm: var(--text-control);
  --text-base: var(--text-body);
  --text-lg: var(--text-heading);
  --radius-sm: var(--radius-mark);
  --radius-md: var(--radius-block);
  --radius-lg: var(--radius-block);
  --radius-xl: var(--radius-panel);
  --shadow-xs: none;
  --shadow-sm: none;
  --shadow-md: var(--shadow-float);
  --shadow-lg: var(--shadow-float);
}

:root { ${list('motion').map(t => `--${t.name}: ${t.value};`).join(' ')} }
`;
for (const [file, text] of [['../demo/tokens.css', css], ['theme.css', theme]]) {
  if (!check) writeFileSync(at(file), text);
  else if (read(file) !== text) errors.push(`${file} no coincide con tokens.json: ejecuta build.mjs`);
}

/* ── Valores sueltos en los estilos de las demos ── */
if (check) for (const f of readdirSync(at('../demo')).filter(f => f.endsWith('.css') && f !== 'tokens.css')) read(`../demo/${f}`).split('\n').forEach((l, i) => {
  if (/\/\* suelto:/.test(l)) return;
  const bad = [...l.matchAll(/#[0-9a-f]{3,8}\b(?![^{}]*\{)|(?<![\w-])font-size:\s*[\d.]+px|border-radius:\s*\d+px/gi)].map(m => m[0]).filter(v => !/^#0000$|^#000$/.test(v));
  if (bad.length) errors.push(`${f}:${i + 1} usa ${[...new Set(bad)].join(', ')} en vez de un token`);
});
const tight = rows.map(r => [...r, r[2] / r[3]]).sort((a, b) => a[4] - b[4]).slice(0, 5);
console.log(`${rows.length} pares de color. Los más justos: ${tight.map(([a, b, r, m]) => `${a}/${b} ${r.toFixed(2)} (mín. ${m})`).join(', ')}`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
