/* Editor de salas: pintar butacas, publicar versiones y no tocar lo vendido (01 RN-VEN-006 a 017; 03 §4.2). */
addDemo({
  id: 'salas', tab: 'Salas',
  title: 'Cambiar una sala sin tocar lo vendido',
  lead: 'Elige un pincel y pinta sobre el plano. Al publicar nace una versión nueva, y cada función sigue con la suya.',
  html: `<div data-x="sc"></div><div class="cols sa">
    <div class="panel occ" data-x="room"><div class="row" style="justify-content:space-between"><span class="row"><label class="vh" for="e-room">Sala</label><select id="e-room"></select></span><div class="tabs" role="group" aria-label="Versión del plano" data-x="ver"></div></div>
      <div class="brs" role="group" aria-label="Pincel" data-x="br"></div><p class="err" data-x="err" role="status" hidden></p><div data-x="map"></div>
      <div class="facts" data-x="nums"></div><div class="row" data-x="act"></div>
      <details class="csv" data-x="txt"><summary>Editar el plano como texto</summary><label class="vh" for="e-plan">Plano</label><textarea id="e-plan" spellcheck="false" autocapitalize="characters" autocomplete="off" rows="12"></textarea><p class="note">Una línea por fila. S estándar, P preferente, V reclinable, W silla de ruedas, C acompañante, punto si no hay nada.</p></details></div>
    <div class="side"><div class="panel"><h2>Funciones de esta sala</h2><p class="note" style="margin-top:4px">Cada una recuerda el plano con el que se vende.</p><ul class="shv" data-x="shows"></ul></div><div data-x="tr"></div></div></div>`,
  mount(root) {
    const x = k => $(`[data-x=${k}]`, root), trace = new Trace(x('tr'), [['me', 'Tú'], ['cin', 'Salas'], ['shw', 'Funciones'], ['bkg', 'Reservas'], ['db', 'Postgre&shy;SQL']]);
    const BR = { S: 'Estándar', P: 'Preferente', V: 'Reclinable', W: 'Silla de ruedas', C: 'Acompañante', '.': 'Quitar' };
    let r = 0, vers = [], uses = new Map(), cur = 2, look = null, brush = 'P', sm, busy = false, bad = [], raf = 0;
    const room = () => ROOMS[r], at = n => vers.find(v => v.n === n), draft = () => vers.find(v => v.status === 'Draft'), live = () => vers.filter(v => v.status !== 'Draft').at(-1);
    const read = text => { const w = Math.max(...text.split('\n').map(l => l.length)); return text.split('\n').map(l => [l.slice(0, l.indexOf(' ')), [...l.slice(l.indexOf(' ') + 1).padEnd(w - 2, '.')]]); };
    const text = v => v.rows.map(([l, c]) => `${l} ${c.join('')}`).join('\n'), lay = v => parsePlan(text(v), room());
    const copy = v => ({ n: vers.length + 1, status: 'Draft', rows: v.rows.map(([l, c]) => [l, [...c]]) });
    const shows = () => mundo.shows.filter(s => s.room === r && s.status === 'Published').sort((a, b) => a.start - b.start);
    const sold = s => bookingsOf(s).flatMap(b => b.lines.map(l => l.seat)), using = n => shows().filter(s => (uses.get(s.id) ?? 1) === n).length;
    const fresh = i => { r = i; uses = new Map(); vers = [{ n: 1, status: 'Published', rows: read(room().plan) }]; vers.push(copy(vers[0])); vers.forEach(v => v.layout = lay(v)); cur = 2; look = null; bad = []; $('#e-room').value = i; };

    /* ── Dibujo ── */
    const icon2 = c => c === '.' ? '<i class="hole2"></i>' : `<i class="${c}">${/[WC]/.test(c) ? use(`ico-${c.toLowerCase()}`) : use(c === 'V' ? 'recliner' : room().style)}</i>`;
    const draw = () => {
      const v = look ? at(uses.get(look.id) ?? 1) : at(cur), L = v.layout, ed = v.status === 'Draft' && !look, d = draft();
      x('room').className = `panel occ ${room().theme}`;
      x('ver').innerHTML = vers.map(w => `<button data-v="${w.n}" aria-selected="${!look && w.n === cur}">Versión ${w.n}${w.status === 'Draft' ? ', borrador' : ''}</button>`).join('');
      x('br').hidden = !ed; x('br').innerHTML = Object.entries(BR).map(([k, t]) => `<button data-c="${k}" aria-pressed="${k === brush}">${icon2(k)}${t}</button>`).join('');
      map(v, L, ed);
      const base = live().layout, diff = L.seats.length - base.seats.length, wc = L.seats.filter(s => s.seatType === 'WheelchairSpace').length;
      x('nums').innerHTML = `<div><b>${L.seats.length}</b><span>aforo${diff && !look ? `, ${diff > 0 ? '+' : '−'}${Math.abs(diff)}` : ''}</span></div><div><b>${L.rows}</b><span>filas</span></div><div><b>${wc}</b><span>sillas de ruedas</span></div><div><b>${look ? sold(look).length : L.aisles.length}</b><span>${look ? 'vendidas' : 'pasillos'}</span></div>`;
      x('act').innerHTML = look ? '<button class="btn" data-a="back">Volver al editor</button>' : ed ? '<button class="btn main" data-a="pub">Publicar la versión</button><button class="btn" data-a="row">Añadir una fila</button><button class="btn" data-a="cut">Quitar la última</button>' : `<button class="btn" data-a="copy" ${d ? 'disabled' : ''}>Editar una copia</button><span class="note">${v === live() ? 'Es la versión vigente' : using(v.n) ? `La usan ${using(v.n)} funciones` : 'Retirada'}. Un plano publicado no cambia.</span>`;
      x('txt').hidden = !ed; if (document.activeElement !== $('#e-plan')) $('#e-plan').value = text(v);
      x('shows').innerHTML = shows().map(s => { const n = uses.get(s.id) ?? 1, q = sold(s).length; return `<li><b>${hhmm(s.start)}</b><span>${esc(mundo.film(s.film).title)}<small><em class="pill ${n === live().n ? 'ok' : 'wait'}">Versión ${n}</em> ${q ? `${q} vendidas` : 'sin ventas'}</small></span><span class="row"><button class="btn" data-see="${s.id}" aria-pressed="${look === s}">Ver</button>${n < live().n ? `<button class="btn" data-to="${s.id}">Pasar a la ${live().n}</button>` : ''}</span></li>`; }).join('');
    };
    const map = (v, L, ed) => {
      const el = x('map'), old = sm && { big: sm.big, l: el.scrollLeft, t: el.scrollTop, f: el.contains(document.activeElement) && sm.focusId }; sm?.destroy();
      sm = new SeatMap(el, room(), L, { onTap: s => ed && paint(s.gridX, s.gridY), label: 'Plano de la sala' });
      if (old) { sm.big = old.big; sm.size(); el.scrollTo(old.l, old.t); if (old.f && L.byId.has(old.f)) sm.focus(old.f, true); }
      L.seats.forEach(s => { if (s.seatType === 'Vip') sm.btn.get(s.seatId).firstElementChild.outerHTML = use('recliner'); });
      const mark = new Set(look ? sold(look) : []); sm.paint(s => mark.has(s.seatId) ? { cls: 'sold', text: 'vendida' } : bad.includes(`${s.gridX},${s.gridY}`) ? { cls: 'rev', text: 'le falta un acompañante' } : { cls: '', text: ed ? `pintar como ${BR[brush].toLowerCase()}` : 'libre' });
      if (!ed) return;
      const g = sm.grid; v.rows.forEach(([, c], y) => c.forEach((ch, i) => ch === '.' && g.insertAdjacentHTML('beforeend', `<i class="hole" style="grid-area:${y + 1}/${i + 2}"></i>`)));
      let small = false; g.addEventListener('pointerdown', e => { small = sm.small; if (e.pointerType === 'touch' || small || e.button) return; drag = true; e.preventDefault(); point(e); });
      g.addEventListener('click', e => { if (!small && !e.target.closest('.s')) point(e); });
    };
    let drag = false;
    const point = e => { const b = sm.grid.getBoundingClientRect(), v = at(cur), X = Math.floor((e.clientX - b.left) / (b.width / (v.layout.columns + 1))) - 1, Y = Math.floor((e.clientY - b.top) / (b.height / v.rows.length)); if (X >= 0 && Y >= 0 && X < v.layout.columns && Y < v.rows.length) paint(X, Y); };
    addEventListener('pointermove', e => { if (drag) point(e); }); addEventListener('pointerup', () => drag = false); addEventListener('pointercancel', () => drag = false);
    const paint = (X, Y, ch = brush) => { const v = at(cur); if (busy && ch === brush || v.status !== 'Draft' || v.rows[Y][1][X] === ch) return; put(X, Y, ch); };
    const put = (X, Y, ch) => { const v = at(cur); v.rows[Y][1][X] = ch; v.layout = lay(v); bad = []; x('err').hidden = true; cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
    const fail = (msg, no = true) => { x('err').hidden = false; x('err').classList.toggle('no', no); x('err').textContent = msg; say(msg); };

    /* ── Servidor ── */
    const publish = async () => {
      const v = at(cur), old = live(); v.layout = lay(v); const alone = v.layout.seats.filter(s => s.seatType === 'WheelchairSpace' && !s.pairedSeatId);
      await trace.step('me', 'cin', `Guardas el borrador: ${v.layout.seats.length} butacas`, `PUT /admin/layouts/{id}/seats\n\n${json({ seatSpacing: room().spacing, seats: v.layout.seats.slice(0, 2).map(({ seatId, rowLabel, number, gridX, gridY, seatType }) => ({ seatId, rowLabel, number, gridX, gridY, seatType })) })}\n… y ${Math.max(0, v.layout.seats.length - 2)} más`);
      await trace.step('me', 'cin', 'Pides publicarlo', 'POST /admin/layouts/{id}/publish');
      if (!v.layout.seats.length || alone.length) { bad = alone.map(s => `${s.gridX},${s.gridY}`); draw(); const c = alone.length ? 'SeatLayout.WheelchairWithoutCompanion' : 'SeatLayout.Empty'; await trace.step('cin', 'me', `422: ${alone.length ? `${list(alone.map(s => s.label))} sin acompañante al lado` : 'la sala no tiene butacas'}`, json({ status: 422, code: c, seatIds: alone.map(s => s.seatId) }), { bad: true, reply: true }); fail(alone.length ? `Cada lugar para silla de ruedas necesita una butaca de acompañante al lado. Falta en ${list(alone.map(s => s.label))}.` : 'La sala necesita al menos una butaca.'); return false; }
      const n = using(old.n); v.status = 'Published';
      await trace.step('cin', 'db', `Publica la versión ${v.n}${n ? ` y deja la ${old.n} para quien la usa` : ` y retira la ${old.n}`}`, `BEGIN;\nUPDATE cinemas.seat_layouts SET status = 'Published' WHERE id = @New AND status = 'Draft';\nUPDATE cinemas.auditoriums SET current_layout_version_id = @New WHERE id = @Room;\n${n ? `-- la versión ${old.n} sigue publicada: ${n} funciones la usan` : "UPDATE cinemas.seat_layouts SET status = 'Retired' WHERE id = @Old;"}\nCOMMIT;`);
      draw(); await trace.step('cin', 'me', `204. Las funciones nuevas nacen con la versión ${v.n}`, null, { reply: true }); return true;
    };
    const switchTo = async s => {
      const q = sold(s).length; trace.start(`Pasar la función de las ${hhmm(s.start)} al plano nuevo`);
      await trace.step('me', 'shw', 'Lo pides para esta función', `POST /admin/showtimes/{id}/use-current-layout`);
      await trace.step('shw', 'bkg', 'Pregunta a Reservas si tiene butacas vendidas o apartadas', 'IBookingsApi.HasSalesAsync(showtimeId)'); await trace.step('bkg', 'shw', q ? `Sí: ${q}` : 'No, ninguna', null, { reply: true, bad: q > 0 });
      if (q) { await trace.step('shw', 'me', `409: ya se vendieron ${q}. Conserva su plano`, json({ status: 409, code: 'Showtime.HasSales', soldSeats: q }), { bad: true, reply: true }); fail(`La función de las ${hhmm(s.start)} ya vendió ${q} butacas con el plano anterior. Cambiarlo dejaría boletos que no coinciden con la sala.`); return; }
      uses.set(s.id, live().n); await trace.step('shw', 'me', `200. Desde ahora se vende con la versión ${live().n}`, null, { reply: true });
    };
    /** Una butaca vendida que en la versión vigente se llama de otra forma. */
    const renamed = s => { const a = at(uses.get(s.id) ?? 1).layout, b = live().layout; for (const id of sold(s)) { const o = a.byId.get(id), w = o && b.seats.find(t => t.gridX === o.gridX && t.gridY === o.gridY); if (w && w.label !== o.label) return [o.label, w.label]; } return null; };

    const guard = f => async (...a) => { if (busy) return; busy = true; try { await f(...a); } finally { busy = false; draw(); } };
    x('br').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { brush = b.dataset.c; draw(); $(`[data-c="${brush}"]`, x('br')).focus({ preventScroll: true }); } };
    x('ver').onclick = e => { if (e.target.dataset.v && !busy) { cur = +e.target.dataset.v; look = null; bad = []; x('err').hidden = true; draw(); } };
    x('act').onclick = guard(async e => {
      const a = e.target.dataset.a, v = at(cur); if (!a) return; x('err').hidden = true;
      if (a === 'back') look = null;
      if (a === 'pub') { trace.start(`Publicar la versión ${v.n}`); await publish(); }
      if (a === 'copy') { const d = copy(v); d.layout = lay(d); vers.push(d); cur = d.n; trace.start('Una copia para editar'); await trace.step('me', 'cin', 'La publicada no se toca. Nace un borrador', `POST /admin/auditoriums/{id}/layouts\n\n${json({ copyFromLayoutId: '…' })}`); }
      if (a === 'row') { const next = [...'ABCDEFGHJKLMNPQRSTUVWXYZ'].find(c => c > v.rows.at(-1)[0]); if (next) v.rows.push([next, v.rows.at(-1)[1].map(c => c === '.' ? '.' : /[WC]/.test(c) ? 'S' : c)]); v.layout = lay(v); }
      if (a === 'cut' && v.rows.length > 1) { v.rows.pop(); v.layout = lay(v); }
    });
    x('shows').onclick = guard(async e => { const s = mundo.shows.find(s => s.id === (e.target.dataset.see ?? e.target.dataset.to)); if (!s) return; x('err').hidden = true; if (e.target.dataset.to) await switchTo(s); else { look = look === s ? null : s; bad = []; if (look) { const q = renamed(s); if (q) fail(`Quien compró ${q[0]} la encuentra como ${q[0]}. En la versión ${live().n}, esa butaca se llama ${q[1]}.`, false); } } });
    $('#e-room').innerHTML = ROOMS.map((q, i) => `<option value="${i}">${q.name}, ${q.about}</option>`).join('');
    $('#e-room').onchange = e => { if (busy) { e.target.value = r; return; } fresh(+e.target.value); x('err').hidden = true; draw(); };
    $('#e-plan').oninput = e => { const L = parsePlan(e.target.value, room()), bads = L.errors.filter(q => !/WheelchairWithoutCompanion/.test(q)); if (bads.length) { fail(bads[0].replace(/ \(.*\)/, '')); return; } x('err').hidden = true; const v = at(cur); v.rows = read(e.target.value.toUpperCase().split('\n').filter(l => l.trim()).map(l => l.trim().replace(/\s+/, ' ')).join('\n')); v.layout = lay(v); draw(); };

    /* ── Situaciones ── */
    const act = (i, f) => guard(async () => { fresh(i); x('err').hidden = true; draw(); await pause(600); await f(); });
    const wash = async cells => { for (const [X, Y, ch] of cells) { put(X, Y, ch); await pause(55); } await pause(500); };
    scenes(x('sc'), {
      aisle: ['Un pasillo nuevo', act(2, async () => {
        const v = at(2), X = 11; brush = '.'; trace.start('Se abre un pasillo en el centro'); await wash(v.rows.map((_, y) => [X, y, '.']));
        await trace.step('me', 'me', 'El pasillo no gasta número: las butacas de un lado cambian de nombre'); const ok = await publish(); await pause(1500);
        const s = ok && shows().find(s => sold(s).length && renamed(s)); if (s) { look = s; draw(); const q = renamed(s); trace.start(`La función de las ${hhmm(s.start)} ya estaba vendida`); await trace.step('shw', 'cin', 'Pide el plano con el que se vendió, la versión 1', 'ICinemasApi.GetLayoutAsync(layoutVersionId)'); await trace.step('cin', 'shw', `Su ${q[0]} sigue siendo ${q[0]}. En la versión 2 sería ${q[1]}`, null, { reply: true }); fail(`Quien compró ${q[0]} la encuentra como ${q[0]}. En la versión 2, esa butaca se llama ${q[1]}.`, false); }
      })],
      wheel: ['Falta un acompañante', act(0, async () => { const w = at(2).layout.seats.find(s => s.seatType === 'WheelchairSpace' && s.pairedSeatId), c = at(2).layout.byId.get(w.pairedSeatId); brush = 'S'; trace.start('Alguien cambia una butaca de acompañante'); await wash([[c.gridX, c.gridY, 'S']]); await publish(); await pause(2400); trace.start('La vuelve a poner'); brush = 'C'; await wash([[c.gridX, c.gridY, 'C']]); await publish(); })],
      vip: ['Reforma con reclinables', act(0, async () => { const v = at(2); brush = 'V'; trace.start('Las filas K y L pasan a reclinables, una de cada dos'); const cells = []; for (const l of ['K', 'L']) { const y = v.rows.findIndex(q => q[0] === l); v.rows[y][1].forEach((c, X) => c !== '.' && cells.push([X, y, X % 2 ? 'V' : '.'])); } await wash(cells); await trace.step('me', 'me', `El aforo pasa de ${live().layout.seats.length} a ${at(2).layout.seats.length}`); await publish(); })],
      sold: ['Pasar una función al plano nuevo', act(0, async () => { const v = at(2), y = v.rows.length - 2; brush = 'P'; trace.start('Primero, una versión nueva'); await wash(v.rows[y][1].map((c, X) => c === 'S' ? [X, y, 'P'] : null).filter(Boolean)); await publish(); await pause(1100); const a = shows().find(s => sold(s).length), b = shows().find(s => !sold(s).length); await switchTo(a); draw(); await pause(2400); if (b) { x('err').hidden = true; await switchTo(b); } })],
    });
    mundo.on('funciones', () => { if (!busy && !root.hidden) draw(); }); this.onshow = () => draw();
    fresh(0); draw(); trace.start('Pinta algo y publícalo'); trace.step('me', 'cin', 'Copias el plano vigente para editarlo', `POST /admin/auditoriums/{id}/layouts\n\n${json({ copyFromLayoutId: '…' })}`); trace.step('cin', 'me', `201, borrador con ${at(2).layout.seats.length} butacas`, null, { reply: true });
    root.sal = { put, publish, switchTo, renamed, fresh, at, sold, shows, text, lay, draw, get vers() { return vers; }, get uses() { return uses; }, set brush(b) { brush = b; draw(); } };
  },
});
