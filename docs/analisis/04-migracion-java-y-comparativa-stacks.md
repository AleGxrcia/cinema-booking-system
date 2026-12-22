# 04 · Migración a Java y comparativa de stacks — Cinema Booking System

> **Estado del documento:** 2026-12-21. Se apoya en [`01`](01-dominio-y-reglas-de-negocio.md) (reglas `RN-*`), [`02`](02-auditoria-tecnica-dotnet.md) (hallazgos `BUG-*`) y [`03`](03-plan-implementacion-dotnet.md) (plan .NET, `ADR-*`). **El catálogo de endpoints, errores y eventos de 03 §4 es el contrato común** que cumplen los dos backends.
> **Decisiones que aquí se dan por cerradas** (fijadas en 02 y 03): módulo **Bookings** con el inventario de butacas dentro, **Keycloak**, **checkout alojado** por la pasarela, contrato **`/api/v1`** con OpenAPI y ProblemDetails, **un esquema PostgreSQL por módulo** y avisos en vivo con **SignalR en .NET** y su equivalente en Java, **WebSocket con STOMP** ([§5.8](#58-bloquear-butacas-sin-doble-venta)).
> **Versiones:** consultadas el 2026-12-21 en Maven Central, npm y NuGet. El código Java de la sección 5 sale de un mini proyecto real; qué se compiló y qué se probó está en [§5.10](#510-qué-se-compiló-qué-se-probó-y-qué-no).

## Índice

1. [Veredicto](#1-veredicto)
2. [Spring Boot frente a Quarkus para este proyecto](#2-spring-boot-frente-a-quarkus-para-este-proyecto)
3. [Tabla de equivalencias .NET → Java → Quarkus → NestJS](#3-tabla-de-equivalencias-net--java--quarkus--nestjs)
4. [Estructura objetivo del proyecto Java](#4-estructura-objetivo-del-proyecto-java)
5. [Traducción de código representativo](#5-traducción-de-código-representativo)
6. [Estrategia de migración paso a paso](#6-estrategia-de-migración-paso-a-paso)
7. [Ruta de aprendizaje de Java y Spring para alguien de .NET](#7-ruta-de-aprendizaje-de-java-y-spring-para-alguien-de-net)
8. [Si se eligiera NestJS](#8-si-se-eligiera-nestjs)
9. [Fuentes](#9-fuentes)

---

## 1. Veredicto

### 1.1 Respuesta corta

- **¿Se puede migrar a Java?** Sí, sin obstáculos técnicos. El proyecto está al 10–15 %, son unas 4,7 mil líneas de C# y lo valioso (reglas, esquema de base de datos, contrato HTTP) no depende del lenguaje.
- **¿Conviene sustituir .NET por Java?** No como primer paso. Reescribir ahora no arregla nada que el Sprint 0 de 02 §10 no arregle con menos trabajo, y pospone el primer flujo que funcione de punta a punta.
- **Recomendación: estrategia dual (opción e), con .NET por delante.**
  1. **.NET 10 + React** es el producto: se termina siguiendo las fases de 03 (Sprint 0 y A–E).
  2. **Spring Boot 4.2 + Spring Modulith 2.2** es la segunda implementación, para aprender Java. Cumple el **mismo contrato OpenAPI**, usa el **mismo esquema de base de datos** y sirve al **mismo frontend React**.
  3. La parte Java va **siempre al menos una fase por detrás**. Así copia decisiones ya validadas y el MVP no depende de ella.
- **Framework Java recomendado: Spring Boot**, no Quarkus (razones en §2).
- **NestJS:** descartado para este dominio, aunque es una opción razonable en otras condiciones (§8).

### 1.2 Las cinco opciones

| | Opción | Qué implica |
|---|---|---|
| **a** | Terminar en .NET 10 + React | Sprint 0 y luego módulos. Un solo backend. No se aprende Java. |
| **b** | Migrar a Spring Boot + React | Se archiva el C#. Se rehace Movies y se sigue en Java. |
| **c** | Migrar a Quarkus + React | Igual que (b), con menos memoria y más piezas propias (límites de módulo, outbox). |
| **d** | Migrar a NestJS + React | TypeScript en todo el stack. No se aprende Java. |
| **e** | **Dual:** .NET principal + Spring Boot en paralelo | Un contrato, un esquema, un frontend, dos backends. Más trabajo total. El MVP no depende de la parte Java, pero las horas salen del mismo sitio (§6.2). |

### 1.3 Matriz de decisión ponderada

Notas de 1 (malo) a 5 (muy bueno). Son **juicios razonados**, no mediciones; la justificación está debajo de la tabla. Los pesos suman 100 y reflejan lo que pediste: terminar el proyecto y, a la vez, aprender Java.

| Criterio | Peso | a) .NET 10 | b) Spring Boot | c) Quarkus | d) NestJS | e) Dual .NET + Spring |
|---|---:|---:|---:|---:|---:|---:|
| Reutilizar lo hecho y llegar antes al MVP | 20 | 5 | 2 | 2 | 2 | 4 |
| Adquirir Java (objetivo explícito) | 12 | 1 | 5 | 4 | 1 | 5 |
| Curva de aprendizaje viniendo de .NET | 10 | 5 | 3 | 2 | 3 | 4 |
| Empleabilidad LatAm/España | 10 | 4 | 5 | 2 | 3 | 5 |
| Madurez para monolito modular | 10 | 4 | 5 | 3 | 3 | 5 |
| Ajuste a la concurrencia de butacas y al dinero | 10 | 5 | 5 | 5 | 3 | 5 |
| Ecosistema | 8 | 4 | 5 | 3 | 4 | 5 |
| Pruebas | 7 | 5 | 5 | 5 | 4 | 5 |
| Productividad | 6 | 5 | 4 | 4 | 4 | 2 |
| Coste de *hosting* | 4 | 4 | 3 | 5 | 5 | 3 |
| Rendimiento, arranque y memoria | 3 | 4 | 3 | 5 | 4 | 3 |
| **Total ponderado (sobre 5)** | **100** | **4,17** | **4,00** | **3,26** | **2,88** | **4,38** |

**Por qué esas notas**

- **Reutilizar lo hecho.** En (b), (c) y (d) se conserva el diseño, pero se tira el C# y el Sprint 0 pasa a ser "empezar de cero en un lenguaje nuevo". La opción dual pierde un punto porque compite por tu tiempo.
- **Curva desde .NET.** Spring se parece mucho a ASP.NET Core en conceptos (inyección, *middleware*, configuración por capas); cuestan los *proxies* y JPA. Quarkus añade CDI, JAX-RS y proceso en tiempo de compilación, con menos material en español. NestJS tiene una estructura familiar, pero cambia el modelo de ejecución (un solo hilo) y pierde un tipo decimal nativo.
- **Empleabilidad.** No encontré una encuesta fiable que separe Java y .NET por país. Un análisis de ofertas de 2026 sitúa .NET en el 10,9 % y Spring en el 8,8 % (subiendo desde 7,4 %), sin explicar su metodología. La conclusión prudente: **ambos tienen demanda sólida y saber los dos vale más que cualquiera por separado**. Quarkus aparece mucho menos como requisito; esa nota es estimación mía. Antes de decidir por este criterio, cuenta tú las ofertas de tu ciudad en LinkedIn o InfoJobs.
- **Monolito modular.** Spring Modulith verifica límites, publica eventos con registro transaccional y prueba módulos aislados. En .NET se consigue con proyectos separados + NetArchTest + outbox propio (02 §12.5). En Quarkus y Nest hay que montarlo.
- **Concurrencia de butacas.** La garantía de no vender dos veces está en PostgreSQL (clave primaria `(showtime_id, seat_id)` e `INSERT … ON CONFLICT DO NOTHING`), así que .NET, Spring y Quarkus empatan. NestJS puede hacer lo mismo, pero baja por el dinero: `number` es coma flotante y `numeric` llega como `string`.
- **Productividad.** Mantener dos backends es más lento que mantener uno. Es el precio real de la opción (e).
- ***Hosting* y rendimiento.** Pesan poco a propósito. Con el volumen de un cine, el cuello de botella será la base de datos, no el framework.

**¿Qué tan firme es el resultado?** Recalculé los totales cambiando los pesos:

| Escenario | a) .NET | b) Spring | c) Quarkus | d) Nest | e) Dual | Gana |
|---|---:|---:|---:|---:|---:|---|
| Pesos base | 4,17 | 4,00 | 3,26 | 2,88 | 4,38 | **e** |
| Aprender Java no importa (peso 0) | 4,60 | 3,86 | 3,16 | 3,14 | 4,30 | **a** |
| MVP pesa el doble | 4,31 | 3,67 | 3,05 | 2,73 | 4,32 | **e**, empate técnico con **a** |
| Java pesa el doble | 3,83 | 4,11 | 3,34 | 2,68 | 4,45 | **e** |
| Java pesa el doble y da igual lo ya hecho | 3,58 | 4,57 | 3,63 | 2,83 | 4,54 | **b**, empate técnico con **e** |
| *Hosting* y rendimiento pesan 12 cada uno | 4,15 | 3,85 | 3,51 | 3,11 | 4,18 | **e**, empate técnico con **a** |

Lectura: la opción dual gana **solo porque quieres aprender Java** (necesita un peso de al menos 7 en ese criterio para alcanzar a .NET). Si ese objetivo desaparece, termina en .NET y no abras el segundo frente. Quarkus y NestJS no ganan en ninguno de los escenarios probados.

### 1.4 Cuándo cambiar de opinión

| Si ocurre esto… | …entonces |
|---|---|
| Consigues un trabajo o prueba técnica en Java con fecha cercana | Invierte el orden: Spring Boot pasa a ser el principal (opción b) y .NET se congela al cerrar el Sprint 0 |
| Al cerrar la fase B, la parte Java va dos o más fases por detrás | Reduce Java a Movies + Bookings (lo que más enseña) y termina el MVP en .NET |
| Te resulta pesado mantener dos backends | Vuelve a (a). El contrato y el esquema siguen siendo válidos |
| El Sprint 0 de .NET se alarga mucho más de lo previsto | El problema no es el lenguaje. No empieces Java hasta cerrarlo |

> **Regla de oro de la estrategia dual:** ningún PR de Java se abre mientras la fase equivalente de .NET no esté cerrada. Dos proyectos al 40 % valen menos que uno al 100 %.

---

## 2. Spring Boot frente a Quarkus para este proyecto

### 2.1 Comparación en lo que importa aquí

| Aspecto | Spring Boot 4.2.1 | Quarkus 4.0.2 / 3.40 | Ventaja |
|---|---|---|---|
| **Límites entre módulos** | Spring Modulith 2.2: `ApplicationModules.of(...).verify()` detecta ciclos y accesos a paquetes internos (comprobado, §5.10); genera diagramas | Sin equivalente oficial: módulos Maven + ArchUnit | Spring |
| **Eventos entre módulos (outbox)** | *Event Publication Registry*: guarda cada publicación en la misma transacción y permite reintentar. Es casi el outbox de 02 §9.3, ya hecho | Eventos CDI en memoria; para fiabilidad, outbox propio o `debezium-quarkus-outbox` (exige Debezium y un *broker*) | Spring |
| **Pruebas por módulo** | `@ApplicationModuleTest` arranca un solo módulo; `Scenario` prueba flujos de eventos | `@QuarkusTest` arranca toda la aplicación (rápido, pero sin noción de módulo) | Spring |
| **Entorno local** | `spring-boot-docker-compose` levanta tu `compose.yaml`; Testcontainers con `@ServiceConnection` | **Dev Services**: levanta PostgreSQL y Keycloak sin configurar nada; recarga en caliente excelente | Quarkus |
| **Arranque y memoria** | Correctos en JVM; mejorables con AOT/CDS; nativo con GraalVM | Su punto fuerte, sobre todo en nativo | Quarkus |
| **Persistencia** | Spring Data JPA + `JdbcClient`; Hibernate 7.4 final | Panache muy cómodo. **Quarkus 4.0.2 incluye Hibernate ORM 8.0.0.CR2**, una versión candidata | Spring, hoy |
| **Seguridad con Keycloak** | *Resource server* maduro; hay que mapear los roles del *claim* `realm_access` | `quarkus-oidc` entiende los roles de Keycloak sin código | Quarkus |
| **Errores RFC 9457** | `ProblemDetail` nativo | Extensión de terceros (`quarkus-resteasy-problem`) o `ExceptionMapper` propio | Spring |
| **Tareas periódicas en varias réplicas** | `@Scheduled` + ShedLock, o `FOR UPDATE SKIP LOCKED` | `quarkus-scheduler` / Quartz en clúster, o el mismo SQL | Empate |
| **Material y ofertas de empleo** | Mucho más, también en español | Menos; concentrado en el entorno Red Hat | Spring |
| **Transferencia a tu perfil** | Es lo que piden la mayoría de ofertas de Java | Estándares Jakarta (CDI, JAX-RS), útiles pero menos pedidos | Spring |

### 2.2 El momento importa: Quarkus acaba de cambiar de versión mayor

Quarkus 4.0 salió hace pocas semanas y Maven Central ya ofrece la 4.0.2. Comprobé su BOM: fija `hibernate-core` en **8.0.0.CR2**, a la espera de que se cierren Jakarta Persistence 4.0 y Jakarta Data 1.1. Si eliges Quarkus **ahora**, usa la rama **3.40** (su BOM 3.40.2.1 lleva Hibernate 7.4.17.Final) y sube a la 4.x cuando Hibernate 8 sea final.

Spring Boot 4.2.1 no tiene ese problema: gestiona Hibernate 7.4.18.Final y Jackson 3.1.9. Según fuentes secundarias, tiene soporte abierto hasta el 31 de diciembre de 2027. **Evita empezar en Boot 4.0**, cuyo soporte abierto termina este 31 de diciembre.

### 2.3 Decisión

**Spring Boot 4.2 + Spring Modulith 2.2.** Las dos piezas más delicadas de este proyecto son los límites entre módulos y los eventos fiables entre ellos. Spring las trae resueltas; en Quarkus tendrías que construirlas, y eso no es lo que quieres aprender primero.

**Elige Quarkus si…**
- vas a desplegar en *serverless* o en contenedores muy pequeños, donde cada segundo de arranque cuesta dinero;
- la empresa que te interesa trabaja con Red Hat/OpenShift;
- divides el sistema en microservicios, donde Modulith aporta poco;
- quieres un segundo proyecto Java. Portar **solo Bookings** a Quarkus cuando ya sepas Spring es un ejercicio corto y muy instructivo.

### 2.4 Qué no hace Spring Modulith (para no llevarse sorpresas)

- **No es un *broker*.** Entrega los eventos dentro del mismo proceso. Para sacarlos fuera existe la externalización a Kafka, RabbitMQ y otros.
- **Entrega "al menos una vez".** Un evento puede repetirse, así que cada consumidor debe ser idempotente, igual que en 02 §9.3.
- **No reintenta solo por defecto.** Hay que activar `republish-outstanding-events-on-restart` o programar un reenvío de publicaciones incompletas. Con varias réplicas, la republicación al arrancar puede duplicar entregas: es preferible el reenvío programado con un bloqueo.
- **No garantiza orden.** Los *listeners* son asíncronos. Los consumidores comparan la versión del evento antes de sobrescribir, como hace `source_version` en 03 §4.5.2.
- **No tolera ciclos entre módulos**, ni siquiera a través de interfaces públicas. El diseño de 03 los tiene (Movies ↔ Showtimes, Showtimes ↔ Bookings) y en .NET los rompen los proyectos `Contracts`. En Java hace falta el equivalente (§4.3).
- **Verifica paquetes, no esquemas.** Nada impide que un módulo escriba SQL contra el esquema de otro. Para eso: un usuario de base de datos por módulo o un test que revise el SQL.

---

## 3. Tabla de equivalencias .NET → Java → Quarkus → NestJS

La columna **.NET** es el destino que fijan 02 y 03, no el código actual. **Spring Boot** es la opción Java recomendada. Las versiones exactas están en §3.9.

### 3.1 Estructura y arranque

| Concepto | .NET 10 | Spring Boot (recomendado) | Quarkus | NestJS |
|---|---|---|---|---|
| Solución y proyectos | `.slnx` + 4 `.csproj` por módulo | **Un solo módulo Maven** y un paquete por módulo de negocio, verificado con Modulith | Un módulo Maven por contexto (el compilador impone el límite) | Un paquete y un `@Module()` por contexto; monorepo Nx si crece |
| Versiones centralizadas | `Directory.Packages.props` | `spring-boot-starter-parent` + BOM de Modulith | `quarkus-bom` | `package.json` + *lockfile* |
| Versión del SDK | `global.json` | `java.version` en el POM + Maven Wrapper (`mvnw`) | Igual | `engines` + `.nvmrc` |
| Punto de entrada | `Program.cs` | Clase con `@SpringBootApplication` | Ninguno obligatorio | `main.ts` + `AppModule` |
| Registro de módulos | `IModule` explícito (02 §4.6) | Escaneo de paquetes desde la clase raíz | Índice Jandex en compilación | `imports: []` explícito |
| Inyección de dependencias | `IServiceCollection`; `Scoped` por petición | Contenedor de beans; **singleton por defecto** | CDI (Arc); `@ApplicationScoped` | Proveedores; singleton por defecto |
| Decoradores transversales | Scrutor `Decorate` | AOP por *proxy* (`@Transactional`, `@Cacheable`) o `@Aspect` | `@Interceptor` de CDI | *Interceptors*, *guards*, *pipes* |
| Configuración | `appsettings.{Env}.json` + `IOptions<T>` validado | `application.yml` + perfiles + `@ConfigurationProperties` `@Validated` en un `record` | `application.properties` + `@ConfigMapping` | `@nestjs/config` + esquema zod |
| Variables de entorno | `Auth__Authority` | `AUTH_AUTHORITY` (*relaxed binding*) | `AUTH_AUTHORITY` | `process.env` validado |
| Secretos en desarrollo | `dotnet user-secrets` | `.env` ignorado + `spring.config.import=optional:file:.env[.properties]` | `.env` leído de serie | `.env` |

> **Ojo con el singleton.** En .NET un manejador `Scoped` puede guardar estado de la petición en un campo. En Spring el mismo bean atiende todas las peticiones a la vez: **los beans no llevan estado mutable**.

### 3.2 Casos de uso, validación y errores

| Concepto | .NET 10 | Spring Boot | Quarkus | NestJS |
|---|---|---|---|---|
| MediatR / CQRS | `IDispatcher` propio + `ICommandHandler<,>` | **Sin bus.** Un `@Service` por caso de uso con un método `handle(...)`, inyectado en el controlador | Igual, con `@ApplicationScoped` | `@nestjs/cqrs` (`CommandBus`, `QueryBus`) o servicios sin bus |
| Comando / consulta | `record : ICommand<Result<T>>` | `record` de Java | `record` de Java | `class` o tipo inferido de zod |
| Validación de forma | FluentValidation + decorador | Jakarta Bean Validation (`@NotBlank`, `@Size`) + `@Valid` | `quarkus-hibernate-validator` | `nestjs-zod` o `class-validator` |
| Validación de negocio | En el agregado, devuelve `Result` | Igual | Igual | Igual |
| Contrato entre módulos | Proyecto `X.Contracts` | Paquete `contracts.x` con `@NamedInterface` (§4.3) | Módulo Maven `x-api` | Librería o carpeta `contracts/` |
| `Result<T>` / `Error` | Clases propias | `sealed interface Result<T>` con `Ok` y `Err` + `switch` exhaustivo | Igual | `neverthrow` o unión discriminada |
| `Error` como nombre | `Error` | `DomainError`, porque `java.lang.Error` ya existe | Igual | `DomainError`, por el `Error` global |
| ProblemDetails | `IExceptionHandler` + `AddProblemDetails` | `ProblemDetail` + `@RestControllerAdvice` | `quarkus-resteasy-problem` o `ExceptionMapper` | `ExceptionFilter` propio |
| Endpoints | Minimal APIs + `IEndpoint` | `@RestController` | `@Path` (Quarkus REST) | `@Controller` |
| OpenAPI | `Microsoft.AspNetCore.OpenApi` | `springdoc-openapi` | `quarkus-smallrye-openapi` | `@nestjs/swagger` |
| Paginación | `PagedResult<T>` propio | Mismo `record`; **no** exponer `Page<T>` de Spring Data, porque su JSON es distinto | Mismo `record` | Mismo tipo |

### 3.3 Dominio

| Concepto | .NET 10 | Spring Boot / Java | Quarkus | NestJS |
|---|---|---|---|---|
| Entidad / raíz de agregado | `Entity`, `AggregateRoot` | `@MappedSuperclass AggregateRoot` con lista de eventos; o `AbstractAggregateRoot` de Spring Data | Igual, sin Spring Data | Clase base propia o `AggregateRoot` de `@nestjs/cqrs` |
| Eventos de dominio | `IDomainEvent` + interceptor `SaveChanges` | El caso de uso los extrae y publica con `ApplicationEventPublisher` | `Event<T>.fire()` de CDI | `EventBus` / `mergeObjectContext` |
| Objeto de valor | `sealed record` + fábrica con `Result` | `record` `@Embeddable` + fábrica estática con `Result` | Igual | Clase con constructor privado o tipo *branded* |
| Constructor privado en VO | Sí (`private` en el `record`) | **No:** el constructor canónico de un `record` público es público. Se protege validando dentro y lanzando excepción | Igual | Sí |
| Identificadores tipados | `record struct MovieId(Guid)` | `record MovieId(UUID)`; en JPA exige `@EmbeddedId` o un conversor. **En la primera versión, `UUID` a secas** | Igual | Tipo *branded* |
| UUID v7 | `Guid.CreateVersion7()` | `@UuidGenerator` de Hibernate o `uuid-creator`; Java 21 no lo trae | Igual | `uuid` v7 |
| Dinero | `Money(decimal, Currency)` | `Money(BigDecimal, Currency)`; comparar con `compareTo`, **nunca `equals`** (`2.0` ≠ `2.00`) | Igual | `decimal.js`; en JSON, como cadena |
| Redondeo | `MidpointRounding` | `RoundingMode.HALF_UP`, siempre explícito en `setScale` y `divide` | Igual | `Decimal.ROUND_HALF_UP` |
| Fecha sin hora | `DateOnly` | `LocalDate` | Igual | `string` ISO o `Temporal.PlainDate` |
| Instante | `DateTimeOffset` en UTC | `Instant` | Igual | `Date` (precisión de milisegundos) |
| Zona horaria | `TimeZoneInfo` | `ZoneId` + `ZonedDateTime` | Igual | Luxon o `Temporal` |
| Reloj inyectado | `TimeProvider` / `FakeTimeProvider` | `java.time.Clock` / `Clock.fixed(...)` | Igual | Proveedor `Clock` propio |
| Ausencia de valor | `T?` con *nullable reference types* | `Optional<T>` **solo en retornos** + JSpecify (`@NullMarked`) | Igual | `T \| undefined` con `strict` |

### 3.4 Persistencia

| Concepto | .NET 10 | Spring Boot | Quarkus | NestJS |
|---|---|---|---|---|
| ORM de escritura | EF Core 10, un `DbContext` por módulo | Spring Data JPA (Hibernate); un `EntityManager` y `@Table(schema = "movies")` | Hibernate ORM + Panache | MikroORM (tiene *Unit of Work* e *identity map*) |
| Unidad de trabajo | `SaveChangesAsync` explícito | `@Transactional` o `TransactionTemplate`; el *commit* escribe los cambios | `@Transactional` / `QuarkusTransaction` | `em.flush()` / `em.transactional()` |
| Seguimiento de cambios | *Change tracker*; `AsNoTracking` para leer | *Persistence context*; para leer se usan proyecciones con SQL | Igual | *Identity map* por petición |
| Concurrencia optimista | `xmin` con `IsRowVersion()` | `@Version long version` | `@Version` | `@Property({ version: true })` |
| Lecturas | Dapper | **`JdbcClient`** para empezar; jOOQ si crecen las consultas dinámicas | `quarkus-jooq` o consultas nativas | Kysely o SQL plano |
| *Driver* y *pool* | Npgsql, *pool* incluido | PgJDBC + HikariCP (incluido) | PgJDBC + Agroal | `pg` |
| Migraciones | EF Migrations (se generan del modelo) | **Flyway**: SQL escrito a mano y `ddl-auto: validate` | `quarkus-flyway` | Migraciones del ORM elegido |
| Un esquema por módulo | `HasDefaultSchema("movies")` | `@Table(schema = …)` + una carpeta de migraciones por módulo | Igual | `schema` en la entidad |
| Bloqueo pesimista | SQL `FOR UPDATE` | `@Lock(PESSIMISTIC_WRITE)` o SQL | Igual | `LockMode.PESSIMISTIC_WRITE` |
| Reserva atómica de butacas | SQL con `ON CONFLICT DO NOTHING` | **El mismo SQL** con `JdbcClient` | El mismo SQL | El mismo SQL |
| Tipos de PostgreSQL | Soporte nativo de Npgsql | `@JdbcTypeCode(SqlTypes.JSON)`, `SqlTypes.ARRAY`; rangos solo con SQL | Igual | Depende del ORM |

### 3.5 Mensajería, tareas, tiempo real y caché

| Concepto | .NET 10 | Spring Boot | Quarkus | NestJS |
|---|---|---|---|---|
| Outbox | Tabla `outbox_messages` propia por módulo | ***Event Publication Registry*** de Modulith (una sola tabla `event_publication`) | Propio o Debezium | Propio |
| Consumidor | `IIntegrationEventHandler` + inbox | `@ApplicationModuleListener` (asíncrono, transacción nueva) + idempotencia propia | `@Observes(during = AFTER_SUCCESS)` | `@EventsHandler` + inbox propio |
| *Broker*, si hiciera falta | Wolverine o RabbitMQ.Client | Externalización de Modulith, Spring AMQP o Spring Kafka | `quarkus-messaging` | `@nestjs/microservices` |
| Tareas periódicas | `BackgroundService` + `PeriodicTimer` | `@Scheduled` + ShedLock | `@Scheduled` de `quarkus-scheduler` | `@nestjs/schedule` |
| Trabajos persistentes | Hangfire | JobRunr o `db-scheduler` | Quartz | BullMQ (exige Redis) |
| Tiempo real (mapa, pago, backoffice) | **SignalR**: hubs tipados y grupos | **WebSocket con STOMP**: `@EnableWebSocketMessageBroker` y destinos `/topic/…` | `quarkus-websockets-next`, con los grupos a mano | `@WebSocketGateway` con Socket.IO y sus *rooms* |
| Caché | `HybridCache` | `@Cacheable` + Caffeine; Redis con varias réplicas | `quarkus-cache` | `@nestjs/cache-manager` |
| Correo | MailKit | `spring-boot-starter-mail` | `quarkus-mailer` | Nodemailer |
| Cliente HTTP resistente | `HttpClient` + resiliencia de Microsoft | `RestClient` + Resilience4j | REST Client + SmallRye Fault Tolerance | `undici` + reintentos propios |

> **Cada backend usa su herramienta: SignalR en .NET y STOMP en Spring.** No hay servidor oficial de SignalR para Java, así que el frontend necesita un adaptador por backend. Se acepta porque es pequeño y está aislado detrás de `SeatMapChannel`, y porque aprender las dos vale más en un portafolio que evitar una. Lo que no cambia es el contrato: los mismos mensajes, una `version` que sube de uno en uno y, si hay un salto, volver a pedir el mapa. La alternativa común era SSE, con un solo adaptador; sigue siendo válida si algún día sobra complejidad.

### 3.6 Seguridad

| Concepto | .NET 10 | Spring Boot | Quarkus | NestJS |
|---|---|---|---|---|
| Proveedor de identidad | Keycloak | **El mismo Keycloak y el mismo *realm*** | Igual | Igual |
| Validar el JWT | `AddJwtBearer` | *Resource server*: `issuer-uri` + `audiences` | `quarkus-oidc` | `jose` + *guard* propio o Passport |
| Roles de Keycloak | Transformación de *claims* | `JwtAuthenticationConverter` que lee `realm_access.roles` | Automático | *Guard* propio |
| Autorización por rol | `RequireAuthorization("policy")` | `authorizeHttpRequests` o `@PreAuthorize` | `@RolesAllowed` | `@Roles()` + *guard* |
| Autorización por complejo | `IAuthorizationHandler` | `AuthorizationManager` o bean usado en `@PreAuthorize` | `SecurityIdentityAugmentor` | *Guard* con consulta |
| CORS | `AddCors` | `CorsConfigurationSource` | `quarkus.http.cors.*` | `enableCors` |
| Límite de peticiones | `AddRateLimiter` | Bucket4j o en el *gateway* | Igual | `@nestjs/throttler` |

### 3.7 Observabilidad

| Concepto | .NET 10 | Spring Boot | Quarkus | NestJS |
|---|---|---|---|---|
| *Logging* | Serilog | SLF4J + Logback, con *logging* estructurado de Boot | JBoss Logging + `quarkus-logging-json` | `nestjs-pino` |
| Seq | *Sink* de Serilog u OTLP | Por OTLP | Por OTLP | Por OTLP |
| Trazas y métricas | OpenTelemetry .NET | `spring-boot-starter-opentelemetry` + Micrometer | `quarkus-opentelemetry` | SDK de OpenTelemetry |
| Sondas | `/health/live`, `/health/ready` | Actuator: `/actuator/health/liveness` y `/readiness` | `/q/health/live` y `/ready` | `@nestjs/terminus` |
| Contexto por petición | `LogContext` | MDC (cuidado al cambiar de hilo) | MDC | `AsyncLocalStorage` |

### 3.8 Pruebas y calidad

| Concepto | .NET 10 | Spring Boot | Quarkus | NestJS |
|---|---|---|---|---|
| *Framework* de pruebas | xUnit v3 + Shouldly | JUnit + AssertJ | JUnit + AssertJ | Vitest o Jest |
| Dobles | NSubstitute | Mockito, `@MockitoBean` | `@InjectMock` | `vi.fn()` |
| Prueba por HTTP | `WebApplicationFactory` | `@SpringBootTest` + MockMvc o `RestTestClient` | `@QuarkusTest` + REST Assured | Supertest |
| PostgreSQL real | Testcontainers | Testcontainers + `@ServiceConnection` | Dev Services | `@testcontainers/postgresql` |
| Reglas de arquitectura | NetArchTest | **Modulith `verify()` + ArchUnit** | ArchUnit | `dependency-cruiser` |
| Esperas asíncronas | *Polling* propio | Awaitility | Awaitility | `vi.waitFor` |
| Datos de prueba | Bogus | Instancio, Datafaker | Igual | `@faker-js/faker` |
| Simular HTTP externo | WireMock.Net | WireMock | WireMock (Dev Services) | `nock` o MSW |
| Cobertura | Coverlet | JaCoCo | `quarkus-jacoco` | `c8` |
| Formato y análisis | `dotnet format` + analizadores | Spotless + Error Prone o SonarQube | Igual | ESLint + Prettier, o Biome |
| Actualizaciones de versión | *Upgrade assistant* | OpenRewrite | `quarkus update` (usa OpenRewrite) | *Codemods* |

### 3.9 Versiones de referencia

Últimas estables a 2026-12-21, salvo que se indique otra cosa.

| Java | Versión | Gestionada por Boot 4.2.1 |
|---|---|---|
| Spring Boot | 4.2.1 | — |
| Spring Framework / Security | 7.1.1 / 7.2.1 | Sí |
| Spring Modulith | 2.2.0 | No: BOM propio |
| Hibernate ORM | 7.4.18.Final | Sí |
| Jackson | 3.1.9 (paquete `tools.jackson`) | Sí |
| Flyway | 12.11.0 (la última publicada es 13.15.0) | Sí; no forzar la 13 |
| PgJDBC | 42.7.15 | Sí |
| JUnit / AssertJ / Testcontainers | 6.1.3 / 3.27.7 / 2.0.5 | Sí |
| ArchUnit | 1.5.1 | No |
| springdoc-openapi | 3.3.0 | No |
| jOOQ | 3.21.10 | Sí, con el *starter* de jOOQ |
| ShedLock / Caffeine | 7.13.0 / 3.3.1 | No / Sí |
| Spotless Maven / OpenRewrite `rewrite-spring` | 3.12.0 / 6.37.1 | No |
| WireMock standalone / Instancio | 3.13.3 / 6.2.2 | No |
| Keycloak (servidor) | 26.8.4 | — |
| Quarkus | 4.0.2; **3.40.2.1** si se quiere Hibernate final | — |

| Node | Versión | Nota |
|---|---|---|
| `@nestjs/core` | 12.7.4 | |
| `@nestjs/cqrs` / `@nestjs/swagger` | 12.1.3 | |
| `@mikro-orm/core` | 7.2.16 | Recomendado para la escritura |
| `drizzle-orm` | 0.45.4 | Sigue en 0.x |
| `typeorm` | 1.1.4 | |
| `prisma` | **7.10.1** | ⚠️ La etiqueta `latest` de npm apunta a `8.0.0-rc.45`, mientras que `@prisma/client` sigue en 7.10.1. **Fija la versión a mano** |
| `kysely` | 0.29.10 | |
| `zod` / `nestjs-zod` | 4.6.7 / 5.6.0 | |
| `neverthrow` | 8.2.0 | Sin versiones nuevas desde febrero de 2025 |
| `vitest` / `testcontainers` | 5.1.2 / 12.2.3 | |
| `dependency-cruiser` | 18.9.1 | |

---

## 4. Estructura objetivo del proyecto Java

### 4.1 Dónde vive

```text
cinema-booking-system/
├── docs/api/openapi.json        # contrato único: lo genera .NET, lo cumplen los dos
├── contract-tests/              # colección Hurl; se ejecuta contra cualquiera de los dos backends
├── deploy/docker-compose.yml    # PostgreSQL, Keycloak y Mailpit, compartidos
├── frontend/                    # React, sin cambios
├── backend/                     # .NET (principal)
└── java/                        # Spring Boot (segunda implementación)
    ├── mvnw · pom.xml
    └── src/
        ├── main/java/com/cinema/
        │   ├── CinemaApplication.java
        │   ├── shared/                      # módulo abierto: lo puede usar cualquiera
        │   │   ├── domain/                  # Result, DomainError, AggregateRoot, DomainEvent, Money
        │   │   └── web/                     # ProblemDetails, GlobalExceptionHandler, idempotencia, seguridad
        │   ├── contracts/                   # ≈ los proyectos *.Contracts de .NET
        │   │   ├── movies/                  # MoviesApi, MovieArchivedV1, MovieRuntimeChangedV1
        │   │   ├── cinemas/ showtimes/ pricing/ bookings/ payments/ users/ notifications/
        │   ├── movies/
        │   │   ├── domain/                  # Movie, MovieTitle, Classification, MovieRepository (puerto)
        │   │   ├── application/             # CreateMovieDraft + UseCase, MovieQueries (puerto)
        │   │   ├── infrastructure/          # JPA, JdbcClient, implementación de MoviesApi, listeners
        │   │   └── web/                     # MovieController, AdminMovieController
        │   ├── cinemas/ showtimes/ pricing/ bookings/ payments/ users/     # misma forma
        │   └── notifications/               # sin domain/
        ├── main/resources/
        │   ├── application.yml
        │   └── db/migration/
        │       ├── __root/                  # lo común: event_publication, idempotencia
        │       └── movies/ cinemas/ showtimes/ …   # una carpeta y un historial por módulo
        └── test/java/com/cinema/            # ArchitectureTest, *IntegrationTest y tests por módulo
```

**Un solo módulo Maven.** Modulith comprueba los límites con un test, así que ocho módulos Maven añadirían ruido sin ganar mucho. Divide solo si la compilación se vuelve lenta o si otro equipo toma un módulo.

### 4.2 Fichero de construcción

Todas las dependencias se resolvieron contra Maven Central y compilaron juntas. Las que no llevan versión las gestiona Spring Boot o el BOM de Modulith.

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-parent</artifactId><version>4.2.1</version>
    <relativePath/>
  </parent>
  <groupId>com.cinema</groupId><artifactId>cinema-booking</artifactId><version>0.1.0-SNAPSHOT</version>

  <properties>
    <java.version>25</java.version>               <!-- LTS. El PoC se compiló con 21 -->
    <spring-modulith.version>2.2.0</spring-modulith.version>
    <springdoc.version>3.3.0</springdoc.version>
    <shedlock.version>7.13.0</shedlock.version>
    <archunit.version>1.5.1</archunit.version>
  </properties>

  <dependencyManagement><dependencies>
    <dependency>
      <groupId>org.springframework.modulith</groupId><artifactId>spring-modulith-bom</artifactId>
      <version>${spring-modulith.version}</version><type>pom</type><scope>import</scope>
    </dependency>
  </dependencies></dependencyManagement>

  <dependencies>
    <!-- Web, validación y seguridad (Keycloak como emisor de tokens) -->
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-webmvc</artifactId></dependency>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-validation</artifactId></dependency>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-websocket</artifactId></dependency>   <!-- ≈ SignalR -->
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-security-oauth2-resource-server</artifactId></dependency>
    <dependency><groupId>org.springdoc</groupId><artifactId>springdoc-openapi-starter-webmvc-ui</artifactId><version>${springdoc.version}</version></dependency>
    <!-- Datos: JPA para escribir (≈ EF Core), JdbcClient para leer (≈ Dapper), Flyway para migrar -->
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-data-jpa</artifactId></dependency>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-jdbc</artifactId></dependency>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-flyway</artifactId></dependency>
    <dependency><groupId>org.flywaydb</groupId><artifactId>flyway-database-postgresql</artifactId></dependency>
    <dependency><groupId>org.postgresql</groupId><artifactId>postgresql</artifactId><scope>runtime</scope></dependency>
    <!-- Monolito modular: límites, eventos persistentes (≈ outbox) y migraciones por módulo -->
    <dependency><groupId>org.springframework.modulith</groupId><artifactId>spring-modulith-starter-core</artifactId></dependency>
    <dependency><groupId>org.springframework.modulith</groupId><artifactId>spring-modulith-starter-jdbc</artifactId></dependency>
    <dependency><groupId>org.springframework.modulith</groupId><artifactId>spring-modulith-runtime</artifactId></dependency>
    <!-- Operación -->
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-actuator</artifactId></dependency>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-opentelemetry</artifactId></dependency>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-mail</artifactId></dependency>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-cache</artifactId></dependency>
    <dependency><groupId>com.github.ben-manes.caffeine</groupId><artifactId>caffeine</artifactId></dependency>
    <dependency><groupId>net.javacrumbs.shedlock</groupId><artifactId>shedlock-spring</artifactId><version>${shedlock.version}</version></dependency>
    <dependency><groupId>net.javacrumbs.shedlock</groupId><artifactId>shedlock-provider-jdbc-template</artifactId><version>${shedlock.version}</version></dependency>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-docker-compose</artifactId><scope>runtime</scope><optional>true</optional></dependency>

    <!-- Pruebas -->
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-test</artifactId><scope>test</scope></dependency>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-webmvc-test</artifactId><scope>test</scope></dependency>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-testcontainers</artifactId><scope>test</scope></dependency>
    <dependency><groupId>org.testcontainers</groupId><artifactId>testcontainers-postgresql</artifactId><scope>test</scope></dependency>
    <dependency><groupId>org.testcontainers</groupId><artifactId>testcontainers-junit-jupiter</artifactId><scope>test</scope></dependency>
    <dependency><groupId>org.springframework.modulith</groupId><artifactId>spring-modulith-starter-test</artifactId><scope>test</scope></dependency>
    <dependency><groupId>com.tngtech.archunit</groupId><artifactId>archunit-junit5</artifactId><version>${archunit.version}</version><scope>test</scope></dependency>
    <dependency><groupId>org.awaitility</groupId><artifactId>awaitility</artifactId><scope>test</scope></dependency>
  </dependencies>

  <build><plugins>
    <plugin><groupId>org.springframework.boot</groupId><artifactId>spring-boot-maven-plugin</artifactId></plugin>
  </plugins></build>
</project>
```

**Cambios de nombre que confunden si sigues tutoriales antiguos** (Boot 4 y Testcontainers 2):

| Antes | Ahora |
|---|---|
| `spring-boot-starter-web` | `spring-boot-starter-webmvc` |
| `flyway-core` a secas | `spring-boot-starter-flyway` + `flyway-database-postgresql` |
| `com.fasterxml.jackson.databind` | `tools.jackson.databind` (las anotaciones no cambian de paquete) |
| `org.testcontainers:postgresql` | `org.testcontainers:testcontainers-postgresql` |
| `org.testcontainers.containers.PostgreSQLContainer<?>` | `org.testcontainers.postgresql.PostgreSQLContainer`, sin genérico |
| `@AutoConfigureMockMvc` en `…boot.test.autoconfigure.web.servlet` | En `org.springframework.boot.webmvc.test.autoconfigure` |

### 4.3 El problema de los ciclos y el módulo `contracts`

El grafo de 03 §2.2 tiene ciclos lógicos: Movies pregunta a Showtimes si hay funciones futuras, y Showtimes pregunta a Movies por la duración. En .NET no molestan, porque cada uno depende solo del proyecto `Contracts` del otro.

Spring Modulith rechaza cualquier ciclo entre módulos, **aunque pase solo por interfaces públicas**. Lo probé: al colocar `ShowtimesApi` dentro de `showtimes` y `MovieArchivedV1` dentro de `movies`, `verify()` falla con `Cycle detected: Slice movies -> …`.

**Solución:** un módulo `contracts` que no depende de nadie, con un subpaquete por contexto expuesto como interfaz con nombre:

```java
// contracts/package-info.java
@org.springframework.modulith.ApplicationModule(displayName = "Contracts", allowedDependencies = {})
package com.cinema.contracts;

// contracts/showtimes/package-info.java
@org.springframework.modulith.NamedInterface("showtimes")
package com.cinema.contracts.showtimes;

// movies/package-info.java: Movies solo puede usar estos contratos. Cualquier otro rompe el test
@org.springframework.modulith.ApplicationModule(displayName = "Movies",
    allowedDependencies = {"shared", "contracts::movies", "contracts::showtimes"})
package com.cinema.movies;
```

Es la misma idea que en .NET, con una ventaja: `allowedDependencies` deja escrito **quién puede hablar con quién**, y el test lo hace cumplir.

### 4.4 De los contextos de 01 y 03 a los módulos Java

`allowedDependencies` de cada módulo. Todos incluyen además `shared`.

| Módulo | Esquema | Contratos que puede usar | Por qué |
|---|---|---|---|
| `movies` | `movies` | `movies`, `showtimes` | Funciones futuras antes de archivar (RN-MOV-014) |
| `cinemas` | `cinemas` | `cinemas`, `showtimes` | Conflictos al cerrar una sala (RN-VEN-013) |
| `showtimes` | `showtimes` | `showtimes`, `movies`, `cinemas`, `pricing`, `bookings` | Película, sala, precio y ventas al programar |
| `pricing` | `pricing` | `pricing` | No llama a nadie: recibe todo el contexto |
| `bookings` | `bookings` | `bookings`, `showtimes`, `cinemas`, `pricing`, `payments`, `notifications` | Eventos de función, layout, cotización y pago |
| `payments` | `payments` | `payments`, `bookings` | Cancela o reembolsa según los eventos de Bookings |
| `users` | `users` | `users` | Roles y alcance por complejo |
| `notifications` | `notifications` | `notifications`, `bookings` | Datos del correo y QR |

### 4.5 Reglas de dependencia y cómo se comprueban

| Regla de 03 §2.2 | En Java | Se comprueba con |
|---|---|---|
| AT-01 El dominio no depende de frameworks | `..domain..` no usa Spring, ni las demás capas. **Excepción aceptada:** anotaciones `jakarta.persistence` | ArchUnit |
| AT-02 Application no conoce Infrastructure | Igual, y tampoco `..web..` | ArchUnit |
| AT-03 Entre módulos, solo `Contracts` | `allowedDependencies` + paquetes internos | **Modulith `verify()`** |
| AT-04 Los contratos solo exponen tipos simples | `..contracts..` solo depende de `java..` | ArchUnit |
| AT-05 Los endpoints no tocan la persistencia | `..web..` no usa `JdbcClient` ni repositorios | ArchUnit |
| AT-06 Nadie lee el reloj del sistema | Sin `Instant.now()`, `LocalDate.now()`… | ArchUnit |
| AT-07 Cada comando tiene un handler | No aplica: el controlador inyecta el caso de uso. Si falta, la aplicación no arranca | El contenedor de Spring |
| AT-08 Autorización explícita | `anyRequest().denyAll()` al final de la configuración | Test de seguridad |

> **¿JPA en el dominio?** La alternativa pura es tener clases JPA separadas y convertir entre ambas. Duplica cada agregado y obliga a gestionar a mano los cambios. EF Core permite mapear desde fuera; en Java lo equivalente es un `orm.xml`, poco usado hoy. Para este proyecto, las anotaciones en el dominio son un coste razonable.

---

## 5. Traducción de código representativo

Todo el código de esta sección está **copiado del mini proyecto que compila y pasa los tests** (§5.10). Se omiten `package`, `import` y lo que se indica con `…`.

### 5.1 `Result` y `DomainError`

En C# puedes olvidar comprobar `IsSuccess`. Con `sealed` + `switch`, Java no compila si falta un caso.

```java
public sealed interface Result<T> permits Result.Ok, Result.Err {

    record Ok<T>(T value) implements Result<T> { }

    record Err<T>(DomainError error) implements Result<T> { }

    static <T> Result<T> ok(T value) { return new Ok<>(value); }

    static Result<Void> ok() { return new Ok<>(null); }

    static <T> Result<T> fail(DomainError error) { return new Err<>(error); }

    default boolean isSuccess() { return this instanceof Ok; }

    default boolean isFailure() { return this instanceof Err; }

    // value() y error(): lanzan IllegalStateException si se usan en el caso contrario …

    /** Encadena operaciones que pueden fallar (bind/flatMap): evita la cascada de if (IsFailure) return. */
    default <R> Result<R> then(Function<? super T, Result<R>> next) {
        return switch (this) {
            case Ok<T> ok -> next.apply(ok.value());
            case Err<T> err -> new Err<>(err.error());
        };
    }

    default <R> Result<R> map(Function<? super T, ? extends R> mapper) {
        return switch (this) {
            case Ok<T> ok -> new Ok<>(mapper.apply(ok.value()));
            case Err<T> err -> new Err<>(err.error());
        };
    }
}

/** ≈ Error.cs. Se llama DomainError porque java.lang.Error ya existe y significa "fallo grave de la JVM". */
public record DomainError(String code, String message, ErrorType type, Map<String, Object> details) {

    public DomainError {
        Objects.requireNonNull(code);
        Objects.requireNonNull(message);
        Objects.requireNonNull(type);
        details = Map.copyOf(details);
    }

    public static DomainError validation(String code, String message) { return of(code, message, ErrorType.VALIDATION); }
    public static DomainError notFound(String code, String message) { return of(code, message, ErrorType.NOT_FOUND); }
    public static DomainError conflict(String code, String message) { return of(code, message, ErrorType.CONFLICT); }
    public static DomainError failure(String code, String message) { return of(code, message, ErrorType.FAILURE); }

    /** Dato extra para el cliente: "takenSeatIds", "missingFields"… Acaba como propiedad del ProblemDetail. */
    public DomainError with(String key, Object value) {
        var copy = new LinkedHashMap<>(details);
        copy.put(key, value);
        return new DomainError(code, message, type, copy);
    }

    private static DomainError of(String code, String message, ErrorType type) {
        return new DomainError(code, message, type, Map.of());
    }
}
```

- **`Result<Void>`** sustituye al `Result` sin genérico: `Result.ok()`.
- **`then`** es el *bind* de la programación funcional. Evita la cascada de `if (x.IsFailure) return x.Error;`.
- **Excepciones** solo para lo inesperado, igual que en .NET.

### 5.2 `AggregateRoot` y eventos

```java
@MappedSuperclass
public abstract class AggregateRoot {

    /** Long y no long: con null, Spring Data sabe que la entidad es nueva y hace INSERT; con long haría SELECT + merge. */
    @Version
    private Long version;

    @Transient
    private final List<DomainEvent> domainEvents = new ArrayList<>();

    protected void raise(DomainEvent event) {
        domainEvents.add(event);
    }

    /** Devuelve y limpia los eventos pendientes (limpiar ANTES de despachar, como recomienda la auditoría .NET). */
    public List<DomainEvent> pullDomainEvents() {
        var copy = List.copyOf(domainEvents);
        domainEvents.clear();
        return copy;
    }

    public Long version() {
        return version;
    }
}

/** Eventos de DOMINIO (internos). sealed: el compilador conoce todos los casos. */
public sealed interface MovieEvents extends DomainEvent {

    UUID movieId();

    record DraftCreated(UUID eventId, Instant occurredOnUtc, UUID movieId) implements MovieEvents { }
    record Published(UUID eventId, Instant occurredOnUtc, UUID movieId) implements MovieEvents { }
    record Archived(UUID eventId, Instant occurredOnUtc, UUID movieId) implements MovieEvents { }
    record Restored(UUID eventId, Instant occurredOnUtc, UUID movieId) implements MovieEvents { }
    record RuntimeChanged(UUID eventId, Instant occurredOnUtc, UUID movieId, int oldMinutes, int newMinutes) implements MovieEvents { }
}
```

### 5.3 El agregado `Movie` corregido

Aplica 03 §4.1: ciclo `Draft → Published ⇄ Archived`, checklist completo al publicar, clasificación sin valor por defecto y géneros por identificador.

```java
// movies/domain/MovieStatus.java
public enum MovieStatus {
    DRAFT("Draft"), PUBLISHED("Published"), ARCHIVED("Archived");

    /** Literal guardado en la BD: el mismo que usa .NET (Jakarta Persistence 3.2). */
    @EnumeratedValue
    private final String dbValue;

    MovieStatus(String dbValue) { this.dbValue = dbValue; }

    /** Jackson 3 usa toString() por defecto: el JSON sale igual que en .NET ("Published"). */
    @Override public String toString() { return dbValue; }
}

// movies/domain/MovieTitle.java
@Embeddable
public record MovieTitle(String value, String normalized) {

    public static final int MAX_LENGTH = 200;

    public static Result<MovieTitle> of(String raw) {
        if (raw == null || raw.isBlank()) {
            return Result.fail(DomainError.validation("MovieTitle.Empty", "El título es obligatorio."));
        }
        var trimmed = raw.strip();
        if (trimmed.length() > MAX_LENGTH) {
            return Result.fail(DomainError.validation("MovieTitle.TooLong", "El título supera " + MAX_LENGTH + " caracteres."));
        }
        return Result.ok(new MovieTitle(trimmed, normalize(trimmed)));
    }

    /** Sin acentos, mayúsculas ni signos. Vale para guardar, comparar y buscar. */
    public static String normalize(String s) {
        var noAccents = Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return noAccents.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]", "");
    }
}

// movies/domain/Movie.java
@Entity
@Table(schema = "movies", name = "movies")
public class Movie extends AggregateRoot {

    public static final int MIN_PRODUCTION_YEAR = 1888;
    public static final int MAX_YEARS_AHEAD = 5;
    public static final int MAX_SYNOPSIS = 1000;

    @Id
    private UUID id;

    @Embedded
    @AttributeOverrides({
        @AttributeOverride(name = "value", column = @Column(name = "local_title")),
        @AttributeOverride(name = "normalized", column = @Column(name = "normalized_title"))
    })
    private MovieTitle localTitle;

    // … resto de campos

    /** Constructor exigido por JPA. protected: el dominio se crea solo por la fábrica. */
    protected Movie() { }

    // … constructor privado

    public static Result<Movie> createDraft(UUID id, MovieTitle title, int productionYear, MovieRuntime runtime, Instant now) {
        Objects.requireNonNull(now, "now");
        int currentYear = now.atZone(ZoneOffset.UTC).getYear();
        if (productionYear < MIN_PRODUCTION_YEAR || productionYear > currentYear + MAX_YEARS_AHEAD) {
            return Result.fail(MovieErrors.productionYearOutOfRange(MIN_PRODUCTION_YEAR, currentYear + MAX_YEARS_AHEAD));
        }
        var movie = new Movie(id, title, runtime, productionYear, now);
        movie.raise(new MovieEvents.DraftCreated(UUID.randomUUID(), now, id));
        return Result.ok(movie);
    }

    /** RN-MOV-010: checklist único y verificable. Devuelve TODOS los campos que faltan, no solo el primero. */
    public Result<Void> publish(Instant now) {
        if (status != MovieStatus.DRAFT) {
            return Result.fail(MovieErrors.invalidTransition(status, "publicar"));
        }
        var missing = new ArrayList<String>();
        if (runtime == null) missing.add("runtimeMinutes");
        if (synopsis == null || synopsis.isBlank()) missing.add("synopsis");
        if (classification == null) missing.add("classification");
        if (localReleaseDate == null) missing.add("localReleaseDate");
        if (posterUrl == null || posterUrl.isBlank()) missing.add("posterUrl");
        if (genreIds.isEmpty()) missing.add("genreIds");
        if (!missing.isEmpty()) {
            return Result.fail(MovieErrors.publishIncomplete(missing));
        }
        status = MovieStatus.PUBLISHED;
        updatedAt = now;
        raise(new MovieEvents.Published(UUID.randomUUID(), now, id));
        return Result.ok();
    }

    /** RN-MOV-014: con ventas futuras exige confirmación. El caso de uso averigua qué funciones tienen ventas. */
    public Result<Void> archive(List<UUID> soldFutureShowtimes, boolean cancelFutureShowtimes, Instant now) {
        if (status != MovieStatus.PUBLISHED) {
            return Result.fail(MovieErrors.invalidTransition(status, "archivar"));
        }
        if (!soldFutureShowtimes.isEmpty() && !cancelFutureShowtimes) {
            return Result.fail(MovieErrors.hasFutureSales(soldFutureShowtimes));
        }
        status = MovieStatus.ARCHIVED;
        updatedAt = now;
        raise(new MovieEvents.Archived(UUID.randomUUID(), now, id));
        return Result.ok();
    }

    // … updateDetails, changeRuntime, classify, replaceGenres, restore
}
```

`Classification` es otro `record` `@Embeddable` con `system`, `code`, `minimumAge`, `restriction` y `accompaniedBelowAge`, y la misma fábrica `of(...)` que devuelve `Result`.

> **Límite de los `record` como objeto de valor.** Su constructor es público, así que `new MovieTitle("", "")` compila. En C# lo impedirías con un constructor privado. Si quieres blindarlo, valida también en el constructor compacto y lanza excepción.

### 5.4 Un caso de uso con validación

```java
/** Comando + validación de forma (≈ Command + Validator de FluentValidation). Integer, no int: así el 400 dice qué campo falta. */
public record CreateMovieDraft(
        @NotBlank @Size(max = MovieTitle.MAX_LENGTH) String localTitle,
        @NotNull @Min(Movie.MIN_PRODUCTION_YEAR) Integer productionYear,
        @Min(1) @Max(MovieRuntime.MAX_MINUTES) Integer runtimeMinutes) { }

/** Un caso de uso = un bean con un método (≈ ICommandHandler). Sin mediador: se inyecta en el controlador. */
@Service
public class CreateMovieDraftUseCase {

    private final MovieRepository movies;
    private final Clock clock;

    CreateMovieDraftUseCase(MovieRepository movies, Clock clock) {
        this.movies = movies;
        this.clock = clock;
    }

    @Transactional
    public Result<UUID> handle(CreateMovieDraft cmd) {
        return MovieTitle.of(cmd.localTitle()).then(title ->
               runtimeOf(cmd).then(runtime -> {
                   // RN-MOV-003: aquí por el mensaje claro; el índice único cubre las carreras
                   if (movies.existsByTitleAndYear(title.normalized(), cmd.productionYear())) {
                       return Result.fail(MovieErrors.duplicate(title.value(), cmd.productionYear()));
                   }
                   return Movie.createDraft(UUID.randomUUID(), title, cmd.productionYear(), runtime, clock.instant())
                       .map(movies::save)
                       .map(Movie::id);
               }));
    }

    private static Result<MovieRuntime> runtimeOf(CreateMovieDraft cmd) {
        return cmd.runtimeMinutes() == null ? Result.ok(null) : MovieRuntime.ofMinutes(cmd.runtimeMinutes());
    }
}

// movies/web/AdminMovieController.java (extracto)
    @PostMapping
    ResponseEntity<?> create(@Valid @RequestBody CreateMovieDraft cmd) {
        return ProblemDetails.toResponse(createDraft.handle(cmd),
            id -> ResponseEntity.created(URI.create("/api/v1/admin/movies/" + id)).body(new Created(id)));
    }
```

**La trampa más peligrosa para quien viene de .NET.** En EF Core, si no llamas a `SaveChanges`, no se guarda nada. En JPA es al revés: **todo cambio en una entidad cargada se guarda al terminar la transacción**, y `@Transactional` solo deshace ante una `RuntimeException`. Un `Result` fallido **guarda los cambios a medias**. Por eso los casos de uso que modifican pasan por este método:

```java
    /**
     * Carga, modifica y decide. La entidad está gestionada: sus cambios se escriben al hacer commit, sin llamar a save().
     * Por eso un Result fallido DEBE marcar el rollback: por sí solo, @Transactional únicamente revierte ante RuntimeException.
     */
    private Result<Void> change(UUID movieId, Function<Movie, Result<Void>> action) {
        var movie = movies.findById(movieId).orElse(null);
        if (movie == null) return Result.fail(MovieErrors.notFound(movieId));

        var result = action.apply(movie);
        if (result.isFailure()) TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
        movie.pullDomainEvents();       // en el proyecto real, aquí se despachan los eventos internos del módulo
        return result;
    }
```

Hay un test que lo cubre: al quitar `setRollbackOnly()`, falla.

### 5.5 Una consulta de lectura con `JdbcClient`

```java
/** ≈ consultas Dapper, sin BUG-003 (SQL de SQL Server) ni BUG-007 (JdbcClient devuelve la conexión al pool solo). */
@Component
class JdbcMovieQueries implements MovieQueries {

    private static final int MAX_PAGE_SIZE = 100;

    private static final String CARD = """
        SELECT m.id, m.local_title, m.original_title, m.poster_url, m.runtime_minutes,
               m.classification_system, m.classification_code, m.classification_min_age,
               ARRAY(SELECT g.name FROM movies.movie_genres mg JOIN movies.genres g ON g.id = mg.genre_id
                      WHERE mg.movie_id = m.id ORDER BY g.name) AS genres,
               COUNT(*) OVER() AS total_count
          FROM movies.movies m
         WHERE m.status = 'Published'
        """;

    private final JdbcClient jdbc;

    JdbcMovieQueries(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Page<MovieCard> searchPublished(String search, int page, int pageSize) {
        int p = Math.max(page, 1);
        int size = Math.clamp(pageSize, 1, MAX_PAGE_SIZE);
        // normalize() solo deja letras y dígitos: no puede colar comodines de LIKE
        var pattern = "%" + (search == null ? "" : MovieTitle.normalize(search)) + "%";

        record Row(MovieCard card, long total) { }
        var rows = jdbc.sql(CARD + """
                   AND (m.normalized_title LIKE :pattern OR m.normalized_original_title LIKE :pattern)
                 ORDER BY m.local_title, m.id
                 LIMIT :limit OFFSET :offset
                """)
            .param("pattern", pattern)
            .param("limit", size)
            .param("offset", (p - 1L) * size)
            .query((rs, n) -> new Row(card(rs), rs.getLong("total_count")))
            .list();
        // Limitación conocida: una página más allá del final devuelve totalCount = 0
        return new Page<>(rows.stream().map(Row::card).toList(), p, size, rows.isEmpty() ? 0 : rows.getFirst().total());
    }

    @Override
    public Optional<MovieCard> findPublished(UUID id) {
        return jdbc.sql(CARD + " AND m.id = :id").param("id", id).query((rs, n) -> card(rs)).optional();
    }

    private static MovieCard card(ResultSet rs) throws SQLException {
        return new MovieCard(rs.getObject("id", UUID.class), rs.getString("local_title"), rs.getString("original_title"),
            rs.getString("poster_url"), rs.getInt("runtime_minutes"),
            new ClassificationView(rs.getString("classification_system"), rs.getString("classification_code"), rs.getInt("classification_min_age")),
            List.of((String[]) rs.getArray("genres").getArray()));
    }
}
```

**¿`JdbcClient` o jOOQ?** `JdbcClient` es lo más parecido a Dapper y basta para empezar. jOOQ genera clases a partir del esquema y convierte los errores de SQL en errores de compilación; merece la pena cuando aparezcan filtros dinámicos de verdad (listados de backoffice, informes de F2).

### 5.6 Errores: de `Result` y excepciones a ProblemDetails

```java
// shared/web/ProblemDetails.java
public final class ProblemDetails {

    private ProblemDetails() { }

    public static <T> ResponseEntity<?> toResponse(Result<T> result, Function<T, ResponseEntity<?>> onSuccess) {
        return switch (result) {
            case Result.Ok<T> ok -> onSuccess.apply(ok.value());
            case Result.Err<T> err -> problem(err.error());
        };
    }

    public static ResponseEntity<ProblemDetail> problem(DomainError error) {
        var pd = ProblemDetail.forStatus(statusOf(error.type()));
        pd.setType(URI.create("https://cinema.example/errors/" + kebab(error.code())));
        pd.setTitle(error.message());
        pd.setProperty("code", error.code());
        error.details().forEach(pd::setProperty);
        return ResponseEntity.status(pd.getStatus()).body(pd);
    }

    /** Sin "default": si se añade un ErrorType, esto deja de compilar hasta que se decida su código HTTP. */
    static HttpStatus statusOf(ErrorType type) {
        return switch (type) {
            case VALIDATION -> HttpStatus.BAD_REQUEST;
            case UNAUTHORIZED -> HttpStatus.UNAUTHORIZED;
            case FORBIDDEN -> HttpStatus.FORBIDDEN;
            case NOT_FOUND -> HttpStatus.NOT_FOUND;
            case CONFLICT -> HttpStatus.CONFLICT;
            case FAILURE -> HttpStatus.UNPROCESSABLE_CONTENT;
        };
    }

    /** "Booking.Seat.AlreadyTaken" → "booking-seat-already-taken". */
    static String kebab(String code) {
        return code.replace('.', '-').replaceAll("([a-z])([A-Z])", "$1-$2").toLowerCase(Locale.ROOT);
    }
}

// shared/web/GlobalExceptionHandler.java (extracto)
    /** Última defensa ante carreras: la restricción violada decide el error. Una desconocida es un bug → 500. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ProblemDetail> onIntegrityViolation(DataIntegrityViolationException ex) {
        var cause = String.valueOf(ex.getMostSpecificCause().getMessage());
        return constraintErrors.stream()
            .filter(c -> cause.contains('"' + c.constraintName() + '"'))
            .findFirst()
            .map(c -> ProblemDetails.problem(c.error()))
            .orElseGet(() -> onUnexpected(ex));
    }

    @ExceptionHandler(OptimisticLockingFailureException.class)
    ResponseEntity<ProblemDetail> onConcurrentEdit(OptimisticLockingFailureException ex) {
        return ProblemDetails.problem(DomainError.conflict("Common.ConcurrencyConflict", "Otra persona modificó este recurso. Recárgalo."));
    }
```

Respuesta real del mini proyecto al pedir una butaca ya ocupada:

```json
{"status":409,"title":"Alguna de las butacas ya no está disponible.",
 "type":"https://cinema.example/errors/booking-seat-already-taken",
 "code":"Booking.Seat.AlreadyTaken","takenSeatIds":["00000000-0000-0000-0000-0000000000b1"]}
```

Dos pendientes para el proyecto real: añadir `traceId` a todos los errores (03 §3.2), y leer el nombre de la restricción con `PSQLException.getServerErrorMessage().getConstraint()` en vez de buscarlo en el texto, que cambia con el idioma del servidor.

### 5.7 Eventos entre módulos: el *outbox* que ya viene hecho

```java
// contracts/movies/MovieArchivedV1.java
/** Evento de INTEGRACIÓN "movies.movie-archived.v1": tipo propio, solo primitivos, cambios aditivos (03 §4.11). */
public record MovieArchivedV1(UUID eventId, Instant occurredAtUtc, UUID movieId, boolean cancelFutureShowtimes) { }

// movies/application/MovieLifecycleUseCases.java (extracto)
    @Transactional
    public Result<Void> archive(UUID movieId, boolean cancelFutureShowtimes) {
        return change(movieId, movie -> {
            var now = clock.instant();
            var sold = showtimes.futureShowtimes(movieId, now).stream()      // API síncrona de otro módulo
                .filter(FutureShowtime::hasSales).map(FutureShowtime::showtimeId).toList();

            var archived = movie.archive(sold, cancelFutureShowtimes, now);
            if (archived.isSuccess()) {
                // Evento de integración: Modulith guarda la publicación en ESTA transacción (≈ outbox)
                events.publishEvent(new MovieArchivedV1(UUID.randomUUID(), now, movieId, cancelFutureShowtimes));
            }
            return archived;
        });
    }

// showtimes/infrastructure/MovieArchivedListener.java
/**
 * Consumidor de un evento de otro módulo (≈ IIntegrationEventHandler).
 * @ApplicationModuleListener = @Async + @Transactional(REQUIRES_NEW) + @TransactionalEventListener(AFTER_COMMIT).
 * Idempotente por construcción: repetir el UPDATE no cambia nada. Si no lo fuera, haría falta una tabla inbox.
 */
@Component
class MovieArchivedListener {

    private final JdbcClient jdbc;

    MovieArchivedListener(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @ApplicationModuleListener
    void on(MovieArchivedV1 e) {
        jdbc.sql("""
                UPDATE showtimes.showtimes
                   SET status = 'Cancelled'
                 WHERE movie_id = :movieId AND starts_at_utc > :archivedAt AND status <> 'Cancelled'
                """)
            .param("movieId", e.movieId())
            .param("archivedAt", Timestamp.from(e.occurredAtUtc()))
            .update();
    }
}
```

| Paso | .NET (02 §12.5) | Spring Modulith |
|---|---|---|
| Guardar junto al cambio | Fila en `outbox_messages`, escrita por ti | Fila en `event_publication`, automática |
| Entregar | `OutboxProcessor` con *polling* | Inmediata tras el *commit*, en otro hilo |
| Marcar como hecho | `processed_at` | `completion_date` |
| Reintentar | Contador y espera creciente | **Desactivado por defecto.** Al reiniciar, si lo activas, o con `IncompleteEventPublications` desde una tarea |
| Evitar duplicados | Tabla `inbox_messages` | **Te toca a ti:** operación idempotente o tabla *inbox* |

### 5.8 Bloquear butacas sin doble venta

Es el mismo SQL que usa .NET en 03 §4.5.3. La garantía está en la base de datos.

```java
// bookings/application/HoldSeatsUseCase.java (extracto)
    /** Visible en el paquete: los tests controlan el "ahora". */
    Result<Held> handle(HoldSeats cmd, Instant now) {
        List<UUID> seats = cmd.seatIds().stream().distinct().toList();
        if (seats.size() > MAX_TICKETS) {                                          // RN-RES-007
            return Result.fail(DomainError.failure("Booking.TooManySeats", "Máximo " + MAX_TICKETS + " butacas por reserva."));
        }
        var bookingId = UUID.randomUUID();
        var heldUntil = now.plus(HOLD_TTL);

        return tx.execute(status -> {
            var held = inventory.tryHold(cmd.showtimeId(), seats, bookingId, now, heldUntil);
            if (held.size() < seats.size()) {
                status.setRollbackOnly();                                          // RN-RES-003: todas o ninguna
                var taken = seats.stream().filter(s -> !held.contains(s)).toList();
                return Result.<Held>fail(DomainError.conflict("Booking.Seat.AlreadyTaken",
                    "Alguna de las butacas ya no está disponible.").with("takenSeatIds", taken));
            }
            inventory.insertHeldBooking(bookingId, cmd.showtimeId(), now, heldUntil);   // misma transacción
            return Result.ok(new Held(bookingId, "Held", heldUntil));
        });
    }

// bookings/infrastructure/JdbcSeatInventory.java (extracto)
/** Mismo SQL que 03 §4.5.3. La PK (showtime_id, seat_id) es la que impide la doble venta. */
@Repository
@Transactional(propagation = Propagation.MANDATORY)      // falla si nadie abrió una transacción
class JdbcSeatInventory implements SeatInventory {
    // …
    @Override
    public List<UUID> tryHold(UUID showtimeId, List<UUID> seatIds, UUID bookingId, Instant now, Instant heldUntil) {
        String[] seats = seatIds.stream().map(UUID::toString).toArray(String[]::new);

        // 1) Un hold a la vez por función: evita interbloqueos y estabiliza las reglas de vecindad (F2)
        jdbc.sql("SELECT pg_advisory_xact_lock(hashtextextended('showtime:' || CAST(? AS text), 0))")
            .param(showtimeId.toString())
            .query((rs, n) -> 1).list();

        // 2) Expiración perezosa (RN-RES-004): un bloqueo vencido ya es libre, haya pasado o no el barrido
        jdbc.sql("""
                DELETE FROM bookings.seat_allocations
                 WHERE showtime_id = ? AND seat_id = ANY(CAST(? AS uuid[]))
                   AND status = 'Held' AND held_until_utc <= ?
                """)
            .params(showtimeId, seats, Timestamp.from(now))
            .update();

        // 3) Inserción atómica. RETURNING dice qué butacas se obtuvieron
        return jdbc.sql("""
                INSERT INTO bookings.seat_allocations (showtime_id, seat_id, booking_id, status, held_until_utc)
                SELECT ?, s, ?, 'Held', ?
                  FROM unnest(CAST(? AS uuid[])) AS s
                 ORDER BY s
                ON CONFLICT (showtime_id, seat_id) DO NOTHING
                RETURNING seat_id
                """)
            .params(showtimeId, bookingId, Timestamp.from(heldUntil), seats)
            .query(UUID.class)
            .list();
    }
```

**Qué simplifica frente a 03 §4.5.3:** no comprueba que la función exista ni esté en venta, no valida las butacas contra el layout, no cotiza, no abandona la reserva anterior del cliente (RN-RES-008) y no exige `Idempotency-Key`. El mini proyecto solo prueba la parte difícil: la concurrencia.

#### Avisar del cambio: el equivalente a SignalR

SignalR no tiene servidor para Java. Lo habitual en Spring es **WebSocket con STOMP** (`spring-boot-starter-websocket`), y es una herramienta distinta que merece la pena aprender. Los mensajes son los mismos que en 03 §4.5.7; cambia cómo se suscribe el cliente:

| SignalR (.NET) | STOMP (Spring) |
|---|---|
| `JoinShowtime(id)` añade al grupo y devuelve la versión | Suscribirse a `/topic/showtimes.{id}` y después a `/app/showtimes.{id}`, que contesta la versión |
| `Clients.Group(…).SeatsChanged(change)` | `SimpMessagingTemplate.convertAndSend("/topic/showtimes.{id}", change)` |
| El cliente solo puede llamar a los métodos del hub | **El cliente puede publicar en cualquier destino** si no lo impides |
| Límite de conexiones con `RequireRateLimiting` | No viene de serie: un `HandshakeInterceptor` que cuente por IP, o el proxy |
| *Backplane* de Redis | Broker externo (RabbitMQ con STOMP) en lugar del simple |

```java
// bookings/web/RealtimeConfig.java (sin importaciones)
/** ≈ MapHub en SignalR. Misma ruta /hubs/*: Caddy no cambia entre un backend y otro. */
@Configuration
@EnableWebSocketMessageBroker
class RealtimeConfig implements WebSocketMessageBrokerConfigurer {

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.setPreserveReceiveOrder(true);      // primero se suscribe, luego se contesta la versión
        registry.addEndpoint("/hubs/showtimes");     // sin orígenes extra: solo el mismo sitio
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic").setHeartbeatValue(new long[] {15_000, 15_000}).setTaskScheduler(heartbeats());
        registry.setApplicationDestinationPrefixes("/app");
        registry.setPreservePublishOrder(true);      // las versiones llegan en orden
    }

    @Override
    public void configureWebSocketTransport(WebSocketTransportRegistration registration) {
        registration.setMessageSizeLimit(4 * 1024);
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new OnlySubscribe());
    }

    @Bean
    TaskScheduler heartbeats() { … }                 // ThreadPoolTaskScheduler de un hilo

    /**
     * TRAMPA: sin esto, cualquier cliente puede enviar a /topic/… y el broker simple lo reparte a todos.
     * Devuelve null (descarta) en vez de lanzar: con setPreserveReceiveOrder, una excepción no llega al cliente ni cierra.
     */
    static class OnlySubscribe implements ChannelInterceptor {

        private static final int MAX_SUBSCRIPTIONS = 10;       // 5 funciones: aviso y versión de cada una
        private static final Pattern ALLOWED =
            Pattern.compile("/(topic|app)/showtimes\\.[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}");

        @Override
        public @Nullable Message<?> preSend(Message<?> message, MessageChannel channel) {
            var stomp = StompHeaderAccessor.wrap(message);
            boolean allowed = switch (stomp.getCommand()) {
                case SEND -> false;
                case SUBSCRIBE -> stomp.getDestination() != null && ALLOWED.matcher(stomp.getDestination()).matches()
                    && open(stomp).size() < MAX_SUBSCRIPTIONS && open(stomp).add(stomp.getSubscriptionId());
                case UNSUBSCRIBE -> {
                    open(stomp).remove(stomp.getSubscriptionId());
                    yield true;
                }
                case null, default -> true;                    // CONNECT, DISCONNECT y latidos
            };
            return allowed ? message : null;
        }

        @SuppressWarnings("unchecked")
        private static Set<String> open(StompHeaderAccessor stomp) {
            return (Set<String>) stomp.getSessionAttributes().computeIfAbsent("subs", k -> ConcurrentHashMap.newKeySet());
        }
    }
}

// bookings/web/ShowtimeMessages.java (extracto)
    /** ≈ el valor que devuelve JoinShowtime: confirma la suscripción y dice la versión actual. */
    @SubscribeMapping("/showtimes.{id}")
    long version(@DestinationVariable UUID id) {
        return inventory.currentVersion(id);
    }

// bookings/infrastructure/StompSeatMapNotifier.java (extracto). Se llama después del commit
        messaging.convertAndSend("/topic/showtimes." + change.showtimeId(), change);
```

En el frontend solo cambia el adaptador (05 §3.6). Las pantallas y la lógica de versiones son las mismas.

**Tres trampas que me encontré al probarlo:**

1. **Cualquiera puede falsificar avisos.** Con la configuración mínima, un cliente anónimo envía un mensaje a `/topic/showtimes.{id}` y Spring lo reparte a todos los que miran esa función. También puede suscribirse a `/topic/**` y escucharlo todo. Por eso existe `OnlySubscribe`.
2. **Lanzar una excepción en el interceptor no cierra la conexión** si usas `setPreserveReceiveOrder(true)`: el mensaje se bloquea, pero el cliente no se entera y el log se llena de errores. Es mejor devolver `null`.
3. **Detrás de Caddy, el WebSocket da `403`** hasta que configuras `server.forward-headers-strategy: native`. Spring compara el origen del navegador (`https://…`) con la dirección que él ve (`http://…`) y los toma por sitios distintos. `native` da por hecho el puerto 443; en local, con otro puerto, hace falta `framework`.

### 5.9 Pruebas

```java
// PostgreSQL real en un contenedor
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

    /** @ServiceConnection rellena url, usuario y contraseña: no hace falta @DynamicPropertySource. */
    @Bean
    @ServiceConnection
    PostgreSQLContainer postgres() {
        return new PostgreSQLContainer("postgres:17-alpine");
    }
}

// bookings/application/SeatHoldConcurrencyTest.java (extracto)
    /** RN-RES-002: 50 clientes piden a la vez las mismas butacas, en distinto orden → un solo ganador. */
    @Test
    void cincuenta_clientes_por_las_mismas_butacas_un_solo_ganador() throws Exception {
        var showtime = UUID.randomUUID();
        var seats = seats(4);

        var results = race(IntStream.range(0, 50).mapToObj(i -> shuffled(seats)).toList(), showtime);

        assertThat(results).filteredOn(Result::isSuccess).hasSize(1);
        assertThat(results).filteredOn(Result::isFailure)
            .allSatisfy(r -> assertThat(r.error().code()).isEqualTo("Booking.Seat.AlreadyTaken"));
        assertThat(allocations(showtime)).isEqualTo(4);
        assertThat(bookings(showtime)).as("los perdedores no dejan reservas huérfanas").isEqualTo(1);
    }

    private List<Result<Held>> race(List<List<UUID>> requests, UUID showtime) throws Exception {
        var start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(requests.size())) {
            List<Future<Result<Held>>> futures = requests.stream()
                .map(seats -> pool.submit((Callable<Result<Held>>) () -> {
                    start.await();
                    return holdSeats.handle(new HoldSeats(showtime, seats), NOW);
                })).toList();
            start.countDown();
            var results = new ArrayList<Result<Held>>();
            for (var f : futures) results.add(f.get());
            return results;
        }
    }

