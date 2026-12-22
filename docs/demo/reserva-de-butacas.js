{
'use strict';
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
      b.classList.remove('on', 'x', 'sold', 'held', 'blk');
      if (v.cls) b.classList.add(v.cls);
      b.setAttribute('aria-label', `Fila ${s.rowLabel}, ${s.seatType === 'WheelchairSpace' ? 'lugar' : 'butaca'} ${s.number}, ${ES[s.seatType]}, ${v.text}`);
      if (v.pressed == null) b.removeAttribute('aria-pressed'); else b.setAttribute('aria-pressed', v.pressed);
      if (v.off) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
    }
  }
  destroy() { this.ro.disconnect(); }
}

/* ───────── Películas, funciones y precios ───────── */
const FILMS = [
  { id: 'casa', art: 'po-casa', title: 'La casa del río', info: '118 min · +12 · Drama', shows: [['16:10', 0, '2D doblada'], ['18:40', 0, '2D doblada'], ['20:10', 1, '2D subtitulada']] },
  { id: 'orbita', art: 'po-orbita', title: 'Órbita', info: '141 min · +15 · Acción', shows: [['17:00', 2, 'IMAX doblada'], ['20:30', 2, 'IMAX subtitulada'], ['22:45', 1, '2D doblada']] },
  { id: 'faro', art: 'po-faro', title: 'El último faro', info: '96 min · Todo público · Aventura', shows: [['15:20', 1, '2D doblada'], ['19:00', 3, '2D subtitulada']] },
  { id: 'carnaval', art: 'po-carnaval', title: 'Carnaval', info: '104 min · +12 · Comedia', shows: [['18:00', 3, '2D en español'], ['21:50', 0, '2D en español']] },
];
const TICKETS = { ADULT: 'Adulto', CHILD: 'Niño (≤ 11)', SENIOR: 'Adulto mayor', COMPANION: 'Acompañante' };
const PRICE = { Standard: [180, 140], Preferred: [230, 180], Vip: [280, 220], WheelchairSpace: [180, 140], Companion: [180, 140] };
const priceOf = (seat, t) => PRICE[seat.seatType][t === 'ADULT' ? 0 : 1];
const FEE = 20, HOLD = 8 * 60e3, PAY = 10 * 60e3, MAX = 10;
const today = new Date();
const DAYS = [1, 2, 3, 4].map(d => new Date(today.getFullYear(), today.getMonth(), today.getDate() + d));
const dayName = d => new Intl.DateTimeFormat('es-DO', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
const shortDay = d => new Intl.DateTimeFormat('es-DO', { weekday: 'short', day: 'numeric', month: 'short' }).format(d).replaceAll('.', '');
const MAIN = '0|casa|1';

/* ───────── Registro de lo que pasa por dentro ───────── */
const LANE = { me: 0, ot: 1, api: 2, db: 3, bank: 4 };
const trace = {
  start(title) { this.title = title; $('#act').textContent = title; $('#steps').innerHTML = ''; },
  step(from, to, text, src, o = {}) {
    const a = LANE[from] * 20 + 10, b = LANE[to] * 20 + 10, li = document.createElement('li');
    li.className = 'st' + (o.bad ? ' bad' : '') + (o.push ? ' rt' : '');
    const arrow = a === b ? `<i class="sf" style="left:${a}%"></i>` : `<i class="${b > a ? 'rt' : 'lt'}${o.reply || o.push ? ' rp' : ''}" style="left:${Math.min(a, b)}%;width:${Math.abs(a - b)}%"></i>`;
    li.innerHTML = `<button type="button" ${src ? `aria-expanded="${!!o.open}"` : 'disabled'}><span>${esc(text)}</span>${src ? ' <span><em></em></span>' : ''}</button><div class="trk">${arrow}</div>${src ? `<pre ${o.open ? '' : 'hidden'}>${esc(src)}</pre>` : ''}`;
    const em = $('em', li), pre = $('pre', li);
    if (src) { em.textContent = o.open ? 'Ocultar' : 'Ver'; $('button', li).onclick = e => { pre.hidden = !pre.hidden; em.textContent = pre.hidden ? 'Ver' : 'Ocultar'; e.currentTarget.setAttribute('aria-expanded', !pre.hidden); }; }
    const ol = $('#steps'); ol.append(li); ol.scrollTop = ol.scrollHeight;
    document.querySelectorAll('[data-goin]').forEach(x => x.innerHTML = `<b>${esc(this.title)}.</b> ${esc(text)} <u>Ver por dentro</u>`);
    return sleep(o.fast ? 0 : 260);
  },
};
const json = o => JSON.stringify(o, null, 2);

/* ───────── Servidor simulado: mismas reglas que 03 §4.5 ───────── */
const server = {
  skew: 0, shows: new Map(), bookings: new Map(), clients: [],
  now() { return Date.now() + this.skew; },
  show(id) {
    if (this.shows.has(id)) return this.shows.get(id);
    const [d, f, i] = id.split('|'), film = FILMS.find(x => x.id === f), [time, r, format] = film.shows[i], room = ROOMS[r];
    const s = { id, film, time, format, room, layout: room.layout, day: DAYS[d], version: 41, alloc: new Map(), queue: Promise.resolve(), waiting: 0 };
    const sell = x => s.alloc.set(x, { status: 'Sold', seed: true });
    if (r === 1) ['D6', 'D5', 'D2', 'D1', 'E6', 'E5', 'F7', 'F6', 'F3', 'F2'].forEach(sell);     // ocupación de la segunda referencia
    else {
      const next = rnd(hash(id)), all = room.layout.seats.filter(x => !/W|C/.test(x.seatType[0]));
      for (let k = 0; k < all.length / 11; k++) { const at = Math.floor(next() * all.length), n = 2 + Math.floor(next() * 3); for (let j = at; j < at + n && all[j]; j++) if (all[j].rowLabel === all[at].rowLabel && !(id === MAIN && /^[GH](5|6|7|8|9|10|11)$/.test(all[j].seatId))) sell(all[j].seatId); }
    }
    this.shows.set(id, s);
    return s;
  },
  live(s, seat) { const a = s.alloc.get(seat); return a && !(a.status === 'Held' && a.until <= this.now()) ? a : null; },
  map(id) { const s = this.show(id); return { version: s.version, taken: new Set(s.layout.seats.filter(x => this.live(s, x.seatId)).map(x => x.seatId)) }; },
  async lock(s, who, work) {                                             // pg_advisory_xact_lock: uno detrás de otro
    const prev = s.queue; let free; s.queue = new Promise(r => free = r);
    if (s.waiting++) await trace.step('db', 'db', `${who.lane === 'me' ? 'Tu petición' : 'La petición de la otra persona'} espera: otra tiene el candado de esta función`);
    await prev;
    try { return await work(); } finally { s.waiting--; free(); }
  },
  publish(s, ids, status, from) {
    s.version++;
    const msg = { showtimeId: s.id, version: s.version, changes: ids.map(seatId => ({ seatId, status })) };
    const to = this.clients.filter(c => c.showId === s.id && c.view === 'map');
    setTimeout(() => { to.forEach(c => c.onSeats(msg)); staff.refresh(); }, 120);
    return Promise.all((to.length ? to : [from]).map(c => trace.step('api', c.lane, `SignalR ${c.lane === 'me' ? 'te avisa' : 'avisa a la otra persona'}: ${ids.length ? `${list(ids)} ${status === 'Taken' ? 'ocupadas' : 'libres'}` : 'nada cambia en su mapa'}, versión ${s.version}`, `SeatsChanged ${json(msg)}`, { push: true })));
  },
  view(b) {
    const lines = b.lines.map(l => ({ seatId: l.seat.seatId, seatType: l.seat.seatType, ticketTypeCode: l.type, price: { amount: priceOf(l.seat, l.type), currency: 'DOP' } }));
    const tickets = lines.reduce((t, l) => t + l.price.amount, 0), fee = FEE * lines.length, total = tickets + fee;
    const tax = Math.round(lines.reduce((t, l) => t + Math.round((l.price.amount + FEE) * 1800 / 118) / 100, 0) * 100) / 100;     // ITBIS línea a línea
    return { id: b.id, bookingCode: b.code, status: b.status, serverTimeUtc: new Date(this.now()).toISOString(), holdExpiresAtUtc: b.until ? new Date(b.until).toISOString() : null, paymentAttemptsLeft: 3 - b.attempts, lines, totals: { tickets, serviceFee: fee, tax, total } };
  },
  fail(c, status, codeName, extra = {}) {
    return trace.step('api', c.lane, `${status} ${codeName}`, json({ status, code: codeName, ...extra }), { bad: true, reply: true }).then(() => ({ error: codeName, ...extra }));
  },
  async hold(c, showId, seatIds, declared) {
    const s = this.show(showId), L = c.lane, ids = [...seatIds].sort(byNumber);
    await trace.step(L, 'api', `${c.name === 'Tú' ? 'Pides' : 'Pide'} apartar ${list(ids)}`, `POST /bookings\nIdempotency-Key: ${crypto.randomUUID()}${c.booking ? `\nX-Booking-Token: b1.${c.booking.id.slice(0, 8)}….purchase` : ''}\n\n${json({ showtimeId: 'función de las ' + s.time, seatIds: ids, accessibilityDeclared: declared })}`);
    const seats = ids.map(i => s.layout.byId.get(i));
    await trace.step('api', 'api', 'Revisa lo fácil: venta abierta, 10 butacas como máximo y accesibilidad');
    if (ids.length > MAX) return this.fail(c, 422, 'Booking.TooManySeats');
    if (seats.some(x => x.seatType === 'WheelchairSpace') && !declared) return this.fail(c, 422, 'Booking.Seat.AccessibleRequiresDeclaration');
    const lone = seats.find(x => x.seatType === 'Companion' && x.pairedSeatId && !ids.includes(x.pairedSeatId) && !(declared && this.live(s, x.pairedSeatId)));
    if (lone) return this.fail(c, 422, 'Booking.Seat.CompanionWithoutWheelchair', { seatIds: [lone.seatId] });
    return this.lock(s, c, async () => {
      await trace.step('api', 'db', `${c.lane === 'me' ? 'Abre tu transacción' : 'Abre la transacción de la otra persona'} y toma el candado de la función`, `BEGIN;\nSELECT pg_advisory_xact_lock(\n  hashtextextended('showtime:' || @ShowtimeId::text, 0));`);
      const old = c.booking?.status === 'Held' && c.booking.showId === showId ? c.booking : null;
      const mine = x => old && s.alloc.get(x)?.bookingId === old.id;
      const stale = ids.filter(x => s.alloc.get(x)?.status === 'Held' && !this.live(s, x));
      const got = ids.filter(x => !this.live(s, x) || mine(x));
      await trace.step('api', 'db', `Intenta guardar ${ids.length === 1 ? 'la butaca' : `las ${ids.length} a la vez`}${stale.length ? `, tras borrar ${list(stale)}, que ya había vencido` : ''}`,
`${old ? `-- suelta su bloqueo anterior dentro de la misma transacción\nDELETE FROM bookings.seat_allocations WHERE booking_id = @Previous;\n\n` : ''}DELETE FROM bookings.seat_allocations
 WHERE showtime_id = @ShowtimeId AND seat_id = ANY(@SeatIds)
   AND status = 'Held' AND held_until_utc <= @NowUtc;

INSERT INTO bookings.seat_allocations
  (showtime_id, seat_id, booking_id, status, held_until_utc)
SELECT @ShowtimeId, s, @BookingId, 'Held', @HeldUntilUtc
  FROM unnest(@SeatIds) AS s
ON CONFLICT (showtime_id, seat_id) DO NOTHING
RETURNING seat_id;`, { open: true });
      if (got.length < ids.length) {
        const taken = ids.filter(x => !got.includes(x));
        await trace.step('db', 'api', `Solo consiguió ${got.length} de ${ids.length}: ${list(taken)} ya tiene dueño`, null, { reply: true, bad: true });
        await trace.step('api', 'db', 'Deshace todo: o todas o ninguna', 'ROLLBACK;');
        return this.fail(c, 409, 'Booking.Seat.AlreadyTaken', { takenSeatIds: taken });
      }
      const b = { id: crypto.randomUUID(), showId, status: 'Held', until: this.now() + HOLD, attempts: 0, code: null, owner: c, lines: seats.map(seat => ({ seat, type: seat.seatType === 'Companion' ? 'COMPANION' : 'ADULT' })) };
      const freed = old ? old.lines.map(l => l.seat.seatId).filter(x => !ids.includes(x)) : [];
      if (old) { old.status = 'Abandoned'; old.lines.forEach(l => mine(l.seat.seatId) && s.alloc.delete(l.seat.seatId)); }
      ids.forEach(x => s.alloc.set(x, { status: 'Held', until: b.until, bookingId: b.id, who: c.name }));
      this.bookings.set(b.id, b);
      drawTable();
      await trace.step('db', 'api', `Consiguió ${ids.length} de ${ids.length}. Guarda la reserva y confirma`, `INSERT INTO bookings.bookings (id, status, hold_expires_at_utc, …)\nVALUES (@BookingId, 'Held', @HeldUntilUtc, …);\nUPDATE bookings.showtime_snapshots\n   SET inventory_version = inventory_version + 1\n WHERE showtime_id = @ShowtimeId;\nCOMMIT;`, { reply: true });
      await trace.step('api', c.lane, `201: apartadas para ${c.the} durante 8 minutos`, `HTTP/1.1 201 Created\n\n${json(this.view(b))}`, { reply: true });
      if (freed.length) await this.publish(s, freed, 'Available', c);
      await this.publish(s, ids, 'Taken', c);
      return { booking: b };
    });
  },
  async setType(c, b, seatId, type) {
    trace.start('Cambiar el tipo de boleto');
    await trace.step(c.lane, 'api', `${seatId} pasa a ${TICKETS[type].toLowerCase()}`, `PUT /bookings/{id}/ticket-types\n\n${json({ lines: b.lines.map(l => ({ seatId: l.seat.seatId, ticketTypeCode: l.seat.seatId === seatId ? type : l.type })) })}`);
    b.lines.find(l => l.seat.seatId === seatId).type = type;
    await trace.step('api', c.lane, `200: el precio nuevo lo calcula el servidor, ${money(this.view(b).totals.total)}`, json(this.view(b).totals), { reply: true });
  },
  async checkout(c, b, email) {
    const t = this.view(b).totals.total;
    await trace.step(c.lane, 'api', `${c.name === 'Tú' ? 'Pulsas' : 'Pulsa'} «Pagar». La petición no lleva importe`, `POST /bookings/{id}/checkout\nIdempotency-Key: ${crypto.randomUUID()}\n\n${json({ customer: { email }, termsAccepted: true, termsVersion: '2026-12' })}`);
    if (b.status !== 'Held' || b.until <= this.now()) return this.fail(c, 409, 'Booking.HoldExpired');
    b.status = 'PaymentPending'; b.attempts++; let more = false;
    if (!b.extended) { b.extended = more = true; b.until = Math.max(b.until, this.now() + PAY); this.keep(b); }
    drawTable();
    await trace.step('api', 'db', more ? 'La reserva pasa a pago pendiente y gana hasta 10 minutos, una sola vez' : 'La reserva pasa a pago pendiente. El plazo ya no se amplía', `UPDATE bookings.bookings\n   SET status = 'PaymentPending'${more ? `,\n       hold_extended = true,\n       hold_expires_at_utc = GREATEST(hold_expires_at_utc, @NowUtc + interval '10 minutes')` : ''}\n WHERE id = @BookingId;`);
    await trace.step('api', 'bank', `Crea el cobro de ${money(t)} con el precio congelado`);
    await trace.step('bank', c.lane, 'La página del banco se abre. La tarjeta nunca pasa por nuestra API', null, { reply: true });
    return { booking: b };
  },
  keep(b) { const s = this.show(b.showId); b.lines.forEach(l => { const a = s.alloc.get(l.seat.seatId); if (a?.bookingId === b.id) a.until = b.until; }); },
  async webhook(b, approved) {
    const s = this.show(b.showId), c = b.owner, ids = b.lines.map(l => l.seat.seatId);
    await trace.step('bank', 'api', approved ? 'Aviso firmado: pago aprobado' : 'Aviso firmado: pago rechazado', `POST /webhooks/payments\nX-Signature: sha256=…\n\n${json({ eventId: 'evt_' + code(6, '0123456789abcdef'), status: approved ? 'approved' : 'declined', amount: this.view(b).totals.total, currency: 'DOP' })}`);
    if (!approved) {
      b.status = b.attempts >= 3 ? 'Abandoned' : 'Held'; drawTable();
      if (b.status === 'Held') await trace.step('api', 'db', `La reserva vuelve a «Held». Quedan ${3 - b.attempts} intentos y las butacas siguen apartadas`, `UPDATE bookings.bookings SET status = 'Held'\n WHERE id = @BookingId AND status = 'PaymentPending';`);
      else { await trace.step('api', 'db', 'Era el tercer intento: suelta las butacas'); ids.forEach(x => s.alloc.delete(x)); drawTable(); await this.publish(s, ids, 'Available', c); }
      return this.tell(b);
    }
    await this.lock(s, c, async () => {
      const lost = ids.filter(x => { const a = this.live(s, x); return a && a.bookingId !== b.id; });
      const late = b.until <= this.now();
      if (lost.length) {
        await trace.step('api', 'db', `El plazo había vencido. Intenta recuperarlas, pero ${list(lost)} ya ${lost.length > 1 ? 'tienen' : 'tiene'} otro dueño`, `-- mismo INSERT … ON CONFLICT DO NOTHING del bloqueo\n-- devuelve ${ids.length - lost.length} de ${ids.length}\nROLLBACK;`, { bad: true, open: true });
        b.status = 'ConfirmationFailed'; b.until = null;
        await trace.step('api', 'bank', `Devuelve el 100 %: ${money(this.view(b).totals.total)}`, `POST /refunds\nIdempotency-Key: refund-${b.id}`);
        b.status = 'Refunded';
        return;
      }
      ids.forEach(x => s.alloc.set(x, { status: 'Sold', bookingId: b.id, who: c.name }));
      b.status = 'Confirmed'; b.until = null; b.code = code(8, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789');
      b.tickets = b.lines.map(l => ({ seat: l.seat, type: l.type, qr: `t1.${crypto.randomUUID().replaceAll('-', '')}.1.${code(22, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_')}` }));
      drawTable();
      await trace.step('api', 'db', late ? 'El plazo había vencido, pero siguen libres: las recupera y confirma' : 'En una sola transacción: vende las butacas, confirma y crea los boletos', `BEGIN;\nUPDATE bookings.seat_allocations\n   SET status = 'Sold', held_until_utc = NULL\n WHERE booking_id = @BookingId AND status = 'Held';\nUPDATE bookings.bookings\n   SET status = 'Confirmed', code = @Code WHERE id = @BookingId;\nINSERT INTO bookings.tickets (…) VALUES (…);\nCOMMIT;`, { open: true });
      await this.publish(s, [], 'Taken', c);
    });
    return this.tell(b);
  },
  async tell(b) {
    const c = b.owner;
    await trace.step('api', c.lane, `SignalR ${c.lane === 'me' ? 'te avisa' : 'avisa a la otra persona'}: la reserva está en «${b.status}»`, `BookingStatusChanged ${json({ bookingId: b.id, status: b.status })}`, { push: true });
    if (b.status === 'Confirmed') await trace.step(c.lane, 'api', 'Pide la reserva, que ya trae los QR', `GET /bookings/{id}\n→ tickets: [\n${b.tickets.map(t => `  { seatLabel: "${t.seat.label}", qrToken: "${t.qr}" }`).join(',\n')}\n]`);
    c.onStatus(b);
  },
  async abandon(c, b, why = 'Soltar las butacas') {
    const s = this.show(b.showId), ids = b.lines.map(l => l.seat.seatId).filter(x => s.alloc.get(x)?.bookingId === b.id);
    trace.start(why);
    b.status = 'Abandoned'; ids.forEach(x => s.alloc.delete(x)); drawTable();
    await trace.step(c.lane, 'api', `Suelta ${list(ids)}`, 'DELETE /bookings/{id}\n→ 204');
    await trace.step('api', 'db', 'Borra las filas y sube la versión', 'DELETE FROM bookings.seat_allocations WHERE booking_id = @BookingId;');
    await this.publish(s, ids, 'Available', c);
  },
  sweep() {                                                              // tarea periódica: limpia y avisa; la corrección no depende de ella
    for (const b of this.bookings.values()) if (/Held|PaymentPending/.test(b.status) && b.until <= this.now()) {
      const s = this.show(b.showId), ids = b.lines.map(l => l.seat.seatId).filter(x => s.alloc.get(x)?.bookingId === b.id);
      if (b.status === 'PaymentPending' && b.busy) continue;
      b.status = 'Expired'; ids.forEach(x => s.alloc.delete(x));
      if (ids.length) { s.version++; this.clients.forEach(c => c.showId === s.id && c.view === 'map' && c.onSeats({ version: s.version, changes: ids.map(seatId => ({ seatId, status: 'Available' })) })); }
      staff.refresh(); drawTable();
    }
  },
  async block(seatId) {
    const s = this.show(staff.showId), a = this.live(s, seatId), on = !a;
    if (a && a.status !== 'Blocked') return say(`${seatId} está ${a.status === 'Held' ? 'apartada' : 'vendida'}: no se puede bloquear`);
    trace.start(on ? 'El personal bloquea una butaca' : 'El personal libera una butaca');
    if (on) s.alloc.set(seatId, { status: 'Blocked', reason: 'Avería', who: 'Personal' }); else s.alloc.delete(seatId);
    staff.refresh(); drawTable();
    await trace.step('api', 'db', on ? `Guarda ${seatId} como «Blocked» con su motivo. Misma tabla y misma clave: nadie más podrá venderla` : `Borra la fila de ${seatId}`, on ? `POST /admin/showtimes/{id}/seat-blocks\n${json({ seatIds: [seatId], reason: 'Avería' })}` : `POST /admin/showtimes/{id}/seat-blocks/release\n${json({ seatIds: [seatId] })}`);
    await this.publish(s, [seatId], on ? 'Taken' : 'Available', me);
  },
};

/* ───────── La app de quien compra ───────── */
class Client {
  constructor(id, name, the) {
    Object.assign(this, { id, lane: id, name, the, el: $('#c-' + id), day: 0, picked: new Set(), declared: false, booking: null, email: id === 'me' ? 'ana@ejemplo.do' : 'beto@ejemplo.do' });
    server.clients.push(this);
    this.el.onclick = e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) this.act(...b.dataset.a.split(':')); };
    this.el.onchange = e => { const t = e.target; if (t.dataset.type) this.setType(t.dataset.type, t.value); if (t.type === 'email') this.email = t.value; if (t.matches('.terms')) this.terms = t.checked; };
  }
  get show() { return server.show(this.showId); }
  get left() { return this.booking?.until ? this.booking.until - server.now() : 0; }
  act(a, x) {
    ({
      back: () => this.view === 'map' ? this.go('films') : this.view === 'tickets' ? this.openShow(this.showId, true) : this.go('films'),
      day: () => { this.day = +x; this.go('films'); },
      show: () => this.openShow(x),
      zoom: () => { this.sm.zoom(!this.sm.big); },
      next: () => this.hold(),
      pay: () => this.pay(),
      bank: () => this.bank(x === 'ok'),
      unpay: () => this.unpay(),
      yes: () => { this.declared = true; this.closeSheet(); this.pick(this.pending); },
      nope: () => this.closeSheet(),
      again: () => { this.booking = null; this.openShow(this.showId); },
      home: () => { this.booking = null; this.go('films'); },
    })[a]();
  }
  go(view, extra) { this.view = view; this.extra = extra; this.busy = false; this.sm?.destroy(); this.sm = null; this.render(); }
  toast(t) { $('.toast', this.el)?.remove(); clearTimeout(this.tt); if (!t) return; const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; this.el.append(d); say(t); this.tt = setTimeout(() => d.remove(), 5200); }
  sheet(title, text, yes, no) { this.closeSheet(); const d = document.createElement('div'); d.className = 'sheet'; d.innerHTML = `<div role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${esc(title)}</h3><p>${esc(text)}</p><button class="btn go wide" data-a="yes">${yes}</button><button class="btn wide" data-a="nope">${no}</button></div>`; this.el.append(d); $('button', d).focus({ preventScroll: true }); }
  closeSheet() { $('.sheet', this.el)?.remove(); }

  async openShow(id, keep, quiet) {
    if (this.showId !== id || !keep) { this.picked = new Set(); this.declared = false; }
    if (this.booking?.status === 'Held' && this.left > 0 && this.booking.showId === id) this.booking.lines.forEach(l => this.picked.add(l.seat.seatId));
    this.showId = id; this.snap = server.map(id);
    this.go('map');
    staff.follow(id);
    if (quiet || running) return;
    trace.start(`Abrir el mapa de la ${this.show.room.name.toLowerCase()}`);
    const f = { fast: true };
    trace.step(this.lane, 'api', 'Pide el mapa: butacas, tipos y estado', 'GET /showtimes/{id}/seat-map', f);
    trace.step('api', this.lane, `200: ${this.show.layout.seats.length} butacas, versión ${this.snap.version}`, json({ version: this.snap.version, salesStatus: 'OnSale', columns: this.show.layout.columns, rows: this.show.layout.rows, seats: [{ ...this.show.layout.seats[0], status: this.snap.taken.has(this.show.layout.seats[0].seatId) ? 'Taken' : 'Available' }, `… y ${this.show.layout.seats.length - 1} más`] }), { ...f, reply: true });
    trace.step(this.lane, 'api', 'Se apunta a los avisos de esta función', "connection.invoke('JoinShowtime', showtimeId)   // devuelve la versión actual", f);
  }
  own(id) { return this.booking?.status === 'Held' && this.left > 0 && this.booking.showId === this.showId && this.booking.lines.some(l => l.seat.seatId === id); }
  tap(seat) {
    if (this.busy) return;
    const id = seat.seatId, taken = this.snap.taken.has(id) && !this.own(id);
    if (taken) return this.toast(`${seat.label} está ocupada`);
    if (this.picked.has(id)) {
      this.picked.delete(id);
      if (seat.seatType === 'WheelchairSpace') this.picked.delete(seat.pairedSeatId);
      return this.paint();
    }
    if (this.picked.size >= MAX) return this.toast('Puedes elegir 10 butacas como máximo');
    this.pending = seat;
    if (seat.seatType === 'WheelchairSpace' && !this.declared) return this.sheet('Este lugar no tiene butaca', 'Está reservado para quien viene en silla de ruedas. La butaca de al lado es para su acompañante.', 'Lo necesito', 'Elegir otra');
    if (seat.seatType === 'Companion' && seat.pairedSeatId && !this.picked.has(seat.pairedSeatId)) {
      if (!this.snap.taken.has(seat.pairedSeatId) || this.own(seat.pairedSeatId)) return this.toast(`${seat.label} es para acompañar a ${seat.pairedSeatId}. Elige primero ese lugar`);
      if (!this.declared) return this.sheet(`¿Acompañas a quien va en ${seat.pairedSeatId}?`, 'Ese lugar ya está ocupado y esta butaca es para su acompañante.', 'Sí, vamos juntos', 'Elegir otra');
    }
    this.pick(seat);
  }
  pick(seat) { this.picked.add(seat.seatId); this.paint(); }
  onSeats(m) {
    if (this.view !== 'map' || m.version <= this.snap.version) return;
    if (m.version > this.snap.version + 1) this.snap = server.map(this.showId);        // se perdió un aviso: pide el mapa entero
    else { m.changes.forEach(c => c.status === 'Taken' ? this.snap.taken.add(c.seatId) : this.snap.taken.delete(c.seatId)); this.snap.version = m.version; }
    const lost = [...this.picked].filter(x => this.snap.taken.has(x) && !this.own(x) && !this.busy);
    lost.forEach(x => this.picked.delete(x));
    this.paint();
    if (lost.length) this.toast(`${list(lost)} ${lost.length > 1 ? 'acaban' : 'acaba'} de ocuparse. ${this.picked.size ? 'El resto de tu selección sigue igual' : 'Elige otra'}`);
  }
  async hold(shared) {
    if (this.busy || !this.picked.size) return;
    this.busy = true; this.paint();
    if (!shared) trace.start(`${this.name}: apartar ${list([...this.picked].sort(byNumber))}`);
    const r = await server.hold(this, this.showId, this.picked, this.declared);
    this.busy = false;
    if (r.booking) { this.booking = r.booking; this.go('tickets'); return true; }
    if (r.takenSeatIds) { r.takenSeatIds.forEach(x => this.picked.delete(x)); this.snap = server.map(this.showId); this.toast(`${list(r.takenSeatIds)} ya no está disponible.${this.picked.size ? ` Sigues con ${list([...this.picked].sort(byNumber))}` : ' Elige otra'}`); }
    else this.toast('No se pudo apartar: ' + r.error);
    this.paint();
  }
  async setType(seat, type) { await server.setType(this, this.booking, seat, type); this.render(); }
  async pay() {
    const em = $('input[type=email]', this.el), ok = $('.terms', this.el);
    if (em && !em.checkValidity()) { em.focus(); return this.toast('Escribe un correo válido: ahí llegan los boletos'); }
    if (ok && !ok.checked) { ok.focus(); return this.toast('Falta aceptar los términos'); }
    if (this.busy) return; this.busy = true;
    trace.start(`${this.name}: iniciar el pago`);
    const r = await server.checkout(this, this.booking, this.email);
    this.go(r.booking ? 'bank' : 'expired');
  }
  async bank(ok) {
    if (this.busy) return; this.busy = true; this.booking.busy = true;
    trace.start(ok ? 'El banco aprueba el pago' : 'El banco rechaza la tarjeta');
    this.go('wait');
    await server.webhook(this.booking, ok);
    this.booking.busy = false;
  }
  async unpay() { trace.start('Volver atrás desde el banco'); await trace.step(this.lane, 'api', 'Cancela el cobro y la reserva vuelve a «Held»', 'POST /bookings/{id}/checkout/cancel'); this.booking.status = 'Held'; this.booking.attempts--; drawTable(); this.go('tickets'); }
  onStatus(b) {
    if (b !== this.booking) return;
    if (b.status === 'Confirmed') this.go('done');
    else if (b.status === 'Refunded') this.go('refund');
    else if (b.status === 'Held') { this.go('tickets'); this.toast(`El banco no aprobó el pago. Tus butacas siguen apartadas; te quedan ${3 - b.attempts} intentos`); }
    else this.go('expired');
  }
  tick() {
    const k = $('.clock', this.el);
    if (k) { k.textContent = mmss(this.left); k.classList.toggle('low', this.left < 60e3); }
    if ((this.view === 'tickets' || this.view === 'bank' && !this.booking.busy) && this.left <= 0) this.go('expired');
  }
  paint() {
    if (this.view !== 'map') return;
    this.sm.paint(s => {
      if (this.picked.has(s.seatId)) return { cls: 'on', text: 'seleccionada', pressed: true };
      if (this.snap.taken.has(s.seatId) && !this.own(s.seatId)) return { cls: 'x', text: 'ocupada', off: true };
      return { cls: '', text: 'disponible', pressed: false };
    });
    const p = [...this.picked].sort(byNumber), n = p.length;
    $('.pick', this.el).innerHTML = n ? `${esc(p.join(', '))}<small>${n} de ${MAX} butacas</small>` : `Elige tus butacas<small>Hasta ${MAX} por compra</small>`;
    const b = $('[data-a=next]', this.el); b.disabled = !n || this.busy; b.textContent = this.busy ? 'Apartando…' : 'Continuar';
  }
  head(title, sub, right = '') { return `<header>${ico('back', 'back', 'Volver')}<div><h3>${esc(title)}</h3><p>${esc(sub)}</p></div>${right}</header>`; }
  render() {
    const s = this.showId && this.show, when = s && `${shortDay(s.day)}, ${s.time} · ${s.room.name}`, clock = `<span class="clock" aria-label="Tiempo restante">${mmss(this.left)}</span>`, el = this.el;
    if (this.view === 'films') {
      const f = FILMS[0];
      el.innerHTML = `<div class="bd"><div class="hero">${`<svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use href="#${f.art}" width="200" height="300"/></svg>`}<div><h3>Cine Andino</h3><p style="font-size:15px">Santo Domingo</p></div></div>
        <div class="days" role="group" aria-label="Día">${DAYS.map((d, i) => `<button data-a="day:${i}" aria-pressed="${i === this.day}">${i ? new Intl.DateTimeFormat('es-DO', { weekday: 'long' }).format(d) : 'mañana'}<b>${d.getDate()}</b></button>`).join('')}</div>
        ${FILMS.map(f => `<article class="film"><svg viewBox="0 0 200 300" aria-hidden="true"><use href="#${f.art}" width="200" height="300"/></svg><div><h3>${f.title}</h3><p>${f.info}</p><div class="times">${f.shows.map(([t, r, x], i) => `<button class="${ROOMS[r].theme}" data-a="show:${this.day}|${f.id}|${i}"><b>${t}</b>${ROOMS[r].name}, ${x.split(' ')[0]}</button>`).join('')}</div></div></article>`).join('')}</div>`;
    } else if (this.view === 'map') {
      const L = s.layout, types = [...new Set(L.seats.map(x => x.seatType))];
      const main = types.filter(t => !/W|C/.test(t[0]));
      el.innerHTML = this.head(s.film.title, when, ico('big', 'zoom', 'Ampliar o reducir la sala')) + `<div class="bd map ${s.room.theme}"><div class="m"></div><p class="hint"></p>
        <div class="key">${main.map((t, i) => `<span><i class="${t === 'Preferred' ? 'P' : 'n'}">${use(s.room.style)}</i>${t === 'Preferred' ? 'Preferente' : s.room.styleName}</span>`).join('')}${L.seats.some(x => x.seatType === 'WheelchairSpace') ? `<span><i class="wc" style="--c:40px">${use('ico-w')}</i>Silla de ruedas</span><span><i class="wc" style="--c:40px">${use('ico-c')}</i>Acompañante</span>` : ''}
        <span><i>${use(s.room.style)}</i>Libre</span><span><i class="on">${use(s.room.style)}</i>Elegida</span><span><i class="x">${use(s.room.style)}</i>Ocupada</span></div></div>
        <footer><div class="row"><p class="pick" aria-live="polite"></p><button class="btn buy" data-a="next">Continuar</button></div></footer>`;
      this.sm = new SeatMap($('.m', el), s.room, L, { onTap: x => this.tap(x), label: `Butacas de la ${s.room.name}` });
      const sync = () => { const b = $('[data-a=zoom]', el); b.style.visibility = this.sm?.canZoom ? '' : 'hidden'; $('svg', b).innerHTML = icon[this.sm?.big ? 'small' : 'big']; $('.hint', el).textContent = this.sm?.small ? 'Toca la sala para acercarte y elegir' : ''; $('.hint', el).hidden = !this.sm?.small; };
      this.sm.onsize = sync; sync(); this.paint();
    } else if (this.view === 'tickets') {
      const v = server.view(this.booking), t = v.totals, keepEmail = this.email;
      el.innerHTML = this.head('Tus boletos', when, clock) + `<div class="bd ${s.room.theme}">${this.booking.lines.map(l => { const id = l.seat.seatId, opts = l.seat.seatType === 'Companion' ? ['COMPANION', 'ADULT'] : ['ADULT', 'CHILD', 'SENIOR']; return `<div class="ln"><span class="num">${id}</span><select id="${this.id}-t-${id}" data-type="${id}" aria-label="Boleto de ${id}">${opts.map(o => `<option value="${o}" ${o === l.type ? 'selected' : ''}>${TICKETS[o]}</option>`).join('')}</select><span class="amt">${money(priceOf(l.seat, l.type))}</span></div>`; }).join('')}
        <dl class="sum"><dt>Cargo por servicio (${v.lines.length})</dt><dd>${money(t.serviceFee)}</dd><dt>ITBIS incluido</dt><dd>${money(t.tax)}</dd><dt class="t">Total</dt><dd class="t">${money(t.total)}</dd></dl>
        <label class="fld" for="${this.id}-em">Correo para enviarte los boletos<input id="${this.id}-em" type="email" required value="${esc(keepEmail)}"></label>
        <label class="chk"><input type="checkbox" class="terms" id="${this.id}-ok" ${this.terms ? 'checked' : ''}>Acepto los términos de compra</label></div>
        <footer><button class="btn buy wide" data-a="pay">Pagar ${money(t.total)}</button></footer>`;
    } else if (this.view === 'bank') {
      const v = server.view(this.booking);
      el.innerHTML = `<div class="bank"><p>Página del banco, simulada</p><p class="amt">${money(v.totals.total)}</p><p>Cine Andino · ${v.lines.length} boletos</p><p>En la app real, aquí termina nuestra web y empieza la del proveedor de pagos. La tarjeta se escribe allí.</p><span style="flex:1"></span><button class="btn go wide" data-a="bank:ok">Aprobar el pago</button><button class="btn wide" data-a="bank:no">Rechazar la tarjeta</button><button class="btn wide" data-a="unpay">Volver al cine</button></div>`;
    } else if (this.view === 'wait') {
      el.innerHTML = `<div class="mid"><div class="spin"></div><h3>Confirmando tu pago</h3><p>No cierres esta pantalla. Si tardamos, te escribimos al correo.</p></div>`;
    } else if (this.view === 'done') {
      const b = this.booking;
      el.innerHTML = `<header><div><h3>Listo, disfruta la película</h3><p>Los boletos también van a ${esc(this.email)}</p></div></header><div class="bd"><div class="tks" tabindex="0" aria-label="Boletos">${b.tickets.map(t => `<article class="tk"><div class="art"><svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use href="#${s.film.art}" width="200" height="300"/></svg></div><div class="tx"><h3>${s.film.title}</h3><p>${dayName(s.day)}, ${s.time} · ${s.format}</p><div class="big3"><span>Sala<b>${s.room.name.slice(5)}</b></span><span>Butaca<b>${t.seat.label}</b></span><span>Boleto<b>${TICKETS[t.type].split(' (')[0]}</b></span></div></div><div class="cut"><i></i></div><div class="qr">${qrSvg(t.qr, t.seat.label)}<code>${b.code}</code></div></article>`).join('')}</div></div><footer><button class="btn wide" data-a="home">Volver a la cartelera</button></footer>`;
    } else if (this.view === 'refund') {
      el.innerHTML = `<div class="mid"><h3>Te devolvemos el dinero</h3><p>El pago llegó cuando otra persona ya tenía tus butacas. Devolvemos el 100 %, sin que tengas que pedirlo.</p><button class="btn go" data-a="again">Elegir otras butacas</button></div>`;
    } else if (this.view === 'expired') {
      el.innerHTML = `<div class="mid"><h3>Se acabó el tiempo</h3><p>Tus butacas volvieron a estar libres para todos. No se te cobró nada.</p><button class="btn go" data-a="again">Volver a elegir</button></div>`;
    }
  }
}
function qrSvg(text, seat) {
  if (typeof qrcode !== 'function') return '<p>No se pudo dibujar el QR. Sirve el código:</p>';
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 2} ${y + 2}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 4} ${n + 4}" role="img" aria-label="Código QR de ${seat}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 4}v${n + 4}H0z"/><path fill="#000" d="${d}"/></svg>`;
}

