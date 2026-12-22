/* Cuadrante de personal: las funciones dicen cuánta gente hace falta y las reglas de RD, quién puede (07 §5.6, §7.9 y §14.3; 08 §5). */
addDemo({
  id: 'cuadrante', tab: 'Cuadrante',
  title: 'Quién trabaja mañana, según las funciones',
  lead: 'Arriba, lo que pide la programación. Abajo, quién lo cubre. Arrastra un turno, pásalo a otra persona o toca un hueco sin cubrir.',
  html: `<div data-x="sc"></div>
    <div class="row" style="justify-content:space-between;margin-bottom:10px"><p class="cap" style="margin:0" data-x="day"></p><span class="row"><span class="note" data-x="here"></span><button class="btn" data-x="fill">Cubrir el mayor hueco</button><button class="btn main" data-x="pub">Publicar</button></span></div>
    <p class="err" data-x="msg" role="status" hidden style="margin-bottom:12px"></p>
    <div class="tl scroll qd" tabindex="0" role="group" aria-label="Necesidad y turnos por hora"><div class="tlin" data-x="tl"></div></div>
    <p class="note tkey"><span><i class="c0"></i>Cubierto</span><span><i class="c1"></i>Falta gente</span><span><i class="nt"></i>Horario nocturno, de 21:00 a 07:00</span></p>
    <div class="cols prog"><div class="panel" data-x="ins"></div><div data-x="tr"></div></div>
    <div class="panel" style="margin-top:18px"><h2>La semana, con las reglas dominicanas</h2><div class="wkp" data-x="week"></div><p class="note tkey" style="margin-top:12px"><span><i class="d0"></i>Jornada diurna o mixta</span><span><i class="d1"></i>Jornada nocturna</span><span><i class="d2"></i>Horas extra</span></p><p class="note" style="margin-top:12px">Extra: +35 % al pasar de 8 horas en un día o de 44 en la semana, y +100 % desde 68. Un turno con 3 horas de noche o más es nocturno entero, +15 %. Cada semana, 36 horas seguidas de descanso. Los topes de 10 horas al día y 48 a la semana, y las 10 horas entre turnos, son valores de ejemplo. Un abogado laboral debe confirmarlo todo antes de usarlo.</p></div>`,
  mount(root) {
    const x = k => $(`[data-x=${k}]`, root), T0 = 600, T1 = 1620, SPAN = T1 - T0, dow = (TOMORROW.getDay() + 6) % 7, D = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
    const ROLE = { boss: ['Responsable', 'indigo'], door: ['Acomodación', 'brass'], clean: ['Limpieza', 'teal'] }, RK = Object.keys(ROLE);
    const trace = new Trace(x('tr'), [['me', 'Tú'], ['ot', 'Cine Colonial'], ['api', 'Cuadrante'], ['db', 'Postgre&shy;SQL']]);
    const LAW = { daily: 480, weekly: 2640, second: 4080, nightFrom: 1260, nightTo: 1860, nightShift: 180, rest36: 2160, rest: 600, maxDay: 600, maxWeek: 2880 };
    const work = (days, a = 900, b = 1380) => days.map(k => (dow + k) % 7).map(d => ({ d, s: a, e: b }));
    const PEOPLE = [
      { name: 'Yudelka Mota', role: 'boss', week: work([1, 4, 5, 6]) }, { name: 'Ramón Feliz', role: 'boss', week: work([1, 2, 5, 6]) },
      { name: 'Wendy Castro', role: 'door', week: work([1, 2, 5, 6]) }, { name: 'José Abreu', role: 'door', week: work([1, 2, 3, 5, 6]) }, { name: 'Katia Ureña', role: 'door', week: work([1, 4, 5, 6], 960, 1320) },
      { name: 'Miguelina Tejada', role: 'clean', week: work([1, 2, 5, 6]) }, { name: 'Darío Vargas', role: 'clean', week: work([1, 4, 5, 6]) }, { name: 'Elvis Polanco', role: 'clean', week: work([1, 2, 3, 4, 5, 6], 840, 1200) }, { name: 'Lucía Cabral', role: 'clean', week: work([2, 3, 6]) }];
    let shifts, n = 0, sel = null, bad = null, busy = false, published = null, changed = false, here = '';
    const S = (who, role, s, e) => ({ id: `s${++n}`, who, role, s, e, v: 1 });
    const start = () => { shifts = [S(0, 'boss', 870, 1230), S(1, 'boss', 1200, 1560), S(2, 'door', 900, 1380), S(3, 'door', 930, 1380), S(5, 'clean', 1020, 1470), S(6, 'clean', 1080, 1560)]; sel = shifts[2].id; bad = null; published = null; changed = false; here = ''; };
    const len = s => s.e - s.s, h = m => `${Math.floor(m / 60)}${m % 60 ? ` h ${m % 60} min` : ' h'}`, live = () => mundo.shows.filter(s => s.status === 'Published');

    /* ── Necesidad por franjas de 30 minutos: aforo, no ventas (RN-HR-036) ── */
    const SLOTS = Array.from({ length: SPAN / 30 }, (_, i) => T0 + i * 30);
    const cap = s => ROOMS[s.room].layout.seats.length;
    const demand = () => {
      const ss = live(), first = Math.min(...ss.map(s => s.start)), last = Math.max(...ss.map(freeAt)), peak = (a, f) => { let m = 0; for (let t = a; t < a + 30; t++) m = Math.max(m, f(t)); return m; };
      return SLOTS.map(a => ({
        boss: ss.length && a + 30 > first - 30 && a < last ? 1 : 0,
        door: peak(a, t => Math.ceil(ss.filter(s => t >= s.start - 20 && t < s.start + 10).reduce((q, s) => q + cap(s), 0) / 150)),
        clean: peak(a, t => ss.filter(s => t >= endOf(s) && t < freeAt(s)).reduce((q, s) => q + Math.ceil(cap(s) / 100), 0)),
      }));
    };
    const cover = (a, r) => shifts.filter(s => s.who != null && s.role === r && s.s <= a && s.e >= a + 30).length;
    const gaps = () => { const d = demand(), out = []; for (const r of RK) { let g = null; SLOTS.forEach((a, i) => { const miss = d[i][r] - cover(a, r); if (miss > 0) { if (g && a - g.e <= 90) { g.e = a + 30; g.miss = Math.max(g.miss, miss); g.n += miss; } else out.push(g = { role: r, s: a, e: a + 30, miss, n: miss }); } }); } return out.sort((a, b) => b.n - a.n); };

    /* ── Reglas laborales ── */
    const night = (s, e) => { let m = 0; for (let k = -1; k < 2; k++) m += Math.max(0, Math.min(e, LAW.nightTo + k * 1440) - Math.max(s, LAW.nightFrom + k * 1440)); return m; };
    const weekOf = (p, today = shifts) => [...PEOPLE[p].week, ...today.filter(s => s.who === p).map(s => ({ d: dow, s: s.s, e: s.e, id: s.id }))].sort((a, b) => a.d * 1440 + a.s - b.d * 1440 - b.s);
    const over = (b, m, l) => Math.max(0, b + m - l) - Math.max(0, b - l);
    /** Classify, tal cual 07 §7.9: por día, por semana y el segundo tramo. */
    const classify = es => {
      let ordinary = 0, week = 0; const r = { total: 0, night: 0, extra: 0, extra2: 0 };
      for (let d = 0; d < 7; d++) { const day = es.filter(e => e.d === d), nightToday = day.reduce((t, e) => t + night(e.s, e.e), 0); let today = 0; for (const e of day) { const w = e.e - e.s, daily = over(today, w, LAW.daily), normal = w - daily, weekly = over(ordinary, normal, LAW.weekly), second = over(week, w, LAW.second); today += w; week += w; ordinary += normal; r.total += w; r.night += nightToday >= LAW.nightShift ? w : 0; r.extra += daily + weekly; r.extra2 += Math.min(second, daily + weekly); } }
      return r;
    };
    const longest = es => { let prev = -120, best = 0; for (const e of es) { best = Math.max(best, e.d * 1440 + e.s - prev); prev = Math.max(prev, e.d * 1440 + e.e); } return Math.max(best, 7 * 1440 + 840 - prev); };
    const check = (t, base = shifts) => {
      const out = []; if (t.who == null) return out;
      const p = PEOPLE[t.who], es = weekOf(t.who, [...base.filter(s => s.id !== t.id), t]), i = es.findIndex(e => e.id === t.id), A = e => e.d * 1440 + e.s, Z = e => e.d * 1440 + e.e, a = es[i - 1], b = es[i + 1], me = es[i];
      if (a && A(me) < Z(a) || b && A(b) < Z(me)) out.push(['409 Shift.EmployeeBusy', `${p.name} ya tiene otro turno a esa hora.`]);
      else if (a && A(me) - Z(a) < LAW.rest || b && A(b) - Z(me) < LAW.rest) out.push(['422 Shift.RestTooShort', `${p.name} descansaría menos de 10 horas entre turnos.`]);
      const day = es.filter(e => e.d === dow).reduce((q, e) => q + e.e - e.s, 0), wk = es.reduce((q, e) => q + e.e - e.s, 0), free = longest(es);
      if (day > LAW.maxDay) out.push(['422 Shift.DailyLimitExceeded', `Son ${h(day)} en un día. El tope es 10.`]);
      if (wk > LAW.maxWeek) out.push(['422 Shift.WeeklyLimitExceeded', `${p.name} llegaría a ${h(wk)} esta semana. El tope es 48.`]);
      if (free < LAW.rest36) out.push(['422 Shift.WeeklyRestTooShort', `${p.name} se queda sin 36 horas seguidas de descanso: su pausa más larga sería de ${h(free)}.`]);
      return out;
    };
    /** Si por 30 minutos o menos el turno cruza el umbral de la noche, se avisa. */
    const nearNight = s => { const m = night(s.s, s.e); if (m >= LAW.nightShift && m - LAW.nightShift < 30) { const cut = Math.ceil((m - LAW.nightShift + 1) / 15) * 15; return `Si termina a las ${hhmm(s.e - cut)} deja de ser nocturno. Ahora las ${h(len(s))} llevan el 15 %.`; } if (m < LAW.nightShift && LAW.nightShift - m <= 30 && m) return `Con ${LAW.nightShift - m} minutos más, el turno entero pasa a ser nocturno.`; return ''; };

    /* ── Dibujo ── */
    const pct = m => (m - T0) * 100 / SPAN;
    const bar = (s, cls = '') => `<button class="sh ft ${ROLE[s.role][1]} ${cls} ${s.id === sel ? 'sel' : ''} ${bad === s.id ? 'bad' : ''}" data-id="${s.id}" aria-pressed="${s.id === sel}" style="left:${pct(s.s)}%;width:${len(s) * 100 / SPAN}%" aria-label="${s.who == null ? 'Sin asignar' : PEOPLE[s.who].name}, ${ROLE[s.role][0]}, de ${hhmm(s.s)} a ${hhmm(s.e)}"><span class="fm"><b>${ROLE[s.role][0]}</b><em>${hhmm(s.s)}–${hhmm(s.e)}</em></span></button>`;
    const draw = () => {
      const d = demand(), hours = Array.from({ length: Math.floor(SPAN / 120) + 1 }, (_, i) => T0 + i * 120), grid = hours.map(t => `<u style="left:${pct(t)}%"></u>`).join('') + `<u class="nz" style="left:${pct(1260)}%"></u>`, open = shifts.filter(s => s.who == null);
      x('tl').innerHTML = `<div class="hr"><span></span><div>${hours.map(t => `<i style="left:${pct(t)}%">${hhmm(t)}</i>`).join('')}</div></div>
        <div class="rw fnr"><span><b>Funciones</b></span><div class="lane">${grid}${ROOMS.map((r, i) => live().filter(s => s.room === i).map(s => `<i class="mf ${r.theme}" title="${esc(mundo.film(s.film).title)}, ${r.name}" style="top:${8 + i * 13}px;left:${pct(s.start)}%;width:${(freeAt(s) - s.start) * 100 / SPAN}%"><u style="width:${s.clean * 100 / (freeAt(s) - s.start)}%"></u></i>`).join('')).join('')}</div></div>`
        + RK.map(r => `<div class="rw dmr ${ROLE[r][1]}"><span>${ROLE[r][0]}</span><div class="lane">${grid}${SLOTS.map((a, i) => { const need = d[i][r], has = cover(a, r), miss = need - has; return need ? `<button class="dm2 ${miss > 0 ? 'miss' : ''}" data-gap="${r}|${a}" style="left:${pct(a)}%;width:${3000 / SPAN}%" ${miss > 0 ? '' : 'tabindex="-1"'} aria-label="${ROLE[r][0]}, ${hhmm(a)}: hacen falta ${need}, hay ${has}">${need}</button>` : ''; }).join('')}</div></div>`).join('')
        + PEOPLE.map((p, i) => { const w = classify(weekOf(i)); return `<div class="rw per" data-who="${i}"><span><b>${p.name}</b><small>${ROLE[p.role][0].toLowerCase()}, </small>${+(w.total / 60).toFixed(2)} h</span><div class="lane">${grid}${shifts.filter(s => s.who === i).map(s => bar(s)).join('')}${here === String(i) ? '<em class="eye">Cine Colonial está aquí</em>' : ''}</div></div>`; }).join('')
        + (open.length ? `<div class="rw per" data-who=""><span><b>Sin asignar</b>${open.length} turno${open.length > 1 ? 's' : ''}</span><div class="lane">${grid}${open.map(s => bar(s, 'draft')).join('')}</div></div>` : '');
      const g = gaps(); x('fill').disabled = !g.length || busy; x('pub').textContent = published && !changed ? 'Publicado' : published ? 'Publicar los cambios' : 'Publicar'; x('pub').disabled = busy || !!published && !changed;
      x('msg').hidden = !changed; if (changed) x('msg').innerHTML = `<b>La programación cambió después de publicar.</b> ${g.length ? `Ahora falta ${ROLE[g[0].role][0].toLowerCase()} a las ${hhmm(g[0].s)}.` : 'Sigue todo cubierto.'} Ningún turno se movió solo.`;
      x('here').textContent = here ? 'También mirando: gerente de Cine Colonial' : '';
      inspect(); drawWeek();
    };
    const inspect = () => {
      const s = shifts.find(s => s.id === sel), box = x('ins'); if (!s) { box.innerHTML = '<h2>Elige un turno</h2><p class="note" style="margin-top:8px">O toca un hueco sin cubrir para crear uno que lo cubra.</p>'; return; }
      const w = s.who == null ? null : classify(weekOf(s.who)), tip = nearNight(s);
      box.innerHTML = `<h2>${s.who == null ? 'Turno sin asignar' : PEOPLE[s.who].name}</h2><p class="note">${ROLE[s.role][0]}, ${h(len(s))}${night(s.s, s.e) >= LAW.nightShift ? ', nocturno entero' : ''}</p>
        <div class="two mv"><label class="fld">Persona<select id="q-who"><option value="">Sin asignar</option>${RK.map(r => `<optgroup label="${ROLE[r][0]}">${PEOPLE.map((p, i) => p.role === r ? `<option value="${i}" ${i === s.who ? 'selected' : ''}>${p.name}</option>` : '').join('')}</optgroup>`).join('')}</select></label><label class="fld">Puesto<select id="q-role">${RK.map(r => `<option value="${r}" ${r === s.role ? 'selected' : ''}>${ROLE[r][0]}</option>`).join('')}</select></label></div>
        <p class="fld" style="margin-bottom:4px">Entrada</p><div class="step5"><button class="btn" data-k="s" data-d="-60">−60</button><button class="btn" data-k="s" data-d="-15">−15</button><b>${hhmm(s.s)}</b><button class="btn" data-k="s" data-d="15">+15</button><button class="btn" data-k="s" data-d="60">+60</button></div>
        <p class="fld" style="margin-bottom:4px">Salida</p><div class="step5"><button class="btn" data-k="e" data-d="-60">−60</button><button class="btn" data-k="e" data-d="-15">−15</button><b>${hhmm(s.e)}</b><button class="btn" data-k="e" data-d="15">+15</button><button class="btn" data-k="e" data-d="60">+60</button></div>
        ${tip ? `<p class="err" style="margin-top:12px">${tip}</p>` : ''}${w ? `<p style="margin-top:12px;font-size:15px">Semana: ${h(w.total)}${w.extra ? `, ${h(w.extra)} extra` : ''}${w.night ? `, ${h(w.night)} nocturnas` : ''}.</p>` : ''}<button class="btn" data-a="del" style="margin-top:14px">Quitar el turno</button>`;
      box.querySelectorAll('[data-d]').forEach(b => b.onclick = () => nudge(s, box, b, { ok: t => t.s >= T0 && t.e <= T1 && t.e - t.s >= 60, busy: () => busy, send: next => move(s, next) }));
      $('#q-who').onchange = e => move(s, { who: e.target.value === '' ? null : +e.target.value }); $('#q-role').onchange = e => move(s, { role: e.target.value });
      $('[data-a=del]', box).onclick = guard(async () => { trace.start('Quitar un turno'); await trace.step('me', 'api', 'Lo quitas', 'DELETE /admin/shifts/{id}'); shifts = shifts.filter(o => o !== s); sel = null; touch(); });
    };
    const drawWeek = () => {
      x('week').innerHTML = `<div class="wr hd"><span></span>${D.map((d, i) => `<b class="${i === dow ? 'td' : ''}">${d}</b>`).join('')}<span>Total y recargos</span></div>` + PEOPLE.map((p, i) => {
        const es = weekOf(i), w = classify(es), max = 72 * 60, one = w.extra - w.extra2, nor = w.total - w.extra;
        return `<div class="wr"><span>${p.name}</span>${D.map((_, d) => { const m = es.filter(e => e.d === d), t = m.reduce((q, e) => q + e.e - e.s, 0), nt = m.reduce((q, e) => q + night(e.s, e.e), 0) >= LAW.nightShift; return `<i class="${t ? 'w' : ''} ${nt ? 'n' : ''} ${d === dow ? 'td' : ''}">${t ? +(t / 60).toFixed(2) : ''}</i>`; }).join('')}<div class="wt"><div class="wb"><u style="width:${nor * 100 / max}%"></u><u class="x1" style="width:${one * 100 / max}%"></u><u class="x2" style="width:${w.extra2 * 100 / max}%"></u><s style="left:${44 * 60 * 100 / max}%"></s></div><em>${h(w.total)}${w.extra ? `, <b>${h(w.extra)} extra</b>` : ''}${w.night ? `, ${h(w.night)} nocturnas` : ''}</em></div></div>`; }).join('');
    };
    const touch = () => { if (published) changed = published !== print(); };
    const print = () => JSON.stringify([demand(), shifts.map(s => [s.who, s.role, s.s, s.e])]);

    /* ── Servidor ── */
    const guard = f => async (...a) => { if (busy) return; busy = true; try { return await f(...a); } finally { busy = false; draw(); } };
    const LOCK = p => `BEGIN;\n-- la fila de la persona hace de candado: dos gerentes no pasan a la vez\nSELECT 1 FROM hr.employees WHERE id = '${p}' FOR UPDATE;\nSELECT sum(…) FROM hr.shifts WHERE employee_id = '${p}' AND semana = …;`;
    const SQL = t => `INSERT INTO hr.shifts (employee_id, starts_at_utc, ends_at_utc, rest_until_utc, …) VALUES (…);\n\nCONSTRAINT ex_shifts_person_rest EXCLUDE USING gist (\n  employee_id WITH =,\n  tstzrange(starts_at_utc, rest_until_utc, '[)') WITH &&\n) WHERE (employee_id IS NOT NULL AND status <> 'Cancelled')\n\nUPDATE hr.rosters SET change_seq = change_seq + 1;\nCOMMIT;`;
    const save = async (s, next, isNew) => {
      const t = { ...s, ...next }, who = t.who == null ? 'nadie todavía' : PEOPLE[t.who].name;
      await trace.step('me', 'api', isNew ? `Nuevo turno para ${who}, de ${hhmm(t.s)} a ${hhmm(t.e)}` : `Cambias el turno: ${who}, de ${hhmm(t.s)} a ${hhmm(t.e)}`, `${isNew ? 'POST /admin/cinemas/{id}/rosters/{semana}/shifts' : `PUT /admin/shifts/{id}\nIf-Match: "${s.v}"`}\n\n${json({ positionCode: t.role, employeeId: t.who == null ? null : who, startsAtLocal: hhmm(t.s), endsAtLocal: hhmm(t.e) })}`);
      if (t.who != null) await trace.step('api', 'db', `Bloquea la ficha de ${who} y suma su semana en todos los cines`, LOCK(who));
      const errs = check(t);
      if (errs.length) { bad = s.id; if (isNew) shifts.push(t); draw(); await trace.step('api', 'me', errs.map(e => e[1]).join(' '), errs.map(([c]) => json({ status: +c.slice(0, 3), code: c.slice(4) })).join('\n'), { bad: true, reply: true }); say(errs[0][1]); if (isNew) { await pause(1500); shifts = shifts.filter(o => o !== t); } setTimeout(() => { bad = null; draw(); }, 2200); return false; }
      await trace.step('api', 'db', 'Guarda. La base de datos comprueba solape y descanso', SQL(t));
      Object.assign(s, next); s.v++; if (isNew) shifts.push(s); sel = s.id; touch(); draw();
      const tip = nearNight(s); await trace.step('api', 'me', `${isNew ? '201' : '200'}, guardado${tip ? ', con un aviso' : ''}`, tip ? json({ warnings: [tip] }) : null, { reply: true }); return true;
    };
    const move = guard(async (s, next) => { trace.start('Cambiar un turno'); return save(s, next); });
    /** Candidatos para un hueco: del puesto, sin turno mañana y con todas las reglas en orden; primero, quien menos horas lleva. */
    const propose = g => { const mid = (g.s + g.e) / 2, L = Math.min(480, Math.max(300, g.e - g.s)); let s = Math.max(T0, Math.min(g.s, T1 - L)); if (g.e - g.s > L) s = g.s; const t = S(null, g.role, s, Math.min(T1, s + L)); const able = PEOPLE.map((p, i) => i).filter(i => PEOPLE[i].role === g.role && !shifts.some(o => o.who === i)).map(i => ({ i, e: check({ ...t, who: i }), w: classify(weekOf(i)).total })); t.who = able.filter(a => !a.e.length).sort((a, b) => a.w - b.w)[0]?.i ?? null; return { t, able }; };
    const fill = async g => {
      if (!g) return; const { t, able } = propose(g); trace.start(`Falta ${ROLE[g.role][0].toLowerCase()} a las ${hhmm(g.s)}`);
      await trace.step('api', 'api', able.length ? able.map(a => `${PEOPLE[a.i].name}: ${a.e.length ? 'no puede' : `puede, lleva ${h(a.w)}`}`).join('. ') : 'No queda nadie libre de ese puesto', able.flatMap(a => a.e.map(e => e[1])).join('\n') || null);
      await save(t, {}, true); if (t.who == null) await trace.step('api', 'me', 'Queda sin asignar: primero qué hace falta, después quién', null, { reply: true });
    };
    x('fill').onclick = guard(() => fill(gaps()[0]));
    x('pub').onclick = guard(async () => publish());
    const publish = async () => {
      const g = gaps(), v = shifts.filter(s => s.who == null).length; trace.start('Publicar el cuadrante');
      await trace.step('me', 'api', 'Pides publicarlo', `POST /admin/cinemas/{id}/rosters/{semana}/publish\n\n${json({ acceptWarnings: true })}`);
      await trace.step('api', 'api', g.length || v ? `Avisos, no bloqueos: ${[g.length && `${g.length} hueco${g.length > 1 ? 's' : ''}`, v && `${v} sin asignar`].filter(Boolean).join(' y ')}` : 'Todo cubierto y dentro de la ley', json(g.map(q => ({ puesto: ROLE[q.role][0], de: hhmm(q.s), a: hhmm(q.e), faltan: q.miss }))));
      await trace.step('api', 'db', 'Guarda una huella de lo que pedía la programación', "UPDATE hr.rosters SET status = 'Published', demand_hash = @Hash WHERE id = @Id;\nINSERT INTO hr.outbox_messages …;"); published = print(); changed = false;
      await trace.step('api', 'me', '200. Cada persona recibe un correo con sus turnos', null, { reply: true });
    };

    /* ── Tocar y arrastrar ── */
    const tl = x('tl');
    tl.onclick = e => { const b = e.target.closest('.sh'), g = e.target.closest('.miss'); if (busy) return; if (b) { sel = b.dataset.id; draw(); $(`[data-id="${sel}"]`, tl)?.focus({ preventScroll: true }); } else if (g) { const [r, a] = g.dataset.gap.split('|'); guard(() => fill(gaps().find(q => q.role === r && q.s <= +a && q.e > +a)))(); } };
    tl.addEventListener('pointerdown', e => {
      const b = e.target.closest('.sh'), s = b && shifts.find(s => s.id === b.dataset.id); if (!s || busy || e.button || e.pointerType === 'touch' && s.id !== sel) return;
      const w = b.closest('.lane').getBoundingClientRect().width, x0 = e.clientX, y0 = e.clientY; let to = null;
      const mv = ev => { if (!to && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return; const row = [...tl.querySelectorAll('.per')].find(r => { const q = r.getBoundingClientRect(); return ev.clientY >= q.top && ev.clientY < q.bottom; }), at = Math.max(T0, Math.min(T1 - len(s), Math.round((s.s + (ev.clientX - x0) * SPAN / w) / 15) * 15)); to = { who: row ? row.dataset.who === '' ? null : +row.dataset.who : to?.who ?? s.who, s: at, e: at + len(s) }; $('.ghost', tl)?.remove(); $(`.per[data-who="${to.who ?? ''}"] .lane`, tl)?.insertAdjacentHTML('beforeend', bar({ ...s, ...to, id: 'fantasma' }, 'ghost' + (check({ ...s, ...to }).length ? ' bad' : ''))); b.style.opacity = .3; };
      const up = ev => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); $('.ghost', tl)?.remove(); b.style.opacity = ''; if (to && ev.type === 'pointerup' && (to.who !== s.who || to.s !== s.s)) { sel = s.id; move(s, to); } };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    });

    /* ── Situaciones ── */
    const act = f => guard(async () => { start(); draw(); await pause(500); await f(); });
    scenes(x('sc'), {
      fill: ['Cubrir los huecos', act(async () => { for (let k = 0; k < 4 && gaps().length; k++) { const was = gaps().length, g = gaps()[0]; await fill(g); draw(); await pause(1300); if (gaps().length >= was && shifts.at(-1).who == null) break; } })],
      two: ['Dos gerentes, una persona', act(async () => {
        trace.start('Dos cines quieren a Lucía'); trace.pace = 420; here = '8'; draw(); const t = S(8, 'clean', 1080, 1500), L = 'Lucía Cabral';
        await trace.step('api', 'me', 'SignalR: el gerente de Cine Colonial está viendo a Lucía', `PresenceChanged ${json({ employee: L, editors: ['Cine Andino', 'Cine Colonial'] })}`, { push: true });
        await trace.step('me', 'api', 'Le pones limpieza, de 18:00 a 01:00', 'POST /admin/cinemas/{andino}/rosters/{semana}/shifts'); await trace.step('ot', 'api', 'A la vez, Cine Colonial la pone de 17:00 a 23:00', 'POST /admin/cinemas/{colonial}/rosters/{semana}/shifts');
        await trace.step('api', 'db', 'Tu petición bloquea su ficha. La otra espera', LOCK(L)); await trace.step('api', 'db', 'Guarda tu turno y suelta el bloqueo', SQL(t)); shifts.push(t); sel = t.id; draw();
        await trace.step('api', 'db', 'Entra la segunda y ya la encuentra ocupada', "ERROR:  23P01: conflicting key value violates exclusion constraint \"ex_shifts_person_rest\"", { bad: true });
        await trace.step('api', 'ot', '409: ocupada de 18:00 a 01:00 en otro cine', json({ status: 409, code: 'Shift.EmployeeBusy', busy: [{ from: '18:00', to: '01:00' }] }), { bad: true, reply: true });
        await trace.step('api', 'me', '201, el turno es tuyo', null, { reply: true }); trace.pace = 260; here = '';
      })],
      nt: ['Quince minutos cuentan', act(async () => { const s = shifts[3]; sel = s.id; trace.start('Un turno que roza la noche'); await save(s, { s: 960, e: 1440 }); draw(); await pause(2600); trace.start('El mismo turno, 15 minutos menos'); await save(s, { e: 1425 }); await trace.step('api', 'api', `De ${h(480)} nocturnas a ninguna`, 'Con menos de 3 horas de noche, la jornada es mixta (art. 149, por confirmar).'); })],
      rest: ['Sin 36 horas de descanso', act(async () => { trace.start('Elvis ya trabaja los otros seis días'); await save(S(7, 'clean', 1080, 1440), {}, true); })],
      chg: ['Cambia la programación', act(async () => {
        const old = mundo.shows.find(s => s.guionQ); if (old) { old.status = 'Draft'; mundo.publish(old); }
        await publish(); draw(); await pause(1500); trace.start('Programación añade una función');
        const f = mundo.film('faro'), s = old ?? { id: `extra-${++n}`, guionQ: true, film: 'faro', runtime: f.runtime, ads: 20, clean: 15, format: '2D', version: 'doblada', sold: 0, v: 1 };
        Object.assign(s, { room: 2, start: 780, status: 'Published' }); if (!old) mundo.shows.push(s); mundo.publish(s); touch(); draw();
        await trace.step('api', 'api', 'Llega el aviso: El último faro, 13:00, Sala 3', `ShowtimePublishedV1 ${json({ startsAtLocal: '13:00', capacity: 246 })}`, { push: true });
        await trace.step('api', 'me', 'SignalR: la programación cambió. Señala lo que falta, sin tocar a nadie', `RosterDemandChanged ${json({ faltan: gaps().map(g => `${ROLE[g.role][0]} ${hhmm(g.s)}`) })}`, { push: true });
      })],
    });
    mundo.on('funciones', () => { if (!busy) { touch(); draw(); } });
    this.onshow = draw; start(); x('day').textContent = `Mañana, ${dayName(TOMORROW)}`; draw();
    requestAnimationFrame(() => { const w = $('.tl', root); if (w.scrollWidth > w.clientWidth) w.scrollTo({ left: 250 }); });
    trace.start('Toca un hueco o un turno'); trace.step('me', 'api', 'Pide la semana, con las funciones y la gente', 'GET /admin/cinemas/{id}/rosters/{lunes}'); trace.step('api', 'me', `200: faltan manos en ${gaps().length} momentos`, json(gaps().map(g => ({ puesto: ROLE[g.role][0], de: hhmm(g.s), a: hhmm(g.e), faltan: g.miss }))), { reply: true });
    root.cua = { classify, night, longest, check, demand, gaps, cover, weekOf, PEOPLE, LAW, dow, nearNight, save, S, get shifts() { return shifts; }, start };
  },
});
