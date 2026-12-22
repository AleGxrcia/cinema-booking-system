# 03 · Plan de implementación del backend .NET — de lo que hay al MVP

> **Fecha:** 2026-12-21 · **Rol:** tech lead .NET
> **Fuentes de verdad:** [`01-dominio-y-reglas-de-negocio.md`](01-dominio-y-reglas-de-negocio.md) (qué debe hacer el sistema) y [`02-auditoria-tecnica-dotnet.md`](02-auditoria-tecnica-dotnet.md) (qué hay hoy y qué patrones usar).
> **Alcance:** solo backend. El frontend va en `05`, la ruta Java en `04` y las herramientas y DevOps en `06`.
> **Cómo citar:** `RN-xxx` son reglas de 01; `BUG/ARQ/DDD/SEC/CFG/DX-xxx` son hallazgos de 02; `ADR-xxx` son decisiones de este documento; `E-xx` (con guion) son casos límite de 01 §9; `E0…E11` (sin guion) son pasos del Sprint 0 de 02 §10.

## Índice

0. [Resumen: a dónde vamos y cuánto cuesta](#0-resumen-a-dónde-vamos-y-cuánto-cuesta)
1. [Decisiones (ADR resumidos)](#1-decisiones-adr-resumidos)
2. [Estructura objetivo del repositorio](#2-estructura-objetivo-del-repositorio)
3. [Convenciones comunes a todos los módulos](#3-convenciones-comunes-a-todos-los-módulos)
4. [Diseño por módulo](#4-diseño-por-módulo)
   - [4.1 Movies](#41-movies-corrección-del-módulo-existente) · [4.2 Cinemas](#42-cinemas) · [4.3 Showtimes](#43-showtimes) · [4.4 Pricing](#44-pricing) · [4.5 Bookings](#45-bookings-inventario-reservas-boletos-y-check-in) · [4.6 Payments](#46-payments) · [4.7 Users](#47-users-identidad-roles-y-alcance) · [4.8 Notifications](#48-notifications) · [4.9 Plataforma](#49-plataforma)
   - [4.10 Catálogo de códigos de error](#410-catálogo-de-códigos-de-error) · [4.11 Catálogo de eventos de integración](#411-catálogo-de-eventos-de-integración) · [4.12 Índice de `operationId`](#412-índice-de-operationid) · [4.13 Encaje con el frontend](#413-encaje-con-el-frontend-05)
5. [Flujo de compra de extremo a extremo](#5-flujo-de-compra-de-extremo-a-extremo)
6. [Roadmap por fases y sprints](#6-roadmap-por-fases-y-sprints)
7. [Fases 2 y 3 (esbozo)](#7-fases-2-y-3-esbozo)
8. [Backlog priorizado](#8-backlog-priorizado)
9. [Riesgos y mitigación](#9-riesgos-y-mitigación)
10. [Checklist "backend listo para producción"](#10-checklist-backend-listo-para-producción)
11. [Cómo retomar el proyecto mañana](#11-cómo-retomar-el-proyecto-mañana)

---

## 0. Resumen: a dónde vamos y cuánto cuesta

**El norte:** que un cliente compre online una entrada para una función real, pague, reciba un QR y entre a la sala. Sin doble venta, sin cobros sin boleto, y con el cine capaz de cancelar una función y devolver el dinero solo. Ese es el MVP de 01 §11.1, y todo lo que no sirva a ese recorrido espera.

**Para qué se hace:** es un proyecto de **portafolio**. El final previsto es S14, con todo el recorrido funcionando y el pago simulado. Lo que viene después (pasarela en modo de prueba y demo pública) es opcional.

**Dónde estamos:** hay un único módulo (Movies) bien pensado por capas, pero **no ejecuta ningún caso de uso**: no hay endpoints, los handlers no se registran, los comandos no guardan y las consultas Dapper fallan en PostgreSQL (BUG-001, 002, 003 y 009). No hay que tirarlo. Hay que estabilizarlo y usarlo de plantilla.

**El camino:**

| Fase | Qué se consigue | Sprints (2 semanas) | Horas |
|---|---|---|---|
| Sprint 0 | Lo que existe funciona, tiene tests, CI y seguridad | S0.1–S0.4 | 122 |
| A · Cimientos y complejos | Outbox, usuarios con roles, complejos, salas y layouts | S1–S3 | 98 |
| B · Programación y precios | Cartelera pública con precio "desde" | S4–S7 | 125 |
| C · Venta | Hold, mapa en vivo con SignalR, cotización, pago simulado, confirmación y QR | S8–S11 | 136 |
| D · Operación | Pagos tardíos, reembolsos, correo, check-in y cancelaciones | S12–S14 | 101 |
| **Final previsto** | | **S0.1–S14** | **582** |
| E · Salida (*opcional*) | Pasarela en modo de prueba, endurecimiento y demo pública | S15–S16 | 64 |

- **Total hasta S14:** 582 h en 18 sprints. A **17,5 h/semana** son 36 semanas: del 4 de enero al 12 de septiembre de 2027, con un 8 % de colchón. A tiempo completo (unas 32 h efectivas por semana), **unas 20 semanas**.
- **Con la fase opcional:** 646 h en 20 sprints, hasta el 10 de octubre de 2027.
- **Primera compra completa con pasarela simulada:** al final de S11 (1 de agosto de 2027). Es la demo que merece la pena enseñar.
- **No incluye el frontend.** 05 lo estima en unas 453 h, de las que unas 413 van hasta S14. Si lo hace la misma persona, el total ronda las 995 h hasta S14 y las 1.100 h con la fase opcional: unas 57 y 63 semanas sin colchón, alternando backend y pantalla en cada hito.
- Son estimaciones previas, sin datos de velocidad. **Recalcula al cerrar S0.4** con las horas reales.

**Las cinco decisiones que más condicionan el plan:**

1. **Monolito modular con 4 proyectos por módulo** (ADR-007). Ni microservicios ni un proyecto único.
2. **El inventario de butacas vive dentro de Bookings** y lo protege la clave primaria `(showtime_id, seat_id)` (ADR-006). La doble venta se impide en la base de datos, no en el código.
3. **Pricing se construye antes de publicar funciones**, porque RN-SHW-014 exige que exista precio para publicar. Esto cambia el orden de 02 §11.1.
4. **Los roles y el alcance por complejo viven en nuestra base de datos**; Keycloak solo autentica (ADR-005).
5. **Todo se construye con una pasarela falsa** (ADR-016). Una de verdad, en modo de prueba, es opcional y va al final (S15); Q-03 solo hace falta para eso.

---

## 1. Decisiones (ADR resumidos)

Los ADR-001 a 006 conservan la numeración de 02 §10 (E0). Cada uno debe convertirse en una página de `docs/adr/`.

### 1.1 Discrepancias entre 01 y 02, y cómo se resuelven

| # | Tema | 01 dice | 02 dice | Decisión | Motivo |
|---|---|---|---|---|---|
| D-01 | Datos de otros módulos | Réplicas locales en Showtimes y Pricing (§3.6) | Consulta síncrona a la API pública del módulo (§4.5) | **Consulta síncrona por defecto.** Instantáneas locales solo en Bookings | En un monolito la consulta en proceso es barata y siempre está al día. Bookings sí necesita la foto de lo vendido (ADR-009) |
| D-02 | Roles y alcance por complejo | Agregado del módulo Users | *Groups* y *attributes* de Keycloak (§9.7) | **Módulo Users** | El alcance usa IDs de nuestros complejos, se audita (RN-USR-008) y se prueba sin Keycloak (ADR-005) |
| D-03 | Token del QR | Aleatorio o firmado con HMAC (RN-TKT-002) | Aleatorio, guardado solo como hash | **HMAC re-derivable** | Con solo el hash no se podría volver a mostrar ni reenviar el QR (ADR-015) |
| D-04 | Orden Showtimes/Pricing | Publicar exige precio (RN-SHW-014) | Programación (H2) antes que Tarifas (H3) | Borradores → **Pricing** → publicación | Sin Pricing no se puede cumplir la regla |
| D-05 | Quién cancela una función | RN-SHW-019: `CinemaManager` o `Scheduler`. RN-USR-007: solo `CinemaManager` | — | **Sin ventas:** ambos. **Con ventas:** solo `CinemaManager` | Cancelar con ventas mueve dinero (HU-13) |
| D-06 | Tabla de auditoría | En el esquema `users` (§14) | — | `audit_log` **en cada módulo**, misma forma | Se escribe en la misma transacción que el cambio, sin cruzar esquemas (ADR-020) |
| D-07 | Endpoints | — | Pueden ir en Application, pero Application no debe depender de ASP.NET Core (§4.3) | Carpeta `Endpoints/` **en Infrastructure** | Un endpoint es un adaptador de entrada (ADR-007) |
| D-08 | Idempotencia HTTP | Exigida en tres operaciones (RN-RES-029) | Una tabla por módulo | Una tabla técnica, `platform.idempotency_requests`, y **se añade el check-in**, con su clave en `check_in_attempts` | Es infraestructura del host. En la puerta, un reintento sin clave diría "ya utilizado" a quien acaba de entrar bien (05, G-03) |
| D-09 | Hora en el SQL del hold | `held_until < now` | `now()` de PostgreSQL | Parámetro `@NowUtc` desde `TimeProvider` | Con `now()` no se puede probar la expiración adelantando el reloj |
| D-10 | Eventos publicados | Catálogo amplio (§3) | — | Solo se publican los que **tienen consumidor** en el MVP | Un evento sin consumidor es un contrato que mantener a cambio de nada |
| D-11 | Duración del Sprint 0 | — | E0–E11 ≈ 5 semanas a tiempo parcial | **≈ 9 semanas** (E11 cae en S1) | La suma de las tallas de 02 da unas 20 jornadas, que no caben en 5 semanas de 15–20 h |
| D-12 | Tiempo real del mapa | — | SignalR, con SSE como alternativa (§9.5) | **SignalR** | El proyecto es de portafolio y aquí SignalR tiene varios usos reales: el mapa, el resultado del pago y el panel del complejo. El coste es un adaptador por backend en el frontend, detrás de `SeatMapChannel` (05 §3.6) |
| D-13 | Rutas del backoffice | — | `POST /api/v1/movies` protegida (E7) | `/api/v1/admin/movies` | Separa lo público de lo interno: se ve en la ruta qué hay que proteger, y las respuestas públicas y las de gestión no son iguales |

### 1.2 Decisiones

| ADR | Decisión | Alternativas descartadas | Por qué y qué implica |
|---|---|---|---|
| **001** Plataforma | **.NET 10 LTS**, C# 14, EF Core 10 | .NET 8 (sin soporte desde nov-2026); .NET 11 (STS) | Una sola migración hasta .NET 12 LTS. Pasos verificados en 02 §7.2 |
| **002** Mediador | **Dispatcher propio** + *decorators* con Scrutor | MediatR 13 (licencia RPL o comercial); Mediator (generador de código, MIT) | Unas 100 líneas que además enseñan cómo funciona un mediador. Esqueleto en 02 §7.3 |
| **003** Endpoints | **Minimal APIs** + `IEndpoint` + `TypedResults`, un archivo por endpoint | Controllers; FastEndpoints | Cada caso de uso se lee de arriba abajo y OpenAPI sale tipado. Público en `/api/v1/…`, backoffice en `/api/v1/admin/…` |
| **004** Contrato HTTP | DTO directo en éxito y **ProblemDetails** (RFC 9457) en error, con `code`, `traceId` y `errors` | *Envelope* `ApiResponse{success,data}` (ARQ-010) | §3.2. `ErrorType.Failure` pasa a **422**; hoy devuelve 400 |
| **005** Identidad | **Keycloak autentica** (registro, correo verificado, bloqueo por intentos, 2FA en F2). **Users autoriza**: roles, alcance y permisos | Identity propio; todo en Keycloak | `IClaimsTransformation` añade permisos y complejos al usuario desde la BD, con HybridCache de 60 s. El primer `Admin` sale de `Users:BootstrapAdmins` |
| **006** Butacas | Inventario en **Bookings**. PK `(showtime_id, seat_id)` + `ON CONFLICT DO NOTHING` + *advisory lock* por función + expiración perezosa | Contexto Inventory aparte; bloqueo en Redis; `SELECT … FOR UPDATE` | Reserva y butacas cambian en la **misma transacción**. La base de datos impide la doble venta aunque el código falle |
| **007** Proyectos | **4 por módulo**: Domain, Application, Infrastructure (con `Endpoints/`) y Contracts | 1 por módulo; 5, con Presentation aparte | §1.3 |
| **008** Persistencia | Un `DbContext`, un **esquema** y un historial de migraciones por módulo. Una sola `NpgsqlDataSource`. `snake_case`, enums como texto + `CHECK`, `xmin` como token de concurrencia | Un DbContext global; una BD por módulo | **Sin FK entre esquemas**. Así un módulo se puede extraer sin tocar los demás |
| **009** Comunicación | (1) API pública síncrona `I<Modulo>Api`; (2) eventos de integración por outbox/inbox; (3) instantáneas solo en Bookings | Broker externo; llamadas entre handlers | §1.4 |
| **010** Lecturas | **Dapper** en los *query handlers* de Application, contra el esquema propio | EF para todo; proyecciones materializadas | Ya es el estilo del repo. A cambio, **cada consulta lleva un test de integración**: todas las existentes fallaban y nadie lo sabía (BUG-003) |
| **011** Tiempo | `TimeProvider` inyectado, `timestamptz` en UTC, hora local + zona IANA, `DateOnly` para `business_date` | `DateTime.Now`; NodaTime | Un test de arquitectura prohíbe `DateTime.Now/UtcNow` en Domain y Application. NodaTime es mejor modelo, pero otra librería que aprender |
| **012** Dinero | VO `Money` (decimal + ISO 4217), `numeric(12,2)` + `char(3)`, redondeo **por línea** | `decimal` suelto; enteros en unidad menor | §3.5. Mezclar monedas lanza una excepción: es un error de programación |
| **013** Identificadores | **UUID v7** generado en la aplicación. `BookingCode` de 8 caracteres sin ambiguos | Serial; UUID v4 | Ordenable en el tiempo, índice compacto y conocido antes de guardar |
| **014** Eventos | De **dominio**: dentro del módulo, antes del *commit*. De **integración**: tipo aparte, solo primitivos, nombre `modulo.evento.v1` | Un solo tipo para ambos | Corrige BUG-017. El evento de integración sale siempre de forma explícita |
| **015** QR | Token firmado con HMAC-SHA256: `t1.{ticketId}.{version}.{firma}` (60 caracteres) | Aleatorio guardado como hash; JWT | Se vuelve a calcular cuando haga falta. Subir `token_version` invalida el anterior (RN-TKT-011). Permite validar sin conexión en F3 |
| **016** Pagos | Puerto `IPaymentGateway`, **checkout alojado**, webhook firmado + consulta de estado | SDK de la pasarela en el dominio; formulario propio | Sin datos de tarjeta (RN-PAY-020). `FakePaymentGateway` desbloquea todo lo demás |
| **017** Tareas | `BackgroundService` + `PeriodicTimer` + `FOR UPDATE SKIP LOCKED` | Hangfire; Quartz | Suficiente para el MVP y seguro con varias réplicas. Quartz si F2 pide calendario |
| **018** Tiempo real | **SignalR** (*Must*) sobre consulta periódica con `ETag` (*Must*, sigue siendo la base). Hubs tipados y solo por WebSocket | SSE; WebSocket a mano; solo consulta periódica | Valor de portafolio y varios usos reales (D-12). Los hubs suscriben y avisan; **las órdenes van siempre por HTTP** y, si el canal cae, se sigue comprando (RN-RES-028). Coste: un adaptador por backend en la web, porque no hay servidor oficial de SignalR para Java, que usará WebSocket con STOMP. Contrato en §4.5.7 |
| **019** Parámetros | `IOptions` por módulo con `ValidateOnStart`. Los de nivel "complejo" son **columnas** de `cinemas` o `auditoriums` | Tabla genérica clave/valor | Tipado y validado. Una tabla de *overrides* genérica, solo si F2 la necesita |
| **020** Auditoría | Interceptor de EF compartido que escribe `audit_log` en el esquema del módulo | Eventos; triggers | Quién, cuándo, antes y después (RN-USR-008), sin código en cada handler |
| **021** Tests | xUnit v3, **Shouldly**, Testcontainers, Respawn, NetArchTest, `FakeTimeProvider`, Bogus, k6 | FluentAssertions (licencia comercial) | 02 usa Shouldly en los ejemplos y AwesomeAssertions en los paquetes: se queda Shouldly |
| **022** Correo | MailKit + QRCoder + plantillas Razor con `HtmlRenderer`. Mailpit en local | Plantillas del proveedor | Las plantillas viven en el repo y se prueban |

### 1.3 ADR-007 en detalle: ¿cuántos proyectos por módulo?

| Opción | A favor | En contra |
|---|---|---|
| 1 proyecto por módulo | Mínimo ruido | Las capas dependen de la disciplina. Nada impide usar EF desde el dominio salvo los tests |
| **4 proyectos** ✅ | El **compilador** impone lo importante: Domain no ve a nadie y los demás módulos solo ven Contracts | 8 módulos × 4 = 32 `.csproj` más Shared |
| 5 proyectos (Presentation aparte) | Lo que hay hoy en Movies | Uno más por módulo con dos o tres carpetas dentro |

Se eligen 4 porque trabajas solo (cuenta el ruido) y quieres aprender (cuenta ver los límites). Mantener los 5 actuales también funciona: si lo prefieres, `Endpoints/` pasa a `X.Presentation` y nada más cambia en este plan.

- `X.Presentation` y el proyecto contenedor `Modules.Movies` **se eliminan** (ARQ-006). `Reservations` pasa a llamarse **Bookings**.
- Un test de arquitectura impide que las clases de `Endpoints/` usen el `DbContext`: solo pueden hablar con el dispatcher.
- **Notifications** es pequeño y no tiene dominio que proteger: basta con Application e Infrastructure.

### 1.4 ADR-009 en detalle: cómo se hablan los módulos

**Regla para elegir:** ¿necesito la respuesta para decidir **ahora**? → API pública síncrona. ¿Reacciono a algo que **ya pasó**? → evento. ¿Necesito conservar **cómo era** al vender? → instantánea.

| Quién llama | A quién | Para qué |
|---|---|---|
| Showtimes | `IMoviesApi` | Película publicada, duración, estreno (RN-SHW-001, 002, 023) |
| Showtimes | `ICinemasApi` | Sala, formatos, mantenimiento, horario, zona, layout vigente (RN-SHW-004, 007, 015) |
| Showtimes, Bookings | `IPricingApi` | ¿Hay precio? Precio "desde". Cotización |
| Showtimes | `IBookingsApi` | ¿Quedan butacas? ¿Tiene ventas? Congelar la venta mientras se edita (RN-SHW-017) |
| Movies, Cinemas | `IShowtimesApi` | ¿Hay funciones futuras? (RN-MOV-014, RN-VEN-013, 014) |
| Bookings | `ICinemasApi` | Mapa del layout, una vez por versión |
| Bookings | `IPaymentsApi` | Crear el intento de pago y obtener la URL del checkout |
| Notifications | `IBookingsApi` | Datos del correo y QR |
| Bookings | `INotificationsApi` | Encolar el enlace de cancelación del invitado |
| Host (autorización) | `IUsersApi` | Permisos y complejos del usuario |

- **Pricing no llama a nadie.** Quien pide un precio le pasa un `PricingContext` completo. Sobra la réplica `ShowtimePricingContext` de 01.
- **Los proyectos Contracts no se referencian entre sí**, así que Movies y Showtimes pueden llamarse mutuamente sin ciclo de compilación.
- **Las API públicas son de lectura, con cuatro excepciones:** crear un pago, cancelar un pago en curso, congelar la venta de una función y encolar el correo con el enlace de cancelación. Las cuatro son idempotentes, caducan solas si algo se cae a medias y se llaman **fuera** de la transacción propia (§4.3 y §5.2). Cualquier otra escritura entre módulos va por evento.

---

## 2. Estructura objetivo del repositorio

### 2.1 Árbol

```text
cinema-booking-system/
├── README.md · CLAUDE.md
├── compose.yaml · .env.example   # entorno local: PostgreSQL 18, Keycloak, Mailpit, panel OTLP (06 §8.2)
├── .github/workflows/            # ci.yml, cd.yml, security.yml (ver 06)
├── docs/
│   ├── adr/                      # ADR-001…022, una página cada uno
│   └── analisis/                 # 01…06
├── deploy/
│   ├── keycloak/realm-cinema.json
│   └── prod/                     # compose, proxy y guion de despliegue (ver 06)
├── load/                         # hold-seats.js (k6) y verify.sql
├── frontend/                     # ver 05
├── java/                         # opcional, ver 04
└── backend/
    ├── global.json · Directory.Build.props · Directory.Packages.props · .editorconfig
    ├── CinemaBookingSystem.slnx
    ├── src/
    │   ├── Api/CinemaBookingSystem.Api/                  # host: Program.cs, AddModules(...), auth, OpenAPI, health
    │   ├── Shared/
    │   │   ├── CinemaBookingSystem.Shared.Domain/        # Entity, AggregateRoot, Result, Error, Money, IDomainEvent
    │   │   ├── CinemaBookingSystem.Shared.Application/   # ICommand/IQuery, IDispatcher, decorators, PagedList, ICurrentUser
    │   │   ├── CinemaBookingSystem.Shared.Contracts/     # IIntegrationEvent, IIntegrationEventHandler<T>
    │   │   └── CinemaBookingSystem.Shared.Infrastructure/# ModuleDbContext, outbox/inbox, auditoría, IModule, IEndpoint,
    │   │                                                 #   ProblemDetails, IdempotencyFilter, Dapper, BackofficeHub
    │   └── Modules/
    │       ├── Movies/
    │       │   ├── CinemaBookingSystem.Modules.Movies.Domain/          # Movies/, Genres/, Classifications/
    │       │   ├── CinemaBookingSystem.Modules.Movies.Application/     # Movies/Publish/{Command,Handler,Validator}.cs …
    │       │   ├── CinemaBookingSystem.Modules.Movies.Infrastructure/  # Persistence/, Endpoints/, Jobs/, MoviesModule.cs
    │       │   └── CinemaBookingSystem.Modules.Movies.Contracts/       # IMoviesApi, MovieArchivedV1, …
    │       ├── Cinemas/  Showtimes/  Pricing/  Bookings/  Payments/  Users/     # misma estructura; Bookings añade Realtime/ (hubs)
    │       └── Notifications/                                          # solo Application e Infrastructure
    └── tests/
        ├── CinemaBookingSystem.Modules.<Modulo>.UnitTests/   # uno por módulo con dominio
        ├── CinemaBookingSystem.IntegrationTests/             # uno solo: levantar Postgres una vez es más barato
        │   ├── Infrastructure/   # ApiFactory, PostgresFixture, Respawn, AuthTokenBuilder
        │   └── Movies/ Cinemas/ Showtimes/ Pricing/ Bookings/ Payments/ EndToEnd/
        └── CinemaBookingSystem.ArchitectureTests/
```

- `backend/src/…sln` pasa a `backend/CinemaBookingSystem.slnx`, para que `tests/` quede fuera de `src/`. Se hace en E1.
- Dentro de Application se agrupa **por caso de uso** (`Movies/Publish/`), no por tipo de archivo (`Commands/`, `Queries/`). El código actual ya casi lo hace; se ajusta al tocar cada caso, sin un PR de renombrado masivo.

### 2.2 Módulos y dependencias permitidas

```mermaid
flowchart TB
    subgraph host[Host]
        API[Api]
    end
    subgraph soporte[Soporte]
        USR[Users]
        NOT[Notifications]
    end
    subgraph oferta[Oferta]
        MOV[Movies]
        CIN[Cinemas]
        SHW[Showtimes]
        PRC[Pricing]
    end
    subgraph venta[Venta]
        BKG[Bookings]
        PAY[Payments]
    end

    API ==>|registra IModule| oferta & venta & soporte
    API -->|IUsersApi: permisos y alcance| USR

    SHW -->|IMoviesApi| MOV
    SHW -->|ICinemasApi| CIN
    SHW -->|IPricingApi| PRC
    SHW -->|IBookingsApi: hay ventas| BKG
    MOV -->|IShowtimesApi: hay funciones| SHW
    CIN -->|IShowtimesApi: conflictos| SHW
    BKG -->|IPricingApi: cotizar| PRC
    BKG -->|ICinemasApi: layout| CIN
    BKG -->|IPaymentsApi: crear pago| PAY
    NOT -->|IBookingsApi: datos y QR| BKG

    MOV -.->|MovieArchived, MovieRuntimeChanged| SHW
    SHW -.->|ShowtimePublished, Rescheduled, Cancelled| BKG
    PAY -.->|PaymentSucceeded, Failed, RefundSucceeded, RefundFailed| BKG
    BKG -.->|BookingExpired, CancellationRequested, ConfirmationFailed, PaymentRejected| PAY
    BKG -.->|BookingConfirmed, Cancelled, Refunded| NOT
```

*Línea continua:* llamada síncrona a la interfaz de Contracts. *Línea punteada:* evento por outbox.

**Reglas que comprueban los tests de arquitectura** (amplían 02 §4.3):

| # | Regla |
|---|---|
| AT-01 | `*.Domain` solo depende de `Shared.Domain` y del BCL. Ni EF, ni ASP.NET Core, ni Dapper |
| AT-02 | `*.Application` no depende de ASP.NET Core (tampoco de SignalR), EF Core ni de ningún `*.Infrastructure` |
| AT-03 | Un módulo solo puede referenciar de otro módulo su `*.Contracts` |
| AT-04 | `*.Contracts` solo depende de `Shared.Contracts`, y sus tipos solo exponen primitivos, `Guid`, fechas, enums propios y colecciones de ellos |
| AT-05 | Las clases `IEndpoint` no dependen de `DbContext`, de repositorios ni de Dapper |
| AT-06 | Nadie usa `DateTime.Now`, `DateTime.UtcNow` ni `DateTimeOffset.UtcNow` en Domain y Application |
| AT-07 | Cada `ICommand`, `IQuery` e `IIntegrationEventHandler` tiene exactamente un handler que se puede resolver del contenedor |
| AT-08 | Todo endpoint y todo hub declara autorización o `AllowAnonymous` de forma explícita |
| AT-09 | Ningún ensamblado referencia MediatR |
| AT-10 | Los hubs solo dependen de puertos de lectura: ni `IDispatcher`, ni `DbContext`, ni repositorios. Así ninguno puede convertirse en una puerta trasera para dar órdenes |

### 2.3 Registro de módulos

Compilado sin avisos con el SDK de .NET 10 (no probado en ejecución):

```csharp
// Shared.Infrastructure
public interface IModule
{
    string Name { get; }
    string Schema { get; }
    Assembly ApplicationAssembly { get; }
    Assembly EndpointsAssembly { get; }
    void AddServices(IServiceCollection services, IConfiguration configuration);
    void MapHubs(IEndpointRouteBuilder app) { }           // solo la implementa quien tenga hubs
}

public static IServiceCollection AddModules(this IServiceCollection services, IConfiguration cfg, params IModule[] modules)
{
    foreach (var module in modules)
    {
        module.AddServices(services, cfg);
        foreach (var type in module.EndpointsAssembly.DefinedTypes.Where(t =>
                     t is { IsAbstract: false, IsInterface: false } && t.IsAssignableTo(typeof(IEndpoint))))
            services.AddTransient(typeof(IEndpoint), type);
    }
    services.AddSingleton<IReadOnlyList<IModule>>(modules);
    return services;
}

public static WebApplication MapModuleEndpoints(this WebApplication app)
{
    var api = app.MapGroup("/api/v1");
    foreach (var endpoint in app.Services.GetServices<IEndpoint>())
        endpoint.MapEndpoint(api);
    foreach (var module in app.Services.GetRequiredService<IReadOnlyList<IModule>>())
        module.MapHubs(app);                              // /hubs/*, fuera de /api/v1
    return app;
}

// Api/Program.cs
builder.Services.AddModules(builder.Configuration,
    new MoviesModule(), new CinemasModule(), new ShowtimesModule(), new PricingModule(),
    new BookingsModule(), new PaymentsModule(), new UsersModule(), new NotificationsModule());
```

Un endpoint completo (se compiló una variante con un dispatcher simplificado; `ToProblem()` sale de E6):

```csharp
internal sealed class PublishMovieEndpoint : IEndpoint
{
    public void MapEndpoint(IEndpointRouteBuilder app) =>
        app.MapPost("admin/movies/{movieId:guid}/publish",
                async Task<Results<NoContent, ProblemHttpResult>> (Guid movieId, IDispatcher dispatcher, CancellationToken ct) =>
                {
                    var result = await dispatcher.Send(new PublishMovieCommand(movieId), ct);
                    return result.IsSuccess ? TypedResults.NoContent() : result.ToProblem();   // code, traceId y missingFields
                })
           .WithTags("Movies (backoffice)")
           .WithName("publishMovie")                       // operationId
           .RequireAuthorization("catalog.write");
}
```

La lista de módulos es explícita a propósito: se ve qué hay en el sistema y se puede apagar un módulo comentando una línea. Los handlers, validadores y *decorators* de cada `ApplicationAssembly` los registra el escaneo de Scrutor (02 §7.3).

---

## 3. Convenciones comunes a todos los módulos

### 3.1 Cómo leer el catálogo de endpoints

- Todas las rutas llevan el prefijo **`/api/v1`**, salvo `/health/*`, `/openapi/*`, `/scalar/*` y los hubs de SignalR, en `/hubs/*` (§4.5.7).
- **Acceso:**
  - `Anónimo`: sin token.
  - `Autenticado`: cualquier usuario con sesión.
  - `Titular`: el dueño de la reserva. Es decir, el cliente con sesión o el invitado con su `X-Booking-Token` del ámbito adecuado (§4.5.4).
  - `permiso`: política por permiso. Con **ⓒ**, además se comprueba que el complejo esté en el alcance del usuario (RN-USR-006).
- **Idem.** = exige la cabecera `Idempotency-Key`.
- Cada endpoint tiene un `operationId` fijo en *camelCase*, que se declara con `WithName("holdSeats")`. De él salen los nombres del cliente generado, así que **cambiarlo rompe el frontend**. Lista completa en §4.12.
- Todos los endpoints con cuerpo pueden devolver `400 Validation`; los protegidos, `401` y `403`; los que llevan un ID, `404`. En las tablas solo figuran los errores **propios** de cada uno.

### 3.2 Contrato HTTP (ADR-004)

| Situación | Respuesta |
|---|---|
| Lectura | `200` + DTO, sin envoltorio |
| Alta | `201` + `Location` + `{ "id": "…" }` (o el recurso, si se indica) |
| Cambio de estado o edición | `204` |
| Trabajo que sigue en segundo plano (cancelar, reembolsar) | `202` + `Location` del recurso a consultar |
| Datos con formato inválido | `400`, con `errors` por campo |
| Sin sesión / sin permiso | `401` / `403` |
| No existe, o es de otro cliente | `404` (no se revela que existe) |
| Choca con el estado actual: duplicado, solape, butaca ocupada, versión antigua | `409` |
| Incumple una regla de negocio | `422` |
| Demasiadas peticiones | `429` + `Retry-After` |
| La pasarela no responde | `503` + `Retry-After` |

```json
{
  "type": "https://cinema.example/errors/booking-seat-already-taken",
  "title": "Alguna de las butacas ya no está disponible.",
  "status": 409,
  "code": "Booking.Seat.AlreadyTaken",
  "traceId": "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
  "takenSeatIds": ["0197b0c2-…"]
}
```

- **El frontend decide por `code`, nunca por `title`.** Los códigos son contrato: renombrar uno es un cambio incompatible.
- **Paginación:** `?page=1&pageSize=20` (máximo 100) → `{ "items": [], "page": 1, "pageSize": 20, "totalCount": 0 }`.
- **Fechas:** instantes en ISO 8601 con zona (`2027-05-14T01:00:00Z`). Las funciones añaden `startsAtLocal` (sin zona) y `timeZoneId`. Las fechas operativas van como `2027-05-13`.
- **Dinero:** `{ "amount": 580.00, "currency": "DOP" }`.
- **Concurrencia en backoffice:** los `GET` de detalle devuelven la versión (el `xmin`) **en el cuerpo, como `version: "8127"`**, y también en `ETag`. Los `PUT` de recursos con versión exigen `If-Match: "8127"`. Sin cabecera, `428`; si no coincide, `409 Common.ConcurrencyConflict`. Va en el cuerpo porque el cliente generado del frontend no expone las cabeceras. Cierra SEC-005.
- **Esquemas:** enums como texto, `required` y `nullable` correctos, y **todas** las respuestas de error declaradas en OpenAPI. Lo que no se declara, el frontend no lo ve.
- **Idioma:** los mensajes salen en español en el MVP.
- **CORS** (solo si la web va en otro origen), con orígenes explícitos en `Cors:AllowedOrigins`:

```text
Access-Control-Allow-Headers:  Authorization, Content-Type, Idempotency-Key, If-Match, X-Booking-Token
Access-Control-Expose-Headers: ETag, Location, Retry-After
```

Los hubs no necesitan nada más: se conectan directamente por WebSocket, sin la petición `negotiate`, y CORS no se aplica a esa conexión (comprobado en Chromium desde otro origen).

### 3.3 Idempotencia

`IdempotencyFilter` (02 §9.4.a) sobre `platform.idempotency_requests`:

```sql
CREATE TABLE platform.idempotency_requests (
    scope         text        NOT NULL,              -- 'bookings.hold', 'bookings.checkout', 'bookings.cancel'
    caller_key    text        NOT NULL,              -- userId, id de la reserva del token, o 'anon' en el primer hold
    key           uuid        NOT NULL,              -- lo genera el cliente; al ser aleatorio, nadie lo adivina
    request_hash  text        NOT NULL,              -- SHA-256 de ruta + cuerpo
    status        text        NOT NULL CHECK (status IN ('InProgress','Completed')),
    status_code   int, response_body jsonb, response_location text,
    created_at    timestamptz NOT NULL,
    PRIMARY KEY (scope, caller_key, key)
);
CREATE INDEX ix_idempotency_created ON platform.idempotency_requests (created_at);
```

| Caso | Respuesta |
|---|---|
| Falta la cabecera | `400 Idempotency.KeyMissing` |
| Misma clave y mismo cuerpo, ya terminada | La respuesta original, con `Idempotency-Replayed: true` |
| Misma clave, aún en curso | `409 Idempotency.InProgress`. A los 60 s se da por abandonada y se vuelve a ejecutar |
| Misma clave y otro cuerpo | `422 Idempotency.KeyReused` |

Una respuesta repetida lleva el `serverTimeUtc` de la original. Por eso, si llega `Idempotency-Replayed: true`, el cliente pide de nuevo `GET /bookings/{bookingId}` antes de mostrar el contador (05 §4.4).

No se guardan las respuestas `5xx`: se borra la fila para que el reintento funcione. Se limpian a las `{IdempotencyRetentionHours}` (24 h). El `bookingToken` **no se guarda** en `response_body`: al repetir, se vuelve a firmar (§4.5.4) y sale idéntico.

El check-in no usa esta tabla: guarda su clave en `check_in_attempts`, en la misma transacción que marca el boleto. Así, ni una caída a mitad puede convertir un "válido" en un "ya utilizado".

### 3.4 Tablas técnicas de cada esquema

Cada módulo con escritura tiene `outbox_messages` e `inbox_messages` (forma exacta en 02 §12.5) y `audit_log`:

```sql
CREATE TABLE <modulo>.audit_log (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    occurred_at timestamptz NOT NULL, actor_id uuid, actor_name text, ip inet, trace_id text,
    entity text NOT NULL, entity_id text NOT NULL, action text NOT NULL,   -- Created | Updated | Deleted
    before jsonb, after jsonb
);
CREATE INDEX ix_audit_entity ON <modulo>.audit_log (entity, entity_id, occurred_at DESC);
```

**Los datos personales no entran en `before` ni en `after`.** El interceptor guarda `***` en las propiedades marcadas como personales: `email`, `full_name` y `phone` en Users, `contact_email`, `contact_name` y `contact_phone` en Bookings, y `recipient` en Notifications. Se ve que cambiaron, pero no su valor. Sin esto, al anonimizar una cuenta (RN-USR-010) su correo seguiría en la auditoría. Una prueba edita una cuenta y comprueba que el correo no aparece en `audit_log`.

### 3.5 Dinero

Compilado y ejecutado con los números de 01 Anexo B (total de 580.00 DOP; 123.455 da 123.46 al centavo y 123.45 da 123 al peso; sumar DOP y EUR lanza excepción):

```csharp
public readonly record struct Money(decimal Amount, Currency Currency)
{
    public static Money Zero(Currency currency) => new(0m, currency);
    public static Money operator +(Money a, Money b) { EnsureSame(a, b); return new(a.Amount + b.Amount, a.Currency); }
    public static Money operator -(Money a, Money b) { EnsureSame(a, b); return new(a.Amount - b.Amount, a.Currency); }
    public Money Multiply(int quantity) => new(Amount * quantity, Currency);

    /// Redondea al incremento indicado (1 peso, 5 pesos…) o, por defecto, a la unidad menor de la moneda.
    public Money Round(MidpointRounding mode = MidpointRounding.AwayFromZero, decimal? increment = null)
    {
        var step = increment ?? (decimal)Math.Pow(10, -Currency.MinorUnit);
        return new(Math.Round(Amount / step, 0, mode) * step, Currency);
    }

    public bool IsNegative => Amount < 0m;
    public long ToMinorUnits() => (long)(Round().Amount * (decimal)Math.Pow(10, Currency.MinorUnit)); // solo en el adaptador de la pasarela

    private static void EnsureSame(Money a, Money b)
    {
        if (a.Currency != b.Currency)
            throw new InvalidOperationException($"No se pueden operar {a.Currency} y {b.Currency}.");
    }
}
```

`Currency` es un catálogo cerrado (`DOP`, `USD` y `EUR`, con 2 decimales). Ojo: cada pasarela decide si espera pesos o centavos; esa conversión se queda en su adaptador.

### 3.6 Definition of Done

**Por PR:** la de 02 §10 (compila sin avisos, tests, `.http`, migración en el mismo PR, OpenAPI y ADR si procede).

**Por módulo**, además:

1. Todas las RN marcadas MVP del módulo tienen al menos un test que las nombra: `[Trait("RN", "RN-SHW-006")]`. Un script lista las que faltan.
2. Cada consulta Dapper tiene su test de integración contra PostgreSQL real.
3. Los eventos publicados y consumidos tienen test de entrega duplicada (el efecto ocurre una sola vez).
4. Los endpoints están probados con: éxito, sin sesión, sin permiso y, si aplica, complejo ajeno.
5. Hay datos semilla de desarrollo y el recorrido se puede hacer desde el archivo `.http`.
6. Se actualiza 01 si apareció una regla nueva o cambió una.

---

## 4. Diseño por módulo

> El DDL es el **objetivo**: en la práctica lo genera EF Core y estas líneas son lo que hay que comprobar en cada migración. Todos los bloques SQL de las secciones 3 y 4 **se crean sin errores en PostgreSQL 16.15** sobre una base vacía (con tablas mínimas en lugar de las actuales de Movies). No se han probado en la 18, que es la versión del proyecto, ni la migración de los datos existentes. Extensiones necesarias: `citext`, `pg_trgm` y `btree_gist`. Cada módulo crea además las tablas técnicas de §3.4.

### 4.1 Movies (corrección del módulo existente)

**Objetivo:** pasar del catálogo actual al ciclo editorial de 01 §6.1 y §12. Se hace en E10, sobre un módulo que ya funciona (E1–E9).

**Dominio**

| Elemento | Cambio |
|---|---|
| `Movie` (agregado) | Estados `Draft → Published ⇄ Archived`. `Publish()` devuelve **todos** los campos que faltan (RN-MOV-010). `Archive()`, `Restore()`, `ChangeRuntime()`, `SetClassification()`. Desaparecen `Activate`, `Deactivate`, `ChangeStatus` y el borrado duplicado (DDD-001, DDD-003, BUG-016) |
| `MovieTitle` (VO) | `LocalTitle` + `OriginalTitle?`. Normalización sin acentos ni signos (RN-MOV-002, 003, 022) |
| `Classification` (VO) | `{System, Code, MinimumAge, Restriction, AccompaniedBelowAge?}`, sin valor por defecto. Sustituye al enum MPAA (RN-MOV-008, DDD-009) |
| `MovieGenre` | Referencia por `GenreId`, no por objeto (DDD-002) |
| `Genre` (agregado) | Nombre único normalizado (RN-MOV-013) |

**DDL** (sobre las tablas actuales, migración `MoviesV2`):

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE movies.classifications (              -- datos de referencia (01 Anexo A)
    system text, code text, min_age int NOT NULL, description text NOT NULL,
    restriction text NOT NULL CHECK (restriction IN ('None','Advisory','AccompaniedBelowAge','Restricted')),
    accompanied_below_age int,
    PRIMARY KEY (system, code)
);
-- movies.movies (columnas que cambian)
--   title             → local_title varchar(200) NOT NULL ;  + original_title varchar(200)
--   normalized_title  → se recalcula sin acentos ;           + normalized_original_title
--   release_year      → production_year int NOT NULL ;        + local_release_date date
--   duration_minutes  → runtime_minutes int CHECK (runtime_minutes BETWEEN 1 AND 600)
--   language_code/name→ original_language char(2)
--   country           → countries char(2)[] NOT NULL DEFAULT '{}'
--   age_rating (int)  → classification_system text, classification_code text (NULL en borrador)
--   status (int)      → text CHECK (status IN ('Draft','Published','Archived'))
CREATE UNIQUE INDEX ux_movies_title_year ON movies.movies (normalized_title, production_year);
CREATE INDEX ix_movies_status_release ON movies.movies (status, local_release_date);
CREATE INDEX ix_movies_title_trgm ON movies.movies USING gin (normalized_title gin_trgm_ops);
CREATE INDEX ix_movies_original_trgm ON movies.movies USING gin (normalized_original_title gin_trgm_ops);
CREATE UNIQUE INDEX ux_genres_name ON movies.genres (normalized_name);
```

La normalización se hace **en C#** (`Normalize(FormD)` sin marcas diacríticas) y se guarda. Así la búsqueda no necesita la extensión `unaccent` en cada consulta y la misma función sirve para comparar y para guardar.

**API pública** (`IMoviesApi`): `GetForSchedulingAsync(movieId)` → `{ Id, LocalTitle, RuntimeMinutes, LocalReleaseDate, Status, Classification, PosterUrl }`, y `GetManyAsync(ids)` para componer la cartelera.

**Endpoints públicos**

| Método y ruta | Respuesta | Notas |
|---|---|---|
| `GET /movies?search=&genreId=&page=&pageSize=` | Página de `{id, slug, localTitle, originalTitle, posterUrl, runtimeMinutes, classification, genres[]}` | Solo `Published` (RN-MOV-021, 022) |
| `GET /movies/coming-soon?page=&pageSize=` | Igual, con `localReleaseDate` | Publicadas con estreno futuro |
| `GET /movies/{movieId}` | Ficha completa con `slug`, sinopsis, tráiler y reparto | `404` si no está publicada |
| `GET /genres` | `[{id, name}]` | Solo activos (RN-MOV-012) |

`slug` se calcula a partir del título y **no se guarda ni identifica nada**: la web usa `/peliculas/{slug}-{id}` y solo cuenta el `id`. Así cambiar un título no rompe enlaces.

**Endpoints de backoffice** (permiso `catalog.write`)

| Método y ruta | Cuerpo → respuesta | Errores propios |
|---|---|---|
| `GET /admin/movies?search=&status=&genreId=&page=&pageSize=` | → página con `status` y `missingToPublish[]` | |
| `POST /admin/movies` | `{localTitle, productionYear, originalTitle?, synopsis?, runtimeMinutes?, localReleaseDate?, originalLanguage?, countries?, classification?, posterUrl?, trailerUrl?, genreIds?}` → `201` | `409 Movie.Duplicate` |
| `GET /admin/movies/{movieId}` | → detalle con `version` | |
| `PUT /admin/movies/{movieId}` | Los datos editoriales → `204` | `409 Movie.Duplicate`, `409 Movie.InvalidTransition` (archivada) |
| `DELETE /admin/movies/{movieId}` | → `204` | `409 Movie.Delete.NotDraft`, `409 Movie.Delete.AlreadyScheduled` (RN-MOV-017) |
| `PUT /admin/movies/{movieId}/runtime` | `{runtimeMinutes}` → `204` | Publica `MovieRuntimeChangedV1` si estaba publicada |
| `PUT /admin/movies/{movieId}/genres` | `{genreIds[]}` → `204` (reemplaza la lista) | `422 Movie.Genre.Inactive` |
| `PUT /admin/movies/{movieId}/cast` | `{cast:[{personName, role, characterName?, order}]}` → `204` (reemplaza) | |
| `POST /admin/movies/{movieId}/publish` | → `204` | `422 Movie.Publish.Incomplete` con `missingFields[]` |
| `POST /admin/movies/{movieId}/archive` | `{cancelFutureShowtimes: false}` → `204` | `409 Movie.Archive.HasFutureSales` con `showtimes[]` |
| `POST /admin/movies/{movieId}/restore` | → `204` | `409 Movie.InvalidTransition` |
| `GET /admin/classifications` | → catálogo del sistema configurado | |
| `GET /admin/genres?includeInactive=` · `POST /admin/genres` · `PUT /admin/genres/{genreId}` | `{name}` | `409 Genre.Duplicate` |
| `POST /admin/genres/{genreId}/activate` · `/deactivate` | → `204` | |

Géneros y reparto se editan **reemplazando la lista entera**: el formulario del backoffice los envía juntos y se evitan ocho endpoints de añadir y quitar. Los comandos actuales `ManageGenres` y `ManageCast` se reescriben así.

**Archivar con funciones futuras** (RN-MOV-014): Movies pregunta a `IShowtimesApi.GetFutureShowtimesAsync(movieId)`, que indica cuáles tienen ventas. Sin ventas, archiva. Con ventas y sin confirmación, `409`. Con `cancelFutureShowtimes: true`, archiva y publica `MovieArchivedV1`; Showtimes cancela las funciones y Bookings reembolsa. Este último tramo se completa en S14.

**Publica:** `MovieRuntimeChangedV1`, `MovieArchivedV1`. **Consume:** nada. **Tareas:** solo el outbox.
**Configuración** (`Movies`): `ClassificationSystem`, `AllowedMediaHosts[]` (SEC-006), `RequireDistributor=false`.

**Tests clave:** todas las transiciones válidas e inválidas de 01 §6.1; `Publish` devuelve la lista completa de lo que falta; "Acción" y "accion" chocan; dos ediciones simultáneas → una `409`; la búsqueda "amelie" encuentra "Amélie"; un anónimo no ve borradores.

**DoD:** §3.6 + cerrados DDD-001…010 y BUG-016 + migración probada con los datos semilla antiguos.

---

### 4.2 Cinemas

**Objetivo:** complejos, salas y **layouts versionados e inmutables** (HU-11).

**Agregados**

| Agregado | Contenido | Reglas |
|---|---|---|
| `Cinema` | Código, nombre, dirección, zona IANA, moneda, horario por día, parámetros del complejo, estado `Active/Closed` | RN-VEN-001, 002, 003 |
| `Auditorium` | Nombre, tipo, formatos, minutos de publicidad y limpieza, estado, ventanas de mantenimiento, `current_layout_id` | RN-VEN-004, 005, 013, 014 |
| `SeatLayout` | Versión, estado `Draft/Published/Retired`, butacas con posición, tipo y pareja, capacidad | RN-VEN-006, 007, 008, 010, 011, 016 |

`SeatLayout` es un agregado propio y no parte de `Auditorium`: tiene cientos de butacas y su ciclo de vida es otro. `UnderMaintenance` **no se guarda** como estado: se deduce de las ventanas, y así no hace falta ninguna tarea que lo cambie.

```sql
CREATE TABLE cinemas.cinemas (
    id uuid PRIMARY KEY,
    code varchar(10) NOT NULL UNIQUE, name varchar(100) NOT NULL UNIQUE,
    address varchar(200) NOT NULL, city varchar(100) NOT NULL, country_code char(2) NOT NULL,
    time_zone_id text NOT NULL, currency char(3) NOT NULL,
    status text NOT NULL CHECK (status IN ('Active','Closed')),
    business_day_cutoff time NOT NULL DEFAULT '05:00',
    online_sales_close_offset_min int NOT NULL DEFAULT 10,
    max_overrun_after_closing_min int NOT NULL DEFAULT 60,
    check_in_opens_before_min int NOT NULL DEFAULT 60,
    check_in_closes_after_min int NOT NULL DEFAULT 30
);
CREATE TABLE cinemas.operating_hours (
    cinema_id uuid REFERENCES cinemas.cinemas, day_of_week smallint CHECK (day_of_week BETWEEN 0 AND 6),
    opens_at time NOT NULL, closes_at time NOT NULL,      -- closes_at <= opens_at ⇒ cierra al día siguiente
    PRIMARY KEY (cinema_id, day_of_week)
);
CREATE TABLE cinemas.auditoriums (
    id uuid PRIMARY KEY, cinema_id uuid NOT NULL REFERENCES cinemas.cinemas,
    name varchar(50) NOT NULL,
    type text NOT NULL CHECK (type IN ('Standard','Vip','Imax','FourDx')),
    supported_formats text[] NOT NULL CHECK (cardinality(supported_formats) > 0),
    default_ads_min int NOT NULL DEFAULT 20 CHECK (default_ads_min BETWEEN 0 AND 60),
    default_cleaning_min int NOT NULL DEFAULT 15 CHECK (default_cleaning_min BETWEEN 0 AND 120),
    status text NOT NULL CHECK (status IN ('Active','Inactive')),
    current_layout_id uuid,
    UNIQUE (cinema_id, name)
);
CREATE TABLE cinemas.auditorium_maintenance (
    id uuid PRIMARY KEY, auditorium_id uuid NOT NULL REFERENCES cinemas.auditoriums,
    from_utc timestamptz NOT NULL, to_utc timestamptz NOT NULL, reason varchar(300) NOT NULL,
    CHECK (from_utc < to_utc)
);
CREATE TABLE cinemas.seat_layouts (
    id uuid PRIMARY KEY, auditorium_id uuid NOT NULL REFERENCES cinemas.auditoriums,
    version int NOT NULL, status text NOT NULL CHECK (status IN ('Draft','Published','Retired')),
    capacity int NOT NULL DEFAULT 0, published_at timestamptz,
    seat_style text NOT NULL DEFAULT 'Rocker' CHECK (seat_style IN ('Rocker','Recliner')),   -- qué butaca se dibuja
    seat_spacing text NOT NULL DEFAULT 'Even' CHECK (seat_spacing IN ('Even','Pairs')),      -- solo visual (09 §4.1)
    UNIQUE (auditorium_id, version)
);
CREATE UNIQUE INDEX ux_layouts_one_draft ON cinemas.seat_layouts (auditorium_id) WHERE status = 'Draft';
CREATE TABLE cinemas.seats (
    id uuid PRIMARY KEY, layout_id uuid NOT NULL REFERENCES cinemas.seat_layouts ON DELETE CASCADE,
    row_label varchar(3) NOT NULL, number int NOT NULL CHECK (number > 0),
    grid_x int NOT NULL, grid_y int NOT NULL,
    seat_type text NOT NULL CHECK (seat_type IN ('Standard','Preferred','Vip','WheelchairSpace','Companion')),
    paired_seat_id uuid,
    UNIQUE (layout_id, row_label, number), UNIQUE (layout_id, grid_x, grid_y)
);
```

**API pública** (`ICinemasApi`): `GetAuditoriumForSchedulingAsync(auditoriumId)` (sala, formatos, mantenimiento, horario, zona, moneda, parámetros y layout vigente), `GetLayoutAsync(layoutId)` (se puede cachear sin caducidad: es inmutable) y `GetCinemasAsync(ids)`.

**Endpoints públicos**

| Método y ruta | Respuesta |
|---|---|
| `GET /cinemas?city=` | `[{id, code, name, city, address, timeZoneId, currency}]`, solo activos |
| `GET /cinemas/{cinemaId}` | Detalle con horario y salas (nombre, tipo, formatos) |

**Endpoints de backoffice** (permiso `cinemas.manage` ⓒ)

| Método y ruta | Cuerpo → respuesta | Errores propios |
|---|---|---|
| `GET /admin/cinemas` | → los complejos del alcance, incluidos los cerrados | |
| `POST /admin/cinemas` (solo `Admin`) | `{code, name, address, city, countryCode, timeZoneId, currency}` → `201` | `409 Cinema.Duplicate`, `422 Cinema.InvalidTimeZone` |
| `GET /admin/cinemas/{cinemaId}` | → detalle con parámetros y `version` | |
| `PUT /admin/cinemas/{cinemaId}` | Datos y parámetros → `204`. `timeZoneId` y `currency` no cambian si ya hubo funciones | `409 Cinema.HasShowtimes` |
| `PUT /admin/cinemas/{cinemaId}/operating-hours` | `{days:[{dayOfWeek, opensAt, closesAt}]}` → `204` | |
| `POST /admin/cinemas/{cinemaId}/close` · `/reopen` | → `204` | `409 Cinema.HasFutureShowtimes` |
| `GET /admin/cinemas/{cinemaId}/auditoriums` | → lista con capacidad y estado | |
| `POST /admin/cinemas/{cinemaId}/auditoriums` | `{name, type, supportedFormats[], defaultAdsMinutes?, defaultCleaningMinutes?}` → `201` | `409 Auditorium.Duplicate` |
| `GET /admin/auditoriums/{auditoriumId}` · `PUT` igual | → detalle, versiones de layout y mantenimientos | |
| `POST /admin/auditoriums/{auditoriumId}/maintenance` | `{fromLocal, toLocal, reason}` → `201 {id, conflictingShowtimes[]}` | |
| `DELETE /admin/auditoriums/{auditoriumId}/maintenance/{maintenanceId}` | → `204` | |
| `POST /admin/auditoriums/{auditoriumId}/decommission` · `/reactivate` | → `204` | `409 Auditorium.HasFutureShowtimes` |
| `POST /admin/auditoriums/{auditoriumId}/layouts` | `{copyFromLayoutId}` o `{plan, numbering, seatStyle, seatSpacing}` → `201` borrador con sus butacas. `plan` es el texto de [09 §4](09-demo-visual-y-flujo-de-reserva.md#4-una-sala-es-un-texto) | `409 SeatLayout.DraftExists`, `422 SeatLayout.InvalidPlan` con `lines[]` |
| `GET /admin/layouts/{layoutId}` | → `{id, auditoriumId, layoutNumber, status, capacity, columns, rows, seatStyle, seatSpacing, version, seats[]}` | |
| `PUT /admin/layouts/{layoutId}/seats` | `{seatStyle, seatSpacing, seats:[{seatId, rowLabel, number, gridX, gridY, seatType, pairedSeatId?}]}` → `204` (reemplaza). El `seatId` lo genera el editor | `409 SeatLayout.NotDraft`, `422 SeatLayout.DuplicateSeat` con `seatIds[]` |
| `POST /admin/layouts/{layoutId}/publish` | → `204`; retira la versión anterior si ninguna función futura la usa | `422 SeatLayout.Empty`, `422 SeatLayout.WheelchairWithoutCompanion` con `seatIds[]` |
| `DELETE /admin/layouts/{layoutId}` | → `204` | `409 SeatLayout.NotDraft` |

**Publica y consume:** ningún evento en el MVP. Quien necesita datos de salas los pide.
**Tests clave:** horario que cruza la medianoche; un layout publicado no se puede modificar; silla de ruedas sin acompañante contigua; un `CinemaManager` de otro complejo recibe `403`; el mantenimiento devuelve las funciones afectadas.
**DoD:** §3.6 + un `CinemaManager` con alcance crea sala y layout desde el `.http`, y un intento sobre otro complejo falla.

---

### 4.3 Showtimes

**Objetivo:** programar sin solapes, publicar con todo validado y mostrar la cartelera (HU-01, 02, 12 y 13).

**Agregado `Showtime`.** Estados persistidos: `Draft`, `Published`, `Cancelled`. Los demás (`OnSale`, `InProgress`, `Finished`…) se calculan con el reloj (01 §6.3). Guarda la **foto** de duración, publicidad y limpieza (RN-SHW-023).

- `ShowtimeTimes` (VO): calcula los instantes (RN-SHW-005) y `BusinessDate` (RN-SHW-011) desde la hora local y la zona. Rechaza horas que no existen por el cambio de horario y, si la hora es ambigua, toma la primera.
- `ShowtimeSchedulingPolicy` (servicio de dominio): recibe película, sala, horario y mantenimiento ya cargados y devuelve **todos** los incumplimientos, no solo el primero.

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE showtimes.showtimes (
    id uuid PRIMARY KEY,
    movie_id uuid NOT NULL, cinema_id uuid NOT NULL, auditorium_id uuid NOT NULL,   -- sin FK: otros módulos
    layout_id uuid,                                                                  -- se fija al publicar (RN-SHW-015)
    format text NOT NULL, version_kind text NOT NULL CHECK (version_kind IN ('Original','Dubbed','Subtitled')),
    audio_language char(2) NOT NULL, subtitle_language char(2),
    starts_at_local timestamp NOT NULL, time_zone_id text NOT NULL, business_date date NOT NULL,
    starts_at_utc timestamptz NOT NULL, feature_starts_at_utc timestamptz NOT NULL,
    ends_at_utc timestamptz NOT NULL, occupied_until_utc timestamptz NOT NULL,
    ads_minutes int NOT NULL, runtime_minutes int NOT NULL, cleaning_minutes int NOT NULL,
    sales_opens_at_utc timestamptz, online_closes_at_utc timestamptz NOT NULL,
    is_premiere boolean NOT NULL DEFAULT false,
    status text NOT NULL CHECK (status IN ('Draft','Published','Cancelled')),
    pending_runtime_minutes int,                                                     -- conflicto por RN-MOV-015
    from_price numeric(12,2), currency char(3),                                      -- precio "desde" (RN-PRC-017)
    cancellation_reason text, cancellation_notes varchar(500), cancelled_by uuid, cancelled_at timestamptz,
    CHECK (version_kind <> 'Subtitled' OR subtitle_language IS NOT NULL),
    CHECK (starts_at_utc < occupied_until_utc),
    CHECK (status <> 'Cancelled' OR cancellation_reason IS NOT NULL),
    CONSTRAINT ex_showtimes_no_overlap EXCLUDE USING gist (
        auditorium_id WITH =, tstzrange(starts_at_utc, occupied_until_utc, '[)') WITH &&
    ) WHERE (status <> 'Cancelled')
);
CREATE INDEX ix_showtimes_billboard ON showtimes.showtimes (cinema_id, business_date, starts_at_utc) WHERE status = 'Published';
CREATE INDEX ix_showtimes_movie ON showtimes.showtimes (movie_id, starts_at_utc) WHERE status <> 'Cancelled';
```

> **Ejecutado en PostgreSQL 16.15** con una versión reducida de la tabla: una función que se solapa falla con `23P01`; otra que empieza justo al terminar la limpieza entra; y alargar una función 24 minutos sobre la siguiente también falla con `23P01`.

El handler comprueba antes el solape para dar un mensaje útil (`conflictingShowtimeId`), pero quien lo **garantiza** es la restricción: `23P01` se traduce a `409 Showtime.Overlap`.

**API pública** (`IShowtimesApi`): `GetFutureShowtimesAsync(movieId | auditoriumId | cinemaId)`, con indicador de ventas; `WasEverScheduledAsync(movieId)`; `IsLayoutInUseAsync(layoutId)`.

**Endpoints públicos**

| Método y ruta | Respuesta |
|---|---|
| `GET /cinemas/{cinemaId}/showtimes?date=2027-05-13` | **Cartelera**: `{businessDate, timeZoneId, movies:[{movie, showtimes:[{id, startsAtLocal, startsAtUtc, auditorium, format, version, fromPrice, onSale, soldOut}]}], nextBusinessDateWithShowtimes}`. Sin `date`, la fecha operativa de hoy en ese complejo |
| `GET /movies/{movieId}/showtimes?cinemaId=&from=&to=` | `[{businessDate, cinema, showtimes[]}]`; máximo 14 días |
| `GET /showtimes/{showtimeId}` | Detalle para el inicio de la compra: película, clasificación, complejo, sala, horarios, versión, `salesStatus` |

`soldOut` sale de `IBookingsApi.GetAvailabilityAsync(ids)`, con caché de unos segundos. La cartelera completa se cachea 30 s con HybridCache y se invalida por etiqueta al publicar o cancelar.

**Endpoints de backoffice**

| Método y ruta | Permiso | Cuerpo → respuesta | Errores propios |
|---|---|---|---|
| `GET /admin/cinemas/{cinemaId}/schedule?from=&to=` | `showtimes.manage` ⓒ | → parrilla por sala: funciones, bloque de limpieza y mantenimientos | |
| `POST /admin/showtimes` | `showtimes.manage` ⓒ | `{movieId, auditoriumId, startsAtLocal, format, versionKind, audioLanguage, subtitleLanguage?, adsMinutes?, cleaningMinutes?, isPremiere?, salesOpensAtLocal?}` → `201` borrador | `409 Showtime.Overlap` con `conflictingShowtimeId`, `422 Showtime.MovieNotPublished`, `.FormatNotSupported`, `.BeforeRelease`, `.AuditoriumUnavailable`, `.OutsideOperatingHours`, `.TooSoon`, `.InvalidStartTime`, `.InvalidLocalTime` |
| `GET /admin/showtimes/{showtimeId}` | `showtimes.manage` ⓒ | → detalle con `hasSales` y `version` | |
| `PUT /admin/showtimes/{showtimeId}` | `showtimes.manage` ⓒ | Igual que el alta → `204` | Los del alta + `409 Showtime.HasSales` (RN-SHW-017) |
| `DELETE /admin/showtimes/{showtimeId}` | `showtimes.manage` ⓒ | → `204` | `409 Showtime.NotDraft` |
| `POST /admin/showtimes/{showtimeId}/publish` | `showtimes.publish` ⓒ | → `204` | Los del alta + `422 Showtime.NoApplicablePrice`, `422 Showtime.NoPublishedLayout` |
| `POST /admin/showtimes/{showtimeId}/cancel` | `showtimes.cancel` ⓒ | `{reason, notes?}` → `202` | `403 Showtime.Cancel.RequiresManager` (con ventas), `422 Showtime.Cancel.ReasonRequired`, `409 Showtime.Cancel.AlreadyFinished` |
| `GET /admin/showtimes/{showtimeId}/cancellation-impact` | `showtimes.cancel` ⓒ | → `{bookings, tickets, refundTotal}`, para el aviso previo a cancelar | |
| `GET /admin/showtimes/conflicts?cinemaId=` | `showtimes.manage` ⓒ | → `[{showtimeId, kind: RuntimeChanged \| Maintenance, detail}]` | |
| `POST /admin/showtimes/{showtimeId}/acknowledge-runtime` | `showtimes.manage` ⓒ | → `204`: aplica la duración nueva cuando ya cabe | `409 Showtime.Overlap` |
| `POST /admin/showtimes/{showtimeId}/use-current-layout` | `showtimes.manage` ⓒ | → `204`: pasa la función a la versión vigente del plano (RN-VEN-012). Es la única forma de cambiarla | `409 Showtime.HasSales` |

**Cambio de duración de la película** (RN-MOV-015): al recibir `MovieRuntimeChangedV1`, por cada función futura se intenta recalcular dentro de un *savepoint*. Si cabe, se actualiza. Si PostgreSQL responde `23P01`, la función **se queda como estaba**, se guarda `pending_runtime_minutes` y aparece en `conflicts`. Nunca se mueve sola.

**¿Tiene ventas?** Para editar una función publicada hay una carrera: alguien puede bloquear butacas entre la pregunta y el cambio. Se resuelve así: Showtimes pide a `IBookingsApi.TryFreezeAsync(showtimeId)` que detenga los holds nuevos (guarda `sales_frozen_until_utc` = ahora + 2 min en la instantánea, bajo el mismo *advisory lock* que usa el hold). Si hay butacas `Held` o `Sold`, devuelve `false` y la edición falla con `Showtime.HasSales`. `ShowtimeRescheduledV1` descongela la venta con los datos nuevos. Si la edición falla o el proceso se cae, la congelación caduca sola.

**Publica:** `ShowtimePublishedV1`, `ShowtimeRescheduledV1`, `ShowtimeCancelledV1`. **Consume:** `MovieRuntimeChangedV1`, `MovieArchivedV1`.
**Configuración** (`Showtimes`): `StartTimeGranularityMinutes=5`, `MinLeadTimeMinutes=60`, `MinFeatureRuntimeMinutes=40`.

**Tests clave:** tabla de tiempos con trasnoche (00:30 del sábado → fecha operativa viernes); zona con cambio de horario (`Europe/Madrid`: hora inexistente y hora ambigua); dos altas solapadas **simultáneas** → solo una entra; publicar sin tarifa; cancelar dos veces no repite el evento.
**DoD:** §3.6 + la cartelera de un complejo y una fecha se ve desde un anónimo.

---

### 4.4 Pricing

**Objetivo:** precio determinista, versionado y explicable (HU-05 y HU-14).

| Elemento | Qué es | Reglas |
|---|---|---|
| `TicketType` | `ADULT`, `CHILD`, `SENIOR`, `COMPANION`; rango de edad y si exige acreditación | RN-PRC-008, 010 |
| `PriceList` (agregado) | Tarifario de un complejo con vigencia, `Draft/Published/Retired`, y sus reglas | RN-PRC-002, 004, 005 |
| `PriceRule` | Condiciones opcionales + `BasePrice` o `Surcharge` | RN-PRC-003, 011, 012 |
| `FeePolicy`, `TaxPolicy` | Cargo por servicio e impuestos por complejo y país, con vigencia | RN-PRC-013, 014 |
| `PriceQuote` (VO) | Líneas, cargos, impuestos, total, versión de la tarifa y regla aplicada en cada paso | RN-PRC-006, 015, 018 |

**Motor** (función pura, sin BD ni reloj):

1. Filtra las reglas del tarifario que cumplen el `PricingContext` (formato, tipo de sala, día y hora **locales**).
2. Para cada butaca y tipo de boleto, elige el `BasePrice` **más específico** (más condiciones informadas); si empatan, el de mayor `priority`.
3. Suma el `Surcharge` del tipo de butaca, salvo que la regla base ya fijara ese tipo (precio cerrado, RN-PRC-011).
4. Redondea por línea, añade el cargo por servicio, desglosa el impuesto y suma.

Al publicar, se buscan **pares de reglas ambiguas**: misma especificidad y prioridad, y condiciones compatibles. Si hay alguna, `422 PriceList.AmbiguousRules` con los pares.

```sql
CREATE TABLE pricing.ticket_types (
    code varchar(20) PRIMARY KEY, name varchar(50) NOT NULL,
    min_age int, max_age int, requires_id boolean NOT NULL, is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE pricing.price_lists (
    id uuid PRIMARY KEY, cinema_id uuid NOT NULL, name varchar(100) NOT NULL, version int NOT NULL,
    status text NOT NULL CHECK (status IN ('Draft','Published','Retired')),
    valid_from date NOT NULL, valid_to date, currency char(3) NOT NULL,
    UNIQUE (cinema_id, version),
    CONSTRAINT ex_price_lists_one_active EXCLUDE USING gist (
        cinema_id WITH =, daterange(valid_from, valid_to, '[]') WITH &&
    ) WHERE (status = 'Published')
);
CREATE TABLE pricing.price_rules (
    id uuid PRIMARY KEY, price_list_id uuid NOT NULL REFERENCES pricing.price_lists ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('BasePrice','Surcharge')),
    ticket_type varchar(20), format text, auditorium_type text, seat_type text,      -- NULL = cualquiera
    days_of_week smallint[], day_part varchar(30),
    amount numeric(12,2) NOT NULL CHECK (amount >= 0), priority int NOT NULL DEFAULT 0,
    CHECK (kind <> 'BasePrice' OR ticket_type IS NOT NULL),
    CHECK (kind <> 'Surcharge' OR seat_type IS NOT NULL)
);
CREATE TABLE pricing.day_parts (cinema_id uuid, name varchar(30), from_time time NOT NULL, to_time time NOT NULL,
    PRIMARY KEY (cinema_id, name));
CREATE TABLE pricing.fee_policies (
    id uuid PRIMARY KEY, cinema_id uuid NOT NULL, mode text NOT NULL CHECK (mode IN ('PerTicket','PerOrder')),
    amount numeric(12,2) NOT NULL, refundable_on_customer_cancel boolean NOT NULL DEFAULT false,
    valid_from timestamptz NOT NULL, UNIQUE (cinema_id, valid_from));
CREATE TABLE pricing.tax_policies (
    id uuid PRIMARY KEY, country_code char(2) NOT NULL, applies_to text NOT NULL CHECK (applies_to IN ('Ticket','ServiceFee')),
    rate numeric(6,4) NOT NULL, included_in_price boolean NOT NULL, valid_from date NOT NULL,
    UNIQUE (country_code, applies_to, valid_from));
```

**API pública** (`IPricingApi`): `HasPriceForAsync(context)`, `GetFromPriceAsync(context)`, `GetTicketOptionsAsync(context, seatTypes, priceListId?)` y `QuoteAsync(context, lines, priceListId?)`.

**Precio congelado** (RN-PRC-006): al crear el hold, Bookings guarda el `price_list_id` vigente. Mientras dure el hold, cambiar los tipos de boleto recotiza **con esa versión**, aunque se publique otra.

**Elegibilidad** (RN-PRC-009): un tipo de boleto no se ofrece si su edad máxima es menor que la edad mínima de una clasificación `Restricted`. Con `CHILD` ≤ 11 y una película "18 restringida", no se ofrece.

**Endpoints** (todos de backoffice, permiso `pricing.manage`, que es global: 01 no da alcance por complejo a `PricingManager`). El cliente ve precios a través de Showtimes y Bookings.

| Método y ruta | Cuerpo → respuesta | Errores propios |
|---|---|---|
| `GET /admin/ticket-types` · `PUT /admin/ticket-types/{code}` | `{name, minAge?, maxAge?, requiresId, isActive}` (crea o edita) | `409 TicketType.AdultRequired` |
| `GET /admin/cinemas/{cinemaId}/price-lists` | → versiones con vigencia y estado | |
| `POST /admin/cinemas/{cinemaId}/price-lists` | `{name, validFrom, copyFromId?}` → `201` borrador | |
| `GET /admin/price-lists/{priceListId}` | → tarifario con reglas y `version` | |
| `PUT /admin/price-lists/{priceListId}` | `{name, validFrom, rules:[{kind, ticketTypeCode?, format?, auditoriumType?, seatType?, daysOfWeek?, dayPart?, amount, priority}]}` → `204` | `409 PriceList.NotDraft` |
| `POST /admin/price-lists/{priceListId}/publish` | → `204`; cierra la vigencia de la anterior el día previo | `422 PriceList.AmbiguousRules`, `422 PriceList.MissingAdultPrice`, `409 PriceList.PeriodOverlap` |
| `DELETE /admin/price-lists/{priceListId}` | → `204` | `409 PriceList.NotDraft` |
| `GET` · `PUT /admin/cinemas/{cinemaId}/day-parts` | `{dayParts:[{name, from, to}]}` | `422 DayPart.Overlap` |
| `GET` · `PUT /admin/cinemas/{cinemaId}/fee-policy` | `{mode, amount, refundableOnCustomerCancel}` | |
| `GET /admin/tax-policies` · `POST /admin/tax-policies` (solo `Admin`) | `{countryCode, appliesTo, rate, includedInPrice, validFrom}` | |
| `POST /admin/pricing/simulate` | `{priceListId, format, auditoriumType, startsAtLocal, lines:[{seatType, ticketTypeCode}]}` → la cotización con la regla aplicada en cada paso | `422 Pricing.NoPrice` |

`PriceList.MissingAdultPrice` significa: a un formato que ya tiene funciones publicadas dentro de la vigencia le falta precio de `ADULT` en algún día o franja. Los formatos sin funciones no bloquean. La respuesta de `publish` incluye además `warnings[]` con los casos de RN-PRC-021.

**Eventos:** ninguno en el MVP. **Tareas:** ninguna.
**Configuración** (`Pricing`): `RoundingMode=HalfUp`, `RoundingIncrement` por moneda, `ChildMaxAge=11`, `SeniorMinAge=60` (valores semilla de los tipos de boleto).

**Tests clave:** tabla con **01 Anexo B** (total 580.00 DOP, ITBIS 88.48 sumando las líneas); especificidad y prioridad; ambigüedad detectada al publicar; franja que cruza la medianoche; propiedad: el total siempre es la suma de las líneas y nunca es negativo.
**DoD:** §3.6 + el simulador reproduce el Anexo B paso a paso.

---

### 4.5 Bookings (inventario, reservas, boletos y check-in)

**Objetivo:** el corazón del sistema. Que ninguna butaca se venda dos veces y que cada cobro termine en boleto o en devolución (HU-03 a HU-09, HU-13 y HU-15).

#### 4.5.1 Dominio

| Elemento | Contenido | Reglas |
|---|---|---|
| `Booking` (agregado) | Líneas, cotización congelada, contacto, consentimientos, estado, vencimiento, intentos de pago, política de reembolso | RN-RES-001…026, RN-PAY-017 |
| `BookingLine` | Butaca, tipo de boleto, precio | RN-RES-015 |
| `Ticket` | Un boleto por línea: `Issued`, `CheckedIn`, `Voided` | RN-TKT-001…007 |
| `ISeatInventory` (puerto) | Bloquear, vender, liberar y bloquear por el gerente | RN-RES-002, 003, 004, 027 |
| `SeatSelectionPolicy` (servicio) | Accesibilidad y acompañantes; butaca huérfana en F2 | RN-RES-010, 012, 017 |
| `RefundPolicy` (VO) | Foto de la política al confirmar | RN-RES-023, RN-PAY-016, 017 |
| `ShowtimeSnapshot`, `LayoutSnapshot` | Copias locales de la función y del mapa | ADR-009 |

La máquina de estados es la de 01 §6.5 con **dos transiciones más**, necesarias para cumplir RN-RES-019 cuando el barrido ya marcó la reserva: `Expired → Confirmed` (pago tardío y butacas libres) y `Expired → ConfirmationFailed` (pago tardío y butacas vendidas). Conviene llevarlas a 01.

#### 4.5.2 DDL

```sql
CREATE TABLE bookings.showtime_snapshots (
    showtime_id uuid PRIMARY KEY, source_version bigint NOT NULL,          -- descarta eventos desordenados
    movie_id uuid NOT NULL, movie_title text NOT NULL, poster_url text,
    classification_code text NOT NULL, classification_min_age int NOT NULL,
    classification_restriction text NOT NULL, accompanied_below_age int,
    cinema_id uuid NOT NULL, cinema_name text NOT NULL, cinema_address text NOT NULL,
    auditorium_name text NOT NULL, auditorium_type text NOT NULL, layout_id uuid NOT NULL,
    format text NOT NULL, version_label text NOT NULL,
    starts_at_utc timestamptz NOT NULL, starts_at_local timestamp NOT NULL, time_zone_id text NOT NULL,
    ends_at_utc timestamptz NOT NULL, business_date date NOT NULL,
    sales_opens_at_utc timestamptz NOT NULL, online_closes_at_utc timestamptz NOT NULL,
    check_in_opens_at_utc timestamptz NOT NULL, check_in_closes_at_utc timestamptz NOT NULL,
    currency char(3) NOT NULL, status text NOT NULL CHECK (status IN ('Published','Cancelled')),
    sales_frozen_until_utc timestamptz,
    inventory_version bigint NOT NULL DEFAULT 0                            -- +1 en cada cambio de butacas; va en el mapa y en SeatsChanged
);
CREATE TABLE bookings.layout_snapshots (layout_id uuid PRIMARY KEY, capacity int NOT NULL,
    seat_style text NOT NULL, seat_spacing text NOT NULL, seats jsonb NOT NULL);

CREATE TABLE bookings.bookings (
    id uuid PRIMARY KEY, code char(8) UNIQUE,                              -- se asigna al confirmar
    showtime_id uuid NOT NULL REFERENCES bookings.showtime_snapshots,
    channel text NOT NULL CHECK (channel IN ('Online','BoxOffice')),
    customer_key text NOT NULL,                                            -- 'u:{userId}' o 'g:{id de su primera reserva}' (§4.5.4)
    customer_user_id uuid,
    contact_email citext, contact_name varchar(100), contact_phone varchar(20),
    status text NOT NULL CHECK (status IN ('Held','PaymentPending','Confirmed','Expired','Abandoned',
                                           'ConfirmationFailed','CancellationRequested','Refunded','RefundFailed')),
    price_list_id uuid NOT NULL, quote jsonb NOT NULL,
    currency char(3) NOT NULL, total numeric(12,2) NOT NULL CHECK (total >= 0),
    hold_expires_at_utc timestamptz NOT NULL, hold_extended boolean NOT NULL DEFAULT false,
    payment_attempts int NOT NULL DEFAULT 0, current_payment_id uuid,
    accessibility_declared boolean NOT NULL DEFAULT false, age_notice_accepted_at timestamptz,
    terms_version text, terms_accepted_at timestamptz, refund_policy jsonb,
    created_at timestamptz NOT NULL, confirmed_at timestamptz, cancelled_at timestamptz, cancellation_reason text,
    CHECK (status <> 'Confirmed' OR code IS NOT NULL)
);
CREATE UNIQUE INDEX ux_bookings_one_hold ON bookings.bookings (showtime_id, customer_key) WHERE status = 'Held';   -- RN-RES-008
CREATE INDEX ix_bookings_expiry ON bookings.bookings (hold_expires_at_utc) WHERE status IN ('Held','PaymentPending');
CREATE INDEX ix_bookings_showtime ON bookings.bookings (showtime_id, status);
CREATE INDEX ix_bookings_customer ON bookings.bookings (customer_user_id, created_at DESC) WHERE customer_user_id IS NOT NULL;

CREATE TABLE bookings.booking_lines (
    id uuid PRIMARY KEY, booking_id uuid NOT NULL REFERENCES bookings.bookings ON DELETE CASCADE,
    seat_id uuid NOT NULL, seat_label varchar(8) NOT NULL, seat_type text NOT NULL,
    ticket_type varchar(20) NOT NULL, unit_price numeric(12,2) NOT NULL, fee numeric(12,2) NOT NULL,
    UNIQUE (booking_id, seat_id)
);

CREATE TABLE bookings.seat_allocations (
    showtime_id uuid NOT NULL, seat_id uuid NOT NULL,
    booking_id uuid, status text NOT NULL CHECK (status IN ('Held','Sold','Blocked')),
    held_until_utc timestamptz, blocked_reason varchar(200), blocked_by uuid,
    PRIMARY KEY (showtime_id, seat_id),                                    -- RN-RES-002: aquí se impide la doble venta
    CHECK ((status = 'Held') = (held_until_utc IS NOT NULL)),
    CHECK ((status = 'Blocked') = (booking_id IS NULL))
);
CREATE INDEX ix_allocations_booking ON bookings.seat_allocations (booking_id) WHERE booking_id IS NOT NULL;

CREATE TABLE bookings.tickets (
    id uuid PRIMARY KEY, booking_id uuid NOT NULL REFERENCES bookings.bookings,
    showtime_id uuid NOT NULL, seat_id uuid NOT NULL, seat_label varchar(8) NOT NULL, ticket_type varchar(20) NOT NULL,
    status text NOT NULL CHECK (status IN ('Issued','CheckedIn','Voided')), token_version int NOT NULL DEFAULT 1,
    checked_in_at timestamptz, checked_in_by uuid, gate varchar(20)
);
CREATE UNIQUE INDEX ux_tickets_live_seat ON bookings.tickets (showtime_id, seat_id) WHERE status <> 'Voided';
CREATE INDEX ix_tickets_booking ON bookings.tickets (booking_id);
CREATE TABLE bookings.check_in_attempts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, ticket_id uuid, cinema_id uuid NOT NULL,
    at_utc timestamptz NOT NULL, by_user uuid NOT NULL, device varchar(60), gate varchar(20), result text NOT NULL,
    request_key uuid NOT NULL,
    UNIQUE (by_user, request_key)                                          -- repetir el mismo escaneo devuelve el mismo veredicto
);
```

`ux_tickets_live_seat` es una segunda red: aunque fallara el inventario, no podrían existir dos boletos vivos para la misma butaca.

#### 4.5.3 El hold, paso a paso

```csharp
// Bookings.Infrastructure — dentro de la transacción que abre el handler
private const string HoldSql = """
    SELECT pg_advisory_xact_lock(hashtextextended('showtime:' || @ShowtimeId::text, 0));

    DELETE FROM bookings.seat_allocations
     WHERE showtime_id = @ShowtimeId AND seat_id = ANY(@SeatIds)
       AND status = 'Held' AND held_until_utc <= @NowUtc;   -- expiración perezosa con el reloj inyectado

    INSERT INTO bookings.seat_allocations (showtime_id, seat_id, booking_id, status, held_until_utc)
    SELECT @ShowtimeId, s, @BookingId, 'Held', @HeldUntilUtc
      FROM unnest(@SeatIds) AS s
     ORDER BY s
    ON CONFLICT (showtime_id, seat_id) DO NOTHING
    RETURNING seat_id;
    """;

public async Task<IReadOnlyList<Guid>> TryHoldAsync(Guid showtimeId, IReadOnlyCollection<Guid> seatIds, Guid bookingId,
    DateTime nowUtc, DateTime heldUntilUtc, CancellationToken ct)
{
    var tx = db.Database.CurrentTransaction?.GetDbTransaction()
             ?? throw new InvalidOperationException("TryHoldAsync requiere una transacción activa.");
    using var grid = await tx.Connection!.QueryMultipleAsync(new CommandDefinition(HoldSql,
        new { ShowtimeId = showtimeId, SeatIds = seatIds.ToArray(), BookingId = bookingId, NowUtc = nowUtc, HeldUntilUtc = heldUntilUtc },
        transaction: tx, cancellationToken: ct));
    await grid.ReadAsync();                                // resultado del advisory lock
    return (await grid.ReadAsync<Guid>()).AsList();        // las que sí se consiguieron
}
```

> **Ejecutado contra PostgreSQL 16.15** (de forma secuencial): A bloquea 2 butacas; B pide 2, consigue 1 y deshace; siguen existiendo 2 filas; al vencer A, C obtiene ambas sin que intervenga ninguna tarea. La prueba con **dos sesiones simultáneas** está en 02 §9.1, y la prueba de carga es la historia BKG-08.

**`HoldSeatsHandler`:**

1. Carga la instantánea: publicada, en ventana de venta, sin congelar (RN-RES-001).
2. Valida cantidad (RN-RES-007), que las butacas existan en el layout y la accesibilidad (RN-RES-012).
3. Cotiza con todas las líneas en `ADULT` (`COMPANION` para las de acompañante) y fija `price_list_id`.
4. **Abre la transacción**, toma el *advisory lock* y relee el estado de la función.
5. Si el cliente tenía otra reserva `Held` en esta función, la abandona y libera sus butacas (RN-RES-008). Por eso puede pasar de F11 y F12 a F11, F12 y F13 sin chocar consigo mismo.
6. `TryHoldAsync`. Si consigue menos de las pedidas, `ROLLBACK` y `409` con `takenSeatIds` (RN-RES-003). La reserva anterior se conserva.
7. Suma 1 a `inventory_version`, guarda la reserva, hace *commit* y **después** avisa con `ISeatMapNotifier` (§4.5.7). Nunca antes: un `ROLLBACK` dejaría anunciada una butaca que nadie tiene.

**Orden de bloqueo, siempre el mismo:** primero el *advisory lock* de la función y después la fila de la reserva. Vale para el hold, la confirmación, el barrido y la cancelación. Al revés, el barrido y un hold podrían bloquearse mutuamente.

#### 4.5.4 Cómo se identifica un invitado

Una sola cabecera, **`X-Booking-Token`**, con un token que firma el servidor. Tiene la misma construcción que el QR: `b1.{bookingId}.{ámbito}.{caducidad}.{firma HMAC}`. No se guarda en ningún sitio: se comprueba con la firma y, si hay que repetirlo, sale idéntico.

| Ámbito | Cómo se obtiene | Caduca | Permite |
|---|---|---|---|
| `purchase` | En la respuesta de `POST /bookings` | 24 h después de la función | Ver, cambiar tipos, pagar, abandonar, pedir el enlace de cancelación y **sustituir** su reserva |
| `read` | `POST /bookings/lookup` con código y correo | 1 h | Ver la reserva y sus QR, y pedir el enlace |
| `cancel` | Enlace enviado al correo de la reserva | 30 min | Ver y cancelar (RN-USR-003) |

**Sustituir un bloqueo propio** (RN-RES-008): en el primer `POST /bookings`, un invitado no envía token y el servidor crea su `customer_key` a partir de esa reserva. En los siguientes envía el `purchase` que ya tiene, y la reserva nueva **hereda** la `customer_key`. Con eso basta para que el índice único y el paso 5 del hold funcionen igual que con sesión.

- **Límite conocido:** en otra pestaña, o en incógnito, el invitado parece otra persona. Se reduce guardando el token en `localStorage`, que comparten las pestañas, en vez de `sessionStorage`. Ningún identificador que genere el navegador lo evita del todo. La defensa real son el máximo de boletos, el límite de peticiones y, en F2, RN-RES-009.
- El uso único del enlace de cancelación no necesita tabla: una reserva cancelada ya no se puede cancelar otra vez.

#### 4.5.5 Endpoints del cliente

**Un único tipo `Booking`** para toda la compra (el de 05 §5.1). Todas las operaciones lo devuelven completo, así que la web actualiza una sola entrada de caché:

```json
{
  "id": "0197b0c2-7c1e-7d3a-9f00-3b1f6a2c9d10",
  "bookingCode": null,
  "status": "Held",
  "serverTimeUtc": "2027-05-13T23:02:11Z",
  "holdExpiresAtUtc": "2027-05-13T23:10:11Z",
  "paymentAttemptsLeft": 3,
  "showtime": {
    "id": "…", "movieTitle": "…", "posterUrl": "…",
    "classification": { "code": "12", "label": "Mayores de 12 años", "requiresAgeNotice": false },
    "cinemaName": "…", "auditoriumName": "Sala 4", "format": "3D", "version": "DOB",
    "startsAtUtc": "2027-05-15T00:00:00Z", "startsAtLocal": "2027-05-14T20:00:00",
    "timeZoneId": "America/Santo_Domingo", "businessDate": "2027-05-14"
  },
  "lines": [{
    "seatId": "…", "seatLabel": "C5", "seatType": "Vip", "ticketTypeCode": "CHILD",
    "price": { "amount": 250.00, "currency": "DOP" },
    "eligibleTicketTypes": [{ "code": "ADULT", "name": "Adulto", "price": { "amount": 300.00, "currency": "DOP" }, "requiresId": false }]
  }],
  "totals": { "tickets": {}, "serviceFee": {}, "tax": {}, "total": {} },
  "tickets": [],
  "cancellation": { "allowed": false, "deadlineUtc": null, "reasonCode": null, "refundAmount": null }
}
```

- `bookingCode` es nulo y `tickets` está vacío hasta confirmar. Después, cada boleto trae `{id, seatLabel, status, requiresIdCheck, qrToken}` y la web dibuja el QR. `status` añade el valor derivado `Expired`.
- `eligibleTicketTypes` ya viene filtrado por clasificación (RN-PRC-009) y con el precio de **esa** butaca.
- `serverTimeUtc` permite que el contador no dependa del reloj del cliente. `cancellation` lo decide el servidor: la web no calcula plazos ni importes.

| Método y ruta | Acceso | Cuerpo → respuesta | Errores propios |
|---|---|---|---|
| `GET /showtimes/{showtimeId}/seat-map` | Anónimo | → `{showtimeId, layoutId, version, salesStatus, columns, rows, seatStyle, seatSpacing, seats:[{seatId, label, rowLabel, number, gridX, gridY, seatType, status, pairedSeatId?}]}`. `status` ∈ `Available`, `Taken`. Lleva `ETag` y `Cache-Control: no-cache`: el sondeo cada 15 s casi siempre recibe un `304` | |
| `POST /bookings` **Idem.** | Anónimo o autenticado | `{showtimeId, seatIds[], accessibilityDeclared?}` → `201 {booking, bookingToken?}`. `bookingToken`, solo para invitados | `409 Booking.Seat.AlreadyTaken` con `takenSeatIds[]`, `409 Showtime.SalesClosed`, `422 Booking.TooManySeats`, `422 Booking.Seat.AccessibleRequiresDeclaration`, `422 Booking.Seat.CompanionWithoutWheelchair`, `422 Booking.Seat.Unknown` |
| `GET /bookings/{bookingId}` | Titular | → `Booking`. Es la ruta que se consulta al volver de la pasarela | |
| `PUT /bookings/{bookingId}/ticket-types` | Titular | `{lines:[{seatId, ticketTypeCode}]}` → `200 Booking` con el precio nuevo | `409 Booking.HoldExpired`, `409 Booking.InvalidState`, `422 Pricing.TicketType.NotEligibleForClassification`, `422 Booking.MinorRequiresAdult` |
| `DELETE /bookings/{bookingId}` | Titular | → `204`: abandona y libera | `409 Booking.InvalidState` |
| `POST /bookings/{bookingId}/checkout` **Idem.** | Titular | `{customer:{email, fullName?, phone?}, termsAccepted, termsVersion, ageNoticeAccepted?, marketingConsent?}` → `200 {redirectUrl, booking}`. **Nunca lleva importe** (RN-PAY-001) | `409 Booking.HoldExpired`, `409 Booking.PaymentInProgress`, `422 Booking.PaymentAttemptsExhausted`, `422 Booking.AgeNoticeRequired`, `422 Booking.TermsRequired`, `503 Payment.GatewayUnavailable` |
| `POST /bookings/{bookingId}/checkout/cancel` | Titular | → `200 Booking`, de nuevo en `Held`: el cliente volvió atrás desde la pasarela | `409 Payment.AlreadyProcessed`, `409 Booking.HoldExpired` |
| `POST /bookings/lookup` | Anónimo (límite estricto) | `{bookingCode, email}` → `200 {booking, bookingToken}` de ámbito `read` | `404 Booking.NotFound`, igual si falla el código o el correo |
| `POST /bookings/{bookingId}/cancellation-link` | Titular invitado | → `202`: envía al correo de la reserva el enlace `{webBaseUrl}/reservas/{bookingId}/cancelar#t={token}`. El token va detrás de `#` para que no llegue a los registros del servidor | `409 Booking.InvalidState` |
| `POST /bookings/{bookingId}/cancel` **Idem.** | Dueño con sesión, o invitado con token `cancel` | → `202 Booking`, con el importe en `cancellation.refundAmount` | `403 Booking.CancellationLinkRequired`, `422 Booking.Cancellation.DeadlinePassed`, `422 Booking.Cancellation.Disabled`, `409 Booking.Cancellation.TicketsUsed` |
| `GET /me/bookings?period=upcoming\|past&page=&pageSize=` | Autenticado | → página de `{id, bookingCode, status, movieTitle, posterUrl, cinemaName, startsAtUtc, startsAtLocal, timeZoneId, seatLabels[], total}` | |

- **El público solo ve `Taken`**, no si una butaca está bloqueada, vendida o reservada por el cine. Así nadie vigila cuándo vence un bloqueo ajeno ni mide las ventas desde fuera.
- El mapa **no devuelve error si la venta cerró**: lo dice `salesStatus` (`NotYetOnSale`, `OnSale`, `Closed`, `Cancelled`). Un cliente con la pestaña abierta recibe un estado que mostrar, no un fallo.
- La consulta de invitado es un `POST` para que el correo no acabe en los logs ni en el historial del navegador.
- **La URL de retorno de la pasarela la construye el servidor**: `{App:PublicWebBaseUrl}/reservas/{bookingId}/resultado`. Aceptarla del navegador permitiría redirigir a un sitio ajeno.

#### 4.5.6 Endpoints de personal

| Método y ruta | Permiso | Cuerpo → respuesta | Errores propios |
|---|---|---|---|
| `GET /admin/bookings?search=&cinemaId=&showtimeId=&status=&page=&pageSize=` | `bookings.read` ⓒ | → página. `search` admite código o correo; el correo sale enmascarado salvo para `SupportAgent` y `Admin` | |
| `GET /admin/bookings/{bookingId}` | `bookings.read` ⓒ | → `{booking, timeline[], payments[], checkInAttempts[]}` | |
| `GET /admin/showtimes/{showtimeId}/seat-map` | `bookings.read` ⓒ | → el mapa con `Available`, `Held`, `Sold` y `Blocked` (con motivo) | |
| `POST /admin/showtimes/{showtimeId}/seat-blocks` | `seats.block` ⓒ | `{seatIds[], reason}` → `204` (todas o ninguna) | `409 Inventory.Seat.NotAvailable` |
| `POST /admin/showtimes/{showtimeId}/seat-blocks/release` | `seats.block` ⓒ | `{seatIds[]}` → `204` | |
| `POST /check-ins` **Idem.** | `bookings.checkin` ⓒ | `{token, cinemaId, gate?, deviceId?}` → `200` con el veredicto | |
| `POST /check-ins/manual` **Idem.** | `bookings.checkin` ⓒ | `{bookingCode, seatLabel, cinemaId, gate?, deviceId?}` → igual. Para pantallas rotas | |
| `GET /check-ins/showtimes?cinemaId=&date=` | `bookings.checkin` ⓒ | → `[{showtimeId, movieTitle, auditoriumName, startsAtLocal, capacity, sold, checkedIn}]`. Es la carga inicial del panel que refresca `/hubs/backoffice` | |

Liberar butacas es un `POST …/release` y no un `DELETE` con cuerpo, que algunos proxies descartan y que OpenAPI desaconseja.

**El veredicto del check-in** responde siempre `200`, porque para el lector "ya utilizado" es una respuesta y no un error. Un error HTTP significa solo "no se pudo comprobar":

```json
{ "result": "AlreadyUsed", "seatLabel": "C5", "auditoriumName": "Sala 4", "movieTitle": "…",
  "startsAtLocal": "2027-05-14T20:00:00", "notices": ["CheckId"], "firstUse": { "atUtc": "2027-05-14T23:41:07Z", "gate": "A" } }
```

- `result` ∈ `Valid`, `AlreadyUsed`, `OutsideWindow`, `OtherCinema`, `Voided`, `NotFound` (también para una firma falsa). `notices` ∈ `CheckId` (tarifa que exige acreditación) y `CheckAge` (película restringida). Son códigos y el texto lo pone la app.
- **`cinemaId` es obligatorio** aunque el usuario tenga alcance: quien trabaja en dos complejos no debe aceptar en uno un boleto del otro (RN-TKT-005).
- La unicidad la garantiza `UPDATE … SET status = 'CheckedIn' WHERE id = @id AND status = 'Issued'`: solo un lector ve una fila afectada (RN-TKT-003). En la **misma transacción** se guarda el intento con su `request_key`, de modo que repetir un escaneo por fallo de red devuelve otra vez `Valid`.

#### 4.5.7 Tiempo real, eventos, tareas y configuración

**Contrato de los hubs** (ADR-018). SignalR solo gestiona suscripciones y avisa: **ningún método bloquea butacas ni cobra**.

| Hub | Quién entra | El cliente llama a | El servidor avisa con | Grupo |
|---|---|---|---|---|
| `/hubs/showtimes` | Anónimo | `JoinShowtime(showtimeId)` → versión actual · `LeaveShowtime(showtimeId)` | `SeatsChanged {showtimeId, version, changes:[{seatId, status}]}`, con `status` ∈ `Available`, `Taken` | `showtime:{id}` |
| `/hubs/bookings` | Titular: se comprueba en cada `JoinBooking` | `JoinBooking(bookingId, token)` → estado actual | `BookingStatusChanged {bookingId, status}` | `booking:{id}` |
| `/hubs/backoffice` (*Should*) | JWT, y `bookings.checkin` ⓒ en cada `JoinCinema` | `JoinCinema(cinemaId)` · `LeaveCinema(cinemaId)` | `OccupancyChanged {showtimeId, capacity, sold, checkedIn}` | `cinema:{id}` |

- **`version` sube de uno en uno**, y cada subida emite su aviso aunque `changes` vaya vacío (una butaca que pasa de bloqueada a vendida sigue siendo `Taken`). Si el cliente ve un salto, vuelve a pedir el mapa.
- **`token` es el de `X-Booking-Token`** y se valida igual que por HTTP (§4.5.4); con sesión iniciada va `null`. Viaja dentro del mensaje y no en la URL. El aviso solo lleva el estado: la web pide después `GET /bookings/{bookingId}`, que trae los QR.
- **`OccupancyChanged` lleva totales, no diferencias**: perder uno no descuadra nada. Los valores iniciales salen de `GET /check-ins/showtimes`, con el mismo permiso. El hub vive en `Shared.Infrastructure` y no en Bookings, para que otros módulos puedan añadir sus avisos.
- **Los errores** son `HubException` con el `code` del catálogo. El cliente lo recibe al final de `error.message`: `… HubException: Showtime.NotFound`.
- En Java los mensajes son los mismos, sobre STOMP (04).

**Application solo conoce el puerto.** SignalR queda en Infrastructure:

```csharp
// Bookings.Application
public sealed record SeatChange(Guid SeatId, string Status);
public sealed record SeatsChanged(Guid ShowtimeId, long Version, IReadOnlyList<SeatChange> Changes);
public interface ISeatMapNotifier { void SeatsChanged(SeatsChanged change); }               // no espera ni lanza
public interface ISeatMapVersions { Task<long?> GetAsync(Guid showtimeId, CancellationToken ct); }   // null: la función no existe

// Bookings.Infrastructure/Realtime
public interface IShowtimeClient { Task SeatsChanged(SeatsChanged change); }

public sealed class ShowtimeHub(ISeatMapVersions versions) : Hub<IShowtimeClient>
{
    private const int MaxShowtimes = 5;
    public static string Group(Guid showtimeId) => $"showtime:{showtimeId}";
    private HashSet<Guid> Joined => (HashSet<Guid>)(Context.Items["joined"] ??= new HashSet<Guid>())!;

    public async Task<long> JoinShowtime(Guid showtimeId)
    {
        if (!Joined.Contains(showtimeId) && Joined.Count >= MaxShowtimes) throw new HubException("Realtime.TooManySubscriptions");

        await Groups.AddToGroupAsync(Context.ConnectionId, Group(showtimeId));              // primero el grupo y después la versión:
        var version = await versions.GetAsync(showtimeId, Context.ConnectionAborted);       // al revés se perdería un aviso intermedio
        if (version is null)
        {
            await Groups.RemoveFromGroupAsync(Context.ConnectionId, Group(showtimeId));
            throw new HubException("Showtime.NotFound");
        }
        Joined.Add(showtimeId);
        return version.Value;
    }

    public Task LeaveShowtime(Guid showtimeId)
    {
        Joined.Remove(showtimeId);
        return Groups.RemoveFromGroupAsync(Context.ConnectionId, Group(showtimeId));
    }
}

// Una cola en medio: un cliente lento no retrasa la respuesta de quien está comprando
public sealed class SeatMapBroadcaster(IHubContext<ShowtimeHub, IShowtimeClient> hub, ILogger<SeatMapBroadcaster> logger)
    : BackgroundService, ISeatMapNotifier
{
    private readonly Channel<SeatsChanged> _queue = Channel.CreateBounded<SeatsChanged>(
        new BoundedChannelOptions(10_000) { FullMode = BoundedChannelFullMode.DropOldest, SingleReader = true });

    public void SeatsChanged(SeatsChanged change) => _queue.Writer.TryWrite(change);        // se llama después del commit

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var change in _queue.Reader.ReadAllAsync(stoppingToken))
        {
            try { await hub.Clients.Group(ShowtimeHub.Group(change.ShowtimeId)).SeatsChanged(change).WaitAsync(TimeSpan.FromSeconds(1), stoppingToken); }
            catch (Exception ex) when (ex is not OperationCanceledException) { logger.LogWarning(ex, "Aviso {Version} no entregado a todos", change.Version); }
        }
    }
}
```

Registro y autenticación:

```csharp
services.AddSignalR(o => { o.KeepAliveInterval = TimeSpan.FromSeconds(15); o.MaximumReceiveMessageSize = 4 * 1024; });

app.MapHub<ShowtimeHub>("/hubs/showtimes", o => o.Transports = HttpTransportType.WebSockets)
   .RequireRateLimiting("hubs").DisableHttpMetrics().AllowAnonymous();        // sin métricas HTTP: una conexión de una hora no es una petición lenta
// BookingHub, en /hubs/bookings, se registra igual que el público
app.MapHub<BackofficeHub>("/hubs/backoffice", o => { o.Transports = HttpTransportType.WebSockets; o.CloseOnAuthenticationExpiration = true; })
   .RequireRateLimiting("hubs").DisableHttpMetrics().RequireAuthorization();

// AddJwtBearer: un WebSocket del navegador no puede llevar la cabecera Authorization. El token de la URL solo vale bajo /hubs
options.Events = new JwtBearerEvents
{
    OnMessageReceived = ctx =>
    {
        if (ctx.HttpContext.Request.Path.StartsWithSegments("/hubs") && ctx.Request.Query["access_token"] is [{ Length: > 0 } token])
            ctx.Token = token;
        return Task.CompletedTask;
    }
};
```

**En el servidor**

- **Solo WebSocket, sin negociación.** Cada conexión es una única petición: el límite por IP cuenta bien y no hacen falta sesiones afines. Quien no tenga WebSocket se queda con la consulta periódica.
- **Límites:** 50 conexiones abiertas por IP sumando los tres hubs (06 §6.5), 5 funciones por conexión y mensajes de 4 KB como máximo.
- **El `access_token` acaba en los registros si no se evita.** Con la configuración de fábrica, ASP.NET Core escribe la URL completa: hay que subir `Microsoft.AspNetCore.Hosting.Diagnostics` a `Warning` y revisar también el registro del proxy y las trazas.
- **`CloseOnAuthenticationExpiration`** corta la conexión cuando caduca el token. Sin él, a quien se le quite un rol seguiría recibiendo avisos mientras no cierre la pestaña.
- **Dentro de un hub, la identidad sale de `Context.User`**, no de `IHttpContextAccessor`. El guardia de alcance (§4.7) debe aceptar el usuario como parámetro.
- **Dos avisos pueden cruzarse**, porque salen después de cada *commit*. No importa: el adelantado parece un salto y recarga el mapa, y el atrasado se ignora por su versión.
- **Un hold que vence sin que nadie lo toque no genera aviso** hasta el barrido (30 s como máximo). El `GET` del mapa sí lo muestra libre enseguida, porque compara con el reloj. Por eso el `ETag` es `"{version}-{holds vencidos sin barrer}"` y no solo la versión.
- **Una sola réplica: sin *backplane*.** Con dos o más, un aviso solo llegaría a los clientes de la réplica que lo emite; se arregla con el *backplane* de Redis (`AddStackExchangeRedis`). Es un buen ejercicio de portafolio, fuera del MVP.

**En el cliente** (código en 05 §3.6)

- Transporte `WebSockets` con `skipNegotiation`, y **sin `withAutomaticReconnect`**: no reintenta si el servidor cierra a propósito y se rinde tras el cuarto intento. Se reintenta desde `onclose` a los 1, 2, 4… 30 s, más un margen aleatorio.
- **Una reconexión no conserva los grupos.** Siempre se repite `JoinShowtime` y se vuelve a pedir el mapa.
- Consulta cada 15 s con el canal cerrado y cada 60 s con el canal abierto.
- Nivel de registro `None` o `Warning`: con el de fábrica, la librería escribe la URL, token incluido, en la consola del navegador.

> **Ejecutado** en .NET 10 con el cliente oficial `@microsoft/signalr` 11.0.0, datos en memoria y una sola réplica. Dos clientes de una función reciben el aviso y un tercero, en otra, no; un salto de versión se detecta y recarga el mapa; la conexión 51 de una IP se rechaza y al cerrar una vuelve a haber hueco; el sexto `JoinShowtime` da error sin cerrar la conexión. En el hub del comprador, sin token no se entra y con él llega el cambio de estado. En el de backoffice, un complejo ajeno se rechaza, el token de la URL no sirve en `/api` y la conexión se cierra al caducar. También funciona en Chromium a través de Caddy con TLS, y la API se detiene en 27 ms con 50 conexiones abiertas. **No probado:** los hubs contra la base de datos, el token de reserva firmado (se usó uno fijo), un JWT emitido por Keycloak (se firmó en local), el *backplane* ni la carga.

**Eventos**

- **Publica:** `BookingConfirmedV1`, `BookingExpiredV1` (solo si hubo un intento de pago), `BookingConfirmationFailedV1`, `BookingPaymentRejectedV1`, `BookingCancellationRequestedV1`, `BookingRefundedV1`.
- **Consume:** los tres eventos de Showtimes y `PaymentSucceededV1`, `PaymentFailedV1`, `RefundSucceededV1`, `RefundFailedV1`.
- **API pública** (`IBookingsApi`): `GetAvailabilityAsync`, `HasSalesAsync`, `GetCancellationImpactAsync`, `TryFreezeAsync`, `GetBookingForDeliveryAsync`.

| Tarea | Frecuencia | Qué hace |
|---|---|---|
| `ExpireHoldsWorker` | 30 s | Busca candidatas **sin bloquear**. Por cada una: *advisory lock*, relectura con `FOR UPDATE`, `Expired` y libera butacas. Las `PaymentPending` esperan además `{PaymentGraceMinutes}` |
| `CancelShowtimeBookingsWorker` | por evento, lotes de 50 | Cancela con reembolso total las reservas de una función cancelada (§5.3) |

**Configuración** (`Bookings`): `HoldTtlMinutes=8`, `PaymentHoldExtensionMinutes=10`, `PaymentGraceMinutes=5`, `MaxTicketsPerBooking=10`, `MaxPaymentAttemptsPerBooking=3`, `HoldSweepIntervalSeconds=30`, `CustomerCancellationEnabled=true`, `CustomerCancellationDeadlineMinutes=120`, `GuestPhoneRequired=false`, `PreventOrphanSeats=false`, `TokenSigning:CurrentKeyId` y `TokenSigning:Keys` (secretos).

**Token del QR** (ejecutado: 60 caracteres, y un token alterado se rechaza): `t1.{ticketId:N}.{version}` + `.` + base64url de los primeros 16 bytes de `HMACSHA256(clave, payload)`. Se compara con `CryptographicOperations.FixedTimeEquals`. El prefijo identifica la clave, para poder rotarla, y **el QR y los tokens de reserva usan claves distintas**.

#### 4.5.8 Tests clave y DoD

- **Unitarios:** todas las transiciones de 01 §6.5 y las dos nuevas; extensión única del hold (RN-RES-006) y su tope; elegibilidad y menor acompañado.
- **Integración:** 50 peticiones en paralelo sobre la misma butaca → 1 éxito y 49 `409`; hold vencido que se recupera **sin** el barrido (`FakeTimeProvider`); el barrido y una confirmación a la vez; `PaymentSucceeded` duplicado → un solo juego de boletos; pago tardío con y sin butacas libres; dos lectores con el mismo QR a la vez; el mismo escaneo repetido con su clave sigue siendo `Valid`; cambiar F11 y F12 por F11, F12 y F13, y que un fallo conserve las primeras; **hubs:** dos clientes en la misma función y uno en otra, un hold deshecho no avisa, un avisador que falla no rompe la compra, `JoinBooking` con el token de otra reserva → `Booking.NotFound` y `JoinCinema` de un complejo ajeno → `Common.CinemaOutOfScope`; `ShowtimePublished` y `ShowtimeCancelled` recibidos al revés.
- **Carga (k6):** la prueba de 06 §7.4 (1000 usuarios contra 100 butacas). No basta con buscar butacas repetidas en `seat_allocations` ni en `tickets`: sus índices únicos hacen que salga siempre 0. Lo que se comprueba es la **coherencia entre tablas**, con `load/verify.sql`: una butaca en dos reservas activas, una reserva activa sin su butaca asignada o una asignación huérfana → **0 filas**.
- **DoD:** §3.6 + la prueba de carga pasa + los tests anteriores en verde 20 veces seguidas (los fallos de concurrencia son intermitentes).

---

### 4.6 Payments

**Objetivo:** cobrar una vez, saber con certeza si se cobró y devolver sin intervención humana (HU-06, 09 y 13).

| Agregado | Reglas |
|---|---|
| `Payment` | Estados de 01 §6.7, transiciones **monotónicas** (RN-PAY-006); un intento en curso por reserva (RN-PAY-003); nunca se reembolsa más de lo cobrado (RN-PAY-011) |
| `Refund` | Estados de 01 §6.8; reintentos con espera creciente y `ManualReview` (RN-PAY-015) |

```csharp
public interface IPaymentGateway
{
    string Provider { get; }
    Task<GatewaySession> CreateCheckoutAsync(CheckoutRequest request, CancellationToken ct);    // lleva clave de idempotencia
    Task<GatewayPaymentStatus> GetStatusAsync(string providerSessionId, CancellationToken ct);
    Task<bool> TryCancelAsync(string providerSessionId, CancellationToken ct);
    Task<GatewayRefund> RefundAsync(RefundRequest request, CancellationToken ct);
    Result<GatewayWebhook> ParseWebhook(ReadOnlyMemory<byte> rawBody, IHeaderDictionary headers); // verifica la firma
}
```

`FakePaymentGateway` no es un *mock*: muestra una página con botones **Pagar**, **Rechazar**, **Pagar tarde**, **Duplicar aviso** y **No responder**, envía webhooks firmados a nuestra propia API y devuelve al navegador a la web. Así los casos raros se prueban a mano y en los tests con el mismo código que usará la pasarela real.

```sql
CREATE TABLE payments.payments (
    id uuid PRIMARY KEY, booking_id uuid NOT NULL, attempt_no int NOT NULL,
    amount numeric(12,2) NOT NULL CHECK (amount > 0), currency char(3) NOT NULL,
    refunded_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (refunded_amount BETWEEN 0 AND amount),
    provider text NOT NULL, provider_session_id text, provider_payment_id text, checkout_url text,
    status text NOT NULL CHECK (status IN ('Created','RequiresAction','Processing','Succeeded','Failed',
                                           'Cancelled','Expired','PartiallyRefunded','Refunded')),
    failure_code text, expires_at_utc timestamptz NOT NULL, created_at timestamptz NOT NULL, succeeded_at timestamptz,
    UNIQUE (booking_id, attempt_no)                                               -- RN-PAY-002
);
CREATE UNIQUE INDEX ux_payments_in_flight ON payments.payments (booking_id)
    WHERE status IN ('Created','RequiresAction','Processing');                    -- RN-PAY-003
CREATE UNIQUE INDEX ux_payments_provider ON payments.payments (provider, provider_payment_id) WHERE provider_payment_id IS NOT NULL;

CREATE TABLE payments.refunds (
    id uuid PRIMARY KEY, payment_id uuid NOT NULL REFERENCES payments.payments, booking_id uuid NOT NULL,
    request_key text NOT NULL UNIQUE,                                             -- '{bookingId}:{motivo}:{paymentId}'
    amount numeric(12,2) NOT NULL CHECK (amount > 0), currency char(3) NOT NULL,
    reason text NOT NULL CHECK (reason IN ('CustomerCancelled','ShowtimeCancelled','LatePayment','DuplicatePayment')),
    status text NOT NULL CHECK (status IN ('Requested','Processing','Succeeded','Failed','ManualReview')),
    provider_refund_id text, attempts int NOT NULL DEFAULT 0, next_attempt_at timestamptz, last_error text,
    resolved_by uuid, resolution_notes varchar(500), created_at timestamptz NOT NULL, completed_at timestamptz
);
CREATE INDEX ix_refunds_due ON payments.refunds (next_attempt_at) WHERE status IN ('Requested','Failed');

CREATE TABLE payments.provider_webhook_events (
    provider text, provider_event_id text, received_at timestamptz NOT NULL, payload jsonb NOT NULL,
    processed_at timestamptz, attempts int NOT NULL DEFAULT 0, last_error text,
    PRIMARY KEY (provider, provider_event_id)                                     -- RN-PAY-006
);
```

**API pública** (`IPaymentsApi`): `CreatePaymentAsync(bookingId, attemptNo, amount, email, description, expiresAt)` → `{paymentId, checkoutUrl}`, idempotente por `(booking_id, attempt_no)`; `TryCancelAsync(paymentId)`.

**Endpoints**

| Método y ruta | Acceso | Cuerpo → respuesta | Errores propios |
|---|---|---|---|
| `POST /webhooks/payments/{provider}` | Anónimo + firma | Cuerpo crudo → `200` en cuanto queda guardado; se procesa aparte. Un repetido también da `200` | `400 Webhook.InvalidSignature`, `404` si el proveedor no existe |
| `GET /admin/payments?bookingId=&status=&from=&to=&page=&pageSize=` | `payments.read` | → página | |
| `GET /admin/payments/{paymentId}` | `payments.read` | → detalle con reembolsos y avisos recibidos | |
| `POST /admin/payments/{paymentId}/sync` | `payments.manage` | → `200` tras preguntar el estado a la pasarela | `503 Payment.GatewayUnavailable` |
| `GET /admin/refunds?status=&page=&pageSize=` | `payments.read` | → página; `ManualReview` es la bandeja de Finanzas | |
| `POST /admin/refunds/{refundId}/retry` | `payments.manage` | → `202` | `409 Refund.InvalidState` |
| `POST /admin/refunds/{refundId}/resolve` | `payments.manage` | `{providerRefundId?, notes}` → `204`: resuelto a mano | `409 Refund.InvalidState` |
| `GET /dev/fake-gateway/{sessionId}` · `POST /dev/fake-gateway/{sessionId}/{outcome}` | Solo en Development y tests | Página de pago simulada; `outcome` ∈ `succeed`, `fail`, `succeed-late`, `duplicate`, `no-answer` | |

**Publica:** `PaymentSucceededV1`, `PaymentFailedV1` (también al caducar), `RefundSucceededV1`, `RefundFailedV1` (al pasar a `ManualReview`).
**Consume:** `BookingExpiredV1` (cancela el pago en curso, RN-PAY-010), `BookingConfirmationFailedV1`, `BookingPaymentRejectedV1` y `BookingCancellationRequestedV1` (crean reembolsos).

| Tarea | Frecuencia | Qué hace |
|---|---|---|
| `WebhookProcessor` | 2 s y al llegar un aviso | Procesa la bandeja con `SKIP LOCKED` |
| `PaymentStatusSyncWorker` | 60 s | Pregunta por los pagos en curso de más de 2 min: cubre los avisos que no llegan. Caduca los que superan `{PaymentAttemptTtlMinutes}` |
| `RefundWorker` | 15 s | Envía y reintenta (1, 5, 15, 60 y 240 min) |

**Configuración** (`Payments`): `Provider=Fake`, `PaymentAttemptTtlMinutes=15`, `RefundMaxRetries=5`, y los secretos del proveedor. `ValidateOnStart` **impide arrancar en producción con `Provider=Fake`**.

**Tests clave:** matriz de avisos duplicados, desordenados (`Failed` tras `Succeeded`) y sin firma; importe distinto → no confirma y alerta; la pasarela se cae al crear el checkout; un reembolso que falla el primer intento y sus 5 reintentos (6 en total, con esperas de 1, 5, 15, 60 y 240 min) acaba en `ManualReview`; el mismo evento de cancelación dos veces → un solo reembolso.
**DoD:** §3.6 + la suite de contrato de `IPaymentGateway` pasa con la falsa. Si se hace S15 (opcional), **la misma suite** pasa contra el modo de prueba del proveedor.

---

### 4.7 Users (identidad, roles y alcance)

**Reparto:** Keycloak sabe **quién eres**; Users sabe **qué puedes hacer y dónde**.

| Agregado | Contenido | Reglas |
|---|---|---|
| `UserAccount` | Perfil local, creado la primera vez que llega un `sub` nuevo | RN-USR-001, 002 |
| `RoleAssignment` | Rol + complejo (nulo = global) + quién lo asignó | RN-USR-005, 006 |
| `Consent` | Tipo, versión del texto y fecha | RN-USR-009 |

```sql
CREATE TABLE users.user_accounts (
    id uuid PRIMARY KEY, identity_id text NOT NULL UNIQUE,                       -- 'sub' de Keycloak
    email citext NOT NULL UNIQUE, email_verified boolean NOT NULL,
    full_name varchar(100), phone varchar(20), created_at timestamptz NOT NULL, last_seen_at timestamptz
);
CREATE TABLE users.role_assignments (
    id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users.user_accounts,
    role text NOT NULL, cinema_id uuid, assigned_by uuid NOT NULL, assigned_at timestamptz NOT NULL,
    UNIQUE NULLS NOT DISTINCT (user_id, role, cinema_id),
    CHECK (role NOT IN ('Usher','CinemaManager','Scheduler','BoxOfficeClerk') OR cinema_id IS NOT NULL)
);
CREATE TABLE users.consents (
    id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users.user_accounts,
    type text NOT NULL CHECK (type IN ('Terms','Privacy','Marketing')), text_version varchar(20) NOT NULL,
    granted boolean NOT NULL, at_utc timestamptz NOT NULL
);
```

**Matriz rol → permiso** (RN-USR-007; se declara en código y un test la compara con esta tabla):

| Permiso | ContentManager | Scheduler | CinemaManager | PricingManager | Usher | SupportAgent | Finance |
|---|---|---|---|---|---|---|---|
| `catalog.write` | ✅ | | | | | | |
| `cinemas.manage` ⓒ | | | ✅ | | | | |
| `showtimes.manage` ⓒ, `showtimes.publish` ⓒ | | ✅ | ✅ | | | | |
| `showtimes.cancel` ⓒ | | ✅ sin ventas | ✅ | | | | |
| `pricing.manage` | | | | ✅ | | | |
| `bookings.read` ⓒ | | | ✅ | | | ✅ | ✅ |
| `seats.block` ⓒ | | | ✅ | | | | |
| `bookings.checkin` ⓒ | | | ✅ | | ✅ | | |
| `payments.read` | | | | | | ✅ | ✅ |
| `payments.manage` | | | | | | | ✅ |
| `users.manage`, `audit.read`, `notifications.manage` | | | | | | | |

`Admin` los tiene todos con alcance global, y es el único con los de la última fila. `BoxOfficeClerk` llega en F2. Los roles sin ⓒ se asignan como globales.

**Cómo se comprueba el alcance:** los endpoints con `{cinemaId}` en la ruta usan un requisito que lo compara con el alcance del usuario. Los que reciben otro ID (`/admin/showtimes/{id}`) lo comprueban en el handler, después de cargar el recurso, con `ICinemaScopeGuard.EnsureAsync(cinemaId, permiso)`. Es lo más fácil de olvidar: por eso el DoD exige un test de **complejo ajeno** por endpoint.

**Endpoints**

| Método y ruta | Acceso | Cuerpo → respuesta | Errores propios |
|---|---|---|---|
| `GET /me` | Autenticado | → `{userId, fullName, email, emailVerified, phone, roles[], permissions[], scope:{isGlobal, cinemaIds[]}}`. El frontend decide el menú con `permissions`, no con `roles` | |
| `PUT /me` | Autenticado | `{fullName, phone?}` → `204` | |
| `PUT /me/consents` | Autenticado | `{type, textVersion, granted}` → `204` | |
| `GET /admin/users?search=&role=&cinemaId=&page=&pageSize=` | `users.manage` | → página | |
| `GET /admin/users/{userId}` | `users.manage` | → detalle con `assignments:[{role, cinemaId?}]` y `version` | |
| `PUT /admin/users/{userId}/roles` | `users.manage` | `{assignments:[{role, cinemaId?}]}` → `204` (reemplaza la lista) | `409 User.Role.LastAdmin`, `422 User.Role.CinemaRequired` |
| `GET /admin/audit-log?module=&entity=&entityId=&actorId=&from=&to=&page=&pageSize=` | `audit.read` | → página de `{occurredAtUtc, actorName, module, entity, entityId, action, before, after}` | |

El registro, el inicio de sesión y la recuperación de contraseña son páginas de Keycloak: **no hay endpoints propios**. La clave de caché de permisos se invalida al cambiar un rol, y además caduca a los 60 s.

Cada rol lleva **su** complejo: la misma persona puede ser `CinemaManager` en uno y `Usher` en otro. Por eso el cuerpo es una lista de pares y no dos listas sueltas `roles[]` y `cinemaIds[]`, que darían todos los roles en todos los complejos.

`GET /admin/audit-log` es la única consulta que lee varios esquemas. Vive en el host como lectura técnica y es la única excepción a la regla de "solo tu esquema".

**Eventos:** ninguno en el MVP. **Configuración** (`Users`): `BootstrapAdmins[]` (correos), `TermsVersion`, `PermissionCacheSeconds=60`.
**Tests clave:** la matriz completa, como tabla; un `sub` nuevo crea **un** perfil aunque lleguen dos peticiones a la vez; quitar un rol tiene efecto inmediato; un token caducado o de otro *realm* → `401`.
**DoD:** §3.6 + un script comprueba que todos los endpoints `/admin/**` responden `401` sin token y `403` con un token de cliente.

---

### 4.8 Notifications

**Objetivo:** que el correo llegue, y que si no llega no estropee la venta (RN-NOT-001…003, 005).

```sql
CREATE TABLE notifications.notifications (
    id uuid PRIMARY KEY, dedupe_key text NOT NULL UNIQUE,                        -- '{tipo}:{bookingId}'
    type text NOT NULL, recipient citext NOT NULL, booking_id uuid, locale varchar(10) NOT NULL,
    data jsonb NOT NULL, status text NOT NULL CHECK (status IN ('Pending','Sent','Failed','Dead')),
    attempts int NOT NULL DEFAULT 0, next_attempt_at timestamptz, last_error text,
    created_at timestamptz NOT NULL, sent_at timestamptz
);
CREATE INDEX ix_notifications_due ON notifications.notifications (next_attempt_at) WHERE status IN ('Pending','Failed');
```

| Correo | Evento que lo dispara | Contenido |
|---|---|---|
| Confirmación | `BookingConfirmedV1` | Código, función en hora **local**, butacas, total y un QR por boleto (imagen incrustada) |
| Función cancelada | `BookingCancellationRequestedV1` con motivo `ShowtimeCancelled` | Disculpa, importe y plazo del reembolso |
| Cancelación recibida | `BookingCancellationRequestedV1` con motivo `CustomerCancelled` | Importe y plazo |
| Pago devuelto | `BookingConfirmationFailedV1` | Las butacas ya no estaban libres; se devuelve el 100 % |
| Reembolso emitido | `BookingRefundedV1` | Importe, medio y plazo (RN-NOT-005) |
| Enlace para cancelar | Llamada directa desde Bookings (`INotificationsApi.EnqueueAsync`) | Enlace de un solo uso |

El token del QR **no se guarda** en `data`: el emisor lo pide a `IBookingsApi.GetBookingForDeliveryAsync` justo antes de enviar. El enlace de cancelación sí pasa por `data`, así que se borra de ahí en cuanto el correo sale.

| Método y ruta | Permiso | Respuesta |
|---|---|---|
| `GET /admin/notifications?status=&bookingId=&page=&pageSize=` | `notifications.manage` | Página sin el cuerpo del correo |
| `POST /admin/notifications/{notificationId}/retry` | `notifications.manage` | `202` |

**Tarea:** `NotificationSender`, cada 5 s, con reintentos a 1, 5, 15 y 60 min; después, `Dead`.
**Configuración** (`Notifications`): SMTP, `From`, `ConfirmationEmailSlaSeconds=60` (alerta, no regla).
**Tests clave:** evento duplicado → un correo; con el SMTP caído la reserva sigue confirmada; el QR del correo se decodifica y pasa el check-in (Mailpit y su API en los tests).
**DoD:** §3.6 + los cinco correos revisados a ojo en Mailpit, con acentos y en móvil.

---

### 4.9 Plataforma

| Ruta | Acceso | Para qué |
|---|---|---|
| `GET /health/live` | Anónimo | El proceso responde |
| `GET /health/ready` | Anónimo (red interna) | PostgreSQL y Keycloak accesibles, migraciones al día |
| `GET /api/v1/config/public` | Anónimo, en caché 5 min | `{maxTicketsPerBooking, preventOrphanSeats, guestPhoneRequired, termsVersion, termsUrl, defaultLocale, nowShowingHorizonDays}`. Lo compone el host desde las opciones de cada módulo, para que la web no copie valores en su código |
| `GET /openapi/v1.json` | Anónimo fuera de producción | Contrato; el frontend genera su cliente desde aquí |
| `GET /scalar/v1` | Solo Development y staging | Documentación navegable |

`PlatformCleanupWorker` (cada hora) borra lo caducado: idempotencia (24 h), y outbox e inbox procesados (14 días).

**Configuración del host** (`App`): `PublicWebBaseUrl` (enlaces de los correos y retorno de la pasarela), `TermsUrl`, `DefaultLocale`, `NowShowingHorizonDays=7` y `Cors:AllowedOrigins[]`. `GET /check-ins/*` y `GET /admin/bookings` no registran la *query string* en los logs, porque puede llevar un correo; `/hubs/*` tampoco, porque lleva el `access_token`.

**Límites de peticiones** (`AddRateLimiter`; valores y código en 06 §6.5):

| Operación | Con sesión | Invitado, por IP |
|---|---|---|
| `POST /bookings` | 10/min por usuario | 60/min |
| `POST …/checkout` | 5/min por reserva | 5/min por reserva |
| `lookup` y `cancellation-link` | 5 cada 15 min por IP | 5 cada 15 min |
| `/hubs/*` | 50 conexiones abiertas a la vez por IP | 50 |
| Toda la API | 600/min por IP | 600/min |
| Webhooks | 300/min por proveedor | — |

Los límites por IP son holgados a propósito: el Wi-Fi del cine y muchas redes móviles comparten **una sola IP** entre cientos de personas. No son el freno al acaparamiento. Ese es una reserva `Held` por cliente y función (RN-RES-008) y el máximo de boletos (RN-RES-007).

### 4.10 Catálogo de códigos de error

Es la lista cerrada que consumen el frontend (`05`) y la versión Java (`04`). Un código nuevo se añade aquí en el mismo PR.

| Módulo | `400` | `403` | `404` | `409` | `422` | `503` |
|---|---|---|---|---|---|---|
| Común | `Common.Validation`, `Idempotency.KeyMissing` | `Common.Forbidden`, `Common.CinemaOutOfScope` | `<Recurso>.NotFound` | `Common.ConcurrencyConflict`, `Idempotency.InProgress` | `Idempotency.KeyReused` | |
| Movies | | | `Movie.NotFound`, `Genre.NotFound` | `Movie.Duplicate`, `Movie.InvalidTransition`, `Movie.Delete.NotDraft`, `Movie.Delete.AlreadyScheduled`, `Movie.Archive.HasFutureSales`, `Genre.Duplicate` | `Movie.Publish.Incomplete`, `Movie.Genre.Inactive` | |
| Cinemas | | | `Cinema.NotFound`, `Auditorium.NotFound`, `SeatLayout.NotFound` | `Cinema.Duplicate`, `Cinema.HasShowtimes`, `Cinema.HasFutureShowtimes`, `Auditorium.Duplicate`, `Auditorium.HasFutureShowtimes`, `SeatLayout.DraftExists`, `SeatLayout.NotDraft` | `Cinema.InvalidTimeZone`, `SeatLayout.InvalidPlan`, `SeatLayout.DuplicateSeat`, `SeatLayout.Empty`, `SeatLayout.WheelchairWithoutCompanion` | |
| Showtimes | | `Showtime.Cancel.RequiresManager` | `Showtime.NotFound` | `Showtime.Overlap`, `Showtime.HasSales`, `Showtime.NotDraft`, `Showtime.SalesClosed`, `Showtime.Cancel.AlreadyFinished` | `Showtime.MovieNotPublished`, `Showtime.FormatNotSupported`, `Showtime.BeforeRelease`, `Showtime.AuditoriumUnavailable`, `Showtime.OutsideOperatingHours`, `Showtime.TooSoon`, `Showtime.InvalidStartTime`, `Showtime.InvalidLocalTime`, `Showtime.NoApplicablePrice`, `Showtime.NoPublishedLayout`, `Showtime.Cancel.ReasonRequired` | |
| Pricing | | | `PriceList.NotFound`, `TicketType.NotFound` | `PriceList.NotDraft`, `PriceList.PeriodOverlap`, `TicketType.AdultRequired` | `PriceList.AmbiguousRules`, `PriceList.MissingAdultPrice`, `DayPart.Overlap`, `Pricing.NoPrice`, `Pricing.TicketType.NotEligibleForClassification` | |
| Bookings | | `Booking.CancellationLinkRequired` | `Booking.NotFound` | `Booking.Seat.AlreadyTaken`, `Booking.HoldExpired`, `Booking.InvalidState`, `Booking.PaymentInProgress`, `Booking.Cancellation.TicketsUsed`, `Inventory.Seat.NotAvailable` | `Booking.TooManySeats`, `Booking.Seat.Unknown`, `Booking.Seat.AccessibleRequiresDeclaration`, `Booking.Seat.CompanionWithoutWheelchair`, `Booking.MinorRequiresAdult`, `Booking.AgeNoticeRequired`, `Booking.TermsRequired`, `Booking.PaymentAttemptsExhausted`, `Booking.Cancellation.DeadlinePassed`, `Booking.Cancellation.Disabled` | |
| Payments | `Webhook.InvalidSignature` | | `Payment.NotFound`, `Refund.NotFound` | `Payment.AlreadyProcessed`, `Refund.InvalidState` | | `Payment.GatewayUnavailable` |
| Users | | | `User.NotFound` | `User.Role.LastAdmin` | `User.Role.CinemaRequired` | |

Además: `401` y `428` (falta `If-Match`) sin código propio, y `429` como `Common.TooManyRequests`. Los hubs usan estos mismos códigos y uno propio, `Realtime.TooManySubscriptions`.

### 4.11 Catálogo de eventos de integración

Todos llevan el sobre `{ eventId, type, occurredAtUtc, traceParent, data }`. El consumidor deduplica por `eventId` en su `inbox_messages`. Los cambios son aditivos; si no pueden serlo, nace un `v2` y conviven.

| `type` | Clase (Contracts) | `data` | Consumidor → efecto |
|---|---|---|---|
| `movies.movie-runtime-changed.v1` | `MovieRuntimeChangedV1` | movieId, oldRuntimeMinutes, newRuntimeMinutes | Showtimes → recalcula o marca conflicto |
| `movies.movie-archived.v1` | `MovieArchivedV1` | movieId, cancelFutureShowtimes, archivedBy | Showtimes → cancela las funciones futuras |
| `showtimes.showtime-published.v1` | `ShowtimePublishedV1` | Todo lo de `showtime_snapshots` (§4.5.2), con `version` | Bookings → instantánea, layout, abre la venta |
| `showtimes.showtime-rescheduled.v1` | `ShowtimeRescheduledV1` | Igual que el anterior. En el MVP solo ocurre sin ventas | Bookings → actualiza la instantánea y descongela |
| `showtimes.showtime-cancelled.v1` | `ShowtimeCancelledV1` | showtimeId, reason, cancelledBy, version | Bookings → cierra la venta y reembolsa todo |
| `payments.payment-succeeded.v1` | `PaymentSucceededV1` | paymentId, bookingId, attemptNo, amount, currency, succeededAtUtc | Bookings → confirma, o rechaza el pago |
| `payments.payment-failed.v1` | `PaymentFailedV1` | paymentId, bookingId, attemptNo, failureCode, kind (`Declined`, `Expired`, `Cancelled`) | Bookings → vuelve a `Held` si queda tiempo |
| `payments.refund-succeeded.v1` | `RefundSucceededV1` | refundId, paymentId, bookingId, amount, currency, reason | Bookings → `Refunded`, salvo si era un pago duplicado |
| `payments.refund-failed.v1` | `RefundFailedV1` | refundId, bookingId, reason | Bookings → `RefundFailed`; alerta |
| `bookings.booking-confirmed.v1` | `BookingConfirmedV1` | bookingId, code, showtimeId, contactEmail, locale, total | Notifications → correo con QR |
| `bookings.booking-expired.v1` | `BookingExpiredV1` | bookingId, currentPaymentId | Payments → cancela el pago en curso |
| `bookings.booking-confirmation-failed.v1` | `BookingConfirmationFailedV1` | bookingId, paymentId, amount, contactEmail | Payments → reembolsa el 100 %. Notifications → correo |
| `bookings.booking-payment-rejected.v1` | `BookingPaymentRejectedV1` | bookingId, paymentId, amount, reason (`Duplicate`, `AmountMismatch`) | Payments → reembolsa ese pago (RN-PAY-004) |
| `bookings.booking-cancellation-requested.v1` | `BookingCancellationRequestedV1` | bookingId, paymentId, refundAmount, reason, contactEmail | Payments → reembolsa. Notifications → correo |
| `bookings.booking-refunded.v1` | `BookingRefundedV1` | bookingId, refundAmount, currency, contactEmail | Notifications → correo |

El correo del cliente viaja en los eventos, así que `outbox_messages` contiene datos personales: por eso se purga a los 14 días y su contenido nunca se escribe en los logs (SEC-002).

### 4.12 Índice de `operationId`

Los 107 endpoints del contrato, con el nombre que deben usar **los dos backends**. Está comprobado con un script que coincide con las tablas anteriores. Quedan fuera los técnicos (`/health`, `/openapi`, `/scalar`) y la pasarela falsa.

| Módulo | Operaciones |
|---|---|
| Movies | `listMovies` GET `/movies` · `listComingSoonMovies` GET `/movies/coming-soon` · `getMovie` GET `/movies/{movieId}` · `listGenres` GET `/genres` · `adminListMovies` GET `/admin/movies` · `createMovie` POST `/admin/movies` · `adminGetMovie` GET `/admin/movies/{movieId}` · `updateMovie` PUT `/admin/movies/{movieId}` · `deleteMovieDraft` DELETE `/admin/movies/{movieId}` · `changeMovieRuntime` PUT `/admin/movies/{movieId}/runtime` · `replaceMovieGenres` PUT `/admin/movies/{movieId}/genres` · `replaceMovieCast` PUT `/admin/movies/{movieId}/cast` · `publishMovie` POST `/admin/movies/{movieId}/publish` · `archiveMovie` POST `/admin/movies/{movieId}/archive` · `restoreMovie` POST `/admin/movies/{movieId}/restore` · `listClassifications` GET `/admin/classifications` · `adminListGenres` GET `/admin/genres` · `createGenre` POST `/admin/genres` · `updateGenre` PUT `/admin/genres/{genreId}` · `activateGenre` POST `/admin/genres/{genreId}/activate` · `deactivateGenre` POST `/admin/genres/{genreId}/deactivate` |
| Cinemas | `listCinemas` GET `/cinemas` · `getCinema` GET `/cinemas/{cinemaId}` · `adminListCinemas` GET `/admin/cinemas` · `createCinema` POST `/admin/cinemas` · `adminGetCinema` GET `/admin/cinemas/{cinemaId}` · `updateCinema` PUT `/admin/cinemas/{cinemaId}` · `replaceOperatingHours` PUT `/admin/cinemas/{cinemaId}/operating-hours` · `closeCinema` POST `/admin/cinemas/{cinemaId}/close` · `reopenCinema` POST `/admin/cinemas/{cinemaId}/reopen` · `listAuditoriums` GET `/admin/cinemas/{cinemaId}/auditoriums` · `createAuditorium` POST `/admin/cinemas/{cinemaId}/auditoriums` · `getAuditorium` GET `/admin/auditoriums/{auditoriumId}` · `updateAuditorium` PUT `/admin/auditoriums/{auditoriumId}` · `addMaintenance` POST `/admin/auditoriums/{auditoriumId}/maintenance` · `removeMaintenance` DELETE `/admin/auditoriums/{auditoriumId}/maintenance/{maintenanceId}` · `decommissionAuditorium` POST `/admin/auditoriums/{auditoriumId}/decommission` · `reactivateAuditorium` POST `/admin/auditoriums/{auditoriumId}/reactivate` · `createLayout` POST `/admin/auditoriums/{auditoriumId}/layouts` · `getLayout` GET `/admin/layouts/{layoutId}` · `replaceLayoutSeats` PUT `/admin/layouts/{layoutId}/seats` · `publishLayout` POST `/admin/layouts/{layoutId}/publish` · `deleteLayoutDraft` DELETE `/admin/layouts/{layoutId}` |
| Showtimes | `getCinemaBillboard` GET `/cinemas/{cinemaId}/showtimes` · `listMovieShowtimes` GET `/movies/{movieId}/showtimes` · `getShowtime` GET `/showtimes/{showtimeId}` · `getCinemaSchedule` GET `/admin/cinemas/{cinemaId}/schedule` · `createShowtime` POST `/admin/showtimes` · `adminGetShowtime` GET `/admin/showtimes/{showtimeId}` · `updateShowtime` PUT `/admin/showtimes/{showtimeId}` · `deleteShowtimeDraft` DELETE `/admin/showtimes/{showtimeId}` · `publishShowtime` POST `/admin/showtimes/{showtimeId}/publish` · `getCancellationImpact` GET `/admin/showtimes/{showtimeId}/cancellation-impact` · `cancelShowtime` POST `/admin/showtimes/{showtimeId}/cancel` · `listShowtimeConflicts` GET `/admin/showtimes/conflicts` · `acknowledgeRuntimeChange` POST `/admin/showtimes/{showtimeId}/acknowledge-runtime` |
| Pricing | `listTicketTypes` GET `/admin/ticket-types` · `upsertTicketType` PUT `/admin/ticket-types/{code}` · `listPriceLists` GET `/admin/cinemas/{cinemaId}/price-lists` · `createPriceList` POST `/admin/cinemas/{cinemaId}/price-lists` · `getPriceList` GET `/admin/price-lists/{priceListId}` · `updatePriceList` PUT `/admin/price-lists/{priceListId}` · `publishPriceList` POST `/admin/price-lists/{priceListId}/publish` · `deletePriceListDraft` DELETE `/admin/price-lists/{priceListId}` · `getDayParts` GET `/admin/cinemas/{cinemaId}/day-parts` · `replaceDayParts` PUT `/admin/cinemas/{cinemaId}/day-parts` · `getFeePolicy` GET `/admin/cinemas/{cinemaId}/fee-policy` · `updateFeePolicy` PUT `/admin/cinemas/{cinemaId}/fee-policy` · `listTaxPolicies` GET `/admin/tax-policies` · `createTaxPolicy` POST `/admin/tax-policies` · `simulatePricing` POST `/admin/pricing/simulate` |
| Bookings | `getSeatMap` GET `/showtimes/{showtimeId}/seat-map` · `holdSeats` POST `/bookings` · `getBooking` GET `/bookings/{bookingId}` · `changeTicketTypes` PUT `/bookings/{bookingId}/ticket-types` · `abandonBooking` DELETE `/bookings/{bookingId}` · `startCheckout` POST `/bookings/{bookingId}/checkout` · `cancelCheckout` POST `/bookings/{bookingId}/checkout/cancel` · `lookupBooking` POST `/bookings/lookup` · `requestCancellationLink` POST `/bookings/{bookingId}/cancellation-link` · `cancelBooking` POST `/bookings/{bookingId}/cancel` · `listMyBookings` GET `/me/bookings` · `adminListBookings` GET `/admin/bookings` · `adminGetBooking` GET `/admin/bookings/{bookingId}` · `adminGetSeatMap` GET `/admin/showtimes/{showtimeId}/seat-map` · `blockSeats` POST `/admin/showtimes/{showtimeId}/seat-blocks` · `releaseBlockedSeats` POST `/admin/showtimes/{showtimeId}/seat-blocks/release` · `checkInTicket` POST `/check-ins` · `checkInManually` POST `/check-ins/manual` · `listCheckInShowtimes` GET `/check-ins/showtimes` |
| Payments | `receivePaymentWebhook` POST `/webhooks/payments/{provider}` · `adminListPayments` GET `/admin/payments` · `adminGetPayment` GET `/admin/payments/{paymentId}` · `syncPayment` POST `/admin/payments/{paymentId}/sync` · `listRefunds` GET `/admin/refunds` · `retryRefund` POST `/admin/refunds/{refundId}/retry` · `resolveRefund` POST `/admin/refunds/{refundId}/resolve` |
| Users | `getMe` GET `/me` · `updateMe` PUT `/me` · `updateMyConsents` PUT `/me/consents` · `adminListUsers` GET `/admin/users` · `adminGetUser` GET `/admin/users/{userId}` · `replaceUserRoles` PUT `/admin/users/{userId}/roles` · `listAuditLog` GET `/admin/audit-log` |
| Notifications y plataforma | `adminListNotifications` GET `/admin/notifications` · `retryNotification` POST `/admin/notifications/{notificationId}/retry` · `getPublicConfig` GET `/config/public` |

Un test de contrato lee `/openapi/v1.json` y falla si falta alguno, sobra o cambia de ruta. **Los hubs no aparecen en OpenAPI**: su contrato es la tabla de §4.5.7, y sus tipos en TypeScript se escriben a mano.

### 4.13 Encaje con el frontend (05)

**Los huecos de 05 §5.8, uno a uno:**

| Hueco | Resolución | Dónde |
|---|---|---|
| G-01 Identidad del invitado | **Aceptado**, con un matiz: conviene `localStorage` y no `sessionStorage`, para que RN-RES-008 valga entre pestañas. El token pasa a ser firmado, sin guardarse en la BD | §4.5.4 |
| G-02 Sustituir un bloqueo propio | **Aceptado.** Misma transacción; si falla, se conserva el anterior | §4.5.3, pasos 4–6 |
| G-03 Check-in sin idempotencia | **Aceptado y reforzado.** La clave se guarda en la misma transacción que marca el boleto, no en la tabla genérica | §4.5.6 |
| G-04 Geometría del mapa | **Aceptado.** Una sola respuesta con posiciones y estado | §4.5.5 |
| G-05 SignalR o SSE | **SignalR**, con consulta periódica como base y un adaptador por backend detrás de `SeatMapChannel` | ADR-018, §4.5.7 |
| G-06 Hora del servidor | **Aceptado.** `serverTimeUtc` en `Booking` | §4.5.5 |
| G-07 CORS | **Aceptado.** Lista exacta de 05 | §3.2 |
| G-08 `ETag` en el backoffice | **Aceptado.** `version` en el cuerpo e `If-Match` | §3.2 |
| G-09 Parámetros públicos | **Aceptado.** `GET /config/public` | §4.9 |
| G-10 URL de retorno | **Aceptado.** La construye el servidor | §4.5.5 |

**Diferencias que hay que corregir en 05** (manda este catálogo):

| # | 05 dice | 03 define | Motivo |
|---|---|---|---|
| 1 | `POST /bookings` → `201 Booking` + `bookingToken` | `201 {booking, bookingToken?}` | La misma forma que `lookup`: el token de acceso no se mezcla con los datos de la reserva |
| 2 | `layoutVersionId` en el mapa | `layoutId` | Es el nombre en el resto del catálogo |
| 3 | `status` del mapa público: `Available`, `Held`, `Sold`, `Blocked` (§3.1) | `Available`, `Taken` | Es la propia sugerencia de 05 §5.3 |
| 4 | `409 Showtime.SalesClosed` al pedir el mapa | `200` con `salesStatus` | Un `GET` no debe fallar porque cerró la venta |
| 5 | `createSseChannel` con `EventSource` | Adaptador de SignalR, con la misma interfaz `SeatMapChannel` | ADR-018. Las pantallas no cambian |
| 6 | `customer.fullName` obligatorio | Opcional; se añade `marketingConsent?` | Q-19, RN-USR-009 |
| 7 | — | `POST /bookings/{bookingId}/checkout/cancel` | Sin él, volver atrás desde la pasarela deja las butacas retenidas |
| 8 | `422 Booking.Cancellation.TicketsUsed` | `409` | Choca con el estado actual (§3.2). El `code` no cambia |
| 9 | Token del enlace de cancelación, sin cabecera definida | También en `X-Booking-Token`, de ámbito `cancel`. Con otro, `403 Booking.CancellationLinkRequired` | Una sola cabecera |
| 10 | `/check-ins` y `/check-ins/manual` sin complejo | Añaden `cinemaId` obligatorio | RN-TKT-005 con personal de varios complejos |
| 11 | `notices` como texto | Códigos `CheckId`, `CheckAge` | El texto lo pone la app |
| 12 | `GET /me/bookings?status=` | `?period=upcoming\|past` | El estado no separa próximas y pasadas |
| 13 | `DELETE …/seat-blocks` con cuerpo | `POST …/seat-blocks/release` | Un `DELETE` con cuerpo no es fiable |
| 14 | `GET /admin/bookings/{id}` → `Booking` ampliado | `{booking, timeline[], payments[], checkInAttempts[]}` | Reutiliza el tipo tal cual |
| 15 | `POST /admin/bookings/{id}/refunds` en H7 | **F2** | Es el reembolso discrecional (RN-PAY-018). En el MVP los reembolsos son automáticos y Finanzas atiende los fallidos |
| 16 | `GET /admin/refunds?status=RefundFailed` | `?status=ManualReview` | `RefundFailed` es un estado de la reserva, no del reembolso |
| 17 | `GET · PUT /admin/users/{id}/roles` con `{roles[], cinemaIds[]}` | `PUT` con `{assignments:[{role, cinemaId?}]}`; se lee en `GET /admin/users/{id}` | Cada rol tiene su propio complejo |
| 18 | `occurredAt` en la auditoría | `occurredAtUtc` | Convención de nombres |
| 19 | Butacas nuevas del editor | El editor genera su `seatId` | Permite emparejarlas y que los errores las señalen con `seatIds[]` |

Las rutas de 05 §5.2, y las de §5.6 no citadas aquí, coinciden. Los campos que 05 pedía de más (`currency`, `slug`, `nextBusinessDateWithShowtimes`, `cancellation-impact`, lista de funciones para la puerta) ya están incorporados.

---

## 5. Flujo de compra de extremo a extremo

### 5.1 Camino feliz

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente
    participant W as Web
    participant S as Showtimes
    participant B as Bookings
    participant R as Pricing
    participant P as Payments
    participant G as Pasarela
    participant N as Notifications

    C->>W: Elige complejo y fecha
    W->>S: GET /cinemas/{id}/showtimes?date=
    S-->>W: Cartelera con precio "desde"
    W->>B: GET /showtimes/{id}/seat-map
    B-->>W: Mapa y disponibilidad
    C->>W: Elige C4 y C5
    W->>B: POST /bookings (Idempotency-Key)
    B->>R: QuoteAsync (todo ADULT)
    R-->>B: Cotización + price_list_id
    Note over B: Una transacción: advisory lock,<br/>butacas Held, reserva Held (8 min)
    B-->>W: 201 Booking + bookingToken
    B--)W: SignalR SeatsChanged al resto del grupo
    C->>W: C5 es CHILD
    W->>B: PUT /bookings/{id}/ticket-types
    B->>R: QuoteAsync (misma tarifa)
    B-->>W: Booking con total 580.00 DOP
    C->>W: Correo, términos y pagar
    W->>B: POST /bookings/{id}/checkout (Idempotency-Key)
    Note over B: Transacción: PaymentPending,<br/>hold ampliado, intento 1
    B->>P: CreatePaymentAsync(bookingId, 1, 580.00)
    P->>G: Crea la sesión de pago
    G-->>P: URL
    P-->>B: paymentId, checkoutUrl
    B-->>W: redirectUrl
    W->>G: Redirige
    C->>G: Paga con tarjeta
    G->>P: POST /webhooks/payments/{provider}
    P-->>G: 200 (guardado en la bandeja)
    G-->>W: Vuelve a la web
    W->>B: SignalR JoinBooking(id, token)
    loop cada pocos segundos, hasta Confirmed
        W->>B: GET /bookings/{id}
    end
    P--)B: PaymentSucceededV1
    Note over B: Transacción: butacas Sold,<br/>boletos emitidos, Confirmed
    B--)N: BookingConfirmedV1
    B--)W: SignalR BookingStatusChanged (Confirmed)
    W->>B: GET /bookings/{id}
    B-->>W: Booking con código y QR de cada boleto
    N->>C: Correo con los QR
    Note over C,B: El día de la función
    C->>B: El acomodador lee el QR (POST /check-ins)
    B-->>C: Valid
```

La vuelta del navegador (paso anterior al bucle) **no confirma nada** (RN-PAY-005). Si el webhook tarda, el cliente ve "Estamos confirmando tu pago" y la web sigue preguntando. El aviso de SignalR solo adelanta la respuesta; quien la garantiza es la consulta.

### 5.2 Qué pasa cuando algo falla

| # | Fallo | Qué hace el sistema | Regla / caso |
|---|---|---|---|
| F-01 | Dos clientes piden la misma butaca | El segundo recibe `409` con `takenSeatIds`; la web marca esas y conserva el resto de su selección | RN-RES-002, 003, 028 |
| F-02 | Doble clic o reintento de red | La misma `Idempotency-Key` devuelve la misma respuesta | RN-RES-029 |
| F-03 | El cliente no paga | El hold vence. Las butacas quedan libres al instante para quien las pida; el barrido solo limpia | RN-RES-004, 005 |
| F-04 | La pasarela no responde al crear la sesión | `503`. La reserva queda `PaymentPending`: repetir el checkout reutiliza el intento 1 gracias a `(booking_id, attempt_no)` | RN-PAY-002 |
| F-05 | La API se cae entre el *commit* y la llamada a la pasarela | Igual que F-04: no se cobró nada. Si nadie reintenta, vence | — |
| F-06 | Tarjeta rechazada | `PaymentFailedV1` → `Held` si queda tiempo; hasta 3 intentos | RN-RES-020 |
| F-07 | Vuelve atrás desde la pasarela | `POST …/checkout/cancel` cierra la sesión de pago y la reserva vuelve a `Held`. Si ya había pagado, `409` y sigue la confirmación | RN-PAY-010 |
| F-08 | Webhook duplicado | La PK `(provider, provider_event_id)` lo descarta | RN-PAY-006 |
| F-09 | Webhooks desordenados | Transiciones monotónicas: un `Failed` no pisa a un `Succeeded` | RN-PAY-006 |
| F-10 | El webhook no llega nunca | `PaymentStatusSyncWorker` pregunta a los 2 min | RN-PAY-005 |
| F-11 | **Pago tardío** (el hold ya venció) | Intenta recuperar las mismas butacas: si están libres, confirma; si no, reembolso del 100 % y correo | RN-RES-019, RN-PAY-012 |
| F-12 | Dos pagos correctos | El segundo genera `BookingPaymentRejectedV1` y se devuelve | RN-PAY-004 |
| F-13 | Importe o moneda distintos | No confirma, devuelve y **alerta**: indica un fallo nuestro o un intento de fraude | RN-RES-018 |
| F-14 | El correo no sale | La reserva sigue confirmada y el QR está en la web | RN-NOT-002 |
| F-15 | Mismo QR en dos puertas | Solo un `UPDATE` afecta a una fila. El otro ve `AlreadyUsed` con hora y puerta | RN-TKT-003 |
| F-16 | El reembolso falla 6 veces (el intento y sus 5 reintentos) | `ManualReview`, bandeja de Finanzas y alerta | RN-PAY-015 |
| F-17 | La puerta pierde la respuesta y reintenta | La misma `Idempotency-Key` repite el veredicto `Valid` | RN-TKT-003, 008 |
| F-18 | Se cae un hub o se pierde un aviso | La web consulta cada 15 s, y al reconectar vuelve a unirse y recarga. Un salto de versión también recarga. La compra no se entera | RN-RES-028, ADR-018 |

**Pago tardío y pago duplicado:**

```mermaid
sequenceDiagram
    autonumber
    participant P as Payments
    participant B as Bookings
    participant DB as PostgreSQL
    participant N as Notifications

    Note over B: 10:00 hold · 10:08 checkout, ampliado a 10:18<br/>10:23 barrido: Expired, butacas libres
    P--)B: 10:25 PaymentSucceededV1
    B->>DB: advisory lock + SELECT reserva FOR UPDATE
    alt Ya estaba Confirmed con otro pago
        B--)P: BookingPaymentRejectedV1 (Duplicate)
        P->>P: Refund 100 %
    else Expired y las mismas butacas están libres
        B->>DB: vuelve a tomarlas, Sold, emite boletos
        B--)N: BookingConfirmedV1
    else Expired y alguna ya se vendió
        B->>DB: ConfirmationFailed
        B--)P: BookingConfirmationFailedV1
        B--)N: correo "no pudimos confirmar"
        P->>P: Refund 100 % con reintentos
        P--)B: RefundSucceededV1
        B->>DB: Refunded
    end
```

### 5.3 El cine cancela una función con ventas

```mermaid
sequenceDiagram
    autonumber
    actor M as CinemaManager
    participant S as Showtimes
    participant B as Bookings
    participant P as Payments
    participant N as Notifications

    M->>S: POST /admin/showtimes/{id}/cancel {TechnicalFailure}
    S->>S: Cancelled + outbox (una transacción)
    S-->>M: 202
    S--)B: ShowtimeCancelledV1
    B->>B: advisory lock: instantánea Cancelled, nadie más puede reservar
    loop lotes de 50
        B->>B: Held → Abandoned
        B->>B: Confirmed → CancellationRequested, boletos Voided
        B--)P: BookingCancellationRequestedV1 (100 %, cargos incluidos)
        B--)N: correo de función cancelada
    end
    loop por reembolso
        P->>P: RefundWorker con reintentos
        P--)B: RefundSucceededV1
        B--)N: BookingRefundedV1
    end
    Note over B: Las PaymentPending no se tocan:<br/>si llega el pago, se devuelve como en F-11
