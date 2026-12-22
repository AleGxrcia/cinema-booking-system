/* Archivos TXT: de una lista de pagos a un archivo de ancho fijo, con dos firmas y sin duplicados (08 §6). */
addDemo({
  id: 'archivos', tab: 'Archivos TXT',
  title: 'Un archivo de pagos que el banco no devuelve',
  lead: 'Corrige la lista, deja que otra persona la apruebe y mira el TXT carácter a carácter. Toca un campo para ver de dónde sale.',
  html: `<div data-x="sc"></div>
    <div class="row" style="justify-content:space-between;margin-bottom:14px;gap:12px"><ol class="stp" data-x="stp"></ol><div class="tabs" role="group" aria-label="Quién eres" data-x="who"><button data-w="Rosa" aria-selected="true">Rosa, prepara</button><button data-w="Tomás" aria-selected="false">Tomás, aprueba</button></div></div>
    <div class="cols tx"><div class="panel"><div class="row" style="justify-content:space-between"><h2>Lote <span data-x="ref"></span></h2><span data-x="sum"></span></div><p class="err no" data-x="err" role="status" hidden></p><div data-x="rows" class="scroll"></div><details class="csv"><summary>Pegar otra lista</summary><p class="note">Una persona por línea: nombre; banco; cuenta; importe</p><textarea id="a-csv" rows="4" spellcheck="false" placeholder="Ana Peña; 001; 9601234567; 18500.00"></textarea><button class="btn" data-x="csv">Usar esta lista</button></details><div class="row" style="margin-top:14px" data-x="act"></div></div>
    <div data-x="tr" class="tx-tr"></div>
    <div class="panel tx-f"><div class="row" style="justify-content:space-between"><h2>El archivo</h2><div class="tabs" role="group" aria-label="Formato" data-x="fmt"><button data-f="bank" aria-selected="true">Banco de ejemplo</button><button data-f="tss" aria-selected="false">Aporte mensual de ejemplo</button></div></div>
      <p class="fi" data-x="fi"></p><div class="fmtc"><div><div class="scroll txt" tabindex="0" role="group" aria-label="Contenido del archivo" data-x="txt"></div><p class="note" data-x="sha" style="margin-top:10px;overflow-wrap:anywhere"></p></div>
      <div><h3>El formato es un dato</h3><p class="note">Cambia una longitud y el archivo se rehace. No hay que tocar código.</p><div class="flds" data-x="flds"></div>
      <p class="note" style="margin-top:12px">Formatos inventados para la demo. Los reales los dan cada banco y la TSS. Personas y cuentas, también inventadas.</p></div></div></div></div>`,
  mount(root) {
    const x = k => $(`[data-x=${k}]`, root), trace = new Trace(x('tr'), [['me', 'Rosa'], ['ot', 'Tomás'], ['api', 'Archivos'], ['db', 'Postgre&shy;SQL']]);
    const F = (name, len, kind, get, rec = 'D') => ({ name, len, kind, get, rec });
    const FMT = {
      bank: [F('Registro', 1, 'Text', () => 'H', 'H'), F('Referencia', 12, 'Text', c => c.ref, 'H'), F('Fecha de pago', 8, 'Number', c => c.date, 'H'), F('Líneas', 5, 'Number', c => c.rows.length, 'H'), F('Total', 14, 'Money', c => c.total, 'H'),
        F('Registro', 1, 'Text', () => 'D'), F('Número', 5, 'Number', (c, r, i) => i + 1), F('Banco', 3, 'Number', (c, r) => r.bank), F('Cuenta', 12, 'Number', (c, r) => r.acct), F('Nombre', 20, 'Text', (c, r) => r.name), F('Importe', 12, 'Money', (c, r) => r.amount)],
      tss: [F('Registro', 1, 'Text', () => 'E', 'H'), F('Proceso', 2, 'Text', () => 'AM', 'H'), F('Periodo', 6, 'Number', c => c.date.slice(0, 6), 'H'),
        F('Registro', 1, 'Text', () => 'D'), F('Identificador', 11, 'Number', (c, r, i) => String(90000000000 + i + 1)), F('Nombre', 20, 'Text', (c, r) => r.name), F('Salario', 12, 'Money', (c, r) => r.amount),
        F('Registro', 1, 'Text', () => 'S', 'T'), F('Total de líneas', 6, 'Number', c => c.rows.length + 2, 'T')],
    };
    const ascii = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 .,-]/g, ' ');
    /** El mismo Format de 08 §6.2: un número que no cabe es un error; un texto se recorta. */
    const put = (f, v) => {
      if (f.kind === 'Text') return ascii(String(v)).slice(0, f.len).padEnd(f.len);
      let t = String(v);
      if (f.kind === 'Money') { if (!/^\d+(\.\d{1,2})?$/.test(t)) throw Error(/\.\d{3,}$/.test(t) ? 'tiene más de dos decimales' : 'no es un importe'); const [a, b = ''] = t.split('.'); t = (a + b.padEnd(2, '0')).replace(/^0+(?=\d)/, ''); if (!+t) throw Error('no puede ser cero'); }
      else if (!/^\d+$/.test(t)) throw Error('solo admite números');
      if (t.length > f.len) throw Error(`no cabe: tiene ${t.length} cifras y el campo, ${f.len}`);
      return t.padStart(f.len, '0');
    };
    const P = [['Yudelka Mota', '101', '9601200417', '32500.00'], ['Ramón Feliz', '101', '9601200425', '32500.00'], ['Wendy Castro', '207', '704511803', '21840.50'], ['José Abreu', '101', '9601200433', '23415.75'], ['Katia Ureña', '305', '55120098', '14300.00'], ['Miguelina Tejada', '207', '704511811', '20980.00'], ['Darío Vargas', '101', '9601200441', '20980.00'], ['Elvis Polanco', '305', '55120106', '16250.25'], ['Lucía Cabral', '101', '9601200459', '12600.00'], ['María del Carmen Báez Núñez', '207', '704511829', '18725.00']];
    const base = () => P.map(([name, bank, acct, amount]) => ({ name, bank, acct, amount }));
    const lots = []; let lot, who = 'Rosa', fmt = 'bank', pick = 'Nombre', busy = false, n = 0, edited = {};
    const YMD = (d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`)(DAYS[2]);
    const fresh = (rows = base()) => { lot = { id: ++n, ref: `NOM-${YMD.slice(2, 6)}-${n}`, date: YMD, rows, status: 'Draft', by: 'Rosa', ok: null, sha: null }; lots.push(lot); };
    const fields = rec => FMT[fmt].filter(f => f.rec === rec);
    const errs = l => { const out = [], seen = new Map(); l.rows.forEach((r, i) => { for (const [k, f] of [['name', null], ['bank', 'Banco'], ['acct', 'Cuenta'], ['amount', 'Importe']]) { if (!f) { if (!r.name.trim()) out.push([i, 'name', 'falta el nombre']); continue; } const fd = FMT.bank.find(q => q.name === f); try { put(fd, r[k]); } catch (e) { out.push([i, k, e.message]); } } const id = r.bank + r.acct; if (seen.has(id)) out.push([i, 'acct', `repite la cuenta de la línea ${seen.get(id) + 1}`]); else seen.set(id, i); }); return out; };
    /** Los importes se suman en centavos: nada de decimales binarios. */
    const total = l => { const c = l.rows.reduce((t, r) => { try { return t + BigInt(put({ kind: 'Money', len: 20 }, r.amount)); } catch { return t; } }, 0n); return `${c / 100n}.${String(c % 100n).padStart(2, '0')}`; };
    const build = l => { const c = { ...l, total: total(l) }, line = (rec, r, i) => fields(rec).map(f => { try { return { f, t: put(f, f.get(c, r, i)) }; } catch (e) { return { f, t: '?'.repeat(f.len), bad: e.message }; } }); return [...(fields('H').length ? [line('H')] : []), ...l.rows.map((r, i) => line('D', r, i)), ...(fields('T').length ? [line('T')] : [])]; };
    const text = l => build(l).map(a => a.map(s => s.t).join('')).join('\r\n') + '\r\n';
    const sha = async t => { if (!globalThis.crypto?.subtle) return (hash(t) >>> 0).toString(16).padStart(8, '0'); return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join(''); };
    const print = l => json([l.date, l.rows.map(r => [r.name, r.bank, r.acct, r.amount])]);

    /* ── Dibujo ── */
    const ST = { Draft: 'Borrador', Approved: 'Aprobado', Generated: 'Generado', Confirmed: 'Pagado' };
    const draw = () => {
      const E = errs(lot), order = Object.keys(ST), at = order.indexOf(lot.status), open = lot.status === 'Draft';
      x('stp').innerHTML = order.map((k, i) => `<li class="${i < at ? 'done1' : i === at ? 'cur1' : ''}">${ST[k]}</li>`).join('');
      x('ref').textContent = lot.ref; x('sum').innerHTML = `<b style="font-size:var(--text-heading)">${money(+total(lot))}</b>`;
      x('rows').innerHTML = `<table class="pay"><thead><tr><th>Persona</th><th>Banco</th><th>Cuenta</th><th>Importe</th></tr></thead><tbody>${lot.rows.map((r, i) => { const e = E.filter(q => q[0] === i), c = (k, w) => `<td class="${e.some(q => q[1] === k) ? 'bad' : ''}">${open ? `<input data-r="${i}" data-k="${k}" value="${esc(r[k])}" aria-label="${w}, línea ${i + 1}" ${k === 'name' ? '' : 'inputmode="decimal"'} autocomplete="off">` : k === 'acct' ? `•••• ${esc(r.acct.slice(-4))}` : k === 'amount' ? (+r.amount).toLocaleString('en-US', { minimumFractionDigits: 2 }) : esc(r[k])}</td>`; return `<tr>${c('name', 'Nombre')}${c('bank', 'Banco')}${c('acct', 'Cuenta')}${c('amount', 'Importe')}</tr>${e.length ? `<tr class="why2"><td colspan="4">Línea ${i + 1}: ${esc(e.map(q => `${{ name: 'el nombre', bank: 'el banco', acct: 'la cuenta', amount: 'el importe' }[q[1]]} ${q[2]}`).join('; '))}</td></tr>` : ''}`; }).join('')}</tbody></table>`;
      const A = { Draft: ['ap', 'Aprobar el lote', E.length > 0], Approved: ['gen', 'Generar el TXT'], Generated: ['conf', 'El banco lo aceptó'] }[lot.status];
      x('act').innerHTML = `${A ? `<button class="btn main" data-a="${A[0]}" ${A[2] || busy ? 'disabled' : ''}>${A[1]}</button>` : ''}${lot.status !== 'Draft' ? '<button class="btn" data-a="again">Subir la misma lista otra vez</button>' : ''}${E.length ? `<span class="note">${E.length === 1 ? 'Un error' : `${E.length} errores`} por corregir</span>` : ''}`;
      [...x('who').children].forEach(b => b.setAttribute('aria-selected', b.dataset.w === who));
      file();
    };
    const file = () => {
      const L = build(lot), f = FMT[fmt].find(f => f.name === pick && f.rec === 'D') ?? FMT[fmt].find(f => f.name === pick) ?? FMT[fmt][0], same = fields(f.rec), pos = same.slice(0, same.indexOf(f)).reduce((t, q) => t + q.len, 0) + 1;
      pick = f.name;
      x('fi').innerHTML = `<b>${f.name}</b> Posiciones ${pos} a ${pos + f.len - 1}. ${{ Text: 'Texto: en mayúsculas, sin tildes ni eñes, relleno con espacios. Si no cabe, se recorta.', Number: 'Número: relleno con ceros a la izquierda. Si no cabe, es un error.', Money: 'Importe: en centavos y sin punto. Tres decimales o una cifra de más son un error.' }[f.kind]}`;
      x('txt').innerHTML = L.map(a => `<div>${a.map(s => `<span data-n="${s.f.name}" class="${s.f.name === f.name && s.f.rec === f.rec ? 'hit' : ''} ${s.bad ? 'bad' : ''}">${esc(s.t).replaceAll(' ', '<s>·</s>')}</span>`).join('')}</div>`).join('');
      x('flds').innerHTML = FMT[fmt].filter(f => f.rec === 'D' && f.name !== 'Registro').map(f => `<label>${f.name}<input type="number" min="1" max="40" value="${f.len}" data-len="${f.name}" id="a-l-${f.name}"></label>`).join('');
      if (lot.sha) x('sha').textContent = `Guardado con su huella SHA-256: ${lot.sha}`; else x('sha').textContent = 'Vista previa: todavía no se ha generado.';
    };
    const fail = async (codeName, st, msg, sql) => { await trace.step('api', who === 'Rosa' ? 'me' : 'ot', `${st} ${codeName}`, json({ status: st, code: codeName }), { bad: true, reply: true }); x('err').hidden = false; x('err').textContent = msg; say(msg); return false; };
    const lane = () => who === 'Rosa' ? 'me' : 'ot';

    /* ── Servidor ── */
    const approve = async () => {
      x('err').hidden = true; await trace.step(lane(), 'api', `${who} pide aprobar el lote`, `POST /admin/disbursements/batches/{id}/approve`);
      if (errs(lot).length) return fail('Batch.HasErrors', 422, 'Primero hay que corregir las líneas marcadas.');
      if (who === lot.by) { await trace.step('api', 'db', 'La tabla tampoco lo permitiría', 'CHECK (approved_by <> created_by)', { bad: true }); return fail('Batch.SamePerson', 422, 'Quien prepara el lote no puede aprobarlo. Cambia a Tomás.'); }
      lot.hash = await sha(print(lot)); const twin = lots.find(l => l !== lot && l.hash === lot.hash && l.status !== 'Voided');
      if (twin) { await trace.step('api', 'db', 'Compara la huella del contenido con la de los lotes vivos', 'CREATE UNIQUE INDEX ux_batches_no_twin\n  ON disbursements.batches (content_hash) WHERE status <> \'Voided\';', { bad: true }); return fail('Batch.Duplicate', 409, `Es la misma lista y la misma fecha que ${twin.ref}. Así se paga dos veces.`); }
      await trace.step('api', 'db', 'Guarda quién aprueba', `UPDATE disbursements.batches SET status = 'Approved', approved_by = '${who}' WHERE id = @Id AND status = 'Draft';`);
      lot.ok = who; lot.status = 'Approved'; await trace.step('api', lane(), '204. Desde aquí la lista ya no se toca', null, { reply: true }); return true;
    };
    const generate = async () => {
      x('err').hidden = true; await trace.step(lane(), 'api', 'Pide el archivo', 'POST /admin/disbursements/batches/{id}/file');
      if (build(lot).flat().some(s => s.bad)) return fail('File.FieldOverflow', 422, 'Un número no cabe en su campo. No se recorta: hay que ampliar el formato.');
      const t = text(lot); lot.sha = await sha(t); lot.file = t;
      await trace.step('api', 'api', `Arma ${build(lot).length} líneas y vuelve a sumarlas: ${money(+total(lot))}`, 'El total y el número de líneas se leen del archivo ya hecho y se comparan con el lote (RN-PAG-003).');
      await trace.step('api', 'db', 'Guarda la huella del archivo', `UPDATE disbursements.batches SET status = 'Generated', file_sha256 = '${lot.sha.slice(0, 16)}…' WHERE id = @Id;`);
      lot.status = 'Generated'; await trace.step('api', lane(), 'El archivo. Pedirlo otra vez da los mismos bytes', t, { reply: true }); return true;
    };
    const twice = async () => { const rows = lot.rows.map(r => ({ ...r })); fresh(rows); who = 'Rosa'; draw(); await trace.step('me', 'api', 'Rosa sube la misma lista otra vez', 'POST /admin/disbursements/batches'); who = 'Tomás'; draw(); return approve(); };
    const guard = f => async (...a) => { if (busy) return; busy = true; try { await f(...a); } finally { busy = false; draw(); } };
    x('act').onclick = guard(async e => { const a = e.target.dataset.a; if (!a) return; trace.start(e.target.textContent); if (a === 'ap') await approve(); if (a === 'gen') await generate(); if (a === 'again') await twice(); if (a === 'conf') { await trace.step(lane(), 'api', 'El banco cargó el archivo sin rechazos', 'POST /admin/disbursements/batches/{id}/confirm'); lot.status = 'Confirmed'; } });
    x('rows').oninput = e => { const d = e.target.dataset; if (!d.k) return; lot.rows[+d.r][d.k] = e.target.value; file(); x('sum').innerHTML = `<b style="font-size:var(--text-heading)">${money(+total(lot))}</b>`; };
    x('rows').onchange = e => { const d = e.target.dataset; x('err').hidden = true; draw(); $(`[data-r="${d.r}"][data-k="${d.k}"]`, x('rows'))?.focus({ preventScroll: true }); };
    x('who').onclick = e => { if (e.target.dataset.w && !busy) { who = e.target.dataset.w; x('err').hidden = true; draw(); } };
    tabs(x('fmt'), 'f', v => { fmt = v; file(); });
    x('txt').onclick = e => { const s = e.target.closest('[data-n]'); if (s) { pick = s.dataset.n; file(); } };
    x('flds').onchange = e => { const f = FMT[fmt].find(f => f.name === e.target.dataset.len && f.rec === 'D'); if (!f) return; f.len = Math.max(1, Math.min(40, +e.target.value || 1)); pick = f.name; draw(); $(`#a-l-${f.name}`)?.focus({ preventScroll: true }); };
    x('csv').onclick = () => { const rows = $('#a-csv').value.split('\n').map(l => l.split(/[;\t]/).map(s => s.trim())).filter(r => r.length >= 4).slice(0, 60).map(([name, bank, acct, amount]) => ({ name, bank, acct, amount })); x('err').hidden = rows.length > 0; if (!rows.length) { x('err').textContent = 'No encontré ninguna línea con sus cuatro datos separados por punto y coma.'; return; } fresh(rows); who = 'Rosa'; draw(); };

    const act = f => guard(async () => { FMT.bank.find(f => f.name === 'Nombre').len = 20; FMT.bank.find(f => f.name === 'Importe' && f.rec === 'D').len = 12; lots.length = 0; fresh(); who = 'Rosa'; fmt = 'bank';[...x('fmt').children].forEach(b => b.setAttribute('aria-selected', b.dataset.f === 'bank')); x('err').hidden = true; draw(); await pause(500); await f(); });
    const wrong = () => { lot.rows[2].amount = '21840.505'; lot.rows[4].acct = '5512-0098'; lot.rows[7].acct = lot.rows[3].acct; lot.rows[7].bank = '101'; };
    const full = async () => { who = 'Tomás'; draw(); if (await approve()) { draw(); await pause(900); trace.start('Generar el archivo'); await generate(); } };
    scenes(x('sc'), {
      ok: ['De la lista al archivo', act(async () => { trace.start('Aprobar y generar'); await full(); })],
      bad: ['Tres líneas con errores', act(async () => { wrong(); draw(); trace.start('La lista llega con errores'); await trace.step('me', 'api', 'Rosa sube la lista', 'POST /admin/disbursements/batches'); await trace.step('api', 'me', 'Le devuelve todos los errores a la vez, con su línea', json(errs(lot).map(([i, k, m]) => ({ line: i + 1, field: k, error: m }))), { bad: true, reply: true }); await pause(2600); for (const [i, k] of errs(lot)) { lot.rows[i] = base()[i]; draw(); await pause(700); } trace.start('Corregida, sigue su camino'); await full(); })],
      self: ['Aprobar lo propio', act(async () => { trace.start('Rosa intenta aprobar su lote'); await approve(); })],
      dup: ['Pagar dos veces', act(async () => { trace.start('Primer pago'); await full(); await pause(1200); trace.start('La misma lista, otra vez'); await twice(); })],
      wide: ['Un número que no cabe', act(async () => { trace.start('El formato cambia'); FMT.bank.find(f => f.name === 'Importe' && f.rec === 'D').len = 6; pick = 'Importe'; draw(); await trace.step('me', 'api', 'Alguien configura el importe con 6 posiciones'); who = 'Tomás'; if (await approve()) { await pause(700); await generate(); } })],
    });
    fresh(); draw(); trace.start('Un lote nuevo'); trace.step('me', 'api', 'Rosa subió la lista. Los importes ya vienen calculados', 'POST /admin/disbursements/batches'); trace.step('api', 'me', '201, borrador con 10 personas', null, { reply: true });
    root.arc = { FMT, put, ascii, errs, build, text, total, approve, generate, twice, sha, get lot() { return lot; }, set who(v) { who = v; draw(); } };
  },
});