/* ───────── La pantalla del personal ───────── */
const staff = {
  showId: MAIN,
  follow(id) { if (this.showId === id && this.sm) return; this.showId = id; this.build(); },
  build() {
    const s = server.show(this.showId), el = $('#c-st'); this.sm?.destroy();
    el.innerHTML = `<header><div style="padding-left:6px"><h3>${s.film.title}</h3><p>${shortDay(s.day)}, ${s.time} · ${s.room.name}</p></div>${ico('big', 'zoom', 'Ampliar o reducir la sala')}</header><div class="bd map ${s.room.theme}"><div class="stats"></div><div class="m"></div><p class="hint">Toca una libre para bloquearla por avería</p><div class="key"><span><i class="n">${use(s.room.style)}</i>Libre</span><span><i class="held">${use(s.room.style)}</i>Apartada</span><span><i class="sold">${use(s.room.style)}</i>Vendida</span><span>Tachada: bloqueada</span></div></div>`;
    this.sm = new SeatMap($('.m', el), s.room, s.layout, { onTap: x => server.block(x.seatId), label: 'Butacas para el personal' });
    $('[data-a=zoom]', el).onclick = () => { this.sm.zoom(!this.sm.big); $('[data-a=zoom] svg', el).innerHTML = icon[this.sm.big ? 'small' : 'big']; };
    this.refresh();
  },
  refresh() {
    if (!this.sm) return;
    const s = server.show(this.showId), n = { Held: 0, Sold: 0, Blocked: 0 };
    this.sm.paint(x => { const a = server.live(s, x.seatId); if (!a) return { cls: '', text: 'libre' }; n[a.status]++; return { cls: { Held: 'held', Sold: 'sold', Blocked: 'blk' }[a.status], text: { Held: 'apartada', Sold: 'vendida', Blocked: 'bloqueada' }[a.status] }; });
    $('#c-st .stats').innerHTML = [[s.layout.seats.length, 'aforo'], [n.Sold, 'vendidas'], [n.Held, 'apartadas'], [n.Blocked, 'bloqueadas']].map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('');
  },
};
const say = t => { $('#say').textContent = ''; setTimeout(() => $('#say').textContent = t, 40); };

