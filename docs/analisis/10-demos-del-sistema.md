# 10 · Las demos del sistema

Diez demos y un mapa que las une: [`docs/demo/index.html`](../demo/index.html), se abre con doble clic. Todo ocurre dentro de la página. No hay servidor, y el cine, las personas, las cuentas y los formatos son inventados.

> **Para qué sirven.** Para ver y tocar cada parte antes de programarla, y para enseñarla. Son una referencia de aspecto y de comportamiento, **no código para copiar**: la versión real va en React y en .NET.

1. [Qué enseña cada una](#1-qué-enseña-cada-una)
2. [Cómo están hechas](#2-cómo-están-hechas)
3. [Lo que descubrieron](#3-lo-que-descubrieron)
4. [Lo nuevo: el cierre del día](#4-lo-nuevo-el-cierre-del-día)
5. [Qué está comprobado y qué no](#5-qué-está-comprobado-y-qué-no)
6. [Qué no tiene demo](#6-qué-no-tiene-demo)

---

## 1. Qué enseña cada una

| Demo | Qué se prueba | La idea técnica | Reglas |
|---|---|---|---|
| **El sistema** | Cuatro historias que recorren los módulos | Pregunta directa o evento, y qué pasa si algo se cae | [03 §1.4](03-plan-implementacion-dotnet.md) |
| **Salas** | Pintar butacas y publicar otra versión del plano | Lo publicado no cambia: cada función conserva su plano | RN-VEN-006 a 017 |
| **Programación** | Arrastrar funciones hasta que choquen | `EXCLUDE` en PostgreSQL, y dos personas a la vez | RN-SHW-005 a 015 |
| **Tarifas** | Crear reglas y ver de dónde sale cada precio | Gana la regla más concreta; un empate no se publica | RN-PRC-003, 004 y 011 |
| **Reserva** | Dos personas que quieren las mismas butacas | Bloqueo, SignalR y pago tardío | [09](09-demo-visual-y-flujo-de-reserva.md) |
| **Puerta** | Escanear boletos en dos puertas | Un `UPDATE` que solo gana uno | RN-TKT-003 a 008 |
| **Reembolsos** | Cancelar una función vendida con el banco fallando | Reintentos con la misma clave: el dinero sale una vez | RN-PAY-013 a 016 |
| **Cierre** | Cruzar reservas, banco y facturas | Conciliación, día inmutable y ajustes | RN-RPT-001 a 005, RN-PAY-019 y 023 |
| **Factura** | Vender con la DGII caída | Números sin huecos y firma que delata cambios | RN-FIS-001 a 008 |
| **Cuadrante** | Cubrir turnos según las funciones | Dos gerentes y una persona; horas extra y nocturnas | RN-HR-021 a 042 |
| **Archivos TXT** | De una lista de pagos al archivo del banco | Dos firmas, formato como dato y sin pagos dobles | RN-PAG-001 a 008 |

**Se hablan entre sí.** Lo que compras en Reserva aparece en Puerta, Factura, Cierre y Reembolsos. Una función publicada en Programación sale en la cartelera y cambia la gente que pide el Cuadrante. Un precio publicado en Tarifas es el que se cobra.

**Para una entrevista de ERP,** este orden dura unos cinco minutos: comprar dos boletos en **Reserva**, ver la factura en **Factura** con la DGII apagada y encendida, cruzarlo todo en **Cierre** y acabar en **Archivos TXT** intentando pagar dos veces.

---

## 2. Cómo están hechas

Archivos sueltos, sin compilar, en [`docs/demo`](../demo):

| Archivo | Contenido |
|---|---|
| `tokens.css` | Colores, letra y medidas. Se genera desde [`tokens.json`](../identidad/tokens.json) |
| `componentes.css` | Las piezas del [sistema visual](11-identidad-visual.md) |
| `comun.js`, `comun.css` | Salas, mapa de butacas, motor de precios y la vista «por dentro» |
| `centro.js`, `centro.css` | Barra de demos y el estado que comparten (`mundo`) |
| Uno por demo | `salas.js`, `programacion.js`, `tarifas.js`, `reserva-de-butacas.js`, `puerta.js`, `reembolsos.js`, `cierre.js`, `factura.js`, `cuadrante.js`, `archivos.js` |

Cada demo tiene **situaciones** que se ejecutan solas y un panel con los mensajes entre pantalla, API y base de datos. «Ver» abre la petición o el SQL. El SQL resume el del plan; el que vale es el de cada documento.

---

## 3. Lo que descubrieron

Al hacerlas funcionar aparecieron huecos en los análisis. Ya están corregidos donde se indica.

| Hallazgo | Cambio |
|---|---|
| El «día de la semana» de una tarifa era ambiguo pasada la medianoche | Manda el día operativo: RN-PRC-003 |
| Una oferta de miércoles solo para adultos dejaba al adulto mayor pagando más | Aviso al publicar: RN-PRC-021 |
| `PriceList.MissingAdultPrice` no decía cuándo salta | Definido en [03 §4.4](03-plan-implementacion-dotnet.md#44-pricing) |
| «Falla 5 veces» y «5 reintentos» no son lo mismo | Son 6 intentos: 03 §4.6 y F-16 |
| Una función sin ventas no tenía forma de pasar al plano nuevo | `POST /admin/showtimes/{id}/use-current-layout`: 03 §4.3 |
| Medir la gente necesaria cada 5 minutos dejaba franjas sin limpieza | Se mira cada minuto: 07 §5.6 |
| El banco y la taquilla cortan el día a horas distintas | Estado «en tránsito»: RN-PAY-023 |
| Nada decía qué pasa si llega un reembolso mientras se cierra el día | Mismo candado en las dos operaciones: RN-RPT-005 y §4 |

Uno más, de operación: **abrir un pasillo cambia los números** de las butacas de un lado, porque el pasillo no gasta número (RN-VEN-017). Hay que cambiar también las placas de la sala, y no hacerlo hasta que terminen las funciones vendidas con el plano anterior.

---

## 4. Lo nuevo: el cierre del día

El plan ya tenía los reportes (F2-04) y la conciliación (F2-07), pero sin diseño. Este es. **No entra en la primera versión** ni cambia sus horas.

**Dos cuentas distintas, y conviene no mezclarlas:**

| | Taquilla | Banco |
|---|---|---|
| Va por | Día de la **función** (`BusinessDate`) | Día del **cobro** |
| Quién la lleva | `Reporting` | `Payments` |
| Una entrada comprada el lunes para el sábado | Cuenta el sábado | Cuenta el lunes |

La demo lo simplifica: allí todo se compra el mismo día de la función. Con venta anticipada, el reporte necesita una línea más: «cobrado hoy para otros días».

```sql
-- se llena con BookingConfirmedV1 y BookingRefundedV1: Reporting no lee tablas de otros módulos
CREATE TABLE reporting.sales (
    booking_id uuid PRIMARY KEY, cinema_id uuid NOT NULL, business_date date NOT NULL, movie_id uuid NOT NULL,
    showtime_id uuid NOT NULL, tickets int NOT NULL CHECK (tickets > 0),
    gross numeric(12,2) NOT NULL, tax numeric(12,2) NOT NULL, refunded numeric(12,2) NOT NULL DEFAULT 0,
    CHECK (refunded BETWEEN 0 AND gross)
);
CREATE TABLE reporting.daily_closings (
    cinema_id uuid NOT NULL, business_date date NOT NULL, net numeric(12,2) NOT NULL,
    content text NOT NULL, sha256 char(64) NOT NULL,      -- text y no jsonb: jsonb reordena y cambiaría la huella
    closed_by uuid NOT NULL, closed_at_utc timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (cinema_id, business_date)
);
CREATE TABLE reporting.adjustments (
    refund_id uuid PRIMARY KEY,                           -- el evento puede llegar dos veces
    cinema_id uuid NOT NULL, business_date date NOT NULL, original_date date NOT NULL,
    booking_id uuid NOT NULL REFERENCES reporting.sales, amount numeric(12,2) NOT NULL CHECK (amount < 0),
    CHECK (business_date > original_date),
    FOREIGN KEY (cinema_id, original_date) REFERENCES reporting.daily_closings
);
CREATE TABLE payments.settlement_lines (                  -- lo que trae el reporte del banco
    reference varchar(64) NOT NULL, settled_on date NOT NULL, amount numeric(12,2) NOT NULL,
    PRIMARY KEY (reference, settled_on)
);
```

**Cruzar** es un `FULL JOIN` por referencia. Con un `LEFT JOIN` no saldrían los cobros que solo tiene el banco, que son los más graves: alguien pagó y no tiene entrada.

**Cerrar y reembolsar toman el mismo candado,** `pg_advisory_xact_lock` por cine y día. El reembolso mira después si el día está cerrado: si no, resta en `sales`; si sí, crea un ajuste. Probado en PostgreSQL 16 con 300 días y las dos operaciones cruzándose, tres veces:

| | Días cuyo cierre no coincide con sus ventas |
|---|---|
| Sin candado | 109, 55 y 6 |
| Con candado | 0, 0 y 0 |

Los tres permisos son nuevos y van al rol `Finance`; `CinemaManager` lee los reportes de su complejo.

| Método y ruta | Permiso | Errores propios |
|---|---|---|
| `GET /admin/cinemas/{cinemaId}/business-days/{date}` | `reports.read` | |
| `POST /admin/cinemas/{cinemaId}/business-days/{date}/close` | `reports.close` | `409 BusinessDay.HasDifferences` con `references[]`, `409 BusinessDay.AlreadyClosed` |
| `GET /admin/reconciliations?date=` | `payments.reconcile` | |
| `POST /admin/reconciliations/{id}/in-transit` | `payments.reconcile` | `409 Reconciliation.AlreadyResolved` |

---

## 5. Qué está comprobado y qué no

**Comprobado en Chromium,** a 390, 720 y 1.280 píxeles de ancho, sin errores ni desplazamiento lateral:

| Demo | Prueba |
|---|---|
| Todas | Cada situación termina, y lo hecho en una llega a las demás |
| Salas | 40 ediciones al azar: solo se publica un plano válido, y la versión anterior no cambia |
| Programación | 4.000 horas al azar iguales a contar minuto a minuto |
| Tarifas | 840 combinaciones y 400 tarifarios al azar; el ejemplo de 01, Anexo B, al centavo |
| Reserva | 600 intentos a la vez y ninguna butaca con dos dueños |
| Reembolsos | 24 cancelaciones con caídas: sale del banco lo que se devuelve, ni más ni menos |
| Cierre | Reservas, banco y facturas cuadran; 12 devoluciones posteriores no cambian el día cerrado |
| Factura | 89 comprobantes con cortes y repeticiones: sin huecos ni duplicados, y un carácter cambiado rompe la firma |
| Cuadrante | 1.500 semanas al azar iguales a contar minuto a minuto; ningún turno guardado incumple una regla |
| Archivos TXT | 3.000 importes exactos al centavo; dos descargas dan los mismos bytes |

**Sin comprobar:**

- **Las normas dominicanas.** ITBIS, comprobantes electrónicos y horas extra salen de [08](08-republica-dominicana-y-erp.md), que tampoco pudo abrir las páginas oficiales.
- **El XML y los TXT.** El XML está simplificado, y los formatos de banco y de aporte son inventados.
- **Los topes de 10 horas al día y 48 a la semana, y las 10 horas entre turnos.** Son valores de ejemplo.
- **Un lector de pantalla real.** Se probó el teclado, no la lectura en voz alta.

---

## 6. Qué no tiene demo

Se quedan fuera porque una demo no enseñaría nada que no se vea mejor en el código o en un documento:

| Parte | Por qué |
|---|---|
| Películas | Es un formulario corriente. Su regla interesante, el cambio de duración, está en Programación |
| Usuarios e inicio de sesión | Lo resuelve Keycloak |
| Correos | Se ven en el mapa: la historia «Se cae el correo» |
| Nómina con salarios | Fuera del alcance ([08 §1](08-republica-dominicana-y-erp.md#1-respuesta-corta)). El TXT solo lleva importes que ya vienen calculados |
| Despliegue y observabilidad | No tienen pantalla propia |
