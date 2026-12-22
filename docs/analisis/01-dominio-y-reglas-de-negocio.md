# 01 · Dominio y reglas de negocio — Sistema de reservas de cine

> **Rol del autor:** analista de negocio / experto en dominio de exhibición cinematográfica.
> **Fecha del análisis:** 2026-12-21 · **Rama analizada:** `claude/zealous-ritchie-6vytdh` (commit `2b66f77`).
> **Alcance:** lectura completa del módulo `Movies` (Domain, Application, Infrastructure, migración) y de `Shared.Domain`; diseño del dominio completo listo para implementar.
> **Fuente de verdad:** este documento es la referencia de dominio para los demás documentos de `docs/analisis/` (implementación .NET, migración a Java, frontend React, DevOps). Si un documento técnico contradice una regla aquí descrita, prevalece este documento, salvo decisión explícita del dueño del producto.

## Cómo leer este documento

- **IDs de reglas:** `RN-<CTX>-NNN`. Los prefijos son `MOV` (catálogo), `VEN` (complejos y salas), `SHW` (programación de funciones), `PRC` (tarifas), `RES` (reservas e inventario de butacas), `TKT` (boletos y control de acceso), `PAY` (pagos y reembolsos), `USR` (usuarios, roles y privacidad), `NOT` (notificaciones), `RPT` (reportes) y `PRO` (promociones y fidelización).
- **Prioridad:** `MVP` es imprescindible para vender la primera entrada de forma segura. `F2` es la segunda fase: operación completa de un complejo. `F3` es la tercera: crecimiento comercial.
- **Dónde vive:** `Agregado:<Nombre>` es una invariante protegida por el agregado. `ServicioDominio:<Nombre>` es una regla que necesita varios agregados o consultas. `Política:<Nombre>` es una regla configurable o parametrizable. `BD` es una restricción de integridad en la base de datos, de defensa en profundidad. `App` es la orquestación en la capa de aplicación (handler o saga). `UI` es solo de presentación.
- **Referencias al código:** `ruta:línea`, relativas a `backend/src/Modules/Movies/` salvo que se indique otra cosa.
- Los **parámetros configurables** (sección 13) se citan entre llaves: `{HoldTtlMinutes}`.

---

## Índice

