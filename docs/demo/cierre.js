/* Cierre del día: reservas, banco y facturas tienen que decir lo mismo (01 RN-RPT-001 a 003 y RN-PAY-019). */
addDemo({
  id: 'cierre', tab: 'Cierre',
  title: 'Cerrar el día cuando todo cuadra',
  lead: 'Cada casilla es una reserva. Crúzalas con el banco y las facturas, explica las que no coinciden y cierra el día.',
  html: `<div data-x="sc"></div>
    <div class="tri" data-x="tri"></div>
    <div class="cols ci"><div class="panel"><div class="row" style="justify-content:space-between"><h2 data-x="day"></h2><span class="row" data-x="act"></span></div><p class="err" data-x="msg" role="status" hidden style="margin-top:12px"></p><div data-x="rows"></div>
      <p class="note tkey"><span><i class="q0"></i>Sin cruzar</span><span><i class="q1"></i>Cuadra</span><span><i class="q2">!</i>No coincide</span><span><i class="q3">✓</i>Explicada</span></p></div>
      <div class="side"><div class="panel" data-x="info"></div><div data-x="tr"></div></div></div>
    <div class="panel" style="margin-top:18px"><h2>Reporte de taquilla</h2><div class="scroll"><table class="rep stack" data-x="rep"></table></div><p class="note" style="margin-top:10px">Una función de las 00:15 cuenta en el día anterior, porque el día del cine acaba a las 05:00. Para simplificar, aquí todo se compró el mismo día. En la realidad, la taquilla va por día de función y el banco por día de cobro.</p></div>`,
  mount(root) {
    const x = k => $(`[data-x=${k}]`, root), trace = new Trace(x('tr'), [['me', 'Tú'], ['rep', 'Reportes'], ['pay', 'Pagos'], ['bank', 'Banco'], ['db', 'Postgre&shy;SQL']]);
    const refunds = new Map(), NEXT = new Date(+TOMORROW + 864e5); let rows = [], extra = [], st = 'open', sel = null, busy = false, snap = null, adj = [], done = 0, mode = 'diff';
    const taxOf = b => cents(b.lines.reduce((t, l) => t + itbis(l.price), 0) + itbis(PRICING.fee * b.lines.length)), sum = (a, f) => cents(a.reduce((t, q) => t + f(q), 0));
    /** Cada fila: lo que dicen Reservas, el banco y las facturas de una misma compra. */
    const load = (m = mode) => {
      mode = m; st = 'open'; sel = null; snap = null; adj = []; done = 0; extra = [];
      rows = mundo.shows.filter(s => s.status !== 'Draft' && s.sold !== undefined).sort((a, b) => a.start - b.start).flatMap(s => bookingsOf(s).map(b => { const t = totalOf(b), R = refunds.get(b.code), k = R && !(R.show && s.status === 'Published') ? R.amount : 0; return { code: b.code, mine: b.mine, s, b, t, sys: t - k, bank: t - k, inv: t - k, back: k, st: 'idle' }; }));
      if (m === 'diff' && rows.length > 20) {
        const free = rows.filter(q => !q.back && !q.mine), a = free[Math.floor(free.length * .3)], b = free[Math.floor(free.length * .72)];
        a.bank = 0; a.why = ['transit', 'El banco todavía no la trae', 'Se pagó a las 23:58 y el banco corta su día a las 23:00. Entrará en el reporte de mañana.', 'Dejarla en tránsito'];
        const cut = b.b.lines[0].price; b.bank = cents(b.t - cut); b.cut = cut; b.why = ['manual', `El banco devolvió ${money(cut)} que aquí no constan`, 'Alguien lo devolvió desde la página del banco, sin pasar por el sistema.', 'Registrar esa devolución'];
        const p = rows.find(q => q.t >= 300)?.t ?? 360; extra.push({ code: 'Sin reserva', s: free[Math.floor(free.length * .5)].s, t: 0, sys: 0, bank: p, inv: 0, back: 0, st: 'idle', late: p, why: ['late', `El banco cobró ${money(p)} sin reserva`, 'El pago se aprobó cuando las butacas ya se habían soltado, y el aviso del banco no llegó.', 'Pedir el reembolso'] });
      }
    };
    const all = () => [...rows, ...extra], off = q => q.sys !== q.bank || q.sys !== q.inv, pend = () => all().filter(q => q.st === 'bad'), transit = () => sum(all().filter(q => q.transit), q => q.sys);

    /* ── Dibujo ── */
    const draw = () => {
      const S = sum(all(), q => q.sys), B = sum(all(), q => q.bank), I = sum(all(), q => q.inv), T = transit(), d = cents(B + T - S), known = st !== 'open';
      x('tri').innerHTML = [['Reservas', S, 'lo que vendió el sistema'], ['Banco', known ? B : null, T ? `y ${money(T)} en tránsito` : 'lo que entró de verdad'], ['Facturas', known ? I : null, 'lo declarado, menos notas de crédito']].map(([n, v, t], i) => `${i ? `<i class="${!known ? '' : (i === 1 ? d : cents(I - S)) ? 'ne' : 'eq'}" aria-label="${!known ? 'sin comparar' : (i === 1 ? d : cents(I - S)) ? 'no coincide' : 'coincide'}">${!known ? '?' : (i === 1 ? d : cents(I - S)) ? '≠' : '='}</i>` : ''}<div><span>${n}</span><b>${v == null ? '—' : money(v)}</b><em>${v == null ? 'sin cruzar' : i === 1 && d ? `${money(Math.abs(d))} de ${d > 0 ? 'más' : 'menos'}` : t}</em></div>`).join('');
      x('day').innerHTML = `${dayName(TOMORROW).replace(/^./, c => c.toUpperCase())} ${st === 'closed' ? '<span class="pill ok">Cerrado</span>' : ''}`;
      x('act').innerHTML = st === 'open' ? `<button class="btn main" data-a="match" ${busy ? 'disabled' : ''}>Cruzar con el banco</button>` : st === 'matching' ? '' : st === 'matched' ? `<button class="btn ${pend().length ? '' : 'main'}" data-a="close" ${busy ? 'disabled' : ''}>Cerrar el día</button>` : '<button class="btn" data-a="again">Empezar otra vez</button>';
      const by = Map.groupBy ? Map.groupBy(all(), q => q.s) : all().reduce((m, q) => m.set(q.s, [...(m.get(q.s) ?? []), q]), new Map());
      x('rows').innerHTML = [...by].map(([s, qs]) => { const seats = ROOMS[s.room].layout.seats.length, n = qs.reduce((t, q) => t + (q.b && !q.back ? q.b.lines.length : 0), 0); return `<div class="clr ${ROOMS[s.room].theme}"><b>${hhmm(s.start)}</b><span>${esc(mundo.film(s.film).title)}<small>${s.status === 'Cancelled' ? 'cancelada' : `${ROOMS[s.room].name}, ${Math.round(n * 100 / seats)} % ocupada`}</small></span><em>${money(sum(qs, q => q.sys))}</em><div class="sqs">${qs.map(q => `<button class="q ${q.st}" data-q="${all().indexOf(q)}" aria-pressed="${q === sel}" title="${esc(q.code)}, ${money(q.t || q.bank)}" aria-label="${esc(q.code)}, ${money(q.t || q.bank)}, ${{ idle: 'sin cruzar', ok: 'cuadra', bad: 'no coincide', fix: 'explicada' }[q.st]}">${{ bad: '!', fix: '✓' }[q.st] ?? ''}</button>`).join('')}</div></div>`; }).join('');
      info(); report();
    };
    const info = () => {
      const p = pend(), q = sel, c = v => `<dd>${v ? money(v) : 'Nada'}</dd>`;
      x('info').innerHTML = (q ? `<h2>${q.mine ? 'Tu compra ' : ''}${esc(q.code)}</h2><p class="note">${q.b ? esc(`${q.b.who ?? 'Cliente'}, ${list(q.b.lines.map(l => l.seat))}`) : 'Solo aparece en el reporte del banco'}</p><dl class="hrs"><dt>Reservas</dt>${c(q.sys)}<dt>Banco</dt>${st === 'open' ? '<dd>Sin cruzar</dd>' : c(q.bank)}<dt>Facturas</dt>${st === 'open' ? '<dd>Sin cruzar</dd>' : c(q.inv)}</dl>${q.st === 'bad' ? `<p style="margin-top:12px"><b>${q.why[1]}.</b> ${q.why[2]}</p><button class="btn main" data-fix style="margin-top:12px">${q.why[3]}</button>` : q.note ? `<p style="margin-top:12px">${q.note}</p>` : ''}${st === 'closed' && q.b && !q.back ? '<button class="btn" data-ret style="margin-top:12px">Devolver esta reserva</button>' : ''}`
        : p.length ? `<h2>${p.length === 1 ? 'Una diferencia' : `${p.length} diferencias`}</h2><p class="note" style="margin-top:4px">Toca una para ver de dónde sale.</p>` : `<h2>${{ open: 'Sin cruzar todavía', matched: 'Todo cuadra', closed: 'Día cerrado' }[st]}</h2><p class="note" style="margin-top:4px">${{ open: `${rows.length} reservas esperan al reporte del banco.`, matched: 'Ya se puede cerrar.', closed: 'Toca una reserva para devolverla y mira en qué día cae.' }[st]}</p>`)
        + (p.length ? `<ul class="dif">${p.map(q => `<li><button data-q="${all().indexOf(q)}" aria-pressed="${q === sel}"><b>${esc(q.code)}</b>${q.why[1]}</button></li>`).join('')}</ul>` : '')
        + (snap ? `<div class="snp"><p><b>Guardado al cerrar:</b> ${money(snap.net)}</p><p class="note" style="overflow-wrap:anywhere">Huella ${snap.sha.slice(0, 24)}…</p>${adj.length ? `<p style="margin-top:8px"><b>${shortDay(NEXT)}, ajustes de ayer:</b> −${money(sum(adj, a => a.amount))}</p>` : ''}</div>` : '');
    };
    const table = () => FILMS.map(f => { const q = (snap?.rows ?? rows).filter(q => q.s.film === f.id), live = q.filter(q => !q.back || q.back < q.t), seats = [...new Set(q.map(q => q.s))].filter(s => s.status === 'Published').reduce((t, s) => t + ROOMS[s.room].layout.seats.length, 0), n = live.reduce((t, q) => t + q.b.lines.length, 0); return { film: f.title, n, occ: seats ? n * 100 / seats : 0, seats, gross: sum(q, q => q.t), tax: sum(q, q => taxOf(q.b)), back: sum(q, q => q.back), net: sum(q, q => q.sys) }; }).filter(q => q.gross);
    const report = () => { const t = table(), tot = k => sum(t, q => q[k]); const H = ['Película', 'Boletos', 'Ocupación', 'Ventas', 'ITBIS incluido', 'Devuelto', 'Neto'], tr = v => `<tr>${v.map((q, i) => q === '' ? '<td class="nil"></td>' : `<td data-l="${H[i]}">${q}</td>`).join('')}</tr>`; x('rep').innerHTML = `<thead><tr>${H.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${t.map(q => tr([q.film, q.n, `<span class="oc"><i><u style="width:${q.occ}%"></u></i>${Math.round(q.occ)} %</span>`, money(q.gross), money(q.tax), q.back ? `−${money(q.back)}` : 'Nada', money(q.net)])).join('')}</tbody><tfoot>${tr(['Total', tot('n'), '', money(tot('gross')), money(tot('tax')), tot('back') ? `−${money(tot('back'))}` : 'Nada', money(tot('net'))])}</tfoot>`; };

    /* ── Servidor ── */
    const hide = () => x('msg').hidden = true, tell = (t, no) => { x('msg').hidden = false; x('msg').classList.toggle('no', !!no); x('msg').textContent = t; say(t); };
    const match = async () => {
      hide(); trace.start('Cruzar el día'); await trace.step('pay', 'bank', 'Pide el reporte de cobros del día', 'GET /settlements?date=…'); await trace.step('bank', 'pay', `${all().filter(q => q.bank).length} cobros`, 'referencia;importe;estado\n' + rows.slice(0, 3).map(q => `${q.code};${q.bank.toFixed(2)};captured`).join('\n') + '\n…', { reply: true });
      await trace.step('pay', 'db', 'Los une por referencia y se queda con lo que no coincide', `SELECT coalesce(p.reference, b.reference) AS ref, p.amount, b.amount\n  FROM payments.payments p\n  FULL JOIN payments.settlement_lines b USING (reference)\n WHERE p.amount IS DISTINCT FROM b.amount;\n\n-- FULL JOIN: también salen los cobros que solo tiene el banco`);
      st = 'matching'; const A = all(), step = Math.max(1, Math.round(A.length / 26)); for (let i = 0; i < A.length; i += step) { A.slice(i, i + step).forEach(q => q.st = off(q) ? 'bad' : 'ok'); draw(); await pause(45); }
      st = 'matched'; const p = pend(); await trace.step('rep', 'me', p.length ? `${A.length - p.length} cuadran. ${p.length} necesitan una explicación` : `Las ${A.length} cuadran al centavo`, null, { reply: true, bad: p.length > 0 });
    };
    const fix = async q => {
      const [k] = q.why; trace.start(q.why[3]);
      if (k === 'late') { await trace.step('me', 'pay', 'Pides devolver un cobro que no tiene reserva', 'POST /admin/refunds'); await trace.step('pay', 'bank', `Devuelve ${money(q.late)}, una sola vez`, 'Idempotency-Key: late:PAY-7KQ2'); q.bank = 0; q.note = `Cobro devuelto: ${money(q.late)}.`; }
      if (k === 'transit') { await trace.step('me', 'pay', 'La dejas en tránsito', 'POST /admin/reconciliations/{id}/in-transit'); await trace.step('pay', 'db', 'Mañana se buscará otra vez en el reporte del banco', "INSERT INTO payments.in_transit (reference, amount, since) VALUES (…);"); q.transit = true; q.note = `${money(q.sys)} en tránsito. Se vuelve a buscar mañana.`; }
      if (k === 'manual') { await trace.step('me', 'pay', `Registras los ${money(q.cut)} que devolvió el banco`, `POST /admin/refunds\n\n${json({ reference: q.code, amount: q.cut, source: 'BankPortal' })}`); await trace.step('pay', 'rep', 'Y Facturas emite la nota de crédito que faltaba', 'RefundSucceededV1 → BookingRefundedV1', { push: true }); q.back = q.cut; q.sys = q.inv = q.bank; q.note = `Devolución registrada: ${money(q.cut)}, con su nota de crédito.`; }
      q.st = 'fix'; draw(); await trace.step('rep', 'me', pend().length ? `Quedan ${pend().length}` : 'No queda ninguna sin explicar', null, { reply: true });
    };
    const body = () => json(table()), sha = async t => globalThis.crypto?.subtle ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('') : (hash(t) >>> 0).toString(16).padStart(24, '0');
    const close = async () => {
      hide(); trace.start('Cerrar el día'); await trace.step('me', 'rep', 'Pides cerrarlo', `POST /admin/cinemas/{id}/business-days/${isoDay(TOMORROW)}/close`); const p = pend();
      if (p.length) { await trace.step('rep', 'me', `409: ${p.length} sin explicar`, json({ status: 409, code: 'BusinessDay.HasDifferences', references: p.map(q => q.code) }), { bad: true, reply: true }); tell(`No se puede cerrar: ${p.length === 1 ? 'queda una diferencia' : `quedan ${p.length} diferencias`} sin explicar.`, true); return false; }
      snap = { rows: rows.map(q => ({ ...q })), net: sum(all(), q => q.sys) }; snap.sha = await sha(body()); st = 'closed'; sel = null;
      await trace.step('rep', 'db', 'Guarda las cifras tal como están y su huella', `BEGIN;\n-- un reembolso que llegue ahora espera a que termine el cierre\nSELECT pg_advisory_xact_lock(hashtextextended(@Cinema || @Day, 0));\nINSERT INTO reporting.daily_closings (cinema_id, business_date, net, content, sha256, closed_by)\nVALUES (…, '${isoDay(TOMORROW)}', ${snap.net}, @Json, '${snap.sha.slice(0, 16)}…', @User);\n-- PRIMARY KEY (cinema_id, business_date): un día se cierra una vez\nCOMMIT;`); draw();
      await trace.step('rep', 'me', '201, día cerrado. Ya no cambia', null, { reply: true }); return true;
    };
    const later = async (q, amount = q.sys) => {
      trace.start(`Se devuelve ${q.code} con el día cerrado`); await trace.step('pay', 'rep', `Llega un reembolso de ${money(amount)}`, `RefundSucceededV1 ${json({ bookingCode: q.code, amount })}`, { push: true });
      await trace.step('rep', 'db', `El ${shortDay(TOMORROW)} está cerrado: se apunta hoy, como ajuste`, `INSERT INTO reporting.adjustments (business_date, original_date, reference, amount)\nVALUES ('${isoDay(NEXT)}', '${isoDay(TOMORROW)}', '${q.code}', ${-amount});`); q.back = cents(q.back + amount); adj.push({ code: q.code, amount }); q.note = `Devuelta después del cierre. Cuenta como ajuste del ${shortDay(NEXT)}.`; draw();
      const same = await sha(body()) === snap.sha; await trace.step('rep', 'rep', same ? 'La huella del día cerrado es la misma: nadie lo tocó' : 'La huella no coincide', `sha256(contenido) = ${snap.sha.slice(0, 24)}…`, { bad: !same });
    };
    const isoDay = d => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    const guard = f => async (...a) => { if (busy) return; busy = true; try { await f(...a); } finally { busy = false; draw(); } };
    x('act').onclick = guard(async e => { const a = e.target.dataset.a; if (a === 'match') await match(); if (a === 'close') await close(); if (a === 'again') { load(); hide(); } });
    const choose = i => { const q = all()[i]; sel = sel === q ? null : q; draw(); };
    x('rows').onclick = e => { const b = e.target.closest('[data-q]'); if (b && !busy) { choose(+b.dataset.q); $(`[data-q="${b.dataset.q}"]`, x('rows'))?.focus({ preventScroll: true }); } };
    x('info').onclick = guard(async e => { const b = e.target.closest('[data-q]'); if (b) choose(+b.dataset.q); else if ('fix' in e.target.dataset) { hide(); await fix(sel); } else if ('ret' in e.target.dataset) await later(sel); });
    const act = (m, f) => guard(async () => { load(m); hide(); draw(); await pause(500); await f(); });
    scenes(x('sc'), {
      diff: ['Tres diferencias', act('diff', async () => { await match(); draw(); await pause(1500); await close(); await pause(1900); hide(); for (const q of pend()) { sel = q; draw(); await pause(1900); await fix(q); await pause(900); } sel = null; await close(); })],
      ok: ['Un día que cuadra', act('ok', async () => { await match(); draw(); await pause(900); await close(); })],
      late: ['Devolver con el día cerrado', act('ok', async () => { await match(); draw(); await pause(500); await close(); await pause(1500); const q = rows.find(q => q.b.lines.length === 2 && !q.back && !q.mine); sel = q; draw(); await pause(900); await later(q); })],
    });
    mundo.on('compra', () => { if (st === 'open' && !busy) load(); });
    mundo.on('reembolso', b => { refunds.set(b.code, { amount: b.refund, show: /ShowtimeCancelled/.test(b.key) }); if (busy) return; const q = rows.find(q => q.code === b.code); if (st === 'closed') { if (q && !q.back) { q.back = b.refund; adj.push({ code: b.code, amount: b.refund }); q.note = `Devuelta después del cierre. Cuenta como ajuste del ${shortDay(NEXT)}.`; } } else if (st === 'open') load(); if (!root.hidden) draw(); });
    mundo.on('funciones', () => { if (st === 'open' && !busy) load(); });
    this.onshow = draw; load(); draw(); trace.start('Son las 05:00: el día del cine terminó'); trace.step('rep', 'db', 'Suma lo vendido en las funciones de ese día', "-- tabla propia, que se llena con BookingConfirmedV1 y BookingRefundedV1\nSELECT film, count(*), sum(gross), sum(tax), sum(refunded)\n  FROM reporting.sales\n WHERE cinema_id = @Cinema AND business_date = @Day\n GROUP BY film;"); trace.step('rep', 'me', `${rows.length} reservas, sin cruzar todavía`, null, { reply: true });
    root.cie = { load, match, fix, close, later, table, all, pend, transit, refunds, get rows() { return rows; }, get snap() { return snap; }, get adj() { return adj; }, get st() { return st; }, sha, body };
  },
});
