/* Puerta y ocupación en vivo. Una entrada se marca una sola vez y un fallo de red nunca parece un boleto falso (01 §7.6, 03 §4.5.6). */
addDemo({
  id: 'puerta', tab: 'Puerta',
  title: 'La entrada a la sala, en dos puertas a la vez',
  lead: 'Elige un boleto y escanéalo. La sala se llena en directo, y el mismo QR no sirve dos veces.',
  html: `<div data-x="sc"></div>
    <div class="row tkrow" data-x="tks" role="group" aria-label="Boleto que se acerca"></div>
    <div class="row" style="margin:0 0 16px;gap:14px"><label class="clk" for="d-clock">Hora en la puerta <b data-x="hh"></b><input type="range" id="d-clock" min="1040" max="1160" step="1" value="1102"></label><p class="note" data-x="win"></p></div>
    <div class="deck" data-x="deck" data-v="A">
      <div class="tabs" role="tablist" aria-label="Qué pantalla ver" data-x="tabs"><button role="tab" data-v="A" aria-selected="true">Puerta A</button><button role="tab" data-v="B" aria-selected="false">Puerta B</button><button role="tab" data-v="O" aria-selected="false">Sala</button><button role="tab" data-v="I" aria-selected="false">Por dentro</button></div>
      <div class="dk-A"><div class="ph dr" data-x="A"></div></div><div class="dk-B"><div class="ph dr" data-x="B"></div></div>
      <div class="dk-O panel brass occ"><div class="row" style="justify-content:space-between"><h2 data-x="ot"></h2><span class="pill ok">En directo</span></div><div data-x="nums" class="facts f3"></div><div data-x="map"></div><div class="key ky2"><span><i class="in">${use('rocker')}</i>Ya entró</span><span><i>${use('rocker')}</i>Vendida, falta</span><span><i class="x">${use('rocker')}</i>Sin vender</span></div></div>
      <div class="dk-I" data-x="tr"></div>
      <div class="dk-T panel"><h2>Hoy en Cine Andino</h2><div data-x="day"></div></div>
    </div>`,
  mount(root) {
    const x = k => $(`[data-x=${k}]`, root), show = mundo.shows.find(s => s.key === '0|casa|1'), L = ROOMS[0].layout, wait = ms => pause(ms);
    const trace = new Trace(x('tr'), [['A', 'Puerta A'], ['B', 'Puerta B'], ['api', 'API .NET'], ['db', 'Postgre&shy;SQL'], ['bo', 'Personal']]);
    let clock = 1102, cur = 0, busy = false, n = 0;
    const tk = (l, s, o = {}) => ({ id: `t${++n}`, ...l, show: s, status: 'Issued', used: null, ...o });
    const all = bookingsOf(show).flatMap(b => b.lines.map(l => tk(l, show, { code: b.code, mine: b.mine })));
    const others = { orb: mundo.shows.find(s => s.key === '0|orbita|1') };
    const log = new Map();                                                 // request_key → veredicto guardado
    const pickOf = type => all.find(t => t.type === type && t.status === 'Issued');
    let deck = [];
    const refill = () => {
      const far = bookingsOf(others.orb)[0].lines[0];
      deck = [['Adulto', pickOf('ADULT')], ['Niño', pickOf('CHILD')], ['Uno que ya entró', all.find(t => t.status === 'CheckedIn') ?? tk({ seat: 'K12', type: 'ADULT', qr: 't1.usado.1.firma' }, show, { status: 'CheckedIn', used: { at: 1089, gate: 'B' } })],
        ['De otra función', tk(far, others.orb)], ['De otro cine', tk({ seat: 'C4', type: 'ADULT', qr: 't1.otrocine.1.firma' }, show, { cinema: 'Cine Colonial' })], ['Reserva cancelada', tk({ seat: 'M7', type: 'ADULT', qr: 't1.anulado.2.firma' }, show, { status: 'Voided' })], ['QR inventado', tk({ seat: '??', type: 'ADULT', qr: 'HOLA-SOY-UN-BOLETO' }, show, { fake: true })],
        ...mundo.buys.flatMap(b => b.lines.map(l => [`Tuyo, ${l.seat}`, mine(b, l)]))].filter(d => d[1]);
    };
    const _mine = new Map(), mine = (b, l) => { if (!_mine.has(l.qr)) { const s = mundo.shows.find(s => s.key === b.showId); const t = all.find(t => t.qr === l.qr) ?? tk(l, s ?? { ...show, film: b.film.id, start: min(b.time), room: ROOMS.indexOf(b.room) }, { mine: true, code: b.code, day: b.day }); if (s === show && !all.includes(t)) all.push(t); _mine.set(l.qr, t); } return _mine.get(l.qr); };

    /* ── Servidor ── */
    const verdict = (t, gate) => {
      const base = { seatLabel: t.seat, auditoriumName: ROOMS[t.show.room].name, movieTitle: mundo.film(t.show.film).title, startsAtLocal: hhmm(t.show.start), notices: t.type !== 'ADULT' ? ['CheckId'] : [] };
      if (t.fake) return { result: 'NotFound' };
      if (t.cinema) return { result: 'OtherCinema', ...base, cinemaName: t.cinema };
      if (t.status === 'Voided' || t.show.status === 'Cancelled') return { result: 'Voided', ...base };
      if (t.status === 'CheckedIn') return { result: 'AlreadyUsed', ...base, firstUse: { atLocal: hhmm(t.used.at), gate: t.used.gate } };
      if (t.day && +t.day !== +TOMORROW || clock < t.show.start - 60 || clock > t.show.start + 30) return { result: 'OutsideWindow', ...base, day: t.day };
      t.status = 'CheckedIn'; t.used = { at: clock, gate };
      return { result: 'Valid', ...base };
    };
    const occ = () => ({ capacity: L.seats.length, sold: all.length, checkedIn: all.filter(t => t.status === 'CheckedIn').length });
    const checkIn = async (d, t, key, o = {}) => {
      const G = d.id, quiet = o.quiet, step = quiet ? async () => { } : (...a) => trace.step(...a);
      await step(G, 'api', `Puerta ${G} envía el QR${log.has(key) ? ' con la misma clave que antes' : ''}`, `POST /check-ins\nIdempotency-Key: ${key}\n\n${json({ token: t.qr.length > 40 ? t.qr.slice(0, 40) + '…' : t.qr, cinemaId: 'Cine Andino', gate: G })}`);
      if (t.fake) await step('api', 'api', 'La firma no es nuestra: ni siquiera consulta la base de datos', 'HMAC-SHA256(ticketId + version, clave) ≠ firma', { bad: true });
      const seen = log.get(key), v = seen ?? verdict(t, G); log.set(key, v);
      if (!t.fake) await step('api', 'db', seen ? 'Esa clave ya está guardada: devuelve la respuesta de antes' : v.result === 'Valid' ? 'Lo marca como usado y guarda el intento, todo junto' : 'No cambia ninguna fila. Guarda el intento y busca por qué', seen ? 'SELECT result FROM bookings.check_in_attempts WHERE request_key = @Key;' : `BEGIN;\nUPDATE bookings.tickets\n   SET status = 'CheckedIn', checked_in_at = @Now, gate = '${G}'\n WHERE id = @TicketId AND status = 'Issued';   -- ${v.result === 'Valid' ? '1 fila' : '0 filas'}\nINSERT INTO bookings.check_in_attempts\n  (ticket_id, request_key, gate, result) VALUES (…, '${v.result}');\nCOMMIT;`);
      if (v.result === 'Valid' && !seen) { paint(); await step('api', 'bo', `SignalR: han entrado ${occ().checkedIn} de ${occ().sold}`, `OccupancyChanged ${json({ showtimeId: 'función de las 18:40', ...occ() })}`, { push: true }); }
      if (o.lost) { await step('api', G, 'La respuesta se pierde por el camino', null, { bad: true, reply: true }); return null; }
      await step('api', G, `200 ${v.result}`, json(v), { reply: true, bad: v.result !== 'Valid' });
      return v;
    };

    /* ── El teléfono de cada puerta ── */
    const TEXT = { Valid: ['VÁLIDO', 'ok'], AlreadyUsed: ['YA UTILIZADO', 'no'], OutsideWindow: ['FUERA DE HORARIO', 'no'], OtherCinema: ['OTRO CINE', 'no'], Voided: ['ANULADO', 'no'], NotFound: ['NO ES UN BOLETO', 'no'] };
    const why = v => ({ Valid: `${v.auditoriumName}<b>${v.seatLabel}</b>`, AlreadyUsed: `Entró a las ${v.firstUse?.atLocal}<b>puerta ${v.firstUse?.gate}</b>`, OutsideWindow: `${v.movieTitle}, ${v.day && +v.day !== +TOMORROW ? shortDay(v.day) + ', ' : ''}${v.startsAtLocal}<b>${v.auditoriumName}</b>`, OtherCinema: `Es de<b>${v.cinemaName}</b>`, Voided: 'La reserva o la función se canceló', NotFound: 'El código no lo hicimos nosotros' })[v.result];
    class Door {
      constructor(id) { this.id = id; this.el = x(id); this.view = 'cam'; this.net = true; this.el.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a && !busy) this[a](); }; }
      render() {
        const t = deck[cur]?.[1], o = occ(), head = `<header><div><h3>Puerta ${this.id}</h3><p>Sala 1, 18:40</p></div><button class="btn net ${this.net ? '' : 'off'}" data-a="cut" aria-pressed="${!this.net}">${this.net ? 'En línea' : 'Sin red'}</button></header>`;
        if (this.view === 'cam' || this.view === 'wait') this.el.innerHTML = `${head}<div class="cam"><div class="vf ${this.view}">${t ? qrSvg(t.qr, t.seat) : ''}<i></i></div><p>${this.view === 'wait' ? 'Comprobando…' : esc(deck[cur][0])}</p></div><footer><p class="cnt">Entraron <b>${o.checkedIn}</b> de ${o.sold}</p><button class="btn main wide" data-a="scan" ${this.view === 'wait' ? 'disabled' : ''}>Escanear</button></footer>`;
        else if (this.view === 'net') this.el.innerHTML = `${head}<div class="vd amb" role="alert"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 18a26 26 0 0136 0M13 26a16 16 0 0122 0M20 34a6 6 0 018 0M8 42L40 6"/></svg><h3>NO SE PUDO COMPROBAR</h3><p>No es culpa del boleto. Aparta a la persona un momento y vuelve a intentarlo.</p></div><footer><button class="btn main wide" data-a="retry">Reintentar</button></footer>`;
        else { const v = this.v, [title, cls] = TEXT[v.result]; this.el.innerHTML = `${head}<div class="vd ${cls}" role="alert"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="${cls === 'ok' ? 'M10 25l10 10 19-22' : 'M12 12l24 24M36 12L12 36'}"/></svg><h3>${title}</h3><p>${why(v)}</p>${v.result === 'Valid' && v.notices.length ? '<span class="idc">Pedir documento</span>' : ''}</div><footer><button class="btn main wide" data-a="next">Siguiente</button></footer>`; }
      }
      cut() { this.net = !this.net; this.render(); }
      next() { this.view = 'cam'; refill(); chips(); doors.forEach(d => d.render()); }
      async scan(o = {}) { this.t = deck[cur][1]; this.key = crypto.randomUUID(); if (!o.join) trace.start(`Puerta ${this.id}: ${deck[cur][0].toLowerCase()}`); return this.send(o); }
      async retry(o = {}) { trace.start(`Puerta ${this.id}: reintentar`); return this.send(o); }
      async send(o) {
        this.view = 'wait'; this.render(); await sleep(window.demoPace === 0 ? 0 : 260);
        if (!this.net) { await trace.step(this.id, this.id, 'El teléfono no tiene red. La petición no llegó a salir', null, { bad: true }); this.view = 'net'; return this.render(); }
        const v = await checkIn(this, this.t, this.key, o);
        this.v = v; this.view = v ? 'res' : 'net'; this.render(); if (v) say(TEXT[v.result][0]); drawDay(); return v;
      }
    }
    const doors = ['A', 'B'].map(i => new Door(i)), [A, B] = doors;

    /* ── Sala y resumen ── */
    const map = new SeatMap(x('map'), ROOMS[0], L, { always: true, label: 'Ocupación de la Sala 1', onTap: s => { const t = all.find(t => t.seat === s.seatId && t.status === 'Issued'); if (!t || busy) return; deck = [[`Butaca ${s.label}`, t], ...deck.filter(d => !d[0].startsWith('Butaca'))]; cur = 0; chips(); doors.forEach(d => { d.view = 'cam'; d.render(); }); } });
    const paint = () => {
      const by = new Map(all.map(t => [t.seat, t])), o = occ();
      map.paint(s => { const t = by.get(s.seatId); return !t ? { cls: 'x', text: 'sin vender', off: true } : t.status === 'CheckedIn' ? { cls: 'in', text: `entró a las ${hhmm(t.used.at)}, puerta ${t.used.gate}` } : { cls: '', text: 'vendida, aún no llega' }; });
      x('ot').textContent = `${mundo.film(show.film).title}, 18:40`;
      x('nums').innerHTML = [[o.checkedIn, 'han entrado'], [o.sold - o.checkedIn, 'por llegar'], [Math.round(o.sold * 100 / o.capacity) + ' %', 'vendido']].map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('');
    };
    const drawDay = () => {
      x('day').innerHTML = mundo.shows.filter(s => s.status === 'Published').sort((a, b) => a.start - b.start).map(s => { const cap = ROOMS[s.room].layout.seats.length, o = s === show ? occ() : { capacity: cap, sold: bookingsOf(s).reduce((t, b) => t + b.lines.length, 0), checkedIn: s.start < clock ? Math.round(s.sold * .93) : 0 }; return `<div class="dl ${ROOMS[s.room].theme}"><b>${hhmm(s.start)}</b><span>${mundo.film(s.film).title}<small>${ROOMS[s.room].name}</small></span><i><u style="width:${o.sold * 100 / cap}%"></u><u class="e" style="width:${o.checkedIn * 100 / cap}%"></u></i><em>${o.checkedIn} de ${o.sold}</em></div>`; }).join('');
      doors.forEach(d => d.view === 'cam' && d.render());
    };
    const chips = () => { cur = Math.min(cur, deck.length - 1); x('tks').innerHTML = deck.map(([t, k], i) => `<button data-i="${i}" aria-pressed="${i === cur}"><b>${esc(t)}</b><small>${k.fake ? 'Sin butaca' : `${ROOMS[k.show.room].name}, ${k.seat}`}</small></button>`).join(''); };
    const choose = i => { cur = i; chips(); doors.forEach(d => { d.view = 'cam'; d.render(); }); };
    x('tks').onclick = e => { const b = e.target.closest('button'); if (b && !busy) choose(+b.dataset.i); };
    const tick = () => { x('hh').textContent = hhmm(clock); $('#d-clock').value = clock; const o = clock < 1060 ? 'La de las 18:40 abre a las 17:40.' : clock > 1150 ? 'La entrada de las 18:40 cerró a las 19:10.' : 'Entrada abierta para las 18:40, hasta las 19:10.'; x('win').textContent = o; };
    $('#d-clock').oninput = e => { clock = +e.target.value; tick(); drawDay(); };
    const see = v => { x('deck').dataset.v = v;[...x('tabs').children].forEach(b => b.setAttribute('aria-selected', b.dataset.v === v)); };
    tabs(x('tabs'), 'v', see);

    const act = f => async () => { if (busy) return; busy = true; doors.forEach(d => { d.net = true; d.view = 'cam'; }); refill(); chips(); doors.forEach(d => d.render()); try { await f(); } finally { busy = false; } };
    const pick = name => choose(Math.max(0, deck.findIndex(d => d[0] === name)));
    scenes(x('sc'), {
      ok: ['Entra un niño', act(async () => { see('A'); pick('Niño'); await wait(600); await A.scan(); })],
      two: ['El mismo QR, dos puertas', act(async () => { see('B'); pick('Adulto'); await wait(500); trace.start('Una captura del QR llega a las dos puertas'); trace.pace = 380; await Promise.all([A.scan({ join: true }), sleep(120).then(() => B.scan({ join: true }))]); trace.pace = 260; })],
      lost: ['Se pierde la respuesta', act(async () => { see('A'); pick('Adulto'); await wait(500); await A.scan({ lost: true }); await wait(1900); await A.retry(); await trace.step('api', 'api', 'Con una clave nueva habría dicho «ya utilizado» a alguien que pagó'); })],
      off: ['Sin red', act(async () => { see('B'); pick('Adulto'); B.net = false; B.render(); await wait(500); await B.scan(); await wait(2200); B.net = true; B.render(); await wait(600); await B.retry(); })],
      fake: ['Un boleto falso', act(async () => { see('A'); pick('QR inventado'); await wait(500); await A.scan(); })],
      rush: ['Llega la gente', act(async () => {
        see('O'); const left = all.filter(t => t.status === 'Issued'), next = rnd(5); trace.start(`Llegan ${left.length} personas`); trace.step('api', 'bo', 'Por cada una sale un aviso. La pantalla del personal junta los que llegan seguidos', `OccupancyChanged ${json({ showtimeId: 'función de las 18:40', ...occ() })}`, { push: true });
        while (left.length > 3) { const t = left.splice(Math.floor(next() * left.length), 1)[0], g = next() < .5 ? A : B; if (next() < .4) { clock = Math.min(1149, clock + 1); tick(); } await checkIn(g, t, crypto.randomUUID(), { quiet: true }); drawDay(); await sleep(window.demoPace === 0 ? 0 : 110); }
        await trace.step('api', 'bo', `Han entrado ${occ().checkedIn} de ${occ().sold}`, json(occ()), { push: true }); refill(); chips();
      })],
    });
    const sync = () => { refill(); mundo.buys.filter(b => b.showId === show.key).forEach(b => b.lines.forEach(l => mine(b, l))); chips(); paint(); drawDay(); tick(); doors.forEach(d => d.render()); };
    mundo.on('compra', () => { if (!root.hidden || this.el) { sync(); cur = deck.findIndex(d => d[0].startsWith('Tuyo')); chips(); doors.forEach(d => d.render()); } });
    mundo.on('cancelada', sync);
    { const next = rnd(9); all.filter(t => !t.mine).forEach(t => { if (next() < .3) { t.status = 'CheckedIn'; t.used = { at: 1064 + Math.floor(next() * 36), gate: next() < .5 ? 'A' : 'B' }; } }); }
    sync(); if (mundo.buys.length) { cur = deck.findIndex(d => d[0].startsWith('Tuyo')); chips(); doors.forEach(d => d.render()); }
    trace.start('Empieza el turno en la puerta'); trace.step('A', 'api', 'Pide las funciones de hoy', 'GET /check-ins/showtimes?cinemaId={id}&date=hoy'); trace.step('bo', 'api', 'El personal se apunta a los avisos de este cine', "/hubs/backoffice → JoinCinema(cinemaId)");
    this.onshow = sync;
    root.door = { A, B, all, occ, choose, get deck() { return deck; }, set clock(v) { clock = v; tick(); drawDay(); }, checkIn, verdict };
  },
});