function drawTable() {
  const s = server.show(me.showId ?? MAIN), rows = [...s.alloc].filter(([, a]) => !a.seed), seeds = s.alloc.size - rows.length;
  $('#ver').textContent = `versión ${s.version}, ${seeds} vendidas de antes`;
  const html = rows.map(([id, a]) => { const gone = a.status === 'Held' && a.until <= server.now(); return `<li><b>${id}</b><span class="${a.status}">${a.status}</span><span>${a.who}</span><span>${a.status === 'Held' ? gone ? 'vencida' : 'vence en ' + mmss(a.until - server.now()) : a.reason ?? ''}</span></li>`; }).join('') || '<li style="display:block;color:var(--soft)">Nadie ha apartado butacas todavía. Marcar una en el mapa no guarda nada aquí.</li>';
  const ul = $('#alloc'); if (ul._h !== html) ul.innerHTML = ul._h = html;
}

/* ───────── Situaciones guiadas ───────── */
let running = false;
const me = new Client('me', 'Tú', 'ti'), ot = new Client('ot', 'Otra persona', 'la otra persona');
const pause = ms => sleep(ms ?? 900);
const accept = async () => { await pause(500); me.terms = true; $('.terms', me.el).checked = true; await pause(500); };
async function ready() {                                                 // deja a las dos personas en el mapa, sin nada apartado
  for (const c of [me, ot]) {
    const b = c.booking;
    if (b && /Held|PaymentPending/.test(b.status)) { const s = server.show(b.showId); b.status = 'Abandoned'; b.lines.forEach(l => s.alloc.get(l.seat.seatId)?.bookingId === b.id && s.alloc.delete(l.seat.seatId)); }
    c.booking = null;
  }
  const id = me.showId ?? MAIN;
  for (const c of [me, ot]) { c.toast(); await c.openShow(id, false, true); }
  staff.refresh(); drawTable();
  const s = server.show(id), free = x => x && !/W|C/.test(x.seatType[0]) && !server.live(s, x.seatId);
  const mid = (s.layout.columns - 1) / 2, trio = s.layout.seats.map((x, i, a) => [x, a[i + 1], a[i + 2]]).filter(t => t.every(free) && t[2].gridY === t[0].gridY && t[2].gridX === t[0].gridX + 2)
    .sort((a, b) => Math.abs(a[1].gridX - mid) + Math.abs(a[1].gridY - s.layout.rows * .5) - Math.abs(b[1].gridX - mid) - Math.abs(b[1].gridY - s.layout.rows * .5))[0];
  return trio ?? s.layout.seats.filter(free).slice(0, 3);
}
const choose = async (c, seats) => { for (const x of seats) { c.pick(x); await pause(350); } };
const skip = async (min, text) => { await trace.step('db', 'db', text); server.skew += min * 60e3 + 1000; drawTable(); me.tick(); ot.tick(); staff.refresh(); };
const PLAY = {
  async ok() { const [a, b] = await ready(); trace.start('Tú: elegir butacas'); await trace.step('me', 'me', `Marcas ${a.label} y ${b.label}. Es local: no viaja nada`); await choose(me, [a, b]); await me.hold(); await pause(1400); await me.setType(b.seatId, 'CHILD'); await accept(); await me.pay(); await pause(1400); await me.bank(true); },
  async live() { const [a, b, c] = await ready(); await choose(me, [a, b]); await choose(ot, [b, c]); await pause(500); await ot.hold(); },
  async race() { const [a, b, c] = await ready(); await choose(me, [a, b]); await choose(ot, [b, c]); trace.start(`Los dos pulsan «Continuar» a la vez, y ambos quieren ${b.label}`); await Promise.all([me.hold(true), sleep(90).then(() => ot.hold(true))]); },
  async ttl() { const [a, b] = await ready(); await choose(me, [a, b]); await me.hold(); await pause(1300); trace.start('Pasan 8 minutos y nadie limpia nada'); await skip(8, 'El plazo de tus butacas vence. La fila sigue ahí, pero ya no cuenta'); await pause(900); await ot.openShow(me.showId, false, true); await choose(ot, [a, b]); await ot.hold(true); },
  async no() { const [a, b] = await ready(); await choose(me, [a, b]); await me.hold(); await accept(); await me.pay(); await pause(1200); await me.bank(false); },
  async late() { const [a, b] = await ready(); await choose(me, [a, b]); await me.hold(); await accept(); await me.pay(); await pause(1000); me.booking.busy = true; trace.start('El pago llega 11 minutos después'); me.go('wait'); await skip(11, 'El banco no contesta y vence el plazo ampliado'); await ot.openShow(me.showId, false, true); await choose(ot, [a, b]); await ot.hold(true); await pause(900); await server.webhook(me.booking, true); me.booking.busy = false; },
};
$('#scen').onclick = async e => {
  const k = e.target.dataset.s; if (!k || running) return;
  running = true; document.querySelectorAll('#scen button').forEach(b => { b.disabled = true; b.classList.toggle('go', b === e.target); });
  try { await PLAY[k](); } finally { running = false; document.querySelectorAll('#scen button').forEach(b => b.disabled = false); }
};

