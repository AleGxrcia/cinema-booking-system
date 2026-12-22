/* Tarifas: el tarifario en borrador, una semana de precios y el simulador que explica cada importe (01 §7.4, 03 §4.4). */
addDemo({
  id: 'tarifas', tab: 'Tarifas',
  title: 'De dónde sale cada precio',
  lead: 'Gana la regla más concreta. Cambia un importe o añade una regla y la semana se recalcula al momento; nadie la paga hasta que publiques.',
  html: `<div data-x="sc"></div>
    <div class="cols t2"><div class="panel t-wk"><div class="row" style="justify-content:space-between"><h2>Una semana de precios</h2><span class="note" data-x="who"></span></div><div class="wk" data-x="wk"></div><p class="note" style="margin-top:12px">Toca una casilla para ver cómo se calcula. Con borde claro, lo que cambia respecto a lo publicado.</p></div>
    <div class="panel t-sim" data-x="sim"></div>
    <div class="panel t-ru"><div class="row" style="justify-content:space-between"><h2>Reglas <span data-x="ver"></span></h2><button class="btn" data-x="add">Añadir regla</button></div><form data-x="form" class="nr" hidden></form><ul class="rl2" data-x="rules"></ul><p class="err no" data-x="err" hidden></p><div class="row" style="margin-top:14px"><button class="btn buy" data-x="pub">Publicar</button><button class="btn" data-x="undo">Descartar cambios</button></div></div>
    <div class="t-tr" data-x="tr"></div></div>`,
  mount(root) {
    const x = k => $(`[data-x=${k}]`, root), D = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'], DL = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'], F = ['2D', '3D', 'IMAX'];
    const SEAT = { Standard: 'Estándar', Preferred: 'Preferente', Vip: 'VIP' };
    const low = k => k === 'Vip' ? 'VIP' : SEAT[k].toLowerCase();
    const trace = new Trace(x('tr'), [['me', 'Tú'], ['api', 'Tarifas'], ['db', 'Postgre&shy;SQL'], ['bkg', 'Reservas']]);
    const copy = rs => rs.map(r => ({ ...r }));
    let rules = copy(PRICING.rules), at = { format: '2D', part: 'Noche', day: 3 }, seat = 'Standard', ticket = 'ADULT', n = 100, busy = false, bad = [];
    const dirty = () => JSON.stringify(rules) !== JSON.stringify(PRICING.rules);
    const words = r => { const w = [r.ticket ? TICKET[r.ticket] : r.kind === 'BasePrice' ? 'Cualquiera' : 'Todos los boletos', r.format, r.seat && `butaca ${low(r.seat)}`, r.days && list(r.days.map(d => DL[d - 1])), r.part && r.part.toLowerCase()].filter(Boolean); return w.join(', '); };
    const calc = (o = {}, rs = rules) => PRICING.line({ ...at, seat, ticket, ...o }, rs);

    const drawWeek = () => {
      const all = F.flatMap(f => Object.keys(PARTS).map(p => ({ format: f, part: p }))), vals = all.flatMap(c => D.map((_, d) => calc({ ...c, day: d + 1 }).price)).filter(Boolean), lo = Math.min(...vals), hi = Math.max(...vals);
      x('who').textContent = `${TICKET[ticket]}, butaca ${low(seat)}, en pesos`;
      x('wk').innerHTML = `<span></span>${D.map(d => `<b>${d}</b>`).join('')}` + all.map(c => `<span><b>${c.format}</b> ${c.part.toLowerCase()}</span>${D.map((_, d) => {
        const p = calc({ ...c, day: d + 1 }).price, was = calc({ ...c, day: d + 1 }, PRICING.rules).price, on = at.format === c.format && at.part === c.part && at.day === d + 1;
        return `<button class="${p === was ? '' : 'chg'}" aria-pressed="${on}" data-c="${c.format}|${c.part}|${d + 1}" style="--h:${p ? Math.round(25 + 75 * (hi === lo ? .5 : (p - lo) / (hi - lo))) : 0}%" aria-label="${c.format}, ${DL[d]}, ${c.part.toLowerCase()}: ${p ? p + ' pesos' : 'sin precio'}">${p ?? '–'}</button>`; }).join('')}`).join('');
    };
    const drawSim = () => {
      const l = calc(), fee = PRICING.fee, tag = (r, why) => `<li class="${why ? 'lose' : 'win'}"><span>${esc(words(r))}</span><b>${r.kind === 'Surcharge' ? '+' : ''}${r.amount}</b>${why ? `<small>${why}</small>` : ''}</li>`;
      const why = (r, w) => PRICING.spec(r) < PRICING.spec(w) ? `Menos concreta: ${PRICING.spec(r)} condiciones contra ${PRICING.spec(w)}` : r.prio < w.prio ? `Igual de concreta, pero prioridad ${r.prio} contra ${w.prio}` : 'Empata con la que gana: así no se puede publicar';
      x('sim').innerHTML = `<div class="row pickr" role="group" aria-label="Butaca">${Object.entries(SEAT).map(([k, t]) => `<button class="st3 ${k === 'Vip' ? 'indigo' : k === 'Preferred' ? 'teal' : 'brass'}" data-seat="${k}" aria-pressed="${k === seat}"><i>${use(k === 'Vip' ? 'recliner' : 'rocker')}</i>${t}</button>`).join('')}</div>
        <div class="tabs" role="group" aria-label="Boleto">${['ADULT', 'CHILD', 'SENIOR'].map(k => `<button data-ticket="${k}" aria-selected="${k === ticket}">${TICKET[k]}</button>`).join('')}</div>
        <p class="note" style="margin-top:14px">${at.format}, ${DL[at.day - 1]}, ${at.part.toLowerCase()}</p>
        ${l.price == null ? `<p class="bigp">Sin precio</p><p class="err no">Ninguna regla cubre este caso. Una función así no se puede publicar.</p>` : `<p class="bigp">${money(l.price + fee)}</p>
        <ol class="why"><li><h3>Precio base</h3><ul>${l.bases.map((r, i) => tag(r, i ? why(r, l.base) : '')).join('')}</ul></li>
        <li><h3>Recargo por la butaca</h3>${l.closed ? '<p class="note">Ninguno: la regla base ya fija este tipo de butaca.</p>' : l.extras.length ? `<ul>${l.extras.map((r, i) => tag(r, i ? why(r, l.extra) : '')).join('')}</ul>` : '<p class="note">Ninguno.</p>'}</li>
        <li><h3>Cargo por servicio</h3><ul><li class="win"><span>Por boleto, solo en línea</span><b>+${fee}</b></li></ul></li></ol>
        <dl class="hrs" style="border-top:1px solid var(--line);padding-top:12px"><dt>Entrada sin impuesto</dt><dd>${money(cents(l.price - itbis(l.price)))}</dd><dt>ITBIS de la entrada, 18 %</dt><dd>${money(itbis(l.price))}</dd><dt>ITBIS del cargo</dt><dd>${money(itbis(fee))}</dd></dl>`}`;
      x('sim').querySelectorAll('[data-seat]').forEach(b => b.onclick = () => { seat = b.dataset.seat; draw(); });
      x('sim').querySelectorAll('[data-ticket]').forEach(b => b.onclick = () => { ticket = b.dataset.ticket; draw(); });
    };
    const drawRules = () => {
      const l = calc(), used = new Set([l.base?.id, l.extra?.id]);
      x('ver').innerHTML = dirty() ? `<span class="pill wait">Versión ${PRICING.version + 1}, borrador</span>` : `<span class="pill ok">Versión ${PRICING.version}, publicada</span>`;
      x('pub').disabled = x('undo').disabled = !dirty() || busy;
      x('rules').innerHTML = ['BasePrice', 'Surcharge'].map(k => `<li class="h">${k === 'BasePrice' ? 'Precio base' : 'Recargo por la butaca'}</li>` + rules.filter(r => r.kind === k).map(r => `<li class="${used.has(r.id) ? 'use' : ''} ${bad.includes(r.id) ? 'bad' : ''}"><span>${esc(words(r))}${r.prio ? `<small>Prioridad ${r.prio}</small>` : ''}</span><input type="number" inputmode="numeric" min="0" step="5" value="${r.amount}" data-amt="${r.id}" aria-label="Importe de: ${esc(words(r))}"><button class="ic" data-del="${r.id}" aria-label="Quitar: ${esc(words(r))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>`).join('')).join('');
    };
    const draw = () => { drawWeek(); drawSim(); drawRules(); };
    x('wk').onclick = e => { const c = e.target.dataset?.c; if (!c) return; const [f, p, d] = c.split('|'); at = { format: f, part: p, day: +d }; draw(); $(`[data-c="${c}"]`, x('wk')).focus({ preventScroll: true }); };
    x('rules').oninput = e => { const r = rules.find(r => r.id === e.target.dataset.amt); if (!r) return; r.amount = Math.max(0, +e.target.value || 0); drawWeek(); drawSim(); x('ver').innerHTML = `<span class="pill wait">Versión ${PRICING.version + 1}, borrador</span>`; x('pub').disabled = x('undo').disabled = !dirty(); };
    x('rules').onclick = e => { const b = e.target.closest('[data-del]'); if (!b) return; rules = rules.filter(r => r.id !== b.dataset.del); bad = []; x('err').hidden = true; draw(); };
    x('undo').onclick = () => { rules = copy(PRICING.rules); bad = []; x('err').hidden = true; draw(); };

    const form = x('form'), opt = (o, all) => `<option value="">${all}</option>${Object.entries(o).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}`;
    form.innerHTML = `<div class="two"><label class="fld">Tipo<select id="t-kind"><option value="BasePrice">Precio base</option><option value="Surcharge">Recargo</option></select></label><label class="fld">Importe<input id="t-amt" type="number" inputmode="numeric" min="0" step="5" value="150"></label>
      <label class="fld">Boleto<select id="t-ticket">${opt(TICKET, 'Todos')}</select></label><label class="fld">Formato<select id="t-format">${opt({ '2D': '2D', '3D': '3D', IMAX: 'IMAX' }, 'Todos')}</select></label>
      <label class="fld">Butaca<select id="t-seat">${opt(SEAT, 'Todas')}</select></label><label class="fld">Franja<select id="t-part">${opt({ Matiné: 'Matiné, hasta las 17:00', Noche: 'Noche, desde las 17:00' }, 'Todo el día')}</select></label></div>
      <fieldset class="dy"><legend>Días. Sin marcar, todos</legend>${D.map((d, i) => `<label><input type="checkbox" value="${i + 1}" id="t-d${i}"><span>${d}</span></label>`).join('')}</fieldset>
      <label class="fld">Prioridad, solo para desempatar<input id="t-prio" type="number" inputmode="numeric" value="0"></label><p class="err no" id="t-err" hidden></p><button class="btn go">Añadir al borrador</button>`;
    $('#t-ticket').value = 'ADULT'; $('#t-format').value = '2D';
    x('add').onclick = () => { form.hidden = !form.hidden; x('add').textContent = form.hidden ? 'Añadir regla' : 'Cerrar'; };
    form.onsubmit = e => {
      e.preventDefault(); const v = id => $('#t-' + id).value || null, days = [...form.querySelectorAll('.dy input:checked')].map(i => +i.value), kind = v('kind');
      const r = R(`r${++n}`, kind, +v('amt') || 0, { ticket: v('ticket'), format: v('format'), seat: v('seat'), part: v('part'), days: days.length ? days : null }, +v('prio') || 0);
      const err = kind === 'BasePrice' && !r.ticket ? 'Un precio base necesita un tipo de boleto.' : kind === 'Surcharge' && !r.seat ? 'Un recargo necesita un tipo de butaca.' : '';
      $('#t-err').hidden = !err; $('#t-err').textContent = err; if (err) return;
      rules.push(r); form.hidden = true; x('add').textContent = 'Añadir regla'; focusOn(r); draw();
    };
    const focusOn = r => { at = { format: r.format ?? at.format, part: r.part ?? at.part, day: r.days?.[0] ?? at.day }; if (r.seat) seat = r.seat; if (r.ticket && r.ticket !== 'COMPANION') ticket = r.ticket; };

    const publish = async () => {
      const next = PRICING.version + 1, clash = PRICING.clashes(rules), used = [...new Set(mundo.shows.filter(s => s.status === 'Published').map(s => s.format))], lost = used.filter(f => D.some((_, d) => Object.keys(PARTS).some(p => PRICING.line({ format: f, part: p, day: d + 1, seat: 'Standard', ticket: 'ADULT' }, rules).price == null)));
      trace.start(`Publicar la versión ${next}`); bad = []; x('err').hidden = true;
      await trace.step('me', 'api', 'Pides publicar el borrador', 'POST /admin/price-lists/{id}/publish');
      await trace.step('api', 'api', `Busca parejas de reglas que puedan ganar a la vez, entre ${rules.length}`, 'Misma cantidad de condiciones, misma prioridad\ny un caso real que cumpla las dos.');
      const no = async (code, text, ids, extra) => { bad = ids; await trace.step('api', 'me', `422 ${code}`, json({ status: 422, code, ...extra }), { bad: true, reply: true, open: true }); x('err').hidden = false; x('err').textContent = text; draw(); return false; };
      if (clash.length) { const [a, b] = clash[0]; return no('PriceList.AmbiguousRules', `«${words(a)}» y «${words(b)}» son igual de concretas y pueden coincidir. Da más prioridad a una.`, [a.id, b.id], { pairs: clash.map(p => p.map(words)) }); }
      if (lost.length) return no('PriceList.MissingAdultPrice', `Falta precio de adulto para ${list(lost)}, y ya hay funciones publicadas en ese formato.`, [], { formats: lost });
      await trace.step('api', 'db', 'Cierra la versión anterior y publica esta, sin que se pisen las fechas', `BEGIN;\nUPDATE pricing.price_lists SET valid_to = @Yesterday WHERE cinema_id = @Id AND status = 'Published';\nUPDATE pricing.price_lists SET status = 'Published', valid_from = @Today WHERE id = @Draft;\nINSERT INTO pricing.audit_log …; -- quién, antes y después\nCOMMIT;`);
      PRICING.version = next; PRICING.rules = copy(rules); mundo.emit('tarifas');
      await trace.step('api', 'me', `204. La versión ${next} vale para las compras que empiecen desde ahora`, null, { reply: true });
      say('Tarifario publicado'); draw(); return true;
    };
    x('pub').onclick = async () => { if (busy) return; busy = true; await publish(); busy = false; draw(); };

    const act = f => async () => { if (busy) return; busy = true; try { await f(); } finally { busy = false; draw(); } };
    const fresh = () => { rules = copy(PRICING.rules).filter(r => !r.guion); bad = []; x('err').hidden = true; draw(); };
    const plus = (kind, amount, cond, prio) => { const r = { ...R(`r${++n}`, kind, amount, cond, prio), guion: true }; rules.push(r); focusOn(r); draw(); return r; };
    scenes(x('sc'), {
      hit: ['Dos reglas empatan', act(async () => {
        fresh(); seat = 'Standard'; rules.find(r => r.id === 'r5') && (rules.find(r => r.id === 'r5').prio = 0);
        trace.start('Se crea una matiné'); plus('BasePrice', 150, { ticket: 'ADULT', format: '2D', part: 'Matiné' }); at.day = 3; draw();
        await trace.step('me', 'me', 'Añades «Adulto, 2D, matiné» a 150. Pero el miércoles ya tenía su propia regla'); await pause(1800);
        if (await publish()) return; await pause(2600);
        rules.find(r => r.id === 'r5').prio = 10; bad = []; x('err').hidden = true; draw(); await pause(700); await publish();
      })],
      d3: ['Abrir el 3D', act(async () => { fresh(); seat = 'Standard'; ticket = 'ADULT'; trace.start('El 3D no tenía precio'); at = { format: '3D', part: 'Noche', day: 5 }; draw(); await pause(1200); plus('BasePrice', 170, { ticket: 'CHILD', format: '3D' }); plus('BasePrice', 170, { ticket: 'SENIOR', format: '3D' }); plus('BasePrice', 220, { ticket: 'ADULT', format: '3D' }); await pause(1000); if (await publish()) await trace.step('api', 'bkg', 'Desde ahora, Programación puede publicar funciones en 3D', 'IPricingApi.HasPriceForAsync({ format: "3D", … }) → true'); })],
      vip: ['Precio cerrado', act(async () => { fresh(); at = { format: '2D', part: 'Noche', day: 4 }; seat = 'Vip'; ticket = 'ADULT'; draw(); trace.start('Jueves VIP a 200, todo incluido'); await trace.step('me', 'me', 'Hasta ahora: 180 de base y 100 de recargo'); await pause(1500); plus('BasePrice', 200, { ticket: 'ADULT', format: '2D', seat: 'Vip', days: [4] }); await trace.step('me', 'me', 'La regla nueva ya fija la butaca, así que el recargo no se suma'); await pause(1200); await publish(); })],
      froz: ['Sube con una compra a medias', act(async () => {
        fresh(); at = { format: '2D', part: 'Noche', day: 5 }; seat = 'Standard'; ticket = 'ADULT'; draw();
        const old = calc({}, PRICING.rules).price, v = PRICING.version;
        trace.start('Alguien está comprando y el precio sube');
        await trace.step('bkg', 'api', `Una persona aparta su butaca: ${money(old)}, con la versión ${v}`, json({ priceListId: `versión ${v}`, price: old })); await pause(900);
        const r = rules.find(r => r.id === 'r1'); r.amount = r.amount >= 230 ? 180 : r.amount + 20; draw(); await pause(700);
        const now = calc().price; if (!await publish()) return; trace.start('El precio subió, pero su compra no');
        await trace.step('bkg', 'api', 'Esa persona cambia un boleto y Reservas recotiza', `IPricingApi.QuoteAsync(context, lines, priceListId: versión ${v})`);
        await trace.step('api', 'bkg', `Sigue pagando ${money(old)}: usa la versión con la que empezó`, null, { reply: true });
        await trace.step('bkg', 'api', `Quien aparte ahora paga ${money(now)}, con la versión ${PRICING.version}`, `IPricingApi.QuoteAsync(context, lines)  → versión ${PRICING.version}`);
      })],
    });
    at.day = priceCtx(TOMORROW, '18:40', '2D').day; draw();
    trace.start('Simular un precio'); trace.step('me', 'api', 'Cada casilla es una consulta al mismo motor que cobra', `POST /admin/pricing/simulate\n\n${json({ format: at.format, auditoriumType: 'Standard', startsAtLocal: 'mañana 18:40', lines: [{ seatType: seat, ticketTypeCode: ticket }] })}`); trace.step('api', 'me', `200: ${money(calc().price)} más el cargo, con la regla aplicada en cada paso`, null, { reply: true });
    root.tar = { get rules() { return rules; }, set rules(v) { rules = v; draw(); }, publish, calc, words, draw };
  },
});
