/* Reserva de butacas: dos compradores, la pantalla del personal y el constructor de salas. */
addDemo({ id: 'reserva', tab: 'Reserva', raw: true, html: `
<section class="band top"><div class="in">
  <h1>Reservar una butaca, por fuera y por dentro</h1>
  <p class="lead">Dos personas compran para la misma función. Toca las butacas como en la app real y mira qué viaja al servidor, qué se guarda y qué ve la otra persona.</p>
  <p class="auto" id="auto">O deja que la demo lo haga sola:</p>
  <div class="row scen" id="scen" role="group" aria-labelledby="auto">
    <button class="btn on" data-s="ok">Compra completa</button>
    <button class="btn" data-s="live">Otra persona se adelanta</button>
    <button class="btn" data-s="race">Los dos a la vez</button>
    <button class="btn" data-s="ttl">Se acaba el tiempo</button>
    <button class="btn" data-s="no">El banco rechaza</button>
    <button class="btn" data-s="late">El pago llega tarde</button>
  </div>
  <div class="bench" id="bench" data-v="me">
    <div class="tabs" role="tablist" aria-label="Qué pantalla ver" id="views">
      <button role="tab" class="t-me" data-v="me" aria-selected="true">Tú</button>
      <button role="tab" data-v="ot" aria-selected="false">Otra persona</button>
      <button role="tab" data-v="st" aria-selected="false">Personal</button>
      <button role="tab" class="t-in" data-v="in" aria-selected="false">Por dentro</button>
    </div>
    <div class="pane p-me"><p class="cap">Tú</p><div class="ph" id="c-me"></div><button class="now" data-goin></button></div>
    <div class="pane p-ot"><p class="cap">Otra persona</p><div class="ph" id="c-ot"></div><button class="now" data-goin></button></div>
    <div class="pane p-st"><p class="cap">Personal del cine</p><div class="ph" id="c-st"></div><button class="now" data-goin></button></div>
    <div class="pane p-in"><p class="cap">Por dentro</p>
      <div class="box trace" id="trace"></div>
    </div>
  </div>
</div></section>

<section class="band rooms brass" id="salas"><div class="in">
  <h2>Cada sala es un texto que se convierte en plano</h2>
  <p class="lead">Una letra es una butaca y un punto es un hueco. Edita el texto y la sala cambia al momento, con las mismas reglas que aplicará el servidor antes de publicarla.</p>
  <div class="shop">
    <div class="tabs" role="tablist" aria-label="Salas" id="rtabs"></div>
    <div class="ed">
      <label for="plan">Plano de la sala<textarea id="plan" spellcheck="false" autocapitalize="characters" autocomplete="off"></textarea></label>
      <div class="two">
        <label for="numb">Numerar<select id="numb"><option value="RightToLeft">Desde la derecha</option><option value="LeftToRight">Desde la izquierda</option></select></label>
        <label for="spac">Separación<select id="spac"><option value="Even">Uniforme</option><option value="Pairs">De dos en dos</option></select></label>
      </div>
      <p style="font-size:15px;color:var(--soft)"><b style="color:var(--ink)">S</b> estándar, <b style="color:var(--ink)">P</b> preferente, <b style="color:var(--ink)">V</b> VIP o reclinable, <b style="color:var(--ink)">W</b> silla de ruedas, <b style="color:var(--ink)">C</b> acompañante, <b style="color:var(--ink)">.</b> hueco</p>
      <div class="err" id="perr" role="status"></div>
      <div class="row"><button class="btn" id="undo">Volver al original</button><button class="btn" id="copy">Copiar como JSON</button></div>
    </div>
    <div class="room">
      <div class="row" style="padding:12px 18px 0;justify-content:space-between"><h3 id="rname"></h3><label class="chk"><input type="checkbox" id="gridon">Ver la cuadrícula</label></div>
      <div id="rmap"></div>
      <div class="facts" id="facts"></div>
      <div class="insp" id="insp" aria-live="polite"></div>
    </div>
  </div>
</div></section>

<section class="band dark" id="recorrido"><div class="in">
  <h2>El recorrido, del toque al boleto</h2>
  <table class="stack">
    <thead><tr><th>Paso</th><th>Qué hace el navegador</th><th>Qué hace la API</th><th>Qué queda guardado</th><th>Qué ven los demás</th></tr></thead>
    <tbody id="walk"></tbody>
  </table>
</div></section>

<section class="band" id="piezas"><div class="in">
  <h2>Tres reglas lo sostienen todo</h2>
  <div class="three">
    <article><h3>El navegador elige, pero no aparta</h3><p>Marcar una butaca es local. Se pide el bloqueo de todas juntas al pulsar «Continuar», y no se dibuja como tuya hasta que el servidor contesta.</p><div class="cd"><pre id="k1"></pre></div></article>
    <article><h3>La base de datos decide</h3><p>La clave primaria es función más butaca. Dos filas iguales no pueden existir, aunque falle todo lo demás. Una fila vencida se borra en el siguiente intento.</p><div class="cd"><pre id="k2"></pre></div></article>
    <article><h3>SignalR avisa, pero no decide</h3><p>El aviso sale después del commit. Si se pierde uno, el número de versión lo delata y el navegador vuelve a pedir el mapa.</p><div class="cd"><pre id="k3"></pre></div></article>
  </div>
</div></section>
`, mount() {
/* ───────── Películas, funciones y precios ───────── */
const TICKETS = { ADULT: 'Adulto', CHILD: 'Niño (≤ 11)', SENIOR: 'Adulto mayor', COMPANION: 'Acompañante' };
const priceOf = (b, l) => PRICING.line({ ticket: l.type, seat: l.seat.seatType, ...b.ctx }, b.rules).price;      // precio congelado al apartar (RN-PRC-006)
const FEE = PRICING.fee, HOLD = 8 * 60e3, PAY = 10 * 60e3, MAX = 10;
const MAIN = '0|casa|1';

const trace = new Trace($('#trace'), [['me', 'Tú'], ['ot', 'Otra persona'], ['api', 'API .NET'], ['db', 'Postgre&shy;SQL'], ['bank', 'Banco']], {
  extra: '<div class="db"><h3>Tabla seat_allocations <span id="ver"></span></h3><ul id="alloc"></ul></div>',
  onStep: (title, text) => document.querySelectorAll('[data-goin]').forEach(x => x.innerHTML = `<b>${esc(title)}.</b> ${esc(text)} <u>Ver por dentro</u>`),
});

/* ───────── Servidor simulado: mismas reglas que 03 §4.5 ───────── */
const server = {
  skew: 0, shows: new Map(), bookings: new Map(), clients: [],
  now() { return Date.now() + this.skew; },
  show(id) {
    if (this.shows.has(id)) return this.shows.get(id);
    const [d, f, i] = id.split('|'), film = FILMS.find(x => x.id === f), [time, r, format] = film.shows[i], room = ROOMS[r];
    const s = { id, film, time, format, room, layout: room.layout, day: DAYS[d], version: 41, alloc: new Map(), queue: Promise.resolve(), waiting: 0 };
    seedSold(id).forEach(x => s.alloc.set(x, { status: 'Sold', seed: true }));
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
    const lines = b.lines.map(l => ({ seatId: l.seat.seatId, seatType: l.seat.seatType, ticketTypeCode: l.type, price: { amount: priceOf(b, l), currency: 'DOP' } }));
    const tickets = lines.reduce((t, l) => t + l.price.amount, 0), fee = FEE * lines.length, total = tickets + fee;
    const tax = cents(lines.reduce((t, l) => t + itbis(l.price.amount), itbis(fee)));     // ITBIS línea a línea; el cargo es una línea (01 Anexo B)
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
      const b = { id: crypto.randomUUID(), showId, status: 'Held', until: this.now() + HOLD, attempts: 0, code: null, owner: c, rules: PRICING.rules, ctx: priceCtx(s.day, s.time, s.format), lines: seats.map(seat => ({ seat, type: seat.seatType === 'Companion' ? 'COMPANION' : 'ADULT' })) };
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
  sheet(title, text, yes, no) { this.closeSheet(); const d = document.createElement('div'); d.className = 'sheet'; d.innerHTML = `<div role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${esc(title)}</h3><p>${esc(text)}</p><button class="btn main wide" data-a="yes">${yes}</button><button class="btn wide" data-a="nope">${no}</button></div>`; this.el.append(d); $('button', d).focus({ preventScroll: true }); }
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
    if (b.status === 'Confirmed') { this.go('done'); announce(b); }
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
    const s = this.showId && this.show, when = s && `${shortDay(s.day)}, ${h12(s.time)} · ${s.room.name}`, clock = `<span class="clock" aria-label="Tiempo restante">${mmss(this.left)}</span>`, el = this.el;
    if (this.view === 'films') {
      const f = FILMS[0];
      el.innerHTML = `<div class="bd"><div class="hero">${`<svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use href="#${f.art}" width="200" height="300"/></svg>`}<div><h3>Cine Andino</h3><p style="font-size:15px">Santo Domingo</p></div></div>
        <div class="days" role="group" aria-label="Día">${DAYS.map((d, i) => `<button data-a="day:${i}" aria-pressed="${i === this.day}">${i ? new Intl.DateTimeFormat('es-DO', { weekday: 'long' }).format(d) : 'mañana'}<b>${d.getDate()}</b></button>`).join('')}</div>
        ${FILMS.map(f => `<article class="film"><svg viewBox="0 0 200 300" aria-hidden="true"><use href="#${f.art}" width="200" height="300"/></svg><div><h3>${f.title}</h3><p>${f.info}</p><div class="times">${billboard(f, this.day).map(([t, r, x, i]) => `<button class="${ROOMS[r].theme}" data-a="show:${this.day}|${f.id}|${i}"><b>${h12(t)}</b>${ROOMS[r].name}, ${x.split(' ')[0]}</button>`).join('')}</div></div></article>`).join('')}</div>`;
    } else if (this.view === 'map') {
      const L = s.layout, types = [...new Set(L.seats.map(x => x.seatType))];
      const main = types.filter(t => !/W|C/.test(t[0]));
      el.innerHTML = this.head(s.film.title, when, ico('big', 'zoom', 'Ampliar o reducir la sala')) + `<div class="bd map ${s.room.theme}"><div class="m"></div><p class="hint"></p>
        <div class="key">${main.map((t, i) => `<span><i class="${t === 'Preferred' ? 'P' : 'n'}">${use(s.room.style)}</i>${t === 'Preferred' ? 'Preferente' : s.room.styleName}</span>`).join('')}${L.seats.some(x => x.seatType === 'WheelchairSpace') ? `<span><i class="wc" style="--c:40px">${use('ico-w')}</i>Silla de ruedas</span><span><i class="wc" style="--c:40px">${use('ico-c')}</i>Acompañante</span>` : ''}
        <span><i>${use(s.room.style)}</i>Libre</span><span><i class="on">${use(s.room.style)}</i>Elegida</span><span><i class="x">${use(s.room.style)}</i>Ocupada</span></div></div>
        <footer><div class="row"><p class="pick" aria-live="polite"></p><button class="btn main" data-a="next">Continuar</button></div></footer>`;
      this.sm = new SeatMap($('.m', el), s.room, L, { onTap: x => this.tap(x), label: `Butacas de la ${s.room.name}` });
      const sync = () => { const b = $('[data-a=zoom]', el); b.style.visibility = this.sm?.canZoom ? '' : 'hidden'; $('svg', b).innerHTML = icon[this.sm?.big ? 'small' : 'big']; $('.hint', el).textContent = this.sm?.small ? 'Toca la sala para acercarte y elegir' : ''; $('.hint', el).hidden = !this.sm?.small; };
      this.sm.onsize = sync; sync(); this.paint();
    } else if (this.view === 'tickets') {
      const v = server.view(this.booking), t = v.totals, keepEmail = this.email;
      el.innerHTML = this.head('Tus boletos', when, clock) + `<div class="bd ${s.room.theme}">${this.booking.lines.map(l => { const id = l.seat.seatId, opts = l.seat.seatType === 'Companion' ? ['COMPANION', 'ADULT'] : ['ADULT', 'CHILD', 'SENIOR']; return `<div class="ln"><span class="num">${id}</span><select id="${this.id}-t-${id}" data-type="${id}" aria-label="Boleto de ${id}">${opts.map(o => `<option value="${o}" ${o === l.type ? 'selected' : ''}>${TICKETS[o]}</option>`).join('')}</select><span class="amt">${money(priceOf(this.booking, l))}</span></div>`; }).join('')}
        <dl class="sum"><dt>Cargo por servicio (${v.lines.length})</dt><dd>${money(t.serviceFee)}</dd><dt>ITBIS incluido</dt><dd>${money(t.tax)}</dd><dt class="t">Total</dt><dd class="t">${money(t.total)}</dd></dl>
        <label class="fld" for="${this.id}-em">Correo para enviarte los boletos<input id="${this.id}-em" type="email" required value="${esc(keepEmail)}"></label>
        <label class="chk"><input type="checkbox" class="terms" id="${this.id}-ok" ${this.terms ? 'checked' : ''}>Acepto los términos de compra</label></div>
        <footer><button class="btn main wide" data-a="pay">Pagar ${money(t.total)}</button></footer>`;
    } else if (this.view === 'bank') {
      const v = server.view(this.booking);
      el.innerHTML = `<div class="bank"><p>Página del banco, simulada</p><p class="amt">${money(v.totals.total)}</p><p>Cine Andino · ${v.lines.length} boletos</p><p>En la app real, aquí termina nuestra web y empieza la del proveedor de pagos. La tarjeta se escribe allí.</p><span style="flex:1"></span><button class="btn main wide" data-a="bank:ok">Aprobar el pago</button><button class="btn wide" data-a="bank:no">Rechazar la tarjeta</button><button class="btn wide" data-a="unpay">Volver al cine</button></div>`;
    } else if (this.view === 'wait') {
      el.innerHTML = `<div class="mid"><div class="spin"></div><h3>Confirmando tu pago</h3><p>No cierres esta pantalla. Si tardamos, te escribimos al correo.</p></div>`;
    } else if (this.view === 'done') {
      const b = this.booking;
      el.innerHTML = `<header><div><h3>Listo, disfruta la película</h3><p>Los boletos también van a ${esc(this.email)}</p></div></header><div class="bd"><div class="tks" tabindex="0" aria-label="Boletos">${b.tickets.map(t => `<article class="tk"><div class="art"><svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use href="#${s.film.art}" width="200" height="300"/></svg></div><div class="tx"><h3>${s.film.title}</h3><p>${dayName(s.day)}, ${h12(s.time)} · ${s.format}</p><div class="big3"><span>Sala<b>${s.room.name.slice(5)}</b></span><span>Butaca<b>${t.seat.label}</b></span><span>Boleto<b>${TICKETS[t.type].split(' (')[0]}</b></span></div></div><div class="cut"><i></i></div><div class="qr">${qrSvg(t.qr, t.seat.label)}<code>${b.code}</code></div></article>`).join('')}</div></div><footer><button class="btn wide" data-a="home">Volver a la cartelera</button></footer>`;
    } else if (this.view === 'refund') {
      el.innerHTML = `<div class="mid"><h3>Te devolvemos el dinero</h3><p>El pago llegó cuando otra persona ya tenía tus butacas. Devolvemos el 100 %, sin que tengas que pedirlo.</p><button class="btn main" data-a="again">Elegir otras butacas</button></div>`;
    } else if (this.view === 'expired') {
      el.innerHTML = `<div class="mid"><h3>Se acabó el tiempo</h3><p>Tus butacas volvieron a estar libres para todos. No se te cobró nada.</p><button class="btn main" data-a="again">Volver a elegir</button></div>`;
    }
  }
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
  running = true; document.querySelectorAll('#scen button').forEach(b => { b.disabled = true; b.classList.toggle('on', b === e.target); });
  try { await PLAY[k](); } finally { running = false; document.querySelectorAll('#scen button').forEach(b => b.disabled = false); }
};

/** La compra aparece también en la puerta, en la factura y en los reembolsos. */
function announce(b) {
  const s = server.show(b.showId);
  mundo.buy({ code: b.code, who: b.owner.name, showId: b.showId, time: s.time, day: s.day, room: s.room, film: s.film, lines: b.tickets.map(t => ({ seat: t.seat.label, seatType: t.seat.seatType, type: t.type, price: priceOf(b, t), qr: t.qr })) });
}
mundo.on('programa', id => server.shows.delete(id));                      // cambió de hora o de sala, sin ventas

/* ───────── Pestañas ───────── */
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
} });
