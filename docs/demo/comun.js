'use strict';
/* Piezas comunes de las demos. Se carga antes que cada una; no tiene dependencias, salvo el generador de QR si está. */
document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<defs>
<linearGradient id="g-dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2550"/><stop offset=".62" stop-color="#c4607a"/><stop offset="1" stop-color="#f3a765"/></linearGradient>
<linearGradient id="g-river" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b05a78"/><stop offset="1" stop-color="#141a3c"/></linearGradient>
<linearGradient id="g-planet" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb35c"/><stop offset="1" stop-color="#b8322a"/></linearGradient>
<linearGradient id="g-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b2b3f"/><stop offset="1" stop-color="#1c6b78"/></linearGradient>
<linearGradient id="g-beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff2b8" stop-opacity=".95"/><stop offset="1" stop-color="#fff2b8" stop-opacity="0"/></linearGradient>
</defs>
<symbol id="rocker" viewBox="0 0 40 38"><rect x="6" y="2" width="28" height="25" rx="5"/><rect x="1.5" y="4" width="8" height="25" rx="3"/><rect x="30.500" y="4" width="8" height="25" rx="3"/><rect x="7.500" y="25" width="25" height="10" rx="4"/><path d="M8 35h24" stroke="#0006" stroke-width="2"/></symbol>
<symbol id="recliner" viewBox="0 0 40 42"><path d="M13 2h14q5 0 5 5v14H8V7q0-5 5-5z"/><path d="M8 15h24v17H8z"/><rect x="1.500" y="16" width="8" height="20" rx="3"/><rect x="30.500" y="16" width="8" height="20" rx="3"/><rect x="8" y="31" width="24" height="8" rx="3"/><path d="M10 39h20" stroke="#0006" stroke-width="2"/></symbol>
<symbol id="wspace" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17.500"/></symbol>
<symbol id="ico-w" viewBox="0 0 40 40"><circle cx="17" cy="6" r="3" fill="#fff"/><path d="M17 13v11h10l5 9M17 18h8M13 20a9.500 9.500 0 1 0 12 13" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="ico-c" viewBox="0 0 40 40"><circle cx="15" cy="8" r="3" fill="#fff"/><path d="M15 14v11h9l5 8M11 21a9 9 0 1 0 12 12M29 5v10M24 10h10" stroke-linecap="round" stroke-linejoin="round"/></symbol>