// ArchitectureTest.java (extracto)
    /** Límites entre módulos: sin ciclos y sin acceso a paquetes internos de otro módulo. */
    @Test
    void los_modulos_respetan_sus_limites() {
        ApplicationModules.of(CinemaApplication.class).verify();
    }

    @Test
    void el_dominio_no_depende_de_spring_ni_de_capas_externas() {
        noClasses().that().resideInAPackage("..domain..")
            .should().dependOnClassesThat().resideInAnyPackage(
                "org.springframework..", "..application..", "..infrastructure..", "..web..")
            .check(CLASSES);
    }
```

### 5.10 Qué se compiló, qué se probó y qué no

El mini proyecto se hizo en una carpeta temporal y **no está en el repositorio**. Son unas 1.500 líneas de código y 500 de pruebas. Entorno: JDK 21.0.13, Maven 3.9.11, Spring Boot 4.2.1, Spring Modulith 2.2.0 y PostgreSQL 17 (`postgres:17-alpine`) con Testcontainers 2.0.5.

**Resultado final: compila sin avisos del compilador y pasan 27 de 27 pruebas.**

| Grupo | Pruebas | Qué demuestra |
|---|---:|---|
| `MovieTest` | 11 | Transiciones, checklist de publicación, normalización de títulos |
| `ArchitectureTest` | 5 | Límites de Modulith, dominio sin Spring, contratos limpios, reloj inyectado |
| `MovieApiIntegrationTest` | 6 | API completa contra PostgreSQL: `400`, `404`, `409`, `422`, 8 altas simultáneas con un solo ganador, evento que cruza módulos |
| `SeatHoldConcurrencyTest` | 5 | 50 clientes por las mismas butacas con un solo ganador; 60 selecciones solapadas sin reservas parciales; bloqueo que vence a los 8 minutos; solape de funciones rechazado por la base de datos |

`SeatHoldConcurrencyTest` se repitió 10 veces más, sin fallos.

**¿Las pruebas detectan errores de verdad?** Introduje defectos a propósito en copias del proyecto:

| Defecto introducido | Resultado |
|---|---|
| Quitar el *rollback* al fallar un bloqueo | 2 pruebas fallan ✅ |
| Quitar el *rollback* al fallar una edición de película | 1 prueba falla ✅ |
| Que Showtimes use una clase interna de Movies | `verify()` falla ✅ |
| Poner los contratos dentro de cada módulo (ciclo) | `verify()` falla ✅ |
| Quitar la clave primaria, `ON CONFLICT` y el *advisory lock* | 4 pruebas fallan: hay doble venta ✅ |
| Quitar **solo** el *advisory lock* | Todo sigue en verde: la garantía es la clave primaria, no el *lock* |

**Medido en tres arranques, solo como orden de magnitud:** el `.jar` básico arranca en 4–5 s y ocupa unos 290–325 MB de memoria residente en JVM, sin ajustar nada, en un contenedor de 4 CPU.

**Avisos en vivo, en otra copia del proyecto.** 5 pruebas más, 32 de 32 en verde: el aviso llega solo a quien mira esa función; una reserva rechazada no avisa ni gasta versión; 50 versiones seguidas llegan en orden; un cliente no puede publicar avisos falsos; no se puede escuchar todo ni más de cinco funciones. Si se quita `OnlySubscribe`, fallan justo las dos últimas. En Chromium, a través de Caddy con TLS y con el adaptador de 05 §3.6, pasa los mismos escenarios que SignalR: aviso, salto de versión, corte, reinicio de la API y cierre.

**Comprobado además en una copia:** el `pom.xml` de §4.2 compila completo (se probó antes de añadir `spring-boot-starter-websocket`); las migraciones por módulo funcionan (un historial por módulo, incluida la carpeta `__root`); `springdoc` y Actuator arrancan con Boot 4.2.1. El fichero Hurl de §6.4 pasa contra el `.jar` en marcha.

**No se probó:**
- **Java 25**, porque el entorno solo tenía JDK 21.
- **PostgreSQL 18**, la versión que usa el `compose.yaml` de 03: Docker Hub rechazó la descarga por límite de peticiones.
- **Seguridad con Keycloak:** la dependencia compila, pero no hay configuración ni pruebas.
- **Correo, ShedLock, caché e idempotencia HTTP.** Solo se comprobó que las dependencias conviven.
- **En los avisos en vivo:** el tope de conexiones por IP, los canales del comprador y del backoffice, y un broker externo.
- **Fallo y reintento de un evento**, y el comportamiento con **varias réplicas**.
- **`ETag` / `If-Match`** y las reglas AT-05 y AT-08.
- **Carga con k6**, imagen nativa y rendimiento comparado con .NET.
- **Ningún código de Quarkus ni de NestJS.** Lo que se dice de ellos sale de documentación, de sus paquetes publicados y de criterio propio.

---

## 6. Estrategia de migración paso a paso

### 6.1 Qué se comparte y qué no

| Pieza | ¿Se comparte? | Cómo |
|---|---|---|
| Reglas de negocio (01) | ✅ Tal cual | Los tests nombran la regla que cubren (`RN-RES-003`) en ambos lenguajes |
| Contrato HTTP (03 §4) | ✅ Tal cual | `docs/api/openapi.json`, generado por .NET |
| Códigos de error (03 §4.10) | ✅ Tal cual | Lista cerrada |
| Eventos (03 §4.11) | ✅ Nombre y campos | `record` en `contracts` |
| Esquema de PostgreSQL | ✅ Casi todo | Punto de partida: `dotnet ef migrations script --idempotent` de cada módulo, limpiado a mano como `V1__<modulo>.sql` |
| Tablas técnicas | ❌ | .NET usa `outbox_messages` e `inbox_messages`; Java, `event_publication` |
| Token de concurrencia | ❌ | .NET usa `xmin`; Java añade una columna `version` |
| Frontend React | ✅ Casi todo | Cambian la URL base y el adaptador de avisos en vivo, unas 25 líneas (05 §3.6) |
| Mensajes en vivo (03 §4.5.7) | ✅ Nombre y campos | Cambia el protocolo: SignalR o STOMP |
| Keycloak | ✅ Mismo *realm* | Mismo emisor y audiencia |
| Código C# | ❌ | Se traduce el diseño, no el código |

> **Mismo esquema no significa misma base de datos.** Cada backend usa la suya (`cinema_net`, `cinema_java`). Si ambos escribieran en la misma, cada uno ignoraría los eventos y las versiones del otro, y los datos acabarían siendo incoherentes.

### 6.2 Orden recomendado

La parte Java arranca cuando la equivalente en .NET ya está cerrada y probada. Los sprints son los de 03.

| Paso | Empieza al cerrar | Contenido | Tamaño | Se da por hecho cuando… |
|---|---|---|---|---|
| **J0** Cimientos y Movies | **S0.4** (Sprint 0) | Esqueleto de §4, CI, `shared`, `contracts`, seguridad con Keycloak, Movies y géneros | M | La colección Hurl de Movies pasa contra los dos backends |
| **J1** Bookings mínimo | **S11** (primera compra) | Inventario, bloqueo, vencimiento, mapa y avisos en vivo con STOMP, con funciones cargadas por datos semilla | M | La prueba de carga k6 de 03 da **0 dobles ventas** en Java |
| **J2** Oferta | S11 | Cinemas, Showtimes y Pricing | L | Cartelera pública idéntica; ejemplos de precio de 01 Anexo B |
| **J3** Pago y boletos | S14 | Payments con pasarela simulada, boletos, check-in y correo | L | Los E2E de Playwright pasan contra Java sin cambiarlos |
| **J4** Paridad del MVP | S16 | Cancelaciones, reembolsos, auditoría y límites de peticiones | L | Todo el contrato en verde |

**Si solo haces J0 y J1, ya habrás aprendido casi todo lo importante:** JPA, transacciones, concurrencia, eventos, seguridad y pruebas. J2–J4 repiten patrones y son opcionales.

**Lo que cuesta:** el calendario de 03 reparte 17,5 horas semanales y no incluye Java. Cada semana que dediques a Java retrasa el MVP una semana, salvo que sean horas añadidas. Mi propuesta es hacer **J0 al terminar el Sprint 0**, mientras Movies está fresco, y dejar el resto para después de la primera compra completa (S11).

### 6.3 Si decidieras migrar del todo (opción b)

1. Cierra antes el Sprint 0 de .NET: sin una API que funcione no hay con qué comparar.
2. Congela .NET en una etiqueta (`dotnet-final`) y márcalo como archivado en el README.
3. Sigue el orden de fases de 03 (A → E) en Java. No hace falta ningún periodo de convivencia, porque no hay usuarios ni datos que migrar.
4. Conserva `backend/` hasta que Java supere la última fase que alcanzó .NET. Después, bórralo; queda en el historial de git.

### 6.4 Paridad de comportamiento

Cuatro redes, de la más barata a la más completa:

| Red | Qué detecta | Cuándo |
|---|---|---|
| **`oasdiff`** entre `openapi.json` y el que genera Java | Rutas, campos y códigos que faltan | Cada PR de Java |
| **Hurl** contra cada backend | Estados HTTP, `code` y campos de verdad | Cada PR de los dos |
| **k6** de 03 (`load/hold-seats.js`) | Doble venta bajo carga | Al cerrar J1 |
| **Playwright** del frontend | Recorridos completos | Al cerrar J3 |

Ejemplo de la colección. **Lo ejecuté con Hurl 8.1.0 contra el mini proyecto Java y pasa:**

```hurl
# Alta de un borrador
POST {{base_url}}/api/v1/admin/movies
Authorization: Bearer {{admin_token}}
{ "localTitle": "Contrato {{run_id}}", "productionYear": 2026, "runtimeMinutes": 120 }
HTTP 201
[Captures]
movie_id: jsonpath "$.id"
[Asserts]
header "Location" endsWith "/api/v1/admin/movies/{{movie_id}}"

