/* Factura electrónica: número sin huecos, firma y envío con la DGII simulada (08 §4). */
addDemo({
  id: 'factura', tab: 'Factura',
  title: 'De la venta a la factura electrónica',
  lead: 'Vender nunca espera a la DGII. Vende, apágala, vuelve a encenderla y mira qué pasa con los números.',
  html: `<div data-x="sc"></div><div class="cols fa">
    <div class="rcw" data-x="lit"><div data-x="rc"></div></div>
    <div class="side2"><div class="panel"><div class="row" style="justify-content:space-between"><h2>La DGII, simulada</h2><span class="note" data-x="pend"></span></div><div class="tabs" style="margin-top:12px" role="group" aria-label="Cómo responde la DGII" data-x="dg"><button data-m="ok" aria-selected="true">Acepta</button><button data-m="obs" aria-selected="false">Con observaciones</button><button data-m="no" aria-selected="false">Rechaza</button><button data-m="down" aria-selected="false">No responde</button></div>
      <div class="row" style="margin-top:14px"><button class="btn main" data-x="sell">Vender dos boletos</button><button class="btn" data-x="ret">Devolver la elegida</button></div></div>
      <div class="panel"><h2>Comprobantes</h2><div data-x="seq"></div><ul class="docs" data-x="docs"></ul></div></div>
    <div class="fa-tr" data-x="tr"></div>
    <div class="panel fa-x"><div class="row" style="justify-content:space-between"><h2>Lo que se firma</h2><span data-x="sig"></span></div><p class="note" style="margin:6px 0 10px">Cambia cualquier cosa del XML y la firma deja de valer.</p><textarea id="f-xml" spellcheck="false" autocomplete="off" aria-label="XML de la factura elegida"></textarea><div class="row" style="margin-top:10px"><button class="btn" data-x="back">Volver al original</button></div><p class="note" style="margin-top:10px">XML simplificado, firmado aquí con RSA-SHA256. El de verdad usa el esquema oficial y XML-DSig.</p></div></div>`,
  mount(root) {
    const x = k => $(`[data-x=${k}]`, root), trace = new Trace(x('tr'), [['me', 'Tú'], ['bkg', 'Reservas'], ['fis', 'Facturas'], ['db', 'Postgre&shy;SQL'], ['dgi', 'DGII simulada']]);
    const seq = { 32: { next: 4871, last: 5000, from: 4001 }, 34: { next: 118, last: 200, from: 101 } }, docs = [], queue = [];
    let mode = 'ok', sel = null, busy = false, key = null, n = 0;
    const NAME = { Signed: ['Firmada, sin enviar', 'wait'], Accepted: ['Aceptada', 'ok'], AcceptedConditionally: ['Aceptada con observaciones', 'ok'], Rejected: ['Rechazada', 'no'] };
    const encf = (kind, k) => `E${kind}${String(k).padStart(10, '0')}`;

    /* ── Firma de verdad, con la clave de esta página ── */
    const ready = globalThis.crypto?.subtle ? crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, false, ['sign', 'verify']).then(k => key = k).catch(() => null) : Promise.resolve(null);
    const bytes = t => new TextEncoder().encode(t);
    const sign = async t => { await ready; if (!key) return btoa(String(hash(t) >>> 0).repeat(6)); return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, bytes(t))))); };
    const verify = async (t, s) => { await ready; if (!key) return btoa(String(hash(t) >>> 0).repeat(6)) === s; return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key.publicKey, Uint8Array.from(atob(s), c => c.charCodeAt(0)), bytes(t)); };

    const xml = d => `<ECF>\n  <Encabezado>\n    <IdDoc><TipoeCF>${d.kind}</TipoeCF><eNCF>${d.encf}</eNCF></IdDoc>\n    <Emisor><RazonSocialEmisor>CINE ANDINO (DEMO)</RazonSocialEmisor></Emisor>\n    <Totales>\n      <MontoGravadoTotal>${d.taxable.toFixed(2)}</MontoGravadoTotal>\n      <TotalITBIS>${d.tax.toFixed(2)}</TotalITBIS>\n      <MontoTotal>${d.total.toFixed(2)}</MontoTotal>\n    </Totales>\n  </Encabezado>\n  <DetallesItems>\n${d.lines.map((l, i) => `    <Item><NumeroLinea>${i + 1}</NumeroLinea><NombreItem>${esc(l.name)}</NombreItem><MontoItem>${l.amount.toFixed(2)}</MontoItem></Item>`).join('\n')}\n  </DetallesItems>${d.fixes ? `\n  <InformacionReferencia><NCFModificado>${d.fixes}</NCFModificado></InformacionReferencia>` : ''}\n</ECF>`;
    const linesOf = (b, fee = true) => [...b.lines.map(l => ({ name: `Boleto ${TICKET[l.type].toLowerCase()}, ${l.seat}`, amount: l.price })), ...(fee ? [{ name: `Cargo por servicio × ${b.lines.length}`, amount: PRICING.fee * b.lines.length }] : [])];

    /* ── Módulo Fiscal ── */
    const issue = async (b, kind = 32, o = {}) => {
      const src = `${b.code}:${kind}`, step = o.quiet ? async () => { } : (...a) => trace.step(...a), twin = docs.find(d => d.src === src);
      if (twin) { await step('fis', 'db', 'El evento se repite: ya existe un comprobante de esa reserva y no se gasta otro número', 'INSERT … ON CONFLICT (kind, source_id) DO NOTHING;  -- 0 filas'); return twin; }
      const s = seq[kind];
      if (s.next > s.last) { if (!queue.some(q => q.src === src)) queue.push({ b, kind, o, src }); await step('fis', 'db', 'No quedan números autorizados. La factura espera; la venta ya está hecha', `UPDATE fiscal.sequences SET next_number = next_number + 1\n WHERE kind = ${kind} AND status = 'Active' AND next_number <= last_number\nRETURNING next_number - 1;   -- 0 filas`, { bad: true }); draw(); return null; }
      const lines = linesOf(b, o.fee ?? true), tax = cents(lines.reduce((t, l) => t + itbis(l.amount), 0)), total = cents(lines.reduce((t, l) => t + l.amount, 0));
      const d = { id: ++n, src, kind, b, lines, tax, total, taxable: cents(total - tax), fixes: o.fixes, status: 'Signed', at: new Date(), tries: 0, encf: encf(kind, s.next++) };
      d.xml = xml(d); d.sig = await sign(d.xml); d.sec = d.sig.slice(0, 6);
      docs.unshift(d); sel = d;
      await step('fis', 'db', `Toma el número ${d.encf} y guarda la factura firmada, todo junto`, `BEGIN;\nUPDATE fiscal.sequences SET next_number = next_number + 1\n WHERE kind = ${kind} AND status = 'Active' AND next_number <= last_number\nRETURNING next_number - 1;          -- ${s.next - 1}\nINSERT INTO fiscal.documents (encf, taxable, tax, total, signed_xml, security_code, status)\nVALUES ('${d.encf}', ${d.taxable}, ${d.tax}, ${d.total}, …, '${d.sec}', 'Signed');\nCOMMIT;  -- si algo falla, el número vuelve y no queda hueco`);
      draw(); await send(d, o); return d;
    };
    const send = async (d, o = {}) => {
      if (d.status !== 'Signed') return;
      const step = o.quiet ? async () => { } : (...a) => trace.step(...a), again = d.tries++;
      await step('fis', 'dgi', `${again ? 'Reenvía' : 'Envía'} ${d.kind === 32 ? 'el resumen' : 'la nota'} de ${d.encf}${again ? ', el mismo documento' : ''}`, json({ eNCF: d.encf, MontoTotal: d.total, TotalITBIS: d.tax, CodigoSeguridad: d.sec }));
      if (mode === 'down') { await step('dgi', 'fis', 'Sin respuesta. Se queda firmada y se reintenta sola', null, { bad: true, reply: true }); draw(); return; }
      d.status = { ok: 'Accepted', obs: 'AcceptedConditionally', no: 'Rejected' }[mode]; d.why = mode === 'no' ? 'El total no coincide con la suma de las líneas (motivo inventado)' : mode === 'obs' ? 'Falta un dato opcional del comprador (motivo inventado)' : '';
      await step('dgi', 'fis', NAME[d.status][0], json({ eNCF: d.encf, estado: NAME[d.status][0], ...(d.why ? { mensaje: d.why } : {}) }), { reply: true, bad: mode === 'no' });
      if (mode === 'no') await step('fis', 'me', 'Avisa al equipo. El boleto sigue valiendo: el cliente entra igual', null, { push: true });
      draw();
    };
    const sample = () => { const all = mundo.shows.filter(s => s.status === 'Published' && s.sold).flatMap(s => bookingsOf(s).map(b => ({ ...b, show: s }))).filter(b => b.lines.length === 2 && !b.mine); return { ...all[Math.floor(Math.random() * all.length)], code: code(6, ABC) }; };
    const sell = async (o = {}) => { const b = sample(); await trace.step('bkg', 'bkg', `Se cobra y se entregan los boletos de ${b.code}. La venta termina aquí`, json({ status: 'Confirmed', total: totalOf(b) })); await trace.step('bkg', 'fis', 'Reservas avisa por evento, sin esperar respuesta', `BookingConfirmedV1 ${json({ bookingCode: b.code, total: totalOf(b) })}`, { push: true }); await trace.step('fis', 'bkg', 'Pide las líneas con su ITBIS. No recalcula nada', 'IBookingsApi.GetBookingForInvoiceAsync(bookingId)'); return issue(b, 32, o); };
    const refund = async (d, fee = false) => { await trace.step('bkg', 'fis', `La reserva ${d.b.code} se devolvió`, `BookingRefundedV1 ${json({ bookingCode: d.b.code, refundAmount: cents(linesOf(d.b, fee).reduce((t, l) => t + l.amount, 0)) })}`, { push: true }); return issue(d.b, 34, { fixes: d.encf, fee }); };
    const flush = async quiet => { for (const q of queue.splice(0)) await issue(q.b, q.kind, { ...q.o, quiet }); for (const d of docs.filter(d => d.status === 'Signed').reverse()) await send(d, { quiet }); };

    /* ── Dibujo ── */
    const paper = d => `<article class="rcp ${d.kind === 34 ? 'nc' : ''}"><header><h3>Cine Andino</h3><p>Santo Domingo. Empresa inventada</p></header><h4>${d.kind === 32 ? 'Factura de consumo electrónica' : 'Nota de crédito electrónica'}</h4><p class="en">${d.encf}</p>${d.fixes ? `<p>Corrige la factura ${d.fixes}</p>` : ''}<p>${d.at.toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' })}</p><p>Reserva ${esc(d.b.code)}</p>
      <table><tbody>${d.lines.map(l => `<tr><td>${esc(l.name)}</td><td>${l.amount.toFixed(2)}</td></tr>`).join('')}<tr class="sb"><td>Base sin impuesto</td><td>${d.taxable.toFixed(2)}</td></tr><tr class="sb0"><td>ITBIS 18 %, sumado por línea</td><td>${d.tax.toFixed(2)}</td></tr><tr class="tt"><td>Total RD$</td><td>${d.total.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td></tr></tbody></table>
      <div class="qr2">${qrSvg(`DEMO SIN VALIDEZ FISCAL ${d.encf} ${d.total.toFixed(2)} ${d.sec}`, d.encf)}</div><p>Código de seguridad <b>${esc(d.sec)}</b></p><p class="dm">Demostración. Sin validez fiscal</p></article>`;
    const draw = () => {
      const wait = docs.filter(d => d.status === 'Signed').length + queue.length;
      x('pend').textContent = wait ? `${wait} esperando` : 'Nada pendiente';
      x('seq').innerHTML = [32, 34].map(k => { const s = seq[k], left = Math.max(0, s.last - s.next + 1), all = s.last - s.from + 1, low = left / all < .1; return `<div class="sq"><span>${k === 32 ? 'Facturas, E32' : 'Notas de crédito, E34'}</span><i><u style="width:${(all - left) * 100 / all}%" class="${low ? 'low' : ''}"></u></i><em>${left ? `quedan ${left}${low ? ': pide otro rango' : ''}` : 'agotado'}</em>${left ? '' : `<button class="btn" data-more="${k}">Cargar otro rango</button>`}</div>`; }).join('');
      x('docs').innerHTML = queue.map(q => `<li><button disabled><b>Sin número todavía</b><span>${esc(q.b.code)}, ${money(totalOf(q.b))}</span><em class="pill wait">Espera un rango</em></button></li>`).join('') + docs.slice(0, 7).map(d => `<li><button data-d="${d.id}" aria-pressed="${d === sel}"><b>${d.encf}</b><span>${d.kind === 34 ? '−' : ''}${money(d.total)}${d.b.mine ? ', tu compra' : ''}</span><em class="pill ${NAME[d.status][1]}">${NAME[d.status][0]}</em></button></li>`).join('');
      x('rc').innerHTML = sel ? paper(sel) : ''; if (sel) { const r = sel.b.show?.room ?? sel.b.room; x('lit').className = `rcw ${(ROOMS[r] ?? r)?.theme ?? 'plum'}`; } x('ret').disabled = !sel || sel.kind !== 32 || docs.some(d => d.src === `${sel.b.code}:34`);
      if (sel && $('#f-xml').dataset.of !== String(sel.id)) { $('#f-xml').dataset.of = sel.id; $('#f-xml').value = sel.xml; }
      check();
    };
    const check = async () => { if (!sel) return; const ok = await verify($('#f-xml').value, sel.sig); x('sig').innerHTML = `<span class="pill ${ok ? 'ok' : 'no'}">${ok ? 'Firma válida' : 'Firma rota'}</span>`; return ok; };
    $('#f-xml').oninput = check; x('back').onclick = () => { $('#f-xml').value = sel.xml; check(); };
    x('docs').onclick = e => { const b = e.target.closest('[data-d]'); if (b) { sel = docs.find(d => d.id === +b.dataset.d); draw(); $(`[data-d="${sel.id}"]`, x('docs'))?.focus({ preventScroll: true }); } };
    const setMode = m => { mode = m;[...x('dg').children].forEach(b => b.setAttribute('aria-selected', b.dataset.m === m)); };
    const guard = f => async (...a) => { if (busy) return; busy = true; x('sell').disabled = true; try { await f(...a); } finally { busy = false; x('sell').disabled = false; draw(); } };
    x('dg').onclick = guard(async e => { const m = e.target.dataset.m; if (!m) return; const was = mode; setMode(m); if (was === 'down' && m !== 'down' && docs.some(d => d.status === 'Signed')) { trace.start('La DGII vuelve a responder'); await flush(); } });
    x('sell').onclick = guard(async () => { trace.start('Se venden dos boletos'); await sell(); });
    x('ret').onclick = guard(async () => { trace.start('Devolver una venta facturada'); await refund(sel); });
    x('seq').onclick = guard(async e => { const k = e.target.dataset.more; if (!k) return; trace.start('Llega un rango nuevo'); await more(k); });
    const more = async k => { const s = seq[k]; s.from = s.last + 1; s.next = s.from; s.last += 130; await trace.step('me', 'fis', `Cargas los números ${encf(k, s.from)} a ${encf(k, s.last)}`, `PUT /admin/fiscal/sequences/${k}\n\n${json({ from: s.from, to: s.last })}`); await flush(); };

    const act = f => guard(async () => { $('#f-xml').value = sel?.xml ?? ''; await f(); });
    scenes(x('sc'), {
      ok: ['Vender y facturar', act(async () => { setMode('ok'); trace.start('Se venden dos boletos'); await sell(); })],
      down: ['La DGII no responde', act(async () => { setMode('down'); trace.start('Venta con la DGII caída'); const d = await sell(); await pause(2000); trace.start('La DGII vuelve'); setMode('ok'); await flush(); await trace.step('fis', 'fis', `Mismo número, ${d.encf}, y ni un hueco`); })],
      ret: ['Una devolución', act(async () => { setMode('ok'); let d = docs.find(d => d.kind === 32 && d.status === 'Accepted' && !docs.some(o => o.src === `${d.b.code}:34`)); trace.start('Un cliente cancela'); if (!d) d = await sell(); sel = d; draw(); await pause(900); await refund(d); await trace.step('fis', 'fis', 'La nota no incluye el cargo por servicio: ese no se devuelve si cancela el cliente'); })],
      tam: ['Alguien toca el XML', act(async () => { setMode('ok'); if (!sel) { trace.start('Primero, una venta'); await sell(); } trace.start('Cambiar un importe ya firmado'); const v = $('#f-xml'); v.scrollIntoView({ block: 'nearest' }); await pause(700); v.value = v.value.replace(/<MontoTotal>[\d.]+/, '<MontoTotal>1.00'); await check(); await trace.step('me', 'fis', 'Alguien pone el total en 1.00', '<MontoTotal>1.00</MontoTotal>'); await trace.step('fis', 'fis', 'La firma ya no corresponde al contenido', 'SignedXml.CheckSignature(cert) → false', { bad: true }); await trace.step('fis', 'fis', 'Por eso una factura no se corrige: se emite otra nota'); })],
      out: ['Se acaban los números', act(async () => { setMode('ok'); seq[32].next = seq[32].last; trace.start('Queda un solo número'); draw(); await sell(); await pause(1100); trace.start('Y se vende otra vez'); await sell(); await pause(1800); trace.start('Llega un rango nuevo'); await more(32); })],
      dup: ['El aviso llega dos veces', act(async () => { setMode('ok'); trace.start('El mismo evento, dos veces'); const d = await sell(); await pause(700); await trace.step('bkg', 'fis', 'El aviso se repite tras un reinicio', `BookingConfirmedV1 ${json({ bookingCode: d.b.code })}`, { push: true }); await issue(d.b); })],
    });
    const mine = async quiet => { for (const b of mundo.buys) if (!docs.some(d => d.src === `${b.code}:32`) && !queue.some(q => q.src === `${b.code}:32`)) await issue({ ...b, mine: true }, 32, { quiet }); draw(); };
    mundo.on('compra', () => mine(true));
    mundo.on('reembolso', b => { const d = b.mine && docs.find(d => d.src === `${b.code}:32`); if (d) issue(d.b, 34, { fixes: d.encf, fee: b.refund === b.total, quiet: true }).then(draw); });
    (async () => {
      const s = mundo.shows.find(s => s.key === '0|casa|1'); for (const b of bookingsOf(s).filter(b => !b.mine).slice(0, 4)) await issue(b, 32, { quiet: true });
      sel = docs[0]; await mine(true); if (mundo.buys.length) sel = docs.find(d => d.b.mine) ?? sel; draw();
      trace.start('Elige un comprobante o una situación'); trace.step('me', 'fis', 'Pide los comprobantes de hoy', 'GET /admin/fiscal/documents?from=hoy'); trace.step('fis', 'me', `200: ${docs.length}, todos aceptados`, null, { reply: true });
    })();
    root.fis = { docs, queue, seq, issue, sell, refund, flush, setMode, more, verify, get sel() { return sel; } };
  },
});