```

- Las butacas **no se liberan** (RN-RES-025).
- Cada reserva es una transacción: si el proceso se cae a mitad, continúa donde quedó, porque solo procesa las que siguen en `Confirmed`.
- El gerente ve el avance en `GET /admin/bookings?showtimeId=&status=`.

---

## 6. Roadmap por fases y sprints

### 6.1 Supuestos

- **Una persona, 17,5 h por semana** (el centro de 15–20 h). Son 35 h por sprint; se planifican entre 28 y 35, y el resto es margen.
- Empieza el **4 de enero de 2027**. No descuenta vacaciones ni festivos: cada semana sin trabajar desplaza todo una semana.
- Tallas: **S** ≤ 4 h · **M** 5–12 h · **L** 13–24 h · **XL** 25–40 h (una XL se parte antes de empezarla).

| Dedicación | Hasta S14 | Con S15–S16 |
|---|---|---|
| 15 h/semana | ≈ 42 semanas | ≈ 47 semanas |
| **17,5 h/semana (plan)** | **36 semanas** | **40 semanas** |
| 20 h/semana | ≈ 32 semanas | ≈ 35 semanas |
| Tiempo completo (≈ 32 h efectivas) | ≈ 20 semanas | ≈ 22 semanas |

### 6.2 Diagrama de Gantt

```mermaid
gantt
    title Backend .NET (sprints de 2 semanas)
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    section Sprint 0
    S0.1 Compila en .NET 10 :crit, s01, 2027-01-04, 14d
    S0.2 Persistencia y compose :crit, s02, 2027-01-18, 14d
    S0.3 Consultas y endpoints :crit, s03, 2027-02-01, 14d
    S0.4 Tests, CI y Movies v2 :crit, s04, 2027-02-15, 14d
    section A Cimientos y complejos
    S1 Outbox y usuarios :crit, s1, 2027-03-01, 14d
    S2 Roles y complejos :crit, s2, 2027-03-15, 14d
    S3 Salas y layouts :crit, s3, 2027-03-29, 14d
    section B Programacion y precios
    S4 Funciones en borrador :crit, s4, 2027-04-12, 14d
    S5 Solapes y tarifario :crit, s5, 2027-04-26, 14d
    S6 Motor de precios :s6, 2027-05-10, 14d
    S7 Publicar y cartelera :crit, s7, 2027-05-24, 14d
    Cartelera publica :milestone, ms7, 2027-06-07, 0d
    section C Venta
    S8 Hold atomico :crit, s8, 2027-06-07, 14d
    S9 Mapa, cotizacion y k6 :crit, s9, 2027-06-21, 14d
    S10 Checkout :crit, s10, 2027-07-05, 14d
    S11 Webhooks y confirmacion :crit, s11, 2027-07-19, 14d
    Primera compra completa :milestone, ms11, 2027-08-02, 0d
    section D Operacion
    S12 Pago tardio y reembolsos :s12, 2027-08-02, 14d
    S13 Correo y check-in :crit, s13, 2027-08-16, 14d
    Entrar al cine :milestone, ms13, 2027-08-30, 0d
    S14 Cancelaciones :crit, s14, 2027-08-30, 14d
    Final previsto :milestone, ms14, 2027-09-13, 0d
    section E Opcional
    S15 Pasarela de prueba :s15, 2027-09-13, 14d
    S16 Demo publica :s16, 2027-09-27, 14d
    Demo en internet :milestone, ms16, 2027-10-11, 0d