# Incompleta: mismo código HTTP, mismo "code" y mismos campos en los dos backends
POST {{base_url}}/api/v1/admin/movies/{{movie_id}}/publish
Authorization: Bearer {{admin_token}}
HTTP 422
Content-Type: application/problem+json
[Asserts]
jsonpath "$.code" == "Movie.Publish.Incomplete"
jsonpath "$.missingFields" count == 5

# Un borrador no es público
GET {{base_url}}/api/v1/movies/{{movie_id}}
HTTP 404
[Asserts]
jsonpath "$.code" == "Movie.NotFound"
```

```bash
hurl --test --variable base_url=http://localhost:5000 --variable admin_token=$TOKEN --variable run_id=$RANDOM contract-tests/*.hurl   # .NET
hurl --test --variable base_url=http://localhost:8090 --variable admin_token=$TOKEN --variable run_id=$RANDOM contract-tests/*.hurl   # Java
```

> **El OpenAPI que genera Java no sirve tal cual.** Con controladores que devuelven `ResponseEntity<?>`, `springdoc` publicó todas las operaciones como `200` con un `object` vacío: ni `201`, ni `409`, ni la forma de la respuesta. Hay que anotar cada operación con `@ApiResponse`, o generar las interfaces desde `openapi.json` con `openapi-generator` (7.28.0) e implementarlas. **Prefiero lo segundo en J0:** si el contrato cambia, Java deja de compilar.

### 6.5 Diferencias silenciosas entre .NET y Java

Compilan, parecen funcionar y rompen la paridad. Las cuatro primeras aparecieron al hacer el mini proyecto y la última (✔) la comprobé aparte.

| Diferencia | Qué pasa | Solución |
|---|---|---|
| Nombres de enums | Java guarda `PUBLISHED`; .NET, `Published` | `@EnumeratedValue` + `toString()` |
| Precisión temporal | Java da nanosegundos, PostgreSQL guarda microsegundos | `Clock.tick(…, 1 µs)` |
| Normalizar títulos | `\p{Alnum}` solo reconoce ASCII: los títulos en japonés quedaban vacíos y chocaban entre sí | `\p{L}\p{N}` |
| Colisiones con índices únicos | Sin traducirlas, dos altas simultáneas dan `500` | Tabla restricción → código de error |
| Orden de UUID | `UUID.compareTo` de Java no ordena como PostgreSQL | Ordenar en SQL, nunca en Java |
| Mayúsculas en rutas | ASP.NET Core acepta `/API/V1/Movies`; Spring responde `404` | Rutas siempre en minúsculas |
| Textos de validación | Cada librería redacta distinto | Comparar `code` y campos, nunca el texto |
| Escala de decimales | `58000` y `58000.00` son el mismo importe | Comparar como número |
| Campos ausentes ✔ | Un `int` que no llega vale `0` en .NET. Jackson 3 rechaza la petición con un `400` que no dice qué campo falta | `Integer` + `@NotNull` en Java; `int?` + validador en .NET |

### 6.6 Riesgos

| Riesgo | Prob. | Impacto | Respuesta |
|---|---|---|---|
| Dos proyectos a medias | Alta | Alto | Regla de oro de §1.4. J0 y J1 bastan como objetivo |
| El contrato cambia y Java queda atrás | Alta | Medio | `openapi.json` versionado; Java va una fase por detrás |
| Escribir C# con sintaxis Java | Media | Medio | §7.3 y revisar con la guía de estilo de Spring |
| Boot 4 es reciente y los tutoriales son de Boot 3 | Alta | Bajo | Tabla de nombres de §4.2; usar siempre la referencia oficial |
| Suponer que Modulith reintenta solo | Media | Alto | Tarea de reenvío y alerta por publicaciones incompletas |

---

## 7. Ruta de aprendizaje de Java y Spring para alguien de .NET

**Supuesto:** 6–8 horas por semana y soltura con C#. No es un curso previo: **cada semana produce una parte de J0 y J1**. Si vas más lento, recorta alcance, no temas.

### 7.1 Plan de diez semanas

| Semana | Tema | Qué construyes | Recurso oficial |
|---|---|---|---|
| 1 | Java 25 para quien sabe C#: `record`, `sealed`, `switch` con patrones, `var`, streams, `Optional` | `Result`, `DomainError`, `Money` y sus tests | dev.java/learn |
| 2 | Maven, estructura de proyecto, JUnit y AssertJ | Agregado `Movie` con tests, sin Spring | maven.apache.org · docs.junit.org |
| 3 | Spring Core y Boot: beans, configuración, perfiles, autoconfiguración | API que arranca con `application.yml` y Actuator | docs.spring.io/spring-boot |
| 4 | Web MVC, Bean Validation y `ProblemDetail` | Controladores de Movies | spring.io/guides |
| 5 | JPA e Hibernate: contexto de persistencia, `@Version`, relaciones | `JpaMovieRepository` y Flyway | docs.hibernate.org |
| 6 | Transacciones y *proxies*; `JdbcClient` | Casos de uso de escritura y consultas | Referencia de Spring Framework, *Data Access* |
| 7 | Testcontainers y pruebas de integración | Colección Hurl de Movies en verde | java.testcontainers.org |
| 8 | Spring Security con OAuth2 y Keycloak | Backoffice protegido. **Fin de J0** | docs.spring.io/spring-security |
| 9 | Spring Modulith: límites, eventos, reintentos | `contracts` y un evento entre módulos | docs.spring.io/spring-modulith |
| 10 | Concurrencia, hilos virtuales y WebSocket con STOMP | Bloqueo de butacas y mapa en vivo. **Fin de J1** | Guía de concurrencia de dev.java |

**Si algún día haces el cuadrante de personal**, el clasificador de horas ([07 §7](07-rrhh-y-nomina.md#7-motores-de-cálculo)) es la mejor pieza para repetir en Java: no necesita base de datos ni Spring, obliga a usar `java.time` de verdad y los mismos casos en JSON prueban las dos versiones.

También merece la pena **Spring Academy** (spring.academy), el sitio de formación del equipo de Spring. Baeldung es muy útil para dudas puntuales, pero comprueba siempre para qué versión de Boot está escrito el artículo.

**Herramientas del día a día:** IntelliJ IDEA (si usas Rider, los atajos son los mismos), SDKMAN! para cambiar de JDK y `./mvnw` en lugar de instalar Maven.

### 7.2 Equivalencias mentales

| Si en .NET piensas… | …en Java/Spring es |
|---|---|
| `async`/`await` en todas partes | **Hilos virtuales:** código síncrono normal. `spring.threads.virtual.enabled=true` |
| `CancellationToken` | Casi no se usa: tiempos límite en el *pool*, la consulta y el cliente HTTP |
| LINQ | Streams para colecciones en memoria. **No hay LINQ a SQL:** se escribe SQL, JPQL o jOOQ |
| `IEnumerable<T>` perezoso | `Stream<T>`, que solo se puede recorrer una vez |
| Propiedades con `get`/`set` | `record` o métodos `titulo()` |
| `struct` | No existe todavía; `record` es una clase |
| Genéricos reales (`typeof(T)`) | Genéricos borrados: en ejecución `List<String>` es `List` |
| `decimal` con operadores | `BigDecimal` con métodos: `a.add(b)` |
| `nameof(x)` | No existe |
| Métodos de extensión | Métodos estáticos |
| `Program.cs` explícito | Autoconfiguración por lo que hay en el *classpath*. Con `--debug` se ve qué activó y por qué |
| `dotnet watch` | `spring-boot-devtools` |
| `dotnet user-secrets` | `.env` o variables de entorno |
| `internal` | Sin modificador (visible en el paquete). **No incluye subpaquetes:** de ahí Modulith |

### 7.3 Trampas típicas

| # | Trampa | Consecuencia | Cómo evitarla |
|---|---|---|---|
| 1 | Devolver un `Result` fallido dentro de `@Transactional` | **Se guardan los cambios a medias** ✔ | `setRollbackOnly()` o `TransactionTemplate` (§5.4) |
| 2 | Llamar a un método `@Transactional` **desde la misma clase** | No hay transacción: la llamada no pasa por el *proxy* | Otro bean, o `TransactionTemplate` |
| 3 | `@Transactional` en un método privado | Se ignora | Métodos no privados, llamados desde fuera |
| 4 | Excepciones comprobadas (*checked*) | No provocan *rollback* por defecto | Usar excepciones no comprobadas, o `rollbackFor` |
| 5 | *Lazy loading* fuera de la transacción | `LazyInitializationException`, o el problema N+1 | Lecturas con SQL y DTO; `open-in-view: false` |
| 6 | Dejar `open-in-view` activado, que es el valor por defecto | La conexión queda ocupada durante toda la petición | Desactivarlo desde el primer día |
| 7 | `record` como entidad JPA | No funciona: necesita constructor vacío y campos mutables | `record` solo para objetos de valor, DTO y eventos |
| 8 | `Optional` en campos o parámetros | Código incómodo, y sigue pudiendo ser `null` | Solo como tipo de retorno |
| 9 | `optional.get()` sin comprobar | `NoSuchElementException` | `map`, `orElseGet`, `orElseThrow` |
| 10 | `new BigDecimal(0.1)` y comparar con `equals` | Importes inexactos; `2.0` ≠ `2.00` | `new BigDecimal("0.1")` y `compareTo` |
| 11 | Comparar textos u objetos con `==` | Compara referencias | `equals` |
| 12 | `Integer` a `null` asignado a un `int` | `NullPointerException` sin operación visible | Validar con `@NotNull` antes |
| 13 | `@Version` con `long` primitivo e identificador propio | `save()` hace `SELECT` + `merge` en lugar de `INSERT` | `Long` (§5.2) |
| 14 | `ddl-auto: update` | Hibernate cambia el esquema por su cuenta | `validate` + Flyway ✔ |
| 15 | Estado mutable en un `@Service` | Se mezclan datos entre peticiones: es un *singleton* | Beans sin estado |
| 16 | Usar `@Data` de Lombok en entidades | `equals`/`hashCode` sobre campos mutables | Sin Lombok: `record` y métodos escritos |
| 17 | Generar una unicidad solo con `existsBy…` | Dos altas a la vez pasan las dos | Índice único + traducción del error ✔ |
| 18 | STOMP con la configuración mínima | Cualquier cliente publica avisos falsos ✔ | Filtrar lo que envía el cliente (§5.8) |

✔ = comprobado en el mini proyecto. El resto es comportamiento conocido de Java, Spring e Hibernate.

---

## 8. Si se eligiera NestJS

### 8.1 Cuándo sería la mejor opción

- Quieres **un solo lenguaje** en frontend y backend, y compartir tipos y esquemas de validación.
- El objetivo es conseguir trabajo *full-stack* en TypeScript.
- El sistema fuera sobre todo integración y entrada/salida, con poca lógica de dinero.
- Despliegas en plataformas pensadas para Node.

**Por qué no aquí:** ya tienes una base en .NET, quieres aprender Java, y el corazón del sistema es dinero, transacciones y reglas de dominio. NestJS puede hacerlo bien, pero con más piezas elegidas y vigiladas por ti.

### 8.2 Librerías

| Necesidad | Recomendada | Alternativa | Comentario |
|---|---|---|---|
| Framework | `@nestjs/core` 12.7.4 con el adaptador de Fastify | Express | Inyección, módulos y *guards* muy parecidos a los de .NET |
| ORM de escritura | **MikroORM** 7.2.16 | Prisma 7.10.1, Drizzle 0.45.4, TypeORM 1.1.4 | Es el más cercano a EF Core y JPA: *Unit of Work*, *identity map*, agregados y transacciones explícitas |
| Consultas de lectura | **Kysely** 0.29.10 | Drizzle | SQL tipado, sin magia. Cubre `ON CONFLICT … RETURNING` |
| CQRS | `@nestjs/cqrs` 12.1.3, solo si aporta | Servicios de aplicación | Sus eventos viven en memoria: **no sustituyen al *outbox*** |
| Validación | **zod** 4.6.7 + `nestjs-zod` 5.6.0 | `class-validator` | El mismo esquema valida el formulario de React y la API |
| `Result` | Unión discriminada propia | `neverthrow` 8.2.0 | Son diez líneas; evita una dependencia con poca actividad |
| Dinero | `decimal.js` 10.6.0 dentro de `Money` | Enteros en unidad menor | **Nunca `number`** |
| Tareas y *outbox* | Tabla propia + `@nestjs/schedule` + `SKIP LOCKED` | pg-boss | BullMQ obliga a tener Redis |
| Mapa en vivo | `@WebSocketGateway` con Socket.IO | `@Sse()` | Otro adaptador más en el frontend |
| Autenticación | *Guard* propio con `jose` 6.3.1 | Passport | Valida el JWT de Keycloak |
| Pruebas | Vitest 5.1.2 + `@testcontainers/postgresql` 12.2.3 | Jest | |
| Límites entre módulos | `dependency-cruiser` 18.9.1 | Reglas de ESLint o Nx | Imprescindible: `@Module()` no impide importar archivos de otro módulo |

**¿Y Prisma?** Es el más popular y cómodo para CRUD. Aquí encaja peor: trabaja con objetos planos en lugar de agregados y no tiene *Unit of Work*, así que las partes críticas acabarían en SQL directo. Ojo al instalarlo hoy: `npm i prisma` trae una versión candidata (§3.9).

### 8.3 Estructura equivalente

```text
apps/api/src/
├── main.ts · app.module.ts
├── shared/            # result.ts, domain-error.ts, money.ts, problem-details.filter.ts, clock.ts
├── contracts/         # movies/, showtimes/, bookings/… (≈ *.Contracts)
└── modules/
    └── movies/
        ├── domain/          # movie.ts, movie-title.ts, movie.repository.ts (puerto)
        ├── application/     # create-movie-draft.use-case.ts, movie.queries.ts
        ├── infrastructure/  # mikro-orm/, kysely/, listeners/
        ├── web/             # movies.controller.ts, admin-movies.controller.ts
        └── movies.module.ts
