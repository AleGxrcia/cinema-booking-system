{
/* Portada: el mapa del sistema. Cada historia recorre los mismos mensajes que 03 §1.4 y §4.11. */
const N = {
  web: ['Web del cliente', 'out', 'Cartelera, butacas, pago y boletos. React.'],
  back: ['Personal', 'out', 'Programación, tarifas, reservas y reembolsos. React.'],
  door: ['Puerta', 'out', 'Lee los QR en la entrada de la sala. React en el teléfono.'],
  bank: ['Banco', 'out', 'Cobra y devuelve. La tarjeta solo se escribe allí.'],
  mov: ['Películas', 'brass', 'Catálogo, estreno, duración y clasificación por edades.', 'Movies', 'S5–S14, 14 h', 'movies, genres, classifications', 'MovieRuntimeChangedV1, MovieArchivedV1', 'Nada', 'programacion'],
  cin: ['Salas', 'brass', 'Complejos, horario, salas y su plano de butacas.', 'Cinemas', 'S2–S4, 48 h', 'cinemas, auditoriums, seat_layouts, seats', 'Nada: se le pregunta', 'Nada', 'salas'],
  shw: ['Funciones', 'brass', 'Qué película, en qué sala y a qué hora. No deja que dos se solapen.', 'Showtimes', 'S4–S15, 70 h', 'showtimes', 'ShowtimePublishedV1, ShowtimeCancelledV1', 'MovieRuntimeChangedV1, MovieArchivedV1', 'programacion'],
  prc: ['Tarifas', 'brass', 'Calcula cada precio y explica qué regla se aplicó.', 'Pricing', 'S5–S6, 43 h', 'price_lists, price_rules, tax_policies', 'Nada: se le pregunta', 'Nada', 'tarifas'],
  usr: ['Usuarios', 'teal', 'Quién es quién, su rol y en qué cine puede actuar. El inicio de sesión lo lleva Keycloak.', 'Users', 'S1–S10, 36 h', 'user_accounts, role_assignments, consents', 'Nada', 'Nada'],
  bkg: ['Reservas', 'plum', 'El corazón: butacas, bloqueo, reserva, boletos y entrada.', 'Bookings', 'S8–S14, 155 h', 'bookings, seat_allocations, tickets, check_in_attempts', 'BookingConfirmedV1, BookingCancellationRequestedV1, BookingRefundedV1…', 'ShowtimePublishedV1, ShowtimeCancelledV1, PaymentSucceededV1, RefundSucceededV1…', 'reserva'],
  pay: ['Pagos', 'plum', 'Habla con el banco: cobros, avisos firmados y reembolsos.', 'Payments', 'S10–S16, 72 h', 'payments, refunds, provider_webhook_events', 'PaymentSucceededV1, PaymentFailedV1, RefundSucceededV1, RefundFailedV1', 'BookingCancellationRequestedV1, BookingConfirmationFailedV1…', 'reembolsos'],
  not: ['Avisos', 'teal', 'Manda los correos con sus reintentos. Si se cae, la venta sigue.', 'Notifications', 'S13–S15, 22 h', 'notifications', 'Nada', 'BookingConfirmedV1, BookingRefundedV1…', 'reembolsos'],
  hr: ['Cuadrante', 'indigo later', 'Quién trabaja, cuándo y si se cumple la ley dominicana.', 'HumanResources', 'Después del final, 132 h', 'labor_rule_sets, staffing_rules, rosters, shifts', 'RosterPublishedV1, ShiftChangedV1', 'ShowtimePublishedV1, ShowtimeCancelledV1', 'cuadrante'],
  fis: ['Facturas', 'indigo later', 'Factura electrónica: número, firma y envío a la DGII.', 'Fiscal', 'Después del final, 67 h', 'sequences, documents', 'Nada', 'BookingConfirmedV1, BookingRefundedV1', 'factura'],
  dis: ['Archivos TXT', 'indigo later', 'Archivos para pagar la nómina por banco y para la TSS.', 'Disbursements', 'Después del final, 38 h', 'batches, lines', 'Nada', 'Nada', 'archivos'],
  dgi: ['DGII', 'out', 'Recibe las facturas electrónicas y las acepta o rechaza.'],
};
const GRID = { web: '1/1', back: '1/2', door: '1/3', bank: '1/4', mov: '2/1', cin: '2/2', shw: '2/3', prc: '2/4', usr: '3/1', bkg: '3/2', pay: '3/3', not: '3/4', hr: '4/1', fis: '4/2', dis: '4/3', dgi: '5/4' };
// [de, a, tipo, frase, detalle, aviso]. Tipos: h = petición, c = pregunta entre módulos, e = evento
const TALES = {
  venta: ['Se vende un boleto', [
    ['web', 'bkg', 'h', 'Alguien elige G8 y G9 y pulsa «Continuar».', 'POST /bookings'],
    ['bkg', 'prc', 'c', 'Reservas pregunta el precio y lo congela.', 'IPricingApi.QuoteAsync'],
    ['bkg', 'web', 'e', 'Los demás ven esas butacas ocupadas al momento.', 'SignalR: SeatsChanged'],
    ['bkg', 'pay', 'c', 'Al pagar, Reservas pide un cobro.', 'IPaymentsApi.CreateAsync'],
    ['pay', 'bank', 'h', 'Pagos abre la página del banco con el importe del servidor.', ''],
    ['bank', 'pay', 'h', 'El banco avisa, con firma: aprobado.', 'POST /webhooks/payments'],
    ['pay', 'bkg', 'e', 'Reservas confirma y crea los boletos.', 'PaymentSucceededV1'],
    ['bkg', 'not', 'e', 'Avisos prepara el correo con los QR.', 'BookingConfirmedV1'],
    ['bkg', 'fis', 'e', 'El mismo evento hace nacer la factura.', 'BookingConfirmedV1'],
    ['fis', 'dgi', 'h', 'La factura firmada se envía a la DGII.', 'e-CF tipo 32'],
    ['door', 'bkg', 'h', 'En la puerta, el QR se valida una sola vez.', 'POST /check-ins'],
  ]],
  publicar: ['Se publica una función', [
    ['back', 'usr', 'c', '¿Esta persona puede publicar en este cine?', 'IUsersApi'],
    ['back', 'shw', 'h', 'Programación pulsa «Publicar».', 'POST /admin/showtimes/{id}/publish'],
    ['shw', 'mov', 'c', '¿La película está publicada y ya se estrenó?', 'IMoviesApi'],
    ['shw', 'cin', 'c', '¿La sala admite el formato y está libre de mantenimiento?', 'ICinemasApi'],
    ['shw', 'prc', 'c', '¿Hay precio para un adulto? Sin precio no se publica.', 'IPricingApi.HasPriceForAsync'],
    ['shw', 'bkg', 'e', 'Reservas guarda una copia de la función y abre la venta.', 'ShowtimePublishedV1'],
    ['bkg', 'cin', 'c', 'Y pide el plano de la sala, una vez por versión.', 'ICinemasApi.GetLayoutAsync'],
    ['shw', 'hr', 'e', 'El cuadrante recalcula cuánta gente hace falta.', 'ShowtimePublishedV1'],
    ['shw', 'web', 'h', 'La función aparece en la cartelera.', 'GET /cinemas/{id}/showtimes'],
  ]],
  cancelar: ['El cine cancela una función', [
    ['back', 'shw', 'h', 'Se avería el proyector. El gerente cancela con su motivo.', 'POST /admin/showtimes/{id}/cancel'],
    ['shw', 'bkg', 'e', 'Reservas cierra la venta y anula los boletos.', 'ShowtimeCancelledV1'],
    ['bkg', 'pay', 'e', 'Una petición de reembolso por reserva, al 100 %.', 'BookingCancellationRequestedV1'],
    ['bkg', 'not', 'e', 'El cliente recibe la disculpa y el importe.', 'BookingCancellationRequestedV1'],
    ['pay', 'bank', 'h', 'Pagos devuelve el dinero, con reintentos si el banco falla.', ''],
    ['pay', 'bkg', 'e', 'La reserva queda en «Refunded».', 'RefundSucceededV1'],
    ['bkg', 'fis', 'e', 'Facturas emite la nota de crédito.', 'BookingRefundedV1'],
    ['bkg', 'not', 'e', 'Último correo: tu dinero va de vuelta.', 'BookingRefundedV1'],
  ]],
  caida: ['Se cae el correo', [
    ['bank', 'pay', 'h', 'Entra un pago mientras el servidor de correo está caído.', 'POST /webhooks/payments'],
    ['pay', 'bkg', 'e', 'La reserva se confirma con normalidad.', 'PaymentSucceededV1'],
    ['bkg', 'not', 'e', 'El evento llega a Avisos, pero no se puede enviar.', 'BookingConfirmedV1', '1 en espera'],
    ['bkg', 'web', 'e', 'El cliente ya ve su QR en pantalla. No nota nada.', 'SignalR: BookingStatusChanged', '1 en espera'],
    ['not', 'not', 'e', 'Avisos reintenta más tarde. El mensaje está guardado en una tabla, no en memoria.', 'inbox_messages: intento 2', 'reintento 2'],
    ['not', 'not', 'e', 'Vuelve el correo y se envía una sola vez.', 'intento 3: enviado', 'enviado'],
  ]],
};
const calm = matchMedia('(prefers-reduced-motion:reduce)');

addDemo({
  id: 'inicio', tab: 'El sistema',
  title: 'Un cine entero, y cómo se hablan sus partes',
  lead: 'Elige una historia y mira por dónde pasa. Toca cualquier parte para saber qué hace, qué guarda y en qué demo se prueba.',
  html: `<div data-x="sc"></div><div class="cols"><div><div class="map" data-x="map"><div class="api"><span>API .NET, un solo programa</span></div><svg aria-hidden="true"></svg>${Object.entries(N).map(([k, v]) => `<button class="nd ${v[1]}${/^1/.test(GRID[k]) ? ' up' : ''}" data-n="${k}" aria-pressed="false" style="grid-area:${GRID[k]}">${v[0]}</button>`).join('')}<p class="pg" style="grid-row:5"><b>PostgreSQL.</b> Una base de datos, con un espacio propio por módulo. Ninguno lee las tablas de otro.</p></div><p class="say2" data-x="say" aria-live="polite"></p></div>
    <div class="panel"><h2 data-x="tt"></h2><ol class="tale" data-x="tale"></ol><p class="note" style="margin-top:12px">Punto continuo: pregunta directa, porque hace falta la respuesta ahora. Punto a trazos: evento, porque algo ya pasó y puede esperar.</p></div></div>
    <div class="panel" style="margin-top:18px" data-x="mod"></div>
    <h2 style="margin-top:48px">Pruébalo por partes</h2><div class="idx" data-x="idx"></div>`,
  mount(root) {
    const x = k => $(`[data-x=${k}]`, root), map = x('map'), svg = $('svg', map), node = k => $(`[data-n=${k}]`, map);
    let tale = 'venta', i = -1, run = 0;
    const box = k => { const a = map.getBoundingClientRect(), b = node(k).getBoundingClientRect(); return { x: b.left - a.left + b.width / 2, t: b.top - a.top, b: b.bottom - a.top, w: b.width }; };
    /** Sale del borde y llega al borde: entre vecinos, por encima; entre filas, por la cara que da al otro. */
    const route = (a, b) => {
      const p = box(a), q = box(b), near = Math.abs(p.t - q.t) < 10;
      if (a === b) return `M${p.x - 16} ${p.t}C${p.x - 46} ${p.t - 54} ${p.x + 46} ${p.t - 54} ${p.x + 16} ${p.t}`;
      if (near) { const s = Math.sign(q.x - p.x) * Math.min(18, p.w / 4), h = 20 + Math.abs(q.x - p.x) * .07; return `M${p.x + s} ${p.t}C${p.x + s} ${p.t - h} ${q.x - s} ${p.t - h} ${q.x - s} ${p.t}`; }
      const down = q.t > p.t, y1 = down ? p.b : p.t, y2 = down ? q.t : q.b, bend = (y2 - y1) * .5;
      return `M${p.x} ${y1}C${p.x} ${y1 + bend} ${q.x} ${y2 - bend} ${q.x} ${y2}`;
    };
    const draw = async (st, live) => {
      const [a, b, kind] = st, d = route(a, b);
      svg.innerHTML = `<path d="${d}" fill="none" style="stroke:var(--${kind === 'e' ? 'trace' : 'ink'})" stroke-width="3" ${kind === 'e' ? 'stroke-dasharray="7 6"' : ''}/><circle r="8" style="fill:var(--ink);stroke:var(--bg)" stroke-width="2"/>`;
      const p = $('path', svg), c = $('circle', svg), L = p.getTotalLength(), put = t => { const q = p.getPointAtLength(L * t); c.setAttribute('cx', q.x); c.setAttribute('cy', q.y); };
      if (!live || calm.matches || window.demoPace === 0) return put(1);
      put(0);
      await new Promise(done => { const t0 = performance.now(); const f = t => { const k = Math.min(1, (t - t0) / 620); put(k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2); k < 1 ? requestAnimationFrame(f) : done(); }; requestAnimationFrame(f); });
    };
    const go = async (n, live) => {
      i = n;
      const steps = TALES[tale][1], st = steps[n];
      [...x('tale').children].forEach((li, k) => { li.classList.toggle('done', k <= n); li.classList.toggle('cur', k === n); });
      map.querySelectorAll('.nd').forEach(b => { b.classList.toggle('hit', b.dataset.n === st[1]); $('b', b)?.remove(); });
      if (st[5]) node('not').insertAdjacentHTML('beforeend', `<b>${st[5]}</b>`);
      x('say').innerHTML = `${esc(st[3])}${st[4] ? `<code>${esc(st[4])}</code>` : ''}`;
      await draw(st, live);
    };
    const tell = async (k, play) => {
      tale = k; const me = ++run, [t, steps] = TALES[k];
      x('tt').textContent = t;
      x('tale').innerHTML = steps.map((s, n) => `<li class="${s[2] === 'e' ? 'ev' : ''}"><button data-i="${n}">${esc(s[3])}</button></li>`).join('');
      if (!play) return go(0);
      for (let n = 0; n < steps.length; n++) { await go(n, true); await pause(1500); if (me !== run) return; }
    };
    x('tale').onclick = e => { const b = e.target.closest('button'); if (b) { run++; go(+b.dataset.i, true); } };
    scenes(x('sc'), Object.fromEntries(Object.entries(TALES).map(([k, [t]]) => [k, [t, () => tell(k, true)]])));
    const pick = k => {
      const [name, , does, eng, when, tables, pub, sub, to] = N[k];
      map.querySelectorAll('.nd').forEach(b => b.setAttribute('aria-pressed', b.dataset.n === k));
      const d = DEMOS.find(d => d.id === to);
      x('mod').innerHTML = `<div class="modu"><div class="h"><h2>${name}</h2>${d ? `<a class="btn main" style="text-decoration:none;display:grid;place-items:center" href="#${to}">Abrir la demo de ${d.tab.toLowerCase()}</a>` : ''}</div>
        <div><h3>Qué hace</h3><p>${does}</p></div>${eng ? `<div><h3>En el plan</h3><p>Módulo ${eng}. ${when}</p></div><div><h3>Tablas principales</h3><code>${tables.split(', ').join('<br>')}</code></div><div><h3>Avisa con</h3><code>${pub.split(', ').join('<br>')}</code></div><div><h3>Escucha</h3><code>${sub.split(', ').join('<br>')}</code></div>` : ''}</div>`;
    };
    map.onclick = e => { const b = e.target.closest('.nd'); if (b) pick(b.dataset.n); };
    const about = { salas: ['Diseñar una sala', 'Pinta butacas, publica otra versión y mira por qué lo vendido no cambia.'], cierre: ['Cerrar el día', 'Cruza reservas, banco y facturas hasta explicar cada diferencia.'], programacion: ['Programar un día', 'Arrastra funciones, choca dos y mira por qué la base de datos no lo permite.'], tarifas: ['Poner precios', 'Crea reglas y ve paso a paso de dónde sale cada importe.'], reserva: ['Reservar una butaca', 'Dos personas compitiendo por las mismas butacas, del mapa al QR.'], puerta: ['Controlar la entrada', 'Escanea boletos en dos puertas y mira llenarse la sala en vivo.'], reembolsos: ['Cancelar y devolver', 'Cancela una función vendida con el banco fallando a ratos.'], factura: ['Facturar', 'De la venta al e-CF aceptado, también cuando la DGII no responde.'], cuadrante: ['Organizar al personal', 'Cubre los turnos que piden las funciones sin saltarte la ley.'], archivos: ['Pagar por el banco', 'De una lista de pagos al TXT de ancho fijo, con dos firmas.'] };
    x('idx').innerHTML = DEMOS.filter(d => about[d.id]).map(d => `<a href="#${d.id}"><b>${about[d.id][0]}</b><em>${d.tab}</em><span>${about[d.id][1]}</span></a>`).join('');
    const ro = new ResizeObserver(() => i >= 0 && draw(TALES[tale][1][i])); ro.observe(map);
    tell('venta'); go(6); pick('bkg');
  },
});
}