/* ───────── Pestañas ───────── */
function tabs(box, attr, on) {
  box.onclick = e => { const b = e.target.closest('button'); if (!b) return; [...box.children].forEach(x => { x.setAttribute('aria-selected', x === b); x.tabIndex = x === b ? 0 : -1; }); on(b.dataset[attr]); };
  box.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const a = [...box.children].filter(x => x.offsetParent), i = a.indexOf(document.activeElement); const b = a[(i + d + a.length) % a.length]; b.focus(); b.click(); };
}
const showView = v => { const w = innerWidth >= 1120 && (v === 'me' || v === 'in') ? 'ot' : v; $('#bench').dataset.v = w; [...$('#views').children].forEach(x => x.setAttribute('aria-selected', x.dataset.v === w)); };
tabs($('#views'), 'v', showView);
document.querySelectorAll('[data-goin]').forEach(b => b.onclick = () => showView('in'));

/* ───────── Constructor de salas ───────── */
const lab = { i: 0 };
function drawRoom() {
  const base = ROOMS[lab.i], opt = { numbering: $('#numb').value, spacing: $('#spac').value }, L = parsePlan($('#plan').value, opt), sec = $('#salas');
  lab.layout = L;
  sec.className = 'band rooms ' + base.theme;
  $('#rname').textContent = `${base.name}, ${base.about}`;
  $('#perr').className = 'err' + (L.errors.length ? ' no' : '');
  $('#perr').innerHTML = L.errors.length ? `No se puede publicar:<ul>${L.errors.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : 'Plano correcto: se puede publicar.';
  lab.sm?.destroy();
  const box = $('#rmap'); box.className = $('#gridon').checked ? 'grid' : '';
  if (!L.seats.length) { box.innerHTML = '<p style="padding:40px 18px">Escribe al menos una fila, por ejemplo: A SSSS.SSSS</p>'; $('#facts').innerHTML = $('#insp').innerHTML = ''; return; }
  lab.sm = new SeatMap(box, base, L, { always: true, label: base.name, onTap: s => inspect(s) });
  if ($('#gridon').checked) lab.sm.grid.insertAdjacentHTML('beforebegin', `<div class="gx" aria-hidden="true" style="grid-template-columns:repeat(${L.columns + 1},var(--c))"><span>x</span>${Array.from({ length: L.columns }, (_, x) => `<span>${x}</span>`).join('')}</div>`);
  const acc = L.seats.filter(s => s.seatType === 'WheelchairSpace').length;
  $('#facts').innerHTML = [[L.seats.length, 'plazas'], [L.rows, 'filas'], [L.columns, L.aisles.length ? `columnas, ${L.aisles.length} de pasillo` : 'columnas'], [acc, 'sillas de ruedas']].map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('');
  inspect(L.seats.find(s => s.seatType === 'WheelchairSpace') ?? L.seats[0]);
}
function inspect(s) {
  lab.sm.paint(x => ({ cls: x === s ? 'on' : '', text: x === s ? 'elegida' : 'en el plano' }));
  $('#insp').innerHTML = `<p>Así se guarda <b>${esc(s.label)}</b>. Toca otra butaca para ver la suya.</p><pre>${esc(JSON.stringify(s).replaceAll(',"', ', "'))}</pre>`;
}
function loadRoom(i) { lab.i = +i; const r = ROOMS[i]; $('#plan').value = r.plan; $('#plan').style.height = Math.max(8, r.plan.split('\n').length + 2) * 20.3 + 'px'; $('#numb').value = r.numbering; $('#spac').value = r.spacing; drawRoom(); }
$('#rtabs').innerHTML = ROOMS.map((r, i) => `<button role="tab" data-i="${i}" aria-selected="${!i}" ${i ? 'tabindex="-1"' : ''}>${r.name}, ${r.about}</button>`).join('');
tabs($('#rtabs'), 'i', loadRoom);
$('#plan').oninput = $('#numb').onchange = $('#spac').onchange = $('#gridon').onchange = drawRoom;
$('#undo').onclick = () => loadRoom(lab.i);
$('#copy').onclick = async e => {
  const b = e.currentTarget, L = lab.layout, body = json({ seatStyle: ROOMS[lab.i].style === 'rocker' ? 'Rocker' : 'Recliner', seatSpacing: L.spacing, seats: L.seats.map(({ label, ...s }) => s) });
  try { await navigator.clipboard.writeText(body); b.textContent = 'Copiado'; } catch { b.textContent = 'No se pudo copiar'; }
  setTimeout(() => b.textContent = 'Copiar como JSON', 1800);
};

/* ───────── Explicación ───────── */
const WALK = [
  ['Abrir la sala', 'Pide el mapa una vez y se apunta a los avisos de esa función.', 'Junta el plano, que nunca cambia, con el estado de cada butaca.', 'Nada.', 'Nada.'],
  ['Marcar butacas', 'Las pinta de rojo. No envía nada.', 'No se entera.', 'Nada.', 'Siguen viéndolas libres.'],
  ['Continuar', 'Envía todas juntas con una clave que evita duplicados si pulsas dos veces.', 'Toma el candado de la función e intenta guardarlas todas. Si falta una, deshace.', 'Una fila «Held» por butaca, con vencimiento a los 8 minutos, y la reserva.', 'Las ven ocupadas en menos de un segundo.'],
  ['Elegir boletos', 'Muestra el contador con la hora del servidor, no con la del teléfono.', 'Calcula el precio y el ITBIS, y los congela.', 'El tipo y el precio de cada línea.', 'Nada nuevo.'],
  ['Pagar', 'Va a la página del banco. La tarjeta no pasa por la web del cine.', 'Amplía el plazo una sola vez y crea el cobro con su propio importe.', 'La reserva en «PaymentPending».', 'Nada nuevo.'],
  ['El banco responde', 'Espera el aviso. Si no llega, pregunta cada pocos segundos.', 'Comprueba la firma del banco y confirma en una sola transacción.', 'Las filas pasan a «Sold» y nacen los boletos.', 'Nada: ya las veían ocupadas.'],
  ['Entrar a la sala', 'Muestra el QR.', 'Comprueba la firma del QR y lo marca como usado una sola vez.', 'El boleto en «CheckedIn».', 'El personal ve subir la ocupación.'],
];
const heads = ['Paso', 'Qué hace el navegador', 'Qué hace la API', 'Qué queda guardado', 'Qué ven los demás'];
$('#walk').innerHTML = WALK.map(r => `<tr>${r.map((t, i) => `<td data-l="${heads[i]}">${t}</td>`).join('')}</tr>`).join('');
$('#k1').textContent = `const [picked, setPicked] = useState(new Set());
const { hold, isPending } = useHoldSelection(showtimeId);

async function onContinue() {
  try {
    const booking = await hold([...picked]);
    navigate(\`/reservas/\${booking.id}/boletos\`);
  } catch (e) {
    if (e.problem?.code !== 'Booking.Seat.AlreadyTaken') throw e;
    drop(e.problem.takenSeatIds);  // el resto sigue elegido
  }
}`;
$('#k2').textContent = `CREATE TABLE bookings.seat_allocations (
  showtime_id    uuid NOT NULL,
  seat_id        uuid NOT NULL,
  booking_id     uuid,
  status         text NOT NULL
    CHECK (status IN ('Held','Sold','Blocked')),
  held_until_utc timestamptz,
  PRIMARY KEY (showtime_id, seat_id)
);`;
$('#k3').textContent = `connection.on('SeatsChanged', msg => {
  const map = cache.get(showtimeId);
  if (msg.version <= map.version) return;     // repetido
  if (msg.version > map.version + 1)          // falta uno
    return cache.refetch(showtimeId);
  cache.apply(msg);
});`;

/* ───────── Arranque ───────── */
const start = saved => {
  ot.openShow(MAIN, false, true); me.openShow(MAIN);
  const L = me.show.layout; ['G8', 'G9'].forEach(x => me.picked.add(x)); me.paint();
  staff.build(); drawTable(); showView('me'); loadRoom(0);
  if (saved?.plan && ROOMS[saved.i]) { $(`#rtabs [data-i="${saved.i}"]`).click(); $('#plan').value = saved.plan; $('#numb').value = saved.n; $('#spac').value = saved.s; drawRoom(); }
  setInterval(() => { me.tick(); ot.tick(); drawTable(); }, 500);
  setInterval(() => running || server.sweep(), 15000);
};
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ i: lab.i, plan: $('#plan').value, n: $('#numb').value, s: $('#spac').value }));
if (hot?.ready) hot.ready(start); else start(hot?.data);
window.demo = { trace, server, me, ot, staff, ROOMS, parsePlan, PLAY };          // para las pruebas y para curiosear en la consola
}