```

### 8.4 Trampas propias de Node en este dominio

- **`numeric` llega como texto** desde el *driver* `pg`. Convertirlo a `number` pierde precisión.
- **`timestamptz` llega como `Date`**, con milisegundos: pierde los microsegundos de PostgreSQL.
- **Un solo hilo:** un cálculo pesado (un PDF, un informe) detiene todas las peticiones. Va a un *worker*.
- **Los tipos desaparecen al ejecutar.** Todo lo que entra se valida con zod, incluidos los webhooks.
- **Una promesa sin `await`** dentro de una transacción se ejecuta fuera de ella. Activa `no-floating-promises` en ESLint.
- **Ciclos entre módulos:** `forwardRef` los tapa, no los arregla. Usa `contracts/`.

---

## 9. Fuentes

**Comprobado directamente (2026-12-21):** versiones y contenido de los artefactos en Maven Central y npm, incluidos el BOM de Quarkus 4.0.2 y 3.40.2.1, el BOM de Spring Boot 4.2.1 y las propiedades de configuración de Spring Modulith 2.2.0.

**Consultado en la web:**
- Quarkus 4.0: [anuncio oficial](https://quarkus.io/blog/quarkus-4-0-released/) e [InfoQ](https://infoq.com/news/2026/12/quarkus-4-0).
- Spring Modulith, eventos: [referencia 2.2](https://docs.spring.io/spring-modulith/reference/2.2/events.html).
- Soporte de Spring Boot: [endoflife.date](https://endoflife.date/spring-boot) y [política oficial](https://spring.io/support-policy). La fecha de fin de la 4.2 la tomé de fuentes secundarias; confírmala en la política oficial.
- Demanda laboral: [TalentUp 2026](https://talentup.io/es/blog/lenguajes-de-programacion-mas-demandados-2026/). No separa países ni explica su método, así que úsala solo como indicio.

**No verificado:** los sitios de formación de §7.1 se citan de memoria, sin comprobar cada enlace.
