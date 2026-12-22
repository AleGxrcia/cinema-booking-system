# 09 · Demo visual y flujo de reserva

> **Para qué sirve:** ver cómo quedará la compra de entradas antes de programarla, y seguir una butaca desde que se toca en el navegador hasta que queda guardada.
> **La demo:** [`docs/demo/index.html`](../demo/index.html). Ábrela con doble clic; no hay que instalar nada. Necesita internet solo para la letra y para dibujar el QR.
> **Fuente de verdad:** reglas en [01](01-dominio-y-reglas-de-negocio.md), tablas y API en [03](03-plan-implementacion-dotnet.md), pantallas en [05](05-frontend-react.md). Este documento añade lo que faltaba: el aspecto, cómo pasar una sala real a datos y el recorrido completo en un solo sitio.

## Índice

1. [Qué hay en la demo](#1-qué-hay-en-la-demo)
2. [De las fotos al diseño](#2-de-las-fotos-al-diseño)
3. [Lenguaje visual](#3-lenguaje-visual)
4. [Una sala es un texto](#4-una-sala-es-un-texto)
5. [El recorrido completo](#5-el-recorrido-completo)
6. [Cuando algo sale mal](#6-cuando-algo-sale-mal)
7. [Cómo construirlo](#7-cómo-construirlo)
8. [Qué cambió en los otros documentos](#8-qué-cambió-en-los-otros-documentos)
9. [Qué está comprobado](#9-qué-está-comprobado)

---

## 1. Qué hay en la demo

| Zona | Qué enseña |
|---|---|
| **Tú** y **Otra persona** | La app de compra completa, dos veces y a la vez: cartelera, butacas, boletos, banco y boleto con QR |
| **Personal del cine** | La misma sala con lo que el público no ve: apartada, vendida o bloqueada. Tocar una butaca libre la bloquea |
| **Por dentro** | Cada mensaje entre navegador, API, PostgreSQL y banco, con su petición o su SQL, y la tabla `seat_allocations` en vivo |
| **Seis situaciones** | Compra completa, otra persona se adelanta, los dos a la vez, se acaba el tiempo, el banco rechaza y el pago llega tarde |
| **Constructor de salas** | Editas un texto y la sala cambia, con las reglas que aplicará el servidor |

Es una de las diez demos del sistema. Las demás, y lo que enseñaron, están en [10](10-demos-del-sistema.md).

No hay servidor. Lo que responde es una simulación de unas 200 líneas en [`reserva-de-butacas.js`](../demo/reserva-de-butacas.js), escrita con las reglas de 03 §4.5. **Es una referencia de aspecto y de comportamiento, no código para copiar al proyecto:** la versión real va en React y en .NET.

---

## 2. De las fotos al diseño

Las dos capturas de AMC que sirvieron de referencia están reproducidas como **Sala 1** (240 plazas) y **Sala 2** (59). Se copia la distribución y la idea, no la marca: los iconos, los colores exactos y el nombre del cine son propios.

| Lo que hace la referencia | Qué hacemos | Por qué |
|---|---|---|
| Fondo casi negro y butacas de un color por tipo de sala | Igual: dorado, índigo, turquesa o ciruela | Se reconoce la sala sin leer |
| Elegida en rojo, ocupada hueca y sin número | Igual, y la elegida lleva además una marca | No depender solo del color (WCAG 1.4.1) |
| Sala entera en pantalla, con butacas mucho menores que un dedo | Sala entera, pero **el primer toque acerca** y el segundo elige | Por debajo de 24 px es fácil tocar la de al lado (WCAG 2.5.8) |
| Números ilegibles en la vista general | Se ocultan y aparecen las **letras de fila** en el borde | Orientan mejor que un número de 5 px |
| Botón para ampliar arriba a la derecha | Igual | Es la alternativa al gesto |
| Leyenda abajo, con tipo de butaca y estados | Igual | Siempre visible, sin estorbar |
| Letras sin I ni O, y números de derecha a izquierda | Se admite en los datos | Son salas reales: el programa no puede suponer otra cosa |

---

## 3. Lenguaje visual

**Un solo tema, oscuro.** Es la imagen de un cine y evita mantener dos versiones. Cambia lo que decía 05 §6.2, que dejaba el oscuro para después.

```css
@theme {
  --color-bg: #0c0b0a;      --color-panel: #171513;   --color-raise: #221f1c;
  --color-ink: #f6f2ec;     --color-soft: #b4aca2;    --color-line: #36312c;
  --color-action: #e3203b;  /* elegida y comprar: nada más usa este rojo */
  --font-sans: "Figtree Variable", system-ui, sans-serif;
}

/* Cada sala trae sus colores: --f relleno, --e borde, --g1 y --g2 fondo */
.room-brass  { --f: #87672e; --e: #dcb95f; --g1: #262320; --g2: #080706; }
.room-indigo { --f: #3d419c; --e: #979cf8; --g1: #15153a; --g2: #05050d; }
.room-teal   { --f: #1b676d; --e: #79d3d6; --g1: #0d2629; --g2: #030808; }
.room-plum   { --f: #6e3f76; --e: #dba4e4; --g1: #26142a; --g2: #080409; }
```

El número blanco sobre la butaca tiene un contraste de entre 4,6 y 8,6 en todos los colores, por encima del mínimo de 4,5.

**Estados de una butaca**

| Estado | Relleno | Borde | Además | Quién lo ve |
|---|---|---|---|---|
| Libre | Color de la sala | Claro | Número | Todos |
| Elegida | Rojo | Rosa claro | Marca en la esquina | Quien compra |
| Ocupada | Ninguno | Gris | Sin número | Quien compra |
| Preferente | Color de la sala, aclarado | Claro | Aparece en la leyenda y en su nombre accesible | Todos |
| Silla de ruedas | Círculo del color de la sala | Claro | Icono | Todos |
| Acompañante | Igual que una libre | Claro | Icono con un «+» | Todos |
| Apartada | Ninguno | Ámbar a trazos | — | Personal |
| Vendida | Gris | Gris claro | — | Personal |
| Bloqueada | Ninguno | Gris | Tachada | Personal |

**Medidas:** en la vista general, la butaca ocupa lo que quepa. Ampliada, 40 px. Los botones miden 44 px o más y el texto no baja de 13 px, salvo los rótulos dentro del plano.

---

## 4. Una sala es un texto

Pintar 240 butacas con el ratón es lento y se presta a errores. Con un texto, copiar una sala real lleva unos minutos, se puede revisar en un *pull request* y sirve para los datos de ejemplo.

```text
A SSSS.SSSSSSSSS.SSSS
B SSSS.SSSSSSSSS.SSS.
…
G .SCW.SSSSSSSSS.SSSS
H SS...SSSSSSSSS.SSSS
…
Q ......CW..CWWC.SSS.
R ...............WCS.
```

| Letra | `seat_type` | | Letra | `seat_type` |
|---|---|---|---|---|
| `S` | `Standard` | | `W` | `WheelchairSpace` |
| `P` | `Preferred` | | `C` | `Companion` |
| `V` | `Vip` (reclinable) | | `.` | Hueco: no crea fila en la tabla |

### 4.1 Reglas al leerlo

1. **El número sale de la columna, no de contar.** En la fila B falta la primera butaca, y aun así las otras tres son B4, B3 y B2. Si se contaran, B2 pasaría a ser B1 y no coincidiría con el rótulo de la sala.
2. **Un pasillo es una columna vacía en todas las filas.** No gasta número. Un hueco suelto, sí.
3. **La numeración puede ir desde la derecha.** Las dos salas de referencia lo hacen.
4. **Cada silla de ruedas se empareja con el acompañante libre de al lado**: primero mira a la izquierda y luego a la derecha. Si no hay, no se puede publicar (RN-VEN-010).
5. **Un acompañante puede quedar sin pareja.** En la Sala 2 sobra uno, F9. Se vende como una butaca normal.
6. **Las butacas «de dos en dos» no son columnas.** En la Sala 2 los huecos entre parejas son más estrechos que una butaca, y la fila F no los sigue. La cuadrícula es uniforme y solo se acercan al dibujarlas: por eso existe `seat_spacing`.

| Sala | Plazas | Filas × columnas | Sillas de ruedas | Numeración | `seat_spacing` | `seat_style` |
|---|---:|---|---:|---|---|---|
| 1 · primera captura | 240 | 16 × 19 (2 pasillos) | 5 | Desde la derecha | `Even` | `Rocker` |
| 2 · segunda captura | 59 | 6 × 10 | 4 | Desde la derecha | `Pairs` | `Recliner` |
| 3 · gran formato, inventada | 246 | 12 × 24 (2 pasillos) | 4 | Desde la izquierda | `Even` | `Rocker` |
| 4 · VIP, inventada | 24 | 4 × 8 (2 pasillos) | 2 | Desde la izquierda | `Even` | `Recliner` |

Los textos completos están en `ROOMS`, en [`comun.js`](../demo/comun.js).

### 4.2 El lector, en C#

Va en `Cinemas.Domain`, sin dependencias. Ejecutado con .NET 10: da el mismo resultado que la demo en las cuatro salas y en siete casos límite.

```csharp
public enum SeatNumbering { LeftToRight, RightToLeft }
public enum SeatType { Standard, Preferred, Vip, WheelchairSpace, Companion }
public sealed record PlanSeat(string RowLabel, int Number, int GridX, int GridY, SeatType Type, (int X, int Y)? Pair = null)
{
    public string Label => $"{RowLabel}{Number}";
}
public sealed record PlanError(string Code, int? Line = null, string? Seat = null);
public sealed record ParsedPlan(IReadOnlyList<PlanSeat> Seats, IReadOnlyList<PlanError> Errors);

public static partial class SeatPlan
{
    [GeneratedRegex(@"^\s*([A-Z]{1,3})\s+([SPVWC.]+)\s*$")]
    private static partial Regex RowPattern();

    public static ParsedPlan Parse(string text, SeatNumbering numbering)
    {
        var errors = new List<PlanError>();
        var rows = new List<(string Label, string Cells)>();
        foreach (var (index, raw) in text.Split('\n').Index())
        {
            if (string.IsNullOrWhiteSpace(raw)) continue;
            var match = RowPattern().Match(raw.ToUpperInvariant());
            if (!match.Success) { errors.Add(new("SeatLayout.InvalidPlan", index + 1)); continue; }
            var label = match.Groups[1].Value;
            if (rows.Any(r => r.Label == label)) { errors.Add(new("SeatLayout.DuplicateSeat", index + 1)); continue; }
            rows.Add((label, match.Groups[2].Value));
        }

        // Un pasillo es una columna sin butacas en ninguna fila. No gasta número; un hueco suelto, sí.
        var columns = rows.Count == 0 ? 0 : rows.Max(r => r.Cells.Length);
        var order = Enumerable.Range(0, columns);
        if (numbering == SeatNumbering.RightToLeft) order = order.Reverse();
        var numbers = new Dictionary<int, int>();
        foreach (var x in order.Where(x => rows.Any(r => x < r.Cells.Length && r.Cells[x] != '.')))
            numbers[x] = numbers.Count + 1;

        var seats = new List<PlanSeat>();
        for (var y = 0; y < rows.Count; y++)
            for (var x = 0; x < rows[y].Cells.Length; x++)
                if (rows[y].Cells[x] != '.')
                    seats.Add(new(rows[y].Label, numbers[x], x, y, TypeOf(rows[y].Cells[x])));

        PairCompanions(seats, errors);
        if (seats.Count == 0) errors.Add(new("SeatLayout.Empty"));
        return new(seats, errors);
    }

    private static void PairCompanions(List<PlanSeat> seats, List<PlanError> errors)
    {
        var at = seats.Index().ToDictionary(s => (s.Item.GridX, s.Item.GridY), s => s.Index);
        foreach (var (i, space) in seats.Index().Where(s => s.Item.Type == SeatType.WheelchairSpace).ToList())
        {
            var companion = new[] { space.GridX - 1, space.GridX + 1 }
                .Select(x => at.GetValueOrDefault((x, space.GridY), -1))
                .FirstOrDefault(j => j >= 0 && seats[j] is { Type: SeatType.Companion, Pair: null }, -1);
            if (companion < 0) { errors.Add(new("SeatLayout.WheelchairWithoutCompanion", Seat: space.Label)); continue; }
            seats[i] = space with { Pair = (seats[companion].GridX, space.GridY) };
            seats[companion] = seats[companion] with { Pair = (space.GridX, space.GridY) };
        }
    }

    private static SeatType TypeOf(char c) => c switch
    {
        'S' => SeatType.Standard, 'P' => SeatType.Preferred, 'V' => SeatType.Vip,
        'W' => SeatType.WheelchairSpace, 'C' => SeatType.Companion,
        _ => throw new ArgumentOutOfRangeException(nameof(c)),
    };
}
```

El servidor asigna un `uuid` a cada butaca al crear el borrador. En la demo, el identificador es el propio rótulo para que se lea mejor.

### 4.3 Qué cambia en la API y en las tablas

```sql
ALTER TABLE cinemas.seat_layouts
  ADD seat_style   text NOT NULL DEFAULT 'Rocker' CHECK (seat_style   IN ('Rocker','Recliner')),
  ADD seat_spacing text NOT NULL DEFAULT 'Even'   CHECK (seat_spacing IN ('Even','Pairs'));
```

Ya están en el DDL de 03 §4.2; se muestran aparte solo para ver la diferencia. `POST /admin/auditoriums/{auditoriumId}/layouts` recibe ahora `{plan, numbering, seatStyle, seatSpacing}` en lugar de `{rows, seatsPerRow, aisleAfter[]}`, que no podía describir ninguna de las dos salas de referencia.

---

## 5. El recorrido completo

```mermaid
sequenceDiagram
    autonumber
    actor U as Tú
    actor O as Otra persona
    participant API as API .NET
    participant DB as PostgreSQL
    participant B as Banco
    U->>API: GET /showtimes/{id}/seat-map
    API-->>U: plano + estado, versión 41
    U->>API: JoinShowtime (SignalR)
    Note over U: Marca G8 y G9. Es local: no viaja nada.
    U->>API: POST /bookings [G8, G9] + Idempotency-Key
    API->>DB: BEGIN, candado de la función
    API->>DB: INSERT … ON CONFLICT DO NOTHING
    DB-->>API: 2 de 2
    API->>DB: reserva «Held», versión 42, COMMIT
    API-->>U: 201, vence en 8 minutos
    API-->>O: SeatsChanged v42
    U->>API: PUT /bookings/{id}/ticket-types
    API-->>U: 200, precio congelado
    U->>API: POST /bookings/{id}/checkout (sin importe)
    API->>DB: «PaymentPending», plazo ampliado una vez
    API->>B: crea el cobro
    B-->>U: página de pago
    U->>B: paga
    B->>API: aviso firmado: aprobado
    API->>DB: «Sold», «Confirmed», boletos, COMMIT
    API-->>U: BookingStatusChanged
    U->>API: GET /bookings/{id}
    API-->>U: boletos con QR
```

| Paso | Navegador | API | Se guarda | Detalle | Sprint |
|---|---|---|---|---|---|
| Abrir la sala | Pide el mapa y se apunta a los avisos | Une el plano, que no cambia, con el estado | Nada | [05 §3.1](05-frontend-react.md#31-modelo-de-datos), [03 §4.5.7](03-plan-implementacion-dotnet.md#457-tiempo-real-eventos-tareas-y-configuración) | S9, S10 |
| Marcar | Pinta en rojo | No se entera | Nada | [05 §3.3](05-frontend-react.md#33-estados-visibles) | F5 |
| Continuar | Envía todas juntas, con una clave por intención | Candado, intento y todo o nada | Filas `Held` y la reserva | [03 §4.5.3](03-plan-implementacion-dotnet.md#453-el-hold-paso-a-paso) | S8 |
| Boletos | Contador con la hora del servidor | Calcula precio e ITBIS | Tipo y precio por línea | [05 §3.8](05-frontend-react.md#38-contador-del-bloqueo) | S9 |
| Pagar | Va a la página del banco | Amplía el plazo una vez y crea el cobro | `PaymentPending` | [05 §4.4](05-frontend-react.md#44-idempotencia-bloqueo-y-pago) | S10 |
| Respuesta del banco | Espera el aviso y, si no llega, pregunta | Comprueba la firma y confirma | `Sold` y los boletos | [03 §4.5.5](03-plan-implementacion-dotnet.md#455-endpoints-del-cliente) | S11 |
| Entrar | Muestra el QR | Lo marca como usado una vez | `CheckedIn` | [03 §4.5.6](03-plan-implementacion-dotnet.md#456-endpoints-de-personal) | S13 |

**Las tres ideas que hay que saber explicar en una entrevista:**

1. **El navegador elige, pero no aparta.** Dibujar «es tuya» antes de que responda el servidor obliga a quitarla después.
2. **La base de datos decide.** La clave primaria es función más butaca, así que dos dueños son imposibles aunque falle el resto del código.
3. **SignalR avisa, pero no decide.** El aviso sale después del `COMMIT`. Si se pierde, el salto en `version` lo delata y el navegador vuelve a pedir el mapa.

---

## 6. Cuando algo sale mal

| Situación | Qué ve quien compra | Qué hace el sistema | Regla |
|---|---|---|---|
| Otra persona se adelanta | «J9 acaba de ocuparse». Conserva el resto | Aviso de SignalR; se quita solo esa butaca | RN-RES-028 |
| Los dos pulsan a la vez | Uno pasa a boletos; el otro recibe un aviso y sigue con las demás | El segundo espera el candado, consigue 1 de 2, deshace todo y responde `409` con `takenSeatIds` | RN-RES-002, 003 |
| Se acaban los 8 minutos | «Se acabó el tiempo. No se te cobró nada» | La fila vencida deja de contar y se borra en el siguiente intento, sin esperar a ninguna tarea | RN-RES-004 |
| El banco rechaza | Vuelve a sus boletos: «te quedan 2 intentos» | La reserva vuelve a `Held` con el mismo plazo | RN-RES-020 |
| El pago llega tarde y las butacas siguen libres | Sus boletos, como si nada | Las recupera y confirma | RN-RES-019 |
| El pago llega tarde y ya tienen dueño | «Te devolvemos el dinero» | `ConfirmationFailed` y reembolso del 100 % | RN-RES-019, RN-PAY-012 |
| Elige un acompañante sin su silla | «G15 es para acompañar a G14» | Si la petición llegara, `422` | RN-RES-012 |
| Elige un acompañante cuya silla **ya está ocupada** | «¿Acompañas a quien va en F7?» | Se permite con declaración | RN-RES-012 |

La última fila faltaba en el análisis y se ve en la segunda captura: las cuatro sillas de ruedas están ocupadas y sus acompañantes, libres. Con la regla anterior, esas butacas no se podrían vender a nadie.

---

## 7. Cómo construirlo

| En la demo | En el proyecto |
|---|---|
| `parsePlan` | `SeatPlan` en `Cinemas.Domain` (§4.2), y la misma función en TypeScript para la vista previa del editor |
| `SeatMap` | `packages/seat-map`: un solo componente para la web, el personal y el editor |
| `Client` | Rutas de `apps/web` con TanStack Query; una pantalla por ruta (05 §4.1) |
| `staff` | Pantalla de bloqueo de butacas en `apps/backoffice` (F8) |
| `server` | Módulo `Bookings` de .NET. Mientras no exista, *mocks* con MSW que respondan igual |
| `trace` | No va al producto. En su lugar, las trazas de OpenTelemetry de 06 |

**Orden recomendado:**

1. **S3 / F2:** `SeatPlan`, las cuatro salas como datos de ejemplo y `packages/seat-map` en modo editor.
2. **S8 y S9 / F5:** el bloqueo en la base de datos y el mapa contra la API real, con consulta cada 15 segundos.
3. **S10:** SignalR encima.
4. **S10 y S11 / F6:** boletos, banco simulado y QR.

**No cambia las horas del plan.** `SeatPlan` sustituye al generador de rejilla de CIN-04, el tema oscuro sustituye al claro en F0 y el componente ya estaba en F2 y F5.

---

## 8. Qué cambió en los otros documentos

| Documento | Cambio |
|---|---|
| 01 | RN-RES-012 aclara el acompañante con la silla ya ocupada y el que no tiene pareja. Regla nueva RN-VEN-017, sobre la numeración |
| 03 | `seat_style` y `seat_spacing` en `seat_layouts` y en `layout_snapshots`; el alta de un layout recibe el plano en texto; error `SeatLayout.InvalidPlan`; CIN-04 |
| 05 | Tema oscuro desde el principio, `seatStyle` y `seatSpacing` en `SeatMapSnapshot`, el primer toque acerca, y la butaca ocupada va hueca en vez de con un aspa |

---

## 9. Qué está comprobado

**Ejecutado:**

- La Sala 1 y la Sala 2 se transcribieron a ojo desde las capturas, y se comprobó que el resultado coincide con ese recuento: plazas por fila, huecos y parejas de accesibilidad.
- Las seis situaciones guiadas terminan en la pantalla esperada. 26 comprobaciones de reglas, teclado y errores, sin fallos, en Chromium.
- 600 intentos de bloqueo entremezclados contra la simulación: ninguna butaca con dos dueños. **Esto prueba la demo, no PostgreSQL**; la prueba real con dos sesiones está en 02 §9.1.
- `SeatPlan` en .NET 10, frente a la demo: 11 de 11 casos iguales.
- Las cuatro salas, cargadas en las tablas de 03 con las columnas nuevas, en PostgreSQL 16. Una posición repetida, un rótulo repetido y un valor desconocido se rechazan.
- La página se adapta a 390, 720 y 1280 px, sin desplazamiento lateral.

**Sin comprobar:**

- En un teléfono de verdad y con lectores de pantalla.
- El rendimiento con 500 butacas en un Android de gama media (05 §3.2).
- Los precios, las películas, el cine y las salas 3 y 4 son de ejemplo.
