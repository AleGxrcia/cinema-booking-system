# 02 · Auditoría técnica del backend .NET — Cinema Booking System

> **Rol del autor:** arquitecto / desarrollador senior .NET (ASP.NET Core, EF Core, Dapper, DDD, CQRS, monolitos modulares, testing, rendimiento y seguridad).
> **Fecha del análisis:** 2026-12-21 · **Commit auditado:** `2b66f77` (rama `main`, PR #21 mergeado) · **Alcance:** todo `backend/src` (27 `.csproj`, 174 `.cs`, ~4.700 líneas sin migraciones), historial git completo (106 commits, 21 PR).
> **Fuente de verdad técnica** para los documentos posteriores (plan de implementación, migración a Java, DevOps/herramientas). Las reglas de negocio del dominio cinematográfico se tratan en `01-dominio-y-reglas-de-negocio.md`; aquí solo se señalan las reglas mal ubicadas o incoherentes desde el punto de vista técnico.

> **Decisiones posteriores que prevalecen sobre este documento.** La auditoría se conserva como se escribió; donde difiera, mandan los documentos siguientes:
> - **Tiempo real:** SignalR, como propone §9.5. El diseño definitivo, con tres hubs y solo por WebSocket, está en 03 §4.5.7. El paquete `SignalR.StackExchangeRedis` de §12 solo hace falta con más de una réplica.
> - **PostgreSQL 18**, no 17 (06 §0.2).
> - **Dockerfile, compose y CI:** usar los de 06 §3 y §8, que corrigen los de §12.
> - **Duración del Sprint 0:** unas 9 semanas a tiempo parcial, no 5 (03 D-11).
> - **Roles y permisos:** en el módulo Users; Keycloak solo autentica (03 ADR-005).
> - **Tarifas antes de publicar funciones** (03 D-04), y backoffice bajo `/api/v1/admin/…` (03 D-13).

**Convención de rutas** usada en todo el documento (para abreviar):

| Prefijo | Ruta real |
|---|---|
| `API/` | `backend/src/API/CinemaBookingSystem.API/` |
| `Shared.Domain/`, `Shared.Application/`, `Shared.Infrastructure/`, `Shared.Presentation.Http/`, `Shared.Presentation.Contracts/` | `backend/src/Shared/CinemaBookingSystem.Shared.<X>/` |
| `Movies.Domain/`, `Movies.Application/`, `Movies.Infrastructure/`, `Movies.Presentation/`, `Movies/` | `backend/src/Modules/Movies/CinemaBookingSystem.Modules.Movies.<X>/` (y `...Modules.Movies/` para el proyecto "módulo") |

Cada hallazgo indica **[VERIFICADO]** cuando se reprodujo ejecutando código real (compilación, PostgreSQL 16 local, arnés de pruebas) o **[REVISIÓN]** cuando procede de lectura de código y razonamiento.

---

## Índice

1. [Resumen ejecutivo](#1-resumen-ejecutivo)
2. [Metodología y evidencias reproducibles](#2-metodología-y-evidencias-reproducibles)
3. [Inventario del sistema](#3-inventario-del-sistema)
4. [Evaluación de la arquitectura](#4-evaluación-de-la-arquitectura)
5. [Hallazgos detallados](#5-hallazgos-detallados)
6. [Deuda técnica y refactorizaciones priorizadas](#6-deuda-técnica-y-refactorizaciones-priorizadas)
7. [Versión de plataforma: migración a .NET 10 LTS y decisión sobre MediatR](#7-versión-de-plataforma-migración-a-net-10-lts-y-decisión-sobre-mediatr)
8. [Estrategia de pruebas](#8-estrategia-de-pruebas)
9. [Patrones técnicos para los módulos que faltan](#9-patrones-técnicos-para-los-módulos-que-faltan)
10. [Plan de estabilización (Sprint 0) paso a paso](#10-plan-de-estabilización-sprint-0-paso-a-paso)
11. [Notas de traspaso para otros roles](#11-notas-de-traspaso-para-otros-roles)
12. [Apéndices](#12-apéndices)

---

## 1. Resumen ejecutivo

### 1.1 Veredicto

El proyecto tiene una **base arquitectónica bien intencionada y por encima de la media** para un proyecto personal: monolito modular con un esquema de BD por módulo, DDD táctico (agregados, value objects, eventos de dominio), patrón Result, CQRS (EF Core para escritura y Dapper para lectura), ProblemDetails, Serilog, commits convencionales y flujo de PR disciplinado.

Sin embargo, **hoy no existe ninguna funcionalidad utilizable de extremo a extremo**. Arrancando la API, **todas las rutas devuelven 404** (no hay endpoints). Aunque los hubiera, **ningún command/query llegaría a ejecutarse**, porque MediatR escanea el ensamblado equivocado. Si se corrigiera eso, **los comandos de actualización "terminan bien" pero no guardan nada** (repositorios con `AsNoTracking`). **Todas las consultas Dapper fallan** porque están escritas en dialecto SQL Server contra PostgreSQL. Y la **validación revienta con `InvalidCastException`** en cualquier comando que devuelva `Result<T>`.

Además: .NET 8 **perdió soporte el 10-nov-2026**, MediatR 13 exige **licencia comercial en producción** y `FluentValidation.AspNetCore` está **deprecado**. Este último es, de hecho, el único motivo por el que compilan los proyectos de presentación: arrastra el framework ASP.NET Core de forma transitiva.

**Conclusión:** antes de escribir un solo módulo nuevo (Showtimes, Reservations, Payments, Users) hace falta un **Sprint 0 de estabilización** (sección 10): unas 3 semanas a tiempo parcial para los pasos E0–E9, más unas 2 semanas de cimientos (E10–E11). El diseño no exige reescritura. Son errores concretos y localizados, la mayoría de esfuerzo S. La arquitectura se conserva con ajustes.

### 1.2 Los 12 hallazgos más importantes

| # | ID | Severidad | Hallazgo | Evidencia |
|---|---|---|---|---|
| 1 | BUG-001 | 🔴 Crítica | MediatR registra el ensamblado `CinemaBookingSystem.Modules.Movies` (solo contiene `AssemblyReference` y `ModuleExtensions`), no `Movies.Application` → **0 handlers registrados**. | VERIFICADO: `No service for type IRequestHandler<CreateGenreCommand,...>` |
| 2 | BUG-002 | 🔴 Crítica | `MovieRepository`/`GenreRepository` cargan agregados con `AsNoTracking()` para comandos → **Activate/Deactivate/Update/AddGenre/AddCast… devuelven éxito y no persisten nada**; los eventos de dominio se pierden. | VERIFICADO: `DeactivateGenre` → `success=True`, `is_active` sigue `true`; `AddMovieCast` → 0 filas |
| 3 | BUG-003 | 🔴 Crítica | Las 8 consultas Dapper usan sintaxis SQL Server (`[g].[Id]`, `[movies].[Genres]`, `IsActive = 1`) y nombres de tabla y columna que no existen (`MovieCast`, `DurationInMinutes`, `DurationFormatted`). | VERIFICADO: `PostgresException 42601: syntax error at or near "["` |
| 4 | BUG-004 | 🔴 Crítica | 4 query handlers (`GetMovieById`, `GetMovieDetails`, `GetMoviesComingSoon`, `SearchMovies`) **no implementan `IQueryHandler`** → nunca se registran. | VERIFICADO |
| 5 | BUG-005 | 🔴 Crítica | `ValidationBehavior` hace `(TResponse)(object)Result.Failure(error)` → `InvalidCastException` cuando `TResponse` es `Result<T>`. | VERIFICADO |
| 6 | BUG-006 | 🔴 Crítica | `GenreRepository.ExistsByNameAsync` usa `string.Equals(..., StringComparison)`, que EF Core **no puede traducir** → CreateGenre/UpdateGenre lanzan siempre una excepción. | VERIFICADO |
| 7 | BUG-007 | 🔴 Crítica | Los query handlers abren conexiones y **nunca las liberan** → agotamiento del pool. | VERIFICADO: pool de 20 agotado en la consulta nº 21 |
| 8 | BUG-008/009 | 🔴 Crítica | Validadores y *behaviors* no registrados (`Movies.Application/ServiceRegistration.cs` vacío). **No hay ni un endpoint HTTP.** | VERIFICADO: 0 validadores; `GET /`, `/api/movies`, `/health`, `/swagger` → 404 |
| 9 | BUG-010 | 🟠 Alta | `PagedRequest` + propiedades `new` en los records → la paginación **ignora la página pedida** (siempre `Skip=0, Take=10`) y no limita valores negativos o enormes. | VERIFICADO |
| 10 | BUG-012 | 🟠 Alta | `GlobalExceptionHandler` mapea `InvalidOperationException` → **409 Conflict**: los bugs 1, 4 y 6 llegarían al cliente como "conflicto de negocio" y quedarían ocultos. | REVISIÓN |
| 11 | CFG-006/007/008 | 🟠 Alta | .NET 8 fuera de soporte; MediatR 13 avisa en tiempo de ejecución de que falta licencia; `FluentValidation.AspNetCore` deprecado y único proveedor transitivo del framework ASP.NET Core. | VERIFICADO (`dotnet list package --deprecated`, log de MediatR, `project.assets.json`) |
| 12 | BUG-013/014 | 🟠 Alta | `docker-compose` inválido (volumen `seq-data` no declarado); `.sln` con mayúsculas incorrectas en la ruta de la API (falla en Linux/CI/Docker). | VERIFICADO (`docker compose config`, `dotnet build *.sln`) |

### 1.3 Estado real de completitud

| Área | Completitud estimada | Comentario |
|---|---|---|
| Shared Kernel (Domain/Application/Infrastructure/Presentation) | ~55 % | Bases correctas (Entity, AggregateRoot, Result, Error, behaviors, interceptores, ProblemDetails). Faltan: outbox, usuario actual, TimeProvider, registro de módulos, endpoints, auth. Hay bugs de cableado. |
| Módulo **Movies** — Domain | ~70 % | Modelo rico y validado. Falta: máquina de estados, `ReleaseDate`, clasificación por país, concurrencia. |
| Módulo **Movies** — Application | ~60 % | 15 comandos y 7 consultas escritos; 4 consultas sin registrar, 8 con SQL roto, validadores sin conectar. |
| Módulo **Movies** — Infrastructure | ~60 % | DbContext, configuraciones y migración correctos. Repositorios rotos para escritura. |
| Módulo **Movies** — Presentation | 0 % | Proyecto vacío. |
| **Movies de extremo a extremo** | **0 % funcional** | Nada se puede invocar por HTTP. |
| Showtimes / Reservations / Payments / Users | 0 % | Solo `Class1.cs` de plantilla. |
| API host | ~30 % | Serilog y manejador de excepciones. Sin endpoints, OpenAPI, auth, CORS, health checks ni migraciones al arrancar. |
| Tests | 0 % | No existe ningún proyecto de pruebas. |
| CI/CD, Dockerfile, README | 0 % | Inexistentes. |
| Frontend | 0 % | No hay carpeta de frontend. |
| **Proyecto global** | **≈ 10–15 %** | Del total necesario para un MVP de venta de entradas. |

---

## 2. Metodología y evidencias reproducibles

### 2.1 Qué se hizo

1. **Lectura completa** de todos los `.cs`, `.csproj`, `.sln`, `appsettings*.json`, `launchSettings.json`, `docker-compose*.yml` y `.gitignore`, más la migración `InitialCreate` y el *model snapshot*.
2. **Historial git**: los 106 commits en orden cronológico y los diffs de los commits relevantes (bajada de EF a 8.0.11, eliminación de `MigrationExtensions`, separación de `Shared.Presentation` en `.Http` y `.Contracts`).
3. **Compilación real** con .NET SDK 8.0.134:
   - `dotnet build CinemaBookingSystem.sln` → **FALLA** (`MSB3202`: no encuentra `Api\CinemaBookingSystem.Api\CinemaBookingSystem.Api.csproj`).
   - En una copia del repositorio en el *scratchpad*, con la ruta del `.sln` corregida a `API\CinemaBookingSystem.API\CinemaBookingSystem.API.csproj`: **compila con 0 errores y 0 warnings** (`--no-incremental`).
4. **Análisis de paquetes**: `dotnet list package --vulnerable --include-transitive` (sin vulnerabilidades conocidas), `--deprecated` (`FluentValidation.AspNetCore 11.3.1` → *Legacy*) y `--outdated`. Además, consultas a `api.nuget.org` para conocer versiones y licencias actuales.
5. **Ejecución contra PostgreSQL 16 real** (instancia local; Docker no estaba disponible en el contenedor de análisis): un **arnés de consola** que reproduce exactamente el registro de servicios de `Program.cs`, aplica la migración con `MigrationService` y ejecuta comandos y consultas reales.
6. **Arranque de la API** (`dotnet run`) y sondeo HTTP de rutas.
7. **Migración de prueba a .NET 10** (SDK 10.0.116) en otra copia: cambio de TFM, actualización de paquetes, compilación y nueva ejecución del arnés.
8. **Validación del SQL propuesto** para la asignación de asientos en PostgreSQL 16: tres variantes (PK + `ON CONFLICT`, índice único parcial e inventario pre-generado con `UPDATE` condicional), expiración perezosa, confirmación condicionada, barrido con `FOR UPDATE SKIP LOCKED`, *advisory locks* y una prueba con **dos sesiones concurrentes** (§9.1).
9. **Compilación y ejecución del esqueleto de outbox/inbox de §12.5** contra PostgreSQL (.NET 10, EF Core 10).
10. **Comprobaciones de la propuesta de E1** en otra copia: renombrado `API` → `Api` + `dotnet sln migrate` → `.slnx`, que compila con 0 warnings y 0 errores. Además, consulta de las últimas versiones 10.x de los paquetes recomendados en NuGet (§12.3).

> Nada de esto modificó el repositorio: todo se hizo en copias dentro del *scratchpad* de la sesión.

### 2.2 Resultados del arnés (salida literal resumida)

Escenario 1, registro de servicios **idéntico** al de `API/Program.cs`:

```text
Migraciones aplicadas.
[API-registration CreateGenre] EXCEPTION InvalidOperationException: No service for type
  'MediatR.IRequestHandler`2[...CreateGenreCommand, ...Result`1[System.Guid]]' has been registered.
Validators registrados (registro API): 0
warn: LuckyPennySoftware.MediatR.License[0]
  You do not have a valid license key for the Lucky Penny software MediatR. This is allowed for development
  and testing scenarios. If you are running in production you are required to have a licensed version.
```

Escenario 2, registro "corregido" (ensamblado `Movies.Application` + `ValidationBehavior` + validadores):

```text
[CreateGenre (ExistsByNameAsync con StringComparison)] EXCEPTION InvalidOperationException: The LINQ expression 'DbSet<Genre>() ... could not be translated
[CreateGenre con nombre vacío (ValidationBehavior + Result<Guid>)] EXCEPTION InvalidCastException: Unable to cast object of type 'Result' to type 'Result`1[System.Guid]'.
[DeactivateGenre (repositorio con AsNoTracking)] OK -> handler success=True; is_active en BD tras comando=True
[CreateMovie (sin géneros)] OK -> success=True
[UpdateMovie (AsNoTracking)] OK -> handler success=True; título en BD=Interstellar; duración=169   ← no cambió
[AddMovieCast (AsNoTracking)] OK -> handler success=True; filas cast en BD=0                       ← no se guardó
[GetAllGenres (Dapper SQL con corchetes)] EXCEPTION PostgresException: 42601: syntax error at or near "["
[GetMovieById (handler sin IQueryHandler)] EXCEPTION InvalidOperationException: No service for type 'IRequestHandler<GetMovieByIdQuery,...>'
[Paginación GetAllMoviesQuery(PageNumber:3, PageSize:5)] OK -> PageNumber=3 PageSize=5 Skip=0 Take=10
[Paginación GetAllMoviesQuery(PageNumber:-4, PageSize:5000)] OK -> PageNumber=-4 PageSize=5000 Skip=0 Take=10
[Dominio: película ComingSoon no se puede actualizar] OK -> update success=False error=Movie.Update.Inactive
[Dominio: transición Archived -> Active via ChangeStatus] OK -> success=True status=Active
[Duplicado título+año vía UpdateMovie] OK -> update success=True (debería ser Conflict)
[Fuga de conexiones (25 consultas, pool=20, sin dispose)] OK -> pool agotado en la consulta #21: NpgsqlException:
  The connection pool has been exhausted...
[Dapper corregido (comillas dobles + snake_case + dispose + CT)] OK -> filas=1 primera=Accion total=1
```

Arranque de la API (`ASPNETCORE_URLS=http://127.0.0.1:5099`):

```text
/ -> 404   /api/movies -> 404   /health -> 404   /swagger -> 404   /openapi/v1.json -> 404
[INF] Request reached the end of the middleware pipeline without being handled by application code.
```

Comprobaciones de BD tras aplicar la migración: tablas `movies.genres`, `movies.movies`, `movies.movie_casts` y `movies.movie_genres` (en *snake_case*, por `UseSnakeCaseNamingConvention`). **La tabla de historial de migraciones quedó en `public.__EFMigrationsHistory`**, no en el esquema del módulo.

Migración de prueba a **.NET 10** (detalle en §7): con el TFM `net10.0` y los paquetes 10.x compila con 0 errores. Hubo que resolver dos conflictos de versiones (`NU1605` en sinks de Serilog y `MSB3277` en `EntityFrameworkCore.Relational`), y la migración existente se aplica **sin cambios de modelo pendientes**. El arnés reproduce **exactamente los mismos bugs**: son de código, no de plataforma.

---

## 3. Inventario del sistema

### 3.1 Estructura

```text
cinema-booking-system/
├── .gitignore                       (plantilla Visual Studio; ignora bin/obj/logs/.env)
└── backend/src/
    ├── CinemaBookingSystem.sln      (27 proyectos; ruta de la API con mayúsculas incorrectas)
    ├── docker-compose.yml           (postgres:15.6 + seq:2025.2)  ← inválido
    ├── docker-compose.override.yml  (duplica lo del base)
    ├── API/CinemaBookingSystem.API/ (host ASP.NET Core; namespace CinemaBookingSystem.Api)
    ├── Shared/
    │   ├── CinemaBookingSystem.Shared.Domain/                 (Entity, AggregateRoot, Result, Error, IDomainEvent)
    │   ├── CinemaBookingSystem.Shared.Application/            (ICommand/IQuery, behaviors, paginación, IUnitOfWork, IDbConnectionFactory)
    │   ├── CinemaBookingSystem.Shared.Infrastructure/         (interceptores EF, NpgsqlDataSource, MigrationService, Schemas)
    │   ├── CinemaBookingSystem.Shared.Presentation.Contracts/ (IEndpoint, ApiResponse, PagedResponse, IHttpResponseFactory)
    │   └── CinemaBookingSystem.Shared.Presentation.Http/      (GlobalExceptionHandler, HttpResponseFactory, ResultExtensions)
    └── Modules/
        ├── Movies/        Domain · Application · Infrastructure · Presentation(vacío) · Movies (composición)
        ├── Showtimes/     Domain · Application · Infrastructure · Presentation  (todos Class1.cs)
        ├── Reservations/  ídem (Class1.cs)
        ├── Payments/      ídem (Class1.cs)
        └── Users/         ídem (Class1.cs)
```

No existen `global.json`, `Directory.Build.props`, `Directory.Packages.props`, `.editorconfig`, `Dockerfile`, `README`, archivos `.http`, proyectos de test ni workflows de CI.

### 3.2 Proyectos y responsabilidades

| Proyecto | Referencias | Paquetes | Estado / observación |
|---|---|---|---|
| `Shared.Domain` | — | MediatR.Contracts 2.0.1 | `Entity<TId>`, `AggregateRoot<TId>`, `Result`, `Error`, `ErrorType`, `DomainException`, `IDomainEvent : INotification`. El dominio depende de MediatR (ARQ-005). |
| `Shared.Application` | Shared.Domain | Dapper 2.1.66, FluentValidation 12.0.0, **FluentValidation.AspNetCore 11.3.1 (deprecado)**, FV.DependencyInjectionExtensions 12.0.0, **MediatR 13.0.0** | `ICommand`, `IQuery`, handlers, `ValidationBehavior`, `LoggingBehavior`, `PagedRequest`/`PagedResult`, `IUnitOfWork` (sin uso), `IDbConnectionFactory`. Arrastra **todo ASP.NET Core** a las capas de aplicación (ARQ-002). |
| `Shared.Infrastructure` | Shared.Application, Shared.Domain | EF Core 8.0.11, EF Design 8.0.11, Npgsql.EF 8.0.11, EFCore.NamingConventions 8.0.3, **Microsoft.AspNetCore.Http.Abstractions 2.3.0 (sin uso)**, DI.Abstractions 8.0.2 | Interceptores (auditoría, despacho de eventos), `NpgsqlDataSource` *singleton*, `DbConnectionFactory`, `MigrationService` (sin uso), `Schemas`. |
| `Shared.Presentation.Contracts` | Shared.Application, Shared.Domain | Microsoft.AspNetCore.Http.Abstractions 2.3.0 | `IEndpoint` (sin implementaciones), `ApiResponse<T>`, `PagedResponse<T>`, `ErrorDetails`, `ResponseMetadata`, `IHttpResponseFactory`. |
| `Shared.Presentation.Http` | Shared.Presentation.Contracts | — (**ninguna `FrameworkReference`**) | `GlobalExceptionHandler`, `HttpResponseFactory`, `ErrorMappers`, `ResultExtensions`, `HttpContextExtensions`. Compila solo gracias a la referencia transitiva de `FluentValidation.AspNetCore` (verificado en `project.assets.json`). |
| `Movies.Domain` | Shared.Domain | — | Agregados `Movie` y `Genre`; entidades `MovieGenre` y `MovieCast`; VOs `MovieTitle`, `Duration`, `MovieLanguage`; enums; 13 eventos; errores; interfaces de repositorio. |
| `Movies.Application` | Shared.Application, Movies.Domain | — | 15 comandos (8 con validador), 7 consultas Dapper, 13 *event handlers* que solo registran logs, `IUnitOfWork` propio, `ServiceRegistration` **vacío**. |
| `Movies.Infrastructure` | Shared.Infrastructure, Movies.Application, Movies.Domain | — | `MovieDbContext` (esquema `movies`), 4 configuraciones, migración `InitialCreate` (generada con EF 8.0.20), repositorios, `UnitOfWork`, `AddMoviesInfrastructure`. |
| `Movies.Presentation` | Shared.Presentation.Contracts, Shared.Presentation.Http, **Movies.Infrastructure** | — | **Vacío** (solo `<Folder Include="Extensions\" />`). Referencia indebida a Infrastructure (ARQ-004). |
| `Movies` (composición) | Movies.Application, Movies.Infrastructure, Movies.Presentation | — | `AssemblyReference`, `AddMoviesModule`, `UseMoviesModule` (no hace nada). |
| `Showtimes/Reservations/Payments/Users.*` (16 proyectos) | Shared.* | — | Plantillas `Class1.cs`. Los `.Presentation` no tienen referencias. |
| `API` | Movies, Movies.Presentation, Payments/Reservations/Showtimes/Users.Presentation | EF Design 8.0.11, Serilog.AspNetCore 9.0.0 + sinks | Host. Serilog, `AddProblemDetails`, `UseExceptionHandler`, `AddModules`. |

### 3.3 Grafo de dependencias entre proyectos

```mermaid
graph TD
    API[API host] --> MOD[Modules.Movies<br/>composición]
    API --> MP[Movies.Presentation]
    API -.vacíos.-> OP[Payments/Reservations/<br/>Showtimes/Users.Presentation]
    MOD --> MA[Movies.Application]
    MOD --> MI[Movies.Infrastructure]
    MOD --> MP
    MP --> SPC[Shared.Presentation.Contracts]
    MP --> SPH[Shared.Presentation.Http]
    MP -. ❌ indebida .-> MI
    MI --> SI[Shared.Infrastructure]
    MI --> MA
    MI --> MD[Movies.Domain]
    MA --> SA[Shared.Application]
    MA --> MD
    MD --> SD[Shared.Domain]
    SI --> SA
    SI --> SD
    SA --> SD
    SPC --> SA
    SPC --> SD
    SPH --> SPC
    SD -. paquete .-> MRC[(MediatR.Contracts)]
    SA -. paquete .-> MR[(MediatR 13 – licencia)]
    SA -. paquete .-> FVA[(FluentValidation.AspNetCore<br/>deprecado → trae ASP.NET Core)]
    SA -. paquete .-> DAP[(Dapper)]
    SI -. paquete .-> EF[(EF Core 8 + Npgsql)]
    classDef bad fill:#ffe0e0,stroke:#c00;
    class FVA,MR bad;
```

### 3.4 Paquetes: versión actual, última disponible y licencia

Consulta a NuGet del 2026-12-21:

| Paquete | En uso | Última estable | Licencia (verificada en el `.nuspec`/`LICENSE`) | Acción |
|---|---|---|---|---|
| Microsoft.EntityFrameworkCore (+Design, Relational) | 8.0.11 | 11.0.1 (10.0.16 en la línea LTS) | MIT | → 10.0.x |
| Npgsql.EntityFrameworkCore.PostgreSQL | 8.0.11 | 11.0.0 (10.0.4 en la línea LTS) | PostgreSQL | → 10.0.x |
| EFCore.NamingConventions | 8.0.3 | 11.0.0 (10.0.1) | Apache-2.0 | → 10.0.x |
| MediatR | **13.0.0** | 15.0.0 | **RPL-1.5 o comercial (Lucky Penny), con *license key*** | Sustituir (§7.3) |
| MediatR.Contracts | 2.0.1 | 2.0.1 | Apache-2.0 | Eliminar del dominio |
| FluentValidation (+DI) | 12.0.0 | 12.2.0 | Apache-2.0 | → 12.2.x |
| **FluentValidation.AspNetCore** | 11.3.1 | — | — | **Eliminar (deprecado, "Legacy")** |
| Microsoft.AspNetCore.Http.Abstractions | 2.3.0 | 2.3.15 | — | **Eliminar** → `<FrameworkReference Include="Microsoft.AspNetCore.App"/>` |
| Dapper | 2.1.66 | 2.1.100 | Apache-2.0 | Actualizar |
| Serilog.AspNetCore | 9.0.0 | 11.0.1 (10.0.0) | Apache-2.0 | → 10.0.0 (requiere Sinks.Console ≥ 6.1.1) |
| Serilog.Sinks.Console / File / Seq | 6.0.0 / 7.0.0 / 9.0.0 | 6.1.2 / 8.0.0 / 9.2.0 | Apache-2.0 | Actualizar |

Alternativas evaluadas en este documento (versiones y licencias verificadas en NuGet): Mediator (martinothamar) 3.0.2 — MIT; WolverineFx 7.2.0 — MIT; MassTransit 9.3.1 — **comercial (massient.com)** (la 8.5.x es la última Apache); **TickerQ 11.6.1 — comercial / *source-available* desde oct-2026**; Quartz 4.10.0 — Apache-2.0; Hangfire.Core 1.8.25 — LGPL-3.0; **FluentAssertions 8.x — comercial (Xceed)** (la 7.2.0 es Apache); AwesomeAssertions 9.6.0 — Apache-2.0; Shouldly 4.3.0; xunit.v3 4.0.4; Testcontainers.PostgreSql 4.17.0; Respawn 7.0.0; NetArchTest.Rules 1.3.2; TngTech.ArchUnitNET 0.13.5; Bogus 35.6.5; Scalar.AspNetCore 3.6.0; Microsoft.AspNetCore.OpenApi 10.0.16; Microsoft.Extensions.Caching.Hybrid 11.1.0; AspNetCore.HealthChecks.NpgSql 9.0.0; OpenTelemetry.Extensions.Hosting 1.22.0; Npgsql.OpenTelemetry 10.0.4; StackExchange.Redis 3.6.0; Microsoft.AspNetCore.SignalR.StackExchangeRedis 10.0.16.

### 3.5 Tamaño del código

| Área | Archivos `.cs` | Líneas (sin migraciones) |
|---|---|---|
| Shared (5 proyectos) | ~30 | ~1.100 |
| Modules/Movies | ~110 | ~3.450 |
| Showtimes, Reservations, Payments, Users | 4 c/u | 24 c/u (plantillas) |
| API | 4 | 78 |
| **Total** | **174** | **~4.700** |

### 3.6 Historia e intención del autor (lectura del git log)

| Fecha | PR | Hito |
|---|---|---|
| 27–28 ago 2025 | — | Estructura inicial y "modular monolith architecture": se crean los 5 módulos con 4 capas cada uno. |
| 2 sep | #1 | Abstracciones de dominio compartidas. |
| 11 sep | #2 | Dominio de Movies: enums, VOs, agregados, eventos, repositorios. |
| 23 sep | #3 | Docker (Postgres), EF Core + Npgsql, interceptores, `MigrationExtensions` (luego eliminada), DbContext de Movies. |
| 26–29 sep | #4–#5 | Abstracciones CQRS sobre MediatR y `ValidationBehavior`. |
| 4–7 oct | #6–#9 | **Estandarización del patrón Result**: se eliminan excepciones de validación en dominio y aplicación; Result/Error se mueven a Shared.Domain. |
| 8–10 oct | #10–#12 | Errores de dominio, UnitOfWork, repositorios y DI de persistencia. |
| 13–22 oct | #13–#15 | Comandos, *connection factory* y **consultas con Dapper** (aquí se introduce el SQL en dialecto SQL Server: probablemente copiado de un ejemplo hecho con SQL Server), eventos enriquecidos. |
| 25–27 oct | #16–#17 | Se divide Shared.Presentation en `.Contracts` (modelos y abstracciones, reutilizable sin dependencias HTTP pesadas) y `.Http` (middleware y fábricas). Intención: que los módulos dependan de contratos y no de implementación HTTP. |
| 28 oct | #18 "critical-movies-module-completion" | Ajustes de namespaces y `Order` en cast. **Bajada de EF Core 8.0.20 → 8.0.11** para alinear con `Npgsql.EntityFrameworkCore.PostgreSQL 8.0.11`, la última 8.x del proveedor (evita avisos de *downgrade* y desajustes). La migración quedó con `ProductVersion 8.0.20`. |
| 29 oct – 1 nov | #19–#21 | Serilog + Seq y `LoggingBehavior`. Fin de la actividad. |

**Lectura:** el autor sigue de cerca el estilo de referencia de los monolitos modulares .NET populares (Result + Error estáticos por agregado, `IEndpoint`, consultas con Dapper que proyectan con `nameof(...)`, interceptor de eventos). Trabajó **capa a capa** ("horizontal") en lugar de **por funcionalidad** ("vertical"), y por eso llegó a 21 PR sin un solo flujo ejecutable ni una prueba que habría destapado los bugs 1–7 en minutos. **Recomendación de proceso:** a partir de ahora, *vertical slices* con test de integración en cada PR.

---

## 4. Evaluación de la arquitectura

### 4.1 Lo que está bien (conservar)

- **Monolito modular** con un **esquema PostgreSQL por módulo** (`movies`) y un **DbContext por módulo**. Es la elección correcta para un sistema de reservas de un solo equipo: transacciones locales y despliegue simple, con la puerta abierta a extraer servicios.
- **DDD táctico** razonable: fábricas `Create` que devuelven `Result<T>`, *setters* privados, colecciones encapsuladas (`IReadOnlyCollection` sobre `List` privada), VOs inmutables (`MovieTitle` con `NormalizedValue` para deduplicar, `Duration`, `MovieLanguage`), errores tipados por agregado (`MovieErrors`, `GenreErrors`).
- **Patrón Result** consistente de punta a punta, con `ErrorType` que se mapea a HTTP. Validación con detalle por campo.
- **CQRS pragmático:** EF Core para comandos y Dapper para lecturas (cuando funcione).
- **Mapeo EF** cuidado: `ComplexProperty` para VOs (EF 8), longitudes máximas, índices con nombre y *snake_case*.
- **ProblemDetails (RFC 9457)** con `traceId`/`correlationId`, `IExceptionHandler` de .NET 8 y Serilog estructurado.
- **Disciplina de git:** commits convencionales, ramas por funcionalidad y PR.

### 4.2 ¿Es adecuada la arquitectura? ¿Hay sobreingeniería?

**Sí es adecuada en el fondo, pero hay sobreingeniería en la forma:**

- **5 módulos × 4–5 proyectos + 5 Shared + API = 27 proyectos** para un dominio que hoy cabe en ~5 k líneas. Cada proyecto añade fricción (referencias, `csproj`, tiempos de compilación), y el aislamiento real que aporta ya se consigue con **tests de arquitectura** (§8.4).
- Hay **dos capas de "envoltorio"** que no aportan: el proyecto de composición `Modules.Movies` (su contenido cabe en `Movies.Infrastructure`, como hacen las implementaciones de referencia) y la separación `Shared.Presentation.Contracts`/`.Http` (razonable, pero `Contracts` ya depende de `Microsoft.AspNetCore.Http.Abstractions`, así que el objetivo de "contratos sin HTTP" no se cumple).
- Se crearon **proyectos vacíos para 4 módulos** sin dominio definido. Es preferible crearlos cuando se implementen.

**Estructura recomendada por módulo** (alineada con las implementaciones de referencia de monolitos modulares en .NET):

```text
Modules/<Modulo>/
  <Modulo>.Domain/            Agregados, VOs, eventos de dominio, errores, interfaces de repositorio
  <Modulo>.Application/       Commands/Queries/Handlers/Validators, puertos (IUnitOfWork del módulo, IClock…)
  <Modulo>.Infrastructure/    DbContext, migraciones, repositorios, outbox/inbox, AddXModule() = punto de entrada del módulo
  <Modulo>.Presentation/      Endpoints (IEndpoint), mapeo request→command, permisos
  <Modulo>.IntegrationEvents/ ÚNICO proyecto que otros módulos pueden referenciar (eventos públicos, DTOs públicos)
```

Se elimina el proyecto de composición `Modules.Movies` y su contenido se mueve a `Movies.Infrastructure`. Alternativa más ligera, válida si el equipo es una persona: **3 proyectos por módulo** (`Domain`, `Application` + endpoints como carpeta `Features/<X>/Endpoint.cs`, e `Infrastructure`), más `IntegrationEvents`. La decisión importa menos que **imponer las reglas de dependencia con tests**.

### 4.3 Reglas de dependencia (para imponer con tests de arquitectura)

| Desde ↓ / puede usar → | Domain propio | Application propio | Infrastructure propio | Presentation propio | IntegrationEvents de otros | Cualquier capa de otro módulo |
|---|---|---|---|---|---|---|
| Domain | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |
| Application | ✔ | ✔ | ✘ | ✘ | ✔ (consumir) | ✘ |
| Infrastructure | ✔ | ✔ | ✔ | ✘ | ✔ | ✘ |
| Presentation | ✘ (solo vía Application) | ✔ | ✘ | ✔ | ✘ | ✘ |
| API host | — | — | ✔ (solo `AddXModule`) | ✔ (descubrimiento de endpoints) | — | — |

Además: **Domain no puede depender de MediatR, EF, Dapper ni ASP.NET Core**, y **Application no puede depender de ASP.NET Core**.

### 4.4 Persistencia por módulo

- **Un `DbContext` por módulo, cada uno con su esquema** (`movies`, `cinemas`, `showtimes`, `pricing`, `bookings`, `payments`, `users`, `notifications`: nombres de contexto del doc. 01) **y su propia tabla de historial**:

  ```csharp
  options.UseNpgsql(dataSource, npgsql =>
      npgsql.MigrationsHistoryTable(HistoryRepository.DefaultTableName, Schemas.Movies));
  ```
  Hoy todas las migraciones irían a `public.__EFMigrationsHistory` (VERIFICADO).
- **Una sola `NpgsqlDataSource`** compartida por EF y Dapper, en lugar de la cadena de conexión duplicada que se usa hoy (ARQ-008): `options.UseNpgsql(sp.GetRequiredService<NpgsqlDataSource>())`.
- **Sin claves foráneas entre esquemas de módulos.** Por ejemplo, `bookings.*.showtime_id` es un UUID "lógico", sin FK a `showtimes`. La integridad se mantiene con eventos y validación en la aplicación.
- **Lecturas Dapper** acotadas al esquema propio. Opcionalmente, un **rol de BD por módulo** con `GRANT` solo sobre su esquema (defensa en profundidad).
- **Migraciones:** en desarrollo, aplicarlas al arrancar (con el bloqueo de concurrencia que incorpora EF 9+). En entornos compartidos, `dotnet ef migrations bundle` o script idempotente desde el pipeline. Nunca al arrancar en producción con varias réplicas sin coordinación.

### 4.5 Comunicación entre módulos

| Necesidad | Mecanismo recomendado | Ejemplo en este dominio |
|---|---|---|
| Consulta síncrona, fuertemente consistente y barata | **API pública del módulo** (interfaz en `X.IntegrationEvents` o `X.PublicApi`, implementada en `X.Infrastructure`) | Showtimes pregunta a Movies "¿existe la película y está programable? ¿cuál es su duración?" al crear una función. |
| Reacción asíncrona a un hecho | **Evento de integración** publicado mediante **Outbox** (misma transacción que el cambio) y consumido con **Inbox** (idempotencia) | `MovieDeactivated` → Showtimes cancela funciones futuras; `PaymentSucceeded` → Bookings confirma; `BookingConfirmed` → Notifications envía las entradas. |
| Datos de otro módulo para pantallas | **Modelo de lectura local** alimentado por eventos, o composición en la API | Bookings guarda copia desnormalizada de título, sala y hora de la función para el resumen de compra. |

Los **eventos de dominio** (dentro del módulo) y los **eventos de integración** (entre módulos) deben ser **tipos distintos**. Los de integración llevan solo primitivos, porque se serializan, y versionado. Los actuales `MovieCreatedEvent`/`MovieUpdatedEvent` transportan VOs (`MovieTitle`, `Duration`, `MovieLanguage`): sirven como eventos de dominio, no como contrato público.

### 4.6 Registro de módulos

Hoy cada módulo se cablea a mano en `ServiceExtensions`/`AppExtensions` y, además, se pasa a MediatR el ensamblado incorrecto. Propuesta:

```csharp
// Shared.Presentation.Contracts (o Shared.Infrastructure)
public interface IModule
{
    string Name { get; }
    Assembly[] ApplicationAssemblies { get; }       // handlers + validators
    void AddServices(IServiceCollection services, IConfiguration configuration);
}

// Movies.Infrastructure/MoviesModule.cs
public sealed class MoviesModule : IModule
{
    public string Name => "Movies";
    public Assembly[] ApplicationAssemblies => [typeof(CreateMovieCommand).Assembly];
    public void AddServices(IServiceCollection services, IConfiguration cfg)
    {
        services.AddDbContext<MovieDbContext>((sp, o) => o
            .UseNpgsql(sp.GetRequiredService<NpgsqlDataSource>(),
                       npg => npg.MigrationsHistoryTable(HistoryRepository.DefaultTableName, Schemas.Movies))
            .UseSnakeCaseNamingConvention()
            .AddInterceptors(sp.GetServices<ISaveChangesInterceptor>()));
        services.AddScoped<IMovieRepository, MovieRepository>();
        services.AddScoped<IGenreRepository, GenreRepository>();
        services.AddScoped<IMoviesUnitOfWork, MoviesUnitOfWork>();
        services.AddEndpoints(typeof(MoviesModule).Assembly /* o Presentation */);
    }
}

// API/Program.cs
IModule[] modules = [new MoviesModule() /*, new ShowtimesModule(), ... */];
var appAssemblies = modules.SelectMany(m => m.ApplicationAssemblies).ToArray();
builder.Services.AddMediator(appAssemblies);                 // o MediatR / dispatcher propio
builder.Services.AddValidatorsFromAssemblies(appAssemblies, includeInternalTypes: true);
foreach (var m in modules) m.AddServices(builder.Services, builder.Configuration);
...
app.MapEndpoints(app.MapGroup("/api/v1"));
```

### 4.7 ¿Cómo exponer los endpoints?

| Opción | Pros | Contras | Veredicto |
|---|---|---|---|
| **Minimal APIs + `IEndpoint`** (ya definido en `Shared.Presentation.Contracts`) | Nativo, AOT-friendly, `TypedResults` → OpenAPI preciso, `MapGroup` para prefijos, filtros y autorización; validación integrada en .NET 10 (`AddValidation`) | Requiere escribir el descubrimiento por reflexión (≈15 líneas) | ✅ **Recomendado** (encaja con lo que el autor ya diseñó) |
| Carter 11 | Descubrimiento listo (`ICarterModule`) | Dependencia extra para algo trivial | Aceptable |
| FastEndpoints 9 | REPR completo, validación, *versioning* | Otro modelo mental; acopla a la librería | Solo si se busca REPR "de serie" |
| Controllers MVC | Familiar | Más ceremonia; se aleja del estilo actual | No |

Contrato HTTP recomendado:

- **Éxitos:** devolver el **DTO directamente** (sin el *envelope* `ApiResponse`), con `201 Created` + `Location` en las creaciones, `204 No Content` en los comandos sin cuerpo y `200` en las consultas. La paginación va en el cuerpo (`items`, `page`, `pageSize`, `totalCount`), no en un sobre genérico.
- **Errores:** solo **ProblemDetails**. Hoy conviven dos formatos: `ApiResponse.Fail`/`PagedResponse.Fail` (sin uso) y ProblemDetails (ARQ-010).
- **Versionado** por prefijo `/api/v1`, con OpenAPI de `Microsoft.AspNetCore.OpenApi` y **Scalar** como UI.

---

## 5. Hallazgos detallados

Severidades: 🔴 **Crítica** (impide funcionar o corrompe datos) · 🟠 **Alta** (bug real o riesgo serio a corto plazo) · 🟡 **Media** (deuda que encarece el futuro) · 🟢 **Baja** (higiene).
Prefijos: `BUG` (defecto funcional), `ARQ` (arquitectura), `DDD` (modelo de dominio), `PERF` (rendimiento), `SEC` (seguridad), `CFG` (configuración/plataforma), `DX` (experiencia de desarrollo).

### 5.1 Defectos funcionales (BUG)

#### BUG-001 · 🔴 MediatR escanea el ensamblado equivocado: no se registra ningún handler · [VERIFICADO]
- **Ubicación:** `API/Program.cs:16-21`, `API/Extensions/ServiceExtensions.cs:13,23`.
- **Problema:** `moduleAssemblies` contiene `typeof(CinemaBookingSystem.Modules.Movies.AssemblyReference).Assembly`, es decir, el proyecto de composición `Modules.Movies`, que solo contiene `AssemblyReference` y `ModuleExtensions`. Los handlers y *event handlers* viven en `Movies.Application`.
- **Impacto:** cualquier `Send`/`Publish` lanza `InvalidOperationException: No service for type IRequestHandler<...>`. Los eventos de dominio se publican a 0 handlers sin error.
- **Corrección:**
  ```csharp
  // API/Program.cs
  Assembly[] applicationAssemblies = [ typeof(CinemaBookingSystem.Modules.Movies.Application.AssemblyReference).Assembly ];
  builder.Services.AddMediatR(cfg =>            // o el mediador elegido en §7.3
  {
      cfg.RegisterServicesFromAssemblies(applicationAssemblies);
      cfg.AddOpenBehavior(typeof(LoggingBehavior<,>));      // 1º (más externo)
      cfg.AddOpenBehavior(typeof(ValidationBehavior<,>));   // 2º
  });
  builder.Services.AddValidatorsFromAssemblies(applicationAssemblies, includeInternalTypes: true);
  ```
  Y crear `Movies.Application/AssemblyReference.cs`. Mejor aún: el patrón `IModule` de §4.6.

#### BUG-002 · 🔴 Los comandos no persisten: repositorios con `AsNoTracking()` · [VERIFICADO]
- **Ubicación:** `Movies.Infrastructure/Data/Repositories/MovieRepository.cs:47-62` (`GetByIdAsync`, `GetByIdWithDetailsAsync`) y `GenreRepository.cs:45-60` (`GetByIdAsync`, `GetByIdsAsync`).
- **Problema:** los agregados que se cargan **para modificarlos** no los sigue el *ChangeTracker*. `SaveChangesAsync()` no detecta cambios, devuelve 0 y el handler responde `Result.Success()`.
- **Impacto:** `Activate/Deactivate/Delete/Update/ChangeStatus` de Movie y Genre, `AddMovieGenre`, `RemoveMovieGenre`, `AddMovieCast` y `RemoveMovieCast` **no hacen nada** y además **mienten** al cliente. Los eventos de dominio de esos agregados nunca se despachan, porque el interceptor solo ve entidades rastreadas. Solo funcionan las inserciones (`CreateMovie` y `CreateGenre` usan `Add`).
- **Corrección:** los repositorios del lado de escritura **siempre rastrean**. Las lecturas sin rastreo pertenecen al lado de consulta (Dapper) o a métodos explícitos `...ForReadAsync`.
  ```csharp
  public Task<Movie?> GetByIdAsync(Guid id, CancellationToken ct = default) =>
      _context.Movies.FirstOrDefaultAsync(m => m.Id == id, ct);

  public Task<Movie?> GetByIdWithDetailsAsync(Guid id, CancellationToken ct = default) =>
      _context.Movies
          .Include(m => m.Genres)
          .Include(m => m.Cast)
          .AsSplitQuery()                         // evita la explosión cartesiana de 2 colecciones (PERF-001)
          .FirstOrDefaultAsync(m => m.Id == id, ct);
  ```
  Añadir un **test de integración por comando** que lea la BD después de ejecutarlo (§8.3). Este tipo de bug solo lo detectan esos tests.

#### BUG-003 · 🔴 Todas las consultas Dapper están escritas en dialecto SQL Server y con nombres inexistentes · [VERIFICADO]
- **Ubicación:** los 8 handlers de `Movies.Application/**/Queries/**/*QueryHandler.cs` (GetActiveGenres, GetAllGenres, GetGenreById, GetAllMovies, GetMovieById, GetMovieDetails, GetMoviesComingSoon, SearchMovies).
- **Problema:**
  1. Identificadores entre corchetes (`[g].[Id]`): PostgreSQL usa comillas dobles. Error `42601 syntax error at or near "["`.
  2. Nombres PascalCase (`[movies].[Genres]`, `[m].[ReleaseYear]`), cuando la migración crea *snake_case* (`movies.genres`, `release_year`).
  3. Columnas y tablas que **no existen**: `[movies].[MovieCast]` (la tabla real es `movies.movie_casts`), `DurationInMinutes` (`duration_minutes`), `DurationFormatted` (no es una columna: es cálculo de presentación), `LanguageCode`/`LanguageName` (`language_code`/`language_name`).
  4. `WHERE [g].[IsActive] = 1`: en PostgreSQL `boolean = integer` es un error de tipos.
  5. `LIKE` distingue mayúsculas en PostgreSQL (hace falta `ILIKE`), y no se escapan `%`/`_` del término de búsqueda.
  6. `ORDER BY title` sin desempate (`id`) → paginación no determinista.
- **Corrección (patrón verificado en PostgreSQL 16 con Dapper):**
  ```csharp
  public sealed class GetAllMoviesQueryHandler(IDbConnectionFactory db)
      : IQueryHandler<GetAllMoviesQuery, PagedList<MovieDto>>
  {
      public async Task<Result<PagedList<MovieDto>>> Handle(GetAllMoviesQuery q, CancellationToken ct)
      {
          await using var connection = await db.OpenConnectionAsync(ct);          // BUG-007
          const string sql = """
              SELECT m.id               AS "Id",
                     m.title            AS "Title",
                     m.description      AS "Description",
                     m.duration_minutes AS "DurationInMinutes",
                     m.release_year     AS "ReleaseYear",
                     m.poster_url       AS "PosterUrl",
                     m.trailer_url      AS "TrailerUrl",
                     m.age_rating       AS "AgeRating",
                     m.status           AS "Status",
                     m.language_code    AS "LanguageCode",
                     m.language_name    AS "LanguageName",
                     m.country          AS "Country",
                     m.created_at       AS "CreatedAt",
                     m.updated_at       AS "UpdatedAt",
                     COUNT(*) OVER()    AS "TotalCount"             -- 1 solo viaje a la BD
              FROM movies.movies AS m
              ORDER BY m.title, m.id                                 -- desempate determinista
              LIMIT @Take OFFSET @Skip
              """;
          var rows = (await connection.QueryAsync<MovieRow>(
              new CommandDefinition(sql, new { q.Paging.Take, q.Paging.Skip }, cancellationToken: ct))).AsList();
          var total = rows.Count == 0 ? 0 : (int)rows[0].TotalCount;
          return new PagedList<MovieDto>(rows.Select(r => r.ToDto()).ToList(), q.Paging.Page, q.Paging.PageSize, total);
      }
  }
  // DurationFormatted se calcula en C# (MovieRow.ToDto) a partir de DurationInMinutes, no en SQL.
  ```
  Búsqueda: `m.title ILIKE @Term ESCAPE '\'`, escapando `\`, `%` y `_` del término. Para búsqueda "de verdad" en español: extensiones `unaccent` + `pg_trgm` con índice GIN, o *full-text search* (`to_tsvector('spanish', ...)`). Ver PERF-003.
  **Regla:** cada consulta Dapper debe tener un test de integración contra PostgreSQL real (Testcontainers). Ningún compilador detecta SQL roto.

#### BUG-004 · 🔴 Cuatro query handlers no implementan `IQueryHandler<,>`: nunca se registran · [VERIFICADO]
- **Ubicación:** `GetMovieByIdQueryHandler.cs:9`, `GetMovieDetailsQueryHandler.cs:8`, `GetMoviesComingSoonQueryHandler.cs:10`, `SearchMoviesQueryHandler.cs:9` (todos en `Movies.Application/Movies/Features/Queries/...`).
- **Problema:** son clases "sueltas" con un método `Handle`. MediatR (y cualquier mediador) registra por interfaz.
- **Corrección:** `public sealed class GetMovieByIdQueryHandler(IDbConnectionFactory db) : IQueryHandler<GetMovieByIdQuery, MovieDto>`. Un **test de arquitectura** debe exigir que todo `*Handler` implemente la interfaz y que cada `ICommand`/`IQuery` tenga exactamente un handler (§8.4).

#### BUG-005 · 🔴 `ValidationBehavior` lanza `InvalidCastException` con `Result<T>` · [VERIFICADO]
- **Ubicación:** `Shared.Application/Behaviors/ValidationBehavior.cs:45`.
- **Problema:** `(TResponse)(object)Result.Failure(error)` crea un `Result` no genérico. Si el comando devuelve `Result<Guid>` (CreateMovie, CreateGenre), el *cast* falla. Hoy no se nota porque el *behavior* tampoco está registrado (BUG-008).
- **Corrección:**
  ```csharp
  internal static class ResultFailureFactory
  {
      private static readonly ConcurrentDictionary<Type, Func<Error, object>> Cache = new();

      public static TResponse Create<TResponse>(Error error) where TResponse : Result
      {
          if (typeof(TResponse) == typeof(Result)) return (TResponse)Result.Failure(error);
          var factory = Cache.GetOrAdd(typeof(TResponse), t =>
          {
              // Result<T>.Failure(Error) es estático y está declarado en la propia clase genérica (oculta el de la base).
              var mi = t.GetMethod(nameof(Result.Failure), BindingFlags.Public | BindingFlags.Static, [typeof(Error)])
                       ?? throw new InvalidOperationException($"{t.Name} no expone Failure(Error).");
              return e => mi.Invoke(null, [e])!;
          });
          return (TResponse)factory(error);
      }
  }
  // en ValidationBehavior:
  return ResultFailureFactory.Create<TResponse>(error);
  ```
  Alternativa sin reflexión (C# 11+): una interfaz con miembro `static abstract TSelf Failure(Error)` que implementen `Result` y `Result<T>`.

#### BUG-006 · 🔴 `ExistsByNameAsync` no es traducible por EF Core · [VERIFICADO]
- **Ubicación:** `Movies.Infrastructure/Data/Repositories/GenreRepository.cs:29` y `:41`.
- **Problema:** `g.Name.Equals(name, StringComparison.CurrentCultureIgnoreCase)` no se traduce a SQL y lanza `InvalidOperationException ("The LINQ expression ... could not be translated")`. Además, el índice único `IX_genres_name_unique` **sí distingue mayúsculas** en PostgreSQL ("Drama" y "drama" pueden convivir), así que la regla de la aplicación y la de la BD no coinciden.
- **Impacto:** `CreateGenre` y `UpdateGenre` fallan siempre. Por BUG-012, el cliente recibiría un **409 Conflict** engañoso.
- **Corrección** (coherente con lo que el autor ya hizo en `MovieTitle.NormalizedValue`): añadir `Genre.NormalizedName` (minúsculas, sin espacios extremos y, opcionalmente, sin tildes) con índice **único** sobre esa columna, y consultar `g.NormalizedName == normalized`. La unicidad la garantiza la BD (ante carreras: capturar `PostgresException.SqlState == "23505"` → `Error.Conflict`). Alternativas: columna `citext`, o índice único sobre `lower(name)` creado con `migrationBuilder.Sql`.

#### BUG-007 · 🔴 Fuga de conexiones en todas las consultas Dapper · [VERIFICADO]
- **Ubicación:** la línea `var connection = await _dbConnectionFactory.OpenConnectionAsync();` de los 8 query handlers (`GetGenreByIdQueryHandler.cs:21`, `GetActiveGenresQueryHandler.cs:20`, `GetAllGenresQueryHandler.cs:21`, `GetMoviesComingSoonQueryHandler.cs:21`, `GetMovieByIdQueryHandler.cs:20`, `SearchMoviesQueryHandler.cs:20`, `GetAllMoviesQueryHandler.cs:21`, `GetMovieDetailsQueryHandler.cs:19`).
- **Problema:** nunca se hace `Dispose`, así que la conexión no vuelve al pool. Con `Maximum Pool Size=20`, la consulta nº 21 falla con *"The connection pool has been exhausted"*. Con el valor por defecto (100), la API se cae tras ~100 lecturas.
- **Corrección:** `await using var connection = await _db.OpenConnectionAsync(ct);` y añadir `CancellationToken` a `IDbConnectionFactory.OpenConnectionAsync(CancellationToken ct = default)`. Pasar también el `ct` a Dapper mediante `CommandDefinition` (PERF-005).

#### BUG-008 · 🔴 Validadores y *pipeline behaviors* no registrados · [VERIFICADO]
- **Ubicación:** `Movies.Application/ServiceRegistration.cs` (clase vacía), `API/Extensions/ServiceExtensions.cs:20-26`.
- **Problema:** no hay `AddValidatorsFromAssembly` ni `AddOpenBehavior(...)`. Los 8 validadores y los 2 *behaviors* (Logging y Validation) son código muerto. El arnés contó **0** `IValidator<>` registrados.
- **Corrección:** ver BUG-001. Orden recomendado del *pipeline*: `Logging` → `Validation` → (opcional) `Transaction/UnitOfWork` → handler.

#### BUG-009 · 🔴 No existe ningún endpoint HTTP · [VERIFICADO]
- **Ubicación:** `Movies.Presentation` (vacío), `Movies/Extensions/ModuleExtensions.cs:17-20` (`UseMoviesModule` devuelve `app` sin mapear nada), `API/Extensions/AppExtensions.cs`.
- **Impacto:** la API arranca, pero todo devuelve 404.
- **Corrección** (Minimal APIs + `IEndpoint`, que ya existe):
  ```csharp
  // Shared.Presentation.Http/Endpoints/EndpointExtensions.cs
  public static IServiceCollection AddEndpoints(this IServiceCollection s, Assembly asm)
  {
      var descriptors = asm.DefinedTypes
          .Where(t => t is { IsAbstract: false, IsInterface: false } && t.IsAssignableTo(typeof(IEndpoint)))
          .Select(t => ServiceDescriptor.Transient(typeof(IEndpoint), t));
      s.TryAddEnumerable(descriptors);
      return s;
  }
  public static IApplicationBuilder MapEndpoints(this WebApplication app, RouteGroupBuilder? group = null)
  {
      IEndpointRouteBuilder builder = group is null ? app : group;
      foreach (var e in app.Services.GetRequiredService<IEnumerable<IEndpoint>>()) e.MapEndpoint(builder);
      return app;
  }

  // Movies.Presentation/Movies/CreateMovie.cs
  internal sealed class CreateMovie : IEndpoint
  {
      public sealed record Request(string Title, string Description, int DurationInMinutes, int ReleaseYear,
          string LanguageCode, string LanguageName, string Country, AgeRating AgeRating,
          string? PosterUrl, string? TrailerUrl, List<Guid>? GenreIds);

      public void MapEndpoint(IEndpointRouteBuilder app) =>
          app.MapPost("movies", async Task<Results<Created<Guid>, ProblemHttpResult>> (
                  Request r, ISender sender, CancellationToken ct) =>
              {
                  var result = await sender.Send(new CreateMovieCommand(r.Title, r.Description, r.DurationInMinutes,
                      r.ReleaseYear, r.LanguageCode, r.LanguageName, r.Country, r.AgeRating, r.PosterUrl, r.TrailerUrl, r.GenreIds), ct);
                  return result.IsSuccess
                      ? TypedResults.Created($"/api/v1/movies/{result.Value}", result.Value)
                      : ApiResults.Problem(result);            // usa IHttpResponseFactory → ProblemDetails
              })
             .WithTags("Movies").WithName("CreateMovie")
             .RequireAuthorization("catalog:write");
  }
  ```

#### BUG-010 · 🟠 La paginación ignora la página pedida y no valida límites · [VERIFICADO]
- **Ubicación:** `Shared.Application/Common/PagedRequest.cs` y los records `GetAllGenresQuery.cs:11-12`, `GetAllMoviesQuery.cs:11-12`, `GetMoviesComingSoonQuery.cs:11-12`, `SearchMoviesQuery.cs:18-19`.
- **Problema:** los records heredan de `PagedRequest` pero **ocultan** (`new`) `PageNumber`/`PageSize` con propiedades propias. `Skip`/`Take` se calculan con las propiedades **de la base**, que se quedan en 1/10. Resultado: `GetAllMoviesQuery(3, 5)` da `Skip=0, Take=10`, y el `PagedResult` informa "página 3 de tamaño 5" con los datos de la página 1. `(-4, 5000)` pasa tal cual, sin limitarse.
- **Corrección:** composición en vez de herencia:
  ```csharp
  public sealed record PageRequest
  {
      public const int DefaultPageSize = 20, MaxPageSize = 100;
      public PageRequest(int page = 1, int pageSize = DefaultPageSize)
      {
          Page = Math.Max(page, 1);
          PageSize = pageSize < 1 ? DefaultPageSize : Math.Min(pageSize, MaxPageSize);
      }
      public int Page { get; }
      public int PageSize { get; }
      public int Skip => (Page - 1) * PageSize;
      public int Take => PageSize;
  }
  public sealed record GetAllMoviesQuery(PageRequest Paging) : IQuery<PagedList<MovieDto>>;
  public sealed record PagedList<T>(IReadOnlyList<T> Items, int Page, int PageSize, int TotalCount)
  {
      public int TotalPages => PageSize == 0 ? 0 : (int)Math.Ceiling(TotalCount / (double)PageSize);
  }
  ```
  Así también desaparece el doble envoltorio `Result<PagedResult<T>>`, donde `PagedResult` ya es un `Result` (ARQ-011).

#### BUG-011 · 🟠 `UpdateMovie` calcula si el título está duplicado y no usa el resultado · [VERIFICADO]
- **Ubicación:** `Movies.Application/Movies/Features/Commands/UpdateMovie/UpdateMovieCommandHandler.cs:35-40`.
- **Corrección:** `if (exists) return MovieErrors.DuplicateMovieExists(request.Title, movie.ReleaseYear);`, más un **índice único** `(normalized_title, release_year)` en BD (DDD-010).

#### BUG-012 · 🟠 `GlobalExceptionHandler` convierte errores de programación en 409/400 · [REVISIÓN]
- **Ubicación:** `Shared.Presentation.Http/Middleware/GlobalExceptionHandler.cs:45-88`.
- **Problema:** `InvalidOperationException` se convierte en **409 Conflict**, y `ArgumentException` en **400**. EF Core, MediatR y `Result.Value` lanzan `InvalidOperationException` ante **bugs** (handler no registrado, consulta no traducible, acceso a `Value` de un fallo), así que el cliente recibiría "conflicto" y el equipo no vería un 500 en las métricas. `TaskCanceledException` se convierte en 400, pero `OperationCanceledException`, que es la que se lanza al cancelar `RequestAborted`, cae en 500 y se registra como `Error`. Por otro lado, **no se tratan** `DbUpdateConcurrencyException` ni `PostgresException 23505` (violación de unicidad), que sí deben ser 409.
- **Corrección:**
  ```csharp
  return ex switch
  {
      DbUpdateConcurrencyException            => Error.Conflict("CONCURRENCY_CONFLICT", "El recurso fue modificado por otra operación. Reintente."),
      DbUpdateException { InnerException: PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } }
                                              => Error.Conflict("UNIQUE_VIOLATION", "Ya existe un recurso con esos datos."),
      BadHttpRequestException b               => Error.Validation("BAD_REQUEST", b.Message),   // JSON mal formado, etc.
      OperationCanceledException when ctx.RequestAborted.IsCancellationRequested
                                              => /* no escribir respuesta; log Information; 499 */ ...,
      _                                       => Error.Unexpected("UNHANDLED_ERROR", $"Error inesperado. TraceId: {traceId}")
  };
  ```
  Registrar como `Error` solo los 5xx; los 4xx, como `Information` o `Warning`.

#### BUG-013 · 🟠 `docker-compose` inválido · [VERIFICADO]
- **Ubicación:** `backend/src/docker-compose.yml` (sección `volumes` final) y `docker-compose.override.yml`.
- **Problema:** `seq` monta `seq-data`, pero el bloque `volumes:` de nivel superior solo declara `postgres_data`. `docker compose config` responde: *service "seq" refers to undefined volume seq-data: invalid compose project*. El `override` repite exactamente el mismo bloque de Postgres (no aporta nada).
- **Corrección:** ver §10, paso E9 (compose completo con API, Postgres 17, Seq/Aspire dashboard, *healthchecks* y `.env`).

#### BUG-014 · 🟠 El `.sln` apunta a `Api\...Api.csproj`, pero en disco es `API/...API.csproj` · [VERIFICADO]
- **Ubicación:** `backend/src/CinemaBookingSystem.sln:60`.
- **Impacto:** `dotnet build CinemaBookingSystem.sln` falla en Linux, contenedores y CI (Windows y macOS no distinguen mayúsculas, por eso no se notó).
- **Corrección:** renombrar la carpeta y el `.csproj` a `Api/CinemaBookingSystem.Api` (así coincide con el *namespace* `CinemaBookingSystem.Api`) con `git mv` en dos pasos, porque git en Windows no detecta cambios de solo mayúsculas. Aprovechar para migrar a **`.slnx`** (`dotnet sln migrate`, soportado por el SDK de .NET 10): ese formato es más legible y genera menos conflictos.

#### BUG-015 · 🟡 `LoggingBehavior` informa mal la duración · [REVISIÓN]
- **Ubicación:** `Shared.Application/Behaviors/LoggingBehavior.cs:55` y `:67`.
- **Problema:** se usa `stopwatch.Elapsed.Milliseconds` (la componente de milisegundos, entre 0 y 999) en vez de `ElapsedMilliseconds`. Una petición de 2,5 s se registra como "500 ms". Además, en el *log* de lentitud y en el de error se desestructura la petición completa (`{@Request}`): ver SEC-002.
- **Corrección:** `stopwatch.ElapsedMilliseconds` (o `Stopwatch.GetElapsedTime(start)`). Registrar solo el nombre de la petición y un resumen; si hace falta el cuerpo, usar una lista blanca de propiedades o el atributo `[NotLogged]` con un *destructuring policy*.

#### BUG-016 · 🟡 Una película "ComingSoon" no se puede editar · [VERIFICADO]
- **Ubicación:** `Movies.Domain/Entities/Movie.cs:96` (`if (Status != MovieStatus.Active) return CannotUpdateInactive()`).
- **Problema:** la guarda trata todo estado distinto de `Active` como "inactivo", así que una película en preventa o próximamente no admite cambios de póster, sinopsis o duración, justo cuando más se editan. Lo mismo para `Archived`.
- **Corrección:** decidir con el experto de dominio qué estados son editables (probablemente todos salvo `Archived`) y modelar una **máquina de estados** explícita (DDD-001).

#### BUG-017 · 🟠 Despacho de eventos de dominio tras el *commit*, sin outbox · [REVISIÓN]
- **Ubicación:** `Shared.Infrastructure/Data/Interceptors/DispatchDomainEventInterceptor.cs:10-52`.
- **Problemas:**
  1. Se publica en `SavedChangesAsync`, **después** del *commit*. Si un handler falla, la excepción sube al endpoint: el cliente recibe 500 aunque los datos **ya se guardaron**. Un reintento del cliente duplicaría la operación.
  2. Si el proceso cae entre el *commit* y la publicación, **el evento se pierde**. No hay outbox.
  3. Si un handler modifica y guarda en el **mismo** `DbContext`, se reentra en `SaveChanges` dentro del interceptor.
  4. Solo se sobrescribe la versión asíncrona: un `SaveChanges()` síncrono no despacha nada.
  5. `ClearDomainEvents()` se llama después de publicar: si falla a mitad, los eventos ya publicados se re-publicarán en el siguiente `SaveChanges`.
  6. `try { ... } catch (Exception) { throw; }` no aporta nada.
- **Corrección:** ver §9.3. Resumen:
  - **Eventos de dominio** (efectos dentro del mismo módulo y la misma transacción): despacharlos **antes** del *commit* (`SavingChangesAsync`), recogiendo y limpiando primero (`var events = ...; aggregates.ForEach(a => a.ClearDomainEvents());`).
  - **Eventos de integración:** convertirlos en filas de `outbox_messages` **dentro de la misma transacción** y publicarlos con un *worker*.

### 5.2 Arquitectura (ARQ)

| ID | Sev. | Ubicación | Problema | Corrección |
|---|---|---|---|---|
| ARQ-001 | 🟠 [VERIFICADO] | `Shared.Presentation.Http/*.csproj` | No declara `FrameworkReference` a ASP.NET Core. `IExceptionHandler`, `ProblemDetails`, `Results`… compilan **solo** porque `FluentValidation.AspNetCore` (deprecado) trae `Microsoft.AspNetCore.App` de forma transitiva (comprobado en `project.assets.json`). Al quitar ese paquete, deja de compilar. | `<FrameworkReference Include="Microsoft.AspNetCore.App" />` en `Shared.Presentation.*` y en `*.Presentation`; eliminar `Microsoft.AspNetCore.Http.Abstractions 2.3.0` (paquete de la era 2.x). |
| ARQ-002 | 🟡 | `Shared.Application.csproj` | La capa de aplicación arrastra ASP.NET Core completo (vía FV.AspNetCore) y Dapper. | Quitar FV.AspNetCore. Dapper en Application es un compromiso aceptable (estilo "consultas en la capa de aplicación"), pero hay que documentarlo. Alternativa purista: interfaces `IMovieQueries` en Application, implementadas con Dapper en Infrastructure. |
| ARQ-003 | 🟡 | `Shared.Domain/Events/IDomainEvent.cs:5` | `IDomainEvent : INotification` acopla el **dominio** a MediatR. Cambiar de mediador obliga a tocar el dominio. | `IDomainEvent` sin dependencias. El despacho envuelve con un adaptador genérico (`DomainEventNotification<T>`) o usa una interfaz propia `IDomainEventHandler<T>`. |
| ARQ-004 | 🟡 | `Movies.Presentation.csproj:12` | Presentation referencia **Infrastructure**. | Presentation → Application (+ `Shared.Presentation.*`). El cableado de Infrastructure lo hace el módulo o el host. |
| ARQ-005 | 🟢 | `Shared.Application/Abstractions/Data/IUnitOfWork.cs` vs `Movies.Application/Abstractions/Data/IUnitOfWork.cs` | Dos `IUnitOfWork` con la misma firma. El compartido no se usa y, si se registrara, sería ambiguo con varios módulos. | Uno por módulo con nombre propio (`IMoviesUnitOfWork`), o genérico `IUnitOfWork<TModule>`. Eliminar el compartido. |
| ARQ-006 | 🟢 | `API.csproj`, `Modules.Movies/*`, `Shared.Infrastructure/Data/Schemas/Schemas.cs` | El host referencia 4 proyectos `Presentation` vacíos. El proyecto de composición `Modules.Movies` es redundante. Los nombres de esquema de todos los módulos viven en Shared. | Eliminar referencias vacías y el proyecto de composición. Cada módulo define su constante de esquema. |
| ARQ-007 | 🟡 | `Movies.Infrastructure/ServiceRegistration.cs:19`, `Shared.Infrastructure/ServiceRegistration.cs:23-28` | EF usa la cadena de conexión y Dapper usa una `NpgsqlDataSource` *singleton*: son **dos pools** distintos, y `EnableDynamicJson` solo aplica a uno. | `options.UseNpgsql(sp.GetRequiredService<NpgsqlDataSource>(), ...)`. |
| ARQ-008 | 🟡 [VERIFICADO] | `Shared.Infrastructure/Data/Services/MigrationService.cs` | Nunca se invoca (se eliminó `MigrationExtensions` en el PR #16). La tabla de historial queda en `public`. | Historial por esquema (§4.4); en *Development*, aplicar migraciones al arrancar (vía `IHostedService` o en `Program` antes de `Run`); en otros entornos, *bundle* o script idempotente. |
| ARQ-009 | 🟢 | `Shared.Application/Abstractions/Data/IDbConnectionFactory.cs` | Sin `CancellationToken`. Expone `CreateConnection()` (que nadie usa). | `ValueTask<DbConnection> OpenConnectionAsync(CancellationToken ct = default)`. |
| ARQ-010 | 🟡 | `Shared.Presentation.Contracts/Models/*`, `ResultExtensions.cs:50-55` | Dos formatos de respuesta: el *envelope* `ApiResponse{success,data,metadata}` para éxitos y ProblemDetails para errores (`ApiResponse.Fail` no se usa). Todo éxito devuelve 200 (no hay 201 ni 204). | DTO directo + ProblemDetails, con 201/204 y `TypedResults` (§4.7). |
| ARQ-011 | 🟢 | `IQuery<PagedResult<T>>` | Doble `Result`: el handler devuelve `Result<PagedResult<T>>` y `PagedResult` ya hereda de `Result`. `ToPagedHttpResult` no encaja sin desenvolver. | `PagedList<T>` como dato plano (BUG-010). |
| ARQ-012 | 🟡 | Ausente | No hay un *behavior* ni una política de transacción para comandos que tocan varios agregados del mismo módulo (ocurrirá en Reservations: reserva + asignación de asientos). | `TransactionBehavior` opcional por módulo (`IDbContextTransaction`) solo para comandos marcados; **nunca** transacciones entre módulos (eso va por eventos). |

### 5.3 Modelo de dominio (DDD)

| ID | Sev. | Ubicación | Problema | Corrección |
|---|---|---|---|---|
| DDD-001 | 🟠 [VERIFICADO] | `Movie.cs:178-213` | `ChangeStatus` permite **cualquier** transición (por ejemplo `Archived → Active`). Coexiste con `Activate`/`Deactivate`, que emiten eventos **distintos** para la misma transición (`MovieDeactivatedEvent` frente a `MovieStatusChangedEvent(…, Inactive)`), y los consumidores tendrían que escuchar ambos. | Una sola máquina de estados con tabla de transiciones permitidas y un único evento `MovieStatusChanged(prev, next)`, o eventos semánticos sin solapamiento. Definir los estados con el experto de dominio (ver DDD-009). |
| DDD-002 | 🟡 | `Movie.AddGenre(Genre)`, `MovieGenre.Genre`, `Movie.cs:146` | El agregado `Movie` guarda una **referencia de objeto** a otro agregado (`Genre`) a través de la navegación `MovieGenre.Genre`. `RemoveGenre` usa `movieGenre.Genre.Name`, que solo funciona si la infraestructura cargó la navegación (si no, `NullReferenceException`). | Referenciar por **Id** (`MovieGenre(MovieId, GenreId)`), sin navegación a `Genre`. Si el evento necesita el nombre, el handler lo resuelve. `AddGenre(GenreId, bool genreIsActive)` o validar la actividad en el handler. Clave compuesta `(movie_id, genre_id)` sin `id`, `created_at` ni `updated_at` sustitutos. |
| DDD-003 | 🟡 | `DeleteMovieCommandHandler`, `DeleteGenreCommandHandler` | "Delete" hace exactamente lo mismo que "Deactivate" (comando duplicado). Borrar dos veces da `409 AlreadyInactive`, cuando un DELETE debería ser idempotente (204). Los `Remove()` de los repositorios no se usan. | Elegir semántica: *soft delete* = archivar (estado), con DELETE idempotente. Eliminar el comando duplicado. Valorar `deleted_at` con filtro global (`HasQueryFilter`, filtros con nombre en EF 10). |
| DDD-004 | 🟢 | `CreateMovieCommandHandler.cs:64-75` | El póster y el tráiler se asignan llamando a `UpdateInformation` justo después de `Create`: se emiten `MovieCreated` **y** `MovieUpdated` en la creación y `UpdatedAt` queda relleno. | Incluir `posterUrl`/`trailerUrl` en `Movie.Create`. |
| DDD-005 | 🟢 | Validadores frente a dominio | Reglas duplicadas con números mágicos (1000, 200, 1888, 600, 50…) en validadores y entidades. Mensaje incoherente: `CreateGenreCommandValidator.cs:12-13` exige `MinimumLength(2)` pero dice "at least 3". `CreateMovieCommandValidator` no valida `DurationInMinutes` ni `CodeLanguage`. `DateTime.Now.Year` se evalúa en el constructor del validador. | Validadores = **forma** de la petición (obligatorios, formatos). Dominio = **invariantes**. Las constantes viven en el dominio (`Movie.MaxDescriptionLength`, públicas) y los validadores las reutilizan. |
| DDD-006 | 🟡 | `Entity.cs:13,22`, `DomainEventBase.cs:12`, `Movie.cs:228` (`DateTime.Now`, hora **local**) | El tiempo está "cableado" (`DateTime.UtcNow`/`DateTime.Now`) y no se puede probar. Errata `OcurredOn`. | Inyectar `TimeProvider` (.NET 8+) en los handlers y pasar `now` a los métodos de dominio que lo necesiten. Usar `DateTimeOffset` en fronteras y UTC en BD. Para funciones (`Showtime`): hora local del cine + zona IANA (§9.8). Renombrar a `OccurredOnUtc`. |
| DDD-007 | 🟢 | `Entity.cs` | Sin igualdad por identidad (`Equals`/`GetHashCode` por `Id`). | Implementarla (cuidando las entidades transitorias con `Id` por defecto). |
| DDD-008 | 🟢 | `Movies.Domain/Events/*`, `Movies.Application/**/EventHandlers/*` | Eventos con VOs (no aptos como contrato público). 13 *handlers* que solo escriben un log `Information` (ruido, sin valor de negocio). | Mantener los eventos de dominio y crear eventos de integración con primitivos en `Movies.IntegrationEvents`. Eliminar los handlers de "solo log": la auditoría se hace en el interceptor o con OpenTelemetry. |
| DDD-009 | 🟠 (para el experto de dominio) | Varios | **Reglas de negocio dudosas o mal ubicadas:** (a) `AgeRating` es el sistema **MPAA de EE. UU.**, con `G` por defecto al crear, cuando la clasificación depende del **país** del cine. (b) `ReleaseYear` (año) en vez de **fecha de estreno por país/cine**: "próximamente" se calcula con `ReleaseYear >= año actual`, lo que es impreciso. (c) `MovieStatus` mezcla ciclo de vida (`ComingSoon`, `Active`=¿en cartelera?, `Archived`) con disponibilidad (`Inactive`). (d) `Country` y `LanguageName` son texto libre: debería ser ISO 3166 / ISO 639 con nombre localizado derivado. (e) Duración máxima de 600 min y ausencia de "duración + créditos + limpieza" (necesaria para programar funciones). (f) Formato (2D/3D/IMAX), versión (doblada/subtitulada) e idioma de la **función** frente al de la película. (g) Reparto como texto (`PersonName`) sin entidad Persona. | Ver `01-dominio-y-reglas-de-negocio.md`. Técnicamente: modelar con VOs/enums extensibles y tablas de referencia, no con `enum` fijos de C# cuando el catálogo depende del país. |
| DDD-010 | 🟠 | `MovieConfiguration`, `GenreConfiguration`, migración | Invariantes de unicidad comprobadas **solo** en la aplicación ("existe" + "insertar"), con condición de carrera: dos peticiones simultáneas crean duplicados. No hay índice único `(normalized_title, release_year)`. | Índices únicos en BD como última línea de defensa + traducción de `23505` a 409 (BUG-012). |

### 5.4 Rendimiento (PERF)

| ID | Sev. | Ubicación | Problema | Corrección |
|---|---|---|---|---|
| PERF-001 | 🟢 | `MovieRepository.GetByIdWithDetailsAsync` | Dos `Include` de colecciones generan una consulta cartesiana (géneros × reparto). | `.AsSplitQuery()` o configurar `UseQuerySplittingBehavior(SplitQuery)`. |
| PERF-002 | 🟢 | Migración `InitialCreate` | Índices redundantes: `IX_movie_genres_movie_id` (ya cubierto por el único `(movie_id, genre_id)`) e `IX_movie_casts_movie_id` (cubierto por `(movie_id, order)`). Índices de baja selectividad: `is_active` (booleano) y `role`. | Eliminarlos. Si se filtra mucho por activos, usar un **índice parcial** (`WHERE is_active`). |
| PERF-003 | 🟡 | `SearchMoviesQueryHandler` | `LIKE '%term%'` sobre `title` y `description` obliga a recorrer toda la tabla, distingue mayúsculas y no ignora tildes. | `ILIKE` + `unaccent` + índice GIN `pg_trgm` sobre `title`. Para la descripción, FTS en español (`tsvector` generado + índice GIN). Índice `(normalized_title, release_year)` único. |
| PERF-004 | 🟢 | Consultas paginadas | Dos viajes (`COUNT` + página) y orden no determinista. | `COUNT(*) OVER()` (verificado) u orden por clave; *keyset pagination* (`WHERE (title, id) > (@t, @id)`) en listas grandes o con scroll infinito. |
| PERF-005 | 🟢 | Dapper | No se propaga el `CancellationToken`: las consultas siguen corriendo aunque el cliente se desconecte. | `CommandDefinition(..., cancellationToken: ct)`. |
| PERF-006 | 🟢 | `LoggingBehavior`, 13 *event handlers*, `appsettings.Development.json` | Varios logs `Information` por petición, más la desestructuración completa de la petición. En Development, `Microsoft.AspNetCore: Information` duplica el *request logging* de Serilog. | Un log por petición (Serilog request logging + *enrichers*), con nivel `Debug` en los *behaviors*. Trazas con OpenTelemetry en lugar de logs de "entré/salí". |

### 5.5 Seguridad (SEC)

| ID | Sev. | Problema | Corrección |
|---|---|---|---|
| SEC-001 | 🔴 (antes de exponer nada) | **No hay autenticación ni autorización.** Cualquiera podría crear, archivar o editar películas cuando existan endpoints. | §9.7: OIDC/JWT, políticas por permiso (`catalog.write`, `showtimes.publish`, `bookings.checkin`…, según la matriz RN-USR-007 del doc. 01), `RequireAuthorization()` por grupo, *fallback policy* que exija usuario autenticado salvo en lo público. |
| SEC-002 | 🟠 | `LoggingBehavior` registra `{@Request}` completo. Cuando existan Users y Payments, **emails, teléfonos, tokens y datos de pago** acabarán en archivos y en Seq. | Política de *destructuring* o atributos de exclusión; no registrar cuerpos de peticiones; enmascarar PII. |
| SEC-003 | 🟡 | Credenciales en `appsettings.Development.json:3` y `docker-compose*.yml` (solo de desarrollo, pero versionadas). `AllowedHosts: "*"`. | `dotnet user-secrets`, `.env` (ya ignorado por `.gitignore`) con un `.env.example` versionado, variables de entorno o *secret store* en producción. |
| SEC-004 | 🟡 | Sin *rate limiting*, CORS, HTTPS/HSTS, cabeceras de seguridad ni límites de tamaño de petición. | `AddRateLimiter` (con políticas estrictas en login, creación de reservas y webhooks), CORS con orígenes explícitos del frontend, `UseHsts` fuera de dev, cabeceras (`X-Content-Type-Options`, CSP en el frontend). |
| SEC-005 | 🟠 | Sin control de concurrencia optimista: dos administradores editando a la vez provocan *lost update*. Será **crítico** en Reservations. | Token de concurrencia `xmin` de PostgreSQL: `builder.Property<uint>("Version").IsRowVersion()` (Npgsql lo mapea a `xmin`), o una propiedad `uint Version` en `AggregateRoot`. ETag/`If-Match` en la API de administración. |
| SEC-006 | 🟢 | `PosterUrl`/`TrailerUrl` aceptan cualquier URL http(s). | Si el frontend las incrusta: lista blanca de dominios (CDN propio, YouTube/Vimeo) y CSP. |

### 5.6 Configuración y plataforma (CFG)

| ID | Sev. | Problema | Corrección |
|---|---|---|---|
| CFG-001 | 🟡 | `appsettings.json:31`: Seq en `https://localhost:5341`, pero el contenedor expone **HTTP** (`5341:80`). El *sink* falla en silencio. Desde Docker, el host sería `http://seq:80`. Las imágenes recientes de Seq exigen configurar la autenticación en el primer arranque (`SEQ_FIRSTRUN_ADMINPASSWORD` o `SEQ_FIRSTRUN_NOAUTHENTICATION`; comprobar en la documentación de la versión usada). | `http://localhost:5341` en Development y la URL por variable de entorno en compose. Considerar **OpenTelemetry + Aspire Dashboard** o Seq con ingesta OTLP. |
| CFG-002 | 🟡 | Compose: `postgres:15.6` (versión menor antigua), sin *healthcheck*, sin servicio de API, `override` duplicado, sin `.env`. No hay `Dockerfile`. | §10, E9. |
| CFG-003 | 🟢 | La sección `Logging` de `appsettings*.json` no se usa con Serilog (confunde). `logs/` es relativo al directorio de trabajo. | Eliminarla y configurar todo en `Serilog`. En contenedores, solo consola (JSON) + OTLP/Seq, sin archivos. |
| CFG-004 | 🟢 | `launchSettings.json`: `launchBrowser: true` hacia `/`, que da 404. | `launchUrl: "scalar/v1"` cuando exista OpenAPI. |
| CFG-005 | 🟡 [VERIFICADO] | No hay `global.json`, `Directory.Build.props`, `Directory.Packages.props` ni `.editorconfig`. Versiones dispersas: la migración se generó con EF 8.0.20 y los paquetes están en 8.0.11. Al subir a .NET 10 aparecieron `NU1605` y `MSB3277` por versiones desalineadas. | **Central Package Management**, `global.json` (SDK 10.0.x, `rollForward: latestFeature`), `Directory.Build.props` (`TargetFramework`, `Nullable`, `ImplicitUsings`, `TreatWarningsAsErrors`, `AnalysisLevel latest-recommended`, `EnforceCodeStyleInBuild`) y `.editorconfig`. |
| CFG-006 | 🟠 | **.NET 8 sin soporte desde el 10-nov-2026** (sin parches de seguridad). | §7: .NET 10 LTS. |
| CFG-007 | 🟠 [VERIFICADO] | **MediatR 13**: licencia dual RPL-1.5 o comercial con *license key*. En ejecución avisa: *"You do not have a valid license key… If you are running in production you are required to have a licensed version"*. | §7.3. |
| CFG-008 | 🟡 [VERIFICADO] | `FluentValidation.AspNetCore 11.3.1` está **deprecado** (*Legacy*), mezclado con FluentValidation 12. | Eliminarlo (ver ARQ-001). |
| CFG-009 | 🟡 | Sin *health checks* (`/health/live`, `/health/ready`), sin OpenAPI, sin *forwarded headers* (necesarios detrás de un proxy). | `AddHealthChecks().AddNpgSql(...)`, `AddOpenApi()` + Scalar, `UseForwardedHeaders`. |

### 5.7 Experiencia de desarrollo (DX)

| ID | Sev. | Problema | Corrección |
|---|---|---|---|
| DX-001 | 🟠 | No hay README, tests, CI, `Dockerfile`, archivos `.http` ni datos semilla. Una persona nueva (o tú dentro de 6 meses) no sabe arrancar el proyecto. | README con "cómo arrancar en 3 comandos", tests desde el primer PR, workflow de GitHub Actions (build + test + Testcontainers), `.http` por módulo y *seed* de desarrollo. |
| DX-002 | 🟢 | Nombres incoherentes: carpeta y `csproj` `API` con *namespace* `Api`; espacios de nombres `...Genres.Features.Commands.X` frente a otras convenciones. | Unificar en `Api` (ver BUG-014). |
| DX-003 | 🟢 | Ruido: `try{}catch{throw;}`, `ServiceRegistration` vacío, `<Folder Include=...>` vacíos, variable `currentTime` sin usar (`AuditableEntityInterceptor.cs:30`) con el `TODO: CreatedBy` pendiente, `await Task.CompletedTask` en *handlers* síncronos. | Limpieza en el Sprint 0. Habilitar analizadores (IDE0051, CA…) con `TreatWarningsAsErrors`. |
| DX-004 | 🟠 | **Proceso:** se construyó capa a capa durante 21 PR sin ningún flujo ejecutable ni test, por eso los BUG-001…007 pasaron desapercibidos. | *Vertical slices* (endpoint → handler → dominio → persistencia → test de integración) en cada PR; *Definition of Done* con test verde en CI. |

---

## 6. Deuda técnica y refactorizaciones priorizadas

Esfuerzo: **S** ≤ ½ día · **M** 1–3 días · **L** 1–2 semanas (a tiempo parcial, una persona).

| Orden | Refactorización | Hallazgos | Por qué | Esfuerzo |
|---|---|---|---|---|
| 1 | Arreglar `.sln` (o pasar a `.slnx`), añadir `global.json`, `Directory.Build.props`, `Directory.Packages.props` (CPM) y `.editorconfig` | BUG-014, CFG-005, DX-003 | Sin esto no hay CI ni builds reproducibles. | S |
| 2 | Subir a **.NET 10 LTS** y paquetes 10.x; quitar `FluentValidation.AspNetCore` y `Http.Abstractions`; añadir `FrameworkReference` | CFG-006, CFG-008, ARQ-001, ARQ-002 | Plataforma con soporte; el cambio está verificado (§7). | S–M |
| 3 | Sustituir MediatR por un dispatcher propio con *decorators* (o Mediator MIT); sacar `IDomainEvent` de MediatR | CFG-007, ARQ-003 | Licencia; dominio limpio; aprendizaje. | M |
| 4 | Registro de módulos (`IModule`): ensamblados correctos, validadores, *behaviors* y endpoints | BUG-001, BUG-008, ARQ-006 | Hace ejecutable el sistema. | S |
| 5 | Repositorios con *tracking*, `AsSplitQuery`, token de concurrencia `xmin` y nueva migración (índices únicos, historial por esquema) | BUG-002, BUG-006, BUG-011, DDD-010, SEC-005, ARQ-008, PERF-002 | Integridad de datos. | M |
| 6 | Reescribir las 8 consultas Dapper para PostgreSQL, con `await using`, `CancellationToken`, `PagedList`/`PageRequest` y búsqueda con `ILIKE`/`pg_trgm` | BUG-003, BUG-004, BUG-007, BUG-010, ARQ-011, PERF-003/4/5 | El lado de lectura no funciona. | M |
| 7 | `ValidationBehavior` genérico, `LoggingBehavior` corregido, `GlobalExceptionHandler` con mapeo correcto | BUG-005, BUG-012, BUG-015, SEC-002 | Errores HTTP fiables. | S |
| 8 | **Primeros endpoints de Movies/Genres** (Minimal APIs + `TypedResults`), OpenAPI + Scalar, *health checks*, CORS y contrato de respuesta único | BUG-009, ARQ-010, CFG-009 | Primer *vertical slice* de verdad. | M |
| 9 | Proyectos de test: unitarios de dominio, integración (Testcontainers + WebApplicationFactory + Respawn) y arquitectura | DX-001, DX-004 | Red de seguridad para todo lo demás. | M |
| 10 | CI en GitHub Actions; `Dockerfile` *multi-stage*; compose válido (API + Postgres 17 + observabilidad); `.env.example`; README | BUG-013, CFG-001/2, DX-001 | Reproducibilidad. | M |
| 11 | Dominio Movies v2 con el experto: máquina de estados, `ReleaseDate`, clasificación por país, ISO de país e idioma, `MovieGenre` por Id, eliminar Delete duplicado | DDD-001…009, BUG-016 | Base correcta antes de Showtimes. | M |
| 12 | Eventos: despacho pre-*commit* de eventos de dominio + **Outbox/Inbox** para integración; proyecto `Movies.IntegrationEvents` | BUG-017, ARQ-003, DDD-008 | Requisito previo de Showtimes y Reservations. | M–L |
| 13 | `TimeProvider`/`IClock`, `DateTimeOffset` en fronteras, `TransactionBehavior` opcional | DDD-006, ARQ-012 | Testabilidad y funciones con zona horaria. | S |
| 14 | Limpieza: *handlers* de solo log, `try/catch` vacíos, `Folder` vacíos, nombres | DX-002/3, DDD-008 | Higiene. | S |

---

## 7. Versión de plataforma: migración a .NET 10 LTS y decisión sobre MediatR

### 7.1 Calendario de soporte (a 2026-12-21; confirmar en la política oficial de soporte de .NET)

| Versión | Tipo | Lanzamiento | Fin de soporte | Comentario |
|---|---|---|---|---|
| .NET 8 | LTS | nov-2023 | **10-nov-2026 (vencido)** | Versión actual del proyecto. |
| .NET 9 | STS | nov-2024 | nov-2026 (vencido) | — |
| **.NET 10** | **LTS** | nov-2025 | nov-2028 | **Recomendada**: ecosistema maduro (EF Core 10.0.16, Npgsql 10.0.4 con varios parches). |
| .NET 11 | STS | nov-2026 | ~nov-2028 (24 meses) | Paquetes 11.0.x recién publicados (Npgsql 11.0.0). Válida, pero conviene esperar a sus primeros parches. |
| .NET 12 | LTS | prevista nov-2027 | — | Siguiente salto natural. |

### 7.2 Pasos de migración (verificados en una copia: compila con 0 errores y 0 warnings y la migración existente se aplica)

1. **SDK:** `global.json` → `{ "sdk": { "version": "10.0.100", "rollForward": "latestFeature" } }`.
2. **TFM centralizado:** `Directory.Build.props` con `<TargetFramework>net10.0</TargetFramework>` y quitar el TFM de cada `.csproj`.
3. **Paquetes** (con CPM en `Directory.Packages.props`). Combinación verificada:

   | Paquete | Versión |
   |---|---|
   | Microsoft.EntityFrameworkCore / .Relational / .Design | 10.0.16 (**declarar también `.Relational`** para evitar `MSB3277` entre la 10.0.15 que trae Npgsql y la 10.0.16) |
   | Npgsql.EntityFrameworkCore.PostgreSQL | 10.0.4 |
   | EFCore.NamingConventions | 10.0.1 |
   | FluentValidation / .DependencyInjectionExtensions | 12.2.0 |
   | Serilog.AspNetCore | 10.0.0 (exige **Serilog.Sinks.Console ≥ 6.1.1**: con 6.0.0 falla con `NU1605`, *downgrade* tratado como error) |
   | Serilog.Sinks.Console / .Seq / .File | 6.1.2 / 9.2.0 / 7.0.0 o 8.0.0 |
   | Dapper | 2.1.100 |
4. **Eliminar** `FluentValidation.AspNetCore` y `Microsoft.AspNetCore.Http.Abstractions`; **añadir** `<FrameworkReference Include="Microsoft.AspNetCore.App" />` a `Shared.Presentation.Contracts`, `Shared.Presentation.Http` y a cada `*.Presentation`.
5. `dotnet build` y, después, `dotnet ef migrations has-pending-model-changes` (comando de EF 8+): debe indicar que **no hay cambios** (verificado: la migración `InitialCreate` se aplicó sobre PostgreSQL 16 con EF 10 sin aviso de *pending model changes*). Añadir este comando al CI.
6. Ejecutar los tests (cuando existan) y el arnés de integración.

**Cambios relevantes de EF Core 9/10 y ASP.NET Core 9/10** a tener en cuenta (consultar las páginas oficiales de *What's new* y *Breaking changes* de cada versión):

- **EF Core 9:** `Migrate()` **lanza excepción si hay cambios de modelo pendientes** (antes solo avisaba). Añade **protección contra migraciones concurrentes** (bloqueo durante `Migrate`). Recomienda `UseSeeding`/`UseAsyncSeeding` para datos semilla en lugar de `HasData` cuando son dinámicos.
- **EF Core 10:** *complex types* opcionales y mapeables a **JSON** (útil para VOs como `Money`, `Address` o un "layout de sala"); `ExecuteUpdateAsync` acepta lambdas normales; **filtros de consulta con nombre** (por ejemplo, *soft delete* + *tenant* en paralelo); operadores `LeftJoin`/`RightJoin`; cambios en la traducción de colecciones parametrizadas (revisar los `Contains` de listas).
- **ASP.NET Core 9/10:** generación de **OpenAPI integrada** (`AddOpenApi`/`MapOpenApi`; Swashbuckle ya no viene en las plantillas) y documento **OpenAPI 3.1** en .NET 10; **validación integrada en Minimal APIs** (`builder.Services.AddValidation()` con DataAnnotations; se puede mantener FluentValidation en el *pipeline* de comandos); `TypedResults.ServerSentEvents` (alternativa ligera a SignalR para el mapa de asientos); `HybridCache` (GA); soporte de **`.slnx`** en el SDK.
- **C# 14:** palabra clave `field` en propiedades (útil para *setters* con validación en entidades) y *extension members*.

### 7.3 Decisión sobre MediatR

**Hechos verificados:** MediatR ≥ 13 se distribuye bajo **RPL-1.5 o licencia comercial** de Lucky Penny Software, con *license key*. Sin clave, en ejecución registra que en producción es obligatorio tener licencia. La última versión **Apache-2.0** es la **12.5.0**. `MediatR.Contracts 2.0.1` sigue siendo Apache-2.0.

| Opción | Licencia | Pros | Contras |
|---|---|---|---|
| A. MediatR 13–15 con licencia | Comercial/RPL (existen modalidades gratuitas para ciertos casos; comprobar condiciones en la web del proveedor) | Cero cambios de código | Dependencia comercial para algo trivial; registro de clave; incierto para un proyecto de portafolio. |
| B. Congelar **MediatR 12.5.0** | Apache-2.0 | Cambio mínimo (en 12.x `RequestHandlerDelegate` no recibe `CancellationToken`: `next()` en lugar de `next(ct)`) | Sin evolución ni parches. Callejón sin salida. |
| C. **Mediator** (martinothamar) 3.x | MIT | *Source generator*: muy rápido, **detecta en compilación handlers faltantes o duplicados** (habría evitado BUG-004), API casi idéntica (`IRequest`, `IPipelineBehavior`, `INotification`) | Firmas con `ValueTask`. Hay que probar el descubrimiento de handlers **en varios ensamblados** (monolito modular) con la 3.x antes de adoptarlo. |
| D. **Wolverine** 7.x | MIT | Mediador + mensajería + **outbox/inbox con EF Core y PostgreSQL** + mensajes programados (útil para expirar reservas) en una sola pieza | Modelo por convenciones (sin interfaces), curva de aprendizaje, "framework" más invasivo. |
| E. **Dispatcher propio** (~150 líneas) + *decorators* con **Scrutor 7.0** (MIT) | Propia | Cero dependencias. Las interfaces `ICommand`/`IQuery`/`ICommandHandler`/`IQueryHandler` **ya existen** en `Shared.Application`. Control total. Muy didáctico, y el patrón es equivalente al que se usaría en Java/Spring (§11.2). | Mantener ~150 líneas. Sin *fan-out* de notificaciones "gratis" (también son ~30 líneas). |

**Recomendación:** **Opción E** (dispatcher propio + Scrutor) para este proyecto, con objetivo de aprendizaje y portafolio y la intención de replicarlo en Java. **Alternativa:** C (Mediator MIT) si se prefiere una librería. Si en el futuro se quiere *messaging* y outbox "de serie", evaluar D (Wolverine) en ese momento, no ahora.

Esqueleto de la opción E:

```csharp
// Shared.Application/Messaging
public interface ICommandHandler<in TCommand, TResponse> where TCommand : ICommand<TResponse> where TResponse : Result
{ Task<TResponse> Handle(TCommand command, CancellationToken ct); }

public interface IDispatcher
{
    Task<TResponse> Send<TResponse>(ICommand<TResponse> command, CancellationToken ct = default) where TResponse : Result;
    Task<Result<T>> Query<T>(IQuery<T> query, CancellationToken ct = default);
}

internal sealed class Dispatcher(IServiceProvider sp) : IDispatcher
{
    public Task<TResponse> Send<TResponse>(ICommand<TResponse> command, CancellationToken ct = default) where TResponse : Result
    {
        var handlerType = typeof(ICommandHandler<,>).MakeGenericType(command.GetType(), typeof(TResponse));
        dynamic handler = sp.GetRequiredService(handlerType);       // o un wrapper genérico cacheado sin dynamic
        return handler.Handle((dynamic)command, ct);
    }
    // Query<T> análogo
}

// Registro (Scrutor)
services.Scan(s => s.FromAssemblies(applicationAssemblies)
    .AddClasses(c => c.AssignableTo(typeof(ICommandHandler<,>)), publicOnly: false).AsImplementedInterfaces().WithScopedLifetime()
    .AddClasses(c => c.AssignableTo(typeof(IQueryHandler<,>)),   publicOnly: false).AsImplementedInterfaces().WithScopedLifetime()
    .AddClasses(c => c.AssignableTo(typeof(IDomainEventHandler<>)), publicOnly: false).AsImplementedInterfaces().WithScopedLifetime());
services.Decorate(typeof(ICommandHandler<,>), typeof(ValidationDecorator.CommandHandler<,>));
services.Decorate(typeof(ICommandHandler<,>), typeof(LoggingDecorator.CommandHandler<,>));   // el último registrado es el más externo
```

---

## 8. Estrategia de pruebas

### 8.1 Pirámide y proyectos

```text
backend/tests/
  CinemaBookingSystem.ArchitectureTests/                 (reglas de dependencia, convenciones de handlers)
  Modules/Movies/Movies.Domain.UnitTests/                (rápidos, sin I/O)
  Modules/Movies/Movies.Application.UnitTests/           (handlers con dobles; opcional)
  Modules/Movies/Movies.IntegrationTests/                (API + PostgreSQL real: Testcontainers)
  ... (uno por módulo)
  CinemaBookingSystem.EndToEndTests/                     (flujos cruzados: comprar entrada; pocos)
```

| Nivel | Qué cubre | Herramientas | Objetivo |
|---|---|---|---|
| Unitario de dominio | Invariantes, máquinas de estado, VOs, cálculo de precios, reglas de asientos | xUnit v3, **AwesomeAssertions** o **Shouldly**, Bogus | ~70 % de los tests; cobertura ≥ 90 % del dominio |
| Integración por *slice* | Endpoint → handler → BD real: **persiste** (BUG-002), el **SQL funciona** (BUG-003), **códigos HTTP** correctos (BUG-012) | `WebApplicationFactory<Program>`, **Testcontainers.PostgreSql**, **Respawn** para limpiar entre tests | 1 *happy path* + errores clave por comando o consulta |
| Arquitectura | Límites entre módulos y capas, convenciones | **NetArchTest.Rules** o **TngTech.ArchUnitNET** | Debe fallar el build si se viola una regla |
| Concurrencia | Doble venta de asientos, carreras de unicidad | Integración con `Task.WhenAll` de N peticiones simultáneas | Obligatorio para Reservations |
| Contrato | OpenAPI estable para el frontend | Snapshot del documento OpenAPI (Verify) o pruebas del cliente generado | Evita romper el frontend |
| E2E | Compra completa con pasarela simulada | Playwright desde el frontend + *stub* de pasarela | Pocos, en CI nocturno |

**Licencias** (verificadas en NuGet): **FluentAssertions ≥ 8 es comercial** (Xceed), así que conviene evitarla o quedarse en la 7.2.0 (Apache). **AwesomeAssertions 9.x** (fork Apache-2.0 con la misma API) o **Shouldly 4.3** (BSD) son alternativas libres. xUnit v3 (4.0.4), Testcontainers (4.17.0), Respawn (7.0.0) y NetArchTest (1.3.2) son libres.

### 8.2 Test unitario de dominio (ejemplo)

```csharp
public class MovieTests
{
    [Fact]
    public void Archived_movie_cannot_be_reactivated()
    {
        var movie = MovieFactory.Valid();
        movie.ChangeStatus(MovieStatus.Archived);

        var result = movie.ChangeStatus(MovieStatus.NowShowing);

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("Movie.Status.InvalidTransition");
    }
}
```

### 8.3 Test de integración (ejemplo que habría detectado BUG-001/002/003)

```csharp
public sealed class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly PostgreSqlContainer _db = new PostgreSqlBuilder().WithImage("postgres:17-alpine").Build();
    protected override void ConfigureWebHost(IWebHostBuilder b) =>
        b.UseSetting("ConnectionStrings:DefaultConnection", _db.GetConnectionString());
    public async ValueTask InitializeAsync() { await _db.StartAsync(); /* aplicar migraciones de todos los módulos */ }
    public new async ValueTask DisposeAsync() => await _db.DisposeAsync();
}

public class DeactivateGenreTests(ApiFactory api) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Deactivate_persists_and_is_visible_in_queries()
    {
        var client = api.CreateClient();
        var created = await client.PostAsJsonAsync("/api/v1/genres", new { name = "Drama" });
        var id = await created.Content.ReadFromJsonAsync<Guid>();

        var resp = await client.PostAsync($"/api/v1/genres/{id}/deactivate", null);
        resp.StatusCode.ShouldBe(HttpStatusCode.NoContent);

        var genre = await client.GetFromJsonAsync<GenreDto>($"/api/v1/genres/{id}");
        genre!.IsActive.ShouldBeFalse();                 // ← falla hoy por BUG-002
    }
}
```

`Program` necesita `public partial class Program;` al final de `Program.cs` para que `WebApplicationFactory<Program>` pueda usarlo.

### 8.4 Tests de arquitectura (ejemplo con NetArchTest)

```csharp
[Fact]
public void Domain_must_not_depend_on_infrastructure_or_frameworks() =>
    Types.InAssembly(typeof(Movie).Assembly).ShouldNot()
        .HaveDependencyOnAny("Microsoft.EntityFrameworkCore", "Dapper", "MediatR", "Microsoft.AspNetCore",
                             "CinemaBookingSystem.Modules.Movies.Infrastructure")
        .GetResult().IsSuccessful.ShouldBeTrue();

[Fact]
public void Modules_must_only_reference_other_modules_through_IntegrationEvents() =>
    Types.InAssembly(typeof(Movie).Assembly).ShouldNot()
        .HaveDependencyOnAny("CinemaBookingSystem.Modules.Showtimes.Domain", "CinemaBookingSystem.Modules.Reservations.Domain" /* ... */)
        .GetResult().IsSuccessful.ShouldBeTrue();

[Fact]
public void Every_handler_implements_the_handler_interface() =>       // habría detectado BUG-004
    Types.InAssembly(typeof(CreateMovieCommand).Assembly)
        .That().HaveNameEndingWith("Handler")
        .Should().ImplementInterface(typeof(ICommandHandler<,>)).Or().ImplementInterface(typeof(IQueryHandler<,>))
        .Or().ImplementInterface(typeof(IDomainEventHandler<>))
        .GetResult().IsSuccessful.ShouldBeTrue();
```

### 8.5 En CI

- `dotnet build -warnaserror` → `dotnet test` (unitarios y arquitectura en cada push; integración con Testcontainers en cada PR, ya que los *runners* `ubuntu-latest` de GitHub Actions traen Docker) → `dotnet ef migrations has-pending-model-changes` por cada DbContext → cobertura (coverlet + ReportGenerator) con un umbral **solo** para los proyectos de dominio.

---

## 9. Patrones técnicos para los módulos que faltan

> El código C# de esta sección es **ilustrativo** (API reales de .NET 10, pero sin compilar dentro del proyecto). El de §12.5 sí se compiló y ejecutó. Se usan los nombres de contexto del documento **01** (`Cinemas`, `Showtimes`, `Pricing`, **`Bookings`** = el actual `Reservations` ampliado, `Payments`, `Users`, `Notifications`). Las reglas `RN-*` y los parámetros `{...}` remiten a ese documento. Aquí se decide **cómo** implementarlas en .NET + PostgreSQL. El SQL de §9.1 y §9.2 se **ejecutó en PostgreSQL 16** durante la auditoría ([VERIFICADO]). Las tablas de §9.3 y §9.4 son de diseño: el outbox y el inbox se probaron a través del código de §12.5.

### 9.1 Concurrencia: que ninguna butaca se venda dos veces (RN-RES-002/003/004)

**Principio:** la **base de datos es la fuente de verdad** y la exclusión la garantiza una **restricción de unicidad**, no un *lock* en memoria ni Redis. Un `lock` de C# o un `SemaphoreSlim` solo protege un proceso: con dos réplicas de la API ya no sirve. Redis (Redlock) no da garantías de corrección ante pausas de GC o particiones de red, y añade una pieza más sin necesidad.

**Dueño del inventario:** el módulo **Bookings** (documento 01, §3.2). Así, *bloquear butacas* y *crear la reserva `Held`* ocurren en **un solo módulo y una sola transacción**. Si el inventario estuviera en `Showtimes`, haría falta una transacción entre módulos, que es justo lo que un monolito modular debe evitar.

**Variantes evaluadas (las tres funcionan; elegir una):**

| Variante | Cómo | Pros | Contras |
|---|---|---|---|
| **A. `seat_allocations` con PK `(showtime_id, seat_id)`** (la del doc. 01 §14) ✅ | Solo existen filas para butacas `Held`/`Sold`/`Blocked`; `Available` es implícito. Para bloquear: `DELETE` de los `Held` vencidos de esas butacas + `INSERT ... ON CONFLICT DO NOTHING RETURNING seat_id`. | No hay que pre-generar nada. Tabla pequeña. La expiración perezosa (RN-RES-004) es trivial. | El historial de cada butaca no queda en esta tabla (queda en `booking_lines` y en la auditoría). |
| B. Asignaciones con historial + **índice único parcial** `WHERE status IN (Held, Sold, Blocked)` | Igual que A, pero los `Held` vencidos o liberados se marcan `Expired`/`Released` en vez de borrarse. | Traza completa por butaca. | Más filas; hay que acordarse de "expirar" los vencidos antes de insertar (si no, siguen ocupando el índice). |
| C. Inventario **pre-generado** (`showtime_seats`, una fila por butaca y función) + `UPDATE` condicional | Al publicar la función se insertan N filas `Available`. Para bloquear: `UPDATE ... WHERE status = Available OR (status = Held AND held_until < now())`. | El mapa de butacas es un `SELECT` de una tabla. Expiración perezosa incluida en el `WHERE`. | Hay que generar y regenerar filas (cambios de layout). |

**Recomendación: variante A**, coherente con el modelo de datos del documento 01, con tres refinamientos técnicos que el esquema de 01 no detalla:

1. **`ON CONFLICT DO NOTHING RETURNING seat_id`** en lugar de dejar que salte la violación de PK. En PostgreSQL, un error **aborta la transacción entera**, y con `RETURNING` se sabe **qué** butacas se obtuvieron, para informar al cliente de cuáles están ocupadas (RN-RES-003). Si `obtenidas ≠ pedidas` → `ROLLBACK` y error `Booking.Seat.AlreadyTaken` con la lista.
2. **Serializar por función** con `pg_advisory_xact_lock(hashtextextended('showtime:' || id, 0))`. Evita *deadlocks* cuando dos clientes piden butacas solapadas en distinto orden, y permite evaluar reglas que miran a las butacas **vecinas** (butaca huérfana RN-RES-010, butacas dobles RN-RES-014) sobre un estado estable. El coste es despreciable: cada transacción de bloqueo dura unos pocos ms, lo que permite cientos de bloqueos por segundo **por función**, muy por encima de la demanda de una sala de 300 butacas. Además se insertan las butacas **ordenadas** (`ORDER BY seat_id`).
3. **Confirmar solo si el bloqueo sigue vigente y es de esa reserva:** `UPDATE ... SET status = 'Sold' WHERE booking_id = @id AND status = 'Held' AND held_until_utc > now()`. Si devuelve menos filas de las esperadas, entra la regla de pago tardío (RN-RES-019).

SQL verificado (variante A):

```sql
CREATE TABLE bookings.seat_allocations (
  showtime_id    uuid        NOT NULL,
  seat_id        uuid        NOT NULL,
  booking_id     uuid        NULL,
  status         text        NOT NULL CHECK (status IN ('Held','Sold','Blocked')),
  held_until_utc timestamptz NULL,
  CONSTRAINT pk_seat_allocations PRIMARY KEY (showtime_id, seat_id),
  CONSTRAINT ck_held_has_expiry CHECK ((status = 'Held') = (held_until_utc IS NOT NULL)));
CREATE INDEX ix_seat_allocations_held_until ON bookings.seat_allocations (held_until_utc) WHERE status = 'Held';

-- HoldSeats (una transacción, READ COMMITTED)
SELECT pg_advisory_xact_lock(hashtextextended('showtime:' || @showtime_id, 0));
DELETE FROM bookings.seat_allocations
 WHERE showtime_id = @showtime_id AND seat_id = ANY(@seat_ids)
   AND status = 'Held' AND held_until_utc < now();                      -- expiración perezosa (RN-RES-004)
INSERT INTO bookings.seat_allocations (showtime_id, seat_id, booking_id, status, held_until_utc)
SELECT @showtime_id, s, @booking_id, 'Held', @held_until
  FROM unnest(@seat_ids::uuid[]) AS s ORDER BY s
ON CONFLICT (showtime_id, seat_id) DO NOTHING
RETURNING seat_id;                                                      -- obtenidas; si faltan → ROLLBACK
```

Resultado de la prueba: la reserva A pidió las butacas {1,2} y obtuvo {1,2}. La reserva B pidió {2,3} y obtuvo solo {3}, así que la aplicación hace `ROLLBACK`. Cuando el bloqueo de A venció, C pidió {1,2} y las obtuvo **sin que hubiera pasado ningún proceso de limpieza**. C confirmó la venta con 2 filas, y el intento de confirmación tardía de A encontró **0 filas** (caso RN-RES-019).

Prueba de concurrencia real con dos sesiones simultáneas, repetida con las variantes A y C. La sesión 1 bloqueó {1,2} y mantuvo la transacción abierta 3 s. La sesión 2 pidió {2,3} 0,7 s después y **quedó esperando** (en A, por la entrada pendiente en el índice de la PK; en C, por el bloqueo de fila). Al confirmarse la sesión 1, la sesión 2 obtuvo **solo la butaca 3**: en A, `ON CONFLICT DO NOTHING` descartó la 2; en C, PostgreSQL re-evaluó el `WHERE`. En ninguna variante hubo doble asignación de la butaca 2, incluso **sin** *advisory lock*. El *advisory lock* se recomienda por los *deadlocks* y las reglas de vecindad, no por la unicidad.

Implementación en .NET (handler de `HoldSeats` en `Bookings.Application`, con el SQL detrás de un puerto de `Bookings.Infrastructure`):

```csharp
public async Task<Result<HoldSeatsResponse>> Handle(HoldSeatsCommand cmd, CancellationToken ct)
{
    var seatIds = cmd.SeatIds.Distinct().Order().ToArray();
    // RN-RES-001/007/008/012/015/017: reglas que no dependen de la concurrencia, ANTES de abrir la transacción
    var policyCheck = await _selectionPolicy.CheckAsync(cmd.ShowtimeId, seatIds, cmd.TicketTypes, ct);
    if (policyCheck.IsFailure) return policyCheck.Error;

    var strategy = _db.Database.CreateExecutionStrategy();          // obligatorio si se activa EnableRetryOnFailure
    return await strategy.ExecuteAsync(async () =>
    {
        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        var now = _clock.GetUtcNow();
        var booking = Booking.Hold(cmd.ShowtimeId, cmd.Customer, seatIds, now, _options.HoldTtl);   // agregado + evento de dominio
        var taken = await _inventory.TryHoldAsync(cmd.ShowtimeId, seatIds, booking.Id, booking.HoldExpiresAtUtc, ct); // SQL de arriba
        if (taken.Count != seatIds.Length)
        {
            await tx.RollbackAsync(ct);
            return BookingErrors.SeatsAlreadyTaken(seatIds.Except(taken));
        }
        _db.Bookings.Add(booking);
        await _db.SaveChangesAsync(ct);                              // el interceptor escribe el outbox en esta misma transacción
        await tx.CommitAsync(ct);
        return new HoldSeatsResponse(booking.Id, booking.HoldExpiresAtUtc);
    });
}
```

- `_inventory.TryHoldAsync` usa **Dapper sobre la misma conexión y transacción** (`_db.Database.GetDbConnection()` + `tx.GetDbTransaction()`). `INSERT ... RETURNING` no se puede componer con `SqlQuery<T>` de EF.
- **Concurrencia optimista** en los agregados (`Booking`, `Showtime`, `Payment`): `public uint Version { get; private set; }` + `builder.Property(b => b.Version).IsRowVersion()`, que Npgsql mapea a la columna de sistema **`xmin`** (sin migración de columna). Ante `DbUpdateConcurrencyException`: recargar y reintentar **una** vez, o devolver 409 (`Booking.ConcurrencyConflict`).
- **No solapes de funciones en una sala:** la restricción `EXCLUDE USING gist` de 01 §14 (requiere `CREATE EXTENSION btree_gist` en la migración). Capturar `PostgresException` con `SqlState == "23P01"` y traducirla a un error de dominio.
- Mapear `23505` (unicidad) → 409 y `40001`/`40P01` (serialización o *deadlock*) → reintento, en **un solo sitio** (Infrastructure), nunca en los handlers.
- **Alternativa al *advisory lock*:** una fila contador por función (`UPDATE bookings.showtime_inventory SET version = version + 1 WHERE showtime_id = @id RETURNING version`). Bloquea igual y además da una **versión monotónica** del mapa para el tiempo real (§9.5).

### 9.2 Expiración de bloqueos (RN-RES-004/005/006)

1. **Corrección sin depender de procesos:** un `Held` vencido **ya se considera libre** en el `DELETE` previo al `INSERT` (§9.1) y en la consulta del mapa de butacas (`status = 'Held' AND held_until_utc < now()` se pinta como disponible).
2. **Limpieza y notificación** con un `BackgroundService` (cada `{HoldSweepIntervalSeconds}`, 30 s por defecto). Marca las reservas `Held` vencidas como `Expired`, borra sus asignaciones y publica `BookingExpired` (outbox) y `SeatsReleased` (tiempo real). Con **`FOR UPDATE SKIP LOCKED`** varias réplicas pueden ejecutarlo a la vez sin pisarse:

```sql
-- [VERIFICADO] Liberó las 3 butacas vencidas; el plan usa el índice parcial ix_..._held_until
WITH expired AS (
  SELECT id FROM bookings.bookings
   WHERE status = 'Held' AND hold_expires_at_utc < now()
   ORDER BY hold_expires_at_utc
   LIMIT 200
   FOR UPDATE SKIP LOCKED)
UPDATE bookings.bookings b SET status = 'Expired' FROM expired e WHERE b.id = e.id RETURNING b.id;
-- y, para esas reservas: DELETE FROM bookings.seat_allocations WHERE booking_id = ANY(@ids) AND status = 'Held';
```

   Solo se expiran reservas `Held`. Las `PaymentPending` (01 §6.5) esperan el resultado del pago o la caducidad del intento (`{PaymentAttemptTtlMinutes}`); mientras tanto, sus butacas vencidas ya son libres por la expiración perezosa, y si el pago llega tarde se aplica RN-RES-019. El filtro `booking_id = ...` es esencial: si otra reserva ya re-adquirió la butaca (expiración perezosa), la fila le pertenece y no se toca. Si el proceso compite con la confirmación de un pago, decide la concurrencia optimista (`xmin`) de `Booking`: si el pago gana, la reserva se confirma; si gana la expiración, se aplica RN-RES-019.

```csharp
internal sealed class ExpireHoldsWorker(IServiceScopeFactory scopes, TimeProvider clock,
    IOptions<BookingOptions> options, ILogger<ExpireHoldsWorker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(options.Value.HoldSweepInterval, clock);   // TimeProvider → testeable
        while (await timer.WaitForNextTickAsync(ct))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<IDispatcher>().Send(new ExpireHoldsCommand(BatchSize: 200), ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log.LogError(ex, "Hold sweep failed");      // nunca dejar que una excepción mate el worker
            }
        }
    }
}
```

3. **Extensión al iniciar el pago** (RN-RES-006): es un método del agregado (`booking.ExtendForPayment(now, ext, salesCloseAt)`, una sola vez) que actualiza `held_until_utc` de sus asignaciones en la misma transacción.

**¿Hace falta un *scheduler*?** No para esto. Comparativa por si aparecen tareas con cron (conciliación diaria, reportes):

| Opción | Licencia | Cuándo |
|---|---|---|
| `BackgroundService` + `PeriodicTimer` | Framework | ✅ Barridos periódicos (bloqueos, outbox, idempotencia). Suficiente para el MVP. |
| Quartz.NET | Apache-2.0 | Tareas cron, *misfire handling*, *clustering* con *job store* en PostgreSQL. Conciliación y reportes (F2). |
| Hangfire | LGPL-3.0 (núcleo); Pro comercial | Panel web de trabajos y reintentos. Válido, pero más pesado. |
| Wolverine (mensajes programados) | MIT | Solo si se adopta Wolverine como bus/outbox (§7.3, opción D). |
| TickerQ | Comercial / *source-available* en sus versiones recientes (comprobar licencia antes de usar) | No recomendado. |

### 9.3 Outbox / Inbox (eventos de integración fiables)

**Problema que resuelve:** BUG-017. Guardar el cambio y publicar el evento deben ser **atómicos**. Con el outbox, el evento es una fila más en la **misma transacción**. Un proceso la publica después (entrega *at-least-once*) y el consumidor es idempotente (inbox).

**Tablas en cada esquema de módulo** (en 01 §14 aparecen como `outbox_messages` e `inbox_processed_events`):

```sql
CREATE TABLE <modulo>.outbox_messages (
  id               uuid        PRIMARY KEY,          -- = EventId (UUID v7: ordenable)
  type             text        NOT NULL,             -- nombre ESTABLE, no el nombre CLR: 'bookings.booking-confirmed.v1'
  content          jsonb       NOT NULL,
  occurred_on_utc  timestamptz NOT NULL,
  processed_on_utc timestamptz NULL,
  attempts         int         NOT NULL DEFAULT 0,
  error            text        NULL);
CREATE INDEX ix_outbox_pending ON <modulo>.outbox_messages (occurred_on_utc) WHERE processed_on_utc IS NULL;

CREATE TABLE <modulo>.inbox_message_consumers (      -- idempotencia: un mensaje × un consumidor = una vez
  message_id   uuid        NOT NULL,
  consumer     text        NOT NULL,
  processed_on_utc timestamptz NOT NULL,
  PRIMARY KEY (message_id, consumer));
```

**Flujo en el monolito:**

```mermaid
sequenceDiagram
    participant H as Handler (Bookings)
    participant DB as PostgreSQL (schema bookings)
    participant P as OutboxProcessor (Bookings)
    participant C as Consumer (Notifications)
    participant DBN as PostgreSQL (schema notifications)
    H->>DB: BEGIN · UPDATE bookings · INSERT outbox_messages · COMMIT
    loop cada 1–2 s (o LISTEN/NOTIFY)
        P->>DB: SELECT … WHERE processed_on_utc IS NULL ORDER BY occurred_on_utc LIMIT 50 FOR UPDATE SKIP LOCKED
        P->>C: IEventBus.Publish(BookingConfirmedV1) (en proceso)
        C->>DBN: BEGIN · INSERT inbox_message_consumers ON CONFLICT DO NOTHING · (si 1 fila) efecto · COMMIT
        P->>DB: UPDATE outbox_messages SET processed_on_utc = now()
    end
```

- **Eventos de dominio** (dentro del módulo): se despachan **antes** del *commit* en `SavingChangesAsync`, en la misma transacción. Un handler de dominio que necesite avisar a otros módulos **añade explícitamente** el evento de integración al outbox. Es más claro que traducir automáticamente cada evento de dominio.
- **Contrato:** los eventos de integración viven en `<Modulo>.IntegrationEvents` y son `record`s con primitivos, `EventId`, `OccurredOnUtc` y versión en el nombre (`...V1`). Nunca se cambian: se crea `V2`.
- **Orden:** con `SKIP LOCKED` y varias réplicas **no hay orden global garantizado**. Los consumidores deben comprobar el estado (por ejemplo, "si la reserva ya está `Cancelled`, ignorar `PaymentSucceeded` y reembolsar").
- **Fallos:** `attempts++` y `error`; a partir de N intentos, dejar de reintentar y alertar ("cola muerta" consultable). Limpiar los procesados con más de 7 días.
- **Escalado futuro:** `IEventBus` es la costura. Hoy entrega en proceso; mañana puede publicar en RabbitMQ o Kafka sin tocar los módulos.
- Código del interceptor y del procesador: **§12.5**.

**¿Librería o propio?** Una implementación propia son ≈300 líneas muy didácticas, y el patrón es el mismo que el *Event Publication Registry* de Spring Modulith (§11.2). **Wolverine** (MIT) lo da hecho, con EF Core + PostgreSQL. **MassTransit 9** es comercial (la v8 sigue siendo Apache-2.0, pero hay que comprobar su ventana de soporte). Recomendación: **propio**, salvo que se decida adoptar Wolverine como mediador (§7.3).

### 9.4 Pagos: idempotencia, máquina de estados, webhooks y conciliación

**a) `Idempotency-Key` en la API** (RN-RES-029, 01 §8.4). Es un filtro de endpoint reutilizable (`.AddEndpointFilter<IdempotencyFilter>()`) en `HoldSeats`, `StartCheckout`, `CancelBooking`, `CreatePayment` y `RequestRefund`:

```sql
CREATE TABLE <modulo>.idempotency_requests (
  scope           text        NOT NULL,   -- ruta + usuario/invitado: la misma clave de dos usuarios no colisiona
  key             text        NOT NULL,   -- valor de la cabecera (UUID generado por el cliente)
  request_hash    bytea       NOT NULL,   -- SHA-256 del cuerpo
  status          smallint    NOT NULL,   -- 0 = InProgress, 1 = Completed
  response_status int         NULL,
  response_body   jsonb       NULL,
  created_at_utc  timestamptz NOT NULL,
  expires_at_utc  timestamptz NOT NULL,   -- {IdempotencyRetentionHours}
  PRIMARY KEY (scope, key));
```

| Situación | Respuesta |
|---|---|
| Falta la cabecera en un endpoint que la exige | `400` (ProblemDetails `Idempotency.KeyMissing`) |
| `INSERT ... ON CONFLICT DO NOTHING` inserta | Ejecutar el comando y guardar el resultado (`Completed`). Ante un 5xx o una excepción, **borrar** la fila para permitir el reintento |
| Ya existe, mismo hash, `Completed` | Repetir el estado y el cuerpo guardados, más la cabecera `Idempotent-Replayed: true` |
| Ya existe, `InProgress` | `409` + `Retry-After: 1` |
| Ya existe, **otro hash** | `422` (`Idempotency.KeyReused`) |

La cabecera es una **capa de UX y reintentos**. La garantía real la dan las **invariantes en BD**: un solo pago en curso por reserva (índice parcial único de 01 §14), `idempotency_key UNIQUE` en `payments` y PK en `seat_allocations`. La misma clave se reenvía a la pasarela, porque la mayoría de los proveedores aceptan claves de idempotencia en la creación de cobros y reembolsos.

**b) Máquina de estados de `Payment`** (detalle en 01 §6.7): `Created → RequiresAction (3DS/redirección) → Processing → Succeeded | Failed | Cancelled | Expired`, y `Succeeded → (Partially)Refunded`. Las transiciones son métodos del agregado. Una transición ilegal devuelve un error de dominio y **nunca** se "arregla" con un `UPDATE` directo.

**c) Puerto de pasarela (ACL)** en `Payments.Application`, con adaptadores en `Payments.Infrastructure`:

```csharp
public interface IPaymentGateway
{
    string Provider { get; }
    Task<Result<GatewayPayment>> CreateAsync(CreatePaymentRequest request, string idempotencyKey, CancellationToken ct);
    Task<Result<GatewayPaymentStatus>> GetStatusAsync(string providerPaymentId, CancellationToken ct);   // fuente de verdad
    Task<Result<GatewayRefund>> RefundAsync(string providerPaymentId, Money amount, string idempotencyKey, CancellationToken ct);
    Result<GatewayWebhookEvent> ParseAndVerifyWebhook(string rawBody, IHeaderDictionary headers);
}
```

- **Primero un `FakePaymentGateway`** (desarrollo y tests) que simule éxito, fallo, 3DS y webhooks tardíos o duplicados. Permite terminar el flujo completo sin depender del proveedor real, que es la pregunta abierta Q-03 del documento 01.
- **Dinero:** VO `Money` (`decimal` + ISO-4217) mapeado como `ComplexProperty` (`numeric(12,2)` + `char(3)`). Nunca `double`. La pasarela suele trabajar en **unidades menores** (centavos): convertir solo en el adaptador.

**d) Webhooks:**

```csharp
group.MapPost("/webhooks/payments/{provider}", async (string provider, HttpRequest request,
        IPaymentGatewayResolver gateways, PaymentsDbContext db, CancellationToken ct) =>
{
    using var reader = new StreamReader(request.Body);
    var rawBody = await reader.ReadToEndAsync(ct);                  // la firma se calcula sobre el cuerpo CRUDO
    var gateway = gateways.Get(provider);
    var parsed = gateway.ParseAndVerifyWebhook(rawBody, request.Headers);   // HMAC + tolerancia de timestamp
    if (parsed.IsFailure) return Results.BadRequest();              // sin detalles: no ayudar a un atacante

    await db.Database.ExecuteSqlAsync($"""
        INSERT INTO payments.provider_webhook_events (provider, provider_event_id, type, payload, received_at_utc)
        VALUES ({provider}, {parsed.Value.EventId}, {parsed.Value.Type}, {rawBody}::jsonb, now())
        ON CONFLICT (provider, provider_event_id) DO NOTHING
        """, ct);                                                   // deduplicación = inbox
    return Results.Ok();                                            // responder en < 1 s; se procesa en segundo plano
}).AllowAnonymous().WithMetadata(new RequestSizeLimitAttribute(256 * 1024));
```

- **Verificación de firma:** usar el SDK oficial del proveedor cuando exista. Si es manual: `HMACSHA256.HashData(secret, bytes)` + **`CryptographicOperations.FixedTimeEquals`** (comparación en tiempo constante) + rechazar *timestamps* con más de 5 min de desfase (anti-*replay*).
- **El procesamiento no se fía del orden ni del contenido** del webhook: el *worker* llama a `GetStatusAsync` del proveedor y aplica la transición correspondiente. Así se toleran eventos desordenados, duplicados o perdidos.
- **Nunca** confirmar un pago por la redirección del navegador (`/checkout/success`), solo por webhook o consulta al proveedor.
- **Conciliación:** tarea periódica que consulta al proveedor los pagos `Processing` o `RequiresAction` con más de `{PaymentAttemptTtlMinutes}`. Una diaria (F2) cruza el informe de liquidación con `payments`.
- No registrar el *payload* completo en los logs (datos personales). PCI: con *checkout* alojado o *elements* del proveedor, **los datos de tarjeta nunca tocan el servidor**.

**e) Saga de compra** (orquestada en `Bookings`, un *process manager* simple):

```mermaid
sequenceDiagram
    actor U as Cliente
    participant B as Bookings
    participant P as Payments
    participant G as Pasarela
    participant N as Notifications
    U->>B: POST /bookings (HoldSeats, Idempotency-Key)
    B-->>U: 201 Held (expira en 8 min)
    U->>B: POST /bookings/{id}/checkout (Idempotency-Key)
    B->>B: ExtendForPayment (RN-RES-006)
    B->>P: IPaymentsApi.CreatePayment (síncrono, API pública del módulo)
    P->>G: CreatePayment (misma Idempotency-Key)
    G-->>P: client_secret / URL de redirección
    P-->>B: PaymentId + datos para el frontend
    B-->>U: 200 (el frontend completa 3DS con la pasarela)
    G->>P: Webhook payment.succeeded
    P->>P: verificar firma · inbox · GetStatus · Payment.Succeed · outbox PaymentSucceededV1
    P-->>B: PaymentSucceededV1 (outbox → inbox)
    alt bloqueo vigente
        B->>B: Held→Sold · emitir boletos · outbox BookingConfirmedV1
        B-->>N: BookingConfirmedV1 → correo con QR
    else bloqueo vencido y butacas ocupadas (RN-RES-019)
        B->>B: ConfirmationFailed · outbox BookingConfirmationFailedV1
        B-->>P: → reembolso automático del 100 %
    end
```

**f) Boletos/QR** (RN-TKT): el QR contiene un **token aleatorio de 128 bits** (o un JWS firmado si se quiere validar sin conexión, `{OfflineSyncWindowHours}`). En BD se guarda **solo su hash** (`token_hash UNIQUE`). El check-in es un `INSERT` con unicidad por `ticket_id`, así que el segundo intento falla de forma determinista.

### 9.5 Tiempo real del mapa de butacas

| | **SignalR** ✅ | SSE (`TypedResults.ServerSentEvents`, .NET 10) |
|---|---|---|
| Dirección | Bidireccional | Servidor → cliente |
| Grupos por función | Integrados (`Groups.AddToGroupAsync(conn, $"showtime:{id}")`) | A mano |
| Varias réplicas | *Backplane* de Redis (`Microsoft.AspNetCore.SignalR.StackExchangeRedis`) | A mano (Redis pub/sub o `LISTEN/NOTIFY` de PostgreSQL) |
| Cliente React | `@microsoft/signalr`, con reconexión propia: la que trae se rinde al cuarto intento (03 §4.5.7) | `EventSource` (no admite cabeceras de autenticación: el mapa es público, así que no importa) |
| Veredicto | Recomendado: ecosistema .NET + React estándar | Alternativa ligera válida si se quiere evitar dependencias |

**Protocolo:**
1. El cliente obtiene una **instantánea** con `GET /api/v1/showtimes/{id}/seat-map` → `{ version, seats: [{ seatId, status }] }` (con `ETag`).
2. Se suscribe al grupo `showtime:{id}` y recibe **deltas** `SeatsChanged { showtimeId, version, changes: [{ seatId, status }] }`.
3. Si `version ≠ local + 1` (se perdió un mensaje) o tras una reconexión, **vuelve a pedir la instantánea**.
4. El tiempo real es **informativo** (RN-RES-028): la verdad es la respuesta de `HoldSeats`.
5. Los deltas se emiten **después del commit** desde el `OutboxProcessor` (eventos internos `SeatsHeld`, `SeatsReleased`, `SeatsSold`) o con un `IHubContext` tras el commit (*best effort*: si se pierde uno, el paso 3 lo corrige). El barrido de §9.2 emite `SeatsReleased` para los bloqueos vencidos; sin él, el mapa seguiría pintándolos como ocupados hasta la siguiente instantánea.
6. Limitar conexiones por IP y no exponer nunca quién bloqueó una butaca.

### 9.6 Caché

| Dato | Estrategia | Vigencia | Invalidación |
|---|---|---|---|
| Catálogo (cartelera, detalle de película, géneros) | `HybridCache` + *output caching* en `GET` anónimos + `ETag` | 5–15 min | Etiqueta `movies` al recibir `MovieUpdated`/`MovieArchived` (`RemoveByTagAsync`/`EvictByTagAsync`) |
| Funciones por complejo y fecha operativa | `HybridCache` | 1–5 min | Etiqueta `showtimes:{cinemaId}:{businessDate}` con `ShowtimePublished`/`ShowtimeCancelled` |
| Layout de sala (por versión) | Caché larga: el layout versionado es **inmutable** | Horas o días | No hace falta: la versión va en la clave |
| Tarifario | `HybridCache` | 5 min | Etiqueta `pricing:{cinemaId}`. La **cotización** se recalcula siempre en `StartCheckout` y se congela en la reserva |
| **Disponibilidad de butacas** | **Sin caché** (como mucho una micro-caché de 1–2 s en el endpoint de instantánea) + tiempo real | — | — |
| Permisos del usuario | *Claims* del token; perfil y alcances 1–5 min | — | Evento `UserRolesChanged` |

- `HybridCache` (paquete `Microsoft.Extensions.Caching.Hybrid`) aporta L1 en memoria, L2 opcional (Redis) y **protección contra estampidas**. Con una sola réplica basta con L1; Redis entra cuando haya varias.
- El *output caching* es por instancia salvo que se configure su almacén en Redis.
- Cachear **DTOs de lectura**, nunca entidades de EF.

### 9.7 Autenticación y autorización (responde a Q-15 del documento 01)

| Opción | Licencia y coste | Pros | Contras |
|---|---|---|---|
| ASP.NET Core Identity + `MapIdentityApi` | Framework | Rápido, todo en .NET | Tokens propietarios (no OIDC estándar); 2FA, recuperación, social login y administración, a mano. No reutilizable desde Java o Nest. |
| **Keycloak** ✅ | Apache-2.0 (auto-alojado) | **OIDC/OAuth2 estándar**: sirve igual para .NET, Spring/Quarkus (`quarkus-oidc` lo levanta solo con Dev Services) o Nest. Registro, verificación de correo, 2FA (RN-USR-012), bloqueo por intentos (`{MaxFailedLogins}`), *social login*, consola de administración y temas en español | Un contenedor más que operar (con su propia BD). Curva de configuración (realm, clients, mappers) |
| OpenIddict | Apache-2.0 | Servidor OIDC dentro de .NET | Se construyen a mano la UI y los flujos; más código propio |
| SaaS (Auth0, Entra External ID, Cognito, Clerk) | Comercial (con capas gratuitas) | Cero operación | Coste por usuario activo, dependencia del proveedor, datos personales fuera |

**Recomendación: Keycloak** para un proyecto de aprendizaje y portafolio que quiere poder pasar a Java, y porque los roles con alcance por complejo de 01 (RN-USR-005/006) encajan con *groups* y *attributes* de Keycloak.

- **API (.NET):** `AddAuthentication().AddJwtBearer(o => { o.Authority = ".../realms/cinema"; o.Audience = "cinema-api"; o.MapInboundClaims = false; })`. Política *fallback* que exija usuario autenticado y `AllowAnonymous()` explícito en lo público (cartelera, mapa de butacas, webhooks, consulta de reserva de invitado con firma).
- **Frontend (React):** *Authorization Code* + **PKCE** (`oidc-client-ts`/`react-oidc-context`). Para producción, valorar el patrón **BFF** (cookies `HttpOnly`, tokens fuera del navegador), que es la recomendación vigente de OAuth para SPAs.
- **Autorización:** políticas por **permiso**, no por rol (`catalog.write`, `cinemas.manage`, `showtimes.publish`, `showtimes.cancel`, `pricing.manage`, `bookings.checkin`, `bookings.refund.override`...). El mapeo rol → permisos sigue la matriz RN-USR-007. **Alcance por complejo:** *resource-based authorization* (un `AuthorizationHandler<PermissionRequirement, ICinemaScopedResource>`), que comprueba que `cinemaId ∈ user.CinemaScopes`.
- **Módulo `Users`:** guarda el **perfil local** (`user_accounts.identity_id = sub` del token), consentimientos y alcances. Se crea la primera vez que se ve un `sub` (*JIT provisioning*) o vía eventos de administración de Keycloak.
- **Invitados** (RN-USR-001/003): sin cuenta. El acceso a su reserva se hace por `BookingCode` + correo, y las acciones, con **enlace firmado** (token HMAC con caducidad, guardado como hash).
- **Anti-abuso:** `AddRateLimiter` (*token bucket*) por usuario o IP en `HoldSeats`, `StartCheckout`, login y consulta de invitado (RN-RES-009).

### 9.8 Tiempo y zonas horarias (01 §8.1)

- **`TimeProvider`** inyectado (en .NET 8+ está en el framework; en tests, `FakeTimeProvider` de `Microsoft.Extensions.TimeProvider.Testing`). Prohibido `DateTime.Now`/`UtcNow` en Domain y Application (regla de arquitectura).
- **BD:** `timestamptz` para los instantes. Npgsql 6+ **rechaza** escribir un `DateTime` con `Kind` `Local` o `Unspecified` en `timestamptz`, así que se usa `DateTimeOffset` o `DateTime` UTC. `DateOnly` para `business_date` y `TimeOnly` para los horarios de apertura.
- **Funciones:** se guarda `starts_at_utc` + `starts_at_local` + `time_zone_id` (IANA, por ejemplo `America/Santo_Domingo`, `America/Mexico_City`, `Europe/Madrid`). La conversión se hace con `TimeZoneInfo.FindSystemTimeZoneById` (IANA funciona en Linux y en Windows con .NET 6+ e ICU). Para detectar horas inexistentes o ambiguas por el cambio de horario: `tz.IsInvalidTime(local)` / `tz.IsAmbiguousTime(local)` (o NodaTime, Apache-2.0, si se quiere un modelo más estricto).
- **Contenedores:** las imágenes *alpine* o *chiseled* necesitan datos `tzdata`/ICU. Verificar con un test de humo que `FindSystemTimeZoneById("America/Santo_Domingo")` funciona dentro de la imagen.

### 9.9 Observabilidad y operación

- **OpenTelemetry:** `OpenTelemetry.Extensions.Hosting` + instrumentación de ASP.NET Core, `HttpClient`, Npgsql (`Npgsql.OpenTelemetry`) y EF Core, con exportador **OTLP**. En desarrollo, al **Aspire Dashboard** (contenedor independiente, sin necesidad de adoptar Aspire) o a Seq, que también acepta OTLP. Serilog puede seguir para los logs (sink OTLP) o sustituirse por `ILogger` + OTLP.
- **Métricas de negocio** (`System.Diagnostics.Metrics.Meter("CinemaBookingSystem.Bookings")`): bloqueos creados y expirados, conversión de bloqueo a venta, latencia de `HoldSeats`, pagos por estado, antigüedad del mensaje más viejo del outbox (**alerta clave**) y webhooks rechazados.
- **Health checks:** `/health/live` (proceso vivo) y `/health/ready` (PostgreSQL, Keycloak alcanzable, retraso del outbox), con `AspNetCore.HealthChecks.NpgSql`.
- **Errores:** ProblemDetails con `traceId` (ya existe) y `code` estable del dominio (01 §8.6); el frontend traduce por `code`.
- **Auditoría** (RN-USR-008): tabla `audit_log` escrita por un interceptor de EF para las entidades marcadas con `[Audited]`, en la misma transacción, con el usuario de `ICurrentUser` (hoy no existe; se crea en §10, paso E7, junto con la autenticación).

---

## 10. Plan de estabilización (Sprint 0) paso a paso

**Regla de oro:** no se escribe ni una línea de `Cinemas`, `Showtimes`, `Bookings` ni `Payments` hasta cerrar E0–E11 (E0–E9 estabilizan lo existente; E10–E11 preparan los cimientos que esos módulos necesitan). Cada paso termina en **un PR pequeño** con su criterio de aceptación comprobable. El orden importa: cada paso deja la base lista para el siguiente.

```mermaid
flowchart LR
    E0[E0 Preparación] --> E1[E1 Build reproducible] --> E2[E2 .NET 10] --> E3[E3 Dispatcher + módulos]
    E3 --> E4[E4 Persistencia]
    E3 --> E6[E6 Pipeline de errores]
    E4 --> E5[E5 Lecturas Dapper]
    E5 --> E7[E7 Endpoints + auth]
    E6 --> E7
    E7 --> E8[E8 Tests + CI]
    E1 --> E9[E9 Contenedores]
    E8 --> E10[E10 Movies v2]
    E9 --> E10
    E10 --> E11[E11 Cimientos: outbox, idempotencia, plantilla de módulo]
```

Duración orientativa (una persona, a tiempo parcial): **E0–E9 ≈ 3 semanas**; **E10–E11 ≈ 2 semanas** más.

### E0 · Preparación (S)
- Crear `docs/adr/` con los primeros ADR (una página cada uno): **ADR-001** .NET 10 LTS · **ADR-002** dispatcher propio en lugar de MediatR · **ADR-003** Minimal APIs + `IEndpoint` · **ADR-004** contrato HTTP (DTO + ProblemDetails) · **ADR-005** Keycloak · **ADR-006** inventario de butacas (§9.1).
- Abrir un *issue* por hallazgo 🔴/🟠 de §5 (el ID del hallazgo en el título) y un tablero con estos pasos.
- **Aceptación:** ADR fusionados; tablero creado.

### E1 · Build reproducible (S) — cierra BUG-014, CFG-005, DX-002, DX-003 (parcial)
```bash
cd backend/src
# Renombrado en dos pasos (git no detecta cambios de solo mayúsculas en Windows/macOS)
git mv API Api.tmp && git mv Api.tmp Api
git mv Api/CinemaBookingSystem.API Api/CinemaBookingSystem.Api.tmp && git mv Api/CinemaBookingSystem.Api.tmp Api/CinemaBookingSystem.Api
git mv Api/CinemaBookingSystem.Api/CinemaBookingSystem.API.csproj Api/CinemaBookingSystem.Api/CinemaBookingSystem.Api.csproj
dotnet sln CinemaBookingSystem.sln migrate && git rm CinemaBookingSystem.sln   # genera .slnx
```
- Añadir `global.json`, `Directory.Build.props`, `Directory.Packages.props` (CPM) y `.editorconfig` (§12.3). Quitar `<TargetFramework>` y las versiones de cada `.csproj`.
- **Aceptación:** en Linux, `dotnet build CinemaBookingSystem.slnx -warnaserror` → 0 errores. [VERIFICADO en una copia: el renombrado + `dotnet sln migrate` genera el `.slnx` y compila con 0 warnings y 0 errores con la configuración actual. Al activar los analizadores aparecen 82 avisos, que se gestionan con el `.editorconfig` de §12.3.]

### E2 · .NET 10 LTS (S–M) — cierra CFG-006, CFG-008, ARQ-001, ARQ-002
- Seguir §7.2 al pie de la letra (combinación de paquetes verificada).
- **Aceptación:** compila con 0/0; `dotnet ef migrations has-pending-model-changes` → sin cambios; la API arranca.

### E3 · Dispatcher propio + registro de módulos (M) — cierra BUG-001, BUG-004 (registro), BUG-008, CFG-007, ARQ-003, ARQ-005, ARQ-006, DDD-006 (parte)
1. `IDomainEvent` sin MediatR (`Guid Id`, `DateTime OccurredOnUtc`) e `IDomainEventHandler<T>` propio.
2. `IDispatcher` + *decorators* de validación y log (esqueleto en §7.3), registrados con Scrutor.
3. `IModule` + `MoviesModule` (§4.6). Eliminar el proyecto `Modules.Movies`, los `Presentation` vacíos del host y los `Class1.cs`.
4. Hacer que los 4 query handlers implementen `IQueryHandler<,>`.
5. Registrar `TimeProvider.System` y crear el test de "todo handler está registrado" (§8.3).
6. Desinstalar MediatR y MediatR.Contracts.
- **Aceptación:** el test de arquitectura "ningún ensamblado referencia MediatR" pasa; el test "cada `ICommand`/`IQuery` tiene exactamente un handler resoluble" pasa; el arnés del escenario 1 ya **no** lanza `No service for type...`.

### E4 · Persistencia de escritura (M) — cierra BUG-002, BUG-006, BUG-011, DDD-010, SEC-005, ARQ-007, ARQ-008, PERF-001, PERF-002
1. Repositorios: **sin `AsNoTracking`** en los métodos que cargan agregados para comandos; `AsSplitQuery` en las cargas con varias colecciones.
2. `ExistsByNameAsync` traducible: columna `normalized_name` (mayúsculas + sin espacios extremos) + `UNIQUE`; se compara contra el valor normalizado. Lo mismo para título + año en `movies`.
3. `Version` → `xmin` en `Movie` y `Genre` (§9.1).
4. Una sola `NpgsqlDataSource`; `MigrationsHistoryTable(..., "movies")`.
5. **Nueva migración** `Stabilization01`: índices únicos, columnas normalizadas y su *backfill*. Como el historial cambia de esquema, en desarrollo se recrea la BD; documentarlo en el README.
- **Aceptación:** tests de integración de `DeactivateGenre`, `UpdateMovie` y `AddMovieCast` que **leen la BD** después del comando y ven el cambio; `CreateGenre` duplicado → `409`; dos `UpdateMovie` concurrentes → uno `409`.

### E5 · Lado de lectura (M) — cierra BUG-003, BUG-007, BUG-010, ARQ-009, ARQ-011, PERF-003/004/005
1. Reescribir las 8 consultas con el patrón de BUG-003 (comillas dobles, *snake_case*, `await using`, `CommandDefinition` con `CancellationToken`, `COUNT(*) OVER()`).
2. `PageRequest` (con límites, `pageSize ≤ 100`) + `PagedList<T>` y eliminar `PagedRequest`/`PagedResult` y las propiedades `new`.
3. Búsqueda con `ILIKE` + extensión `pg_trgm` (índice GIN) sobre el título normalizado.
- **Aceptación:** un test de integración por consulta sobre datos semilla; el test de fuga de conexiones (25 consultas con `MaxPoolSize=20`) pasa.

### E6 · Pipeline de errores (S) — cierra BUG-005, BUG-012, BUG-015, SEC-002, PERF-006
- `ValidationDecorator` que construya el fallo con `ResultFailureFactory` (sin *casts* inválidos); `LoggingDecorator` con `ElapsedMilliseconds` y sin desestructurar peticiones; `GlobalExceptionHandler` con el mapeo de §5 (`InvalidOperationException` → **500**).
- **Aceptación:** un comando inválido que devuelve `Result<Guid>` responde `400` con `errors` por campo; una excepción no controlada responde `500` con `traceId` y **sin** detalles internos.

### E7 · Primer *vertical slice* HTTP + seguridad mínima (M) — cierra BUG-009, ARQ-004, ARQ-010, CFG-004, CFG-009, SEC-001, SEC-004 (parcial)
1. Endpoints de **Genres** y **Movies** (Minimal APIs + `IEndpoint` + `TypedResults`) bajo `/api/v1`, con el contrato de §4.7.
2. `AddOpenApi()` + `MapOpenApi()` + **Scalar** (solo en desarrollo); `/health/live` y `/health/ready`; CORS con orígenes desde la configuración; archivo `Movies.http`.
3. **Autenticación:** Keycloak en compose (realm exportado en `deploy/keycloak/realm-cinema.json`), `AddJwtBearer`, política *fallback* autenticada, `AllowAnonymous` en las lecturas públicas, política `catalog.write` para las escrituras e `ICurrentUser` para auditoría (`CreatedBy`/`UpdatedBy`).
- **Aceptación:** `GET /api/v1/movies` → `200` anónimo; `POST /api/v1/movies` sin token → `401`, con un token sin permiso → `403` y con permiso → `201` + `Location`; el documento OpenAPI lista todos los endpoints con sus códigos de respuesta.

### E8 · Tests + CI (M) — cierra DX-001 (parcial), DX-004
- Proyectos `tests/*` de §8.1: unitarios de dominio de Movies, integración (Testcontainers + `WebApplicationFactory` + Respawn) que cubre los hallazgos BUG-001…012 como **tests de regresión**, y arquitectura (§4.3).
- GitHub Actions (§8.5): `build -warnaserror` → tests → `has-pending-model-changes` → cobertura.
- **Aceptación:** pipeline verde en el PR; **protección de rama** en `main` (PR obligatorio + CI verde).

### E9 · Contenedores y entorno local (M) — cierra BUG-013, CFG-001, CFG-002, CFG-003, SEC-003, DX-001
- `Dockerfile` *multi-stage* (o `dotnet publish /t:PublishContainer`), compose corregido (§12.4) con API, PostgreSQL 17, Keycloak y Seq o Aspire Dashboard, todos con *healthchecks*; `.env.example`; quitar credenciales de `appsettings.Development.json` (usar `dotnet user-secrets` o `.env`).
- README: requisitos, `docker compose up`, URLs (API, Scalar, Keycloak, logs), usuarios de prueba y cómo ejecutar los tests.
- **Aceptación:** con el repositorio recién clonado, `docker compose up -d` + `dotnet test` funcionan sin pasos manuales no documentados.

### E10 · Dominio Movies v2 (M) — cierra DDD-001…009, BUG-016, SEC-006
- Aplicar las brechas de 01 §12: máquina de estados (01 §6.1), `LocalReleaseDate`, clasificación por país, ISO de país e idioma, `MovieGenre` por Id, eliminar el `Delete` duplicado y `OccurredOnUtc`.
- **Aceptación:** tests de dominio que recorren **todas** las transiciones válidas e inválidas de 01 §6.1.

### E11 · Cimientos para los módulos nuevos (M–L) — cierra BUG-017, ARQ-012
- Outbox/inbox (§9.3, código en §12.5), `IEventBus` en proceso, proyecto `Movies.IntegrationEvents` con `MovieArchivedV1`/`MovieUpdatedV1`, `IdempotencyFilter` (§9.4.a), `TransactionDecorator` para comandos y una **plantilla de módulo** (`dotnet new` o carpeta modelo) con la estructura de §4.2.
- **Aceptación:** un test de integración que (1) archiva una película, (2) comprueba que hay una fila en `movies.outbox_messages` en la misma transacción y (3) comprueba que un consumidor de prueba la procesa **una sola vez** aunque se publique dos veces.

### Definición de "Hecho" (aplica a cada PR a partir de E8)
1. Compila con `-warnaserror`; tests unitarios, de integración y de arquitectura en verde en CI.
2. Cada comando nuevo tiene: validador, test unitario de la regla de dominio, test de integración de su endpoint (éxito + al menos un error) y su entrada en el archivo `.http`.
3. Las migraciones se generan en el mismo PR y `has-pending-model-changes` pasa.
4. Los endpoints declaran `Produces`/`ProducesProblem` y su autorización. El documento OpenAPI se revisa en el PR.
5. Los cambios de contrato (eventos de integración o API) son **aditivos** o se versionan (`V2`, `/api/v2`).
6. Se actualizan el README y, si se tomó una decisión, un ADR.

---

## 11. Notas de traspaso para otros roles

### 11.1 Para el plan de implementación: orden técnico de construcción

El orden lo dictan las **dependencias de datos y eventos** entre módulos, no la prioridad comercial. Se cruza con el alcance del MVP de 01 §11.1.

| Hito | Contenido | Depende de | Riesgo técnico principal | Verificación de salida |
|---|---|---|---|---|
| **H0** Sprint 0 | §10, E0–E11 | — | Subestimar la deuda | DoD de §10 |
| **H1** Catálogo y backoffice base | `Users` (perfil local, roles y alcance por complejo sobre Keycloak), `Cinemas` (complejos, salas, layouts versionados), Movies v2 publicado | H0 | Modelo de layout (cuadrícula, tipos de butaca) | El personal con alcance crea un complejo, una sala y un layout; el cliente anónimo ve el catálogo |
| **H2** Programación | `Showtimes` (restricción `EXCLUDE`, `BusinessDate`, ventana de venta, publicación y cancelación), réplicas locales de película y sala, evento `ShowtimePublishedV1` | H1 | Zonas horarias y cambio de horario (§9.8) | Tests de solape concurrente; cartelera por complejo y fecha |
| **H3** Tarifas | `Pricing` (tarifario, reglas, `PriceQuote` congelada) | H2 | Redondeo e impuestos (01 §8.2) | Tests de tabla con los ejemplos de 01 Anexo B |
| **H4** Inventario y bloqueo | `Bookings`: inventario desde `ShowtimePublishedV1`, `HoldSeats`, mapa de butacas + SignalR, barrido de expiración, `Idempotency-Key` | H2, H3 | **Doble venta** (§9.1) | **Prueba de carga**: N clientes compiten por las mismas butacas, con **0** asignaciones duplicadas (consulta de verificación en BD) |
| **H5** Pago | `Payments` con `FakePaymentGateway`, webhooks, saga de §9.4.e, pago tardío, reembolso automático | H4 | Casos límite de pago (01 §9) | Tests de la saga con webhooks duplicados, desordenados y tardíos |
| **H6** Boleto y puerta | Boletos con QR, check-in, `Notifications` (correo con QR; Mailpit en desarrollo) | H5 | Unicidad del check-in | Doble escaneo → el segundo falla |
| **H7** Cancelación por el cine + pasarela real | Cancelación masiva con reembolsos y adaptador del proveedor elegido (Q-03) | H5, H6 | Integración con el proveedor | Pruebas en el *sandbox* del proveedor |
| **MVP** | H1–H7 + frontend | — | — | Recorrido E2E de 01 §10.1 en verde |

- El **frontend** puede empezar en H1 (catálogo público y backoffice). Su pieza crítica (mapa de butacas) se integra en H4.
- **Prueba de carga** recomendada: **k6** (herramienta externa, AGPL-3.0; no se distribuye con el producto). Escenario: 200 usuarios virtuales contra 10 butacas de una función. Al final, `SELECT showtime_id, seat_id, count(*) FROM bookings.seat_allocations GROUP BY 1,2 HAVING count(*) > 1` debe devolver 0 filas, y la suma de reservas `Held`/`Confirmed` debe cuadrar con las asignaciones.

### 11.2 Equivalencias .NET ↔ Java (para el agente de migración)

| Concepto | Este proyecto (.NET 10) | Spring Boot 4.x | Quarkus 3.x |
|---|---|---|---|
| Plataforma LTS | .NET 10 | Java 25 LTS | Java 25 LTS |
| Monolito modular + verificación de límites | Proyectos por módulo + NetArchTest | **Spring Modulith** (`ApplicationModules.of(...).verify()`) + ArchUnit | Módulos Maven + ArchUnit |
| Endpoints | Minimal APIs + `IEndpoint` + `TypedResults` | `@RestController` o `RouterFunction` | Quarkus REST (`@Path`, JAX-RS) |
| Dispatcher de casos de uso + *decorators* | `IDispatcher` propio + Scrutor (§7.3) | Beans `@Service` por caso de uso + AOP/decoradores (o servicios de aplicación sin bus) | Beans CDI + `@Interceptor` |
| Validación de entrada | FluentValidation | Jakarta Bean Validation (Hibernate Validator) | Igual (`quarkus-hibernate-validator`) |
| `Result<T>`/`Error` | Clases propias | `sealed interface` + `record` + *pattern matching* (Java 21+) | Igual |
| ORM de escritura | EF Core 10 | Spring Data JPA (Hibernate) | Hibernate ORM (Panache opcional) |
| Concurrencia optimista | `xmin` + `IsRowVersion()` | `@Version` | `@Version` |
| Lecturas SQL | Dapper | `JdbcClient` o jOOQ | jOOQ o consultas nativas |
| Migraciones | EF Migrations | Flyway o Liquibase | Flyway o Liquibase (extensiones) |
| Errores HTTP | ProblemDetails (RFC 9457) | `ProblemDetail` nativo | `ExceptionMapper` propio con RFC 9457 |
| Outbox | Propio (§9.3, §12.5) | **Event Publication Registry** de Spring Modulith | Propio o Debezium Outbox |
| Tareas periódicas | `BackgroundService` + `PeriodicTimer` | `@Scheduled` (+ ShedLock con varias réplicas) | `quarkus-scheduler` |
| Tiempo real | SignalR | WebSocket/STOMP o SSE (`SseEmitter`) | WebSockets Next o SSE |
| Caché | HybridCache | Spring Cache + Caffeine/Redis | `quarkus-cache` / Redis |
| Autenticación | JwtBearer + Keycloak | Spring Security OAuth2 Resource Server + Keycloak | `quarkus-oidc` (Dev Services levanta Keycloak) |
| Reloj | `TimeProvider` | `java.time.Clock` | `java.time.Clock` |
| Logs y trazas | Serilog/ILogger + OpenTelemetry | SLF4J/Logback + Micrometer Tracing/OTel | JBoss Logging + `quarkus-opentelemetry` |
| Tests de integración | Testcontainers + `WebApplicationFactory` | Testcontainers + `@SpringBootTest` + `@ServiceConnection` | `@QuarkusTest` + Dev Services |

**Lo que es portable sin cambios, y conviene cuidar desde ya:**
1. **El esquema de BD** (esquemas por módulo, restricciones, SQL de §9). Generar y versionar en cada PR `dotnet ef migrations script --idempotent` por `DbContext` en `db/<modulo>/`, para que una versión Java pueda partir de ellos como *baseline* de Flyway.
2. **El contrato HTTP** (OpenAPI) y los **códigos de error** estables: el frontend React sirve igual contra cualquier backend que lo cumpla. Los **tests de contrato** (snapshot del OpenAPI y tests E2E de la API) serían la red de seguridad de un *port*.
3. Los **eventos de integración** como JSON con nombre estable (`bookings.booking-confirmed.v1`).

**Opinión técnica (para el agente de Java):** el valor acumulado está en el **diseño** (dominio, BD, contratos), que es portable. El código .NET es pequeño (~4,7 k líneas) y sus defectos son de cableado, no de concepto: el coste de estabilizarlo (§10) es menor que el de reescribirlo. Si el objetivo es **aprender Java**, encaja mejor un *port* paralelo del mismo contrato una vez estabilizado (H0 o H2), validado con los mismos tests de contrato, que una migración a mitad de camino.

### 11.3 Para DevOps

| Necesidad | Detalle |
|---|---|
| Imagen | *Multi-stage* (§12.4) o `dotnet publish /t:PublishContainer` (soporte de contenedores del SDK, sin `Dockerfile`). Base `mcr.microsoft.com/dotnet/aspnet:10.0` o `10.0-noble-chiseled-extra` (sin *shell*, no-root, **incluye ICU y tzdata**, necesarias para §9.8). Escucha en **8080** como usuario no root. |
| Configuración (variables) | `ASPNETCORE_ENVIRONMENT`, `ConnectionStrings__Database`, `Auth__Authority`, `Auth__Audience`, `Auth__MetadataAddress` (opcional, ver Keycloak), `Cors__AllowedOrigins__0..n`, `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_SERVICE_NAME`, `Payments__Provider`, `Payments__<Proveedor>__ApiKey` y `__WebhookSecret` (**secretos**), `Smtp__*`. |
| Sondas | `GET /health/live` (*liveness*) y `GET /health/ready` (*readiness*: PostgreSQL, Keycloak y retraso del outbox). |
| Migraciones | **Paso separado** del despliegue: `dotnet ef migrations bundle --context <X>DbContext -o efbundle-<x>` en CI y ejecución como *job* previo. Nunca al arrancar con varias réplicas. Usuario de BD de migración (DDL) distinto del de la aplicación (DML). |
| PostgreSQL 17 | Extensiones `btree_gist` (no solapes), `pg_trgm` (búsqueda), `citext` (correos). **Backups con PITR**: es un sistema que mueve dinero. |
| Keycloak | Con su propia BD (`keycloak`). Para que el emisor (`iss`) del token coincida dentro y fuera de Docker: `KC_HOSTNAME=<URL pública>` + `KC_HOSTNAME_BACKCHANNEL_DYNAMIC=true`, y en la API, `MetadataAddress` interno (`http://keycloak:8080/...`) con `ValidIssuer` público. Es el error más común al montar el entorno. |
| Redis | **Solo** con más de una réplica: *backplane* de SignalR y L2 de HybridCache. Con varias réplicas, SignalR exige **sesiones afines (*sticky*)** salvo que todos los clientes usen WebSockets con `skipNegotiation`. |
| Correo | Mailpit en desarrollo; SMTP o proveedor transaccional en producción. |
| Webhooks | URL HTTPS pública para el proveedor de pagos; en desarrollo, el túnel o la CLI que ofrezca el proveedor. `UseForwardedHeaders` detrás del *proxy*. |
| Observabilidad | Colector OTLP (Aspire Dashboard o Seq en desarrollo; Grafana/Tempo/Loki o un SaaS en producción). Alertas: antigüedad del outbox, tasa de 5xx, webhooks rechazados y latencia de `HoldSeats`. |
| CI/CD | GitHub Actions (§8.5, §12.6), imagen en GHCR, Dependabot o Renovate para NuGet, CodeQL, protección de rama. |
| Data Protection | Con cookies, BFF o *antiforgery* y varias réplicas: persistir las claves (BD o Redis). |

### 11.4 Para el frontend (React)

- **Cliente tipado** generado desde `/openapi/v1.json` (orval, `openapi-typescript` + `openapi-fetch` o Kiota). Regenerarlo en CI y fallar si hay *diff* sin *commit*.
- **Errores:** ProblemDetails con `status`, `title`, `code` estable (para traducir), `errors` por campo (validación) y `traceId` (para soporte).
- **Paginación:** `{ items, page, pageSize, totalCount }`.
- **Auth:** OIDC + PKCE contra Keycloak (`react-oidc-context`); permisos leídos de los *claims* para mostrar u ocultar UI. La autorización real está en la API.
- **`Idempotency-Key`:** generar un UUID por **intención** del usuario (al pulsar "Pagar") y **reutilizarlo** en los reintentos de esa intención.
- **Mapa de butacas:** protocolo de instantánea + deltas de §9.5. Cuenta atrás con `holdExpiresAtUtc` (corregir el desfase del reloj del cliente con la cabecera `Date` de la respuesta).
- **Horas:** siempre en la hora **local del complejo** (`startsAtLocal` + `timeZoneId`), no en la del navegador (RN-USR-014).
- **Dinero:** importe + moneda; formatear con `Intl.NumberFormat(locale, { style: 'currency', currency })`.
- **Pago:** componentes o *checkout* alojado del proveedor. Tras volver de la pasarela, **consultar** `GET /bookings/{id}` hasta `Confirmed`/`ConfirmationFailed`; nunca dar por pagada una reserva por la URL de retorno.

### 11.5 Decisiones pendientes que bloquean trabajo técnico (cruce con 01 §15)

| Pregunta | Bloquea | Mientras tanto |
|---|---|---|
| Q-01/Q-02 País, moneda e impuestos | `Money`, `TaxPolicy`, clasificación, zona horaria por defecto | Configurable por complejo; datos semilla de un país |
| Q-03 Pasarela | Adaptador real (H7) | `FakePaymentGateway` (H5) |
| Q-07 Taquilla en el MVP | Roles `BoxOfficeClerk`, TTL corto, pago en efectivo | Fuera del MVP (supuesto de 01) |
| Q-15 Identidad | `Users`, auth | **Respondida aquí:** Keycloak (ADR-005, §9.7) |
| Q-16 Multi-exhibidor | *Multi-tenancy* (filtros de consulta con nombre de EF 10, `tenant_id`) | Un solo exhibidor: **no** añadir `tenant_id` todavía |
| Q-20 App móvil o Wallet | Notificaciones *push*, pases | Web *responsive* + QR |

---

## 12. Apéndices

### 12.1 Reproducir las evidencias

```bash
# 0) PostgreSQL (en la auditoría se usó un PostgreSQL 16 local porque no había Docker; con Docker basta con esto)
docker run -d --name pg-audit -e POSTGRES_USER=cinema_user -e POSTGRES_PASSWORD=cinema_pass \
  -e POSTGRES_DB=cinema_db -p 55432:5432 postgres:17-alpine

# 1) Compilación: el .sln original falla en Linux (BUG-014)
cd backend/src && dotnet build CinemaBookingSystem.sln          # → MSB3202
cp -r ../../backend /tmp/audit && cd /tmp/audit/src
sed -i 's#Api\\CinemaBookingSystem.Api\\CinemaBookingSystem.Api.csproj#API\\CinemaBookingSystem.API\\CinemaBookingSystem.API.csproj#' CinemaBookingSystem.sln
dotnet build CinemaBookingSystem.sln --no-incremental             # → 0 Warning(s), 0 Error(s)

# 2) Paquetes
dotnet list "$PWD/CinemaBookingSystem.sln" package --vulnerable --include-transitive
dotnet list "$PWD/CinemaBookingSystem.sln" package --deprecated
dotnet list "$PWD/CinemaBookingSystem.sln" package --outdated

# 3) Compose (BUG-013)
docker compose -f docker-compose.yml config                      # → undefined volume seq-data

# 4) API sin endpoints (BUG-009)
ASPNETCORE_URLS=http://127.0.0.1:5099 dotnet run --project API/CinemaBookingSystem.API &
for p in / /api/movies /health /swagger /openapi/v1.json; do curl -s -o /dev/null -w "$p -> %{http_code}\n" http://127.0.0.1:5099$p; done
```

**Arnés** (aplicación de consola con referencias a `Modules.Movies` y `Shared.Infrastructure`; ~175 líneas). Lo esencial para reproducir BUG-001/002/005/006:

```csharp
var cfg = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> {
    ["ConnectionStrings:DefaultConnection"] = "Host=127.0.0.1;Port=55432;Database=cinema_db;Username=cinema_user;Password=cinema_pass"
}).Build();

// Escenario 1: registro IDÉNTICO a API/Program.cs
var s = new ServiceCollection().AddLogging(b => b.AddConsole()).AddSingleton<IConfiguration>(cfg);
s.AddSharedInfrastructure(cfg);
s.AddMediatR(c => c.RegisterServicesFromAssemblies(typeof(CinemaBookingSystem.Modules.Movies.AssemblyReference).Assembly));
s.AddMoviesModule(cfg);
var sp = s.BuildServiceProvider();
await MigrationService.ApplyMigrationsAsync<MovieDbContext>(sp);
using (var scope = sp.CreateScope())
    await scope.ServiceProvider.GetRequiredService<ISender>().Send(new CreateGenreCommand("Drama"));  // → No service for type IRequestHandler<...>

// Escenario 2: NUEVO ServiceCollection con el mismo registro, salvo MediatR y validadores → aparecen BUG-002/003/005/006/010/011
var s2 = new ServiceCollection().AddLogging(b => b.AddConsole()).AddSingleton<IConfiguration>(cfg);
s2.AddSharedInfrastructure(cfg);
s2.AddMoviesModule(cfg);
s2.AddMediatR(c => {
    c.RegisterServicesFromAssembly(typeof(CreateGenreCommand).Assembly);
    c.AddOpenBehavior(typeof(ValidationBehavior<,>));
});
s2.AddValidatorsFromAssembly(typeof(CreateGenreCommand).Assembly, includeInternalTypes: true);
// ... ejecutar comandos y después leer la BD con un DbContext nuevo para comprobar si persistieron
```

> Recomendación: convertir cada escenario del arnés en un **test de integración de regresión** (E8). Son la prueba de que cada hallazgo queda cerrado.

### 12.2 Mapa archivo → hallazgos (rutas relativas a `backend/src/`)

| Archivo | Hallazgos |
|---|---|
| `CinemaBookingSystem.sln` | BUG-014 |
| `docker-compose.yml`, `docker-compose.override.yml` | BUG-013, CFG-002, SEC-003 |
| `API/CinemaBookingSystem.API/Program.cs` | BUG-001 |
| `API/.../Extensions/ServiceExtensions.cs` | BUG-001, BUG-008 |
| `API/.../Extensions/AppExtensions.cs` | BUG-009 |
| `API/.../CinemaBookingSystem.API.csproj` | ARQ-006, DX-002 |
| `API/.../appsettings.json` | CFG-001, CFG-003 |
| `API/.../appsettings.Development.json` | SEC-003, CFG-003 |
| `API/.../Properties/launchSettings.json` | CFG-004 |
| `Shared/...Shared.Domain/Events/IDomainEvent.cs` | ARQ-003 |
| `Shared/...Shared.Domain/Events/DomainEventBase.cs` | DDD-006 |
| `Shared/...Shared.Domain/Abstractions/Entity.cs` | DDD-006, DDD-007 |
| `Shared/...Shared.Application/*.csproj` | ARQ-002, CFG-007, CFG-008 |
| `Shared/...Shared.Application/Behaviors/ValidationBehavior.cs` | BUG-005 |
| `Shared/...Shared.Application/Behaviors/LoggingBehavior.cs` | BUG-015, SEC-002, PERF-006 |
| `Shared/...Shared.Application/Common/PagedRequest.cs` | BUG-010 |
| `Shared/...Shared.Application/Abstractions/Data/IUnitOfWork.cs` | ARQ-005 |
| `Shared/...Shared.Application/Abstractions/Data/IDbConnectionFactory.cs` | ARQ-009 |
| `Shared/...Shared.Infrastructure/ServiceRegistration.cs` | ARQ-007 |
| `Shared/...Shared.Infrastructure/Data/Interceptors/DispatchDomainEventInterceptor.cs` | BUG-017 |
| `Shared/...Shared.Infrastructure/Data/Interceptors/AuditableEntityInterceptor.cs` | DX-003 |
| `Shared/...Shared.Infrastructure/Data/Services/MigrationService.cs` | ARQ-008 |
| `Shared/...Shared.Presentation.Http/*.csproj` | ARQ-001 |
| `Shared/...Shared.Presentation.Http/Middleware/GlobalExceptionHandler.cs` | BUG-012 |
| `Shared/...Shared.Presentation.Contracts/Models/*`, `ResultExtensions.cs` | ARQ-010 |
| `Modules/Movies/...Movies.Domain/Entities/Movie.cs` | BUG-016, DDD-001, DDD-002, DDD-006, DDD-009 |
| `Modules/Movies/...Movies.Domain/Events/*` | DDD-008 |
| `Modules/Movies/...Movies.Application/ServiceRegistration.cs` | BUG-008, DX-003 |
| `Modules/Movies/...Movies.Application/**/Queries/**/*QueryHandler.cs` (8) | BUG-003, BUG-007, PERF-003, PERF-004, PERF-005 |
| `GetMovieById`, `GetMovieDetails`, `GetMoviesComingSoon`, `SearchMovies` (*QueryHandler.cs) | BUG-004 |
| `GetAllGenresQuery.cs`, `GetAllMoviesQuery.cs`, `GetMoviesComingSoonQuery.cs`, `SearchMoviesQuery.cs` | BUG-010 |
| `.../Commands/UpdateMovie/UpdateMovieCommandHandler.cs` | BUG-011 |
| `.../Commands/CreateMovie/CreateMovieCommandHandler.cs` | DDD-004 |
| `Delete*CommandHandler.cs` | DDD-003 |
| Validadores (`*CommandValidator.cs`) | DDD-005 |
| `.../EventHandlers/*` | DDD-008, PERF-006 |
| `Modules/Movies/...Movies.Infrastructure/Data/Repositories/MovieRepository.cs` | BUG-002, PERF-001 |
| `Modules/Movies/...Movies.Infrastructure/Data/Repositories/GenreRepository.cs` | BUG-002, BUG-006 |
| `Modules/Movies/...Movies.Infrastructure/ServiceRegistration.cs` | ARQ-007 |
| `MovieConfiguration.cs`, `GenreConfiguration.cs`, migración `InitialCreate` | DDD-010, PERF-002 |
| `Modules/Movies/...Movies.Presentation/*.csproj` | ARQ-004, BUG-009 |
| `Modules/Movies/CinemaBookingSystem.Modules.Movies/Extensions/ModuleExtensions.cs` | BUG-009, ARQ-006 |
| `Modules/{Payments,Reservations,Showtimes,Users}/**/Class1.cs` | ARQ-006 |
| (ausentes) tests, CI, Dockerfile, README, auth, OpenAPI, *health checks* | DX-001, DX-004, SEC-001, SEC-004, CFG-009 |

### 12.3 `global.json`, `Directory.Build.props` y `Directory.Packages.props`

```json
// backend/src/global.json
{ "sdk": { "version": "10.0.100", "rollForward": "latestFeature" } }
```

```xml
<!-- backend/src/Directory.Build.props -->
<Project>
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <LangVersion>latest</LangVersion>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <AnalysisLevel>latest-recommended</AnalysisLevel>
    <EnforceCodeStyleInBuild>true</EnforceCodeStyleInBuild>
    <GenerateDocumentationFile>true</GenerateDocumentationFile>
    <NoWarn>$(NoWarn);CS1591</NoWarn>                     <!-- sin XML doc obligatorio -->
    <InvariantGlobalization>false</InvariantGlobalization>  <!-- zonas horarias y cultura es-* (§9.8) -->
  </PropertyGroup>
</Project>
```

```xml
<!-- backend/src/Directory.Packages.props (CPM). Versiones 10.x verificadas en NuGet el 2026-12-21 -->
<Project>
  <PropertyGroup>
    <ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>
    <CentralPackageTransitivePinningEnabled>true</CentralPackageTransitivePinningEnabled>
  </PropertyGroup>
  <ItemGroup Label="Persistencia">
    <PackageVersion Include="Microsoft.EntityFrameworkCore" Version="10.0.16" />
    <PackageVersion Include="Microsoft.EntityFrameworkCore.Relational" Version="10.0.16" />
    <PackageVersion Include="Microsoft.EntityFrameworkCore.Design" Version="10.0.16" />
    <PackageVersion Include="Npgsql.EntityFrameworkCore.PostgreSQL" Version="10.0.4" />
    <PackageVersion Include="EFCore.NamingConventions" Version="10.0.1" />
    <PackageVersion Include="Dapper" Version="2.1.100" />
  </ItemGroup>
  <ItemGroup Label="Aplicación y API">
    <PackageVersion Include="FluentValidation" Version="12.2.0" />
    <PackageVersion Include="FluentValidation.DependencyInjectionExtensions" Version="12.2.0" />
    <PackageVersion Include="Scrutor" Version="7.0.0" />
    <PackageVersion Include="Microsoft.AspNetCore.OpenApi" Version="10.0.16" />
    <PackageVersion Include="Scalar.AspNetCore" Version="3.6.0" />
    <PackageVersion Include="Microsoft.AspNetCore.Authentication.JwtBearer" Version="10.0.16" />
    <PackageVersion Include="Microsoft.Extensions.Caching.Hybrid" Version="10.11.1" />
    <PackageVersion Include="Microsoft.AspNetCore.SignalR.StackExchangeRedis" Version="10.0.16" />
    <PackageVersion Include="AspNetCore.HealthChecks.NpgSql" Version="9.0.0" />
  </ItemGroup>
  <ItemGroup Label="Observabilidad">
    <PackageVersion Include="Serilog.AspNetCore" Version="10.0.0" />
    <PackageVersion Include="Serilog.Sinks.Console" Version="6.1.2" />
    <PackageVersion Include="Serilog.Sinks.Seq" Version="9.2.0" />
    <PackageVersion Include="Serilog.Sinks.OpenTelemetry" Version="4.3.1" />
    <PackageVersion Include="OpenTelemetry.Extensions.Hosting" Version="1.22.0" />
    <PackageVersion Include="OpenTelemetry.Exporter.OpenTelemetryProtocol" Version="1.22.0" />
    <PackageVersion Include="OpenTelemetry.Instrumentation.AspNetCore" Version="1.22.0" />
    <PackageVersion Include="OpenTelemetry.Instrumentation.Http" Version="1.22.0" />
    <PackageVersion Include="Npgsql.OpenTelemetry" Version="10.0.4" />
  </ItemGroup>
  <ItemGroup Label="Tests">
    <PackageVersion Include="Microsoft.NET.Test.Sdk" Version="18.13.0" />
    <PackageVersion Include="xunit.v3" Version="4.0.4" />
    <PackageVersion Include="xunit.runner.visualstudio" Version="4.0.2" />
    <PackageVersion Include="AwesomeAssertions" Version="9.6.0" />
    <PackageVersion Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.16" />
    <PackageVersion Include="Microsoft.Extensions.TimeProvider.Testing" Version="10.11.1" />
    <PackageVersion Include="Testcontainers.PostgreSql" Version="4.17.0" />
    <PackageVersion Include="Respawn" Version="7.0.0" />
    <PackageVersion Include="NetArchTest.Rules" Version="1.3.2" />
    <PackageVersion Include="coverlet.collector" Version="10.1.1" />
  </ItemGroup>
</Project>
```

**Activar los analizadores sin bloquear E1** [VERIFICADO sobre la copia migrada a .NET 10]. Con `AnalysisLevel=latest-recommended`, el código actual da **82 warnings**: CA1716 ×21, CA1848 ×18, CA1873 ×15, CA1711 ×13, CA1000 ×9, CA1861 ×2, CA1309 ×2, CA1860 ×1, CA1725 ×1. Así que `TreatWarningsAsErrors` solo se activa junto con este `.editorconfig`. Los 2 **CA1309** apuntan exactamente a `GenreRepository.cs:29` y `:41`: **el analizador habría detectado BUG-006**.

```ini
# backend/src/.editorconfig (extracto)
root = true

[*.cs]
dotnet_diagnostic.CA1000.severity = none        # Result<T>.Success(...) estático en tipo genérico: patrón deliberado
dotnet_diagnostic.CA1711.severity = none        # sufijo "EventHandler" en los handlers de eventos
dotnet_diagnostic.CA1716.severity = none        # parámetro "error" (palabra reservada en VB; irrelevante aquí)
dotnet_diagnostic.CA1848.severity = suggestion  # migrar los logs a [LoggerMessage] (source generator) de forma gradual
dotnet_diagnostic.CA1873.severity = suggestion

[**/Migrations/*.cs]
generated_code = true                           # excluye los CA1861 de las migraciones generadas
```

Los 2 avisos restantes (CA1725 en `MovieActivatedEventHandler.cs:16` y CA1860 en `SearchMoviesQueryHandler.cs:68`) se corrigen en el propio E1, y CA1309 en E4.

> Existen ya paquetes 11.0.x (.NET 11, STS). **No mezclar mayores**: con `net10.0`, todos los paquetes `Microsoft.*` en 10.0.x. Solo la compilación con los paquetes de §7.2 está [VERIFICADA]; el resto de versiones son las últimas 10.x/estables publicadas en NuGet a la fecha y deben pasar por E2/E8.

### 12.4 `Dockerfile` y `docker-compose.yml` corregidos (base para E9 y DevOps)

```dockerfile
# backend/src/Dockerfile
# syntax=docker/dockerfile:1
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY . .
RUN --mount=type=cache,id=nuget,target=/root/.nuget/packages \
    dotnet publish Api/CinemaBookingSystem.Api/CinemaBookingSystem.Api.csproj -c Release -o /app /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled-extra AS final   # no-root, sin shell, con ICU y tzdata
WORKDIR /app
COPY --from=build /app .
EXPOSE 8080
ENTRYPOINT ["dotnet", "CinemaBookingSystem.Api.dll"]
```

```yaml
# backend/src/docker-compose.yml (sustituye a docker-compose.yml + override). Requiere .env (ver .env.example)
name: cinema
services:
  postgres:
    image: postgres:17-alpine
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    ports: ["5432:5432"]
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./deploy/postgres/init:/docker-entrypoint-initdb.d:ro    # 01-keycloak.sql: CREATE DATABASE keycloak;
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 5s
      timeout: 3s
      retries: 20

  keycloak:
    image: quay.io/keycloak/keycloak:26.4          # fijar la última versión estable vigente
    command: ["start-dev", "--import-realm"]
    environment:
      KC_DB: postgres
      KC_DB_URL: jdbc:postgresql://postgres:5432/keycloak
      KC_DB_USERNAME: ${POSTGRES_USER}
      KC_DB_PASSWORD: ${POSTGRES_PASSWORD}
      KC_BOOTSTRAP_ADMIN_USERNAME: ${KEYCLOAK_ADMIN}
      KC_BOOTSTRAP_ADMIN_PASSWORD: ${KEYCLOAK_ADMIN_PASSWORD}
      KC_HOSTNAME: http://localhost:8080             # emisor (iss) único dentro y fuera de Docker
      KC_HOSTNAME_BACKCHANNEL_DYNAMIC: "true"
      KC_HEALTH_ENABLED: "true"
    ports: ["8080:8080"]
    volumes: ["./deploy/keycloak:/opt/keycloak/data/import:ro"]   # realm-cinema.json
    depends_on: { postgres: { condition: service_healthy } }
    healthcheck:   # la imagen no trae curl
      test: ["CMD-SHELL", "exec 3<>/dev/tcp/127.0.0.1/9000 && printf 'GET /health/ready HTTP/1.1\\r\\nHost: localhost\\r\\nConnection: close\\r\\n\\r\\n' >&3 && grep -q '\"UP\"' <&3"]
      interval: 10s
      timeout: 5s
      retries: 30

  api:
    build: { context: ., dockerfile: Dockerfile }
    environment:
      ASPNETCORE_ENVIRONMENT: Development
      ConnectionStrings__Database: Host=postgres;Port=5432;Database=${POSTGRES_DB};Username=${POSTGRES_USER};Password=${POSTGRES_PASSWORD}
      Auth__Authority: http://localhost:8080/realms/cinema
      Auth__MetadataAddress: http://keycloak:8080/realms/cinema/.well-known/openid-configuration
      Auth__Audience: cinema-api
      Cors__AllowedOrigins__0: http://localhost:5173
      OTEL_EXPORTER_OTLP_ENDPOINT: http://aspire-dashboard:18889
      OTEL_SERVICE_NAME: cinema-api
      Smtp__Host: mailpit
      Smtp__Port: "1025"
    ports: ["5000:8080"]
    depends_on:
      postgres: { condition: service_healthy }
      keycloak: { condition: service_healthy }

  aspire-dashboard:                                  # trazas, métricas y logs OTLP (alternativa: Seq)
    image: mcr.microsoft.com/dotnet/aspire-dashboard:latest
    environment:
      DOTNET_DASHBOARD_UNSECURED_ALLOW_ANONYMOUS: "true"
    ports: ["18888:18888"]

  mailpit:
    image: axllent/mailpit:latest
    ports: ["8025:8025"]                             # UI; SMTP interno en 1025

volumes:
  postgres_data:
```

```dotenv
# backend/src/.env.example  (copiar a .env; .env ya está en .gitignore)
POSTGRES_USER=cinema_user
POSTGRES_PASSWORD=change-me
POSTGRES_DB=cinema_db
KEYCLOAK_ADMIN=admin
KEYCLOAK_ADMIN_PASSWORD=change-me
```

> [REVISIÓN] Este compose no se pudo ejecutar en el contenedor de auditoría (sin Docker). Antes de fusionarlo, validar con `docker compose config` y un `docker compose up` real (E9). Si se prefiere Seq: `datalust/seq` con `ACCEPT_EULA=Y` y la configuración de autenticación de primer arranque que indique la documentación de su versión (CFG-001).

### 12.5 Outbox: entidad, interceptor de eventos de dominio, procesador y consumidor idempotente

```csharp
// Shared.Application/Messaging
public interface IIntegrationEvent { Guid Id { get; } DateTime OccurredOnUtc { get; } }
public interface IIntegrationEventHandler<in T> where T : IIntegrationEvent { Task Handle(T @event, CancellationToken ct); }
public interface IEventBus { Task PublishAsync(IIntegrationEvent @event, CancellationToken ct); }

// Shared.Infrastructure/Outbox
public sealed class OutboxMessage
{
    public Guid Id { get; init; }
    public required string Type { get; init; }          // nombre estable registrado
    public required string Content { get; init; }       // jsonb
    public DateTime OccurredOnUtc { get; init; }
    public DateTime? ProcessedOnUtc { get; set; }
    public int Attempts { get; set; }
    public string? Error { get; set; }
}

public sealed class IntegrationEventTypeRegistry          // nombre estable ↔ tipo CLR (permite renombrar clases)
{
    private readonly Dictionary<string, Type> _byName = new();
    private readonly Dictionary<Type, string> _byType = new();
    public IntegrationEventTypeRegistry Register<T>(string name) where T : IIntegrationEvent
    { _byName.Add(name, typeof(T)); _byType.Add(typeof(T), name); return this; }
    public string NameOf(Type type) => _byType[type];
    public Type TypeOf(string name) => _byName[name];
}

public abstract class ModuleDbContext(DbContextOptions options, IntegrationEventTypeRegistry registry) : DbContext(options)
{
    public abstract string Schema { get; }
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();

    public void AddIntegrationEvent(IIntegrationEvent e) => OutboxMessages.Add(new OutboxMessage
    {
        Id = e.Id,
        Type = registry.NameOf(e.GetType()),
        Content = JsonSerializer.Serialize(e, e.GetType(), JsonSerializerOptions.Web),
        OccurredOnUtc = e.OccurredOnUtc,
    });

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.HasDefaultSchema(Schema);
        b.Entity<OutboxMessage>(o =>
        {
            o.ToTable("outbox_messages");
            o.Property(x => x.Content).HasColumnType("jsonb");
            o.HasIndex(x => x.OccurredOnUtc).HasFilter("processed_on_utc IS NULL");
        });
        // inbox_message_consumers: PK (message_id, consumer)
        base.OnModelCreating(b);
    }
}

// Eventos de dominio: ANTES del commit y en la misma transacción (corrige BUG-017)
public sealed class DomainEventsInterceptor(IDomainEventDispatcher dispatcher) : SaveChangesInterceptor
{
    public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData data, InterceptionResult<int> result, CancellationToken ct = default)
    {
        if (data.Context is null) return result;
        while (true)                                                  // un handler puede generar nuevos eventos
        {
            var aggregates = data.Context.ChangeTracker.Entries<IAggregateRoot>()
                .Select(e => e.Entity).Where(a => a.DomainEvents.Count > 0).ToList();
            if (aggregates.Count == 0) return result;
            var events = aggregates.SelectMany(a => a.DomainEvents).ToList();
            aggregates.ForEach(a => a.ClearDomainEvents());          // limpiar ANTES de despachar
            foreach (var e in events)
                await dispatcher.DispatchAsync(e, ct);                // los handlers pueden llamar a AddIntegrationEvent
        }
    }

    public override InterceptionResult<int> SavingChanges(DbContextEventData data, InterceptionResult<int> result) =>
        data.Context?.ChangeTracker.Entries<IAggregateRoot>().Any(e => e.Entity.DomainEvents.Count > 0) == true
            ? throw new InvalidOperationException("Hay eventos de dominio pendientes: usar SaveChangesAsync.")
            : result;
}

// Procesador: uno por módulo
internal sealed class OutboxProcessor<TContext>(IServiceScopeFactory scopes, IntegrationEventTypeRegistry registry,
    TimeProvider clock, ILogger<OutboxProcessor<TContext>> log) : BackgroundService where TContext : ModuleDbContext
{
    private const int BatchSize = 50, MaxAttempts = 10;

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(1), clock);
        while (await timer.WaitForNextTickAsync(ct))
        {
            try { while (await ProcessBatchAsync(ct) == BatchSize) { } }
            catch (Exception ex) when (ex is not OperationCanceledException)
            { log.LogError(ex, "Outbox of {Context} failed", typeof(TContext).Name); }
        }
    }

    private async Task<int> ProcessBatchAsync(CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TContext>();
        var bus = scope.ServiceProvider.GetRequiredService<IEventBus>();
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // Schema y constantes vienen del código, no del usuario. Se compone en una variable: el analizador EF1002
        // marca (warning → error con -warnaserror) las cadenas interpoladas pasadas directamente a FromSqlRaw.
        var sql = $"""
            SELECT * FROM "{db.Schema}".outbox_messages
             WHERE processed_on_utc IS NULL AND attempts < {MaxAttempts}
             ORDER BY occurred_on_utc
             LIMIT {BatchSize}
             FOR UPDATE SKIP LOCKED
            """;
        var batch = await db.OutboxMessages.FromSqlRaw(sql).ToListAsync(ct);

        foreach (var m in batch)
        {
            try
            {
                var e = (IIntegrationEvent)JsonSerializer.Deserialize(m.Content, registry.TypeOf(m.Type), JsonSerializerOptions.Web)!;
                await bus.PublishAsync(e, ct);
                m.ProcessedOnUtc = clock.GetUtcNow().UtcDateTime;
                m.Error = null;
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                m.Attempts++;
                var text = ex.ToString();
                m.Error = text.Length > 4000 ? text[..4000] : text;
                log.LogWarning(ex, "Outbox message {Id} ({Type}) failed, attempt {Attempt}", m.Id, m.Type, m.Attempts);
            }
        }
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return batch.Count;
    }
}

// Bus en proceso: un scope (y un DbContext) por consumidor; si uno falla, los demás siguen y se reintenta el mensaje
internal sealed class InProcessEventBus(IServiceScopeFactory scopes) : IEventBus
{
    public async Task PublishAsync(IIntegrationEvent e, CancellationToken ct)
    {
        var handlerType = typeof(IIntegrationEventHandler<>).MakeGenericType(e.GetType());
        int count;
        await using (var probe = scopes.CreateAsyncScope()) count = probe.ServiceProvider.GetServices(handlerType).Count();
        var errors = new List<Exception>();
        for (var i = 0; i < count; i++)
        {
            await using var scope = scopes.CreateAsyncScope();
            dynamic handler = scope.ServiceProvider.GetServices(handlerType).ElementAt(i)!;
            try { await handler.Handle((dynamic)e, ct); }
            catch (Exception ex) when (ex is not OperationCanceledException) { errors.Add(ex); }
        }
        if (errors.Count > 0) throw new AggregateException(errors);
    }
}

// Consumidor idempotente (inbox): el registro y el efecto, en la MISMA transacción del módulo consumidor.
// Se registra por módulo, decorando solo los handlers de ese módulo con su DbContext.
internal sealed class IdempotentHandler<TEvent, TContext>(IIntegrationEventHandler<TEvent> inner, TContext db)
    : IIntegrationEventHandler<TEvent> where TEvent : IIntegrationEvent where TContext : ModuleDbContext
{
    public async Task Handle(TEvent e, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // $$: la interpolación es {{...}} y {0}/{1} quedan como marcadores de parámetro de ExecuteSqlRawAsync
        var sql = $$"""INSERT INTO "{{db.Schema}}".inbox_message_consumers (message_id, consumer, processed_on_utc) VALUES ({0}, {1}, now()) ON CONFLICT DO NOTHING""";
        var inserted = await db.Database.ExecuteSqlRawAsync(sql, [e.Id, inner.GetType().FullName!], ct);
        if (inserted == 0) return;                                    // ya procesado: no repetir el efecto
        await inner.Handle(e, ct);                                    // usa el mismo DbContext (scoped)
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }
}
```

> [VERIFICADO] Este código, copiado tal cual del documento (más *stubs* de `IAggregateRoot`/`IDomainEventDispatcher`), **compila en .NET 10 con `TreatWarningsAsErrors` (0 warnings)**. Una prueba contra PostgreSQL con EF Core 10 + *snake_case* dio:
> ```text
> outbox pendientes tras SaveChanges: 1                          ← el evento de dominio generó la fila en la misma transacción
> índice parcial: CREATE INDEX ... (occurred_on_utc) WHERE (processed_on_utc IS NULL)
> procesado=True intentos=0 consumidor ejecutado=1 vez/veces     ← el procesador publicó y marcó
> tras reentrega duplicada: consumidor ejecutado=1 vez/veces; filas inbox=1   ← idempotencia del inbox
> SaveChanges síncrono con eventos: Hay eventos de dominio pendientes: usar SaveChangesAsync.
> ```
> Falta mapear `inbox_message_consumers` en el modelo (aquí se creó a mano), registrar el decorador por módulo y añadir la limpieza de procesados (E11). `dynamic` mantiene el código corto; se puede sustituir por un *wrapper* genérico cacheado si se busca rendimiento o compatibilidad con AOT.

### 12.6 CI mínima (GitHub Actions)

```yaml
# .github/workflows/backend-ci.yml
name: backend-ci
on:
  pull_request:
    paths: ["backend/**", ".github/workflows/backend-ci.yml"]
  push:
    branches: [main]
jobs:
  build-test:
    runs-on: ubuntu-latest
    defaults: { run: { working-directory: backend/src } }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-dotnet@v4
        with: { global-json-file: backend/src/global.json }
      - run: dotnet restore CinemaBookingSystem.slnx
      - run: dotnet build CinemaBookingSystem.slnx -c Release --no-restore -warnaserror
      - run: dotnet test CinemaBookingSystem.slnx -c Release --no-build --collect:"XPlat Code Coverage"   # Testcontainers usa el Docker del runner
      - run: dotnet tool install --global dotnet-ef --version 10.0.16
      - run: dotnet ef migrations has-pending-model-changes --project Modules/Movies/CinemaBookingSystem.Modules.Movies.Infrastructure --startup-project Api/CinemaBookingSystem.Api
```

> Revisar las versiones mayores de las *actions* vigentes al implementarlo. Un paso de `has-pending-model-changes` por cada `DbContext`.

---

*Fin del documento. Mantenerlo vivo: cada hallazgo cerrado se marca con el PR que lo cerró, y cada decisión nueva va a un ADR.*
