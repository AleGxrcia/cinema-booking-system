# 08 · República Dominicana y perfil ERP

> **Fecha:** 2026-12-22. Recoge dos respuestas del dueño del proyecto: el cine opera en **República Dominicana** y le interesan **ofertas de ERP**.
> **Manda en:** datos del país, factura electrónica, archivos TXT y orden de las ampliaciones. Las reglas de personal siguen en [07](07-rrhh-y-nomina.md).

⚠️ **De dónde salen los datos del país.** De búsquedas hechas el 2026-12-22. La red de este entorno no permite abrir las webs de la DGII, la TSS ni los bancos, así que **no he leído los documentos originales**, solo lo que el buscador citaba de ellos. Cada dato dice cuánto fiarse. Antes de programarlo se abre la fuente, y antes de usarlo en un negocio real lo revisa un contador o un abogado laboral.

## Índice

1. [Respuesta corta](#1-respuesta-corta)
2. [Lo que fija el país](#2-lo-que-fija-el-país)
3. [Pasarela de pago](#3-pasarela-de-pago)
4. [Factura electrónica (e-CF)](#4-factura-electrónica-e-cf)
5. [Cuadrante de personal con las reglas de RD](#5-cuadrante-de-personal-con-las-reglas-de-rd)
6. [Archivos TXT: pago de nómina y TSS](#6-archivos-txt-pago-de-nómina-y-tss)
7. [Por qué no el RRHH completo, aun buscando ERP](#7-por-qué-no-el-rrhh-completo-aun-buscando-erp)
8. [Qué hay que confirmar y con quién](#8-qué-hay-que-confirmar-y-con-quién)
9. [Qué se ha probado](#9-qué-se-ha-probado)
10. [Fuentes](#10-fuentes)

---

## 1. Respuesta corta

**El plan hasta la fase D no cambia.** Cambian la moneda, la zona horaria y los ejemplos, que ya están puestos al día. Después del final «Portafolio», el orden pensado para ERP es este:

| Orden | Qué | Horas | Semanas | Si empieza a mediados de marzo de 2028, termina hacia |
|---|---|---:|---:|---|
| **1** | **Factura electrónica (e-CF)** de cada compra | 67 | ≈ 4 | mediados de abril |
| **2** | **Cuadrante de personal** con las reglas de RD | 132 | ≈ 8 | principios de junio |
| **3** | **Archivos TXT**: pago de nómina por banco y reporte a la TSS | 38 | ≈ 2 | finales de junio |
| | **Las tres** | **237** | ≈ 15 | |

- **El e-CF va primero** porque es obligatorio por ley, lo necesita cualquier sistema que facture en el país y sale directamente de la venta de entradas. No depende de RRHH.
- **El cuadrante es lo que pediste**, y sigue siendo la pieza más propia de un cine.
- **El TXT no necesita construir la nómina.** Recibe los importes ya calculados y genera el archivo.
- Las tres son independientes. Se puede cambiar el orden o parar después de cualquiera.
- **Si buscas trabajo antes**, el e-CF se puede adelantar al final de la fase C: solo necesita compras confirmadas. La nota de crédito esperaría a los reembolsos de la fase D.

## 2. Lo que fija el país

| Tema | Valor | Fiabilidad | Dónde se configura |
|---|---|---|---|
| Moneda | Peso dominicano, `DOP`, 2 decimales. En pantalla, `RD$580.00` | ✅ Probado en Node y .NET | `cinemas.currency` |
| Zona horaria | `America/Santo_Domingo`, UTC−4 todo el año, sin cambio de hora | ✅ Probado en .NET | `cinemas.time_zone_id` |
| Idioma | `es-DO` | ✅ Probado en Node | `{DefaultLocale}` |
| ITBIS | Tasa general del 18 % | Alta: lo dice la DGII | `TaxPolicy` de Pricing |
| **ITBIS en la entrada de cine** | **Se supone que sí** | **Media.** La DGII exime teatro, ballet, música y espectáculos artísticos, y dice que lo que no está en su lista se grava. No nombra el cine | Igual |
| Otro impuesto a espectáculos | Existe una ley de impuestos a espectáculos públicos (Ley 1646). No sé si alcanza al cine | **Sin confirmar** | Una segunda `TaxPolicy`, si hace falta |
| Factura electrónica | Obligatoria: Ley 32-23 y Decreto 587-24 | Alta | §4 |
| Festivos | Cambian de día según la Ley 139-97. El Ministerio de Trabajo publica el calendario de cada año | Alta | `hr.labor_holidays` y, en F2, Pricing. **Se cargan por año, no se calculan** |
| Datos personales | Ley 172-13 | Alta que aplica; no leí los artículos | 06 §6.8 |
| Clasificación por edades | No encontré las categorías oficiales | **Sin confirmar** | Catálogo de ejemplo, marcado (01 Anexo A) |

**Un centavo que importa.** Con impuestos incluidos, una compra de 580.00 DOP da 88.48 de ITBIS sumando las líneas y 88.47 calculado sobre el total. Manda la suma de las líneas, porque la factura lleva el detalle (01 Anexo B). Si se hace al revés, la factura no cuadra.

## 3. Pasarela de pago

| Momento | Qué se usa | Por qué |
|---|---|---|
| Hasta la fase D | Pasarela simulada | Sin contratos, y permite probar rechazos, retrasos y avisos repetidos |
| Fase E, para enseñar | Stripe en modo de prueba | Documentación abierta. **No encontré que Stripe admita comercios de RD** para cobrar de verdad |
| Cobro real | **AZUL**, primera candidata | Tiene página de pago propia y servicios web, con documentación pública. Hace falta estar afiliado como comercio |

De CardNET no encontré documentación pública. Antes de elegir se hacen las cinco preguntas de [06 §2.4](06-herramientas-devops-calidad-seguridad.md#24-pasarela-de-pago), sobre todo dos: si **avisa al servidor** o solo devuelve al cliente a la web, y si **permite consultar un pago por tu referencia**. El plan depende de la segunda (RN-PAY-005). El cambio queda dentro de un adaptador de `IPaymentGateway`.

## 4. Factura electrónica (e-CF)

### 4.1 Qué se sabe

| Dato | Valor | Fiabilidad |
|---|---|---|
| Qué es | Un XML firmado con certificado digital que se envía a la DGII | Alta |
| Número (e-NCF) | 13 caracteres: `E`, dos dígitos de tipo y diez de secuencia | Alta |
| Tipos que usa un cine | **32** factura de consumo · **34** nota de crédito · 31 crédito fiscal, si una empresa da su RNC | Alta |
| Factura de consumo de menos de RD$250,000 | A la DGII va un **resumen** (RFCE), no la factura entera. Es el caso de todas las entradas | Alta |
| Autenticación | Se pide una semilla, se firma y se cambia por un token (JWT) que dura una hora | Alta |
| Respuesta | Recibir un e-CF devuelve un `TrackId`; con él se consulta si fue aceptado, aceptado con observaciones o rechazado | Alta |
| Ambientes | `TesteCF` para pruebas, `CerteCF` para certificarse y producción | Alta |
| Código de seguridad | Los seis primeros caracteres de la firma, junto al QR | Media: fuentes de terceros |
| Libros de ventas | Quien factura solo con e-CF no envía los formatos 607 y 608 | Media: infografía de la DGII |
| Desde cuándo obliga | Grandes y medianos: ya. Pequeños, micro y no clasificados: el plazo venció el 15 de noviembre de 2026, sin multas por ahora; la DGII dará nuevas fechas en el primer trimestre de 2027 | Media: prensa |

Por eso **no** se hace el TXT del 607: con e-CF deja de hacer falta.

### 4.2 Diseño

Módulo nuevo, `Fiscal`, con los cuatro proyectos de siempre y esquema `fiscal`. Consume eventos, así que **vender una entrada nunca espera a la DGII**.

```mermaid
sequenceDiagram
    participant B as Bookings
    participant F as Fiscal
    participant D as DGII (o simulador)
    B->>F: BookingConfirmedV1
    F->>B: GetBookingForInvoiceAsync (líneas e ITBIS)
    F->>F: Asigna e-NCF, crea el XML, firma y guarda
    F->>D: Envía el resumen (RFCE)
    D-->>F: Aceptado, con observaciones o rechazado
    Note over F: Si la DGII no responde, reintenta con el mismo e-NCF
```

| Regla | Detalle |
|---|---|
| RN-FIS-001 | Una reserva confirmada genera una sola factura, y un reembolso emitido, una sola nota de crédito, aunque el evento llegue repetido |
| RN-FIS-002 | Los e-NCF salen de un rango autorizado, en orden y sin huecos. Número y factura se guardan en la misma transacción |
| RN-FIS-003 | El XML firmado no se modifica nunca. Una corrección es otra nota |
| RN-FIS-004 | Los importes salen del `PriceQuote` de la reserva, línea por línea. No se recalculan |
| RN-FIS-005 | La nota de crédito indica el e-NCF que corrige. En una cancelación del cliente no incluye el cargo por servicio (RN-PAY-016) |
| RN-FIS-006 | Un reintento reenvía el **mismo** documento. Nunca crea otro número |
| RN-FIS-007 | Un rechazo no afecta al boleto: el cliente entra igual, y el equipo recibe una alerta |
| RN-FIS-008 | Se avisa cuando queda menos del 10 % del rango o faltan 30 días para que venza. Sin números no se factura, pero se sigue vendiendo y las facturas esperan |
| RN-FIS-009 | La clave del certificado no está en el repositorio ni en la base de datos (06 §6) |

```sql
CREATE TABLE fiscal.sequences (
    id uuid PRIMARY KEY, kind smallint NOT NULL CHECK (kind IN (31,32,33,34)),
    next_number bigint NOT NULL CHECK (next_number >= 1), last_number bigint NOT NULL CHECK (last_number <= 9999999999),
    expires_on date NOT NULL, status text NOT NULL CHECK (status IN ('Active','Exhausted','Retired')),
    CHECK (next_number <= last_number + 1)
);
CREATE UNIQUE INDEX ux_sequences_one_active ON fiscal.sequences (kind) WHERE status = 'Active';
CREATE TABLE fiscal.documents (
    id uuid PRIMARY KEY, kind smallint NOT NULL, encf char(13) NOT NULL UNIQUE,
    source_id uuid NOT NULL,                                          -- reserva o reembolso
    modifies_encf char(13) REFERENCES fiscal.documents (encf),        -- solo en notas de crédito
    taxable numeric(12,2) NOT NULL, tax numeric(12,2) NOT NULL, total numeric(12,2) NOT NULL,
    status text NOT NULL CHECK (status IN ('Signed','Sent','Accepted','AcceptedConditionally','Rejected')),
    signed_xml text NOT NULL, security_code char(6) NOT NULL, track_id text, issued_at_utc timestamptz NOT NULL,
    UNIQUE (kind, source_id),
    CHECK (taxable + tax = total), CHECK (encf ~ ('^E' || kind || '[0-9]{10}$')),
    CHECK ((kind = 34) = (modifies_encf IS NOT NULL))
);
```

**La numeración**, dentro de la transacción que guarda la factura. Si algo falla, el número vuelve con el `ROLLBACK` y no queda hueco. Cero filas significa que el rango se agotó: se alerta y se deja pendiente.

```sql
UPDATE fiscal.sequences SET next_number = next_number + 1
WHERE kind = @kind AND status = 'Active' AND next_number <= last_number
RETURNING next_number - 1;
```

**La firma** en .NET 10, con `System.Security.Cryptography.Xml`. En Java es `javax.xml.crypto.dsig`.

```csharp
public static string Sign(string xml, X509Certificate2 cert)
{
    var doc = new XmlDocument { PreserveWhitespace = false }; doc.LoadXml(xml);
    var signed = new SignedXml(doc) { SigningKey = cert.GetRSAPrivateKey() };
    signed.SignedInfo!.SignatureMethod = SignedXml.XmlDsigRSASHA256Url;
    var reference = new Reference("") { DigestMethod = SignedXml.XmlDsigSHA256Url };
    reference.AddTransform(new XmlDsigEnvelopedSignatureTransform());
    signed.AddReference(reference);
    signed.KeyInfo = new KeyInfo(); signed.KeyInfo.AddClause(new KeyInfoX509Data(cert));
    signed.ComputeSignature();
    doc.DocumentElement!.AppendChild(doc.ImportNode(signed.GetXml(), true));
    return doc.OuterXml;
}
```

⚠️ Es una firma XML estándar que se verifica bien. **Que la DGII la acepte tal cual está sin probar**: sus transformaciones y espacios exactos se comprueban con el esquema oficial y el ambiente `TesteCF`.

**Endpoints:** `GET /admin/fiscal/documents` y `GET /admin/fiscal/documents/{id}` (permiso `fiscal.read`), `POST /admin/fiscal/documents/{id}/retry` y `PUT /admin/fiscal/sequences/{kind}` (`fiscal.manage`), y `GET /bookings/{bookingId}/invoice` para el cliente, con el mismo acceso que su reserva.

### 4.3 Hasta dónde llega un portafolio

Para certificarse como emisor hacen falta un RNC activo, acceso a la Oficina Virtual y un certificado digital de una entidad autorizada por el INDOTEL. Sin empresa no se puede. El proyecto usa un **simulador** con cuatro modos: acepta, acepta con observaciones, rechaza y no responde. El XML se valida contra el esquema público de la DGII y se firma con un certificado de prueba. En la demo se dice claramente que no se envía nada a la DGII.

### 4.4 Historias y horas

| ID | Historia | Talla | h |
|---|---|---|---:|
| FIS-01 | Módulo, rangos de e-NCF y asignación sin huecos | M | 7 |
| FIS-02 | XML de los tipos 32 y 34, con ITBIS por línea, validado contra el esquema oficial | M | 12 |
| FIS-03 | Firma, código de seguridad y QR | M | 6 |
| FIS-04 | Cliente de la DGII (semilla, token, resumen, consulta) y simulador | L | 14 |
| FIS-05 | Emitir a partir de eventos, reintentos, estados y alertas | M | 10 |
| FIS-06 | Factura del cliente: consulta y enlace en el correo | S | 4 |
| | **Backend** | | **53** |
| FIS-07 | Panel: comprobantes, motivo del rechazo, reenviar y rangos | M | 10 |
| FIS-08 | Ver la factura con su QR en «Mis compras» | S | 4 |
| | **Frontend** | | **14** |
| | **Total** | | **67** |

**Demo:** compras dos entradas y aparece la factura E32 con su QR. Apagas el simulador de la DGII, vuelves a comprar y el boleto llega igual. Lo enciendes y la factura pendiente se envía con el mismo número.

El tipo 31 (cliente con RNC) queda fuera de estas horas. Sería lo siguiente.

## 5. Cuadrante de personal con las reglas de RD

El diseño está en [07 §18](07-rrhh-y-nomina.md#18-diseño-técnico-en-net-y-coste) y las reglas del país, con su código, en [07 §7.9](07-rrhh-y-nomina.md#79-reglas-de-república-dominicana). Tres cosas cambian frente a la versión genérica:

1. **Horas extra por semana, con dos tramos.** Pasar de 8 horas al día o de 44 a la semana lleva un 35 % de recargo; a partir de 68 a la semana, un 100 %.
2. **Un turno con 3 horas o más de noche es nocturno entero.** La noche va de 21:00 a 7:00. Un cierre de 20:00 a 01:00 son 5 horas nocturnas, no 4. Terminar a las 23:59 o a las 00:00 cambia el turno completo.
3. **Descanso semanal de 36 horas seguidas.** No estaba en el diseño. Es una regla nueva, RN-HR-082.

El segundo punto da para un detalle que casi ningún cuadrante genérico tiene: avisar a quien planifica de que por unos minutos ese turno pasa a ser nocturno.

Suma 7 h a la versión mínima: **132 h** en lugar de 125.

## 6. Archivos TXT: pago de nómina y TSS

### 6.1 Qué es y qué no

Es la pieza que convierte «a esta persona, este importe, a esta cuenta» en el archivo que carga el banco. **No calcula sueldos.** Los importes llegan de un CSV o de los datos de ejemplo. Así se cubre lo que pediste sin construir la nómina, que sigue descartada ([07 §1](07-rrhh-y-nomina.md#1-conviene)).

| Archivo | Qué se sabe | Fiabilidad |
|---|---|---|
| **Pago de nómina por banco** | Banesco RD publica una guía de su plantilla, un convertidor que valida y genera el TXT, y otra guía para que un sistema propio genere el archivo directamente | Alta que existen. **No pude leer los campos** |
| Banreservas, Popular, BHD | No encontré su formato publicado. Se pide al ejecutivo de cuenta | — |
| **Autodeterminación mensual de la TSS** | TXT que se sube al SUIR. Una línea de encabezado (`E`), una por persona (`D`) y un sumario (`S`) con el número total de líneas. Proceso `AM` en plazo y `AR` fuera de plazo. La TSS publica el instructivo (versión 6) y rechaza versiones antiguas | Alta en la estructura; los campos están en el instructivo |

Cada banco tiene su formato, y la TSS cambia el suyo. Por eso **el diseño de cada archivo es un dato con versión, no código**.

### 6.2 Diseño

Módulo `Disbursements`, esquema `disbursements`. El lote pasa por `Draft → Approved → Generated → Confirmed`, o `Voided`.

| Regla | Detalle |
|---|---|
| RN-PAG-001 | Un número que no cabe en su campo es un **error**, nunca se recorta. Un nombre sí se recorta |
| RN-PAG-002 | Los importes van en centavos exactos. Un importe con tres decimales se rechaza, no se redondea |
| RN-PAG-003 | El total y el número de líneas del sumario se calculan del archivo generado y se comparan con el lote |
| RN-PAG-004 | Quien crea el lote no lo aprueba |
| RN-PAG-005 | Una persona aparece una vez por lote. Dos lotes con la misma fecha y contenido no pueden estar vivos a la vez |
| RN-PAG-006 | Volver a descargar devuelve los **mismos bytes**, comprobados con su huella SHA-256 |
| RN-PAG-007 | La cuenta se guarda cifrada y en pantalla solo se ven los últimos 4 dígitos. Cada descarga queda registrada |
| RN-PAG-008 | El texto sale en mayúsculas y sin tildes ni eñes (`Peña` → `PENA`), salvo que el formato diga otra cosa |

```sql
CREATE TABLE disbursements.batches (
    id uuid PRIMARY KEY, reference varchar(40) NOT NULL UNIQUE, pay_date date NOT NULL,
    status text NOT NULL CHECK (status IN ('Draft','Approved','Generated','Confirmed','Voided')),
    lines int NOT NULL, total numeric(14,2) NOT NULL CHECK (total > 0),
    content_hash char(64) NOT NULL,                                   -- incluye la fecha de pago
    created_by uuid NOT NULL, approved_by uuid, file_sha256 char(64),
    CHECK (approved_by <> created_by),
    CHECK (status NOT IN ('Approved','Generated','Confirmed') OR approved_by IS NOT NULL),
    CHECK (status NOT IN ('Generated','Confirmed') OR file_sha256 IS NOT NULL)
);
CREATE UNIQUE INDEX ux_batches_no_twin ON disbursements.batches (content_hash) WHERE status <> 'Voided';
CREATE TABLE disbursements.lines (
    batch_id uuid NOT NULL REFERENCES disbursements.batches ON DELETE CASCADE, line_no int NOT NULL,
    beneficiary_ref varchar(30) NOT NULL, name varchar(80) NOT NULL, bank_code varchar(11) NOT NULL,
    account_encrypted bytea NOT NULL, account_last4 char(4) NOT NULL, amount numeric(12,2) NOT NULL CHECK (amount > 0),
    PRIMARY KEY (batch_id, line_no), UNIQUE (batch_id, beneficiary_ref)
);
```

La huella incluye la fecha de pago a propósito: dos meses con los mismos sueldos son dos pagos válidos.

```csharp
public enum FieldKind { Text, Number, Money }
public sealed record FlatField(string Name, int Length, FieldKind Kind);

static string Format(FlatField f, object value)
{
    var text = f.Kind switch
    {
        FieldKind.Money when value is decimal m && m >= 0 && m * 100 == decimal.Truncate(m * 100) => ((long)(m * 100)).ToString(),
        FieldKind.Number when value.ToString() is { } s && s.All(char.IsAsciiDigit) => s,
        FieldKind.Text => Ascii(value.ToString()!),
        _ => throw new FormatException($"{f.Name}: valor no válido"),
    };
    if (f.Kind == FieldKind.Text) return (text.Length > f.Length ? text[..f.Length] : text).PadRight(f.Length);
    return text.Length <= f.Length ? text.PadLeft(f.Length, '0') : throw new FormatException($"{f.Name}: no cabe en {f.Length}");
}
```

Las pruebas comparan byte a byte con un archivo de ejemplo del banco pasado por su propio validador. Todos los nombres, cédulas y cuentas son inventados.

### 6.3 Historias y horas

| ID | Historia | Talla | h |
|---|---|---|---:|
| PAG-01 | Motor de archivos planos, con el formato como dato | M | 8 |
| PAG-02 | Lote: importar un CSV, validar, aprobar entre dos personas y evitar duplicados | M | 10 |
| PAG-03 | Formato de un banco (Banesco, el único con guía pública encontrada) | S | 4 |
| PAG-04 | Archivo mensual de la TSS | M | 6 |
| | **Backend** | | **28** |
| PAG-05 | Pantalla del lote: errores por línea, totales, aprobar y descargar | M | 10 |
| | **Total** | | **38** |

**Demo:** subes un CSV con 50 personas, tres con errores. Los corriges, otra persona aprueba y descargas el TXT. Intentas subir el mismo CSV otra vez y el sistema lo impide.

## 7. Por qué no el RRHH completo, aun buscando ERP

| Camino | Horas | Qué enseña a una empresa de ERP |
|---|---:|---|
| e-CF + cuadrante + TXT | **237** | Factura fiscal firmada, integración con el Estado, turnos con la ley laboral local, archivos bancarios y pagos aprobados entre dos personas |
| RRHH completo (07, B) | 355 | Turnos y ley laboral, más fichas, contratos, marcajes y ausencias |
| RRHH completo + nómina (07, C) | 620–755 | Además, cálculo de sueldos e impuestos, que hay que mantener cada año |

Por 118 horas menos se tocan más temas propios de un ERP dominicano. Si ya tienes una entrevista concreta en una empresa de nómina, se vuelve a mirar.

**Antes de empezar el paso 1, revisa 20 ofertas reales** y apunta qué piden. En las pocas que salieron en la búsqueda aparecen C#, ASP.NET MVC y **SQL Server**. Es una muestra muy pequeña, pero vale la pena comprobarlo, porque este proyecto usa PostgreSQL. No lo cambiaría: la restricción que impide solapar funciones y turnos (`EXCLUDE`) no existe en SQL Server. Lo que sí ayuda es enseñar en el README que las consultas son SQL escrito a mano, y practicar SQL Server aparte si las ofertas lo piden.

## 8. Qué hay que confirmar y con quién

| Qué | Con quién | Antes de |
|---|---|---|
| Si la entrada de cine lleva ITBIS, y si hay impuesto a espectáculos | Contador o consulta a la DGII | S5, si el cine es real; si no, se queda el supuesto |
| Categorías de clasificación por edades | DGCINE | S3, si el cine es real |
| Requisitos de afiliación de AZUL y si avisa al servidor | AZUL | Cobrar de verdad |
| Esquemas XML vigentes, transformaciones de la firma y URL del QR | Documentación técnica del e-CF en `dgii.gov.do` | FIS-02 |
| Nuevos plazos del e-CF | Avisos de la DGII, primer trimestre de 2027 | Vender de verdad |
| Los artículos 147 a 163 y 203 a 205 del Código de Trabajo, y si hay reforma | Texto oficial y abogado laboral | HRS-05 |
| Horario de menores y descanso mínimo entre turnos | Igual. **No los encontré** | HRS-05 |
| Campos del archivo de Banesco | «Guía para la automatización del archivo», en su web | PAG-03 |
| Campos del archivo de la TSS | Instructivo de autodeterminación vigente en `tss.gob.do` | PAG-04 |

## 9. Qué se ha probado

En un laboratorio aparte, con .NET 10 y PostgreSQL 16. **No es código del proyecto.**

| Qué | Resultado |
|---|---|
| Clasificador con las reglas de RD | Casos a mano correctos y 6.000 semanas al azar iguales a una versión que recorre minuto a minuto |
| Numeración de facturas | 6.000 intentos desde 20 conexiones: 1.905 facturas, ninguna repetida y sin huecos |
| Tablas de §4.2 y §6.2 | 16 casos: aceptan lo válido y rechazan lo inválido, como una nota sin factura o un lote aprobado por quien lo creó |
| Firma XML | Se verifica, y falla si se cambia el importe. Unos 0,6 ms por factura |
| Archivo de ancho fijo | Con un formato **inventado**: longitud, totales, tildes y rechazos correctos |
| Importes en pesos | `Money` de 03 §3.5 con los números de 01 Anexo B |

**No probado:** nada contra la DGII, la TSS, AZUL ni un banco; los formatos reales; los endpoints y las pantallas. **Las horas son una estimación previa**, como las del resto del plan.

## 10. Fuentes

Consultadas con un buscador el 2026-12-22, sin abrir los documentos originales.

- **ITBIS:** [página del impuesto en la DGII](https://dgii.gov.do/cicloContribuyente/obligacionesTributarias/principalesImpuestos/Paginas/Itbis.aspx) · [servicios exentos](https://ayuda.dgii.gov.do/conversations/itbis/ca120-cules-servicios-se-encuentran-exentos-del-pago-del-impuesto-a-la-transferencia-de-bienes-industrializados-y-servicios-itbis/5f3c175c8cd858ce8799187d) · [Norma 09-04, que cita la Ley 1646](https://dgii.gov.do/legislacion/normasGenerales/Documents/Otras%20Normas%20de%20Inter%C3%A9s/norma09-04.pdf)
- **e-CF:** [tipos y estructura](https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Paginas/TipoyEstructurae-CF.aspx) · [informe técnico](https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Documentacin%20sobre%20eCF/Informe%20y%20Descripci%C3%B3n%20T%C3%A9cnica/Informe%20T%C3%A9cnico%20e-CF%20v1.0.pdf) · [preguntas técnicas](https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Preguntas%20frecuentes/T%C3%A9cnicas/Preguntas%20T%C3%A9cnicas%20e-CF.pdf) · [API de recepción en pruebas](https://ecf.dgii.gov.do/TesteCF/Recepcion/help/index.html) · [estructura del número](https://siemprealdia.co/republica-dominicana/impuestos/validar-ncf-o-e-ncf-en-la-dgii/)
- **Plazos del e-CF:** [Diario Libre, 30-11-2026](https://www.diariolibre.com/economia/finanzas/2026/11/30/facturacion-electronica-en-republica-dominicana-nuevos-plazos-anuncia/3735693) · [Listín Diario, 2-12-2026](https://listindiario.com/economia/20261202/nuevos-plazos-facturacion-electronica-seran-anunciados-primer-trimestre-2027_932330.html)
- **Código de Trabajo:** [versión del Poder Judicial](https://poderjudicial.gob.do/wp-content/uploads/2021/06/Codigo_Trabajo.pdf) · [versión de la OIT](https://natlex.ilo.org/dyn/natlex2/natlex2/files/download/29744/DOM29744.pdf)
- **Festivos:** [Ley 139-97](https://republica-dominicana.justia.com/nacionales/leyes/ley-139-97/gdoc) · [calendario de 2027, según prensa](https://revistamercado.do/money-invest/daily-news/feriados-2027-calendario-oficial-ministerio-de-trabajo/)
- **Archivos TXT:** [Banesco RD, soluciones de nómina](https://www.banesco.com.do/empresas/canales/soluciones-de-nomina-y-pago-a-proveedores/) · [instructivos de la TSS](https://tss.gob.do/documentos/instructivos/) · [preguntas frecuentes de la TSS](https://tss.gob.do/preguntas-frecuentes/)
- **Pasarela:** [AZUL, servicios web y página de pago](https://www.azul.com.do/Pages/developer/documentos/plugins/Documento%20E-commerce%20WebServices%20-%20(Espa%C3%B1ol)%202023%20v3.2.pdf) · [países de Stripe](https://stripe.com/en-fr/global)
- **Datos personales:** [Ley 172-13](https://phlaw.com/es/ley-172-13-sobre-proteccion-de-datos-personales/)
- **Ofertas de empleo:** [Jooble, C# .NET en RD](https://do.jooble.org/trabajo-c%23-net/Dominicana)