```

En rojo, los sprints que contienen trabajo de la ruta crítica hasta S14.

### 6.3 Sprint a sprint

| Sprint | Fechas (2027) | Objetivo | Historias (§8) | h | Entregable que se puede enseñar | Criterio de aceptación |
|---|---|---|---|---|---|---|
| **S0.1** | 4 ene – 17 ene | Que compile en cualquier máquina, en .NET 10, y que los handlers se ejecuten | STB-00, STB-01, STB-02, STB-03, STB-06 | 31 | `dotnet build` en verde en Linux y en la CI | E0–E3 y E6 de 02 §10. El test «todo comando y consulta tiene su handler» pasa. MediatR ya no está |
| **S0.2** | 18 ene – 31 ene | Que guardar guarde, y un entorno que arranca con una orden | STB-04, STB-09 | 28 | `docker compose up` y un test que edita una película y la vuelve a leer de la BD | E4 y E9. Dos ediciones simultáneas → una recibe `409` |
| **S0.3** | 1 feb – 14 feb | Primer uso real por HTTP | STB-05, STB-07 | 32 | Crear y consultar una película desde Scalar con un token de Keycloak | E5 y E7. Anónimo `200` al leer; escribir sin token `401`, sin permiso `403`, con permiso `201` |
| **S0.4** | 15 feb – 28 feb | Red de seguridad y catálogo correcto | STB-08, STB-10 | 31 | Una película pasa de borrador a publicada, y la CI bloquea un PR roto | E8 y E10. Cada BUG-001…012 tiene su test de regresión. Transiciones de 01 §6.1 cubiertas. **Se recalcula este plan con las horas reales** |
| **S1** | 1 mar – 14 mar | Eventos fiables y usuarios propios | STB-11, USR-01 | 32 | Un evento publicado dos veces produce un solo efecto; `GET /me` devuelve permisos | E11. Crear un módulo nuevo desde la plantilla lleva menos de una hora |
| **S2** | 15 mar – 28 mar | Personal con permisos por complejo | USR-02, USR-03, USR-04, CIN-01 | 34 | El Admin crea un complejo y le asigna un gerente | El gerente edita su complejo y recibe `403` en otro. El cambio queda en la auditoría |
| **S3** | 29 mar – 11 abr | Salas con su mapa | CIN-02, CIN-03, CIN-04 | 32 | Una sala de 10×12 con pasillo, VIP y silla de ruedas, publicada en versión 1 | HU-11. Una versión publicada no se modifica; la versión 2 convive con la 1 |
| **S4** | 12 abr – 25 abr | Programar funciones en borrador | CIN-05, SHW-01, SHW-02 | 28 | Función a las 23:30 con su fecha operativa y su fin calculados | Tabla de tiempos con trasnoche y cambio de horario. Los incumplimientos salen todos juntos |
| **S5** | 26 abr – 9 may | Sin solapes, y base de precios | MOV-01, SHW-03, SHW-04, PRC-01, PRC-02 | 31 | Parrilla de una sala; catálogo público | HU-12 sin la publicación. Dos altas solapadas a la vez → una entra y otra recibe `409` |
| **S6** | 10 may – 23 may | Precio calculado y explicado | PRC-03, PRC-04, PRC-05, PRC-06, OPS-01 | 35 | El simulador muestra cómo se llega a 580.00 DOP; el *staging* se actualiza solo | HU-14. 01 Anexo B reproducido. Un tarifario ambiguo no se publica |
| **S7** | 24 may – 6 jun | **Hito: cartelera pública** | MOV-02, SHW-05, SHW-06, SHW-07, SHW-08 | 31 | Cartelera de un complejo y una fecha, con precio «desde», en *staging* | HU-01 y HU-02. No se publica sin precio ni layout. Los conflictos aparecen listados |
| **S8** | 7 jun – 20 jun | Bloquear butacas sin doble venta | BKG-01, BKG-02, BKG-03 | 34 | Dos navegadores piden la misma butaca y solo uno la consigue | HU-04. 50 peticiones en paralelo → 1 éxito. Un hold vencido se recupera sin el barrido. Sustituir el propio no choca |
| **S9** | 21 jun – 4 jul | Mapa y precio de la compra | BKG-04, BKG-05, BKG-06, BKG-08, BKG-12 | 32 | Elegir butacas, cambiar CHILD y ver el total; el gerente bloquea una fila | HU-03, HU-05 y HU-15. **k6: `verify.sql` devuelve 0 filas** (criterio de salida de H4) |
| **S10** | 5 jul – 18 jul | Llegar a pagar | USR-05, BKG-07, BKG-09, PAY-01, PAY-02 | 35 | Checkout que abre la página de pago simulada y permite volver atrás; dos navegadores ven ocuparse la misma butaca al instante | RN-RES-006 probada en sus límites. La pasarela falsa pasa la suite de contrato. Los tests de hubs de §4.5.8 pasan, y con el hub apagado la compra sigue funcionando |
| **S11** | 19 jul – 1 ago | **Hito: primera compra completa** | BKG-10, BKG-16, BKG-19, PAY-03, PAY-04 | 35 | Compra de principio a fin con pasarela simulada; el QR aparece solo en pantalla | HU-06 y HU-07 sin el correo. Aviso duplicado, desordenado y sin firma probados |
| **S12** | 2 ago – 15 ago | Que el dinero siempre cuadre | BKG-11, BKG-18, BKG-20, PAY-05, PAY-06, OPS-02 | 35 | Botón «Pagar tarde»: con butacas libres confirma, sin ellas devuelve. La ocupación del complejo sube en directo | F-11, F-12, F-13 y F-16 automatizados. Panel con holds, pagos y reembolsos |
| **S13** | 16 ago – 29 ago | **Hito: entrar al cine** | BKG-13, BKG-17, NOT-01, NOT-02 | 34 | El correo llega con su QR; el segundo escaneo dice «ya utilizado» | HU-07 y HU-08. Dos lectores a la vez → uno entra. Repetir un escaneo por fallo de red sigue siendo válido. Con el SMTP caído, la venta sigue |
| **S14** | 30 ago – 12 sep | **Hito: operación completa. Final previsto** | MOV-03, BKG-14, BKG-15, NOT-03 | 32 | El gerente cancela una función con 60 reservas y todas acaban devueltas | HU-09 y HU-13. Matar el proceso a mitad y reanudar no duplica ni olvida ninguna |
| **S15** *(opcional)* | 13 sep – 26 sep | Pasarela en modo de prueba | SHW-09, PAY-08, NOT-04, OPS-03, OPS-04 | 35 | Compra y reembolso con tarjetas de prueba del proveedor | La suite de contrato pasa contra el proveedor. Los límites de peticiones responden `429` |
| **S16** *(opcional)* | 27 sep – 10 oct | **Hito: demo pública** | PAY-07, OPS-05, OPS-06, OPS-07, OPS-08 | 29 | Versión 1.0 en internet, con datos de ejemplo | Checklist de §10 completa, salvo lo de 💰 si no se cobra dinero real. Restauración de la copia probada y cronometrada |

**Dentro de cada sprint:** una historia = una rama = un PR pequeño. Si el jueves de la segunda semana algo no está, se mueve; no se alarga el sprint. El último día: demo grabada de 3 minutos, notas de lo aprendido y siguiente sprint. Las demos **son** el portafolio: guárdalas todas y enlázalas en el README.

### 6.4 Ruta crítica y dependencias

```mermaid
flowchart LR
    S0[Sprint 0<br/>base estable] --> E11[Outbox] --> CIN[Complejos<br/>y layouts] --> SHW[Funciones] --> PUB[Publicar]
    PRC[Pricing] --> PUB --> SNAP[Instantáneas] --> HOLD[Hold] --> COT[Cotización] --> CHK[Checkout] --> CONF[Confirmación]
    PAY[Pasarela falsa<br/>y webhooks] --> CONF --> CAN[Cancelación<br/>por el cine] --> FIN[Final previsto<br/>S14]
    CONF --> QR[QR y check-in] --> FIN
    HOLD --> MAP[Mapa en vivo<br/>SignalR] --> LIVE[Hubs del comprador<br/>y del backoffice] --> FIN
    CONF --> LIVE
    FIN -.->|opcional| REAL[Pasarela de prueba] -.-> REL[Demo pública]
    CONF --> NOT[Correo] --> CAN
    REF[Reembolsos] --> CAN
