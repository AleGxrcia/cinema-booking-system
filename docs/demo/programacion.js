/* Programación: una línea de tiempo por sala. Las reglas son las de 01 §7.3 y las respuestas, las de 03 §4.3. */
addDemo({
  id: 'programacion', tab: 'Programación',
  title: 'Programar el día sin que nada choque',
  lead: 'Arrastra una función a otra hora o a otra sala, o tócala y usa los controles. Si no cabe, el servidor lo dice y la función vuelve a su sitio.',
  html: `<div data-x="sc"></div>
    <div class="row" style="justify-content:space-between;margin-bottom:10px"><p class="cap" style="margin:0" data-x="day"></p><button class="btn" data-x="new">Nueva función</button></div>
    <div class="tl scroll" tabindex="0" role="group" aria-label="Línea de tiempo por sala"><div class="tlin" data-x="tl"></div></div>
    <p class="note tkey"><i class="ads"></i>Publicidad, 20 min<i class="fm"></i>Película<i class="cl"></i>Limpieza, 15 min<i class="dr"></i>Borrador</p>
    <div class="cols prog"><div class="panel" data-x="ins"></div><div data-x="tr"></div></div>`,
  mount(root) {
    const x = k => $(`[data-x=${k}]`, root), T0 = 600, T1 = 1620, OPEN = 600, LAST = 1500, SPAN = T1 - T0;      // de 10:00 a 03:00; último inicio, 01:00
    const trace = new Trace(x('tr'), [['me', 'Tú'], ['ot', 'Otra persona'], ['api', 'Funciones'], ['mod', 'Otros módulos'], ['db', 'Postgre&shy;SQL']]);
    const maint = [{ room: 3, start: 660, end: 840, why: 'Mantenimiento del proyector' }], FMT = ['2D', '2D', '2D,IMAX,3D', '2D'];
    let sel = null, ghost = null, bad = null, busy = false, n = 0, seen = new Set();
    const R0 = i => ROOMS[i].name, name = s => `${mundo.film(s.film).title}, ${hhmm(s.start)}`;
    const live = () => mundo.shows.filter(s => s.status !== 'Cancelled');
    const body = s => ({ movieId: s.film, auditoriumId: R0(s.room), startsAtLocal: `${isoDay(TOMORROW, s.start)}T${hhmm(s.start)}`, format: s.format, versionKind: /subt/.test(s.version) ? 'Subtitled' : /dobl/.test(s.version) ? 'Dubbed' : 'Original' });
    const isoDay = (d, m = 0) => { const y = new Date(d); if (m >= 1440) y.setDate(y.getDate() + 1); return `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`; };

    /** ShowtimeSchedulingPolicy: devuelve todos los incumplimientos, no solo el primero. */
    const check = s => {
      const out = [], end = freeAt(s), m = maint.find(m => m.room === s.room && s.start < m.end && end > m.start);
      if (!FMT[s.room].split(',').includes(s.format)) out.push(['422 Showtime.FormatNotSupported', `La ${R0(s.room)} no proyecta en ${s.format}.`]);
      if (m) out.push(['422 Showtime.AuditoriumUnavailable', `${m.why}, de ${hhmm(m.start)} a ${hhmm(m.end)}.`]);
      if (s.start < OPEN || s.start > LAST || end > T1) out.push(['422 Showtime.OutsideOperatingHours', 'El cine abre a las 10:00, la última función empieza a la 01:00 y la sala debe quedar libre a las 03:00.']);
      return out;
    };
    const hits = s => live().filter(o => o.id !== s.id && o.room === s.room && s.start < freeAt(o) && freeAt(s) > o.start);

    /* ── Dibujo ── */
    const pct = m => (m - T0) * 100 / SPAN;
    const block = (s, cls = '') => {
      const len = freeAt(s) - s.start, f = mundo.film(s.film), w = m => `width:${m * 100 / len}%`;
      return `<button class="sh ${cls} ${s.status === 'Draft' ? 'draft' : ''} ${s.id === sel ? 'sel' : ''} ${bad?.includes(s.id) ? 'bad' : ''}" data-id="${s.id}" aria-pressed="${s.id === sel}" style="left:${pct(s.start)}%;width:${len * 100 / SPAN}%" aria-label="${esc(f.title)}, ${R0(s.room)}, de ${hhmm(s.start)} a ${hhmm(endOf(s))}, ${s.status === 'Draft' ? 'borrador' : 'publicada'}"><i class="ads" style="${w(s.ads)}"></i><span class="fm"><b>${esc(f.title)}</b><em>${hhmm(s.start)}–${hhmm(endOf(s))}${s.pending ? ' · revisar' : ''}</em></span><i class="cl" style="${w(s.clean)}"></i></button>`;
    };
    const draw = () => {
      const hours = Array.from({ length: Math.floor(SPAN / 120) + 1 }, (_, i) => T0 + i * 120);
      x('tl').innerHTML = `<div class="hr"><span></span><div>${hours.map(h => `<i style="left:${pct(h)}%">${hhmm(h)}</i>`).join('')}</div></div>` + ROOMS.map((r, i) => `<div class="rw ${r.theme}" data-room="${i}"><span><b>${r.name}</b>${r.about}</span><div class="lane">${hours.map(h => `<u style="left:${pct(h)}%"></u>`).join('')}<u class="mn" style="left:${pct(1440)}%"></u>${maint.filter(m => m.room === i).map(m => `<div class="mt" style="left:${pct(m.start)}%;width:${(m.end - m.start) * 100 / SPAN}%">${m.why}</div>`).join('')}${live().filter(s => s.room === i).map(s => block(s)).join('')}${ghost?.room === i ? block(ghost, 'ghost') : ''}</div></div>`).join('');
      inspect();
    };
    const inspect = () => {
      const s = mundo.shows.find(s => s.id === sel), box = x('ins');
      if (!s) { box.innerHTML = '<h2>Elige una función</h2><p class="note" style="margin-top:8px">Tócala en la línea de tiempo para ver sus horas, moverla, publicarla o cancelarla.</p>'; return; }
      const f = mundo.film(s.film), draft = s.status === 'Draft', locked = s.status === 'Cancelled' || !draft && s.sold > 0;
      const price = PRICING.line({ ...priceCtx(TOMORROW, hhmm(s.start), s.format), ticket: 'ADULT', seat: 'Standard' }).price;
      box.innerHTML = `<div class="show ${ROOMS[s.room].theme}">${ART(f.id, 'post')}<div><h2>${esc(f.title)}</h2><p class="note">${s.format} ${esc(s.version)}, ${R0(s.room)}</p><p style="margin-top:8px">${{ Draft: '<span class="pill wait">Borrador</span>', Published: '<span class="pill ok">Publicada</span>', Cancelled: '<span class="pill no">Cancelada</span>' }[s.status]} ${s.sold ? `${s.sold} vendidas` : s.status === 'Published' ? 'Sin ventas' : ''}</p></div></div>
        <dl class="hrs"><dt>Publicidad</dt><dd>${hhmm(s.start)}</dd><dt>Empieza la película</dt><dd>${hhmm(s.start + s.ads)}</dd><dt>Termina</dt><dd>${hhmm(endOf(s))}</dd><dt>Sala libre otra vez</dt><dd>${hhmm(freeAt(s))}</dd><dt>Día en los reportes</dt><dd>${shortDay(TOMORROW)}</dd><dt>Adulto desde</dt><dd>${price ? money(price) : 'sin precio'}</dd></dl>
        ${s.pending ? `<p class="err no" style="margin-top:12px">La película dura ahora ${s.pending} min y aquí ya no cabe. Muévela y vuelve a intentarlo.</p>` : ''}
        ${locked ? `<p class="err" style="margin-top:12px">${s.status === 'Cancelled' ? 'Función cancelada. Sus reembolsos siguen en su propia pantalla.' : 'Tiene boletos vendidos: no se mueve ni cambia de sala. Solo se puede cancelar.'}</p>` : `<div class="two mv"><label class="fld">Sala<select id="p-room">${ROOMS.map((r, i) => `<option value="${i}" ${i === s.room ? 'selected' : ''}>${r.name}, ${r.about}</option>`).join('')}</select></label><label class="fld">Formato<select id="p-fmt">${['2D', '3D', 'IMAX'].map(k => `<option ${k === s.format ? 'selected' : ''}>${k}</option>`).join('')}</select></label></div>
        <div class="step5"><button class="btn" data-d="-30">−30</button><button class="btn" data-d="-5">−5</button><b>${hhmm(s.start)}</b><button class="btn" data-d="5">+5</button><button class="btn" data-d="30">+30</button></div>`}
        <div class="row" style="margin-top:14px">${draft ? '<button class="btn buy" data-a="pub">Publicar</button><button class="btn" data-a="del">Borrar</button>' : s.status === 'Published' ? '<button class="btn" data-a="can">Cancelar la función</button>' : '<a class="btn go lk" href="#reembolsos">Ver los reembolsos</a>'}</div>`;
      box.querySelectorAll('[data-d]').forEach(b => b.onclick = () => move(s, { start: s.start + +b.dataset.d }));
      const rm = $('#p-room'); if (rm) { rm.onchange = () => move(s, { room: +rm.value }); $('#p-fmt').onchange = e => move(s, { format: e.target.value }); }
      box.querySelectorAll('[data-a]').forEach(b => b.onclick = () => ({ pub: publish, del: remove, can: cancel })[b.dataset.a](s));
    };
    /** Lo publicado también cambia en la cartelera de la demo de reserva. */
    const sync = s => {
      const f = mundo.film(s.film);
      if (s.i == null) { s.i = f.shows.length; f.shows.push([]); s.key = `0|${f.id}|${s.i}`; }
      const row = f.shows[s.i]; row[0] = hhmm(s.start); row[1] = s.room; row[2] = `${s.format} ${s.version}`; row.off = s.status !== 'Published'; if (!row.base || !s.sold) row.fresh = true;
      mundo.emit('programa', s.key); mundo.emit('funciones');
    };

    /* ── Servidor ── */
    const refuse = async (who, list, s) => {
      bad = [s.id, ...list.flatMap(e => e[2] ?? [])]; draw();
      await trace.step('api', who, list.map(e => e[1]).join(' '), list.map(([c, , ids]) => json({ status: +c.slice(0, 3), code: c.slice(4), ...(ids ? { conflictingShowtimeId: ids[0] } : {}) })).join('\n'), { bad: true, reply: true });
      say(list[0][1]);
      setTimeout(() => { bad = null; draw(); }, 2600);
      return false;
    };
    const SQL = s => `INSERT INTO showtimes.showtimes (auditorium_id, starts_at_utc, occupied_until_utc, status, …)\nVALUES ('${R0(s.room)}', '${hhmm(s.start + 240)}Z', '${hhmm(freeAt(s) + 240)}Z', 'Draft', …);\n\n-- la tabla lleva esta restricción:\nCONSTRAINT ex_showtimes_no_overlap EXCLUDE USING gist (\n  auditorium_id WITH =,\n  tstzrange(starts_at_utc, occupied_until_utc, '[)') WITH &&\n) WHERE (status <> 'Cancelled')`;
    const save = async (s, next, isNew, who = 'me') => {
      const t = { ...s, ...next };
      await trace.step(who, 'api', isNew ? `${who === 'me' ? 'Guardas' : 'Guarda'} un borrador: ${name(t)}, ${R0(t.room)}` : `Mueves ${mundo.film(t.film).title} a las ${hhmm(t.start)}, ${R0(t.room)}`, `${isNew ? 'POST /admin/showtimes' : `PUT /admin/showtimes/{id}\nIf-Match: "${s.v}"`}\n\n${json(body(t))}`);
      if (!isNew && s.status === 'Published') {
        await trace.step('api', 'mod', 'Pregunta a Reservas si hay ventas y le pide no aceptar más mientras se edita', 'IBookingsApi.TryFreezeAsync(showtimeId)  → true: sin ventas, congelada 2 minutos');
      }
      const errs = check(t), over = hits(t);
      if (over.length) errs.unshift(['409 Showtime.Overlap', `Choca con ${name(over[0])}: la sala no queda libre hasta las ${hhmm(freeAt(over[0].start < t.start ? over[0] : t))}.`, over.map(o => o.id)]);
      if (errs.length) { await trace.step('api', 'api', 'Revisa sala, formato, horario y solapes'); return refuse(who, errs, s); }
      await trace.step('api', 'db', 'Guarda. La base de datos vuelve a comprobar que no se solape', SQL(t));
      if (s.pending && t.start !== undefined) { const r = { ...t, runtime: s.pending }; if (!hits(r).length && !check(r).length) { next.runtime = s.pending; next.pending = null; } }
      Object.assign(s, next); s.v++;
      if (isNew) mundo.shows.push(s);
      if (s.status === 'Published') { await trace.step('api', 'mod', 'Avisa a Reservas de la nueva hora', `ShowtimeRescheduledV1 ${json({ showtimeId: s.id, version: s.v, startsAtLocal: hhmm(s.start) })}`, { push: true }); sync(s); }
      await trace.step('api', who, isNew ? '201, borrador guardado' : '204, guardado', null, { reply: true });
      draw(); return true;
    };
    const guard = fn => async (...a) => { if (busy) return; busy = true; try { return await fn(...a); } finally { busy = false; draw(); } };
    const move = guard(async (s, next) => { trace.start('Mover una función'); return save(s, next); });
    const publish = guard(async s => doPublish(s));
    const doPublish = async s => {
      trace.start(`Publicar ${name(s)}`);
      await trace.step('me', 'api', 'Pides publicarla', `POST /admin/showtimes/{id}/publish\nIf-Match: "${s.v}"`);
      await trace.step('api', 'mod', 'Película publicada y estrenada; sala activa; plano vigente', 'IMoviesApi.GetForSchedulingAsync(movieId)\nICinemasApi.GetAuditoriumAsync(auditoriumId)');
      const c = priceCtx(TOMORROW, hhmm(s.start), s.format), p = PRICING.line({ ...c, ticket: 'ADULT', seat: 'Standard' }).price;
      await trace.step('api', 'mod', p ? `Tarifas: un adulto paga ${money(p)}` : `Tarifas: no hay precio de adulto para ${s.format}`, `IPricingApi.HasPriceForAsync(${json(c)}) → ${!!p}`, { bad: !p });
      if (!p) return refuse('me', [['422 Showtime.NoApplicablePrice', `No se puede publicar algo que no se puede cobrar. Crea una regla para ${s.format} en Tarifas y vuelve.`]], s);
      await trace.step('api', 'db', 'Marca «Published» y deja el aviso en la misma transacción', `BEGIN;\nUPDATE showtimes.showtimes SET status = 'Published', layout_id = @LayoutId, from_price = ${p} WHERE id = @Id;\nINSERT INTO showtimes.outbox_messages (type, payload) VALUES ('showtimes.showtime-published.v1', …);\nCOMMIT;`);
      s.status = 'Published'; s.v++; sync(s); draw();
      await trace.step('api', 'mod', 'Reservas copia la función y abre la venta. El cuadrante recalcula la gente', `ShowtimePublishedV1 ${json({ showtimeId: s.id, version: s.v, ...body(s) })}`, { push: true });
      await trace.step('api', 'me', '204. Ya está en la cartelera', null, { reply: true });
      say('Función publicada'); return true;
    };
    const remove = guard(async s => {
      trace.start('Borrar un borrador');
      await trace.step('me', 'api', 'Pides borrarlo', 'DELETE /admin/showtimes/{id}');
      await trace.step('api', 'db', 'Un borrador se borra de verdad: nadie lo vio', `DELETE FROM showtimes.showtimes WHERE id = @Id AND status = 'Draft';`);
      mundo.shows.splice(mundo.shows.indexOf(s), 1); if (s.id === sel) sel = null;
    });
    const cancel = guard(async s => {
      if (s.sold && !seen.has(s.id)) {
        seen.add(s.id);
        trace.start(`Cancelar ${name(s)}`);
        await trace.step('me', 'api', 'Antes de cancelar, ¿a quién afecta?', 'GET /admin/showtimes/{id}/cancellation-impact');
        await trace.step('api', 'me', `Hay ${s.sold} boletos vendidos. Pulsa otra vez para confirmar`, json({ tickets: s.sold }), { reply: true });
        return;
      }
      trace.start(`Cancelar ${name(s)}`);
      await trace.step('me', 'api', 'La cancelas, con su motivo', `POST /admin/showtimes/{id}/cancel\n\n${json({ reason: 'TechnicalFailure', notes: 'Falla del proyector' })}`);
      await trace.step('api', 'db', 'La hora queda libre: la restricción no cuenta las canceladas', `UPDATE showtimes.showtimes SET status = 'Cancelled', cancellation_reason = 'TechnicalFailure' WHERE id = @Id;\nINSERT INTO showtimes.outbox_messages …;`);
      s.status = 'Cancelled'; sync(s); mundo.emit('cancelada', s);
      await trace.step('api', 'mod', s.sold ? `Reservas cierra la venta y pide ${s.sold} reembolsos` : 'Reservas cierra la venta. No había boletos', `ShowtimeCancelledV1 ${json({ showtimeId: s.id, reason: 'TechnicalFailure' })}`, { push: true });
      await trace.step('api', 'me', '202, en marcha', null, { reply: true });
    });

    /* ── Nueva función: el primer hueco que admite la película ── */
    const draft = (film, room, start, format = '2D', version = 'doblada') => ({ id: `nueva-${++n}`, film, room, start, runtime: mundo.film(film).runtime, ads: 20, clean: 15, format, version, status: 'Draft', sold: 0, v: 1 });
    const gap = (film, rooms = [0, 1, 2, 3], from = OPEN) => { for (let m = from; m <= LAST; m += 5) for (const r of rooms) { const s = draft(film, r, m); n--; if (!hits(s).length && !check(s).length) return s; } return null; };
    const add = guard(async film => { const s = gap(film); if (!s) return; s.id = `nueva-${++n}`; trace.start('Nueva función'); await trace.step('me', 'me', `La pantalla busca el primer hueco: ${R0(s.room)}, ${hhmm(s.start)}`); sel = s.id; await save(s, {}, true); });
    x('new').onclick = () => {
      sel = null; draw();
      x('ins').innerHTML = `<h2>¿Qué película?</h2><p class="note" style="margin-top:6px">Se coloca en el primer hueco libre como borrador. Luego la mueves.</p><div class="pick4">${FILMS.map(f => `<button data-f="${f.id}">${ART(f.id)}<span>${f.title}<small>${f.runtime} min</small></span></button>`).join('')}</div>`;
      x('ins').querySelectorAll('[data-f]').forEach(b => b.onclick = () => add(b.dataset.f)); $('[data-f]', x('ins')).focus({ preventScroll: true });
      x('ins').scrollIntoView({ block: 'nearest' });
    };

    /* ── Tocar y arrastrar ── */
    const tl = x('tl');
    tl.onclick = e => { const b = e.target.closest('.sh'); if (b && !busy) { sel = b.dataset.id; draw(); $(`[data-id="${sel}"]`, tl)?.focus({ preventScroll: true }); } };
    tl.addEventListener('pointerdown', e => {
      const b = e.target.closest('.sh'), s = b && mundo.shows.find(s => s.id === b.dataset.id);
      if (!s || busy || e.button || s.status !== 'Draft' && s.sold || e.pointerType === 'touch' && s.id !== sel) return;      // con el dedo, primero se elige: así se puede deslizar
      const lane = b.closest('.lane').getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY; let to = null;
      const mv = ev => {
        if (!to && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
        const row = [...tl.querySelectorAll('.rw')].find(r => { const q = r.getBoundingClientRect(); return ev.clientY >= q.top && ev.clientY < q.bottom; });
        to = { room: row ? +row.dataset.room : to?.room ?? s.room, start: Math.max(T0, Math.min(LAST, Math.round((s.start + (ev.clientX - x0) * SPAN / lane.width) / 5) * 5)) };
        ghost = { ...s, ...to, id: 'fantasma', status: 'Draft' }; const no = hits({ ...s, ...to }).length || check({ ...s, ...to }).length;
        const old = $('.ghost', tl), row2 = $(`[data-room="${to.room}"] .lane`, tl); old?.remove(); row2.insertAdjacentHTML('beforeend', block(ghost, 'ghost' + (no ? ' bad' : ''))); b.style.opacity = .3;
      };
      const up = ev => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); ghost = null; b.style.opacity = ''; $('.ghost', tl)?.remove(); if (to && ev.type === 'pointerup' && (to.room !== s.room || to.start !== s.start)) { sel = s.id; move(s, to); } };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    });

    /* ── Situaciones ── */
    const act = f => async () => { if (busy) return; busy = true; try { await f(); } finally { busy = false; draw(); } };
    const see = () => { const b = $(`[data-id="${sel}"]`, tl), w = $('.tl', root); if (b && w.scrollWidth > w.clientWidth) w.scrollTo({ left: b.offsetLeft - 60 }); };
    const drop = film => mundo.shows.filter(s => s.demo === film).forEach(s => { mundo.shows.splice(mundo.shows.indexOf(s), 1); if (s.i != null) { mundo.film(s.film).shows[s.i].off = true; mundo.emit('programa', s.key); } });
    const put = async (s, who) => { s.demo = 'guion'; sel = s.id; const ok = await save(s, {}, true, who); draw(); see(); return ok; };
    scenes(x('sc'), {
      pub: ['Crear y publicar', act(async () => { drop('guion'); trace.start('Crear una función'); const s = draft('faro', 0, 780); if (await put(s)) { await pause(); await doPublish(s); } })],
      hit: ['Una que choca', act(async () => { drop('guion'); trace.start('Dos películas en la misma sala'); const s = draft('orbita', 1, 1065); ghost = s; sel = null; draw(); await pause(500); await put(s); ghost = null; draw(); await pause(1600); trace.start('Una más corta sí cabe'); await put(draft('faro', 1, 1065)); })],
      two: ['Dos personas a la vez', act(async () => {
        drop('guion'); trace.start('Dos personas quieren el mismo hueco'); trace.pace = 420;
        const a = draft('carnaval', 2, 780), b = draft('faro', 2, 840); a.demo = b.demo = 'guion';
        await trace.step('me', 'api', `Guardas ${name(a)}, Sala 3`, `POST /admin/showtimes\n\n${json(body(a))}`);
        await trace.step('ot', 'api', `Otra persona guarda ${name(b)}, Sala 3`, `POST /admin/showtimes\n\n${json(body(b))}`);
        await trace.step('api', 'db', 'Las dos consultas previas dicen lo mismo: el hueco está libre', 'SELECT 1 FROM showtimes.showtimes WHERE auditorium_id = @Sala3 AND … -- 0 filas, dos veces');
        await trace.step('api', 'db', 'Entra la tuya', SQL(a)); mundo.shows.push(a); sel = a.id; draw(); see();
        await trace.step('db', 'api', '23P01: la segunda viola la restricción. No hizo falta ningún candado', `ERROR:  23P01: conflicting key value violates exclusion constraint "ex_showtimes_no_overlap"`, { bad: true, reply: true });
        await trace.step('api', 'me', '201, borrador guardado', null, { reply: true });
        await trace.step('api', 'ot', `La otra persona recibe: choca con ${name(a)}`, json({ status: 409, code: 'Showtime.Overlap', conflictingShowtimeId: a.id }), { bad: true, reply: true });
        trace.pace = 260;
      })],
      late: ['Después de medianoche', act(async () => {
        drop('guion'); trace.start('Una función a las 00:15'); const s = draft('faro', 0, 1455, '2D', 'subtitulada');
        if (await put(s)) await trace.step('api', 'api', `Es de la noche del ${shortDay(TOMORROW)}: así sale en cartelera, tarifas y reportes`, json({ startsAtLocal: `${isoDay(TOMORROW, 1455)}T00:15`, businessDate: isoDay(TOMORROW), regla: 'antes de las 05:00 cuenta como el día anterior' }));
      })],
      run: ['La película se alarga', act(async () => {
        drop('guion'); const f = mundo.film('casa'), more = f.runtime === 118 ? 130 : 118;
        trace.start(`La casa del río pasa de ${f.runtime} a ${more} minutos`);
        await trace.step('mod', 'api', 'Películas avisa del cambio', `MovieRuntimeChangedV1 ${json({ movieId: 'casa', oldRuntimeMinutes: f.runtime, newRuntimeMinutes: more })}`, { push: true });
        f.runtime = more; f.info = f.info.replace(/^\d+/, more);
        for (const s of live().filter(s => s.film === 'casa')) {
          const t = { ...s, runtime: more }, o = hits(t); sel = s.id;
          if (o.length) { s.pending = more; bad = [s.id, o[0].id]; await trace.step('api', 'db', `${hhmm(s.start)}: ya no cabe, choca con ${name(o[0])}. Se queda como estaba y se marca`, 'SAVEPOINT f; UPDATE … -- 23P01\nROLLBACK TO f;\nUPDATE showtimes.showtimes SET pending_runtime_minutes = ' + more + ' WHERE id = @Id;', { bad: true }); }
          else { s.runtime = more; s.pending = null; bad = null; await trace.step('api', 'db', `${hhmm(s.start)}: cabe, ahora termina a las ${hhmm(endOf(s))}`, 'SAVEPOINT f; UPDATE … ; RELEASE f;'); }
          draw(); see(); await pause(500);
        }
        bad = null; const p = live().find(s => s.pending); if (p) sel = p.id;
        await trace.step('api', 'me', p ? 'Nunca se mueve sola: tú decides qué hacer con las marcadas' : 'Todas caben', 'GET /admin/showtimes/conflicts', { reply: true });
      })],
      np: ['Publicar sin precio', act(async () => { drop('guion'); trace.start('Una función en 3D'); const s = draft('orbita', 2, 700, '3D'); if (await put(s)) { await pause(); await doPublish(s); } })],
    });
    mundo.on('tarifas', () => draw());
    this.onshow = () => { draw(); see(); };
    x('day').innerHTML = `Mañana, ${dayName(TOMORROW)}`;
    sel = 'carnaval-1'; draw(); requestAnimationFrame(see);
    trace.start('Toca una función o elige una situación'); trace.step('me', 'api', 'Pide la parrilla del día', `GET /admin/cinemas/{cinemaId}/schedule?from=${isoDay(TOMORROW)}&to=${isoDay(TOMORROW)}`); trace.step('api', 'me', `200: ${live().length} funciones, 4 salas y un mantenimiento`, json(live().slice(0, 3).map(s => ({ auditorium: R0(s.room), movie: mundo.film(s.film).title, startsAtLocal: hhmm(s.start), occupiedUntilLocal: hhmm(freeAt(s)), status: s.status }))), { reply: true });
    root.prog = { get shows() { return mundo.shows; }, check, hits, save, draft, move, publish, cancel, trace };
  },
});
