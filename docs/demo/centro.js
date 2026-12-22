'use strict';
/* El «mundo» que comparten las demos y el paso de una a otra. */
const min = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const hhmm = m => { m = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const pause = ms => sleep(window.demoPace === 0 ? 0 : ms ?? 900);
const TOMORROW = DAYS[0];
const ART = (id, cls = '') => `<svg class="${cls}" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use href="#po-${id}" width="200" height="300"/></svg>`;

/** Las funciones de mañana y lo que pasa en una demo y se nota en otra. */
let _nudge = null;
/** Varios toques seguidos en los botones de hora son un solo cambio: se ve al momento y se envía al parar. */
const nudge = (s, box, btn, { ok, busy, send }) => {
  const k = btn.dataset.k ?? 'start', at = [...box.querySelectorAll('[data-d]')].indexOf(btn);
  if (_nudge?.s !== s) { clearTimeout(_nudge?.t); _nudge = { s, next: {} }; }
  const me = _nudge, to = { ...me.next, [k]: (me.next[k] ?? s[k]) + +btn.dataset.d };
  if (ok({ ...s, ...to })) me.next = to;
  btn.parentElement.querySelector('b').textContent = hhmm(me.next[k] ?? s[k]); clearTimeout(me.t);
  const go = async () => { if (busy()) { me.t = setTimeout(go, 150); return; } if (_nudge === me) _nudge = null; await send(me.next); if (box.contains(document.activeElement) || document.activeElement === document.body) box.querySelectorAll('[data-d]')[at]?.focus({ preventScroll: true }); };
  me.t = setTimeout(go, 420);
};

const mundo = {
  buys: [], shows: [], fns: {},
  on(ev, fn) { (this.fns[ev] ??= []).push(fn); },
  emit(ev, x) { (this.fns[ev] ?? []).forEach(f => f(x)); },
  film: id => FILMS.find(f => f.id === id),
  /** Deja en la cartelera de la reserva lo que se publicó, se movió o se canceló, y avisa a las demás demos. */
  publish(s) {
    const f = this.film(s.film);
    if (s.i == null) { s.i = f.shows.length; f.shows.push([]); s.key = `0|${f.id}|${s.i}`; }
    const row = f.shows[s.i]; row[0] = hhmm(s.start); row[1] = s.room; row[2] = `${s.format} ${s.version}`; row.off = s.status !== 'Published'; if (!row.base || !s.sold) row.fresh = true;
    this.emit('programa', s.key); this.emit('funciones', s);
  },
  buy(b) {
    this.buys.push(b); this.emit('compra', b);
    const n = $('#news'); n.hidden = false;
    n.innerHTML = `Tu compra <b>${esc(b.code)}</b> ya está en las otras demos: <a href="#puerta">úsala en la puerta</a>, <a href="#factura">mira su factura</a> o <a href="#reembolsos">cancélala</a>. <button class="btn" type="button">Cerrar</button>`;
    $('button', n).onclick = () => n.hidden = true;
  },
};
/** De una función de FILMS a una de la programación. key es la misma clave que usa la reserva: día|película|número. */
const toShow = (f, i, status = 'Published') => {
  const [time, room, fmt] = f.shows[i], [format, ...version] = fmt.split(' '), start = min(time), key = `0|${f.id}|${i}`;
  return { id: `${f.id}-${i}`, key, film: f.id, i, room, start: start < 300 ? start + 1440 : start, runtime: f.runtime, ads: 20, clean: 15, format, version: version.join(' '), status, sold: status === 'Published' ? seedSold(key).size : 0, v: 1 };
};
FILMS.forEach(f => f.shows.forEach((_, i) => mundo.shows.push(toShow(f, i))));
/** Las reservas que hay detrás de las butacas vendidas de una función: siempre las mismas, más las tuyas. */
const WHO = ['Ana Peña', 'Luis Marte', 'Carla Núñez', 'Rosa Medina', 'Julio Reyes', 'Elena Cruz', 'Marcos Díaz', 'Nuria Báez', 'Iván Soto', 'Sara Lora', 'Tomás Gil', 'Alba Rosario'];
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const _books = new Map();
function bookingsOf(s) {
  if (!_books.has(s.key)) {
    const next = rnd(hash(s.key) ^ 77), L = ROOMS[s.room].layout, ctx = priceCtx(TOMORROW, hhmm(s.start), s.format), out = [];
    let last = null;
    for (const seat of L.seats.filter(x => seedSold(s.key).has(x.seatId))) {
      const b = out.at(-1), join = b && b.lines.length < 4 && last.rowLabel === seat.rowLabel && Math.abs(last.number - seat.number) === 1;
      const kid = join && next() < .28, type = kid ? 'CHILD' : next() < .1 ? 'SENIOR' : 'ADULT', line = { seat: seat.seatId, seatType: seat.seatType, type, price: PRICING.line({ ...ctx, ticket: type, seat: seat.seatType }).price };
      if (join) b.lines.push(line); else out.push({ code: Array.from({ length: 6 }, () => ABC[Math.floor(next() * ABC.length)]).join(''), who: WHO[Math.floor(next() * WHO.length)], lines: [line] });
      last = seat;
    }
    out.forEach(b => b.lines.forEach((l, i) => l.qr = `t1.${b.code.toLowerCase()}${i}.1.firma`));
    _books.set(s.key, out);
  }
  return [..._books.get(s.key), ...mundo.buys.filter(b => b.showId === s.key).map(b => ({ ...b, mine: true }))];
}
const totalOf = b => b.lines.reduce((t, l) => t + l.price, 0) + PRICING.fee * b.lines.length;
const endOf = s => s.start + s.ads + s.runtime;                            // RN-SHW-005
const freeAt = s => endOf(s) + s.clean;
/** Cartelera de una película: [hora, sala, versión, número]. Lo que se programa en la demo solo existe mañana. */
const billboard = (f, day) => f.shows.map((s, i) => [...s.slice(0, 3), i, s]).filter(([, , , , s]) => day ? !s.fresh || s.base : !s.off).map(x => x.slice(0, 4)).sort((a, b) => (min(a[0]) + 1140) % 1440 - (min(b[0]) + 1140) % 1440);
FILMS.forEach(f => f.shows.forEach(s => s.base = true));

/* ───────── Registro de demos y navegación ───────── */
const DEMOS = [];
/** { id, tab, title, lead, html, mount(root) }; con raw, html trae sus propias franjas. Se monta la primera vez que se abre y conserva su estado. */
const addDemo = d => DEMOS.push(d);

const centro = {
  start() {
    const order = ['inicio', 'salas', 'programacion', 'tarifas', 'reserva', 'puerta', 'reembolsos', 'cierre', 'factura', 'cuadrante', 'archivos'];
    DEMOS.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    const nav = $('#nav'), main = $('#main');
    nav.innerHTML = DEMOS.map(d => `<a href="#${d.id}">${d.tab}</a>`).join('');
    const show = () => {
      const d = DEMOS.find(x => x.id === location.hash.slice(1)) ?? DEMOS[0];
      if (!d.el) {
        d.el = document.createElement('section');
        d.el.className = 'view v-' + d.id;
        d.el.innerHTML = d.raw ? d.html : `<div class="band"><div class="in">${d.title ? `<h1>${d.title}</h1>` : ''}${d.lead ? `<p class="lead">${d.lead}</p>` : ''}${d.html}</div></div>`;
        main.append(d.el);
        d.mount(d.el);
      }
      DEMOS.forEach(x => x.el && (x.el.hidden = x !== d));
      nav.querySelectorAll('a').forEach(a => a.hash === '#' + d.id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
      const cur = $('[aria-current]', nav); nav.scrollTo({ left: cur.offsetLeft - nav.clientWidth / 2 + cur.clientWidth / 2 });
      scrollTo(0, 0);
      d.onshow?.();
    };
    addEventListener('hashchange', show);
    show();
  },
};

/** Botones de «situaciones»: una a la vez, y los demás se apagan mientras corre. */
function scenes(box, plays) {
  box.className = 'row scen'; box.setAttribute('role', 'group');
  box.innerHTML = Object.entries(plays).map(([k, [label]], i) => `<button class="btn${i ? '' : ' go'}" data-s="${k}">${label}</button>`).join('');
  box.onclick = async e => {
    const k = e.target.dataset?.s; if (!k || box.dataset.busy) return;
    box.dataset.busy = 1;
    box.querySelectorAll('button').forEach(b => { b.disabled = true; b.classList.toggle('go', b === e.target); });
    try { await plays[k][1](); } finally { delete box.dataset.busy; box.querySelectorAll('button').forEach(b => b.disabled = false); }
  };
}