```

- **La cadena de dependencias más larga hasta S14 suma 297 h**, la mitad del total. Con una segunda persona el plazo podría acercarse a la mitad, pero no bajar de ahí.
- **Se pueden adelantar o mover sin retrasar nada:** Pricing (S5–S6) respecto a los borradores de función, los hubs de SignalR, la auditoría, el despliegue a *staging* y las métricas.
- **No se puede adelantar:** la confirmación (S11) necesita a la vez el hold, la cotización y los webhooks.
- **Dependencias externas:** país, moneda e impuestos (Q-01, Q-02) antes de S5; textos legales y política de reembolso (Q-05) antes de S10, aunque sean de ejemplo. El proveedor de pago (Q-03) solo hace falta para S15. El **alta como comercio** solo es necesaria para cobrar dinero real, y su revisión puede tardar semanas.

### 6.5 Correspondencia con los hitos de 02 §11.1

| Hito de 02 | Sprints | Cambio |
|---|---|---|
| H0 Sprint 0 | S0.1–S1 | E6 se adelanta a S0.1 y E9 a S0.2, porque E7 necesita Keycloak. El primer test de integración nace en E4, no en E8 |
| H1 Catálogo y backoffice | S1–S3 | El catálogo público sale en S5 |
| H2 Programación | S4, S5 y S7 | Partido en dos: la publicación espera a Pricing |
| H3 Tarifas | S5–S6 | Pasa **antes** de publicar (D-04) |
| H4 Inventario y bloqueo | S8–S9 | El mapa en vivo (SignalR) pasa a S10, y los otros dos hubs a S11 y S12 |
| H5 Pago | S10–S12 | — |
| H6 Boleto y puerta | S11 y S13 | El QR sale con la confirmación |
| H7 Cancelación y pasarela real | S14, y S15–S16 si se quiere | La pasarela pasa a ser opcional y en modo de prueba |

### 6.6 Si hay que recortar

Quita en este orden, sin tocar nunca lo que protege el dinero o las butacas:

1. **S15 y S16 enteros (64 h).** Ya están fuera del final previsto: la pasarela falsa enseña el mismo diseño y más casos raros que una de verdad.
2. Lo que no es *Must* antes de S14: el hub de backoffice (4 h) y el bloqueo de butacas por el gerente (4 h).
3. El hub del comprador (3 h): la página de resultado funciona igual, consultando. El del mapa se queda, porque es lo más vistoso de la demo.
4. Cancelación por el cliente (8 h): `CustomerCancellationEnabled=false`, y decirlo antes de pagar.

No se recorta: reembolsos automáticos, idempotencia, consulta de estado a la pasarela ni prueba de carga.

**Si publicas la demo en internet**, estas historias dejan de ser opcionales: límites de peticiones (OPS-03), copias de seguridad (OPS-05) y revisión de seguridad (OPS-07).

---

## 7. Fases 2 y 3 (esbozo)

Se detallan cuando el MVP esté funcionando: lo que se aprenda cambiará las prioridades.

| Fase | Contenido | Qué hay ya preparado en el MVP | Estimación |
|---|---|---|---|
| **F2** «Operar un complejo completo» (01 §11.2) | Taquilla y caja, reprogramación y canje, programación semanal, reportes de taquilla, festivos y cortesías, butaca huérfana, 2FA, conciliación | `channel` en la reserva; `ShowtimeRescheduledV1`; `business_date`; reglas de precio extensibles; `token_version` | ≈ 10–14 sprints, muy aproximado |
| **F3** «Crecer el ingreso por cliente» (01 §11.3) | Promociones, fidelización, dulcería, tarjetas regalo, check-in sin conexión, contracargos, liquidación a distribuidoras | La cotización guarda sus pasos; el QR se verifica sin BD; los reembolsos admiten importes parciales | Sin estimar |
| **Después de S14, paso 1** · Factura electrónica e-CF ([08 §4](08-republica-dominicana-y-erp.md#4-factura-electrónica-e-cf)) | Módulo `Fiscal`: factura de consumo y nota de crédito firmadas, numeración, envío a la DGII o a un simulador | `BookingConfirmedV1` y `BookingRefundedV1`; el `PriceQuote` guarda cada línea y su impuesto | 67 h (backend y frontend). No cuenta en los totales |
| **Después de S14, paso 2** · Personal y cuadrante ([07 §18](07-rrhh-y-nomina.md#18-diseño-técnico-en-net-y-coste)) | Versión mínima: necesidad de personal según la programación, cuadrante con dos editores en vivo y clasificador de horas. Completa: además, contratos, marcajes, ausencias y prenómina. Sin nómina en dinero | `business_date` y `occupied_until_utc` en las funciones; corte del día y país en los complejos | Mínima, 132 h; completa, 355 h (backend y frontend). No cuenta en los totales de este plan |
| **Después de S14, paso 3** · Archivos TXT ([08 §6](08-republica-dominicana-y-erp.md#6-archivos-txt-pago-de-nómina-y-tss)) | Módulo `Disbursements`: pago de nómina por banco y archivo mensual de la TSS, a partir de importes ya calculados | Nada: es independiente | 38 h (backend y frontend). No cuenta en los totales |

**Orden recomendado, con perfil ERP** ([08 §1](08-republica-dominicana-y-erp.md#1-respuesta-corta)): e-CF, cuadrante y archivos TXT. Después, lo que queda de F2: (1) reportes de taquilla, que son lo que el cine necesita a diario; (2) reprogramación; (3) taquilla; (4) conciliación. El e-CF es obligatorio en República Dominicana, pero el MVP no lo espera, porque no cobra de verdad. **Sin e-CF no se vende.**

**Cambios técnicos previstos:** módulo `Reporting` con tablas propias alimentadas por eventos; Quartz para tareas con calendario; con más de una réplica de la API, el *backplane* de Redis para SignalR (§4.5.7), que puede servir también de caché compartida.

---

## 8. Backlog priorizado

80 historias: **646 h**. Hasta S14, el final previsto, son 70 historias y **582 h** (*Must* 574, *Should* 8). La fase opcional S15–S16 suma 10 historias y **64 h** (*Must* 52, *Should* 9, *Could* 3); ahí la prioridad indica qué es imprescindible **si decides hacerla**. Las horas son la estimación central; la talla da el margen. «Depende de» solo lista las dependencias directas.

### EP-00 Estabilización — 142 h

| ID | Historia | MoSCoW | Talla | h | Sprint | Depende de | Referencias |
|---|---|---|---|---|---|---|---|
| STB-00 | ADR en `docs/adr/`, *issues* y tablero | Must | S | 3 | S0.1 | — | E0 · ARQ, DX-004 |
| STB-01 | Build reproducible: renombrar `API`→`Api`, `.slnx`, props y CPM. CI mínima que solo compila | Must | S | 4 | S0.1 | STB-00 | E1 · BUG-014, CFG-005 |
| STB-02 | Subir a .NET 10 | Must | M | 5 | S0.1 | STB-01 | E2 · CFG-006, 008 |
| STB-03 | Dispatcher propio, `IModule` y 4 proyectos por módulo (ADR-007) | Must | L | 14 | S0.1 | STB-02 | E3 · BUG-001, 004, 008, CFG-007 |
| STB-06 | Pipeline de validación, logs y errores | Must | M | 5 | S0.1 | STB-03 | E6 · BUG-005, 012, 015, SEC-002 |
| STB-04 | Persistencia que guarda de verdad + proyecto de tests de integración con la primera regresión | Must | L | 16 | S0.2 | STB-03 | E4 · BUG-002, 006, 011, SEC-005 |
| STB-09 | `compose.yaml` con PostgreSQL 18, Keycloak y Mailpit; Dockerfile y README | Must | M | 12 | S0.2 | STB-01 | E9 · BUG-013, CFG-001…003, SEC-003 |
| STB-05 | Reescribir las consultas Dapper para PostgreSQL | Must | L | 14 | S0.3 | STB-04 | E5 · BUG-003, 007, 010, PERF-003…005 |
| STB-07 | Endpoints de Movies y Genres con JWT, OpenAPI, CORS y *health checks* | Must | L | 18 | S0.3 | STB-05, STB-06, STB-09 | E7 · BUG-009, SEC-001, ARQ-010. `JwtBearer` 10.0.16 arrastra `Microsoft.Bcl.Cryptography` 10.0.2, con aviso de seguridad (NU1903): fijar la 10.0.16 |
| STB-08 | Tests unitarios, de regresión y de arquitectura; CI completa y rama protegida | Must | L | 16 | S0.4 | STB-07 | E8 · DX-001, DX-004 |
| STB-10 | Movies v2: ciclo editorial, estreno, clasificación por país | Must | L | 15 | S0.4 | STB-08 | E10 · DDD-001…009, BUG-016, RN-MOV-001…013 |
| STB-11 | Outbox/inbox, `IdempotencyFilter`, transacciones y plantilla de módulo | Must | L | 20 | S1 | STB-10 | E11 · BUG-017, ARQ-012 |

### EP-01 Users — 36 h

| ID | Historia | MoSCoW | Talla | h | Sprint | Depende de | Referencias |
|---|---|---|---|---|---|---|---|
| USR-01 | Perfil local al primer acceso, permisos como *claims* y `GET /me` | Must | M | 12 | S1 | STB-07 | RN-USR-002, 005 |
| USR-02 | El Admin asigna roles por complejo; primer Admin por configuración | Must | M | 8 | S2 | USR-01 | RN-USR-005, 006 |
| USR-03 | Matriz de permisos y guardia de alcance por complejo | Must | M | 8 | S2 | USR-02 | RN-USR-006, 007 |
| USR-04 | Interceptor de auditoría, con los datos personales ocultos (§3.4), y `GET /admin/audit-log` | Must | M | 6 | S2 | STB-11 | RN-USR-008, 010, RN-PRC-019 |
| USR-05 | Consentimientos de la cuenta y en el checkout | Must | S | 2 | S10 | USR-01 | RN-USR-009 |

### EP-02 Movies — 14 h

| ID | Historia | MoSCoW | Talla | h | Sprint | Depende de | Referencias |
|---|---|---|---|---|---|---|---|
| MOV-01 | Catálogo público: búsqueda sin acentos, ficha y próximos estrenos | Must | S | 4 | S5 | STB-10 | RN-MOV-021, 022, HU-02 |
| MOV-02 | Cambiar la duración publica `MovieRuntimeChangedV1` | Must | S | 3 | S7 | SHW-05 | RN-MOV-015 |
| MOV-03 | Archivar con funciones futuras, con y sin ventas | Must | M | 7 | S14 | BKG-15 | RN-MOV-014, 017, 018 |

### EP-03 Cinemas — 48 h

| ID | Historia | MoSCoW | Talla | h | Sprint | Depende de | Referencias |
|---|---|---|---|---|---|---|---|
| CIN-01 | Complejos con zona, moneda, horario y parámetros | Must | M | 12 | S2 | STB-11, USR-03 | RN-VEN-001…003 |
| CIN-02 | Salas, formatos y mantenimiento | Must | M | 10 | S3 | CIN-01 | RN-VEN-004, 005, 013, 014 |
| CIN-03 | Layouts versionados con sus validaciones | Must | L | 14 | S3 | CIN-02 | RN-VEN-006…008, 010, 011, 016, HU-11 |
| CIN-04 | Plano en texto (`SeatPlan`, 09 §4.2) y edición de butacas | Must | M | 8 | S3 | CIN-03 | HU-11, RN-VEN-017 |
| CIN-05 | `ICinemasApi` con caché de layouts | Must | S | 4 | S4 | CIN-03 | ADR-009 |

### EP-04 Showtimes — 70 h

| ID | Historia | MoSCoW | Talla | h | Sprint | Depende de | Referencias |
|---|---|---|---|---|---|---|---|
| SHW-01 | Función con tiempos, zona y fecha operativa | Must | L | 14 | S4 | CIN-05 | RN-SHW-005, 010, 011, 023 |
| SHW-02 | Política de programación con todos los incumplimientos a la vez | Must | M | 10 | S4 | SHW-01 | RN-SHW-001, 002, 004, 007…009 |
| SHW-03 | Sin solapes: `EXCLUDE` y test con dos altas simultáneas | Must | M | 5 | S5 | SHW-01 | RN-SHW-006 |
| SHW-04 | Alta, edición y borrado de borradores; parrilla de la sala | Must | M | 8 | S5 | SHW-02 | RN-SHW-016, HU-12 |
| SHW-05 | Publicar con precio y layout; `ShowtimePublishedV1` | Must | M | 8 | S7 | SHW-04, PRC-06 | RN-SHW-012, 014, 015 |
| SHW-06 | Cartelera pública por complejo y fecha, con precio «desde» | Must | M | 8 | S7 | SHW-05 | RN-SHW-026, RN-PRC-017, HU-01 |
| SHW-07 | Cancelar una función sin ventas | Must | M | 5 | S7 | SHW-05 | RN-SHW-019, 021 |
| SHW-08 | Conflictos por duración o mantenimiento | Must | M | 7 | S7 | MOV-02, CIN-02 | RN-MOV-015, RN-VEN-013 |
| SHW-09 | Editar una función publicada sin ventas (`TryFreeze`) | Should | M | 5 | S15 | BKG-03, SHW-05 | RN-SHW-017 |

### EP-05 Pricing — 43 h

| ID | Historia | MoSCoW | Talla | h | Sprint | Depende de | Referencias |
|---|---|---|---|---|---|---|---|
| PRC-01 | `Money` y `Currency` compartidos | Must | S | 4 | S5 | STB-11 | RN-PRC-001, 002 |
| PRC-02 | Tipos de boleto y tarifario con vigencia y versiones | Must | M | 10 | S5 | PRC-01, CIN-01 | RN-PRC-004, 005, 008 |
| PRC-03 | Motor de reglas y detección de ambigüedades | Must | M | 10 | S6 | PRC-02 | RN-PRC-003, 004, 011, 012 |
| PRC-04 | Cargo por servicio, impuestos y desglose | Must | M | 6 | S6 | PRC-03 | RN-PRC-013…015 |
| PRC-05 | Editar, copiar y publicar tarifarios | Must | M | 8 | S6 | PRC-03 | HU-14 |
| PRC-06 | `IPricingApi` y simulador | Must | M | 5 | S6 | PRC-04 | 01 Anexo B |

### EP-06 Bookings — 155 h

| ID | Historia | MoSCoW | Talla | h | Sprint | Depende de | Referencias |
|---|---|---|---|---|---|---|---|
| BKG-01 | Instantáneas de función y layout desde los eventos | Must | M | 10 | S8 | SHW-05 | ADR-009 |
| BKG-02 | Inventario atómico y sus tests de concurrencia | Must | M | 12 | S8 | BKG-01 | RN-RES-002…004 |
| BKG-03 | `POST /bookings` con idempotencia, token de invitado y sustitución del bloqueo propio | Must | M | 12 | S8 | BKG-02, PRC-06 | RN-RES-001, 007, 008, 012, 029, HU-04 |
| BKG-04 | Mapa de butacas con `ETag` y `GET /config/public` | Must | M | 6 | S9 | BKG-02 | RN-RES-028, HU-03 |
| BKG-05 | Barrido de vencidas y abandono | Must | M | 5 | S9 | BKG-03 | RN-RES-005 |
| BKG-06 | Tipos de boleto, elegibilidad y cotización congelada | Must | M | 12 | S9 | BKG-03 | RN-PRC-006, 009, 018, RN-RES-015, 017, HU-05 |
| BKG-08 | Prueba de carga k6 de 06 §7.4 con 0 incoherencias | Must | M | 5 | S9 | BKG-05 | RN-RES-002 |
| BKG-07 | Mapa en vivo con SignalR: hub público tipado, puerto `ISeatMapNotifier`, límites de conexión y tests con tres clientes | Must | M | 7 | S10 | BKG-04, BKG-05 | RN-RES-028, ADR-018, §4.5.7 |
| BKG-09 | Checkout: contacto, avisos, extensión única del hold y volver atrás | Must | M | 8 | S10 | BKG-06, PAY-02 | RN-RES-006, 016, 022, RN-PAY-001 |
| BKG-10 | Confirmación en una transacción y emisión de boletos | Must | M | 10 | S11 | BKG-09, PAY-03 | RN-RES-018, 020, 021, RN-TKT-001, HU-07 |
| BKG-16 | Token del QR y boletos dentro de `Booking` | Must | M | 6 | S11 | BKG-10 | RN-TKT-002 |
| BKG-19 | Hub del comprador: el resultado del pago llega sin esperar a la siguiente consulta | Must | S | 3 | S11 | BKG-07, BKG-10 | ADR-018, RN-PAY-005 |
| BKG-11 | Pago tardío: recuperar butacas o devolver | Must | M | 8 | S12 | BKG-10, PAY-05 | RN-RES-019, RN-PAY-012 |
| BKG-12 | El gerente bloquea butacas de una función, con su mapa de gestión (`adminGetSeatMap`) | Should | S | 4 | S9 | BKG-04 | RN-RES-027, RN-VEN-015, HU-15 |
| BKG-18 | Buscar reservas y ver su detalle en el backoffice (`adminListBookings`, `adminGetBooking`), con el correo enmascarado según el rol | Must | S | 3 | S12 | BKG-10, USR-03 | §4.5, 05 §5.6 |
| BKG-20 | Hub de backoffice: ocupación y entradas en vivo por complejo, con JWT y alcance. BKG-17 solo añade el aviso de cada entrada | Should | S | 4 | S12 | BKG-07, BKG-10, USR-03 | ADR-018, RN-USR-006 |
| BKG-13 | Mis reservas y consulta de invitado | Must | M | 8 | S13 | BKG-16 | RN-USR-001, 003, RN-RES-022 |
| BKG-17 | Check-in con QR y manual, idempotente, con registro de intentos | Must | M | 12 | S13 | BKG-16, USR-03 | RN-TKT-003…008, HU-08 |
| BKG-14 | Cancelación por el cliente | Must | M | 8 | S14 | PAY-05, BKG-13 | RN-RES-023, 024, RN-PAY-016, 017, HU-09 |
| BKG-15 | Cancelación por el cine con aviso previo de impacto y reembolso masivo | Must | M | 12 | S14 | PAY-05, NOT-01 | RN-SHW-020, RN-RES-025, RN-PAY-013, HU-13 |

### EP-07 Payments — 72 h

| ID | Historia | MoSCoW | Talla | h | Sprint | Depende de | Referencias |
|---|---|---|---|---|---|---|---|
| PAY-01 | Pago con estados monotónicos e intentos | Must | M | 10 | S10 | STB-11, PRC-01 | RN-PAY-002, 003, 008 |
| PAY-02 | Puerto de pasarela, pasarela falsa y su suite de contrato | Must | M | 8 | S10 | PAY-01 | RN-PAY-007, 020 |
| PAY-03 | Bandeja de webhooks firmados y su procesador | Must | M | 10 | S11 | PAY-02 | RN-PAY-005, 006 |
| PAY-04 | Sincronizar estados y caducar o cancelar intentos | Must | M | 6 | S11 | PAY-03 | RN-PAY-009, 010 |
| PAY-05 | Reembolsos con reintentos y `ManualReview` | Must | M | 10 | S12 | PAY-03 | RN-PAY-011…015 |
| PAY-06 | Pago duplicado o de importe distinto: devolver | Must | S | 4 | S12 | PAY-05, BKG-10 | RN-PAY-004, RN-RES-018 |
| PAY-07 | Consulta de pagos y bandeja de Finanzas | Should | S | 4 | S16 | PAY-05 | RN-PAY-015 |
| PAY-08 | Pasarela en modo de prueba: adaptador, firma y contrato | Must | L | 20 | S15 | PAY-05, BKG-15 | Q-03, RN-PAY-020 |

### EP-08 Notifications — 22 h

| ID | Historia | MoSCoW | Talla | h | Sprint | Depende de | Referencias |
|---|---|---|---|---|---|---|---|
| NOT-01 | Envío con cola, reintentos y sin duplicados | Must | M | 9 | S13 | BKG-10 | RN-NOT-002 |
| NOT-02 | Correo de confirmación con QR | Must | M | 5 | S13 | NOT-01, BKG-16 | RN-NOT-001, HU-07 |
| NOT-03 | Correos de cancelación, devolución y enlace | Must | M | 5 | S14 | NOT-01, BKG-14, BKG-15 | RN-NOT-003, 005 |
| NOT-04 | Ver y reenviar notificaciones fallidas | Could | S | 3 | S15 | NOT-01 | RN-NOT-002 |

### EP-09 Plataforma y salida — 44 h

| ID | Historia | MoSCoW | Talla | h | Sprint | Depende de | Referencias |
|---|---|---|---|---|---|---|---|
| OPS-01 | Despliegue automático a *staging* | Must | M | 6 | S6 | STB-09, STB-08 | 06 |
| OPS-02 | Trazas y métricas de negocio: holds, confirmaciones, pagos, reembolsos | Must | M | 6 | S12 | BKG-10 | 02 §9.9, 06 |
| OPS-03 | Límites de peticiones y cabeceras de seguridad | Must | S | 4 | S15 | BKG-13 | SEC-004 |
| OPS-04 | Limpieza de tablas técnicas | Must | S | 3 | S15 | STB-11 | §4.9 |
| OPS-05 | Copias de seguridad con **restauración probada** | Must | M | 6 | S16 | OPS-01 | 06 |
| OPS-06 | Recorrido completo automatizado y prueba de carga final | Must | M | 8 | S16 | PAY-08 | 01 §10 |
| OPS-07 | Revisión de seguridad | Must | M | 5 | S16 | OPS-03 | OWASP ASVS, SEC-001…006 |
| OPS-08 | Demo pública, alertas y guías de incidencias | Must | M | 6 | S16 | OPS-05, OPS-07 | §10 |

### Después del MVP

*Won't* en el MVP. La talla es muy aproximada y las XL se partirán.

| ID | Historia | Fase | Talla | Depende de | Referencias |
|---|---|---|---|---|---|
| F2-01 | Taquilla: venta en mostrador, efectivo y cierre de caja | F2 | XL | BKG-17, PAY-07 | RN-RES-030, RN-PAY-021 |
| F2-02 | Reprogramar con ventas y canjear reservas | F2 | XL | BKG-15 | RN-SHW-018, RN-RES-026 |
| F2-03 | Programación semanal y copia de semanas | F2 | L | SHW-08 | RN-SHW-022, 025 |
| F2-04 | Reportes de taquilla por fecha operativa | F2 | XL | BKG-17 | RN-RPT-001…003 |
| F2-05 | Festivos, canal, `STUDENT` y cortesías | F2 | L | PRC-05 | RN-PRC-003, 008, 016 |
| F2-06 | Butaca huérfana, *love seats*, plazas accesibles y antibots | F2 | M | BKG-03 | RN-RES-009, 010, 013, 014 |
| F2-07 | Conciliación diaria y reembolso discrecional | F2 | L | PAY-08 | RN-PAY-018, 019 |
| F2-08 | Distribuidoras y ventanas de exhibición | F2 | L | MOV-03 | RN-MOV-016, 023, 024, RN-SHW-003 |
| F2-09 | Recordatorios, plantillas y regenerar el QR | F2 | M | NOT-02 | RN-NOT-004, 006, RN-TKT-011 |
| F2-10 | 2FA del personal, vincular reservas y derecho de supresión | F2 | M | USR-02 | RN-USR-004, 010, 012 |
| F2-11 | Factura electrónica e-CF: FIS-01 a FIS-08 en [08 §4.4](08-republica-dominicana-y-erp.md#44-historias-y-horas) | F2, la primera | XL | PAY-08 | Q-04 |
| F3-01 | Promociones y descuentos bancarios | F3 | XL | F2-05 | RN-PRC-020, RN-PRO-001, 002 |
| F3-02 | Fidelización y membresías | F3 | XL | F3-01 | RN-PRO-003…005 |
| F3-03 | Dulcería y combos | F3 | XL | F2-01 | RN-PRO-006, Q-08 |
| F3-04 | Check-in sin conexión y reentrada | F3 | L | BKG-17 | RN-TKT-010, 012 |
| F3-05 | Contracargos y liquidación a distribuidoras | F3 | L | F2-04, F2-08 | RN-PAY-022, RN-RPT-004 |

### Pasarlo a GitHub

Un *milestone* por sprint, una etiqueta por épica (`epic:bkg`) y otra por prioridad (`must`, `should`, `could`). Plantilla de *issue*:

```markdown
**Como** … **quiero** … **para** …
**Reglas:** RN-RES-002, RN-RES-003 (docs/analisis/01)
**Diseño:** docs/analisis/03 §4.5
**Criterios de aceptación** (Gherkin de 01 §10, HU-04)
- [ ] …
**Hecho:** DoD por PR (02 §10) + DoD de módulo (03 §3.6)
```

Para no crear los *issues* a mano, este script lee las tablas de arriba (probado solo en modo simulación). Por defecto solo muestra lo que haría:

```bash
#!/usr/bin/env bash
# scripts/crear-issues.sh — requiere gh autenticado. Para crear de verdad: DRY_RUN=0 ./scripts/crear-issues.sh
set -euo pipefail
DOC=docs/analisis/03-plan-implementacion-dotnet.md
grep -E '^\| [A-Z]{3}-[0-9]{2} \|' "$DOC" | while IFS='|' read -r _ id titulo prio talla horas sprint deps refs _; do
  id=${id// /}; prio=$(tr -d ' ' <<<"$prio" | tr '[:upper:]' '[:lower:]')
  titulo=$(sed 's/^ *//;s/ *$//' <<<"$titulo"); epica=$(cut -d- -f1 <<<"$id" | tr '[:upper:]' '[:lower:]')
  cuerpo=$(printf 'Referencias:%s\nDepende de:%s\nTalla:%s(%s h)\nSprint:%s\nDiseño: %s' \
    "$refs" "$deps" "$talla" "${horas// /}" "$sprint" "$DOC")
  if [[ "${DRY_RUN:-1}" != 0 ]]; then echo "[$id] $titulo → $prio, epic:$epica"; continue; fi
  gh issue create --title "[$id] $titulo" --body "$cuerpo" --label "$prio,epic:$epica" </dev/null
  sleep 1
done
```

Las etiquetas deben existir antes (`gh label create`).

---

## 9. Riesgos y mitigación

Probabilidad e impacto: **A** alto, **M** medio, **B** bajo.

### 9.1 Del plan

| # | Riesgo | P | I | Mitigación | Señal de alarma |
|---|---|---|---|---|---|
| R-01 | Abandono: 36 semanas en solitario son muchas | A | A | Un resultado visible cada dos semanas, *staging* desde S6 y S14 como final previsto, sin depender de terceros (§6.6) | Dos sprints seguidos sin demo |
| R-02 | Volver a construir por capas sin ejecutar nada (DX-004: así se llegó a 21 PR sin un caso de uso que funcione) | M | A | Nada se fusiona sin un test que pase por HTTP y BD | Un PR que solo añade entidades |
| R-03 | Empezar en paralelo .NET, Java y React | A | A | Un solo backend en producción. Java replica hitos **ya terminados** (04) | Tres ramas abiertas en tres lenguajes |
| R-04 | Estimaciones equivocadas | A | M | Apuntar horas reales y recalcular en S0.4, S7 y S11 | Desvío de más del 30 % en dos sprints |
| R-05 | Las preguntas abiertas de 01 §15 se responden tarde | M | M | Valores configurables por defecto. Fechas límite en §6.4 | Llegar a S5 sin país ni moneda (Q-01, Q-02) |
| R-06 | Sobreingeniería: Redis, broker, microservicios | M | M | Los umbrales de 06 deciden cuándo entra cada herramienta | Una herramienta añadida «por si acaso» |

### 9.2 Técnicos

| # | Riesgo | P | I | Mitigación | Dónde |
|---|---|---|---|---|---|
| R-07 | **Doble venta** | B | A | Clave primaria, segunda red en `tickets` y prueba de carga como criterio de salida | §4.5, BKG-08 |
| R-08 | **Cobro sin boleto** | M | A | Confirmación en una transacción, sincronización con la pasarela, pago tardío y alerta de pagos `Succeeded` sin reserva `Confirmed` ni reembolso | §5.2 |
| R-09 | Interbloqueos entre hold, barrido y confirmación | M | M | Un único orden de bloqueo y tests repetidos 20 veces | §4.5.3 |
| R-10 | Horas mal calculadas por zona, trasnoche o cambio de horario | M | A | VO `ShowtimeTimes`, tabla de casos y zona del complejo en todas partes | §4.3 |
| R-11 | Un usuario actúa sobre un complejo ajeno | M | A | Guardia de alcance y test de «complejo ajeno» por endpoint | §4.7 |
| R-12 | La pasarela del proveedor no se comporta como la falsa (solo si se hace S15) | M | M | Suite de contrato común, ejecutada contra su modo de prueba | PAY-08 |
| R-13 | Eventos perdidos, duplicados o desordenados | M | A | Outbox, inbox, `source_version` y tests de entrega duplicada | §4.11 |
| R-14 | Consultas Dapper que fallan solo en ejecución (ya pasó: BUG-003) | M | M | Un test de integración por consulta | ADR-010 |
| R-15 | Se filtra la clave que firma QR y tokens | B | A | Secreto fuera del repo, claves separadas, `key id` y rotación ensayada | §4.5.7 |
| R-16 | Keycloak: una pieza más que operar y actualizar | M | M | *Realm* versionado, copia de su BD y uso solo para autenticar, para poder cambiarlo | ADR-005 |
| R-17 | Un invitado acapara butacas abriendo sesiones de incógnito | M | M | Máximo de boletos y límites por IP en el MVP; RN-RES-009 y el resto de la escalera de 06 §6.5 si los datos lo piden | §4.5.4 |
| R-18 | La compra acaba dependiendo de los avisos en vivo, o SignalR y STOMP obligan a mantener dos webs | M | M | Órdenes solo por HTTP (AT-10), consulta periódica como base y un único punto de cambio, `SeatMapChannel`. Un test completa la compra con los hubs apagados | §4.5.7, 05 §3.6 |

---

## 10. Checklist "backend listo para producción"

Solo hace falta entera si se publica (S16, opcional). Lo marcado con 💰 es imprescindible **antes de cobrar dinero real**; en una demo con pagos de prueba no se aplica lo que habla de dinero, pero sí la seguridad y las copias.

**Funcional**
- [ ] 💰 Las historias HU-01 a HU-15 pasan de punta a punta en *staging*
- [ ] 💰 Los 18 fallos de §5.2 tienen un test automatizado
- [ ] Todas las RN marcadas MVP tienen un test que las nombra
- [ ] Datos reales cargados: complejos, layouts comprobados contra la sala física, tarifas e impuestos validados por contabilidad (Q-02)

**Dinero**
- [ ] 💰 `Provider=Fake` impide arrancar en producción (comprobado, no supuesto)
- [ ] 💰 Compra y reembolso reales de importe mínimo, y el dinero ha vuelto
- [ ] 💰 Webhooks con firma verificada y clave rotada desde las pruebas
- [ ] 💰 Alerta por pago `Succeeded` sin boleto ni reembolso en 15 minutos
- [ ] Alguien revisa a diario los reembolsos en `ManualReview`

**Concurrencia y datos**
- [ ] 💰 Prueba de carga sin incoherencias (`load/verify.sql` de 06 → 0 filas), con la configuración que se va a publicar
- [ ] Migraciones aplicadas en un paso propio, con un usuario distinto del de la aplicación
- [ ] 💰 Copia de seguridad diaria y fuera del servidor, con la **restauración ensayada** y su duración apuntada
- [ ] Limpieza de tablas técnicas funcionando
- [ ] Planes de ejecución revisados con datos de volumen para mapa, cartelera y mis reservas

**Seguridad**
- [ ] 💰 Ningún secreto en el repositorio ni en su historial (escaneado)
- [ ] 💰 Política por defecto que exige sesión; todo `/admin/**` responde `401` y `403` como debe
- [ ] Tests de complejo ajeno en verde
- [ ] HTTPS obligatorio, HSTS, cabeceras de seguridad y, si hay otro origen, CORS con orígenes concretos
- [ ] Límites de peticiones activos, con la IP real detrás del proxy
- [ ] OpenAPI, Scalar y la pasarela falsa cerrados en producción
- [ ] Los logs no contienen correos, tokens (tampoco el `access_token` de `/hubs/*`, ni en el proxy) ni cuerpos de pago (revisado a mano sobre una muestra)
- [ ] 2FA en las cuentas de administración del alojamiento, GitHub, la pasarela y Keycloak
- [ ] Dependencias sin vulnerabilidades altas conocidas
- [ ] Keycloak con contraseñas de administración propias, *realm* sin usuarios de prueba y bloqueo por intentos

**Operación**
- [ ] `/health/live` y `/health/ready` conectados a quien reinicia los contenedores
- [ ] Parada ordenada: termina lo que está en curso, cierra las conexiones de SignalR y los clientes vuelven a conectarse solos tras el despliegue
- [ ] La compra completa funciona con `/hubs/*` bloqueado en el proxy
- [ ] Trazas de extremo a extremo, incluido el salto por el outbox (`traceParent`)
- [ ] Panel con: holds por minuto, `409` de butacas, confirmaciones, pagos fallidos, reembolsos pendientes, correos sin enviar y antigüedad del outbox
- [ ] Alertas que llegan al móvil, probadas provocando una
- [ ] Zona horaria comprobada **dentro de la imagen** (`America/Santo_Domingo`)
- [ ] Despliegue y vuelta atrás ensayados, con migraciones compatibles con la versión anterior
- [ ] Guías cortas para: pasarela caída, outbox atascado, reembolsos atascados, función cancelada a mano y rotación de claves

**Legal** (validar con un profesional)
- [ ] 💰 Términos, privacidad y política de reembolso publicados, con su versión guardada en cada compra
- [ ] 💰 Factura electrónica (e-CF) en marcha y certificada por la DGII (Q-04, 08 §4)
- [ ] Plazo de conservación de datos y procedimiento para atender una supresión

**Continuidad**
- [ ] README que permite a otra persona arrancar el proyecto en menos de 30 minutos (probado con alguien)
- [ ] ADR al día y etiqueta `v1.0.0` con sus notas

---

## 11. Cómo retomar el proyecto mañana

Diez pasos para la primera semana (unas 15 h). Al terminar tendrás STB-00 a STB-02 cerradas y STB-03 empezada.

**1. Clona y lee solo lo justo** (1 h): §0 y §1 de este documento, 02 §1 y 01 §11.1. El resto se consulta cuando toque.

**2. Instala** el SDK de .NET 10, Docker y `gh`. Comprueba:

```bash
dotnet --list-sdks      # debe aparecer 10.0.x
docker compose version
gh auth status
```

**3. Responde lo que puedas de 01 §15**, sobre todo país y moneda (Q-01, Q-02). Si no lo sabes, deja el valor por defecto y sigue. El objetivo ya está decidido: portafolio, con final en S14 (§6.6).

**4. ADR e *issues*** (STB-00, 3 h):

```bash
git switch -c docs/adr
mkdir -p docs/adr        # una página por ADR: contexto, decisión, consecuencias
```

Copia los 22 ADR de §1.2; con cinco líneas cada uno basta. Crea las etiquetas y ejecuta el script de §8, primero en simulación.

**5. Arregla la solución** (STB-01). Estos comandos se **ejecutaron en una copia del repositorio**, en Linux, y compila con 0 avisos y 0 errores:

```bash
git switch main && git pull && git switch -c chore/build-reproducible
cd backend/src
git mv API Api.tmp && git mv Api.tmp Api
git mv Api/CinemaBookingSystem.API Api/CinemaBookingSystem.Api.tmp && git mv Api/CinemaBookingSystem.Api.tmp Api/CinemaBookingSystem.Api
git mv Api/CinemaBookingSystem.Api/CinemaBookingSystem.API.csproj Api/CinemaBookingSystem.Api/CinemaBookingSystem.Api.csproj
dotnet sln CinemaBookingSystem.sln migrate && git rm CinemaBookingSystem.sln
sed -i 's#Path="#Path="src/#g' CinemaBookingSystem.slnx && mv CinemaBookingSystem.slnx ../ && cd ..
git add -A && dotnet build CinemaBookingSystem.slnx
```

En macOS, `sed -i ''` en lugar de `sed -i`.

**6. Añade `global.json`, `Directory.Build.props`, `Directory.Packages.props` y `.editorconfig`** en `backend/`, con el contenido de 02 §12.3 y los retoques de 06 §8.1. Quita versiones y `TargetFramework` de cada `.csproj` y vuelve a compilar.

**7. CI mínima y primer PR.** Un `ci.yml` que solo compile basta para hoy; en S0.4 lo sustituye el completo de 06 §3.2:

```yaml
# .github/workflows/ci.yml
name: ci
on: { pull_request: {} }
permissions: { contents: read }
jobs:
  build:
    runs-on: ubuntu-latest
    defaults: { run: { working-directory: backend } }
    steps:
      - uses: actions/checkout@v4            # comprueba la versión vigente al copiarlo
      - uses: actions/setup-dotnet@v4
        with: { global-json-file: backend/global.json }
      - run: dotnet build CinemaBookingSystem.slnx -warnaserror
```

Con ella en verde, protege `main`: PR obligatorio y CI en verde.

**8. Sube a .NET 10** (STB-02) siguiendo 02 §7.2, que ya se verificó. Rama nueva, PR nuevo.

**9. Empieza el dispatcher** (STB-03). Escribe **primero** el test que hoy fallaría: «cada `ICommand` y cada `IQuery` tienen exactamente un handler que se puede resolver». Es el que habría evitado BUG-001 y BUG-004. Después, `IModule`, los decoradores y, al final, retirar MediatR.

**10. Levanta PostgreSQL y prepara S0.2:**

```bash
docker run --name cinema-pg -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=cinema -p 5432:5432 -d postgres:18
```

El siguiente test es el de BUG-002: desactivar un género, **volver a leerlo de la BD** y comprobar que está inactivo. Cuando pase, el proyecto habrá guardado su primer dato. El `compose.yaml` completo (06 §8.2) llega con STB-09.

**Reglas para no perderse otra vez:**

- Una sola historia abierta a la vez, y siempre la siguiente del sprint.
- Si algo no se puede enseñar funcionando, no está hecho.
- Al cerrar cada sesión, deja una línea en el *issue* con el siguiente paso concreto. Es lo que permite volver después de tres semanas.
- Si cambia una regla, primero 01; si cambia un contrato, primero este documento.

---

*Fin del documento. Qué se ejecutó de verdad: el hold y la restricción de solapes (PostgreSQL 16.15, de forma secuencial), la creación de todo el DDL de las secciones 3 y 4 sobre una base vacía, `Money`, el token del QR, los hubs de SignalR con clientes de verdad y datos en memoria (detalle en §4.5.7), los comandos del paso 5 y el script de issues en simulación. El resto es diseño y se comprueba al implementarlo.*