1. [Resumen ejecutivo](#1-resumen-ejecutivo)
2. [Estado actual del dominio (módulo Movies)](#2-estado-actual-del-dominio-módulo-movies)
3. [Mapa de contextos (bounded contexts)](#3-mapa-de-contextos-bounded-contexts)
4. [Lenguaje ubicuo (glosario ES/EN)](#4-lenguaje-ubicuo-glosario-esen)
5. [Modelo de dominio por contexto](#5-modelo-de-dominio-por-contexto)
6. [Máquinas de estado](#6-máquinas-de-estado)
7. [Catálogo de reglas de negocio](#7-catálogo-de-reglas-de-negocio)
8. [Políticas transversales](#8-políticas-transversales)
9. [Casos límite y escenarios de concurrencia](#9-casos-límite-y-escenarios-de-concurrencia)
10. [Historias de usuario y criterios de aceptación (Gherkin)](#10-historias-de-usuario-y-criterios-de-aceptación-gherkin)
11. [Alcance por fases: MVP, Fase 2, Fase 3](#11-alcance-por-fases-mvp-fase-2-fase-3)
12. [Análisis de brechas del módulo Movies](#12-análisis-de-brechas-del-módulo-movies)
13. [Parámetros configurables](#13-parámetros-configurables)
14. [Modelo de datos orientativo y restricciones de integridad](#14-modelo-de-datos-orientativo-y-restricciones-de-integridad)
15. [Preguntas abiertas para el dueño del producto](#15-preguntas-abiertas-para-el-dueño-del-producto)
- [Anexo A · Clasificación por edades por país](#anexo-a--clasificación-por-edades-por-país)
- [Anexo B · Ejemplo de cálculo de precio](#anexo-b--ejemplo-de-cálculo-de-precio)
- [Anexo C · Trazabilidad historias ↔ reglas](#anexo-c--trazabilidad-historias--reglas)

---

## 1. Resumen ejecutivo

1. **Solo existe el catálogo de películas.** `Movies` modela películas, géneros y reparto. Equivale a alrededor del 10 % del dominio y no es la parte que genera ingresos. El **núcleo del negocio** está sin implementar: inventario de butacas por función, bloqueo temporal, venta, pago, boleto y control de acceso. Los módulos `Showtimes`, `Reservations`, `Payments` y `Users` solo contienen `Class1.cs`.
2. **Falta un contexto imprescindible: Complejos y Salas (`Cinemas`/Venues).** No se pueden programar funciones sin salas ni vender butacas sin mapa de butacas. Debe crearse **antes** que `Showtimes`.
3. **Falta el contexto de Tarifas (`Pricing`).** El precio en un cine depende de la combinación de formato, tipo de butaca, tipo de boleto, día y franja horaria, canal e impuestos. Repartir esa lógica entre `Reservations` y `Payments` es un error clásico.
4. **El ciclo de vida de `Movie` es ambiguo.** `MovieStatus { Active, Inactive, ComingSoon, Archived }` (`…Domain/Enums/MovieStatus.cs`) mezcla tres cosas: la activación editorial, el estado de cartelera ("próximamente") y el archivo. Además, `ChangeStatus` permite cualquier transición (`…Domain/Entities/Movie.cs:202-213`). Se propone `Draft → Published → Archived`, y calcular "Próximamente" y "En cartelera" a partir de la fecha de estreno local y de las funciones programadas.
5. **El año de producción no sustituye a la fecha de estreno.** "Próximamente" se calcula como `Status = ComingSoon AND ReleaseYear >= año actual` (`…Application/Movies/Features/Queries/GetMoviesComingSoon/GetMoviesComingSoonQueryHandler.cs:28-29`). En Latinoamérica y España es habitual estrenar localmente películas producidas el año anterior, y esas películas desaparecerían de "Próximamente". Hace falta `LocalReleaseDate`.
6. **La clasificación por edades es solo MPAA (EE. UU.) y vale `G` por defecto** (`Movie.cs:53`). Supone un riesgo legal y reputacional, porque cada país tiene su sistema (México RTC, Colombia, España ICAA, Argentina INCAA…). Se propone el value object `Classification` (sistema, código, edad mínima, tipo de restricción) **sin valor por defecto**.
7. **Hay defectos que rompen reglas de negocio.** Se detallan en la sección 2.4:
   - Los repositorios cargan agregados con `AsNoTracking()`, así que **ningún cambio de estado posterior a la creación se persistiría**: activar, desactivar, editar, añadir género o añadir reparto.
   - La regla de título duplicado se calcula pero se ignora al editar.
   - Las lecturas usan SQL con sintaxis de SQL Server (`[...]`, `= 1`) contra PostgreSQL con nombres en snake_case, así que la cartelera no funcionaría.
   - El catálogo y la búsqueda públicos devuelven también películas inactivas.
8. **Reglas críticas del MVP** que deben vivir en el dominio **y** en la base de datos:
   - Ninguna función puede solaparse con otra en la misma sala (restricción `EXCLUDE` sobre rangos de tiempo).
   - Una butaca solo puede venderse una vez por función (unicidad `(showtime_id, seat_id)`).
   - El bloqueo temporal de butacas caduca, con `{HoldTtlMinutes}` = 8 por defecto.
   - El precio queda congelado al bloquear.
   - El pago es idempotente.
   - Cada QR se valida una sola vez.
9. **MVP recomendado:** un país y una moneda, varios complejos, venta online con tarjeta (pago síncrono), cliente invitado o registrado, validación en puerta y cancelación de funciones por el cine con reembolso automático. La venta en taquilla, la reprogramación asistida, los reportes para distribuidoras, las promociones, la fidelización y la dulcería quedan para F2 y F3.
10. **El país ya está decidido: República Dominicana**, en pesos (DOP) y con factura electrónica obligatoria ([08](08-republica-dominicana-y-erp.md)). Quedan preguntas abiertas en la sección 15, como el ITBIS de la entrada o la política de reembolsos. Mientras tanto se usan valores por defecto configurables.

---

## 2. Estado actual del dominio (módulo Movies)

### 2.1 Inventario del modelo implementado

| Elemento | Tipo | Archivo | Contenido relevante |
|---|---|---|---|
| `Movie` | Agregado raíz (`AggregateRoot<Guid>`) | `…Domain/Entities/Movie.cs` | `Title`, `Description`, `Duration`, `ReleaseYear`, `PosterUrl`, `TrailerUrl`, `AgeRating`, `Status`, `Language`, `Country`, colecciones `Genres` y `Cast` |
| `Genre` | Agregado raíz | `…Domain/Entities/Genre.cs` | `Name`, `IsActive` |
| `MovieGenre` | Entidad hija de `Movie` (tabla puente) | `…Domain/Entities/MovieGenre.cs` | `MovieId`, `GenreId`, navegaciones `Movie` y `Genre` |
| `MovieCast` | Entidad hija de `Movie` | `…Domain/Entities/MovieCast.cs` | `PersonName`, `Role`, `Order` |
| `MovieTitle` | Value object | `…Domain/ValueObjects/MovieTitle.cs` | `Value`, `NormalizedValue` (minúsculas, solo letras y dígitos) |
| `Duration` | Value object | `…Domain/ValueObjects/Duration.cs` | `TotalMinutes` (1..600) |
| `MovieLanguage` | Value object | `…Domain/ValueObjects/MovieLanguage.cs` | `Code` (2 o 3 caracteres), `Name` |
| `AgeRating` | Enum | `…Domain/Enums/AgeRating.cs` | `G, PG, PG13, R, NC17` (MPAA) |
| `MovieStatus` | Enum | `…Domain/Enums/MovieStatus.cs` | `Active, Inactive, ComingSoon, Archived` |
| `CastRole` | Enum | `…Domain/Enums/CastRole.cs` | `Actor, Director, Producer, Writer` |
| Eventos de dominio | 13 clases | `…Domain/Events/*.cs` | `MovieCreated`, `MovieUpdated`, `MovieActivated`, `MovieDeactivated`, `MovieStatusChanged`, `MovieGenreAdded`, `MovieGenreRemoved`, `MovieCastAdded`, `MovieCastRemoved`, `GenreCreated`, `GenreUpdated`, `GenreActivated`, `GenreDeactivated`. Sus handlers (`…Application/*/EventHandlers`) **solo escriben logs**; ningún evento se publica a otros módulos |
| Base compartida | `Entity<TId>`, `AggregateRoot<TId>`, `Result`, `Error` | `Shared/…Shared.Domain/**` | `CreatedAt` y `UpdatedAt` en UTC. Sin `CreatedBy`/`UpdatedBy`: hay un `TODO` en `Shared/…Shared.Infrastructure/Data/Interceptors/AuditableEntityInterceptor.cs` |

### 2.2 Reglas de negocio implementadas hoy

| ID | Regla implementada | Dónde (`ruta:línea`) |
|---|---|---|
| RI-01 | El título es obligatorio y tiene como máximo 200 caracteres. Se guarda recortado y con una forma normalizada (minúsculas, solo alfanuméricos) | `…Domain/ValueObjects/MovieTitle.cs:22-38` |
| RI-02 | La sinopsis es obligatoria, tiene como máximo 1000 caracteres y se recorta | `…Domain/Entities/Movie.cs:215-224` |
| RI-03 | La duración debe estar entre 1 y 600 minutos | `…Domain/ValueObjects/Duration.cs:16-29` |
| RI-04 | El año de estreno debe estar entre 1888 y el año actual + 5. Usa la hora **local** del servidor (`DateTime.Now`) | `…Domain/Entities/Movie.cs:226-237` (línea 228) |
| RI-05 | El país es texto libre obligatorio de 2 a 100 caracteres | `…Domain/Entities/Movie.cs:239-251` |
| RI-06 | El código de idioma tiene 2 o 3 caracteres y el nombre del idioma como máximo 50. No se valida contra ISO 639 | `…Domain/ValueObjects/MovieLanguage.cs:22-46` |
| RI-07 | La clasificación por defecto es `G` (apta para todo público) | `…Domain/Entities/Movie.cs:53` |
| RI-08 | Toda película nueva nace `Active` | `…Domain/Entities/Movie.cs:49` |
| RI-09 | Solo una película `Active` puede editarse (título, sinopsis, duración, póster y tráiler) | `…Domain/Entities/Movie.cs:93-97` |
| RI-10 | Para asignar un género, el género debe existir y estar activo, y no puede estar ya asignado | `…Domain/Entities/Movie.cs:116-136` |
| RI-11 | Solo puede quitarse un género que esté asignado | `…Domain/Entities/Movie.cs:138-149` |
| RI-12 | En el reparto, el nombre de la persona tiene de 2 a 100 caracteres y el orden debe ser ≥ 0. **No** se impiden duplicados ni se comprueba el estado de la película | `…Domain/Entities/MovieCast.cs:65-85`, `…Domain/Entities/Movie.cs:151-163` |
| RI-13 | No se puede desactivar una película que ya está `Inactive` (sí una `Archived` o `ComingSoon`) | `…Domain/Entities/Movie.cs:178-188` |
| RI-14 | No se puede activar una película ya `Active`. Sí se puede **activar una `Archived`** | `…Domain/Entities/Movie.cs:190-200` |
| RI-15 | `ChangeStatus` admite **cualquier transición**, sin reglas | `…Domain/Entities/Movie.cs:202-213` |
| RI-16 | No puede haber dos películas con el mismo título normalizado y el mismo año. Se comprueba al crear, pero al editar se calcula y se ignora | `…Application/Movies/Features/Commands/CreateMovie/CreateMovieCommandHandler.cs:39-46`, `…/UpdateMovie/UpdateMovieCommandHandler.cs:35-40` |
| RI-17 | "Eliminar película" equivale a desactivarla (borrado lógico) y falla si ya estaba inactiva | `…Application/Movies/Features/Commands/DeleteMovie/DeleteMovieCommandHandler.cs:26` |
| RI-18 | El nombre de género tiene de 2 a 50 caracteres (`Genre.cs:10-11`) y debe ser único. La aplicación intenta compararlo sin distinguir mayúsculas, pero el índice de base de datos sí las distingue | `…Domain/Entities/Genre.cs:80-92`, `…Application/Genres/Features/Commands/CreateGenre/CreateGenreCommandHandler.cs:23`, `…Infrastructure/Data/Repositories/GenreRepository.cs:29,41`, `…Infrastructure/Data/Configurations/GenreConfiguration.cs:26-28` |
| RI-19 | Un género inactivo no se puede renombrar | `…Domain/Entities/Genre.cs:40-41` |
| RI-20 | "Eliminar género" equivale a desactivarlo. Desactivarlo **no** afecta a las películas que ya lo tienen | `…Application/Genres/Features/Commands/DeleteGenre/DeleteGenreCommandHandler.cs:26` |
| RI-21 | Las URL de póster y tráiler deben ser absolutas `http`/`https` y tener como máximo 500 caracteres en BD | `…Application/Movies/Features/Commands/CreateMovie/CreateMovieCommandValidator.cs:44-70`, `…Infrastructure/Data/Configurations/MovieConfiguration.cs:40-44` |
| RI-22 | Al crear una película, todos los `GenreIds` deben existir | `…Application/Movies/Features/Commands/CreateMovie/CreateMovieCommandHandler.cs:77-82` |
| RI-23 | "Próximamente" = `Status = ComingSoon` y `ReleaseYear ≥ año actual (UTC)` | `…Application/Movies/Features/Queries/GetMoviesComingSoon/GetMoviesComingSoonQueryHandler.cs:23-29` |
| RI-24 | La paginación admite tamaños de página de 1 a 100 (10 por defecto) | `Shared/…Shared.Application/Common/PagedRequest.cs` |
| RI-25 | Borrar físicamente una película borra en cascada su reparto y sus géneros. Borrar un género borra en cascada sus asignaciones | `…Infrastructure/Data/Configurations/MovieConfiguration.cs:75-83`, `…/MovieGenreConfiguration.cs:25-33` |


### 2.3 Evaluación de negocio de las reglas actuales

| Tema | Veredicto | Análisis con ojo de negocio |
|---|---|---|
| Título obligatorio y normalizado (RI-01) | ✅ Correcto, ⚠️ incompleto | La normalización sirve para detectar duplicados ("Avengers: Endgame" = "Avengers Endgame"). Pero en un cine el **título local** (el que se comercializa, p. ej. "Intensa-Mente") suele diferir del **original** ("Inside Out"). Se necesitan `LocalTitle` y `OriginalTitle`. La normalización conserva los acentos (`char.IsLetterOrDigit`), así que "Pokémon" ≠ "Pokemon"; conviene quitar diacríticos. |
| Unicidad por título + año (RI-16) | ✅ Idea correcta, ❌ implementación incompleta | Hay remakes con el mismo título en años distintos ("It" 1990/2017), así que el año sirve para desambiguar. Pero la comprobación falta al editar y no hay índice único en BD (`MovieConfiguration.cs:85-92` solo crea índices no únicos), así que dos peticiones simultáneas pueden crear duplicados. |
| Sinopsis ≤ 1000 (RI-02) | ✅ | Es razonable. Es frecuente necesitar además una **sinopsis corta** para tarjetas de cartelera (F2). |
| Duración 1..600 (RI-03) | ✅ con matiz | La duración es **el dato más crítico para programar**: determina el fin de la función y la ocupación de la sala. Hoy se puede editar libremente (`Movie.cs:93-114`) aunque existan funciones programadas, lo que puede generar solapamientos silenciosos. Debe publicar un evento `MovieRuntimeChanged` para que Programación revalide. Un mínimo de 1 minuto es poco realista para una función comercial (los cortos se programan como complemento); se propone un mínimo configurable `{MinFeatureRuntimeMinutes}` = 40 solo para **programar**, no para catalogar. |
| Año de estreno (RI-04, RI-23) | ❌ Incorrecto para cine | El año de producción sirve para identificar la obra, pero **la cartelera depende de la fecha de estreno local** (y la venta anticipada, del inicio de la preventa). Usar `ReleaseYear` para "Próximamente" excluye estrenos locales tardíos y no permite ordenar por fecha. Además, `DateTime.Now` en `Movie.cs:228` depende de la zona horaria del servidor. |
| País texto libre (RI-05) | ⚠️ Ambiguo | Debe ser un código ISO 3166-1 alfa-2 y admitir **varios países** (las coproducciones son habituales). En algunos países influye en cuotas de pantalla para cine nacional (F3, reportes). |
| Idioma (RI-06) | ⚠️ Mal ubicado | El idioma original pertenece a la obra, pero lo que el cliente compra es la **versión de la función**: doblada (DOB), subtitulada (SUB/VOSE) u original. Ese dato es de `Showtime` (o de las copias disponibles), no de `Movie`. Falta validar el código contra ISO 639. |
| Clasificación MPAA con valor `G` por defecto (RI-07) | ❌ Riesgo legal | Cada país tiene su sistema y su grado de obligatoriedad (algunos son orientativos, otros prohíben la entrada). Si no se informa la clasificación, la película queda como apta para todo público. Debe ser **obligatoria para publicar**, sin valor por defecto, y estar ligada al país del complejo (Anexo A). |
| Estado inicial `Active` (RI-08) | ❌ | Una película recién dada de alta en el backoffice no debería verse en la cartelera pública hasta completar póster, clasificación y sinopsis. Debe nacer en `Draft`. |
| Solo se edita si está `Active` (RI-09) | ❌ | Con el enum actual, una película `ComingSoon`, que es justo cuando más se edita (póster definitivo, tráiler), **no puede editarse**. |
| Género activo para asignar (RI-10, RI-20) | ✅ / ⚠️ | Asignar solo géneros activos es correcto. Falta definir qué pasa con las películas que ya tienen un género que se desactiva: se recomienda conservar la asignación (es histórica) y ocultar el género en los filtros públicos. |
| Reparto (RI-12) | ⚠️ | Faltan el nombre del **personaje** (para actores) y la unicidad `(persona, rol)`. El orden de créditos no es único. Es un aspecto secundario para la venta: prioridad F2. |
| Activar y desactivar (RI-13, RI-14, RI-15) | ❌ | Hay tres vías de cambio de estado con semánticas solapadas: `Activate`, `Deactivate` y `ChangeStatus`. `ChangeStatus` no comprueba transiciones y emite un evento distinto (`MovieStatusChanged`) al de `Activate`/`Deactivate`, así que los consumidores tendrían que escuchar ambos. Archivar una película con **funciones futuras con boletos vendidos** no se impide ni se coordina. |
| Borrar = desactivar (RI-17, RI-20) | ✅ intención / ⚠️ semántica | El borrado lógico es correcto en un dominio con historial de ventas. Pero "eliminar" una película ya inactiva devuelve un error de conflicto. El borrado físico solo debería permitirse para borradores que nunca se programaron. |
| URL de póster y tráiler (RI-21) | ✅ | Bien. Para publicar se recomienda que el póster sea obligatorio. |
| Catálogo y búsqueda públicos | ❌ | `GetAllMoviesQueryHandler` y `SearchMoviesQueryHandler` no filtran por estado: el público vería películas inactivas o archivadas. Hacen falta consultas separadas para el **backoffice** (todo) y la **cartelera pública** (publicadas, con funciones o con estreno próximo). La búsqueda usa `LIKE`, que en PostgreSQL distingue mayúsculas y acentos; en español hace falta `ILIKE` + `unaccent` o búsqueda de texto completo. |
| Eventos de dominio | ⚠️ | Existen, pero solo se registran en logs. Ninguno es un **evento de integración**, así que hoy Programación no podría reaccionar a una película archivada ni a un cambio de duración. |
| Auditoría | ⚠️ | No se registra quién hizo cada cambio (`CreatedBy`/`UpdatedBy` en `TODO`). En un cine es obligatorio poder auditar quién cambió precios, canceló funciones o anuló boletos. |

### 2.4 Defectos con impacto directo en reglas de negocio

> La auditoría técnica completa corresponde a otro documento. Aquí solo se listan los defectos que **impiden que una regla de negocio se cumpla**.

| ID | Defecto | Evidencia | Impacto en el negocio |
|---|---|---|---|
| D-01 | Los agregados se cargan sin seguimiento de cambios y luego se modifican y se llama a `SaveChangesAsync` | `…Infrastructure/Data/Repositories/MovieRepository.cs:50,60`, `GenreRepository.cs:48` + handlers como `ActivateMovieCommandHandler` | Activar, desactivar, editar, añadir o quitar géneros y reparto **no se persiste**: la operación "tiene éxito" pero no cambia nada. Todas las reglas RI-09 a RI-15 quedan sin efecto real. |
| D-02 | Comprobación de duplicado ignorada al editar | `…/UpdateMovie/UpdateMovieCommandHandler.cs:35-40` (`exists` nunca se usa) | Se puede renombrar una película para que duplique otra. |
| D-03 | No hay índice único para (título normalizado, año) | `…Infrastructure/Data/Configurations/MovieConfiguration.cs:85-92` | Dos altas simultáneas pueden crear duplicados. |
| D-04 | La comparación de nombres de género no es traducible a SQL y el índice distingue mayúsculas | `GenreRepository.cs:29,41`; `GenreConfiguration.cs:26-28` | La regla "género único sin distinguir mayúsculas" fallará en ejecución o no se cumplirá ("Drama" y "drama"). |
| D-05 | Las lecturas Dapper usan la sintaxis de SQL Server (`[movies].[Movies]`, `IsActive = 1`, `[m].[DurationFormatted]`) contra PostgreSQL, cuyas tablas y columnas están en snake_case | p. ej. `…/GetAllMovies/GetAllMoviesQueryHandler.cs:29-53`; migración `…Infrastructure/Data/Migrations/20250918155905_InitialCreate.cs` | La cartelera, el detalle, la búsqueda, "Próximamente" y los géneros **no funcionarían**. |
| D-06 | Cuatro handlers de consulta no implementan `IQueryHandler` | `GetMovieByIdQueryHandler`, `GetMovieDetailsQueryHandler`, `GetMoviesComingSoonQueryHandler`, `SearchMoviesQueryHandler` | Esas consultas no estarían registradas: no habría detalle de película, búsqueda ni "Próximamente". |
| D-07 | `RemoveGenre` lee `movieGenre.Genre.Name` | `…Domain/Entities/Movie.cs:146` | Si no se carga la navegación se produce un error al quitar un género. Hay que guardar el nombre en el evento sin depender de la navegación. |
| D-08 | El validador dice "al menos 3 caracteres" pero valida 2 | `…/CreateGenre/CreateGenreCommandValidator.cs:12-13` | Mensaje confuso para el operador del backoffice. |
| D-09 | `GenreIds` duplicados en la petición devuelven "género no encontrado" | `…/CreateMovie/CreateMovieCommandHandler.cs:81` | Error engañoso. Debe deduplicarse o rechazarse con un mensaje correcto. |
| D-10 | Al crear con póster se llama a `UpdateInformation` | `…/CreateMovie/CreateMovieCommandHandler.cs:64-75` | Se emiten `MovieCreated` y `MovieUpdated` en el mismo alta. Si el alta naciera en otro estado distinto de `Active`, fallaría (RI-09). |

---

## 3. Mapa de contextos (bounded contexts)

### 3.1 Subdominios

| Subdominio | Tipo | Por qué | Contextos |
|---|---|---|---|
| Venta de entradas (inventario de butacas por función, bloqueo, confirmación, boleto) | **Core** | Es donde se gana o se pierde dinero y confianza: sin doble venta, sin asientos "fantasma", con precio correcto | `Bookings` (hoy `Reservations`) |
| Programación de funciones | **Core** | Ocupación óptima de salas, sin solapes y cumpliendo la ventana de exhibición | `Showtimes` |
| Tarifas | **Core / de apoyo** | Muy variable por cadena y país; es una ventaja competitiva (días de descuento, franjas) | `Pricing` |
| Catálogo de películas | De apoyo | Necesario pero poco diferenciador | `Movies` |
| Complejos, salas y mapas de butacas | De apoyo | Datos maestros estables | `Cinemas` (**nuevo**) |
| Pagos | Genérico (pasarela externa) | Se delega en un proveedor; el dominio solo orquesta | `Payments` |
| Identidad y clientes | Genérico | Autenticación estándar; el perfil de cliente es de apoyo | `Users` |
| Notificaciones | Genérico | Correo, SMS y push | `Notifications` (**nuevo**, MVP mínimo) |
| Reportes de taquilla | De apoyo | Liquidación con distribuidoras y KPI | `Reporting` (F2) |
| Promociones, fidelización, dulcería, tarjetas regalo | De apoyo / crecimiento | Aumentan el ingreso por visitante | `Promotions`, `Loyalty`, `Concessions` (F3) |

### 3.2 Validación de la división actual de módulos

| Módulo actual | Veredicto | Recomendación |
|---|---|---|
| `Movies` | ✅ Se mantiene | Es el catálogo editorial. Conviene conservar el nombre para no reescribir el código existente. Debe ser **dueño** de: película, géneros, reparto, clasificación por país y fecha de estreno local. |
| `Showtimes` | ✅ Se mantiene | Es la programación: funciones, versión (idioma/subtítulos), formato, ventana de venta y estado. **No** debe guardar el estado de cada butaca; eso es de `Bookings`. |
| `Reservations` | ⚠️ Renombrar a **`Bookings`** (o mantener el nombre y ampliar el alcance) | Es dueño del inventario de butacas por función, los bloqueos, las reservas o pedidos, los boletos y el check-in en puerta. En el MVP **Ticketing vive dentro de Bookings**, porque el boleto nace de la confirmación de la reserva y comparte la misma consistencia. Puede separarse en F3 si crece (reventa, transferencias). |
| `Payments` | ✅ Se mantiene | Es un anti-corruption layer sobre la pasarela: intentos de pago, idempotencia, webhooks, reembolsos y conciliación. |
| `Users` | ✅ Se mantiene | Identidad (o integración con un IdP), perfil de cliente, roles y alcance por complejo, consentimientos. |
| — | ➕ **Crear `Cinemas`** (MVP) | Complejos (con zona horaria), salas, capacidades técnicas y mapas de butacas versionados. Es prerrequisito de `Showtimes`. |
| — | ➕ **Crear `Pricing`** (MVP) | Tarifarios, tipos de boleto, recargos, cargos por servicio, impuestos y cotización (`PriceQuote`). |
| — | ➕ **Crear `Notifications`** (MVP mínimo) | Correo de confirmación con QR y avisos de cancelación. Puede empezar como un módulo pequeño que solo consume eventos. |
| — | F2: `Reporting` · F3: `Promotions`, `Loyalty`, `Concessions` | Se describen en el modelo, pero no forman parte del MVP. |

### 3.3 Diagrama de contexto

```mermaid
flowchart LR
    subgraph Core
        SHW[Showtimes<br/>Programación]
        BKG[Bookings<br/>Reservas, butacas, boletos]
        PRC[Pricing<br/>Tarifas]
    end
    subgraph Soporte
        MOV[Movies<br/>Catálogo]
        CIN[Cinemas<br/>Complejos, salas, layouts]
        RPT[Reporting F2]
    end
    subgraph Generico
        USR[Users<br/>Identidad y clientes]
        PAY[Payments<br/>ACL pasarela]
        NOT[Notifications]
        PSP[(Pasarela de pago<br/>externa)]
        IDP[(Proveedor de identidad<br/>opcional)]
    end

    MOV -- "MoviePublished / RuntimeChanged / Archived" --> SHW
    CIN -- "AuditoriumLayoutPublished / StatusChanged" --> SHW
    CIN -- "Layout snapshot" --> BKG
    SHW -- "ShowtimePublished / Rescheduled / Cancelled" --> BKG
    PRC -- "PriceQuote (consulta síncrona)" --> BKG
    BKG -- "CheckoutStarted" --> PAY
    PAY -- "PaymentSucceeded / Failed / RefundSucceeded" --> BKG
    PAY -- "ACL" --> PSP
    USR -- "OIDC" --> IDP
    USR -- "CustomerRegistered / Deleted" --> BKG
    BKG -- "BookingConfirmed / Cancelled / TicketCheckedIn" --> NOT
    SHW -- "ShowtimeCancelled" --> NOT
    BKG -- "BookingConfirmed / Refunded / CheckedIn" --> RPT
    SHW -- "ShowtimeFinished" --> RPT
```

### 3.4 Relaciones entre contextos

| Upstream → Downstream | Patrón | Qué se comparte | Notas |
|---|---|---|---|
| Movies → Showtimes | Customer/Supplier + Published Language (eventos) | `MovieId`, título local, duración, clasificación, estado y fecha de estreno local | Showtimes mantiene una **réplica local** (`MovieSnapshot`) para validar sin llamar a Movies en cada operación. |
| Cinemas → Showtimes | Customer/Supplier | Sala, capacidades (formatos), estado, zona horaria del complejo y horario operativo | Réplica local `AuditoriumSnapshot`. |
| Cinemas → Bookings | Customer/Supplier | **Copia inmutable** del layout (versión) que usa cada función | Cada función queda ligada a `LayoutVersionId`; Bookings copia butacas y tipos de butaca al publicarse la función. |
| Showtimes → Bookings | Customer/Supplier (eventos) | Función publicada (inicio, fin, ventana de venta, sala, layout, versión), cancelada o reprogramada | Bookings crea el inventario de butacas de la función al recibir `ShowtimePublished`. |
| Pricing → Bookings | Open Host Service (consulta síncrona) | `PriceQuote` para (función, butacas, tipos de boleto, canal) | La cotización se **congela** en la reserva (snapshot del precio). |
| Bookings ↔ Payments | Saga / Process Manager | Intento de pago, resultado y reembolso | La saga se coordina con eventos; Payments nunca modifica butacas. |
| Payments ↔ pasarela | Anti-Corruption Layer | Modelo propio (`Payment`, `Refund`) traducido al de la pasarela | Permite cambiar de pasarela sin tocar el dominio. |
| Users → todos | Conformist (claims del token) | `UserId`, roles y complejos asignados | Los módulos confían en los claims; no comparten tablas. |
| Bookings, Showtimes → Notifications | Published Language | Eventos de negocio | Notifications no tiene reglas de negocio propias más allá de plantillas, reintentos y preferencias. |

### 3.5 Catálogo de eventos de integración

> Son **eventos de integración** (contrato público entre módulos), distintos de los eventos de dominio internos. Se recomienda publicarlos mediante el patrón Outbox. Todos llevan `EventId`, `OccurredAtUtc`, `CorrelationId` y `SchemaVersion`.

| Publicador | Evento | Datos mínimos | Consumidores | Propósito |
|---|---|---|---|---|
| Movies | `MoviePublished` | movieId, localTitle, originalTitle, runtimeMinutes, classification{system, code, minAge, restriction}, localReleaseDate, posterUrl | Showtimes, Bookings (opcional, para mostrar), Reporting | Habilita la programación |
| Movies | `MovieUpdated` | movieId + campos de presentación | Showtimes (réplica) | Mantener réplicas |
| Movies | `MovieRuntimeChanged` | movieId, oldRuntime, newRuntime | Showtimes | Revalidar solapes de funciones futuras |
| Movies | `MovieClassificationChanged` | movieId, old, new | Showtimes, Bookings | Revalidar la elegibilidad de tipos de boleto y avisar al cliente |
| Movies | `MovieArchived` | movieId | Showtimes | Bloquear nuevas funciones y marcar funciones futuras para revisión |
| Cinemas | `CinemaCreated` / `CinemaUpdated` | cinemaId, nombre, timeZoneId, horario operativo | Showtimes, Pricing | Zona horaria y horario |
| Cinemas | `AuditoriumLayoutPublished` | auditoriumId, layoutVersionId, butacas[], capacidad | Showtimes, Bookings | Nueva versión de layout disponible |
| Cinemas | `AuditoriumStatusChanged` | auditoriumId, status, desde, hasta | Showtimes | Mantenimiento o cierre: impedir programar y detectar conflictos |
| Showtimes | `ShowtimePublished` | showtimeId, movieId, cinemaId, auditoriumId, layoutVersionId, startsAtUtc, featureStartsAtUtc, endsAtUtc, businessDate, format, version{audio, subtitles}, salesOpenAtUtc, salesCloseAtUtc | Bookings, Pricing (read model), Notifications (F2) | Crear el inventario de butacas y abrir la venta |
| Showtimes | `ShowtimeRescheduled` | showtimeId, cambios (horario, sala, versión) | Bookings, Notifications | Avisar a los clientes y permitir reembolso |
| Showtimes | `ShowtimeCancelled` | showtimeId, motivo, canceladoPor | Bookings, Notifications | Cancelación masiva con reembolso |
| Pricing | `PriceListPublished` | priceListId, cinemaId, vigencia | Read models de cartelera | Mostrar el precio "desde" |
| Bookings | `BookingCheckoutStarted` | bookingId, total, currency, holdExpiresAtUtc, customer | Payments | Crear el intento de pago |
| Bookings | `BookingConfirmed` | bookingId, code, showtimeId, butacas, boletos[], total, canal, customer | Notifications, Reporting, Loyalty (F3) | Enviar el QR, contabilizar la venta |
| Bookings | `BookingExpired` | bookingId, motivo | Payments (cancelar el intento si sigue abierto) | Liberar recursos |
| Bookings | `BookingCancelled` | bookingId, motivo, importe a reembolsar | Payments, Notifications, Reporting | Iniciar el reembolso |
| Bookings | `TicketCheckedIn` | ticketId, showtimeId, at, puerta, usuario | Reporting | Asistencia real y no-shows |
| Payments | `PaymentSucceeded` | paymentId, bookingId, amount, providerRef | Bookings | Confirmar la reserva |
| Payments | `PaymentFailed` | paymentId, bookingId, reason | Bookings | Permitir reintento o expirar |
| Payments | `RefundSucceeded` / `RefundFailed` | refundId, bookingId, amount | Bookings, Notifications, Reporting | Cerrar el ciclo de reembolso |
| Users | `CustomerRegistered` | userId, email | Notifications (bienvenida), Loyalty (F3) | — |
| Users | `CustomerErased` | userId | Todos los que tengan PII | Derecho de supresión (anonimizar) |

### 3.6 Réplicas locales (snapshots) recomendadas

| Contexto | Réplica | Fuente | Para qué |
|---|---|---|---|
| Showtimes | `MovieSnapshot` (id, título local, duración, clasificación, estado, fecha de estreno local) | Eventos de Movies | Validar al programar sin acoplamiento síncrono |
| Showtimes | `AuditoriumSnapshot` (id, cinemaId, formatos soportados, estado, layout vigente) y `CinemaSnapshot` (zona horaria, horario) | Eventos de Cinemas | Validar formato, mantenimiento y horario |
| Bookings | `ShowtimeSnapshot` (horarios, ventana de venta, estado, sala, clasificación, versión) | Eventos de Showtimes (+ clasificación de Movies) | Validar si la venta está abierta y la elegibilidad de los boletos |
| Bookings | `SeatMapSnapshot` por `LayoutVersionId` | Cinemas | Pintar el mapa y validar butacas |
| Pricing | `ShowtimePricingContext` (cinema, formato, tipo de sala, fecha y franja local) | Showtimes | Cotizar sin llamar a Showtimes |

---

## 4. Lenguaje ubicuo (glosario ES/EN)

| Término (ES) | Nombre en código (EN) | Definición |
|---|---|---|
| Cadena / Exhibidor | `Exhibitor` / `Chain` | Empresa que opera uno o varios complejos. En el MVP hay un único exhibidor (single-tenant). |
| Complejo / Cine | `Cinema` | Ubicación física con varias salas, una dirección y una **zona horaria** propia. |
| Sala | `Auditorium` | Espacio de proyección con un mapa de butacas y capacidades técnicas. |
| Tipo de sala | `AuditoriumType` | Tradicional, VIP/Premium, IMAX, 4DX, ScreenX, Infantil, etc. Afecta al precio y a los formatos admitidos. |
| Mapa de butacas / Layout | `SeatLayout` | Disposición de filas, butacas, pasillos y zonas. Es **versionado**. |
| Butaca / Asiento | `Seat` | Lugar vendible identificado por fila y número (p. ej. "F-12"). |
| Tipo de butaca | `SeatType` | Estándar, preferente, VIP/reclinable, doble (love seat), espacio para silla de ruedas, acompañante, butaca con movimiento. |
| Espacio para silla de ruedas | `WheelchairSpace` | Lugar sin butaca fija reservado a personas usuarias de silla de ruedas. |
| Butaca de acompañante | `CompanionSeat` | Butaca contigua a un espacio para silla de ruedas, destinada a su acompañante. |
| Butaca bloqueada (por el cine) | `HouseSeat` / `BlockedSeat` | Butaca retirada de la venta (rota, protocolo, prensa). |
| Película / Obra | `Movie` | Obra cinematográfica en el catálogo. |
| Título local / original | `LocalTitle` / `OriginalTitle` | Título comercial en el país / título de origen. |
| Clasificación por edades | `Classification` | Calificación oficial del país (p. ej. MX "B15", ES "+12"). |
| Fecha de estreno local | `LocalReleaseDate` | Primer día de exhibición comercial en el país. |
| Preventa | `Presale` | Venta abierta antes del estreno. |
| Preestreno / Avant-première | `Premiere` | Función especial antes de la fecha de estreno. |
| Distribuidora | `Distributor` | Empresa titular de los derechos de exhibición. Recibe el reporte de taquilla. |
| Ventana de exhibición | `ExhibitionWindow` / `FilmBooking` | Periodo pactado con la distribuidora en que el complejo puede exhibir la película. |
| Copia / Versión | `Print` / `Version` | Combinación de formato y audio/subtítulos (p. ej. "2D Doblada", "3D Subtitulada", "IMAX VOSE"). |
| Formato | `ProjectionFormat` | 2D, 3D, IMAX, IMAX 3D, 4DX, ScreenX, Dolby Cinema. |
| Doblada / Subtitulada / Versión original | `Dubbed` / `Subtitled` / `Original` | Idioma del audio y presencia de subtítulos. |
| Función / Sesión / Pase | `Showtime` | Proyección de una película en una sala a una hora concreta. "Sesión" en España. |
| Hora publicada | `StartsAt` | Hora anunciada al público (empiezan la publicidad y los tráilers). |
| Inicio de la película | `FeatureStartsAt` | `StartsAt + {AdsAndTrailersMinutes}`. |
| Fin de la función | `EndsAt` | `FeatureStartsAt + duración`. |
| Limpieza / Rotación | `CleaningBuffer` | Minutos entre el fin de una función y la siguiente en la misma sala. |
| Ocupación de sala | `AuditoriumOccupancy` | Intervalo `[StartsAt, EndsAt + limpieza)` que no puede solaparse. |
| Fecha operativa / Día de taquilla | `BusinessDate` | Día comercial al que pertenece la función. Las funciones de madrugada pertenecen al día anterior (`{BusinessDayCutoffTime}`). |
| Semana cinematográfica | `FilmWeek` | Semana de programación, normalmente de jueves a miércoles o de viernes a jueves según el país. |
| Cartelera | `Billboard` / `NowShowing` | Películas con funciones publicadas en los próximos `{NowShowingHorizonDays}` días. |
| Próximamente | `ComingSoon` | Películas publicadas con estreno local futuro y sin funciones a la venta (o en preventa). |
| Ventana de venta | `SalesWindow` | Intervalo en que una función admite ventas, por canal. |
| Agotado | `SoldOut` | Función sin butacas disponibles (estado derivado). |
| Tarifario / Lista de precios | `PriceList` | Conjunto versionado de reglas de precio de un complejo. |
| Tipo de boleto / Tarifa | `TicketType` | Adulto, niño, tercera edad, estudiante, acompañante, cortesía. |
| Franja horaria | `DayPart` | Matiné, tarde, noche, trasnoche: afecta al precio. |
| Día de descuento / Día del espectador | `DiscountDay` | Día con precio reducido. |
| Cargo por servicio | `ServiceFee` / `ConvenienceFee` | Recargo por compra online, por boleto o por pedido. |
| Cotización | `PriceQuote` | Precio calculado y desglosado para una selección concreta, con caducidad. |
| Bloqueo de butacas / Retención | `SeatHold` | Reserva temporal de butacas mientras el cliente paga. Caduca. |
| Reserva / Pedido / Compra | `Booking` | Transacción del cliente sobre una función: butacas, boletos, importe y estado. |
| Código de reserva | `BookingCode` | Código corto legible (p. ej. `K7M2QX`) para atención al cliente. |
| Boleto / Entrada / Ticket | `Ticket` | Derecho de acceso de **una persona** a una butaca en una función. Tiene un QR único. |
| Código QR | `TicketToken` | Token opaco o firmado que identifica un boleto en puerta. |
| Validación en puerta / Check-in | `CheckIn` | Registro del uso del boleto al entrar. Solo una vez. |
| Acomodador / Validador | `Usher` / `DoorStaff` | Personal que valida boletos. |
| Taquilla | `BoxOffice` | Punto de venta presencial (canal). |
| Taquillero | `BoxOfficeClerk` | Usuario que vende en taquilla. |
| Canal de venta | `SalesChannel` | Web, App, Taquilla, Kiosco. |
| Pago | `Payment` | Intento de cobro asociado a una reserva. |
| Pasarela de pago | `PaymentProvider` / `PSP` | Proveedor externo de cobros. |
| Clave de idempotencia | `IdempotencyKey` | Identificador que garantiza que repetir una petición no duplique efectos. |
| Reembolso / Devolución | `Refund` | Devolución total o parcial del importe cobrado. |
| Anulación | `Void` | Invalidación de un boleto sin uso. |
| Reprogramación | `Reschedule` | Cambio de horario, sala o versión de una función ya vendida. |
| Cambio de boleto | `Exchange` | Traspaso de una reserva a otra función (F2). |
| Cliente invitado | `GuestCustomer` | Comprador sin cuenta, identificado por correo y teléfono. |
| Gerente de complejo | `CinemaManager` | Responsable operativo de un complejo. |
| Programador | `Scheduler` / `Programmer` | Responsable de crear y publicar funciones. |
| Reporte de taquilla | `BoxOfficeReport` | Admisiones y recaudación por película, función y día para la distribuidora. |
| Admisión | `Admission` | Una entrada vendida (unidad de asistencia en los reportes). |
| Dulcería / Confitería / Bar | `Concessions` | Venta de alimentos y bebidas (F3). |

---

## 5. Modelo de dominio por contexto

> Convenciones: los identificadores son `Guid` (o UUID v7, ordenables). Todo instante se guarda en **UTC** y, cuando es relevante, también la **hora local** y la `TimeZoneId` del complejo. El dinero siempre es `Money(amount: decimal, currency: ISO 4217)`.

### 5.1 Movies (Catálogo)

**Propósito.** Mantener la ficha editorial de cada película y decidir cuándo puede programarse y mostrarse.

| Elemento | Tipo | Atributos / responsabilidades |
|---|---|---|
| `Movie` | Agregado raíz | `LocalTitle: MovieTitle`, `OriginalTitle: MovieTitle?`, `Synopsis` (≤1000), `ShortSynopsis?` (≤200, F2), `Runtime: Duration`, `ProductionYear` (sustituye a `ReleaseYear`), `LocalReleaseDate: DateOnly?`, `OriginalLanguage: LanguageCode` (ISO 639-1), `Countries: CountryCode[]` (ISO 3166-1), `Classification: Classification?`, `ContentDescriptors[]` (violencia, lenguaje… F2), `PosterUrl`, `TrailerUrl`, `DistributorId?` (F2), `Status: MovieStatus`, `Genres: MovieGenre[]`, `Cast: CastMember[]` |
| `Genre` | Agregado raíz | `Name` (único, sin distinguir mayúsculas ni acentos), `Slug`, `IsActive` |
| `CastMember` | Entidad hija | `PersonName`, `Role`, `CharacterName?`, `BillingOrder` |
| `Classification` | Value object | `System` (p. ej. `MX-RTC`, `CO-MC`, `ES-ICAA`, `US-MPA`), `Code` (p. ej. `B15`), `MinimumAge: int`, `Restriction: Advisory \| Restricted \| AccompaniedBelowAge`, `AccompaniedBelowAge?: int` |
| `Duration` | Value object | Se mantiene (1..600). |
| `MovieTitle` | Value object | Se mantiene; normalizar quitando diacríticos. |
| `Distributor` | Agregado (F2) | `Name`, `TaxId`, contacto para reportes |

**Estados (`MovieStatus`)**, los únicos que se persisten:

- `Draft`: borrador del backoffice, no visible al público y no programable.
- `Published`: visible y programable si cumple las reglas.
- `Archived`: fuera de catálogo activo. No es programable ni visible en la cartelera, pero se conserva para el historial y los reportes.

**Estados derivados (no persistidos)**, que calcula el read model de cartelera:

- `ComingSoon`: está publicada y `LocalReleaseDate` es futura, o no tiene funciones a la venta.
- `Presale`: está publicada, tiene funciones a la venta y `LocalReleaseDate` es futura.
- `NowShowing`: tiene funciones publicadas en los próximos `{NowShowingHorizonDays}` días.
- `NotShowing`: está publicada, pero no tiene funciones futuras ni estreno próximo.

**Invariantes principales:** RN-MOV-001 … RN-MOV-024 (sección 7.1).

**Comandos:** `CreateMovieDraft`, `UpdateMovieDetails`, `ChangeRuntime`, `SetClassification`, `SetLocalReleaseDate`, `AssignGenre`/`UnassignGenre`, `AddCastMember`/`UpdateCastMember`/`RemoveCastMember`, `PublishMovie`, `ArchiveMovie`, `RestoreMovie` (Archived → Published), `DeleteDraft` (borrado físico solo de borradores nunca programados).

**Consultas:** backoffice (todas, con filtros por estado); cartelera pública por complejo y fecha; "Próximamente"; detalle público (solo publicadas); búsqueda insensible a mayúsculas y acentos.

### 5.2 Cinemas (Complejos, salas y mapas de butacas) — **nuevo**

**Propósito.** Datos maestros físicos: dónde se proyecta, qué se puede proyectar ahí y qué butacas existen.

| Elemento | Tipo | Atributos / responsabilidades |
|---|---|---|
| `Cinema` | Agregado raíz | `Name`, `Code` (corto, único), `Address`, `City`, `CountryCode`, `TimeZoneId` (IANA, p. ej. `America/Santo_Domingo`), `OperatingHours` (por día de la semana: apertura y cierre, puede cruzar la medianoche), `Status` (`Active`, `TemporarilyClosed`, `Closed`), `Contact` |
| `Auditorium` | Agregado raíz (separado de `Cinema` por tamaño y por frecuencia de cambio) | `CinemaId`, `Name`/`Number`, `AuditoriumType`, `SupportedFormats: ProjectionFormat[]`, `SoundSystem?`, `Status` (`Active`, `UnderMaintenance`, `Inactive`), `MaintenanceWindows[]`, `CurrentLayoutVersionId` |
| `SeatLayout` | Agregado raíz versionado (o entidad de `Auditorium` con versiones inmutables) | `AuditoriumId`, `Version`, `Status` (`Draft`, `Published`, `Retired`), `Rows[]`, `Seats[]`, `Zones[]`, `Capacity` (derivada), `ScreenPosition` |
| `Seat` | Entidad dentro de `SeatLayout` | `SeatId` (estable entre versiones si la butaca física no cambia), `RowLabel` ("A"…"Z", "AA"), `Number`, `Label` ("F-12"), `GridPosition (x, y)`, `SeatType`, `ZoneId?`, `IsSellable`, `PairedSeatId?` (butaca doble o acompañante), `AccessibilityFlags` |
| `SeatType` | Enum / catálogo | `Standard`, `Preferred`, `Vip`/`Recliner`, `LoveSeat` (doble), `WheelchairSpace`, `Companion`, `Motion` (4DX/D-BOX), `Blocked` |
| `ProjectionFormat` | Enum / catálogo | `2D`, `3D`, `IMAX`, `IMAX3D`, `4DX`, `4DX3D`, `ScreenX`, `DolbyCinema` |

**Invariantes:** RN-VEN-001 … RN-VEN-017.

### 5.3 Showtimes (Programación)

**Propósito.** Decidir **qué película, en qué versión, en qué sala y a qué hora** se proyecta, y cuándo puede venderse.

| Elemento | Tipo | Atributos / responsabilidades |
|---|---|---|
| `Showtime` | Agregado raíz | `MovieId`, `CinemaId`, `AuditoriumId`, `LayoutVersionId`, `ProjectionFormat`, `Version: ShowtimeVersion`, `StartsAt` (UTC + local + `TimeZoneId`), `AdsAndTrailersMinutes`, `RuntimeMinutes` (snapshot), `CleaningMinutes`, `FeatureStartsAt` (derivado), `EndsAt` (derivado), `OccupiedUntil` (derivado), `BusinessDate` (derivado), `SalesWindow` (por canal), `Status`, `IsPremiere`, `IsSpecialEvent`, `PriceListId?` (o resolución por reglas), `CancellationReason?`, `Version` (control de concurrencia optimista) |
| `ShowtimeVersion` | Value object | `AudioLanguage` (ISO 639-1), `SubtitleLanguage?`, `Kind` (`Original`, `Subtitled`, `Dubbed`), `Label` ("DOB", "SUB", "VOSE") |
| `SalesWindow` | Value object | `OpensAtUtc`, `OnlineClosesAtUtc`, `BoxOfficeClosesAtUtc` |
| `ScheduleWeek` | Agregado (F2) | `CinemaId`, `FilmWeek`, `Status` (`Draft`, `Published`): publicación en bloque de la programación semanal |
| `ShowtimeSchedulingPolicy` | Servicio de dominio | Valida los solapes (con consulta), la película, la sala, el formato, el horario y la ventana de exhibición |

**Estados persistidos:** `Draft`, `Published`, `Cancelled`.

**Estados derivados por reloj e inventario:**

- `OnSale` = `Published` y el instante actual está dentro de la ventana de venta.
- `SalesClosed`.
- `InProgress`.
- `Finished`.
- `SoldOut`, cuando las butacas disponibles valen 0 (dato de Bookings).

Esta separación evita depender de trabajos programados para cambiar estados.

**Invariantes:** RN-SHW-001 … RN-SHW-026.

### 5.4 Pricing (Tarifas) — **nuevo**

**Propósito.** Responder a una sola pregunta: "¿cuánto cuesta esta selección, en este canal, ahora?", con un desglose auditable.

| Elemento | Tipo | Atributos / responsabilidades |
|---|---|---|
| `TicketType` | Agregado (catálogo) | `Code` (`ADULT`, `CHILD`, `SENIOR`, `STUDENT`, `COMPANION`, `COMPLIMENTARY`), `Name`, `Eligibility` (edad mínima o máxima, requiere documento en puerta), `IsActive`, `ChannelsAllowed[]` |
| `PriceList` | Agregado raíz versionado | `CinemaId`, `Name`, `ValidFrom`, `ValidTo?`, `Status` (`Draft`, `Published`, `Superseded`), `Currency`, `PricesIncludeTax: bool`, `Rules[]` |
| `PriceRule` | Entidad | Criterios de coincidencia (formato, tipo de sala, tipo de butaca, tipo de boleto, días de la semana, franja horaria, fechas especiales o festivos, canal) → `Amount` o `Adjustment` (`+fijo`, `%`), `Priority` / especificidad |
| `DayPart` | Value object | `Name`, `FromLocalTime`, `ToLocalTime` (según la hora **local** de inicio de la función) |
| `HolidayCalendar` | Agregado (F2) | Fechas especiales por país o complejo |
| `FeePolicy` | Agregado | Cargo por servicio por boleto o por pedido, por canal; reembolsable o no |
| `TaxPolicy` | Agregado | Tasas aplicables por país o tipo de concepto (configurable; validar con un contador) |
| `PriceQuote` | Value object (resultado) | `QuoteId`, líneas (butaca, tipo de boleto, precio base, recargos, descuentos, impuestos), cargos, total, `Currency`, `PriceListVersion`, `ValidUntil` |
| `PricingEngine` | Servicio de dominio | Resuelve la regla más específica y calcula, redondea y desglosa (Anexo B) |

**Invariantes:** RN-PRC-001 … RN-PRC-021.

### 5.5 Bookings (Reservas, inventario de butacas, boletos y check-in)

**Propósito.** Garantizar que **cada butaca de cada función se venda como máximo una vez**, que el cliente pague exactamente lo cotizado y que cada boleto se use una sola vez.

| Elemento | Tipo | Atributos / responsabilidades |
|---|---|---|
| `ShowtimeInventory` | Agregado (conceptual) materializado como filas `SeatAllocation` | Por función: estado de cada butaca (`Available` es implícito, `Held`, `Sold`, `Blocked`). Se crea al recibir `ShowtimePublished` a partir del layout. |
| `SeatAllocation` | Entidad / fila con unicidad en BD | `ShowtimeId`, `SeatId`, `BookingId?`, `Status` (`Held`, `Sold`, `Blocked`), `HeldUntilUtc?`. Unicidad: una única asignación vigente por `(ShowtimeId, SeatId)`. |
| `Booking` | Agregado raíz | `BookingCode`, `ShowtimeId`, `CustomerRef` (UserId o datos de invitado), `Channel`, `Status`, `Lines[]` (butaca + tipo de boleto + precio congelado), `PriceQuoteSnapshot`, `Fees`, `Taxes`, `Total: Money`, `HoldExpiresAtUtc`, `PaymentAttempts` (refs), `AcceptedTerms`/`AgeAcknowledgement`, `CreatedAtUtc`, `ConfirmedAtUtc?`, `CancelledAtUtc?`, `CancellationReason?`, `Version` |
| `BookingLine` | Entidad | `SeatId`, `SeatLabel`, `SeatType`, `TicketTypeCode`, `UnitPrice`, `Discounts`, `Tax`, `LineTotal` |
| `Ticket` | Entidad de `Booking` (o agregado propio si crece) | `TicketId`, `BookingId`, `ShowtimeId`, `SeatId`, `TicketTypeCode`, `Token` (QR), `Status` (`Issued`, `CheckedIn`, `Voided`, `Expired`), `CheckedInAtUtc?`, `CheckedInBy?`, `Gate?` |
| `CheckIn` | Registro inmutable | `TicketId` (único), `At`, `By`, `Device`, `Result` (también se registran los intentos fallidos para auditoría) |
| `SeatSelectionPolicy` | Servicio de dominio | Comprueba el máximo de boletos, la contigüidad, la regla de butaca huérfana (F2), las butacas accesibles y las butacas dobles |
| `HoldExpirationPolicy` | Política | Duración del bloqueo, extensión al iniciar el pago y liberación |
| `RefundPolicy` | Política | Plazos e importes reembolsables según quién cancela |

**Invariantes:** RN-RES-001 … RN-RES-030 y RN-TKT-001 … RN-TKT-012.

### 5.6 Payments (Pagos y reembolsos)

| Elemento | Tipo | Atributos / responsabilidades |
|---|---|---|
| `Payment` | Agregado raíz | `BookingId`, `Amount: Money`, `Method` (`Card`, `Wallet`, `Cash` (taquilla), `BankTransfer` (F2)), `Provider`, `ProviderPaymentId?`, `IdempotencyKey` (único), `Status`, `FailureReason?`, `ExpiresAtUtc`, historial de transiciones |
| `Refund` | Agregado raíz (o entidad de `Payment`) | `PaymentId`, `BookingId`, `Amount`, `Reason` (`CustomerCancellation`, `ShowtimeCancelled`, `LateConfirmation`, `Goodwill`), `Status`, `ProviderRefundId?`, `IdempotencyKey`, `RequestedBy` |
| `ProviderWebhookEvent` | Registro (bandeja de entrada) | `ProviderEventId` (único), `Payload`, `ProcessedAt`: deduplicación de webhooks |
| `PaymentGateway` | Puerto (ACL) | `CreatePayment`, `Capture`, `Cancel`, `Refund`, `VerifyWebhookSignature` |

**Invariantes:** RN-PAY-001 … RN-PAY-022.

### 5.7 Users (Identidad, clientes, personal y roles)

| Elemento | Tipo | Atributos / responsabilidades |
|---|---|---|
| `UserAccount` | Agregado raíz | `Email` (único, verificado), `Phone?`, `DisplayName`, `BirthDate?`, `Status` (`Active`, `Locked`, `Erased`), `Roles[]`, `CinemaScopes[]` (complejos donde opera el personal), `Consents[]` (términos, marketing, tratamiento de datos, con versión y fecha) |
| `GuestCustomer` | Value object (en `Booking`) | `Email`, `Phone?`, `Name` |
| `Role` | Enum / catálogo | `Customer`, `BoxOfficeClerk`, `Usher`, `CinemaManager`, `Scheduler`, `ContentManager`, `PricingManager`, `Finance`, `SupportAgent`, `Admin` |
| `Permission` | Catálogo | Acciones granulares (p. ej. `showtimes.cancel`, `bookings.refund.override`) |

**Invariantes:** RN-USR-001 … RN-USR-014.

### 5.8 Notifications

`NotificationRequest` (destinatario, plantilla, idioma, datos, canal, estado, intentos). Plantillas: confirmación de compra con QR (y PDF/Wallet en F2), recordatorio de función (F2), cancelación o reprogramación de función, reembolso emitido, verificación de correo y restablecimiento de contraseña. Reglas RN-NOT-001 … RN-NOT-006.

### 5.9 Reporting (F2) y contextos de crecimiento (F3)

- **Reporting:** `BoxOfficeDailyReport` por complejo, película y función (admisiones por tipo de boleto, recaudación bruta, impuestos, cargos, cortesías, reembolsos), ocupación (%) y no-shows. Es la base de la **liquidación con la distribuidora** (porcentaje de alquiler pactado).
- **Promotions (F3):** códigos de descuento, 2x1, promociones bancarias, cupones de un solo uso, límites por cliente.
- **Loyalty (F3):** acumulación y canje de puntos, niveles, membresías o suscripciones.
- **Concessions (F3):** combos de dulcería en el mismo pedido, recogida en el mostrador o entrega en la butaca (salas VIP).
- **Gift cards (F3):** saldo prepago como medio de pago.

---

## 6. Máquinas de estado

> Convención: solo los estados marcados como **persistidos** se guardan en la base de datos. Los **derivados** se calculan a partir del reloj o del inventario, para no depender de trabajos programados que cambien estados (salvo la expiración de bloqueos, que además se comprueba en cada operación).

### 6.1 Película (`Movie`)

```mermaid
stateDiagram-v2
    [*] --> Draft: CreateMovieDraft
    Draft --> Draft: UpdateMovieDetails / AssignGenre / AddCast
    Draft --> Published: PublishMovie [ficha completa RN-MOV-010]
    Draft --> [*]: DeleteDraft [nunca programada]
    Published --> Published: UpdateMovieDetails / ChangeRuntime / SetClassification
    Published --> Archived: ArchiveMovie [sin funciones futuras con ventas o con confirmación RN-MOV-014]
    Archived --> Published: RestoreMovie (reestreno)
```

Vista **derivada** de cartelera para una película `Published`:

```mermaid
stateDiagram-v2
    direction LR
    ComingSoon --> Presale: se publica la primera función con venta abierta antes del estreno
    ComingSoon --> NowShowing: llega LocalReleaseDate y hay funciones
    Presale --> NowShowing: llega LocalReleaseDate
    NowShowing --> NotShowing: no quedan funciones futuras publicadas
    NotShowing --> NowShowing: se programan nuevas funciones
```

### 6.2 Sala (`Auditorium`) y layout (`SeatLayout`)

```mermaid
stateDiagram-v2
    [*] --> Active
    Active --> UnderMaintenance: StartMaintenance(desde, hasta)
    UnderMaintenance --> Active: EndMaintenance
    Active --> Inactive: Decommission [sin funciones futuras]
    Inactive --> Active: Reactivate
```

```mermaid
stateDiagram-v2
    [*] --> Draft: CreateLayoutVersion
    Draft --> Draft: EditSeats
    Draft --> Published: PublishLayout [validaciones RN-VEN-006..012]
    Published --> Retired: se publica una versión nueva y ninguna función futura la usa
    note right of Published: Inmutable. Si se edita, se crea una nueva versión
```

### 6.3 Función (`Showtime`)

```mermaid
stateDiagram-v2
    [*] --> Draft: ScheduleShowtime
    Draft --> Draft: Edit (hora, sala, versión) [revalida solapes]
    Draft --> [*]: DeleteDraft
    Draft --> Published: PublishShowtime [RN-SHW-001..015]
    Published --> Published: Reschedule [con ventas: RN-SHW-018]
    Published --> Cancelled: CancelShowtime [motivo obligatorio]
    Draft --> Cancelled: CancelShowtime
    Cancelled --> [*]

    state Published {
        [*] --> NotYetOnSale
        NotYetOnSale --> OnSale: now >= SalesOpensAt
        OnSale --> SalesClosed: now >= OnlineClosesAt (online)
        SalesClosed --> InProgress: now >= StartsAt
        OnSale --> InProgress: now >= StartsAt (taquilla aún vende)
        InProgress --> Finished: now >= EndsAt
    }
```

> `SoldOut` es un indicador derivado (butacas disponibles = 0) que puede coexistir con `OnSale`: si una reserva expira, la función vuelve a tener disponibilidad.

### 6.4 Estado de una butaca en una función (`SeatAllocation`)

```mermaid
stateDiagram-v2
    [*] --> Available
    Available --> Held: HoldSeats (bookingId, TTL)
    Held --> Available: hold expirado / cliente libera / pago fallido definitivo
    Held --> Sold: Booking confirmado
    Sold --> Available: Booking cancelado/reembolsado [antes del inicio, RN-RES-024]
    Available --> Blocked: gerente bloquea (house seat, avería)
    Blocked --> Available: gerente libera
    Sold --> Sold: check-in (el estado del boleto cambia, no el de la butaca)
```

### 6.5 Reserva (`Booking`)

```mermaid
stateDiagram-v2
    [*] --> Held: HoldSeats
    Held --> Held: ChangeTicketTypes / re-cotizar
    Held --> PaymentPending: StartCheckout [total > 0]
    Held --> Confirmed: StartCheckout [total = 0, cortesía]
    Held --> Abandoned: cliente cancela antes de pagar
    Held --> Expired: now >= HoldExpiresAt
    PaymentPending --> Confirmed: PaymentSucceeded [hold vigente o butacas re-adquiridas]
    PaymentPending --> Held: PaymentFailed [hold vigente, reintento permitido]
    PaymentPending --> Expired: now >= HoldExpiresAt (+gracia) sin resultado
    PaymentPending --> ConfirmationFailed: PaymentSucceeded tardío y butacas ya vendidas
    ConfirmationFailed --> Refunded: RefundSucceeded (automático)
    Confirmed --> CancellationRequested: cliente cancela [dentro de plazo] / cine cancela función
    CancellationRequested --> Refunded: RefundSucceeded
    CancellationRequested --> RefundFailed: RefundFailed
    RefundFailed --> Refunded: reintento / gestión manual
    Confirmed --> Completed: la función termina (derivado, para reportes)
    Expired --> Confirmed: PaymentSucceeded tardío y butacas re-adquiridas (RN-RES-019)
    Expired --> ConfirmationFailed: PaymentSucceeded tardío y butacas ya vendidas (RN-RES-019)
    Expired --> [*]
    Abandoned --> [*]
    Refunded --> [*]
    Completed --> [*]
```

> **Persistidos:** `Held`, `PaymentPending`, `Confirmed`, `Expired`, `Abandoned`, `ConfirmationFailed`, `CancellationRequested`, `Refunded`, `RefundFailed`. `Completed` es derivado. El reembolso parcial (`PartiallyRefunded`) se deja para F2, si se permite cancelar solo algunos boletos.

### 6.6 Boleto (`Ticket`)

```mermaid
stateDiagram-v2
    [*] --> Issued: Booking confirmado
    Issued --> CheckedIn: validación en puerta [ventana RN-TKT-004]
    Issued --> Voided: reserva cancelada / reembolsada / anulación manual
    Issued --> Expired: la función terminó sin check-in (no-show, derivado)
    CheckedIn --> [*]
    Voided --> [*]
    Expired --> [*]
```

### 6.7 Pago (`Payment`)

```mermaid
stateDiagram-v2
    [*] --> Created: CreatePayment (IdempotencyKey)
    Created --> RequiresAction: el proveedor pide 3DS / redirección
    Created --> Processing: enviado al proveedor
    RequiresAction --> Processing: el cliente completa la acción
    Processing --> Succeeded: webhook/consulta = aprobado (captura)
    Processing --> Failed: rechazado
    RequiresAction --> Failed: abandono / rechazo
    Created --> Cancelled: la reserva expira antes de enviarse
    RequiresAction --> Expired: superado {PaymentAttemptTtlMinutes}
    Succeeded --> PartiallyRefunded: Refund parcial
    Succeeded --> Refunded: Refund total
    PartiallyRefunded --> Refunded: Refund del resto
```

### 6.8 Reembolso (`Refund`)

```mermaid
stateDiagram-v2
    [*] --> Requested
    Requested --> Processing: enviado al proveedor (IdempotencyKey)
    Processing --> Succeeded: confirmación del proveedor
    Processing --> Failed: rechazo / error
    Failed --> Processing: reintento automático (máx {RefundMaxRetries})
    Failed --> ManualReview: reintentos agotados
    ManualReview --> Succeeded: resuelto por Finanzas
    Succeeded --> [*]
```

---

## 7. Catálogo de reglas de negocio

### 7.1 Catálogo de películas (RN-MOV)

| ID | Regla | Justificación de negocio | Prioridad | Dónde vive |
|---|---|---|---|---|
| RN-MOV-001 | Toda película nueva nace en `Draft` y no es visible al público. | Evita publicar fichas incompletas por error. | MVP | Agregado:Movie |
| RN-MOV-002 | `LocalTitle` es obligatorio, tiene como máximo 200 caracteres y se recorta. `OriginalTitle` es opcional. | El título local es el que se vende y el original ayuda a buscar. | MVP | Agregado:Movie (VO MovieTitle) |
| RN-MOV-003 | No puede haber dos películas con el mismo título normalizado (sin acentos, mayúsculas ni signos) y el mismo `ProductionYear`. Se comprueba al crear **y al editar**. | Evita duplicados en la cartelera y en los reportes. | MVP | App + BD (índice único) |
| RN-MOV-004 | `Runtime` está entre 1 y 600 minutos. | Rango físico razonable. | MVP | VO Duration |
| RN-MOV-005 | La sinopsis es obligatoria para publicar y tiene como máximo 1000 caracteres. | Información mínima para el cliente. | MVP | Agregado:Movie |
| RN-MOV-006 | `ProductionYear` está entre 1888 y el año actual (UTC) + 5. | Validación de cordura. Hay que usar el reloj inyectado (`TimeProvider`), no `DateTime.Now`. | MVP | Agregado:Movie |
| RN-MOV-007 | `LocalReleaseDate` es obligatoria para publicar. Puede ser futura (Próximamente) o pasada (reestrenos y catálogo). | Determina la cartelera, la preventa y el orden de "Próximamente". | MVP | Agregado:Movie |
| RN-MOV-008 | La clasificación es **obligatoria para publicar**, no tiene valor por defecto y su `System` debe coincidir con el sistema configurado para el país del complejo `{ClassificationSystem}`. | Obligación legal; no clasificar no puede equivaler a "apta para todo público". | MVP | Agregado:Movie + Política |
| RN-MOV-009 | El póster es obligatorio para publicar. El tráiler es opcional. Las URL son absolutas https. | La cartelera es visual. | MVP | Agregado:Movie |
| RN-MOV-010 | Para publicar hace falta, como mínimo, título local, sinopsis, duración, clasificación, fecha de estreno local, póster y al menos un género activo. | Checklist editorial único y verificable. | MVP | Agregado:Movie (método `Publish`) |
| RN-MOV-011 | Solo pueden asignarse géneros **activos** y sin duplicar. | Integridad del filtro por género. | MVP | Agregado:Movie |
| RN-MOV-012 | Desactivar un género no lo quita de las películas, pero deja de mostrarse en los filtros públicos. | El historial no se reescribe. | MVP | Agregado:Genre + read model |
| RN-MOV-013 | El nombre del género es único sin distinguir mayúsculas ni acentos ("Acción" = "accion"). | Evita duplicados en los filtros. | MVP | App + BD (índice sobre columna normalizada) |
| RN-MOV-014 | Archivar una película con funciones futuras **publicadas** solo es posible: (a) si no tienen ventas, en cuyo caso se cancelan automáticamente; o (b) con confirmación explícita, que dispara la cancelación con reembolso de esas funciones (RN-SHW-020). | Evita funciones huérfanas de una película "inexistente". | MVP | ServicioDominio + saga Movies→Showtimes |
| RN-MOV-015 | Cambiar `Runtime` en una película con funciones futuras publica `MovieRuntimeChanged`. Programación recalcula `EndsAt` y **marca los conflictos**; nunca mueve funciones automáticamente. | La duración define la ocupación de la sala. | MVP | Evento + Showtimes |
| RN-MOV-016 | Cambiar la clasificación publica `MovieClassificationChanged`. Las reservas futuras confirmadas no se anulan, pero se avisa al cliente y se revalida la elegibilidad de los tipos de boleto en las ventas nuevas. | Cumplimiento legal sin perjudicar a compras ya hechas. | F2 | Evento + Bookings/Notifications |
| RN-MOV-017 | Solo un borrador que **nunca** se programó puede borrarse físicamente. El resto se archiva. | Integridad histórica de ventas y reportes. | MVP | Agregado:Movie + App |
| RN-MOV-018 | Una película archivada puede restaurarse a `Published` (reestreno) por un usuario con rol `ContentManager`. | Reestrenos y ciclos de clásicos. | MVP | Agregado:Movie |
| RN-MOV-019 | Los países se guardan como códigos ISO 3166-1 alfa-2 (pueden ser varios) y el idioma original como ISO 639-1. | Datos normalizados para filtros y reportes. | MVP | VO |
| RN-MOV-020 | En el reparto, `(PersonName, Role)` es único por película. `CharacterName` solo aplica a `Actor`. | Evita duplicados en la ficha. | F2 | Agregado:Movie |
| RN-MOV-021 | La cartelera y la búsqueda públicas solo muestran películas `Published`. El backoffice ve todas. | No exponer borradores ni películas archivadas. | MVP | Read model / consultas |
| RN-MOV-022 | La búsqueda pública no distingue mayúsculas ni acentos y busca en el título local y en el original. | Experiencia de búsqueda en español. | MVP | Read model (Postgres `unaccent` + `ILIKE` o FTS) |
| RN-MOV-023 | La distribuidora es obligatoria para publicar si `{RequireDistributor}` = true. | La necesitan los reportes de taquilla. | F2 | Agregado:Movie + Política |
| RN-MOV-024 | La ventana de exhibición (fechas pactadas con la distribuidora por complejo) se registra y se respeta al programar. | Obligación contractual. | F2 | Showtimes (`FilmBooking`) |

### 7.2 Complejos, salas y layouts (RN-VEN)

| ID | Regla | Justificación de negocio | Prioridad | Dónde vive |
|---|---|---|---|---|
| RN-VEN-001 | Cada complejo tiene una `TimeZoneId` IANA válida y obligatoria. | Todas las horas de función son locales al complejo. | MVP | Agregado:Cinema |
| RN-VEN-002 | El `Code` del complejo es único. El nombre también lo es dentro del exhibidor. | Identificación operativa y en reportes. | MVP | App + BD |
| RN-VEN-003 | El horario operativo se define por día de la semana. El cierre puede ser posterior a la medianoche (p. ej. 11:00–02:00). | Funciones de trasnoche. | MVP | Agregado:Cinema |
| RN-VEN-004 | El nombre o número de sala es único dentro del complejo. | Señalización y boletos. | MVP | App + BD |
| RN-VEN-005 | Toda sala declara los formatos que soporta (al menos `2D`). | Una función 3D o IMAX solo puede ir en salas equipadas. | MVP | Agregado:Auditorium |
| RN-VEN-006 | Un layout publicado tiene al menos una butaca vendible. | Cordura. | MVP | Agregado:SeatLayout |
| RN-VEN-007 | Dentro de un layout, `(RowLabel, Number)` es único y `SeatId` también. | Evita butacas duplicadas en el mapa. | MVP | Agregado:SeatLayout |
| RN-VEN-008 | Dos butacas no pueden ocupar la misma posición de la cuadrícula. | Mapa coherente para la interfaz. | MVP | Agregado:SeatLayout |
| RN-VEN-009 | Una `LoveSeat` (doble) se modela como dos butacas emparejadas que **se venden juntas** (dos boletos). | Experiencia de pareja; evita vender media butaca doble. | F2 | Agregado:SeatLayout + SeatSelectionPolicy |
| RN-VEN-010 | Cada `WheelchairSpace` debe tener al menos una `Companion` contigua emparejada. | Accesibilidad y buenas prácticas normativas. | MVP | Agregado:SeatLayout |
| RN-VEN-011 | Un layout publicado es **inmutable**. Cualquier cambio crea una versión nueva (`Draft`) que se publica después. | Las funciones ya vendidas deben conservar el mapa con el que se vendieron. | MVP | Agregado:SeatLayout |
| RN-VEN-012 | Las funciones nuevas usan la versión vigente del layout. Las existentes **conservan** su versión salvo una migración explícita, y solo sin ventas o reubicando a los clientes (F2). | Consistencia con lo vendido. | MVP | Showtimes + Bookings |
| RN-VEN-013 | Una sala en `UnderMaintenance` no admite funciones nuevas dentro de su ventana de mantenimiento. Si se programa mantenimiento sobre funciones existentes, se listan como conflicto para cancelarlas o moverlas. | Operación realista. | MVP | Agregado:Auditorium + Showtimes |
| RN-VEN-014 | Una sala solo puede darse de baja (`Inactive`) si no tiene funciones futuras publicadas. | Evita funciones en salas inexistentes. | MVP | ServicioDominio |
| RN-VEN-015 | El gerente puede bloquear butacas concretas de forma permanente en el layout (avería) o puntual en una función (house seats, prensa). | Operación diaria. | MVP (puntual) / F2 (permanente con versión) | Bookings (puntual) / Cinemas (permanente) |
| RN-VEN-016 | La capacidad de la sala es el número de butacas vendibles, contando los espacios para silla de ruedas como plazas. | Base del % de ocupación y del aforo legal. | MVP | Derivado |
| RN-VEN-017 | El número de una butaca sale de su **columna**, desde la izquierda o desde la derecha según la sala. Un pasillo (columna vacía en todas las filas) no gasta número; un hueco suelto, sí. Se pueden saltar letras de fila, como I y O. | El rótulo del boleto debe coincidir con el de la sala, que muchas veces tiene filas incompletas ([09 §4](09-demo-visual-y-flujo-de-reserva.md#4-una-sala-es-un-texto)). | MVP | Agregado:SeatLayout |

### 7.3 Programación de funciones (RN-SHW)

| ID | Regla | Justificación de negocio | Prioridad | Dónde vive |
|---|---|---|---|---|
| RN-SHW-001 | Una función solo puede programarse para una película `Published`. | No se vende lo que no está en el catálogo. | MVP | ServicioDominio:ShowtimeSchedulingPolicy (MovieSnapshot) |
| RN-SHW-002 | La fecha local de la función debe ser ≥ `LocalReleaseDate`, salvo que la función esté marcada `IsPremiere` (preestreno autorizado). | Respeta la fecha de estreno pactada con la distribuidora. | MVP | ServicioDominio |
| RN-SHW-003 | Si existe ventana de exhibición (`FilmBooking`) para el complejo, la función debe caer dentro de ella. | Obligación contractual. | F2 | ServicioDominio |
| RN-SHW-004 | La sala debe estar `Active`, no estar en mantenimiento en ese intervalo y soportar el `ProjectionFormat` de la función. | Viabilidad técnica. | MVP | ServicioDominio (AuditoriumSnapshot) |
| RN-SHW-005 | Tiempos: `FeatureStartsAt = StartsAt + AdsAndTrailersMinutes`, `EndsAt = FeatureStartsAt + Runtime`, `OccupiedUntil = EndsAt + CleaningMinutes`. Los valores por defecto salen de `{DefaultAdsAndTrailersMinutes}` y `{DefaultCleaningMinutes}` (por complejo o por tipo de sala). | Modelo realista de ocupación de sala. | MVP | Agregado:Showtime |
| RN-SHW-006 | **No hay solapes:** en una misma sala, los intervalos `[StartsAt, OccupiedUntil)` de funciones `Draft` o `Published` no pueden intersectarse. | Regla operativa básica: dos películas a la vez en una sala son imposibles. | MVP | ServicioDominio + **BD (EXCLUDE con `tstzrange`)** |
| RN-SHW-007 | `StartsAt` debe estar dentro del horario operativo del complejo para ese día. `OccupiedUntil` puede superar el cierre como máximo `{MaxOverrunAfterClosingMinutes}`. | Personal y seguridad. | MVP | ServicioDominio |
| RN-SHW-008 | `StartsAt` está alineado a múltiplos de `{StartTimeGranularityMinutes}` (p. ej. 5 min). | Horarios limpios y legibles. | MVP | Agregado:Showtime |
| RN-SHW-009 | No se programan funciones en el pasado, ni con menos de `{MinLeadTimeMinutes}` de antelación salvo con un permiso especial. | Hace falta tiempo para venderlas. | MVP | Agregado:Showtime |
| RN-SHW-010 | La versión (audio y subtítulos) es obligatoria. El audio es ISO 639-1. Si `Kind = Subtitled`, el idioma de subtítulos es obligatorio. | El cliente debe saber qué compra (DOB/SUB). | MVP | VO ShowtimeVersion |
| RN-SHW-011 | `BusinessDate` = fecha local de `StartsAt`, salvo que la hora local sea anterior a `{BusinessDayCutoffTime}` (p. ej. 05:00): en ese caso pertenece al día anterior. | Una función a las 00:30 del sábado es la trasnoche del viernes, tanto en la cartelera como en los reportes. | MVP | Agregado:Showtime |
| RN-SHW-012 | La ventana de venta por defecto abre al publicar la función (o en `PresaleOpensAt` si es preventa) y cierra **online** en `StartsAt + {OnlineSalesCloseOffsetMinutes}` y en **taquilla** en `StartsAt + {BoxOfficeSalesCloseOffsetMinutes}`. | Durante la publicidad aún se puede comprar. Taquilla tiene más margen. | MVP | VO SalesWindow |
| RN-SHW-013 | La venta no puede abrir antes de `{MaxPresaleDays}` días antes de la función. | Control comercial y de precios. | F2 | Agregado:Showtime |
| RN-SHW-014 | Para publicar una función debe haber una tarifa que la cubra: el motor de precios devuelve un precio para al menos `ADULT` en la combinación de formato, sala, día y franja. | No puede publicarse algo que no se puede cobrar. | MVP | ServicioDominio (consulta a Pricing) |
| RN-SHW-015 | Una función queda ligada a la `LayoutVersionId` vigente al publicarse. | Inventario estable (RN-VEN-011). | MVP | Agregado:Showtime |
| RN-SHW-016 | Una función `Draft` puede editarse libremente (con revalidación) o borrarse. | Flujo de planificación. | MVP | Agregado:Showtime |
| RN-SHW-017 | En una función `Published` **sin ventas** se puede cambiar la hora, la sala o la versión, revalidando todas las reglas. | Corrección de errores de programación. | MVP | Agregado:Showtime + ServicioDominio |
| RN-SHW-018 | En una función `Published` **con ventas**, cualquier cambio de hora, sala, versión o formato es una **reprogramación**: exige un motivo, notifica a los compradores y les ofrece reembolso total, incluidos los cargos. Si cambia de sala, la reubicación de butacas se resuelve aparte (F2). En el MVP solo se permite cancelar, no reprogramar con ventas. | Protección del consumidor. | F2 (MVP: bloquear) | Agregado:Showtime + saga |
| RN-SHW-019 | Cancelar una función exige un motivo (`TechnicalFailure`, `LowAttendance`, `ForceMajeure`, `DistributorRequest`, `Other`) y un usuario autorizado (`CinemaManager`, `Scheduler`). | Trazabilidad. | MVP | Agregado:Showtime |
| RN-SHW-020 | Al cancelar una función **con ventas** se cierra la venta de inmediato, todas sus reservas `Confirmed` pasan a `CancellationRequested`, se reembolsa el **100 % incluidos los cargos por servicio** y se notifica a los clientes. | Cuando cancela el cine, el cliente no debe perder dinero. | MVP | Saga Showtimes→Bookings→Payments→Notifications |
| RN-SHW-021 | No se puede cancelar una función que ya terminó (`Finished`). Una función `InProgress` solo puede cancelarla un `CinemaManager` (p. ej. por avería) y el reembolso es el mismo que en RN-SHW-020. | Coherencia temporal. | MVP | Agregado:Showtime |
| RN-SHW-022 | Escalonar inicios: dos funciones del mismo complejo no deberían empezar con menos de `{MinStaggerBetweenStartsMinutes}` de diferencia. Es una advertencia, no un bloqueo. | Evita aglomeraciones en el vestíbulo y la dulcería. | F2 | Política (warning) |
| RN-SHW-023 | La duración usada para calcular `EndsAt` es la de la película **en el momento de programar** (snapshot). Si cambia, se aplica RN-MOV-015. | Estabilidad. | MVP | Agregado:Showtime |
| RN-SHW-024 | Si la película se archiva, Programación impide funciones nuevas y aplica RN-MOV-014 a las existentes. | Consistencia con el catálogo. | MVP | Handler de integración |
| RN-SHW-025 | Copiar la programación de una semana a la siguiente revalida cada función y devuelve un informe de conflictos. | Productividad del programador. | F2 | App |
| RN-SHW-026 | La programación pública solo muestra funciones `Published` con venta abierta (o próxima a abrir) y no terminadas. | Experiencia del cliente. | MVP | Read model |

### 7.4 Tarifas (RN-PRC)

| ID | Regla | Justificación de negocio | Prioridad | Dónde vive |
|---|---|---|---|---|
| RN-PRC-001 | Todo importe es `Money` (decimal + ISO 4217). Nunca se usa `float`. Se redondea a la unidad menor de la moneda con `{RoundingMode}` (por defecto *half-up*). El precio puede redondearse a un incremento mayor, como el peso entero, según `{RoundingIncrement}`. | Exactitud contable. | MVP | VO Money |
| RN-PRC-002 | Un complejo tiene una sola moneda. Una reserva no mezcla monedas. | Simplicidad y cumplimiento. | MVP | Agregado:PriceList / Booking |
| RN-PRC-003 | El precio base de un boleto depende de: complejo, formato de proyección, tipo de sala, tipo de butaca, tipo de boleto, día de la semana (el de `BusinessDate`, RN-SHW-011: la función de las 00:15 del miércoles paga tarifa de martes), franja horaria (según la hora **local** de `StartsAt`), festivos y canal. | Así fijan precios las cadenas. | MVP (formato, butaca, boleto, día, franja) / F2 (festivos, canal) | PriceRule + PricingEngine |
| RN-PRC-004 | Gana la regla **más específica**. A igual especificidad, gana la de mayor `Priority`. Dos reglas con la misma especificidad y prioridad que coinciden son un error de configuración y se detectan al publicar el tarifario. | Determinismo. | MVP | PricingEngine + validación de PriceList |
| RN-PRC-005 | Los tarifarios tienen vigencia (`ValidFrom`/`ValidTo`) y versiones. En un mismo complejo y fecha solo hay un tarifario `Published` vigente. Publicar uno nuevo con fecha futura no altera las ventas ya hechas. | Auditoría y cambios de precio planificados. | MVP | Agregado:PriceList |
| RN-PRC-006 | Al bloquear butacas (o al elegir tipos de boleto) se genera un `PriceQuote` que **se congela en la reserva** mientras el bloqueo esté vigente. Si cambia el tarifario durante el bloqueo, se respeta el precio cotizado. | Lo que el cliente ve es lo que paga. | MVP | Booking (snapshot) |
| RN-PRC-007 | Si el bloqueo expira y el cliente vuelve a seleccionar, se cotiza de nuevo con el tarifario vigente. | Coherencia. | MVP | App |
| RN-PRC-008 | Tipos de boleto del MVP: `ADULT` (siempre disponible), `CHILD` (edad ≤ `{ChildMaxAge}`), `SENIOR` (edad ≥ `{SeniorMinAge}`), `STUDENT` (F2, requiere documento), `COMPANION` (acompañante de persona con discapacidad, si la normativa local lo contempla) y `COMPLIMENTARY` (cortesía, solo personal autorizado). | Estructura tarifaria estándar. | MVP / F2 | Agregado:TicketType |
| RN-PRC-009 | Un tipo de boleto **no es elegible** si su rango de edad es incompatible con la clasificación restrictiva de la película. Ejemplo: no se vende `CHILD` (≤ 11) para una película "18 restringida". | Cumplimiento legal y coherencia. | MVP | PricingEngine/Bookings (política de elegibilidad) |
| RN-PRC-010 | Los descuentos por tipo de boleto que requieren acreditación (edad, estudiante, discapacidad) muestran el aviso "se solicitará identificación en la entrada" y quedan marcados en el boleto para que el acomodador los verifique. | Control del fraude en tarifas reducidas. | MVP (aviso) / F2 (verificación en la app de puerta) | UI + Ticket |
| RN-PRC-011 | El recargo por tipo de butaca (VIP, preferente, movimiento) se suma al precio del tipo de boleto, salvo que el tarifario defina un precio cerrado para la combinación. | Precio premium por butaca. | MVP | PriceRule |
| RN-PRC-012 | Los días de descuento y las franjas (matiné, trasnoche) se configuran como reglas, no como código. | Cambian a menudo por marketing. | MVP | PriceRule |
| RN-PRC-013 | El cargo por servicio online se aplica por boleto o por pedido según `{ServiceFeeMode}`. **No** se aplica en taquilla. Su reembolsabilidad sigue RN-PAY-016 y RN-PAY-017. | Práctica común en la venta online. | MVP | FeePolicy |
| RN-PRC-014 | Los precios se muestran **con impuestos incluidos** si `{PricesIncludeTax}` = true (lo habitual para el consumidor en Latinoamérica y Europa). El desglose de impuestos se calcula para la factura o el comprobante. | Transparencia y cumplimiento. | MVP | TaxPolicy + PricingEngine |
| RN-PRC-015 | El total de la reserva es la suma de los precios de las líneas, más los cargos, menos los descuentos. Nunca puede ser negativo. | Integridad. | MVP | Agregado:Booking |
| RN-PRC-016 | Las cortesías (`COMPLIMENTARY`) tienen precio 0, requieren un permiso y un motivo, y cuentan como admisión con precio 0 en los reportes. | Control de cortesías (muy auditado por las distribuidoras). | F2 | Bookings + Users |
| RN-PRC-017 | El "precio desde" que se muestra en la cartelera es el mínimo de `ADULT` para la función. | Expectativa de precio honesta. | MVP | Read model |
| RN-PRC-018 | Una cotización caduca a la vez que el bloqueo (`ValidUntil = HoldExpiresAt`). | Evita reutilizar precios viejos. | MVP | VO PriceQuote |
| RN-PRC-019 | Los cambios en tarifarios, cargos e impuestos quedan auditados (quién, cuándo, antes y después). | Control interno. | MVP | Shared (auditoría) |
| RN-PRC-020 | Los códigos promocionales y descuentos bancarios se aplican **después** del precio base y antes de impuestos (si los precios no incluyen impuestos), con límites de uso. | Promociones controladas. | F3 | Promotions |
| RN-PRC-021 | Al publicar un tarifario se **avisa** si algún boleto reducido (`CHILD`, `SENIOR`, `COMPANION`) sale más caro que `ADULT` en la misma función y butaca. Es un aviso, no un bloqueo. | Una oferta creada solo para adultos deja al niño pagando más. Pasó en la propia demo. | MVP | Validación de PriceList |

### 7.5 Reservas, bloqueos e inventario de butacas (RN-RES)

| ID | Regla | Justificación de negocio | Prioridad | Dónde vive |
|---|---|---|---|---|
| RN-RES-001 | Solo pueden bloquearse butacas de una función `Published` con la venta **abierta para el canal** (RN-SHW-012). | No se vende fuera de la ventana. | MVP | Agregado:Booking + ShowtimeSnapshot |
| RN-RES-002 | **Ninguna butaca se vende dos veces:** para cada `(ShowtimeId, SeatId)` hay como máximo una asignación vigente (`Held` no expirada, `Sold` o `Blocked`). | Es la regla más crítica del sistema. | MVP | ServicioDominio + **BD (índice único)** |
| RN-RES-003 | La adquisición de butacas es **atómica**: o se bloquean todas las butacas pedidas o ninguna. Si alguna está ocupada, se informa de cuáles. | Un grupo no debe quedar separado a medias. | MVP | App (transacción) + BD |
| RN-RES-004 | El bloqueo dura `{HoldTtlMinutes}` (por defecto 8). Al vencer, las butacas vuelven a estar disponibles **sin esperar a ningún trabajo programado**: una asignación `Held` con `HeldUntil < now` se considera libre y se sobrescribe en la siguiente adquisición. | Liberación inmediata y robusta. | MVP | Política + BD |
| RN-RES-005 | Un proceso periódico (cada `{HoldSweepIntervalSeconds}`) marca como `Expired` las reservas vencidas y emite `BookingExpired`. Sirve para la limpieza y la notificación, no para la corrección. | Higiene de datos. | MVP | Worker |
| RN-RES-006 | Al iniciar el pago (`StartCheckout`), el bloqueo se extiende **una sola vez** hasta `max(HoldExpiresAt, now + {PaymentHoldExtensionMinutes})`, sin superar el cierre de venta del canal más `{PaymentGraceMinutes}`. | Evita perder las butacas mientras se completa 3DS. | MVP | Agregado:Booking |
| RN-RES-007 | Máximo `{MaxTicketsPerBooking}` (por defecto 10) boletos por reserva online. En taquilla el límite es `{MaxTicketsPerBookingBoxOffice}` (por defecto 20). Los grupos más grandes pasan por ventas corporativas (F3). | Anti-acaparamiento y reventa. | MVP | SeatSelectionPolicy |
| RN-RES-008 | Un mismo cliente o sesión tiene como máximo **una reserva `Held` activa por función**. Una nueva selección sustituye a la anterior y libera sus butacas. | Evita que un usuario bloquee media sala abriendo varias pestañas. | MVP | App + Agregado:Booking |
| RN-RES-009 | Límite de reservas `Held` simultáneas por cliente, IP o dispositivo en todo el sistema: `{MaxConcurrentHoldsPerCustomer}` (por defecto 3), con límite de peticiones. | Mitigación de bots. | F2 | Política + infraestructura |
| RN-RES-010 | **Regla de butaca huérfana** (configurable, `{PreventOrphanSeats}`): una selección no puede dejar una butaca libre aislada entre la selección y otra butaca ocupada o el borde de la fila o pasillo, salvo que no exista alternativa contigua. | Maximiza la ocupación vendible. | F2 | SeatSelectionPolicy |
| RN-RES-011 | Butacas de una misma reserva: se recomiendan contiguas, pero no se obliga. | Libertad del cliente. | MVP | UI |
| RN-RES-012 | Un `WheelchairSpace` solo se asigna si el cliente declara que lo necesita (casilla obligatoria) y se le asigna el tipo de boleto correspondiente. La `Companion` emparejada solo se vende junto con su espacio. Si ese espacio **ya está ocupado**, se vende a quien declare que acompaña a esa persona. Una `Companion` sin pareja se vende como una butaca normal. | Garantiza la disponibilidad para quien la necesita. | MVP | SeatSelectionPolicy |
| RN-RES-013 | Liberación de plazas accesibles: si `{ReleaseAccessibleSeatsMinutesBefore}` > 0, los espacios y acompañantes no vendidos se liberan para la venta general esos minutos antes del inicio. | Equilibrio entre ocupación y accesibilidad (política del exhibidor). | F2 | Política |
| RN-RES-014 | Las `LoveSeat` emparejadas se bloquean y venden juntas (dos líneas). | Integridad física de la butaca doble. | F2 | SeatSelectionPolicy |
| RN-RES-015 | Cada línea de la reserva tiene **exactamente un** tipo de boleto elegible (RN-PRC-008, RN-PRC-009). El número de líneas coincide con el de butacas. | Una persona por butaca. | MVP | Agregado:Booking |
| RN-RES-016 | Para películas con clasificación **restringida**, antes de pagar el cliente acepta un aviso ("Se exigirá identificación; no se permitirá el acceso a menores de X años"). La aceptación queda registrada en la reserva. | Cumplimiento y reducción de disputas. | MVP | Agregado:Booking |
| RN-RES-017 | Si la clasificación es `AccompaniedBelowAge` (p. ej. menores de 15 acompañados de un adulto), una reserva con boletos `CHILD` debe incluir al menos un `ADULT` o `SENIOR`. | Cumplimiento legal. | MVP | SeatSelectionPolicy / Booking |
| RN-RES-018 | La reserva solo pasa a `Confirmed` tras `PaymentSucceeded` por el **importe exacto** y en la **moneda** de la reserva (o con total 0, si es cortesía). Al confirmar, las asignaciones pasan de `Held` a `Sold` y se emiten los boletos. Todo en la misma transacción. | Consistencia entre el dinero y el inventario. | MVP | Agregado:Booking + App |
| RN-RES-019 | **Pago tardío:** si llega `PaymentSucceeded` después de vencer el bloqueo, se intenta **re-adquirir** las mismas butacas. Si siguen libres, se confirma. Si no, la reserva pasa a `ConfirmationFailed` y se reembolsa automáticamente el 100 % (RN-PAY-012). Nunca se ofrecen otras butacas sin el consentimiento del cliente. | Nadie paga sin recibir lo que eligió. | MVP | Saga Bookings↔Payments |
| RN-RES-020 | Un pago fallido devuelve la reserva a `Held` si el bloqueo sigue vigente. Se permiten como máximo `{MaxPaymentAttemptsPerBooking}` intentos (por defecto 3). | Reintentos razonables y anti-fraude. | MVP | Agregado:Booking |
| RN-RES-021 | El `BookingCode` es único, tiene 6 a 8 caracteres alfanuméricos en mayúsculas y no usa caracteres ambiguos (0/O, 1/I/L). | Atención al cliente por teléfono o en mostrador. | MVP | Agregado:Booking |
| RN-RES-022 | Las reservas de invitados exigen un correo válido. El teléfono es opcional u obligatorio según `{GuestPhoneRequired}`. | Entrega del boleto y contacto ante incidencias. | MVP | Agregado:Booking |
| RN-RES-023 | **Cancelación por el cliente:** solo si `{CustomerCancellationEnabled}` y faltan más de `{CustomerCancellationDeadlineMinutes}` (por defecto 120) para `StartsAt`, y ningún boleto tiene check-in. En el MVP se cancela la reserva completa (no boletos sueltos). | Política comercial habitual y configurable. | MVP | RefundPolicy + Agregado:Booking |
| RN-RES-024 | Al cancelar una reserva antes del inicio, sus butacas vuelven a estar **disponibles** y sus boletos se anulan (`Voided`). | Se vuelven a vender. | MVP | Agregado:Booking + inventario |
| RN-RES-025 | Cuando el cine cancela una función (RN-SHW-020), todas sus reservas se cancelan con reembolso total y las butacas **no** se liberan, porque la función deja de estar a la venta. | Coherencia. | MVP | Saga |
| RN-RES-026 | Una reserva `Confirmed` es inmutable en butacas e importes. Los cambios de butaca o de función se hacen mediante un **canje** (F2): cancelación más una reserva nueva, con diferencia de precio. | Trazabilidad contable. | MVP (inmutable) / F2 (canje) | Agregado:Booking |
| RN-RES-027 | El gerente puede bloquear o liberar butacas de una función (`Blocked`) solo si no están `Held` ni `Sold`. | Operación (house seats). | MVP | Inventario |
| RN-RES-028 | La disponibilidad mostrada es informativa. La fuente de verdad es el intento de bloqueo, de modo que dos clientes pueden ver la misma butaca libre y solo uno la obtiene. | Expectativa correcta en concurrencia. | MVP | UI + App |
| RN-RES-029 | Las operaciones `HoldSeats`, `StartCheckout` y `Cancel` aceptan `Idempotency-Key`: repetir la misma petición devuelve el mismo resultado sin duplicar efectos. | Reintentos de red y doble clic. | MVP | App |
| RN-RES-030 | Venta en taquilla: el mismo agregado `Booking` con `Channel = BoxOffice` y pago en efectivo o datáfono. El bloqueo es corto, de `{BoxOfficeHoldTtlMinutes}` (por defecto 3). El taquillero solo vende en sus complejos asignados. | Una única fuente de inventario para todos los canales. | F2 | Agregado:Booking + Users |

### 7.6 Boletos y control de acceso (RN-TKT)

| ID | Regla | Justificación de negocio | Prioridad | Dónde vive |
|---|---|---|---|---|
| RN-TKT-001 | Se emite un `Ticket` por butaca y persona al confirmar la reserva. | Unidad de acceso y de reporte. | MVP | Agregado:Booking |
| RN-TKT-002 | Cada boleto tiene un `Token` QR único, opaco y no adivinable: al menos 128 bits aleatorios, o un payload firmado con HMAC (ticketId, showtimeId) que permita la validación sin conexión en F2. No debe contener datos personales. | Antifalsificación y privacidad. | MVP | Agregado:Booking (Ticket) |
| RN-TKT-003 | Un boleto solo puede validarse **una vez** (`Issued → CheckedIn`). Un segundo intento devuelve "YA UTILIZADO" con la hora y la puerta del primer uso. | Evita compartir capturas del QR. | MVP | Agregado + **BD (unicidad de check-in por ticketId)** |
| RN-TKT-004 | El check-in solo es válido desde `StartsAt - {CheckInOpensMinutesBefore}` (por defecto 60) hasta `StartsAt + {CheckInClosesMinutesAfter}` (por defecto 30). Fuera de ese intervalo se responde "FUERA DE HORARIO". | Evita usar un boleto en otra función. | MVP | Política |
| RN-TKT-005 | El check-in valida que el boleto pertenezca a una función **del complejo** del validador (y opcionalmente de la sala de su puerta). | Evita entrar a otra sala o a otro complejo. | MVP | App + Users (alcance) |
| RN-TKT-006 | Un boleto `Voided` (reserva cancelada o reembolsada) o de una función cancelada se rechaza con un motivo claro. | Control. | MVP | Agregado |
| RN-TKT-007 | Los boletos con tipo que requiere acreditación (`CHILD`, `SENIOR`, `STUDENT`, `COMPANION`) y los de películas restringidas muestran un **aviso de verificación** al acomodador. | Control de tarifas reducidas y de edad. | MVP (aviso) | App de puerta |
| RN-TKT-008 | Cada intento de validación (válido o no) se registra (`CheckInAttempt`) con usuario, dispositivo y resultado. | Auditoría y detección de fraude. | MVP | Bookings |
| RN-TKT-009 | Los boletos sin check-in al terminar la función se consideran `Expired` (no-show). No son reembolsables. | Métrica de asistencia real. | MVP (derivado) | Read model |
| RN-TKT-010 | La reentrada no está permitida por defecto (`{AllowReEntry}` = false). Si se habilita, se registra una salida y una entrada. | Política del complejo. | F3 | Política |
| RN-TKT-011 | El boleto puede reenviarse por correo al titular, pero el token no cambia. Si se sospecha fraude, se puede **regenerar** el token, lo que invalida el anterior (acción de soporte). | Atención al cliente segura. | F2 | Agregado + Users |
| RN-TKT-012 | Validación sin conexión: los dispositivos de puerta descargan la lista de boletos de las funciones de la próxima `{OfflineSyncWindowHours}` horas y sincronizan los check-ins. Los conflictos se resuelven por la marca de tiempo más temprana y se marcan para revisión. | Continuidad ante caídas de red. | F3 | App de puerta |

### 7.7 Pagos y reembolsos (RN-PAY)

| ID | Regla | Justificación de negocio | Prioridad | Dónde vive |
|---|---|---|---|---|
| RN-PAY-001 | El importe y la moneda del pago se toman **de la reserva** en el servidor. Nunca del cliente. | Evita la manipulación del precio. | MVP | App + Agregado:Payment |
| RN-PAY-002 | Cada creación de pago lleva una `IdempotencyKey` derivada de `(BookingId, número de intento)`, que se propaga también a la pasarela. Repetirla devuelve el mismo pago. | Evita cobros duplicados. | MVP | Agregado:Payment + **BD (único)** |
| RN-PAY-003 | Una reserva tiene como máximo **un pago en curso** (`Created`, `RequiresAction` o `Processing`) a la vez. | Evita dobles cargos. | MVP | ServicioDominio + BD (índice parcial) |
| RN-PAY-004 | Si llegan dos pagos `Succeeded` para la misma reserva (carrera o doble envío), el segundo se reembolsa automáticamente. | Protección del cliente. | MVP | Saga |
| RN-PAY-005 | El estado definitivo del pago se determina por el **webhook firmado** del proveedor o por una consulta de servidor a servidor. **Nunca** por la redirección del navegador. | Seguridad. | MVP | ACL Payments |
| RN-PAY-006 | Los webhooks se verifican por firma y se deduplican por `ProviderEventId`, en una bandeja de entrada idempotente. Pueden llegar desordenados: las transiciones de estado son monotónicas (no se retrocede de `Succeeded`). | Robustez ante reintentos del proveedor. | MVP | Payments |
| RN-PAY-007 | En la venta online, el MVP solo admite **métodos síncronos** (tarjeta, wallets con confirmación inmediata). Los métodos asíncronos (transferencia, efectivo en tiendas) quedan fuera porque su confirmación puede tardar más que el bloqueo. | Coherencia con el bloqueo de butacas. | MVP | Política |
| RN-PAY-008 | Captura inmediata (venta). Autorizar y capturar por separado solo si la pasarela lo exige. | Simplicidad y conciliación. | MVP | Payments |
| RN-PAY-009 | Un intento de pago caduca a los `{PaymentAttemptTtlMinutes}` sin resultado. Al caducar, se cancela en la pasarela si es posible. | Higiene. | MVP | Payments + worker |
| RN-PAY-010 | Si la reserva expira o se abandona con un pago en curso, se intenta cancelar ese pago. Si aun así se cobra, se aplica RN-RES-019. | Nadie paga por nada. | MVP | Saga |
| RN-PAY-011 | El reembolso nunca supera lo cobrado menos lo ya reembolsado. | Integridad. | MVP | Agregado:Payment/Refund |
| RN-PAY-012 | **Reembolso por pago tardío o confirmación fallida:** 100 % automático, sin intervención humana. | Protección del consumidor. | MVP | Saga |
| RN-PAY-013 | **Reembolso por cancelación del cine:** 100 %, cargos incluidos, automático y al medio de pago original. | Protección del consumidor. | MVP | Saga |
| RN-PAY-014 | Los reembolsos se hacen al **medio de pago original**. El reembolso en saldo, monedero o vale es opción del cliente (F3). | Normativa habitual y menos fraude. | MVP | Payments |
| RN-PAY-015 | Los reembolsos usan `IdempotencyKey` (`RefundRequestId`) y se reintentan automáticamente hasta `{RefundMaxRetries}` veces. Después pasan a `ManualReview` (Finanzas). | Fiabilidad. | MVP | Agregado:Refund |
| RN-PAY-016 | **Reembolso por cancelación del cliente:** precio de los boletos al 100 %. El cargo por servicio es reembolsable según `{ServiceFeeRefundableOnCustomerCancel}` (por defecto false). | Política comercial habitual y configurable. | MVP | RefundPolicy |
| RN-PAY-017 | La política de reembolso aplicada (versión y parámetros) se guarda en la reserva al confirmarla. Si la política cambia después, aplica la vigente al comprar. | Lo que se aceptó al comprar es lo que vale. | MVP | Booking (snapshot de política) |
| RN-PAY-018 | Un reembolso manual o de buena voluntad (`Goodwill`) requiere el rol `SupportAgent` o `Finance`, un motivo y un límite de importe por rol (`{GoodwillRefundLimit}`). | Control interno. | F2 | Payments + Users |
| RN-PAY-019 | Conciliación diaria: los pagos y reembolsos del sistema se comparan con el reporte de la pasarela y las diferencias se alertan. | Control financiero. | F2 | Payments (worker) |
| RN-PAY-020 | Nunca se almacenan datos de tarjeta (PAN o CVV). Se usan la tokenización o el checkout alojado de la pasarela (PCI DSS SAQ A). | Cumplimiento PCI. | MVP | Arquitectura |
| RN-PAY-021 | En taquilla, el pago en efectivo registra lo entregado, el cambio y el cierre de caja por turno y taquillero. | Control de caja. | F2 | Payments/BoxOffice |
| RN-PAY-022 | Contracargos (chargebacks): se registran, se vinculan a la reserva y anulan los boletos si aún no se han usado. | Gestión del fraude. | F3 | Payments |
| RN-PAY-023 | La conciliación (RN-PAY-019) va por **día de cobro**. Un cobro que el banco aún no liquida queda `InTransit` y se busca otra vez al día siguiente. Cada diferencia se cierra con una causa: en tránsito, reembolso hecho desde el banco o cobro sin reserva. | El banco corta su día a otra hora que el cine. Sin este estado, cada noche habría diferencias falsas. | F2 | Payments (worker) |

### 7.8 Usuarios, roles y privacidad (RN-USR)

| ID | Regla | Justificación de negocio | Prioridad | Dónde vive |
|---|---|---|---|---|
| RN-USR-001 | Se puede comprar como **invitado** (correo obligatorio) o como **cliente registrado**. Registrarse no es obligatorio para comprar. | Menos fricción en la conversión. | MVP | Bookings + Users |
| RN-USR-002 | El correo de una cuenta es único (sin distinguir mayúsculas) y se verifica antes de poder ver el historial de reservas de invitado vinculadas a ese correo. | Seguridad. | MVP | Agregado:UserAccount |
| RN-USR-003 | Un invitado puede consultar su reserva con `BookingCode` + correo. Las acciones (cancelar) requieren además un enlace firmado enviado al correo. | Autoservicio seguro. | MVP | Bookings + App |
| RN-USR-004 | Las reservas de invitado pueden vincularse a una cuenta creada después con el mismo correo verificado. | Continuidad. | F2 | Users + Bookings |
| RN-USR-005 | Roles: `Customer`, `BoxOfficeClerk`, `Usher`, `CinemaManager`, `Scheduler`, `ContentManager`, `PricingManager`, `Finance`, `SupportAgent` y `Admin`. Una cuenta puede tener varios. | Separación de funciones. | MVP (Customer, Usher, CinemaManager, Scheduler, ContentManager, Admin) / F2 (resto) | Users |
| RN-USR-006 | Los roles operativos (`BoxOfficeClerk`, `Usher`, `CinemaManager`, `Scheduler`) tienen **alcance por complejo**: solo actúan sobre los complejos asignados. `Admin` es global. | Mínimo privilegio en multi-complejo. | MVP | Users + autorización en cada módulo |
| RN-USR-007 | Matriz mínima de permisos: catálogo = `ContentManager`; salas y layouts = `CinemaManager` (su complejo) o `Admin`; programar y publicar funciones = `Scheduler` o `CinemaManager`; cancelar funciones = `CinemaManager`; tarifas = `PricingManager` o `Admin`; check-in = `Usher` o `CinemaManager`; reembolsos manuales = `SupportAgent` o `Finance`. | Control interno. | MVP | Políticas de autorización |
| RN-USR-008 | Toda acción administrativa queda auditada: quién, cuándo, qué, antes y después, y desde dónde. | Trazabilidad y disputas. | MVP | Shared (auditoría) |
| RN-USR-009 | Se registra el consentimiento de términos y de tratamiento de datos (con la versión del texto) en cada compra o registro. El consentimiento de marketing es opcional e independiente. | Normativa de protección de datos: en República Dominicana, la Ley 172-13. | MVP | Users / Bookings |
| RN-USR-010 | Derecho de supresión: al borrar una cuenta se **anonimizan** sus datos personales, pero las reservas, los importes y los boletos se conservan para la contabilidad y los reportes (retención legal `{DataRetentionYears}`). | Cumplimiento del derecho de supresión y de la obligación contable. | F2 | Users + evento `CustomerErased` |
| RN-USR-011 | La fecha de nacimiento es opcional. Si existe, se usa para sugerir tipos de boleto, pero **no** sustituye la verificación en puerta. | Privacidad y experiencia de uso. | F2 | Users |
| RN-USR-012 | Bloqueo de la cuenta tras `{MaxFailedLogins}` intentos fallidos, autenticación de dos factores obligatoria para los roles administrativos y sesiones de personal con caducidad corta. | Seguridad. | MVP (2FA en F2) | Users / IdP |
| RN-USR-013 | El personal no puede comprar con tarifas o cortesías internas para sí mismo sin aprobación. | Fraude interno. | F3 | Políticas |
| RN-USR-014 | El idioma y la zona horaria del usuario solo afectan a la presentación. Las horas de función siempre se muestran en la hora **local del complejo**. | Evita confusiones de horario. | MVP | UI |

### 7.9 Notificaciones (RN-NOT)

| ID | Regla | Prioridad | Dónde vive |
|---|---|---|---|
| RN-NOT-001 | Al confirmar una reserva se envía un correo con el código, la película, el complejo, la sala, la fecha y hora **local**, las butacas, los boletos con QR y el total pagado. Máximo `{ConfirmationEmailSlaSeconds}` tras la confirmación. | MVP | Notifications (consume `BookingConfirmed`) |
| RN-NOT-002 | El envío de notificaciones nunca bloquea ni revierte la confirmación (es asíncrono, con reintentos y cola de mensajes fallidos). | MVP | Notifications |
| RN-NOT-003 | Las notificaciones de cancelación o reprogramación de función son obligatorias (transaccionales) aunque el cliente no acepte marketing. | MVP | Notifications |
| RN-NOT-004 | Recordatorio `{ReminderHoursBefore}` horas antes de la función, si el cliente lo acepta. | F2 | Notifications |
| RN-NOT-005 | El aviso de reembolso indica el importe, el medio y el plazo estimado de acreditación. | MVP | Notifications |
| RN-NOT-006 | Las plantillas se gestionan por idioma y marca, sin cambios de código. | F2 | Notifications |

### 7.10 Reportes (RN-RPT) — F2

| ID | Regla | Prioridad |
|---|---|---|
| RN-RPT-001 | Reporte de taquilla diario por complejo, película, función y tipo de boleto: admisiones, recaudación bruta, impuestos, cargos, cortesías y reembolsos. La fecha que se usa es `BusinessDate`, no la fecha natural. | F2 |
| RN-RPT-002 | Los reportes de una fecha operativa cerrada son **inmutables**. Las correcciones (reembolsos posteriores) se registran como ajustes en la fecha en que ocurren. | F2 |
| RN-RPT-003 | Ocupación = boletos vendidos / capacidad de la función. Asistencia = check-ins / boletos vendidos. | F2 |
| RN-RPT-004 | Reporte para la distribuidora con el porcentaje de alquiler pactado por película y semana (liquidación). | F3 |
| RN-RPT-005 | Un día operativo solo se cierra si no quedan diferencias sin explicar en los cobros de sus reservas. Cerrar y registrar un reembolso de ese día usan el mismo candado, para que ninguno se cuele a mitad. Diseño en [10 §4](10-demos-del-sistema.md#4-lo-nuevo-el-cierre-del-día). | F2 |

### 7.11 Promociones y fidelización (RN-PRO) — F3

| ID | Regla | Prioridad |
|---|---|---|
| RN-PRO-001 | Un código promocional tiene vigencia, usos máximos totales y por cliente, funciones, películas o formatos elegibles, y no se acumula con otros salvo que se indique. | F3 |
| RN-PRO-002 | Las promociones bancarias se validan por BIN de tarjeta en el momento del pago. Si el BIN no es elegible, se re-cotiza antes de cobrar. | F3 |
| RN-PRO-003 | Los puntos de fidelización se acumulan al confirmar la reserva y se revierten si se reembolsa. | F3 |
| RN-PRO-004 | El canje de puntos es un medio de pago (parcial o total) con su propio flujo de reembolso. | F3 |
| RN-PRO-005 | Las membresías o suscripciones (p. ej. N películas al mes) generan boletos con precio 0 contra el saldo de la membresía. | F3 |
| RN-PRO-006 | Los combos de dulcería en el mismo pedido se cobran juntos, pero se reembolsan por separado según su propia política. | F3 |

---

## 8. Políticas transversales

### 8.1 Tiempo, zonas horarias y fecha operativa

- **Almacenamiento:** todos los instantes se guardan en UTC (`timestamptz`). En `Showtime` se guardan además la **hora local** y la `TimeZoneId` del complejo, para mostrarla y para los reportes.
- **Entrada de datos:** el programador introduce la hora **local** del complejo. El servidor la convierte con la base de datos IANA. Ante ambigüedades por cambio de horario (en países con horario de verano, p. ej. España), se rechaza una hora inexistente y se pide confirmación para una hora ambigua.
- **Reloj inyectable:** el dominio no llama a `DateTime.Now`/`UtcNow`. Recibe el instante actual (`TimeProvider`/`Clock`) para que las reglas temporales se puedan probar.
- **Fecha operativa (`BusinessDate`):** se aplica RN-SHW-011. La cartelera "de hoy" muestra las funciones cuya `BusinessDate` es la de hoy, incluidas las trasnoches de después de la medianoche.
- **Semana cinematográfica:** se configura por país con `{FilmWeekStartDay}`. Por defecto empieza el jueves; en muchos países de Latinoamérica los estrenos son en jueves y en España en viernes.

### 8.2 Dinero e impuestos

- Se usa `Money` (decimal + moneda). Las operaciones con monedas distintas lanzan un error de dominio.
- Se redondea **por línea** y luego se suma, para que el total cuadre con la suma de los boletos impresos.
- Los impuestos se calculan con `TaxPolicy` versionada. El desglose se guarda en la reserva, que no se recalcula después.
- La facturación electrónica es un **requisito legal**. En República Dominicana es el e-CF de la DGII (Ley 32-23), y va en F2: hace falta antes de vender de verdad ([08 §4](08-republica-dominicana-y-erp.md#4-factura-electrónica-e-cf)).

### 8.3 Concurrencia y consistencia

| Recurso disputado | Mecanismo recomendado |
|---|---|
| Butaca de una función | Fila `seat_allocations` con **índice único** `(showtime_id, seat_id)`. La adquisición se hace en una transacción: (1) borrar o expirar las asignaciones `Held` vencidas de esas butacas, (2) insertar las nuevas. Una violación de unicidad significa que la butaca está ocupada. No hacen falta bloqueos distribuidos para que sea correcto. Redis queda como optimización en F2/F3 para disponibilidad en tiempo real. |
| Sala en un intervalo de tiempo | Restricción `EXCLUDE USING gist (auditorium_id WITH =, occupancy WITH &&)` sobre `tstzrange(starts_at, occupied_until)` para funciones no canceladas, más la validación en el servicio de dominio para dar un mensaje amigable. |
| Reserva (`Booking`) | Concurrencia optimista (columna `version`/`xmin`). Los handlers de pago y expiración reintentan ante conflicto. |
| Pago | `IdempotencyKey` única. Un solo pago en curso por reserva (índice parcial único). |
| Check-in | Inserción en `check_ins` con unicidad por `ticket_id`. El segundo intento falla de forma determinista. |
| Contadores (disponibilidad, agotado) | Se derivan de `seat_allocations` (`COUNT`) y se cachean en el read model. Nunca se usan como fuente de verdad. |

### 8.4 Idempotencia

- Los comandos de cliente que crean o mueven dinero o inventario (`HoldSeats`, `StartCheckout`, `CancelBooking`, `CreatePayment`, `RequestRefund`) aceptan la cabecera `Idempotency-Key` y guardan la respuesta durante `{IdempotencyRetentionHours}`.
- Los consumidores de eventos de integración son idempotentes (tabla de eventos procesados por `EventId`).
- Los webhooks de la pasarela se deduplican por `ProviderEventId`.

### 8.5 Auditoría y borrado

- Toda entidad tiene `CreatedAt`, `CreatedBy`, `UpdatedAt` y `UpdatedBy`.
- Las acciones sensibles (precios, cancelaciones, reembolsos, cortesías, bloqueos de butacas, cambios de rol) generan un **registro de auditoría** inmutable con el estado anterior y posterior.
- **No hay borrados físicos** de entidades con historial comercial (películas programadas, salas con funciones, funciones con ventas, reservas, pagos). Se usan estados (`Archived`, `Inactive`, `Cancelled`).

### 8.6 Localización

- La interfaz está en español por defecto (`{DefaultLocale}` = `es-DO`) y preparada para i18n.
- Los mensajes de error de dominio llevan un **código estable** (p. ej. `Booking.Seat.AlreadyTaken`). La traducción se hace en la capa de presentación.

---

## 9. Casos límite y escenarios de concurrencia

| # | Escenario | Riesgo | Comportamiento esperado | Mecanismo y reglas |
|---|---|---|---|---|
| E-01 | Dos usuarios eligen la misma butaca al mismo tiempo | Doble venta | Solo una transacción inserta la asignación. La otra recibe `409 Booking.Seat.AlreadyTaken` con la lista de butacas en conflicto y la interfaz refresca el mapa. | Índice único (RN-RES-002, RN-RES-003, RN-RES-028) |
| E-02 | El usuario A tiene un bloqueo que vence mientras B intenta coger esas butacas | Bloqueo zombi | Si `HeldUntil < now`, B obtiene las butacas aunque el proceso de limpieza no haya pasado todavía. | RN-RES-004 |
| E-03 | El pago se confirma después de vencer el bloqueo y las butacas siguen libres | Pérdida de la venta | Se re-adquieren las mismas butacas y se confirma. | RN-RES-019 |
| E-04 | El pago se confirma después de vencer el bloqueo y las butacas ya se vendieron a otra persona | Cliente cobrado sin boleto | `ConfirmationFailed`, reembolso automático del 100 % y correo de disculpa. Opcionalmente se ofrecen otras butacas (F2, con consentimiento). | RN-RES-019, RN-PAY-012 |
| E-05 | El cliente pulsa "Pagar" dos veces o el navegador reintenta | Doble cobro | La misma `IdempotencyKey` devuelve el mismo pago. Un segundo pago en curso está prohibido. | RN-PAY-002, RN-PAY-003 |
| E-06 | El webhook "aprobado" llega antes que la respuesta síncrona, o llega duplicado o desordenado | Estados inconsistentes | Transiciones monotónicas y deduplicación por `ProviderEventId`. La redirección del navegador no cambia nada. | RN-PAY-005, RN-PAY-006 |
| E-07 | El cine cancela una función con 120 boletos vendidos | Reclamaciones masivas | Venta cerrada, todas las reservas en `CancellationRequested`, reembolsos en lote con reintentos y notificación a cada cliente. Panel de seguimiento de reembolsos fallidos. | RN-SHW-020, RN-PAY-013, RN-PAY-015 |
| E-08 | La sala se avería **durante** la función | Experiencia y reembolso | Un `CinemaManager` cancela la función en curso y se reembolsa el 100 % (o se ofrece un pase de cortesía, F3). Los check-ins quedan registrados para los reportes. | RN-SHW-021 |
| E-09 | Se cambia la sala de una función con ventas (p. ej. a una más grande) | Butacas inexistentes en el nuevo layout | MVP: no se permite. F2: reprogramación con mapeo de butacas por `SeatId`/etiqueta, reubicación automática si existe una equivalente y, si no, se ofrece reembolso. | RN-SHW-018 |
| E-10 | Se archiva una película con funciones futuras vendidas | Funciones huérfanas | Se bloquea salvo confirmación explícita, que cancela esas funciones con reembolso. | RN-MOV-014 |
| E-11 | Se corrige la duración de una película (de 120 a 150 min) con funciones ya programadas | Solapes nuevos | Se recalculan `EndsAt`/`OccupiedUntil`, se detectan los conflictos y se avisa al programador. No se mueve nada automáticamente. Las funciones con conflicto quedan señaladas hasta que se resuelvan. | RN-MOV-015 |
| E-12 | Función a las 00:30 del sábado | Aparece en el día equivocado | `BusinessDate` = viernes. Aparece en la cartelera del viernes como trasnoche y en el reporte del viernes. | RN-SHW-011 |
| E-13 | Cambio de horario de verano (España, último domingo de octubre: 03:00 → 02:00) | Hora ambigua o inexistente | Se rechaza la hora inexistente y la ambigua exige elegir el desfase. Las duraciones se calculan en UTC. | 8.1 |
| E-14 | El cliente está en otra zona horaria que el complejo | Llega tarde | Todas las horas se muestran en la hora local del complejo con la zona explícita ("19:30 hora de Santo Domingo"). | RN-USR-014 |
| E-15 | Se publica un tarifario nuevo mientras un cliente tiene butacas bloqueadas | Cambio de precio a mitad de compra | Se respeta el `PriceQuote` congelado hasta que vence el bloqueo. | RN-PRC-006 |
| E-16 | Un adolescente compra un boleto `CHILD` para una película B15 o "+16 restringida" | Incumplimiento legal | `CHILD` no es elegible (RN-PRC-009). Si compra `ADULT`, el acomodador ve el aviso de verificación de edad y puede denegar el acceso. Es una cancelación sin reembolso por incumplimiento de las condiciones aceptadas (RN-RES-016), salvo política distinta. | RN-PRC-009, RN-RES-016, RN-TKT-007 |
| E-17 | Una captura del QR se comparte y la usan dos personas | Fraude | La primera validación gana y la segunda recibe "YA UTILIZADO" con la hora y la puerta. | RN-TKT-003 |
| E-18 | Se valida un QR en el complejo o la función equivocados | Acceso indebido | Se rechaza con un motivo ("Función de otro complejo / otra sala / fuera de horario"). | RN-TKT-004, RN-TKT-005 |
| E-19 | Un bot bloquea toda la sala de un estreno | Denegación de venta | Límites por reserva, por función y por cliente, límite de peticiones y captcha (F2). Los bloqueos vencen solos. | RN-RES-007, RN-RES-008, RN-RES-009 |
| E-20 | La selección deja una butaca suelta entre dos ocupadas | Butaca invendible | Si `{PreventOrphanSeats}` está activo, se rechaza con una sugerencia de selección alternativa. | RN-RES-010 |
| E-21 | El cliente pide reembolso 30 minutos antes de la función | Fuera de plazo | Se rechaza con un mensaje claro del plazo (por defecto, 120 min). | RN-RES-023 |
| E-22 | El reembolso falla en la pasarela (tarjeta cancelada) | Cliente sin su dinero | Reintentos automáticos, después `ManualReview` y aviso a Finanzas y al cliente. | RN-PAY-015 |
| E-23 | La programación coloca una función 3D en una sala sin equipo 3D | Función imposible | Se rechaza al programar. | RN-SHW-004 |
| E-24 | Se programa mantenimiento en una sala con funciones ya publicadas | Conflicto operativo | Se registra el mantenimiento y se listan las funciones en conflicto para cancelarlas o moverlas. No se cancelan automáticamente. | RN-VEN-013 |
| E-25 | Se edita el layout de una sala con funciones vendidas | Mapa incoherente | Se crea una versión nueva. Las funciones existentes conservan su versión (RN-VEN-011, RN-VEN-012). | Versionado |
| E-26 | Total 0 (cortesía o 100 % de descuento) | Flujo de pago innecesario | `Held → Confirmed` sin crear un pago, con auditoría de quién autorizó. | 6.5, RN-PRC-016 |
| E-27 | La pasarela no responde (timeout) al crear el pago | Estado desconocido | El pago queda en `Processing`, se consulta el estado más tarde y el bloqueo se extiende una vez (RN-RES-006). Se muestra "Estamos confirmando tu pago". | RN-PAY-009 |
| E-28 | Función agotada y después expira una reserva | Disponibilidad incorrecta | `SoldOut` es derivado: la función vuelve a tener disponibilidad al instante. | 6.3 |
| E-29 | Se desactiva un género usado por películas en cartelera | Filtros rotos | La asignación se conserva y el género deja de aparecer en los filtros públicos. | RN-MOV-012 |
| E-30 | El cliente invitado escribe mal su correo | No recibe el QR | En pantalla se muestran el QR y el `BookingCode` tras pagar y se ofrece la descarga en PDF (F2). Soporte puede reenviarlo a un correo corregido tras verificar identidad (RN-TKT-011). | RN-NOT-001 |

---

## 10. Historias de usuario y criterios de aceptación (Gherkin)

> Gherkin en español (`# language: es`). Los datos de ejemplo suponen `{HoldTtlMinutes}` = 8, `{MaxTicketsPerBooking}` = 10, `{OnlineSalesCloseOffsetMinutes}` = 10, `{CustomerCancellationDeadlineMinutes}` = 120, `{CheckInOpensMinutesBefore}` = 60 y `{CheckInClosesMinutesAfter}` = 30, y un complejo "Cine Centro" en `America/Santo_Domingo`.

### 10.1 Flujo del cliente

#### HU-01 · Ver cartelera por complejo y fecha
*Como cliente, quiero ver qué películas hay hoy en mi cine para decidir cuál ver.*

```gherkin
# language: es
Característica: Cartelera por complejo y fecha

  Antecedentes:
    Dado el complejo "Cine Centro" con zona horaria "America/Santo_Domingo"
    Y la película publicada "Duna: Parte Tres" con funciones hoy a las 16:00 y 19:30
    Y la película en borrador "Proyecto X" con una función en borrador hoy a las 18:00
    Y la película archivada "Clásico 1999"

  Escenario: Solo se muestran películas publicadas con funciones publicadas
    Cuando consulto la cartelera de "Cine Centro" para hoy
    Entonces veo "Duna: Parte Tres" con los horarios "16:00" y "19:30"
    Y no veo "Proyecto X"
    Y no veo "Clásico 1999"

  Escenario: Las funciones de trasnoche pertenecen al día operativo anterior
    Dado una función de "Duna: Parte Tres" el sábado a las 00:30 hora local
    Cuando consulto la cartelera del viernes
    Entonces veo la función de las "00:30" marcada como "Trasnoche"

  Escenario: Las funciones con la venta online cerrada no se ofrecen para comprar
    Dado que son las 19:41 hora local
    Cuando consulto la cartelera de hoy
    Entonces la función de las "19:30" aparece como "Venta online cerrada"
```

#### HU-02 · Ver el detalle de una película y sus funciones
```gherkin
# language: es
Característica: Detalle de película

  Escenario: El detalle muestra la información legal y la versión de cada función
    Dado la película publicada "Duna: Parte Tres" con clasificación "B15" del sistema "MX-RTC"
    Y una función "3D Subtitulada" y otra "2D Doblada"
    Cuando abro el detalle de la película
    Entonces veo la clasificación "B15" con su descripción
    Y veo la duración "2h 46min"
    Y cada función indica su formato y versión ("3D SUB", "2D DOB")
    Y cada función indica su precio "desde" para boleto Adulto

  Escenario: Una película en borrador no es accesible públicamente
    Dado la película en borrador "Proyecto X"
    Cuando intento abrir su detalle público
    Entonces recibo "no encontrado"
```

#### HU-03 · Ver el mapa de butacas de una función
```gherkin
# language: es
Característica: Mapa de butacas

  Antecedentes:
    Dado la función F1 publicada con la venta abierta en la sala 3 (layout v2, 120 butacas)
    Y las butacas "E-5" y "E-6" vendidas
    Y la butaca "E-7" bloqueada por otra reserva hasta dentro de 5 minutos
    Y la butaca "A-1" bloqueada por el gerente

  Escenario: El mapa refleja el estado de cada butaca
    Cuando consulto el mapa de butacas de F1
    Entonces "E-5" y "E-6" aparecen como "ocupada"
    Y "E-7" aparece como "ocupada"
    Y "A-1" aparece como "no disponible"
    Y las demás butacas vendibles aparecen como "disponible" con su tipo (estándar, VIP, silla de ruedas, acompañante)

  Escenario: Un bloqueo vencido se muestra como disponible
    Dado que la reserva que retenía "E-7" venció hace 1 minuto
    Cuando consulto el mapa de butacas de F1
    Entonces "E-7" aparece como "disponible"
```

#### HU-04 · Seleccionar y bloquear butacas
```gherkin
# language: es
Característica: Bloqueo temporal de butacas

  Antecedentes:
    Dado la función F1 publicada con la venta online abierta
    Y las butacas "F-10", "F-11" y "F-12" disponibles

  Escenario: Bloqueo exitoso
    Cuando selecciono las butacas "F-10" y "F-11"
    Entonces se crea una reserva en estado "Held"
    Y las butacas "F-10" y "F-11" quedan bloqueadas para mí durante 8 minutos
    Y veo un temporizador con el tiempo restante

  Escenario: Bloqueo atómico cuando una butaca ya está ocupada
    Dado que otro cliente acaba de bloquear "F-11"
    Cuando selecciono las butacas "F-10" y "F-11"
    Entonces recibo el error "Booking.Seat.AlreadyTaken" indicando "F-11"
    Y la butaca "F-10" no queda bloqueada

  Escenario: Dos clientes compiten por la misma butaca
    Cuando el cliente A y el cliente B intentan bloquear "F-12" al mismo tiempo
    Entonces exactamente uno de los dos obtiene la butaca
    Y el otro recibe "Booking.Seat.AlreadyTaken"

  Escenario: Límite de boletos por reserva
    Cuando intento bloquear 11 butacas
    Entonces recibo el error "Booking.TooManySeats" con el máximo permitido 10

  Escenario: Una nueva selección reemplaza la anterior en la misma función
    Dado que tengo bloqueadas "F-10" y "F-11"
    Cuando selecciono "F-12"
    Entonces "F-10" y "F-11" quedan disponibles
    Y tengo bloqueada solo "F-12"

  Escenario: El bloqueo expira y las butacas se liberan
    Dado que bloqueé "F-10" hace 8 minutos y no pagué
    Cuando otro cliente intenta bloquear "F-10"
    Entonces lo consigue
    Y mi reserva queda en estado "Expired"

  Escenario: No se puede bloquear fuera de la ventana de venta
    Dado que son 11 minutos después de la hora de inicio de F1
    Cuando intento bloquear "F-10"
    Entonces recibo el error "Showtime.SalesClosed"

  Escenario: Espacio para silla de ruedas requiere declaración
    Dado la butaca "H-1" de tipo "WheelchairSpace" disponible
    Cuando intento bloquear "H-1" sin declarar que la necesito
    Entonces recibo el error "Booking.Seat.AccessibleRequiresDeclaration"
```

#### HU-05 · Elegir tipos de boleto y ver el precio
```gherkin
# language: es
Característica: Tipos de boleto y cotización

  Antecedentes:
    Dado un tarifario vigente para "Cine Centro" con:
      | formato | tipo butaca | tipo boleto | día       | franja | precio |
      | 2D      | Standard    | ADULT       | cualquier | noche  | 180  |
      | 2D      | Standard    | CHILD       | cualquier | noche  | 140  |
      | 2D      | Standard    | ADULT       | miércoles | noche  | 120  |
    Y un cargo por servicio online de 15 por boleto
    Y precios con impuestos incluidos en "DOP"
    Y una reserva "Held" con 2 butacas estándar para una función 2D el martes a las 19:30

  Escenario: Cotización con tipos de boleto mixtos
    Cuando asigno "ADULT" a una butaca y "CHILD" a la otra
    Entonces el subtotal es 320 DOP
    Y el cargo por servicio es 30 DOP
    Y el total es 350 DOP
    Y el precio queda congelado hasta que venza el bloqueo

  Escenario: Día de descuento
    Dado que la función es el miércoles a las 19:30
    Cuando asigno "ADULT" a ambas butacas
    Entonces el subtotal es 240 DOP

  Escenario: Tipo de boleto no elegible por clasificación
    Dado que la película tiene clasificación restringida con edad mínima 18
    Cuando intento asignar "CHILD" a una butaca
    Entonces recibo el error "Pricing.TicketType.NotEligibleForClassification"

  Escenario: El precio congelado se respeta aunque cambie el tarifario
    Dado que mi reserva tiene una cotización de 350 DOP
    Y se publica un tarifario nuevo con ADULT a 200 DOP
    Cuando inicio el pago antes de que venza el bloqueo
    Entonces el importe a pagar es 350 DOP
```

#### HU-06 · Pagar
```gherkin
# language: es
Característica: Pago de la reserva

  Antecedentes:
    Dado una reserva "Held" con total 350 DOP y bloqueo vigente por 3 minutos más

  Escenario: Pago exitoso
    Cuando inicio el pago con tarjeta
    Entonces la reserva pasa a "PaymentPending"
    Y el bloqueo se extiende hasta al menos 10 minutos desde ahora
    Cuando la pasarela notifica "aprobado" por 350 DOP
    Entonces la reserva pasa a "Confirmed"
    Y las butacas pasan a "vendida"
    Y se emiten 2 boletos con QR único

  Escenario: Pago rechazado con reintento
    Cuando la pasarela notifica "rechazado"
    Entonces la reserva vuelve a "Held"
    Y puedo reintentar el pago mientras el bloqueo siga vigente
    Pero tras 3 intentos fallidos no puedo volver a intentarlo en esta reserva

  Escenario: Doble clic en pagar no genera dos cobros
    Cuando envío dos veces la orden de pago con la misma clave de idempotencia
    Entonces existe un único pago para la reserva

  Escenario: Pago confirmado tarde con butacas aún libres
    Dado que el bloqueo venció hace 1 minuto y nadie tomó las butacas
    Cuando la pasarela notifica "aprobado"
    Entonces la reserva pasa a "Confirmed" con las mismas butacas

  Escenario: Pago confirmado tarde con butacas ya vendidas
    Dado que el bloqueo venció y otro cliente compró una de mis butacas
    Cuando la pasarela notifica "aprobado"
    Entonces la reserva pasa a "ConfirmationFailed"
    Y se solicita automáticamente un reembolso de 350 DOP
    Y recibo un correo explicando lo ocurrido

  Escenario: El importe no puede alterarse desde el cliente
    Cuando envío una orden de pago indicando un importe de 10 DOP
    Entonces el pago se crea por 350 DOP, el total de la reserva
```

#### HU-07 · Confirmación con QR
```gherkin
# language: es
Característica: Confirmación de compra

  Escenario: Correo de confirmación
    Dado que mi reserva "K7M2QX" acaba de confirmarse
    Entonces en pantalla veo el código "K7M2QX" y los QR de mis boletos
    Y recibo un correo con película, complejo, sala, fecha y hora local, butacas, tipos de boleto, total y un QR por boleto
    Y si el envío del correo falla, la reserva sigue confirmada y el correo se reintenta

  Escenario: Consulta de reserva como invitado
    Dado que compré como invitado con "ana@example.com"
    Cuando consulto la reserva con el código "K7M2QX" y el correo "ana@example.com"
    Entonces veo el detalle de la reserva y los QR
    Cuando consulto con el código "K7M2QX" y el correo "otra@example.com"
    Entonces recibo "no encontrado"
```

#### HU-08 · Validación en puerta
```gherkin
# language: es
Característica: Check-in en puerta

  Antecedentes:
    Dado la función F1 en "Cine Centro" hoy a las 19:30
    Y un boleto válido T1 para F1
    Y un acomodador asignado a "Cine Centro"

  Escenario: Validación correcta
    Dado que son las 19:10
    Cuando el acomodador escanea el QR de T1
    Entonces el resultado es "VÁLIDO" con la sala y la butaca
    Y T1 pasa a "CheckedIn"

  Escenario: Boleto ya utilizado
    Dado que T1 fue validado a las 19:10 en la puerta 2
    Cuando se escanea de nuevo el QR de T1
    Entonces el resultado es "YA UTILIZADO" indicando "19:10, puerta 2"

  Escenario: Fuera de horario
    Dado que son las 17:00
    Cuando el acomodador escanea el QR de T1
    Entonces el resultado es "FUERA DE HORARIO"
    Y T1 sigue en "Issued"

  Escenario: Boleto de otro complejo
    Dado un acomodador asignado solo a "Cine Norte"
    Cuando escanea el QR de T1
    Entonces el resultado es "FUNCIÓN DE OTRO COMPLEJO"

  Escenario: Boleto de función cancelada o reserva reembolsada
    Dado que la reserva de T1 fue reembolsada
    Cuando se escanea el QR de T1
    Entonces el resultado es "ANULADO"

  Escenario: Aviso de verificación por tipo de boleto
    Dado que T1 es de tipo "SENIOR"
    Cuando el acomodador escanea el QR de T1
    Entonces el resultado es "VÁLIDO" con el aviso "Verificar documento: tercera edad"
```

#### HU-09 · Cancelación por el cliente
```gherkin
# language: es
Característica: Cancelación y reembolso solicitado por el cliente

  Antecedentes:
    Dado una reserva confirmada para una función a las 19:30 con boletos por 320 DOP y cargo por servicio de 30 DOP
    Y la política vigente al comprar: cancelación hasta 120 minutos antes y cargo por servicio no reembolsable

  Escenario: Cancelación dentro de plazo
    Dado que son las 16:00
    Cuando solicito cancelar mi reserva
    Entonces la reserva pasa a "CancellationRequested"
    Y se solicita un reembolso de 320 DOP
    Y mis boletos quedan "Voided"
    Y las butacas vuelven a estar disponibles

  Escenario: Cancelación fuera de plazo
    Dado que son las 18:00
    Cuando solicito cancelar mi reserva
    Entonces recibo el error "Booking.Cancellation.DeadlinePassed"

  Escenario: No se puede cancelar con boletos ya utilizados
    Dado que uno de mis boletos tiene check-in
    Cuando solicito cancelar mi reserva
    Entonces recibo el error "Booking.Cancellation.TicketsUsed"
```

### 10.2 Backoffice

#### HU-10 · Alta y publicación de película
```gherkin
# language: es
Característica: Gestión del catálogo

  Escenario: Alta en borrador
    Dado que soy "ContentManager"
    Cuando doy de alta "Duna: Parte Tres" (título original "Dune: Part Three"), 166 minutos, año de producción 2026
    Entonces la película queda en "Draft"
    Y no aparece en la cartelera pública

  Escenario: Publicación con ficha incompleta
    Dado la película en borrador sin clasificación ni póster
    Cuando intento publicarla
    Entonces recibo el error "Movie.Publish.Incomplete" con los campos faltantes "clasificación" y "póster"

  Escenario: Publicación correcta
    Dado la película en borrador con sinopsis, clasificación "B15", fecha de estreno local, póster y género "Ciencia ficción"
    Cuando la publico
    Entonces queda en "Published"
    Y se emite el evento de integración "MoviePublished"

  Escenario: Duplicado por título normalizado y año
    Dado la película existente "Duna: Parte Tres" de 2026
    Cuando doy de alta "DUNA - parte tres" de 2026
    Entonces recibo el error "Movie.Duplicate"

  Escenario: Cambio de duración con funciones programadas
    Dado la película publicada con funciones futuras en la sala 3 a las 16:00 y 19:30
    Cuando cambio su duración de 166 a 190 minutos
    Entonces se emite "MovieRuntimeChanged"
    Y la función de las 16:00 queda marcada con "conflicto de solape" con la de las 19:30
```

#### HU-11 · Alta de sala y layout
```gherkin
# language: es
Característica: Salas y mapas de butacas

  Escenario: Publicar un layout válido
    Dado que soy "CinemaManager" de "Cine Centro"
    Y la sala "Sala 3" con formatos "2D" y "3D"
    Cuando creo un layout con filas A a J de 12 butacas (120, de las cuales 2 de la fila J son de acompañante) y 2 espacios para silla de ruedas contiguos a esas butacas de acompañante, y lo publico
    Entonces el layout v1 queda "Published" con capacidad 122
    Y se emite "AuditoriumLayoutPublished"

  Escenario: Espacio para silla de ruedas sin acompañante
    Cuando intento publicar un layout con un espacio para silla de ruedas sin butaca de acompañante emparejada
    Entonces recibo el error "SeatLayout.WheelchairWithoutCompanion"

  Escenario: Butacas duplicadas
    Cuando intento publicar un layout con dos butacas "C-5"
    Entonces recibo el error "SeatLayout.DuplicateSeat"

  Escenario: Editar un layout publicado crea una nueva versión
    Dado el layout v1 publicado y usado por funciones con ventas
    Cuando elimino la butaca "J-12"
    Entonces se crea el layout v2 en borrador
    Y las funciones existentes siguen usando v1
```

#### HU-12 · Programación de funciones
```gherkin
# language: es
Característica: Programar funciones

  Antecedentes:
    Dado que soy "Scheduler" de "Cine Centro"
    Y la película publicada "Duna: Parte Tres" de 166 minutos con estreno local el jueves
    Y la sala "Sala 3" que soporta "2D" y "3D"
    Y publicidad por defecto de 20 minutos y limpieza de 15 minutos

  Escenario: Programación válida calcula los tiempos derivados
    Cuando programo una función "3D SUB" el jueves a las 16:00 en "Sala 3"
    Entonces la película empieza a las 16:20
    Y la función termina a las 19:06
    Y la sala queda ocupada hasta las 19:21

  Escenario: Solape en la misma sala
    Dado la función anterior de las 16:00 en "Sala 3"
    Cuando programo otra función el jueves a las 19:15 en "Sala 3"
    Entonces recibo el error "Showtime.Overlap" indicando la función de las 16:00

  Escenario: Formato no soportado
    Cuando programo una función "IMAX" en "Sala 3"
    Entonces recibo el error "Showtime.FormatNotSupported"

  Escenario: Antes del estreno sin marca de preestreno
    Cuando programo una función el miércoles anterior al estreno
    Entonces recibo el error "Showtime.BeforeRelease"

  Escenario: Preestreno autorizado
    Cuando programo una función el miércoles anterior al estreno marcada como "preestreno"
    Entonces la función queda en "Draft"

  Escenario: Publicar sin tarifa aplicable
    Dado que no existe ninguna regla de precio para "3D" en "Sala 3"
    Cuando publico la función
    Entonces recibo el error "Showtime.NoApplicablePrice"

  Escenario: Concurrencia entre dos programadores
    Cuando dos programadores crean a la vez funciones solapadas en "Sala 3"
    Entonces solo una se guarda
    Y la otra recibe "Showtime.Overlap"
```

#### HU-13 · Cancelación de función por el cine
```gherkin
# language: es
Característica: Cancelar función

  Antecedentes:
    Dado que soy "CinemaManager" de "Cine Centro"
    Y la función F1 publicada con 3 reservas confirmadas (total 1050 DOP incluidos los cargos)

  Escenario: Cancelación con reembolso total
    Cuando cancelo F1 con el motivo "Falla técnica"
    Entonces F1 queda "Cancelled" y sin venta
    Y las 3 reservas pasan a "CancellationRequested"
    Y se solicitan reembolsos por el 100 % de cada reserva, incluidos los cargos por servicio
    Y cada cliente recibe una notificación de cancelación
    Y sus boletos quedan "Voided"

  Escenario: Motivo obligatorio
    Cuando cancelo F1 sin motivo
    Entonces recibo el error "Showtime.Cancel.ReasonRequired"

  Escenario: Permisos
    Dado que soy "Scheduler" sin rol "CinemaManager"
    Y F1 tiene ventas
    Cuando intento cancelar F1
    Entonces recibo "prohibido"

  Escenario: No se cancela una función terminada
    Dado que F1 terminó hace 1 hora
    Cuando intento cancelarla
    Entonces recibo el error "Showtime.Cancel.AlreadyFinished"
```

#### HU-14 · Configurar el tarifario
```gherkin
# language: es
Característica: Tarifario

  Escenario: Detección de reglas ambiguas
    Dado que soy "PricingManager"
    Cuando creo dos reglas con los mismos criterios y la misma prioridad con precios distintos
    Y publico el tarifario
    Entonces recibo el error "PriceList.AmbiguousRules"

  Escenario: Vigencia futura no afecta a ventas pasadas
    Dado un tarifario vigente con ADULT a 180
    Cuando publico un tarifario con vigencia desde el próximo lunes con ADULT a 200
    Entonces las funciones hasta el domingo se cotizan a 180
    Y las del lunes en adelante, a 200
```

#### HU-15 · Bloqueo de butacas por el gerente (house seats)
```gherkin
# language: es
Característica: Bloqueo operativo de butacas

  Escenario: Bloquear butacas libres
    Dado que soy "CinemaManager" de "Cine Centro"
    Cuando bloqueo las butacas "A-1" y "A-2" de la función F1 con el motivo "Prensa"
    Entonces quedan "no disponibles" para la venta
    Y queda registro de quién las bloqueó y por qué

  Escenario: No se pueden bloquear butacas vendidas
    Dado que "A-3" está vendida
    Cuando intento bloquear "A-3"
    Entonces recibo el error "Inventory.Seat.NotAvailable"
```

---

## 11. Alcance por fases: MVP, Fase 2, Fase 3

### 11.1 MVP — "vender la primera entrada de forma segura"

**Objetivo:** que un cliente pueda comprar online una entrada para una función real, pagar con tarjeta, recibir el QR y entrar a la sala, sin doble venta ni cobros incorrectos, y que el cine pueda cancelar una función y reembolsar automáticamente.

| Contexto | Incluido en el MVP |
|---|---|
| Movies | Corregir el ciclo de vida (`Draft`/`Published`/`Archived`), `LocalReleaseDate`, `Classification` por país (un sistema configurado), checklist de publicación, búsqueda y cartelera pública filtradas, eventos `MoviePublished`/`MovieRuntimeChanged`/`MovieArchived`. |
| Cinemas | Complejos con zona horaria y horario, salas con formatos y mantenimiento, layouts versionados con tipos de butaca (estándar, VIP, silla de ruedas, acompañante) y editor sencillo por cuadrícula. |
| Showtimes | Programación individual con validaciones RN-SHW-001…017 y 019…024, sin solapes (BD), versión DOB/SUB, `BusinessDate`, ventana de venta, publicación, cancelación con motivo. Cartelera pública por complejo y fecha. |
| Pricing | Tipos de boleto `ADULT`/`CHILD`/`SENIOR`, reglas por formato, tipo de butaca, tipo de boleto, día de la semana y franja, cargo por servicio online, precios con impuestos incluidos y desglose, cotización congelada. |
| Bookings | Inventario por función, bloqueo con TTL y extensión al pagar, máximo de boletos, una reserva `Held` por cliente y función, declaración de accesibilidad, aviso de clasificación, confirmación, pago tardío, cancelación por el cliente dentro de plazo, cancelación masiva por función, boletos con QR, check-in con ventana y alcance por complejo, bloqueo de butacas por el gerente. |
| Payments | Una pasarela (checkout alojado y tokenizado), solo tarjeta y métodos síncronos, idempotencia, webhooks firmados y deduplicados, reembolsos automáticos con reintentos. |
| Users | Registro e inicio de sesión de clientes, compra como invitado, personal con roles y alcance por complejo, auditoría de acciones administrativas, consentimiento de términos. |
| Notifications | Correo de confirmación con QR, cancelación de función y reembolso emitido. |

**Por qué este corte:**

- Es el mínimo que mueve dinero real y prueba los tres riesgos del negocio: doble venta, cobro sin boleto y fraude en puerta.
- La cancelación por el cine **no puede posponerse**: es la primera incidencia operativa que ocurre en la vida real (averías).
- La taquilla, la reprogramación con ventas y los reportes para distribuidoras son importantes, pero se pueden operar a mano al principio: vender en taquilla con el propio flujo web o anotar el reporte de taquilla en una hoja de cálculo desde una exportación.

### 11.2 Fase 2 — "operar un complejo completo"

- Venta en **taquilla (POS)** con efectivo y datáfono, cierre de caja (RN-RES-030, RN-PAY-021).
- **Reprogramación** de funciones con ventas y reubicación de butacas (RN-SHW-018). Canje de reserva a otra función (RN-RES-026).
- **Programación semanal** en bloque y copia de semanas (RN-SHW-025). Advertencias de escalonado (RN-SHW-022).
- **Reportes de taquilla** por fecha operativa, ocupación y asistencia (RN-RPT-001…003). Distribuidoras y ventanas de exhibición (RN-MOV-023, RN-MOV-024, RN-SHW-003).
- Butaca **huérfana** (RN-RES-010), **love seats** (RN-RES-014), liberación de plazas accesibles (RN-RES-013).
- Tarifas por **festivos** y por canal, `STUDENT`, **cortesías** controladas (RN-PRC-016).
- Medidas antibots (RN-RES-009), segundo factor para el personal (2FA).
- Conciliación de pagos (RN-PAY-019), reembolsos de buena voluntad (RN-PAY-018).
- Recordatorios, PDF o Wallet del boleto y plantillas gestionables.
- Vinculación de reservas de invitado a una cuenta (RN-USR-004), derecho de supresión (RN-USR-010).
- **Facturación electrónica (e-CF)**, obligatoria en República Dominicana ([08 §4](08-republica-dominicana-y-erp.md#4-factura-electrónica-e-cf)).

### 11.3 Fase 3 — "crecer el ingreso por cliente"

- Promociones (códigos, 2x1, bancarias por BIN), fidelización (puntos, niveles), membresías o suscripciones.
- Dulcería y combos en el mismo pedido, entrega en butaca en salas VIP.
- Tarjetas regalo y monedero, reembolso a saldo.
- Validación **sin conexión** en puerta (RN-TKT-012), reentrada (RN-TKT-010).
- Contracargos (RN-PAY-022), liquidación con distribuidoras (RN-RPT-004).
- Varios países, monedas y sistemas de clasificación al mismo tiempo. Multi-exhibidor (SaaS), si se convierte en producto.
- Ventas corporativas y de grupos (colegios), alquiler de salas para eventos privados.

---

## 12. Análisis de brechas del módulo Movies

| Regla / capacidad | Estado en el código actual | Qué cambiar |
|---|---|---|
| Ciclo de vida | `Active/Inactive/ComingSoon/Archived`. Nace `Active` (`Movie.cs:49`). Hay tres vías de cambio (`Activate`, `Deactivate`, `ChangeStatus`) y `ChangeStatus` admite cualquier transición (`Movie.cs:202-213`). | Sustituir por `Draft/Published/Archived` con los métodos `Publish()`, `Archive()`, `Restore()` y guardas explícitas. Eliminar `ChangeStatus`. Migración de datos: `Active→Published`, `ComingSoon→Published` (con `LocalReleaseDate` futura), `Inactive→Archived`, `Archived→Archived`. `ComingSoon`/`NowShowing` pasan a ser estados derivados en el read model. |
| Edición según el estado | Solo se edita si está `Active` (`Movie.cs:96-97`). | Permitir editar en `Draft` y `Published`. En `Archived`, solo con `Restore`. |
| Checklist de publicación | No existe. | `Publish()` valida RN-MOV-010 y devuelve un error con la lista de campos faltantes. |
| Año vs. fecha de estreno | `ReleaseYear` (int) se usa para "Próximamente" (`GetMoviesComingSoonQueryHandler.cs:28-29`). | Renombrar a `ProductionYear` (identidad y duplicados) y añadir `LocalReleaseDate: DateOnly`. "Próximamente" = publicada con `LocalReleaseDate > hoy` (zona del complejo o del país). |
| Reloj | `DateTime.Now` (`Movie.cs:228`, `CreateMovieCommandValidator.cs:24`). | Usar el reloj inyectado y UTC. |
| Clasificación | Enum MPAA con `G` por defecto (`Movie.cs:53`). | VO `Classification {System, Code, MinimumAge, Restriction, AccompaniedBelowAge?}` sin valor por defecto, obligatorio para publicar. Catálogo de clasificaciones por sistema (Anexo A) como datos de referencia. |
| Título | Un solo título. La normalización conserva los acentos. | `LocalTitle` + `OriginalTitle?`. Normalización sin diacríticos. Búsqueda por ambos. |
| Duplicados | Se comprueba al crear y se ignora al editar (`UpdateMovieCommandHandler.cs:35-40`). No hay índice único. | Comprobar en ambos y añadir un índice único `(normalized_title, production_year)`. Traducir la violación de unicidad a `Movie.Duplicate`. |
| Idioma | `MovieLanguage` (idioma de la obra). | Renombrar a `OriginalLanguage` y validar contra ISO 639-1. Mover "idioma de la función" (DOB/SUB) a `Showtime.Version`. |
| País | Texto libre de 2 a 100 caracteres. | `Countries: CountryCode[]` ISO 3166-1 alfa-2. |
| Duración | `Duration` 1..600, editable sin efectos. | Mantener el VO. Añadir `ChangeRuntime()`, que emite `MovieRuntimeChanged` (integración). |
| Póster | Opcional. | Obligatorio para publicar. |
| Géneros | Solo activos, sin duplicados. Desactivar no afecta a las películas. `RemoveGenre` depende de la navegación cargada (`Movie.cs:146`). | Mantener. Guardar el nombre del género en `MovieGenre` (o no exigir el nombre en el evento). Exigir al menos un género para publicar. Unicidad del nombre sin mayúsculas ni acentos (columna normalizada + índice único). |
| Reparto | Sin personaje y sin unicidad `(persona, rol)`. | Añadir `CharacterName` y la unicidad (F2). |
| Distribuidora | No existe. | `DistributorId` (F2). |
| Archivar con funciones | Sin coordinación. | `ArchiveMovie` consulta (o recibe) si existen funciones futuras con ventas. Aplica RN-MOV-014 mediante una saga con Showtimes. |
| Borrado | "Delete" = "Deactivate" y falla si ya está inactiva. | `DeleteDraft` (borrado físico solo de borradores nunca programados). El resto, `Archive`. Eliminar la duplicidad Delete/Deactivate. |
| Consultas públicas | `GetAllMovies` y `SearchMovies` sin filtro de estado. `LIKE` sensible a mayúsculas y acentos. SQL con sintaxis de SQL Server. 4 handlers sin `IQueryHandler`. | Separar las consultas de backoffice y las públicas. Las públicas filtran `Published` y combinan los datos de funciones (cartelera). SQL de PostgreSQL con snake_case, `ILIKE` + `unaccent`. Registrar todos los handlers. |
| Persistencia de cambios | Los repositorios usan `AsNoTracking()` en las cargas para modificar (`MovieRepository.cs:50,60`). | Cargar con seguimiento para los comandos. `AsNoTracking` solo en lecturas. |
| Eventos de integración | Solo eventos de dominio con log. | Outbox + eventos de integración (sección 3.5). |
| Auditoría | Sin `CreatedBy/UpdatedBy`. | Completar el interceptor de auditoría con el usuario actual. |
| Errores | Códigos estables (`Movie.Duplicate`, etc.). ✅ | Mantener el patrón. Añadir `Movie.Publish.Incomplete`, `Movie.Archive.HasFutureSales`, `Movie.InvalidTransition`. |

---

## 13. Parámetros configurables

> **Nivel:** `G` = global, `P` = por país, `C` = por complejo, `S` = por tipo de sala o por sala, `F` = por función. Los valores por defecto son razonables para una cadena latinoamericana y deben confirmarse con el negocio.

| Parámetro | Descripción | Por defecto | Rango sugerido | Nivel |
|---|---|---|---|---|
| `HoldTtlMinutes` | Duración del bloqueo de butacas online | 8 | 5–15 | G/C |
| `BoxOfficeHoldTtlMinutes` | Bloqueo en taquilla | 3 | 1–10 | C |
| `PaymentHoldExtensionMinutes` | Extensión única al iniciar el pago | 10 | 5–15 | G |
| `PaymentGraceMinutes` | Gracia después del cierre de venta para pagos en curso | 5 | 0–10 | G |
| `PaymentAttemptTtlMinutes` | Caducidad de un intento de pago sin resultado | 15 | 10–30 | G |
| `MaxPaymentAttemptsPerBooking` | Intentos de pago por reserva | 3 | 1–5 | G |
| `HoldSweepIntervalSeconds` | Frecuencia del proceso de limpieza de bloqueos | 30 | 10–120 | G |
| `MaxTicketsPerBooking` | Máximo de boletos por reserva online | 10 | 1–20 | G/C |
| `MaxTicketsPerBookingBoxOffice` | Máximo en taquilla | 20 | 1–50 | C |
| `MaxConcurrentHoldsPerCustomer` | Reservas `Held` simultáneas por cliente | 3 | 1–5 | G |
| `PreventOrphanSeats` | Regla de butaca huérfana | false (MVP) / true (F2) | bool | C/S |
| `ReleaseAccessibleSeatsMinutesBefore` | Liberación de plazas accesibles | 0 (desactivado) | 0–60 | C |
| `DefaultAdsAndTrailersMinutes` | Publicidad y tráilers antes de la película | 20 | 0–30 | C/S/F |
| `DefaultCleaningMinutes` | Limpieza entre funciones | 15 | 10–30 | C/S |
| `MinFeatureRuntimeMinutes` | Duración mínima para programar como función principal | 40 | 0–60 | G |
| `StartTimeGranularityMinutes` | Alineación de las horas de inicio | 5 | 1–15 | G |
| `MinLeadTimeMinutes` | Antelación mínima para programar | 60 | 0–1440 | G |
| `MaxOverrunAfterClosingMinutes` | Cuánto puede pasar `OccupiedUntil` del cierre | 60 | 0–180 | C |
| `MinStaggerBetweenStartsMinutes` | Escalonado de inicios (advertencia) | 10 | 0–30 | C |
| `BusinessDayCutoffTime` | Corte de la fecha operativa | 05:00 | 03:00–07:00 | P/C |
| `FilmWeekStartDay` | Inicio de la semana cinematográfica | Jueves | Lun–Dom | P |
| `NowShowingHorizonDays` | Horizonte de "en cartelera" | 7 | 1–14 | G |
| `MaxPresaleDays` | Antelación máxima de preventa | 30 | 7–90 | G |
| `OnlineSalesCloseOffsetMinutes` | Cierre de venta online respecto a `StartsAt` (positivo = después) | 10 | −30…+30 | C |
| `BoxOfficeSalesCloseOffsetMinutes` | Cierre de venta en taquilla | 30 | 0–60 | C |
| `CheckInOpensMinutesBefore` | Apertura del check-in | 60 | 15–120 | C |
| `CheckInClosesMinutesAfter` | Cierre del check-in | 30 | 0–60 | C |
| `AllowReEntry` | Permitir reentrada | false | bool | C |
| `CustomerCancellationEnabled` | El cliente puede cancelar | true | bool | G/C |
| `CustomerCancellationDeadlineMinutes` | Plazo mínimo antes del inicio para cancelar | 120 | 0–2880 | G/C |
| `ServiceFeeMode` | Cargo por servicio por boleto o por pedido | PerTicket | PerTicket/PerOrder | G/C |
| `ServiceFeeRefundableOnCustomerCancel` | Reembolsar el cargo si cancela el cliente | false | bool | G |
| `RefundMaxRetries` | Reintentos automáticos de reembolso | 5 | 0–10 | G |
| `GoodwillRefundLimit` | Límite de reembolso discrecional por rol | (moneda) | — | G |
| `PricesIncludeTax` | Precios con impuestos incluidos | true | bool | P |
| `Currency` | Moneda del complejo | DOP | ISO 4217 | C |
| `RoundingMode` / `RoundingIncrement` | Redondeo | HalfUp / unidad menor | — | P |
| `ChildMaxAge` | Edad máxima para `CHILD` | 11 | 2–14 | P/C |
| `SeniorMinAge` | Edad mínima para `SENIOR` | 60 | 55–70 | P/C |
| `ClassificationSystem` | Sistema de clasificación vigente | según el país (p. ej. `CO-MC`) | Anexo A | P |
| `GuestPhoneRequired` | Teléfono obligatorio para invitados | false | bool | G |
| `IdempotencyRetentionHours` | Retención de las respuestas idempotentes | 24 | 1–72 | G |
| `ConfirmationEmailSlaSeconds` | Objetivo de envío del correo de confirmación | 60 | — | G |
| `ReminderHoursBefore` | Recordatorio | 3 | 1–24 | G |
| `MaxFailedLogins` | Intentos antes de bloquear la cuenta | 5 | 3–10 | G |
| `DataRetentionYears` | Retención de datos contables | 5 | según la ley | P |
| `OfflineSyncWindowHours` | Ventana de datos para validación sin conexión | 12 | 4–48 | C |
| `RequireDistributor` | Distribuidora obligatoria para publicar | false (MVP) | bool | G |
| `DefaultLocale` | Idioma por defecto | es-DO | — | P |

---

## 14. Modelo de datos orientativo y restricciones de integridad

> Es orientativo, para alinear a los equipos técnicos. Un **schema de PostgreSQL por módulo** (como ya hace `movies`). Sin claves foráneas entre schemas: se usan identificadores y la consistencia es eventual vía eventos.

**`movies`**
- `movies (id, local_title, normalized_title, original_title, synopsis, runtime_minutes, production_year, local_release_date, original_language, countries text[], classification_system, classification_code, classification_min_age, classification_restriction, poster_url, trailer_url, distributor_id, status, created_at, created_by, updated_at, updated_by, version)`
  - `UNIQUE (normalized_title, production_year)`
- `genres (id, name, normalized_name, is_active, …)`: `UNIQUE (normalized_name)`
- `movie_genres (movie_id, genre_id)`: `PK (movie_id, genre_id)`
- `movie_cast (id, movie_id, person_name, role, character_name, billing_order)`
- `classification_catalog (system, code, min_age, restriction, description)`: datos de referencia

**`cinemas`**
- `cinemas (id, code UNIQUE, name, address, city, country_code, time_zone_id, status, …)`
- `cinema_operating_hours (cinema_id, day_of_week, opens_at, closes_at, closes_next_day)`
- `auditoriums (id, cinema_id, name, type, supported_formats text[], status, current_layout_version_id, …)`: `UNIQUE (cinema_id, name)`
- `auditorium_maintenance (id, auditorium_id, from_utc, to_utc, reason)`
- `seat_layouts (id, auditorium_id, version, status, capacity, published_at)`: `UNIQUE (auditorium_id, version)`
- `seats (layout_id, seat_id, row_label, number, grid_x, grid_y, seat_type, zone_id, paired_seat_id, is_sellable)`
  - `UNIQUE (layout_id, row_label, number)`
  - `UNIQUE (layout_id, grid_x, grid_y)`

**`showtimes`**
- `showtimes (id, movie_id, cinema_id, auditorium_id, layout_version_id, format, audio_language, subtitle_language, version_kind, starts_at_utc, starts_at_local, time_zone_id, ads_minutes, runtime_minutes, cleaning_minutes, feature_starts_at_utc, ends_at_utc, occupied_until_utc, business_date, sales_opens_at_utc, online_closes_at_utc, box_office_closes_at_utc, is_premiere, status, cancellation_reason, cancelled_by, version, …)`

```sql
-- No solapes por sala (requiere la extensión btree_gist)
ALTER TABLE showtimes.showtimes
  ADD CONSTRAINT ex_showtimes_no_overlap
  EXCLUDE USING gist (
    auditorium_id WITH =,
    tstzrange(starts_at_utc, occupied_until_utc, '[)') WITH &&
  ) WHERE (status <> 'Cancelled');
```

- `movie_snapshots`, `auditorium_snapshots`, `cinema_snapshots`: réplicas locales

**`pricing`**
- `ticket_types (code PK, name, min_age, max_age, requires_id, is_active)`
- `price_lists (id, cinema_id, valid_from, valid_to, status, currency, prices_include_tax, version)`
- `price_rules (id, price_list_id, format, auditorium_type, seat_type, ticket_type, days_of_week, day_part, channel, holiday_only, amount, adjustment_type, adjustment_value, priority)`
- `fee_policies`, `tax_policies`, `day_parts`

**`bookings`**
- `bookings (id, booking_code UNIQUE, showtime_id, customer_user_id, guest_email, guest_phone, guest_name, channel, status, currency, subtotal, fees, taxes, total, price_quote jsonb, refund_policy_snapshot jsonb, accepted_terms_version, age_acknowledged, accessibility_declared, hold_expires_at_utc, hold_extended, payment_attempts, confirmed_at_utc, cancelled_at_utc, cancellation_reason, version, …)`
  - Índice parcial único `(showtime_id, customer_user_id) WHERE status = 'Held'`, que materializa RN-RES-008 para usuarios registrados.
- `booking_lines (id, booking_id, seat_id, seat_label, seat_type, ticket_type, unit_price, discount, tax, line_total)`
- `seat_allocations (showtime_id, seat_id, booking_id, status, held_until_utc, blocked_reason, blocked_by)`

```sql
-- Una sola asignación por butaca y función (Held/Sold/Blocked)
ALTER TABLE bookings.seat_allocations
  ADD CONSTRAINT pk_seat_allocations PRIMARY KEY (showtime_id, seat_id);

-- Adquisición atómica (esquema):
-- BEGIN;
--   DELETE FROM bookings.seat_allocations
--    WHERE showtime_id = $1 AND seat_id = ANY($2)
--      AND status = 'Held' AND held_until_utc < now();
--   INSERT INTO bookings.seat_allocations (showtime_id, seat_id, booking_id, status, held_until_utc)
--   SELECT $1, unnest($2), $3, 'Held', now() + interval '8 minutes';
--   -- Una violación de PK significa que alguna butaca está ocupada: ROLLBACK y error Booking.Seat.AlreadyTaken
-- COMMIT;
```

- `tickets (id, booking_id, showtime_id, seat_id, ticket_type, token_hash UNIQUE, status, checked_in_at_utc, checked_in_by, gate)`
- `check_in_attempts (id, ticket_id, token_hash, at_utc, by_user, device, result)`
- `showtime_snapshots`, `layout_snapshots`: réplicas locales

**`payments`**
- `payments (id, booking_id, amount, currency, method, provider, provider_payment_id, idempotency_key UNIQUE, status, failure_reason, expires_at_utc, …)`
  - Índice parcial único `(booking_id) WHERE status IN ('Created','RequiresAction','Processing')` (RN-PAY-003)
- `refunds (id, payment_id, booking_id, amount, reason, status, provider_refund_id, idempotency_key UNIQUE, retries, requested_by, …)`
- `provider_webhook_events (provider, provider_event_id, received_at, payload, processed_at)`: `PK (provider, provider_event_id)`

**`users`**
- `user_accounts (id, email UNIQUE (citext), phone, display_name, birth_date, status, …)`
- `user_roles (user_id, role, cinema_id NULL)`, con `cinema_id` nulo para los roles globales
- `consents (user_id or booking_id, type, text_version, accepted_at)`
- `audit_log (id, at_utc, actor_id, module, entity, entity_id, action, before jsonb, after jsonb, ip)`

**Transversal:** `outbox_messages` y `inbox_processed_events` por schema o módulo (Outbox/Inbox), e `idempotency_keys (key, scope, response, created_at)`.

---

## 15. Preguntas abiertas para el dueño del producto

| # | Pregunta | Por qué importa | Supuesto actual |
|---|---|---|---|
| Q-01 | ¿En qué país o países operará el sistema primero? | Determina la moneda, los impuestos, el sistema de clasificación, la pasarela, la facturación electrónica y la protección de datos. | ✅ **República Dominicana** (decidido el 2026-12-22). [08 §2](08-republica-dominicana-y-erp.md#2-lo-que-fija-el-país). |
| Q-02 | ¿Qué moneda y qué impuestos aplican a la entrada de cine y al cargo por servicio? ¿Hay contribuciones parafiscales del sector? | Cálculo de precio y facturación. | ✅ Pesos dominicanos (DOP), con impuestos incluidos. ITBIS general del 18 %; **que la entrada de cine lo lleve, y si hay otro impuesto a los espectáculos, se confirma con un contador**. [08 §2](08-republica-dominicana-y-erp.md#2-lo-que-fija-el-país). |
| Q-03 | ¿Qué pasarela de pago local se usará (p. ej. Stripe, Mercado Pago, Wompi, PayU, Redsys, Adyen)? ¿Se requieren métodos asíncronos (PSE, OXXO, transferencia, Bizum)? | Afecta al bloqueo de butacas y al diseño del pago. | Simulada, y Stripe en modo de prueba. Para cobrar de verdad, **AZUL** es la primera candidata: tiene página de pago propia y documentación pública. [08 §3](08-republica-dominicana-y-erp.md#3-pasarela-de-pago). |
| Q-04 | ¿Se exige factura electrónica al consumidor final en cada compra? | Integración legal obligatoria en varios países. | ✅ **Sí: el e-CF es obligatorio por ley.** Se hace después de la fase D y antes de vender de verdad. [08 §4](08-republica-dominicana-y-erp.md#4-factura-electrónica-e-cf). |
| Q-05 | ¿Política de reembolso por cancelación del cliente: se permite? ¿Plazo? ¿Se cobra cargo? ¿Reembolso o vale? | Experiencia de uso, ingresos y normativa del consumidor. | Se permite hasta 120 min antes, sin devolver el cargo por servicio. |
| Q-06 | ¿Cuántos complejos y salas habrá inicialmente? ¿Hay salas premium (VIP, IMAX, 4DX)? | Dimensionamiento y tarifas. | Varios complejos y salas estándar más VIP. |
| Q-07 | ¿Habrá venta en taquilla desde el día 1, o solo online? | Alcance del MVP (POS, caja, efectivo). | Solo online en el MVP. Taquilla en F2. |
| Q-08 | ¿Hay dulcería o concesiones que deban venderse en el mismo pedido? | Aumenta el alcance (inventario, preparación). | F3. |
| Q-09 | ¿Qué tipos de boleto y descuentos existen hoy (niño, tercera edad, estudiante, discapacidad, días de descuento)? ¿Qué edades? | Configuración de tarifas. | ADULT, CHILD (≤ 11), SENIOR (≥ 60) y un día de descuento. |
| Q-10 | ¿Duración del bloqueo de butacas y máximo de boletos por compra? | Equilibrio entre conversión y acaparamiento. | 8 min y 10 boletos. |
| Q-11 | ¿Hasta cuándo se puede comprar online respecto a la hora publicada? ¿La hora publicada incluye la publicidad? | Ventana de venta y expectativas del cliente. | La hora publicada es la de la publicidad, con 20 min de publicidad y cierre online a +10 min. |
| Q-12 | ¿Política de accesibilidad: liberar los espacios para silla de ruedas no vendidos antes de la función? | Accesibilidad y ocupación. | No liberar (MVP). |
| Q-13 | ¿Se requieren reportes para distribuidoras desde el inicio? ¿Con qué formato y periodicidad? | Obligación contractual habitual. | Exportación manual en el MVP. Módulo en F2. |
| Q-14 | ¿Se debe verificar la edad digitalmente (fecha de nacimiento, documento) o basta con el aviso y la verificación en puerta? | Fricción frente a cumplimiento. | Aviso + verificación en puerta. |
| Q-15 | ¿Se usará un proveedor de identidad externo (Keycloak, Auth0, Entra ID, Cognito) o identidad propia? | Arquitectura de Users. | Decisión técnica: ver los documentos técnicos. |
| Q-16 | ¿El sistema será de un solo exhibidor o un producto SaaS multi-exhibidor? | Multi-tenancy, aislamiento de datos y branding. | Un solo exhibidor. |
| Q-17 | ¿Semana cinematográfica de jueves a miércoles o de viernes a jueves? | Programación y reportes. | Jueves. |
| Q-18 | ¿Se permite elegir la versión del idioma (DOB/SUB) por función? ¿Hay versión original sin subtítulos? | Modelo de `ShowtimeVersion`. | Sí: DOB, SUB y original. |
| Q-19 | ¿Qué datos personales se piden al invitado (nombre, teléfono, documento)? | Privacidad y conversión. | Correo obligatorio, nombre opcional y teléfono opcional. |
| Q-20 | ¿Se necesitan app móvil y Wallet (Apple/Google) en el MVP? | Alcance del frontend. | Web responsive con QR en pantalla y en el correo. |

---

## Anexo A · Clasificación por edades por país

> **Aviso:** las categorías se resumen como referencia de modelado y pueden cambiar. **Deben verificarse con la normativa vigente** del país antes de la puesta en producción. El modelo (`System`, `Code`, `MinimumAge`, `Restriction`) se diseñó para admitir cualquiera de estos sistemas como datos, no como código.

| Sistema (`System`) | Códigos (resumen) | Notas para `Restriction` |
|---|---|---|
| `US-MPA` (EE. UU.) | G, PG, PG-13, R, NC-17 | R: menores de 17 **acompañados** (`AccompaniedBelowAge` = 17). NC-17: **restringida**, nadie de 17 años o menos (`MinimumAge` = 18). PG y PG-13 son orientativas. |
| `MX-RTC` (México) | AA, A, B, B15, C, D | C: 18+ **restringida**. D: adultos con contenido extremo, **restringida**. B y B15 se tratan como orientativas o restringidas según la política del exhibidor (verificar). |
| `CO-MC` (Colombia) | Para todos, 7, 12, 15, 18 (y categoría X) | Verificar qué categorías son restrictivas y si se permite el acceso de menores acompañados. |
| `ES-ICAA` (España) | TP (todos los públicos), +7, +12, +16, +18, X | Las calificaciones por edad son **recomendaciones**. X tiene un régimen especial de exhibición. |
| `AR-INCAA` (Argentina) | ATP, +13, +16, +18 (con variantes "con reserva" y "C") | Verificar el régimen de acceso de menores acompañados. |
| `CL-CCC` (Chile) | TE, TE+7, 14, 18 | Verificar. |
| República Dominicana | **Sin confirmar** | No encontré una fuente oficial con las categorías. Se pregunta a la DGCINE. Mientras, la demo usa un catálogo de ejemplo, marcado como tal. |

Ejemplo de datos de referencia (`classification_catalog`):

| system | code | min_age | restriction | accompanied_below_age |
|---|---|---|---|---|
| US-MPA | R | 17 | AccompaniedBelowAge | 17 |
| US-MPA | NC-17 | 18 | Restricted | — |
| MX-RTC | C | 18 | Restricted | — |
| ES-ICAA | +12 | 12 | Advisory | — |

---

## Anexo B · Ejemplo de cálculo de precio

**Contexto:** complejo en pesos dominicanos (DOP), `PricesIncludeTax = true` y cargo por servicio de 15 DOP por boleto. Se supone **ITBIS del 18 % en la entrada y en el cargo**; que la entrada de cine lo lleve está por confirmar ([08 §2](08-republica-dominicana-y-erp.md#2-lo-que-fija-el-país)). Los precios son inventados. Función 3D, sala VIP, viernes a las 20:00 (franja "noche").

| Paso | Regla aplicada | Butaca VIP-C4 (ADULT) | Butaca VIP-C5 (CHILD) |
|---|---|---|---|
| 1. Precio base por tipo de boleto, formato, día y franja | `PriceRule(3D, ADULT, fri, noche) = 220`; `PriceRule(3D, CHILD, fri, noche) = 170` | 220.00 | 170.00 |
| 2. Recargo por tipo de butaca | `PriceRule(seatType=VIP) +80` | 300.00 | 250.00 |
| 3. Descuentos (F3, promociones) | — | 300.00 | 250.00 |
| 4. Redondeo por línea | Centavo | 300.00 | 250.00 |
| 5. Cargo por servicio (por boleto, online) | `FeePolicy = 15` | 15.00 | 15.00 |
| **Total de la línea** |  | **315.00** | **265.00** |

- **Total de la reserva:** 580.00 DOP.
- **Desglose del ITBIS, línea por línea** (precio / 1.18, redondeado al centavo):

| Línea | Precio | Base | ITBIS |
|---|---:|---:|---:|
| Entrada ADULT | 300.00 | 254.24 | 45.76 |
| Entrada CHILD | 250.00 | 211.86 | 38.14 |
| Cargo por servicio (×2) | 30.00 | 25.42 | 4.58 |
| **Total** | **580.00** | **491.52** | **88.48** |

- **Manda la suma de las líneas.** Calculado sobre el total, el ITBIS daría 88.47: un centavo menos. La factura lleva el detalle por línea, así que el total sale de ahí y nunca se recalcula.
- El `PriceQuote` guarda cada paso, la versión del tarifario y la regla aplicada, para la auditoría y la atención al cliente.

---

## Anexo C · Trazabilidad historias ↔ reglas

| Historia | Reglas principales |
|---|---|
| HU-01 Cartelera | RN-MOV-021, RN-SHW-011, RN-SHW-012, RN-SHW-026, RN-PRC-017 |
| HU-02 Detalle | RN-MOV-008, RN-MOV-021, RN-SHW-010, RN-PRC-017 |
| HU-03 Mapa de butacas | RN-RES-002, RN-RES-004, RN-RES-027, RN-RES-028, RN-VEN-010 |
| HU-04 Bloqueo | RN-RES-001…008, RN-RES-012, RN-RES-029 |
| HU-05 Tipos de boleto y precio | RN-PRC-003…009, RN-PRC-013…015, RN-PRC-018, RN-RES-015…017 |
| HU-06 Pago | RN-RES-006, RN-RES-018…020, RN-PAY-001…012 |
| HU-07 Confirmación | RN-TKT-001, RN-TKT-002, RN-NOT-001, RN-NOT-002, RN-USR-003 |
| HU-08 Check-in | RN-TKT-003…009 |
| HU-09 Cancelación por el cliente | RN-RES-023, RN-RES-024, RN-PAY-011, RN-PAY-014…017 |
| HU-10 Alta de película | RN-MOV-001…015 |
| HU-11 Sala y layout | RN-VEN-004…012, RN-VEN-016, 017 |
| HU-12 Programación | RN-SHW-001…017, RN-SHW-023 |
| HU-13 Cancelar función | RN-SHW-019…021, RN-RES-025, RN-PAY-013, RN-NOT-003 |
| HU-14 Tarifario | RN-PRC-004, RN-PRC-005, RN-PRC-019 |
| HU-15 Bloqueo por el gerente | RN-RES-027, RN-VEN-015, RN-USR-008 |

---

*Fin del documento. Mantenerlo como fuente de verdad del dominio: toda regla nueva o modificada debe añadirse aquí con su ID antes de implementarse.*