<symbol id="po-casa" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice"><rect width="200" height="300" fill="url(#g-dusk)"/><circle cx="138" cy="112" r="30" fill="#ffe0a8"/><path d="M0 158q40-34 86-14t114-22v60H0z" fill="#7b4068"/><path d="M0 176q60-26 110-8t90-10v40H0z" fill="#4a2b55"/><rect y="192" width="200" height="108" fill="url(#g-river)"/><path d="M118 206h42M110 220h58M122 236h34M114 254h50" stroke="#ffe0a8" stroke-width="4" stroke-linecap="round" opacity=".75"/><path d="M26 196V136l34-26 34 26v60z" fill="#1c1430"/><path d="M60 110l34 26v60H74z" fill="#120c22"/><path d="M18 140l42-33 42 33" fill="none" stroke="#2d2147" stroke-width="7" stroke-linejoin="round"/><rect x="42" y="150" width="17" height="21" fill="#ffd277"/><path d="M50.500 150v21M42 160h17" stroke="#1c1430" stroke-width="2"/><path d="M32 196v20M58 196v24M88 196v20" stroke="#120c22" stroke-width="5"/><path d="M42 214h17M44 226h13" stroke="#ffd277" stroke-width="4" stroke-linecap="round" opacity=".8"/></symbol>

<symbol id="po-orbita" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice"><rect width="200" height="300" fill="#180d24"/><g fill="#fff"><circle cx="24" cy="34" r="1.500"/><circle cx="70" cy="18" r="1"/><circle cx="150" cy="40" r="1.500"/><circle cx="182" cy="92" r="1"/><circle cx="36" cy="96" r="1"/><circle cx="112" cy="70" r="1"/><circle cx="14" cy="150" r="1.500"/><circle cx="60" cy="58" r="1"/></g><circle cx="128" cy="196" r="92" fill="url(#g-planet)"/><path d="M42 164q84 34 176-6M37 204q92 40 184 0M54 250q74 28 150-2" fill="none" stroke="#8c2430" stroke-width="9" opacity=".45"/><path d="M128 104a92 92 0 0 1 0 184 120 120 0 0 0 0-184z" fill="#2a0d22" opacity=".45"/><ellipse cx="128" cy="196" rx="146" ry="30" fill="none" stroke="#ffd9a0" stroke-width="5" transform="rotate(-18 128 196)" stroke-dasharray="300 170" stroke-dashoffset="-10"/><path d="M34 126q24-46 78-60" fill="none" stroke="#fff" stroke-width="2" opacity=".55"/><path d="M108 58l20 3-13 15z" fill="#fff"/></symbol>

<symbol id="po-faro" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice"><rect width="200" height="300" fill="url(#g-sea)"/><path d="M64 96L200 34v116z" fill="url(#g-beam)"/><path d="M0 236q30-14 60 0t60 0 80-4v68H0z" fill="#0a3444"/><path d="M8 262l28-54h54l34 54z" fill="#071c26"/><path d="M44 212l8-104h26l8 104z" fill="#f1ece2"/><path d="M65 108h13l8 104H65z" fill="#c9c2b6"/><path d="M50.500 128h29l1.600 20H49zM47 168h36l1.600 20H45.500z" fill="#d6343f"/><rect x="48" y="102" width="34" height="7" rx="2" fill="#0b202b"/><rect x="53" y="84" width="24" height="18" fill="#fff2b8"/><path d="M49 84l16-15 16 15z" fill="#d6343f"/><path d="M0 256q25-12 50 0t50 0 50 0 50 0v44H0z" fill="#1c6b78"/><path d="M0 276q25-12 50 0t50 0 50 0 50 0v24H0z" fill="#0f4a57"/></symbol>

<symbol id="po-carnaval" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice"><rect width="200" height="300" fill="#0f8f8a"/><path d="M0 0h200v110L0 190z" fill="#f2b632"/><path d="M56 128C18 116 8 74 28 40c4 34 22 48 52 56zM144 128c38-12 48-54 28-88-4 34-22 48-52 56z" fill="#f8f1e2"/><path d="M144 128c38-12 48-54 28-88 2 40-12 60-42 72z" fill="#d8cdb8"/><path d="M46 124q54-46 108 0c8 58-14 110-54 128-40-18-62-70-54-128z" fill="#d3223d"/><path d="M100 102q32 0 54 22c8 58-14 110-54 128z" fill="#a5152f"/><path d="M60 144l32 12-6 16q-22 2-26-28zM140 144l-32 12 6 16q22 2 26-28z" fill="#ffe9a8"/><circle cx="78" cy="160" r="5" fill="#1b0a10"/><circle cx="122" cy="160" r="5" fill="#1b0a10"/><path d="M90 186l10-24 10 24z" fill="#f2b632"/><path d="M66 200q34 20 68 0-6 34-34 38-28-4-34-38z" fill="#1b0a10"/><path d="M72 205l8 14 6-10 7 13 7-12 7 12 7-13 6 10 8-14" fill="#fff"/><g fill="#fff"><rect x="24" y="222" width="9" height="9" transform="rotate(20 28 226)"/><rect x="168" y="190" width="9" height="9" transform="rotate(35 172 194)"/><rect x="160" y="252" width="9" height="9"/></g><g fill="#f2b632"><circle cx="34" cy="262" r="5"/><circle cx="178" cy="228" r="5"/><circle cx="22" cy="200" r="4"/></g></symbol>
</svg>`);

const $ = (s, r = document) => r.querySelector(s);
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const use = id => `<svg viewBox="${id === 'recliner' ? '0 0 40 42' : id === 'rocker' ? '0 0 40 38' : '0 0 40 40'}" aria-hidden="true"><use href="#${id}"/></svg>`;
const money = n => 'RD$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const rnd = seed => () => (seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9 | 0, ((seed ^ (seed >>> 13)) >>> 0) / 4294967296);
const hash = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
const code = (n, abc) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => abc[b % abc.length]).join('');
const byNumber = (a, b) => a.localeCompare(b, 'es', { numeric: true });
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a.at(-1);
const icon = { back: '<path d="M15 5l-7 7 7 7"/>', big: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>', small: '<path d="M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7"/>' };
const ico = (k, a, label) => `<button class="ic" data-a="${a}" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true">${icon[k]}</svg></button>`;

/* ───────── Salas: de texto a butacas ───────── */
const TYPE = { S: 'Standard', P: 'Preferred', V: 'Vip', W: 'WheelchairSpace', C: 'Companion' };
const ES = { Standard: 'estándar', Preferred: 'preferente', Vip: 'reclinable', WheelchairSpace: 'espacio para silla de ruedas', Companion: 'acompañante' };
const ROOMS = [
  { name: 'Sala 1', about: 'grande', theme: 'brass', style: 'rocker', styleName: 'Butaca mecedora', numbering: 'RightToLeft', spacing: 'Even', plan:
`A SSSS.SSSSSSSSS.SSSS
B SSSS.SSSSSSSSS.SSS.
C SSSS.SSSSSSSSS.SSSS
D SSSS.SSSSSSSSS.SSSS
E SSSS.SSSSSSSSS.SSSS
F SSSS.SSSSSSSSS.SSSS
G .SCW.SSSSSSSSS.SSSS
H SS...SSSSSSSSS.SSSS
J .SSS.SSSSSSSSS.SSS.
K SSSS.SSSSSSSSS.SSSS
L SSSS.SSSSSSSSS.SSSS
M SSSS.SSSSSSSSS.SSSS
N SSSS.SSSSSSSSS.SSSS
P .....SSSSSSSSS.SSSS
Q ......CW..CWWC.SSS.
R ...............WCS.` },
  { name: 'Sala 2', about: 'reclinables', theme: 'indigo', style: 'recliner', styleName: 'Reclinable', numbering: 'RightToLeft', spacing: 'Pairs', plan:
`A VVVVVVVVVV
B VVVVVVVVVV
C VVVVVVVVVV
D VVVVVVVVVV
E VVVVVVVVVV
F .CCWWCCWWC` },
  { name: 'Sala 3', about: 'gran formato', theme: 'teal', style: 'rocker', styleName: 'Butaca mecedora', numbering: 'LeftToRight', spacing: 'Even', plan:
`A .....SSSSSSSSSSSSSS.....
B .SSS.SSSSSSSSSSSSSS.SSS.
C SSSS.SSSSSSSSSSSSSS.SSSS
D SSSS.SSSSSSSSSSSSSS.SSSS
E SSSS.SSPPPPPPPPPPSS.SSSS
F SSSS.SSPPPPPPPPPPSS.SSSS
G SSSS.SSPPPPPPPPPPSS.SSSS
H SSSS.SSPPPPPPPPPPSS.SSSS
J SSSS.SSSSSSSSSSSSSS.SSSS
K SSSS.SSSSSSSSSSSSSS.SSSS
L SSSS.CWWCSSSSSSCWWC.SSSS
M .....SSSSSSSSSSSSSS.....` },
  { name: 'Sala 4', about: 'VIP', theme: 'plum', style: 'recliner', styleName: 'Reclinable', numbering: 'LeftToRight', spacing: 'Even', plan:
`A VV.VV.VV
B VV.VV.VV
C VV.VV.VV
D CW.VV.WC` },
];

/** El número de una butaca sale de su columna, no de contar las que hay en la fila. */
function parsePlan(text, { numbering, spacing }) {
  const errors = [], rows = [];
  text.split('\n').forEach((raw, i) => {
    if (!raw.trim()) return;
    const m = raw.toUpperCase().match(/^\s*([A-Z]{1,3})\s+([SPVWC.]+)\s*$/);
    if (!m) return errors.push(`Línea ${i + 1}: escribe la letra de la fila, un espacio y las butacas con S, P, V, W, C o punto.`);
    if (rows.some(r => r.label === m[1])) return errors.push(`La fila ${m[1]} está repetida (SeatLayout.DuplicateSeat).`);
    rows.push({ label: m[1], cells: m[2] });
  });
  const columns = Math.max(0, ...rows.map(r => r.cells.length));
  const busy = Array.from({ length: columns }, (_, x) => rows.some(r => (r.cells[x] ?? '.') !== '.'));
  const number = [];
  let n = 0;
  for (let k = 0; k < columns; k++) { const x = numbering === 'RightToLeft' ? columns - 1 - k : k; if (busy[x]) number[x] = ++n; }
  const seats = [];
  rows.forEach((r, y) => [...r.cells].forEach((ch, x) => ch !== '.' && seats.push({
    seatId: r.label + number[x], label: r.label + number[x], rowLabel: r.label, number: number[x], gridX: x, gridY: y, seatType: TYPE[ch], pairedSeatId: null })));
  const at = new Map(seats.map(s => [`${s.gridX},${s.gridY}`, s]));
  for (const w of seats.filter(s => s.seatType === 'WheelchairSpace')) {
    const c = [-1, 1].map(d => at.get(`${w.gridX + d},${w.gridY}`)).find(s => s?.seatType === 'Companion' && !s.pairedSeatId);
    if (c) { c.pairedSeatId = w.seatId; w.pairedSeatId = c.seatId; }
    else errors.push(`${w.label} no tiene una butaca de acompañante al lado (SeatLayout.WheelchairWithoutCompanion).`);
  }
  if (!seats.length) errors.push('La sala no tiene ninguna butaca (SeatLayout.Empty).');
  return { columns, rows: rows.length, rowLabels: rows.map(r => r.label), seats, errors, spacing, aisles: busy.flatMap((b, x) => b ? [] : [x]), byId: new Map(seats.map(s => [s.seatId, s])) };
}
for (const r of ROOMS) r.layout = parsePlan(r.plan, r);

/* ───────── Mapa: el mismo componente para cliente, personal y editor ───────── */
class SeatMap {
  constructor(el, room, layout, { onTap, label, always = false }) {
    Object.assign(this, { el, room, layout, always });
    el.classList.add('sm'); el.classList.toggle('rc', room.style === 'recliner');
    const W = 600;
    el.innerHTML = `<div class="fit"><svg class="scr" viewBox="0 0 ${W} 62" role="img" aria-label="La pantalla está arriba"><path d="M10 40Q${W / 2} -12 ${W - 10} 40"/><text x="${W / 2}" y="44">PANTALLA</text></svg><div class="gr" role="group" aria-label="${esc(label)}. Usa las flechas para moverte." style="--f0:var(--f);grid-template-columns:repeat(${layout.columns + 1},var(--c))"></div></div>`;
    this.grid = $('.gr', el);
    this.btn = new Map();
    const html = layout.rowLabels.map((r, y) => `<span class="rl" aria-hidden="true" style="grid-area:${y + 1}/1">${esc(r)}</span>`);
    for (const s of layout.seats) {
      const side = layout.spacing === 'Pairs' && !/W|C/.test(s.seatType[0]) ? (s.gridX % 2 ? ' r' : ' l') : '';
      const inner = s.seatType === 'WheelchairSpace' ? use('wspace') + `<span class="wc">${use('ico-w')}</span>`
        : use(room.style) + (s.seatType === 'Companion' ? `<span class="wc">${use('ico-c')}</span>` : `<span>${esc(s.label)}</span>`);
      html.push(`<button type="button" class="s ${s.seatType[0]}${side}" data-id="${esc(s.seatId)}" tabindex="-1" style="grid-area:${s.gridY + 1}/${s.gridX + 2}">${inner}</button>`);
    }
    this.grid.innerHTML = html.join('');
    this.grid.querySelectorAll('.s').forEach(b => this.btn.set(b.dataset.id, b));
    this.focusId = layout.seats[Math.floor(layout.seats.length / 2)]?.seatId;
    if (this.focusId) this.btn.get(this.focusId).tabIndex = 0;
    this.grid.onclick = e => {
      const b = e.target.closest('.s');
      if (!b) return this.small && this.zoom(true, e);
      if (this.small && e.detail) return this.zoom(true, e, b);          // con el dedo, primero acerca
      this.focus(b.dataset.id, false); onTap(layout.byId.get(b.dataset.id));
    };
    this.grid.onkeydown = e => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      const c = layout.byId.get(this.focusId);
      const best = layout.seats.filter(s => d[0] ? s.gridY === c.gridY && (s.gridX - c.gridX) * d[0] > 0 : (s.gridY - c.gridY) * d[1] > 0)
        .sort((a, b) => Math.abs(a.gridY - c.gridY) - Math.abs(b.gridY - c.gridY) || Math.abs(a.gridX - c.gridX) - Math.abs(b.gridX - c.gridX))[0];
      if (best) this.focus(best.seatId, true);
    };
    this.big = false;
    this.ro = new ResizeObserver(() => this.size());
    this.ro.observe(el);
    this.size();
  }
  focus(id, move) { this.btn.get(this.focusId).tabIndex = -1; this.focusId = id; const b = this.btn.get(id); b.tabIndex = 0; if (move) b.focus(); }
  size() {
    const w = this.el.clientWidth; if (!w) return;
    const fit = Math.min(44, (w - 10) / (this.layout.columns + 1));
    this.small = !this.always && !this.big && fit < 24;                  // 24 px: mínimo táctil de WCAG 2.5.8
    this.canZoom = !this.always && fit < 24;
    this.el.style.setProperty('--c', (this.big ? 40 : this.always && w > 560 ? Math.max(30, fit) : fit).toFixed(2) + 'px');
    this.el.classList.toggle('big', this.big || this.always && w > 560 || fit >= 24);
    this.el.classList.toggle('pan', this.el.scrollWidth > this.el.clientWidth + 2);
    this.onsize?.();
  }
  zoom(on, e, b) {
    const r = this.grid.getBoundingClientRect(), fx = e ? (e.clientX - r.left) / r.width : .5, fy = e ? (e.clientY - r.top) / r.height : .5;
    this.big = on; this.size();
    if (on) { const g = this.grid; this.el.scrollTo(g.offsetLeft + fx * g.scrollWidth - this.el.clientWidth / 2, g.offsetTop + fy * g.scrollHeight - this.el.clientHeight / 2); }
    if (b) this.focus(b.dataset.id, false);
  }
  paint(state) {                                                         // state(seat) → { cls, text, pressed, off }
    for (const s of this.layout.seats) {
      const b = this.btn.get(s.seatId), v = state(s), key = v.cls + v.text;
      if (b._k === key) continue;
      b._k = key;
      b.classList.remove('on', 'x', 'sold', 'held', 'blk', 'in', 'rev');
      if (v.cls) b.classList.add(v.cls);
      b.setAttribute('aria-label', `Fila ${s.rowLabel}, ${s.seatType === 'WheelchairSpace' ? 'lugar' : 'butaca'} ${s.number}, ${ES[s.seatType]}, ${v.text}`);
      if (v.pressed == null) b.removeAttribute('aria-pressed'); else b.setAttribute('aria-pressed', v.pressed);
      if (v.off) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
    }
  }
  destroy() { this.ro.disconnect(); }
}

/* ───────── Películas y días ───────── */
const FILMS = [
  { id: 'casa', art: 'po-casa', title: 'La casa del río', runtime: 118, info: '118 min · +12 · Drama', shows: [['16:00', 0, '2D doblada'], ['18:40', 0, '2D doblada'], ['20:10', 1, '2D subtitulada']] },
  { id: 'orbita', art: 'po-orbita', title: 'Órbita', runtime: 141, info: '141 min · +15 · Acción', shows: [['17:00', 2, 'IMAX doblada'], ['20:30', 2, 'IMAX subtitulada'], ['22:45', 1, '2D doblada']] },
  { id: 'faro', art: 'po-faro', title: 'El último faro', runtime: 96, info: '96 min · Todo público · Aventura', shows: [['15:20', 1, '2D doblada'], ['20:30', 3, '2D subtitulada']] },
  { id: 'carnaval', art: 'po-carnaval', title: 'Carnaval', runtime: 104, info: '104 min · +12 · Comedia', shows: [['18:00', 3, '2D en español'], ['21:50', 0, '2D en español']] },
];
const today = new Date();
const DAYS = [1, 2, 3, 4].map(d => new Date(today.getFullYear(), today.getMonth(), today.getDate() + d));
const dayName = d => new Intl.DateTimeFormat('es-DO', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
const shortDay = d => new Intl.DateTimeFormat('es-DO', { weekday: 'short', day: 'numeric', month: 'short' }).format(d).replaceAll('.', '');

/** Hora para el público, como se dice en República Dominicana: '18:40' → '6:40 p. m.'. El personal la ve en 24 horas. */
const h12 = t => new Intl.DateTimeFormat('es-DO', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(`1970-01-01T${t}Z`));

/* ───────── Vista «por dentro»: un diagrama de secuencia que se dibuja solo ───────── */
class Trace {
  /** lanes: [[id, 'Rótulo'], …]. extra: HTML que se queda fijo debajo de los mensajes. */
  constructor(el, lanes, { extra = '', onStep } = {}) {
    this.lanes = lanes.map(l => l[0]); this.onStep = onStep; this.el = el; this.pace = 260;
    el.classList.add('box', 'trace'); el.style.setProperty('--n', lanes.length);
    el.innerHTML = `<div class="lanes">${lanes.map(l => `<span>${l[1]}</span>`).join('')}</div><p class="act" aria-live="polite"></p><ol class="steps" tabindex="0" aria-label="Mensajes de la última acción"></ol>${extra}`;
    this.act = $('.act', el); this.ol = $('.steps', el);
  }
  start(title) { this.title = title; this.act.textContent = title; this.ol.innerHTML = ''; }
  step(from, to, text, src, o = {}) {
    const n = this.lanes.length, at = id => (this.lanes.indexOf(id) + .5) * 100 / n, a = at(from), b = at(to), li = document.createElement('li');
    li.className = 'st' + (o.bad ? ' bad' : '') + (o.push ? ' rt' : '');
    const arrow = a === b ? `<i class="sf" style="left:${a}%"></i>` : `<i class="${b > a ? 'rt' : 'lt'}${o.reply || o.push ? ' rp' : ''}" style="left:${Math.min(a, b)}%;width:${Math.abs(a - b)}%"></i>`;
    li.innerHTML = `<button type="button" ${src ? `aria-expanded="${!!o.open}"` : 'disabled'}><span>${esc(text)}</span>${src ? ' <span><em></em></span>' : ''}</button><div class="trk">${arrow}</div>${src ? `<pre ${o.open ? '' : 'hidden'}>${esc(src)}</pre>` : ''}`;
    if (src) {
      const em = $('em', li), pre = $('pre', li);
      em.textContent = o.open ? 'Ocultar' : 'Ver';
      $('button', li).onclick = e => { pre.hidden = !pre.hidden; em.textContent = pre.hidden ? 'Ver' : 'Ocultar'; e.currentTarget.setAttribute('aria-expanded', !pre.hidden); };
    }
    this.ol.append(li); this.ol.scrollTop = this.ol.scrollHeight;
    this.onStep?.(this.title, text);
    return sleep(o.fast ? 0 : this.pace);
  }
}
const json = o => JSON.stringify(o, null, 2);

function qrSvg(text, seat) {
  if (typeof qrcode !== 'function') return '<p>No se pudo dibujar el QR. Sirve el código:</p>';
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 2} ${y + 2}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 4} ${n + 4}" role="img" aria-label="Código QR de ${seat}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 4}v${n + 4}H0z"/><path fill="#000" d="${d}"/></svg>`;
}


