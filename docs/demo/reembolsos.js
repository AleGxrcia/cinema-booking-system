/* Cancelar y devolver: el plano de la sala es el tablero. Reglas de 01 RN-SHW-020, RN-RES-023 y RN-PAY-013 a 016; proceso de 03 §4.6 y §5.3. */
addDemo({
  id: 'reembolsos', tab: 'Reembolsos',
  title: 'Devolver el dinero sin perder a nadie',
  lead: 'Cancela una función ya vendida y mira cómo cada reserva recupera su dinero, incluso con el banco fallando. Toca una butaca para ver su historia.',
  html: `<div data-x="sc"></div><div class="cols rf">
    <div class="panel occ" data-x="room"><div class="row"><label class="vh" for="b-show">Función</label><select id="b-show"></select><button class="btn risk" data-x="go">Cancelar la función</button></div>
      <p class="err" data-x="ask" role="status" hidden></p>
      <div data-x="nums" class="facts f3"></div><div class="mbar" data-x="bar" role="img"></div><div data-x="map"></div>
      <div class="key ky2"><span><i data-i></i>Vendida</span><span><i class="held" data-i></i>Devolución en marcha</span><span><i class="in" data-i></i>Dinero devuelto</span><span><i class="rev" data-i></i>La revisa una persona</span><span><i class="x" data-i></i>Sin vender</span></div></div>
    <div class="side"><div class="panel"><div class="row" style="justify-content:space-between"><h2>El banco</h2><span class="note" data-x="clk"></span></div><div class="sw"><div class="tabs" role="group" aria-label="Cómo responde el banco" data-x="bank"><button data-b="ok" aria-selected="true">Responde</button><button data-b="flaky" aria-selected="false">Falla a ratos</button><button data-b="down" aria-selected="false">Caído</button></div><button class="btn" data-x="wk" aria-pressed="false">Apagar el proceso de reembolsos</button></div></div>
      <div class="panel" data-x="info"></div><div data-x="tr"></div></div></div>`,
  mount(root) {
    const x = k => $(`[data-x=${k}]`, root), WAITS = [1, 5, 15, 60, 240], trace = new Trace(x('tr'), [['me', 'Tú'], ['shw', 'Función'], ['bkg', 'Reservas'], ['pay', 'Pagos'], ['bank', 'Banco'], ['not', 'Avisos']]);
    const runs = new Map(); let show = mundo.shows.find(s => s.key === '0|casa|1'), sm, sel = null, bank = 'ok', worker = true, busy = false, ask = false, tab = 'inbox', luck = rnd(41);
    const run = (s = show) => {
      if (!runs.has(s.id)) runs.set(s.id, { clock: 0, mails: 0, sent: new Map(), wire: 0, books: bookingsOf(s).map((b, i) => ({ ...b, st: 'Confirmed', attempts: 0, next: 0, refund: 0, log: [['Antes', 'Reserva confirmada y pagada']], total: totalOf(b), hard: i === 6 })) });
      return runs.get(s.id);
    };
    const fees = b => PRICING.fee * b.lines.length, open = b => ['Requested', 'Processing', 'Failed'].includes(b.st);
    const at = r => r.clock < 60 ? `+${r.clock} min` : `+${Math.floor(r.clock / 60)} h ${r.clock % 60} min`;
    const note = (r, b, t) => b.log.push([at(r), t]);

    /* ── Dibujo ── */
    const build = () => {
      const rm = ROOMS[show.room]; x('room').className = 'panel occ ' + rm.theme; sm?.destroy(); x('map').innerHTML = '';
      root.querySelectorAll('[data-i]').forEach(i => i.innerHTML = use(rm.style));
      sm = new SeatMap(x('map'), rm, rm.layout, { always: true, label: `Reembolsos de la ${rm.name}`, onTap: s => { const b = run().books.find(b => b.lines.some(l => l.seat === s.seatId) && b.st !== 'Freed'); if (b) { sel = b; draw(); } } });
      const list = mundo.shows.filter(s => s.sold || runs.has(s.id)); $('#b-show').innerHTML = list.sort((a, b) => a.start - b.start).map(s => `<option value="${s.id}" ${s === show ? 'selected' : ''}>${hhmm(s.start)}, ${mundo.film(s.film).title}, ${ROOMS[s.room].name}</option>`).join('');
      draw();
    };
    const CLS = { Confirmed: '', Requested: 'held', Processing: 'held', Failed: 'held', Succeeded: 'in', ManualReview: 'rev' };
    const TXT = { Confirmed: 'vendida', Requested: 'devolución pedida', Processing: 'en el banco', Failed: 'el banco falló, se reintenta', Succeeded: 'dinero devuelto', ManualReview: 'la revisa una persona' };
    const draw = () => {
      const r = run(), by = new Map(r.books.flatMap(b => b.lines.map(l => [l.seat, b]))), sum = f => r.books.filter(f).reduce((t, b) => t + b.refund, 0);
      sm.paint(s => { const b = by.get(s.seatId); return !b || b.freed && b.st === 'Succeeded' ? { cls: 'x', text: b ? 'libre otra vez' : 'sin vender', off: !b } : { cls: CLS[b.st], text: TXT[b.st] }; });
      root.querySelectorAll('.pickd').forEach(e => e.classList.remove('pickd')); sel?.lines.forEach(l => sm.btn.get(l.seat)?.classList.add('pickd'));
      const done = sum(b => b.st === 'Succeeded'), wait = sum(open), man = sum(b => b.st === 'ManualReview'), all = done + wait + man;
      x('nums').innerHTML = [[money(done).replace('.00', ''), 'devueltos'], [money(all - done).replace('.00', ''), 'por devolver'], [r.mails, 'correos enviados']].map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('');
      x('bar').innerHTML = all ? `<u style="width:${done * 100 / all}%"></u><u class="w" style="width:${wait * 100 / all}%"></u><u class="r" style="width:${man * 100 / all}%"></u>` : ''; x('bar').setAttribute('aria-label', `${money(done)} devueltos de ${money(all)}`);
      const c = show.status === 'Cancelled'; x('go').textContent = c ? 'Empezar de nuevo' : ask ? 'Sí, cancelar y devolver' : 'Cancelar la función'; x('go').className = 'btn' + (c ? '' : ' risk'); x('go').disabled = busy;
      x('ask').hidden = !ask; if (ask) x('ask').innerHTML = `Afecta a <b>${r.books.filter(b => b.st === 'Confirmed').length} reservas</b>. Se devolverán <b>${money(r.books.filter(b => b.st === 'Confirmed').reduce((t, b) => t + b.total, 0))}</b>, con el cargo por servicio.`;
      x('clk').textContent = `Reloj simulado: ${at(r)}`; x('wk').textContent = worker ? 'Apagar el proceso de reembolsos' : 'Encenderlo otra vez'; x('wk').setAttribute('aria-pressed', !worker); x('wk').className = 'btn' + (worker ? '' : ' on');
      info(r);
    };
    const info = r => {
      const man = r.books.filter(b => b.st === 'ManualReview'), wait = r.books.filter(b => b.st === 'Failed');
      if (sel) {
        x('info').innerHTML = `<div class="bk"><div class="row" style="justify-content:space-between"><h3>Reserva <code>${esc(sel.code)}</code></h3><button class="btn" data-a="close">Cerrar</button></div><p class="note">${esc(sel.mine ? 'Tu compra' : sel.who)}, ${list(sel.lines.map(l => l.seat))}. Pagó ${money(sel.total)}</p><ul class="tml">${sel.log.map(([a, t]) => `<li><b>${a}</b><span>${esc(t)}</span></li>`).join('')}</ul>${sel.st === 'Confirmed' && show.status !== 'Cancelled' ? '<button class="btn" data-a="mine" style="margin-top:12px">Cancelar como cliente</button>' : ''}</div>`;
        return;
      }
      x('info').innerHTML = `<h2>Bandeja de Finanzas</h2>${man.length ? `<ul class="inb">${man.map(b => `<li><span><b>${esc(b.code)}</b>, ${money(b.refund)}. ${b.attempts} intentos: ${b.hard ? 'la tarjeta está cancelada' : 'el banco no responde'}</span><span class="row"><button class="btn" data-r="${b.code}">Reintentar</button><button class="btn" data-m="${b.code}">Lo devolví a mano</button></span></li>`).join('')}</ul>` : `<p class="note" style="margin-top:8px">${wait.length ? `Vacía por ahora. ${wait.length} esperan su próximo intento, en ${Math.max(0, Math.min(...wait.map(b => b.next)) - r.clock)} min.` : 'Vacía. Aquí solo llega lo que el sistema no pudo devolver solo.'}</p>`}`;
    };

    /* ── Pagos: RefundWorker ── */
    const pack = (r, b, reason, amount) => { b.st = 'Requested'; b.refund = amount; b.next = r.clock; b.attempts = 0; b.key = `${b.code}:${reason}`; r.mails++; note(r, b, reason === 'ShowtimeCancelled' ? `El cine canceló la función. Boletos anulados y correo enviado` : 'Se cancela a petición del cliente. Boletos anulados'); };
    /** El banco recuerda cada clave: pedir dos veces lo mismo devuelve el mismo reembolso y el dinero sale una vez. */
    const bankRefund = (r, b) => {
      if (r.sent.has(b.key)) return { ok: true, again: true };
      if (b.hard) return { ok: false, why: 'card_closed' };
      if (bank === 'down' || bank === 'flaky' && luck() < .5) return { ok: false, why: 'gateway_unavailable' };
      r.sent.set(b.key, b.refund); r.wire += b.refund; return { ok: true };
    };
    const settle = (r, b, res) => {
      b.attempts++;
      if (res.ok) { b.st = 'Succeeded'; r.mails++; note(r, b, `${res.again ? 'El banco ya lo había hecho: no paga dos veces. ' : ''}Devueltos ${money(b.refund)}`); mundo.emit('reembolso', b); return; }
      if (b.attempts > WAITS.length) { b.st = 'ManualReview'; note(r, b, 'Se agotaron los reintentos. Pasa a Finanzas'); return; }
      b.st = 'Failed'; b.next = r.clock + WAITS[b.attempts - 1]; note(r, b, `Intento ${b.attempts}: ${res.why === 'card_closed' ? 'tarjeta cancelada' : 'el banco no responde'}. Otro en ${WAITS[b.attempts - 1]} min`);
    };
    /** Una vuelta: lo que toca ahora, de tres en tres; si no toca nada, el reloj salta al siguiente intento. */
    const turn = (r = run()) => {
      const due = r.books.filter(b => (b.st === 'Requested' || b.st === 'Failed') && b.next <= r.clock).slice(0, 3);
      if (due.length) { due.forEach(b => settle(r, b, bankRefund(r, b))); return due; }
      const later = r.books.filter(b => b.st === 'Failed'); if (later.length) { r.clock = Math.min(...later.map(b => b.next)); return []; }
      return null;
    };
    let hold = false; setInterval(() => { if (worker && !hold && !root.hidden && turn()) draw(); }, 260);
    const settled = async () => { while (run().books.some(b => ['Requested', 'Failed'].includes(b.st))) { if (window.demoPace === 0) { turn(); } else await sleep(120); } draw(); };

    /* ── Acciones ── */
    const cancel = async (s = show, far = false) => {
      const r = run(s), live = r.books.filter(b => b.st === 'Confirmed'), first = live[0];
      ask = false; sel = null; hold = true; trace.start(`Se cancela la función de las ${hhmm(s.start)}`);
      if (!far) await trace.step('me', 'shw', 'La cancelas por una avería del proyector', `POST /admin/showtimes/{id}/cancel\n\n${json({ reason: 'TechnicalFailure' })}`);
      s.status = 'Cancelled'; const row = mundo.film(s.film).shows[s.i]; row.off = true; if (!far) mundo.emit('cancelada', s);
      await trace.step('shw', 'bkg', 'Reservas cierra la venta en ese instante', `ShowtimeCancelledV1 ${json({ showtimeId: s.id, reason: 'TechnicalFailure' })}`, { push: true });
      for (const b of live) { pack(r, b, 'ShowtimeCancelled', b.total); if (live.indexOf(b) % 4 === 0) { draw(); await sleep(window.demoPace === 0 ? 0 : 70); } }
      draw();
      if (first) {
        await trace.step('bkg', 'pay', `${live.length} peticiones de reembolso, una por reserva`, `-- una transacción por reserva: si algo se cae, sigue por donde iba\nBookingCancellationRequestedV1 ${json({ bookingCode: first.code, refundAmount: first.total, reason: 'ShowtimeCancelled' })}`, { push: true });
        await trace.step('bkg', 'not', `${live.length} correos: disculpa, importe y plazo`, null, { push: true });
        await trace.step('pay', 'bank', 'Pide cada devolución con una clave propia', `INSERT INTO payments.refunds (request_key, amount, status) VALUES ('${first.key}', ${first.total}, 'Requested')\nON CONFLICT (request_key) DO NOTHING;   -- el evento puede llegar dos veces\n\nPOST /refunds   Idempotency-Key: ${first.key}`);
      }
      hold = false;
    };
    const wrap = async () => {
      const r = run(), ok = r.books.filter(b => b.st === 'Succeeded'), man = r.books.filter(b => b.st === 'ManualReview');
      if (ok.length) await trace.step('bank', 'pay', `Devuelto: ${money(ok.reduce((t, b) => t + b.refund, 0))} en ${ok.length} reserva${ok.length > 1 ? 's' : ''}`, null, { reply: true });
      if (ok.length) await trace.step('pay', 'bkg', `${ok.length > 1 ? 'Cada' : 'La'} reserva pasa a «Refunded» y sale el último correo`, 'RefundSucceededV1 → BookingRefundedV1', { push: true });
      if (man.length) await trace.step('pay', 'me', `${man.length === 1 ? 'Una queda' : `${man.length} quedan`} en tu bandeja: ${list(man.map(b => b.code))}`, `RefundFailedV1 ${json({ reason: man[0].hard ? 'card_closed' : 'gateway_unavailable', attempts: man[0].attempts })}`, { bad: true });
      say('Reembolsos terminados');
    };
    const reset = (s = show) => { runs.delete(s.id); s.status = 'Published'; mundo.film(s.film).shows[s.i].off = false; mundo.emit('programa', s.key); sel = null; ask = false; };
    const customer = async b => {
      const r = run(), back = b.total - fees(b); sel = b; hold = true; b.freed = true;
      trace.start(`Cancela ${b.mine ? 'tu compra' : b.who.split(' ')[0]}, no el cine`);
      await trace.step('me', 'bkg', 'Faltan más de 2 horas y nadie ha entrado: se puede', `POST /bookings/${b.code}/cancel`);
      await trace.step('bkg', 'bkg', `Devuelve ${money(back)}. El cargo de ${money(fees(b))} no, según la política que aceptó al comprar`, json({ ticketsRefund: back, serviceFeeRefund: 0, policy: 'guardada en la reserva (RN-PAY-017)' }));
      pack(r, b, 'CustomerCancelled', back); draw();
      await trace.step('bkg', 'bkg', `${list(b.lines.map(l => l.seat))} vuelven a la venta al momento`, "DELETE FROM bookings.seat_allocations WHERE booking_id = @Id;\nSeatsChanged → Available", { push: true });
      await trace.step('bkg', 'pay', 'Pide el reembolso', `BookingCancellationRequestedV1 ${json({ bookingCode: b.code, refundAmount: back, reason: 'CustomerCancelled' })}`, { push: true }); hold = false;
      await settled(); await wrap();
    };
    const guard = f => async (...a) => { if (busy) return; busy = true; draw(); try { await f(...a); } finally { busy = false; draw(); } };
    const setBank = m => { bank = m;[...x('bank').children].forEach(b => b.setAttribute('aria-selected', b.dataset.b === m)); };
    x('bank').onclick = e => e.target.dataset.b && setBank(e.target.dataset.b);
    x('wk').onclick = () => { worker = !worker; draw(); };
    x('go').onclick = guard(async () => { if (show.status === 'Cancelled') { reset(); return; } if (!ask) { ask = true; trace.start('Antes de cancelar'); await trace.step('me', 'shw', '¿A quién afecta?', 'GET /admin/showtimes/{id}/cancellation-impact'); return; } await cancel(); if (worker) { await settled(); await wrap(); } });
    $('#b-show').onchange = e => { show = mundo.shows.find(s => s.id === e.target.value); sel = null; ask = false; build(); };
    x('info').onclick = guard(async e => {
      const d = e.target.dataset, r = run(), b = r.books.find(b => b.code === (d.r ?? d.m));
      if (d.a === 'close') sel = null; else if (d.a === 'mine') await customer(sel);
      else if (d.r) { trace.start(`Reintentar ${d.r}`); await trace.step('me', 'pay', 'Pides otro intento', `POST /admin/refunds/{id}/retry`); b.st = 'Processing'; draw(); await pause(500); const res = bankRefund(r, b); b.attempts = res.ok ? b.attempts : WAITS.length; settle(r, b, res); await trace.step('bank', 'pay', res.ok ? 'Esta vez sí' : 'Sigue fallando: vuelve a la bandeja', null, { reply: true, bad: !res.ok }); }
      else if (d.m) { trace.start(`Resolver ${d.m}`); await trace.step('me', 'pay', 'Lo devolviste por transferencia y lo dejas anotado', `POST /admin/refunds/{id}/resolve\n\n${json({ notes: 'Transferencia a la cuenta del cliente' })}`); b.st = 'Succeeded'; r.mails++; note(r, b, 'Finanzas lo devolvió por transferencia'); }
    });
    const act = f => async () => { if (busy) return; busy = true; try { await f(); } finally { busy = false; hold = false; draw(); } };
    const main = () => { show = mundo.shows.find(s => s.key === '0|casa|1'); reset(); worker = true; build(); };
    scenes(x('sc'), {
      all: ['Se cancela una función', act(async () => { main(); setBank('ok'); await pause(700); await cancel(); await settled(); await wrap(); })],
      flaky: ['El banco falla a ratos', act(async () => { main(); setBank('flaky'); await pause(500); await cancel(); await settled(); await wrap(); setBank('ok'); })],
      crash: ['Se cae a mitad', act(async () => {
        main(); setBank('ok'); await pause(500); await cancel(); hold = true;
        const r = run(); for (let i = 0; i < 2; i++) { turn(); draw(); await pause(400); }
        const b = r.books.find(b => b.st === 'Requested' && !b.hard); r.sent.set(b.key, b.refund); r.wire += b.refund; worker = false; sel = b; draw();   // el banco pagó, pero nadie apuntó la respuesta
        trace.start('El servidor se apaga en el peor momento');
        await trace.step('bank', 'pay', `El banco devolvió lo de ${b.code}, pero no quedó nadie para apuntarlo`, null, { bad: true, reply: true }); await pause(2200);
        worker = true; await trace.step('pay', 'pay', 'Vuelve a arrancar. Lo pendiente está en la tabla, no en memoria', "SELECT … FROM payments.refunds\n WHERE status IN ('Requested','Failed') AND next_attempt_at <= @Now\n   FOR UPDATE SKIP LOCKED;");
        await trace.step('pay', 'bank', `Repite ${b.code} con la misma clave`, `Idempotency-Key: ${b.key}`); hold = false; await settled();
        await trace.step('bank', 'pay', 'El banco reconoce la clave: el dinero salió una sola vez', json({ salioDelBanco: r.wire, devuelto: r.books.filter(b => b.st === 'Succeeded').reduce((t, b) => t + b.refund, 0) }), { reply: true, open: true });
      })],
      cust: ['Cancela el cliente', act(async () => { main(); setBank('ok'); await pause(500); const bs = run().books; await customer(bs.find(b => b.mine) ?? bs.find(b => b.lines.length === 2)); })],
    });
    mundo.on('compra', () => { if (show.status !== 'Cancelled') { runs.forEach((r, id) => { const s = mundo.shows.find(s => s.id === id); if (s.status !== 'Cancelled' && r.books.every(b => b.st === 'Confirmed')) runs.delete(id); }); build(); } });
    mundo.on('cancelada', s => { if (s !== show || !busy) if (s.sold) { show = s; build(); if (run(s).books.some(b => b.st === 'Confirmed')) cancel(s, true).then(draw); } });
    this.onshow = build;
    const gone = mundo.shows.find(s => s.status === 'Cancelled' && s.sold); if (gone) show = gone;
    build(); if (gone) cancel(gone, true).then(draw);
    else { trace.start('Elige una función o una situación'); trace.step('me', 'bkg', 'Pide las reservas de esta función', 'GET /admin/bookings?showtimeId={id}&status=Confirmed'); trace.step('bkg', 'me', `200: ${run().books.length} reservas`, null, { reply: true }); }
    root.ref = { run, turn, cancel, reset, settle, bankRefund, setBank, get show() { return show; }, WAITS, set worker(v) { worker = v; }, set hold(v) { hold = v; } };
  },
});