const say = t => { $('#say').textContent = ''; setTimeout(() => $('#say').textContent = t, 40); };


function tabs(box, attr, on) {
  box.onclick = e => { const b = e.target.closest('button'); if (!b) return; [...box.children].forEach(x => { x.setAttribute('aria-selected', x === b); x.tabIndex = x === b ? 0 : -1; }); on(b.dataset[attr]); };
  box.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const a = [...box.children].filter(x => x.offsetParent), i = a.indexOf(document.activeElement); const b = a[(i + d + a.length) % a.length]; b.focus(); b.click(); };
}

/* ───────── Tarifas: el motor de 03 §4.4. Función pura: reglas + contexto → precio y explicación ───────── */
const PARTS = { Matiné: ['05:00', '17:00'], Noche: ['17:00', '05:00'] };
const TICKET = { ADULT: 'Adulto', CHILD: 'Niño', SENIOR: 'Adulto mayor', COMPANION: 'Acompañante' };
const COND = ['ticket', 'format', 'seat', 'days', 'part'];
const R = (id, kind, amount, cond, prio = 0) => ({ id, kind, amount, prio, ticket: null, format: null, seat: null, days: null, part: null, ...cond });
const PRICING = {
  version: 4, fee: 20,
  rules: [
    R('r1', 'BasePrice', 180, { ticket: 'ADULT', format: '2D' }), R('r2', 'BasePrice', 140, { ticket: 'CHILD', format: '2D' }),
    R('r3', 'BasePrice', 140, { ticket: 'SENIOR', format: '2D' }), R('r4', 'BasePrice', 140, { ticket: 'COMPANION', format: '2D' }),
    R('r5', 'BasePrice', 140, { ticket: 'ADULT', format: '2D', days: [3] }),
    R('r6', 'BasePrice', 260, { ticket: 'ADULT', format: 'IMAX' }), R('r7', 'BasePrice', 210, { ticket: 'CHILD', format: 'IMAX' }),
    R('r8', 'BasePrice', 210, { ticket: 'SENIOR', format: 'IMAX' }), R('r9', 'BasePrice', 210, { ticket: 'COMPANION', format: 'IMAX' }),
    R('r10', 'Surcharge', 40, { seat: 'Preferred' }), R('r11', 'Surcharge', 80, { seat: 'Vip' }), R('r12', 'Surcharge', 100, { seat: 'Vip', ticket: 'ADULT' }),
  ],
  part: t => Object.keys(PARTS).find(k => { const [a, b] = PARTS[k]; return a < b ? t >= a && t < b : t >= a || t < b; }),
  spec: r => COND.filter(k => r[k] != null).length,
  match: (r, c) => COND.every(k => r[k] == null || (k === 'days' ? r.days.includes(c.day) : r[k] === c[k])),
  rank(kind, c, rules) { return rules.filter(r => r.kind === kind && this.match(r, c)).sort((a, b) => this.spec(b) - this.spec(a) || b.prio - a.prio); },
  line(c, rules = this.rules) {
    const bases = this.rank('BasePrice', c, rules), base = bases[0], extras = this.rank('Surcharge', c, rules), closed = !!base?.seat, extra = closed ? null : extras[0];
    return { ctx: c, bases, extras, base, extra, closed, price: base ? base.amount + (extra?.amount ?? 0) : null };
  },
  /** Pares que podrían ganar a la vez: misma especificidad, misma prioridad y condiciones compatibles (RN-PRC-004). */
  clashes(rules) {
    const fits = (a, b) => COND.every(k => a[k] == null || b[k] == null || (k === 'days' ? a.days.some(d => b.days.includes(d)) : a[k] === b[k]));
    return rules.flatMap((a, i) => rules.slice(i + 1).filter(b => a.kind === b.kind && this.spec(a) === this.spec(b) && a.prio === b.prio && fits(a, b)).map(b => [a, b]));
  },
};
const cents = n => Math.round((n + Number.EPSILON) * 100) / 100;
const itbis = n => cents(n - cents(n / 1.18));                             // incluido en el precio, línea a línea (01 Anexo B)
/** Contexto de una función: el día es el operativo; una función de las 00:15 cuenta como la noche anterior (RN-SHW-011). */
const priceCtx = (day, time, format) => ({ format: format.split(' ')[0], day: day.getDay() || 7, part: PRICING.part(time) });

/* ───────── Lo vendido de antemano en cada función, siempre igual ───────── */
function seedSold(id) {
  const [, f, i] = id.split('|'), show = FILMS.find(x => x.id === f).shows[i], r = show[1], out = new Set();
  if (show.fresh) return out;                                              // función nueva o sin ventas
  if (r === 1) return new Set(['D6', 'D5', 'D2', 'D1', 'E6', 'E5', 'F7', 'F6', 'F3', 'F2']);
  const next = rnd(hash(id)), all = ROOMS[r].layout.seats.filter(x => !/W|C/.test(x.seatType[0]));
  for (let k = 0; k < all.length / 11; k++) { const at = Math.floor(next() * all.length), n = 2 + Math.floor(next() * 3); for (let j = at; j < at + n && all[j]; j++) if (all[j].rowLabel === all[at].rowLabel && !(id === '0|casa|1' && /^[GH](5|6|7|8|9|10|11)$/.test(all[j].seatId))) out.add(all[j].seatId); }
  return out;
}
FILMS.find(f => f.id === 'carnaval').shows[1].fresh = true;
