# 06 · Herramientas, DevOps, calidad y seguridad

> **Rol:** plataforma/DevOps + QA + seguridad. **Fecha:** 2026-12-21. **Estado:** propuesta para revisar.
> **Lee antes:** [01 · Dominio y reglas de negocio](01-dominio-y-reglas-de-negocio.md) (IDs `RN-*`, `E-*`, `Q-*`) y [02 · Auditoría técnica .NET](02-auditoria-tecnica-dotnet.md) (hallazgos `BUG/SEC/CFG/DX-*`, pasos `E0–E11`, hitos `H1–H7`).
> **Decisiones que aquí se dan por cerradas (vienen de 02):** .NET 10 LTS, *dispatcher* propio en lugar de MediatR, Keycloak, outbox/inbox en PostgreSQL, checkout alojado por la pasarela y módulo **Bookings** (no *Reservations*).
> **Tiempo real:** **SignalR** solo por WebSocket, con consulta periódica como base (03 ADR-018 y §4.5.7). En la versión Java, WebSocket con STOMP (04 §5.8). El frontend los separa con un adaptador (05 §3.6).
> **Fases:** aquí se citan los hitos `H1–H7` de 02 §11.1. Equivalen, más o menos, a las fases de [03](03-plan-implementacion-dotnet.md): A ≈ H1, B ≈ H2–H3, C ≈ H4–H5, D ≈ H6 y cancelaciones, E ≈ pasarela real y salida.

**Cómo leer las marcas de evidencia**

| Marca | Significado |
|---|---|
| ✅ | Lo ejecuté en esta sesión y vi el resultado. El detalle está en el [Anexo A](#anexo-a--qué-se-validó-y-qué-no). |
| 📦 | Versión o licencia consultada en el registro oficial (NuGet, npm, Maven Central, PyPI, Docker Hub, MCR o GHCR) el 2026-12-21. |
| ⚠️ | Conocimiento general **sin contrastar** (precios, planes gratuitos, normativa, cobertura por país). Compruébalo antes de decidir. |

## Índice

0. [Resumen ejecutivo](#0-resumen-ejecutivo)
1. [Inventario actual y veredicto](#1-inventario-actual-y-veredicto)
2. [Herramientas a incluir](#2-herramientas-a-incluir)
3. [CI/CD con GitHub Actions](#3-cicd-con-github-actions)
4. [Dónde alojarlo](#4-dónde-alojarlo)
5. [Observabilidad](#5-observabilidad)
6. [Seguridad](#6-seguridad)
7. [Calidad y pruebas](#7-calidad-y-pruebas)
8. [Estructura del repositorio y plantillas](#8-estructura-del-repositorio-y-plantillas)
9. [Hoja de ruta de adopción](#9-hoja-de-ruta-de-adopción)
- [Anexo A · Qué se validó y qué no](#anexo-a--qué-se-validó-y-qué-no) · [Anexo B · Ajustes que pide a los demás documentos](#anexo-b--ajustes-que-este-documento-pide-a-los-demás)

---

## 0. Resumen ejecutivo

El proyecto lo lleva **una persona a tiempo parcial**. El riesgo principal de este documento no es que falte una herramienta, sino que sobren: cada servicio añadido se paga en mantenimiento. El criterio es: **se añade una herramienta solo si evita un fallo que ya ocurrió (doc 02) o que costaría dinero (doc 01)**.

### 0.1 Qué hace falta ya, qué puede esperar y qué no conviene añadir

| 🟢 Ya (Sprint 0, con E1–E9) | 🟡 Con el MVP, cuando llegue su hito | 🔵 Puede esperar (F2/F3) | 🔴 No añadir |
|---|---|---|---|
| **GitHub Actions**: compilar, probar y verificar migraciones en cada PR | **FakePaymentGateway** (H5) y después el *sandbox* de **una** pasarela real (H7) | Redis/Valkey, si con varias réplicas Postgres se queda corto | **MediatR** y **MassTransit 9** (licencia comercial; el outbox propio basta) |
| **Testcontainers + xUnit v3 + Respawn** | **k6**: prueba de doble venta (H4) | RabbitMQ, solo si se extrae un servicio | **Kafka** |
| **docker compose** único y válido, con Mailpit, Keycloak y Aspire Dashboard | **Playwright**: 3–5 recorridos E2E (H4–H6) | Quartz.NET, si aparecen tareas con calendario | **Kubernetes** |
| **CPM + `global.json` + analizadores** del SDK | **QRCoder** y un proveedor de correo (H6) | PDF y *wallet* del boleto | **Elasticsearch/Meilisearch** (`pg_trgm` basta) |
| **gitleaks + Dependabot** | **Despliegue a staging** con bundle de EF (desde H1) | Unleash (servidor de *flags*), Sentry | **SonarQube** autoalojado, **Pact**, Structurizr |
| **README + CLAUDE.md + ADR** en Markdown | **Alertas** sobre 5 métricas (antes de cobrar de verdad) | IaC con OpenTofu, al pasar a producción | **Microservicios** o un segundo backend en producción |

### 0.2 Las diez decisiones de este documento

| # | Decisión | Por qué |
|---|---|---|
| 1 | **CI antes que nada nuevo.** Un PR no se fusiona si no compila en Linux con las pruebas en verde | La solución actual **no compila en Linux** por la diferencia `API`/`Api` (BUG-014) y nadie lo vio porque no hay CI (DX-004) |
| 2 | **PostgreSQL 18** en vez de la 17 que propone 02 | Última mayor consolidada (18.7 📦) y trae `uuidv7()` nativo. La 19.0 acaba de salir. Si el proveedor gestionado no ofrece la 18, la 17 sirve igual: nada del diseño depende de la 18 |
| 3 | **docker compose es la fuente de verdad** del entorno local. Aspire AppHost, opcional y más adelante | Compose sirve igual para .NET, Java, el frontend y la CI. Mantener los dos desde el principio duplica trabajo |
| 4 | **Serilog se queda como API de logs; Seq deja de ser obligatorio.** Todo sale por OTLP | Con OTLP se cambia de destino (Aspire Dashboard, Seq, Grafana) sin tocar código |
| 5 | **Stripe en modo test** para el portafolio y **un** proveedor local si el cine es real | La pasarela depende del país (Q-03). `IPaymentGateway` aísla el cambio |
| 6 | **Trunk-based con squash merge** y el título del PR en formato Conventional Commits | Ya usas ese formato en casi todos los commits. El squash limpia el historial y alimenta el *changelog* |
| 7 | **Las migraciones son un paso propio del despliegue** (bundle de EF), con un usuario de BD distinto | Evita carreras entre réplicas y que la aplicación tenga permisos de DDL |
| 8 | **Hosting: un VPS pequeño con docker compose y Caddy** para el portafolio; **Azure Container Apps + PostgreSQL gestionado** si hay ventas reales | Lo primero sale barato y predecible, con Keycloak incluido, y reutiliza lo que ya conoces de local. Lo segundo aporta copias con recuperación a un instante (PITR) y escalado |
| 9 | **0 butacas vendidas dos veces** es el criterio de salida de H4, medido con k6 y con SQL | Es la regla que hunde el negocio si falla (RN-RES-002). El script de §7.4 está escrito y probado contra un simulador ✅ |
| 10 | **Java va en `java/`, con su propio pipeline opcional**, y se valida con el mismo contrato OpenAPI | Aprendes sin bloquear el producto. Ver el documento 04 |

### 0.3 Tres correcciones a los borradores del documento 02

Aplícalas al llegar a E8/E9. Las versiones corregidas están en §3 y §8.

1. **Dockerfile (02 §12.4):** la línea `FROM … AS final   # no-root…` lleva un comentario al final. Docker solo admite comentarios en su propia línea, así que esa instrucción falla. Además falta el `.dockerignore`, así que se copiarían `bin/`, `obj/` y tu `.env` a la imagen de compilación.
2. **docker-compose (02 §12.4):** `quay.io/keycloak/keycloak:26.4` ya tiene sucesora (26.8.4 📦), y las imágenes `:latest` hacen que el entorno cambie solo. Aquí van fijadas.
3. **CI (02 §12.6):** faltan permisos mínimos, cancelación de ejecuciones obsoletas, comprobación de formato, informe de cobertura y escaneo de seguridad.

---

## 1. Inventario actual y veredicto

Todo lo que hay hoy en el repositorio, con lo que recomiendo hacer. "Cuándo" remite a los pasos de 02 §10.

### 1.1 Plataforma e infraestructura

| Herramienta | Estado en el repo | Veredicto | Cuándo | Alternativas valoradas |
|---|---|---|---|---|
| **.NET 8** | `net8.0` en los 27 proyectos | 🔁 **Cambiar a .NET 10 LTS** | E2 | .NET 11 es STS: soporte más corto y sin ventaja aquí |
| **PostgreSQL 15.6** | `postgres:15.6` en compose, imagen de principios de 2024 sin parches posteriores | 🔁 **Cambiar a 18** (18.7 📦) | E9 | 17 (17.12 📦): igual de válida. 19.0: demasiado reciente. SQL Server: sin motivo para cambiar |
| **docker-compose** | **No arranca** ✅: `service "seq" refers to undefined volume seq-data: invalid compose project`. El *override* repite el servicio de Postgres | 🔧 **Mantener y rehacer** en un solo archivo (§8.2) | E9 | Aspire AppHost (§2.1) |
| **Seq 2025.2** | En compose. `appsettings` apunta a `https://localhost:5341`, pero el servicio sirve http (CFG-001) | 🔁 **Pasa a opcional.** Por defecto, Aspire Dashboard | E9 | Aspire Dashboard: logs, trazas y métricas juntos, sin cuenta, pero **solo en memoria**. Seq sigue siendo mejor para buscar en logs históricos |
| **EF Core CLI** | Una migración (`InitialCreate`), aplicada a mano | 🔧 **Mantener**, con bundle en el despliegue (§3.5) | E8 | Flyway: solo en la versión Java |

> **Cambio que rompe al subir de Postgres 15/17 a 18** 📦: la imagen oficial movió el volumen de `/var/lib/postgresql/data` a `/var/lib/postgresql` (y `PGDATA` a `/var/lib/postgresql/18/docker`). Si copias la ruta antigua, los datos no quedan donde esperas o el contenedor no arranca. El compose de §8.2 ya usa la nueva. Los datos de desarrollo se recrean; no hace falta `pg_upgrade`.

### 1.2 Librerías de la aplicación

| Librería | Veredicto | Motivo | Alternativa |
|---|---|---|---|
| **MediatR** (+ Contracts) | ❌ **Eliminar** | Decisión de 02 §7.3: licencia comercial en versiones recientes y poco valor para lo que se usa | *Dispatcher* propio (~100 líneas) + Scrutor |
| **FluentValidation** | ✅ **Mantener** (12.2.0) | Validación de comandos clara y fácil de probar | Validación nativa de Minimal APIs: útil para lo trivial, corta para reglas entre campos |
| **FluentValidation.AspNetCore** (11.3.1) | ❌ **Eliminar** | Paquete que su autor ya no recomienda ⚠️ y que mezcla mayores (11 con 12). Con el decorador de validación de 02 E6 no hace falta | — |
| **EF Core + Npgsql** | ✅ **Mantener** (10.x) | Agregados y transacciones | — |
| **Dapper** | ✅ **Mantener**, solo para lecturas | Consultas de cartelera y mapa de butacas. Hoy las 8 fallan por SQL mal escrito (BUG-003), no por la librería | `SqlQuery<T>` de EF Core: elimina una dependencia si prefieres simplificar |
| **Serilog.AspNetCore** | ✅ **Mantener** | Buen registro estructurado, ya integrado | `ILogger` + OpenTelemetry a secas: suficiente si se empezara de cero |
| **Serilog.Sinks.File** | ❌ **Eliminar** | En un contenedor los archivos se pierden y el disco se llena | Consola + OTLP |
| **Serilog.Sinks.Seq** | 🔁 **Sustituir** por `Serilog.Sinks.OpenTelemetry` (4.3.1 📦) | Un solo canal para cualquier destino. Seq también acepta OTLP | — |

### 1.3 Lo que falta (y se nota)

| Ausencia | Consecuencia real, según 02 | Se cubre en |
|---|---|---|
| Pruebas automáticas | BUG-001 a BUG-012, que 02 E8 convierte en pruebas de regresión | §7 |
| CI | La solución no compila en Linux y nadie lo supo | §3 |
| OpenAPI, *health checks*, autenticación | No hay nada que consumir desde un frontend | 02 E7 |
| Dockerfile y README | Nadie más puede levantar el proyecto | §8 |
| Gestión de secretos | Credenciales de desarrollo en `appsettings.Development.json` (SEC-003) | §6.3 |

### 1.4 Proceso de trabajo

| Práctica actual | Veredicto |
|---|---|
| Commits con prefijo (53 `feat`, 15 `refactor`, 12 `fix`) | ✅ Mantener. 81 de 85 cumplen la regla que aplicará la CI ✅. Las excepciones son 2 `add`, 1 `cleanup` y 1 `Refactor` en mayúscula |
| Ramas `feature/`, `feat/`, `fix/`, `refactor/` | 🔧 Unificar en `feat/`, `fix/`, `refactor/`, `chore/`, `docs/` |
| 21 PR fusionados con *merge commit* | 🔁 Pasar a **squash merge**: un PR = un commit con el título del PR |

---

## 2. Herramientas a incluir

**Prioridad:** 🟢 ya (Sprint 0) · 🟡 MVP · 🔵 F2/F3 · 🔴 no añadir. La columna de alternativas sirve también de mapa si haces la versión Java o Node.

### 2.1 Entorno local y pruebas

| Herramienta | Para qué | Prioridad | Coste / licencia | .NET · Java · Node |
|---|---|---|---|---|
| **docker compose** | Levantar Postgres, Keycloak, Mailpit y el panel de telemetría con un comando | 🟢 | Gratis ⚠️ (Docker Desktop es de pago en empresas grandes; Podman o Rancher Desktop son alternativas) | Igual en los tres |
| **Testcontainers** 4.17.0 📦 | Postgres real en cada ejecución de pruebas | 🟢 | MIT | `Testcontainers.PostgreSql` · `testcontainers` 2.0.5 (Quarkus lo integra como Dev Services) · `testcontainers` npm |
| **Mailpit** v1.35.1 📦 | Bandeja de correo falsa con interfaz web | 🟢 | MIT | Igual en los tres |
| **.NET Aspire AppHost** 17.0.2 📦 | Orquestar desde C# con depuración de todo a la vez | 🔵 opcional | MIT | Aspire · Dev Services (Quarkus) o `spring-boot-docker-compose` · compose |

**Compose o Aspire.** Aspire es cómodo para depurar, pero su AppHost es código .NET: no ayuda a la versión Java ni a la CI, y su integración de Keycloak sigue en *preview* 📦. Empieza con compose. Si más adelante quieres depurar con F5 API, frontend y base de datos juntos, añade Aspire como comodidad, no como sustituto. **El panel de Aspire sí se usa desde el principio**: es una imagen independiente que recibe OTLP de cualquier lenguaje.

### 2.2 Identidad

| Opción | Veredicto | Comentario |
|---|---|---|
| **Keycloak** 26.8.4 📦 | 🟢 **Elegida** (02 ADR-005) | Apache-2.0. Gratis, estándar OIDC y muy pedida en ofertas de Java. A cambio, consume memoria (cuenta con 512 MB–1 GB ⚠️) y hay que actualizarla |
| Zitadel | Alternativa | Más ligera, menos extendida. Revisa su licencia ⚠️ |
| Auth0 / Entra External ID | Alternativa gestionada | Nada que operar y planes gratuitos amplios ⚠️. Tiene sentido si Keycloak se come el presupuesto del servidor |
| OpenIddict · Duende | 🔴 | Implican construir y mantener tu propio servidor de identidad. Duende, además, es comercial |

**Regla de uso:** Keycloak responde *quién eres* y *qué rol tienes*. *Sobre qué complejo puedes actuar* (RN-USR, alcance por cine) vive en el módulo `Users`, no en Keycloak.

### 2.3 Caché, bloqueos, mensajería y tareas

La pregunta útil no es qué herramienta usar, sino **qué señal obliga a añadirla**.

| Necesidad | En el MVP | Señal para añadir algo más | Entonces |
|---|---|---|---|
| **Bloqueo de butacas** | Clave primaria `(showtime_id, seat_id)` en Postgres (02 §9.1) | **Ninguna.** La garantía es la base de datos, siempre | 🔴 No mover el bloqueo a Redis: si Redis pierde datos, vendes dos veces |
| **Caché de cartelera** | `HybridCache` en memoria | Varias réplicas **y** la base de datos lo acusa | 🔵 **Valkey** 9.2.2 📦 (BSD). Redis 8 cambió de licencia ⚠️; Garnet es compatible, pero menos extendido |
| **Avisos en vivo** (mapa, pago, backoffice) | Consulta periódica con `ETag` y, encima, **SignalR** incluido en ASP.NET Core. En Java, STOMP de Spring | Segunda réplica: un aviso solo llega a los clientes de la réplica que lo emite | 🔵 *Backplane* de Redis o Valkey: `Microsoft.AspNetCore.SignalR.StackExchangeRedis`. Buen ejercicio de portafolio, aunque no haga falta |
| **Eventos entre módulos** | Outbox/inbox en Postgres (02 §9.3) | Un módulo pasa a desplegarse aparte, o un sistema externo consume eventos | 🔵 **RabbitMQ** 4.4.2 📦 con `RabbitMQ.Client` o **Wolverine** 7.2.0 📦 (MIT) |
| **Expirar bloqueos, publicar el outbox** | `BackgroundService` + `PeriodicTimer` | Más de 3–4 tareas con calendario (cierre diario, recordatorios, retención de datos) | 🔵 **Quartz.NET** 4.10.0 📦 (Apache-2.0) |

**Por qué SignalR y no SSE:** SSE basta para el mapa y serviría igual contra Java, pero SignalR es la herramienta propia de .NET para esto, que es lo que conviene enseñar en el portafolio, y aquí tiene tres usos reales. Se paga con un adaptador más en el frontend. **Solo por WebSocket y sin negociación** no exige sesiones afines (*sticky*) al balancear, que es su molestia habitual. Lo que hay que cuidar está en §4.4.

**Descartados**

- 🔴 **MassTransit 9** es comercial 📦. La 8 sigue abierta, pero ya no es la línea activa ⚠️.
- 🔴 **Kafka** resuelve volúmenes y reproducción de eventos que un cine no tiene.
- 🔴 **Hangfire** es buena herramienta (LGPLv3 📦) y su panel gusta, pero duplica lo que hacen el outbox y Quartz. Elige uno.
- 🔴 **TickerQ** es joven para algo que caduca reservas pagadas.

*Equivalentes:* en Java, Event Publication Registry de Spring Modulith, `@Scheduled` + ShedLock y Caffeine. En Node, pg-boss (colas y tareas sobre Postgres) antes que BullMQ, que obliga a tener Redis.

### 2.4 Pasarela de pago

**Condición no negociable:** checkout alojado por la pasarela. Los datos de tarjeta nunca pasan por tu servidor (RN-PAY-020), y eso reduce PCI al cuestionario más corto (§6.7).

| Si el cine está en… | Candidatas ⚠️ | Notas |
|---|---|---|
| **Portafolio, sin cobrar de verdad** | **Stripe en modo test** (`Stripe.net` 53.3.0 📦) | La mejor documentación y CLI para reenviar *webhooks* a `localhost`. Funciona en modo test aunque tu país no admita cuentas reales; confírmalo al registrarte |
| ✅ **República Dominicana** (decidido) | **AZUL**; CardNET, sin comprobar | AZUL tiene página de pago y documentación pública. No encontré que Stripe admita comercios de RD. Detalle en [08 §3](08-republica-dominicana-y-erp.md#3-pasarela-de-pago) |
| **Colombia** | **Wompi**, Mercado Pago, PayU | Exige PSE y Nequi, no solo tarjeta |
| **México** | **Mercado Pago**, Stripe, Conekta | OXXO implica pago diferido: **incompatible con un bloqueo de 8 min**. Desactívalo en el MVP |
| **Argentina · Chile · Perú** | Mercado Pago · Transbank · Culqi o Niubiz | |
| **España** | **Redsys** (a través de tu banco), Stripe, Adyen | Bizum llega por Redsys. SCA/3-D Secure obligatorio |
| **Cadena grande, varios países** | Adyen | No compensa en pequeño |

**Cómo elegir en una tarde:** ¿tiene checkout alojado?, ¿firma los *webhooks*?, ¿permite consultar el estado de un pago por tu referencia?, ¿admite reembolso parcial por API?, ¿tiene *sandbox* sin contrato? Si falla cualquiera de las cinco, descártala: las reglas RN-PAY-005/006/019 dependen de ellas.

**Orden de trabajo:** `FakePaymentGateway` con modos `aprobar`, `rechazar`, `tardar` y `duplicar webhook` (H5) → Stripe test (H7) → AZUL, si el cine va a cobrar de verdad.

### 2.5 Notificaciones, boleto y archivos

| Herramienta | Para qué | Prioridad | Coste / licencia | Alternativas |
|---|---|---|---|---|
| **Resend** (0.33.0 📦) o **Amazon SES** | Correo de confirmación (SLA de 60 s) | 🟡 H6 | Plan gratuito ⚠️ · céntimos por millar ⚠️ | SendGrid, Postmark. Con MailKit y SMTP (03 ADR-022) se cambia de proveedor por configuración |
| **QRCoder** 1.10.0 📦 | Generar el QR del boleto | 🟡 H6 | MIT | ZXing (Java) · `qrcode` (Node) |
| **`BarcodeDetector` o librería de cámara en React** | Escanear en la puerta sin app nativa | 🟡 H6 | Gratis | Ver doc 05 |
| **QuestPDF** 2026.9.2 📦 | Boleto o factura en PDF | 🔵 F2 | Gratis para particulares y empresas bajo un umbral de ingresos; de pago por encima | OpenPDF (Java) · pdfmake (Node) |
| **Apple/Google Wallet** | Boleto en el móvil | 🔵 F2 | Apple exige cuenta de desarrollador de pago ⚠️ | — |
| **SMS / WhatsApp** (Twilio) | Avisos de cancelación | 🔵 F2 | Por mensaje; WhatsApp exige plantillas aprobadas ⚠️ | API directa de Meta |
| **Pósters** | Imágenes del catálogo | 🟡 | MVP: guardar solo la **URL**. Después, **Cloudflare R2** (compatible con S3, sin coste de salida ⚠️) | S3 + CloudFront · Azure Blob |

El QR lleva el **token firmado con HMAC-SHA256** de 03 ADR-015, sin nombre, correo ni código de reserva: un QR se fotografía y se reenvía. Consecuencia para este documento: **la clave HMAC es un secreto de primer nivel**. Si se filtra, cualquiera fabrica boletos, y si se pierde, dejan de valer los emitidos (§6.3).

> **MinIO** ⚠️: la imagen `minio/minio` ya no se resuelve en Docker Hub 📦. Si necesitas un S3 local, usa SeaweedFS o Garage. Mientras guardes URL, no necesitas ninguno.

### 2.6 Búsqueda y *feature flags*

- **Búsqueda:** `pg_trgm` + `unaccent` con índice GIN. Un cine maneja decenas de películas activas y unos miles históricos; un buscador dedicado añade un servicio y una sincronización para nada. Mismo criterio en Java y Node.
- **Flags:** configuración tipada (`IOptions`) en el MVP. Si necesitas activar algo por complejo o por porcentaje, `Microsoft.FeatureManagement` 4.8.0 📦 (MIT). Un servidor (Unleash, flagd con OpenFeature) solo cuando alguien que no programa tenga que tocarlos.

### 2.7 Observabilidad

| Herramienta | Para qué | Prioridad | Coste / licencia |
|---|---|---|---|
| **OpenTelemetry** 1.22 | Emitir trazas, métricas y logs en un formato estándar | 🟢 | Apache-2.0. Igual en los tres lenguajes |
| **Aspire Dashboard** (imagen) | Verlos en local | 🟢 | MIT. **No sirve para producción**: guarda en memoria |
| **Grafana Cloud**, plan gratuito | Verlos en staging/producción y tener alertas | 🟡 | Gratis con límites ⚠️ |
| `grafana/otel-lgtm` 0.44.0 📦 | Lo mismo en un contenedor, para demos | 🔵 | AGPL-3.0 (Grafana). Pensado para desarrollo, no para producción |
| **Sentry** 7.1.0 📦 | Errores del frontend con su contexto | 🔵 | SDK MIT; servicio con plan gratuito ⚠️ |

### 2.8 API: documentación, cliente y contrato

| Herramienta | Para qué | Prioridad | Comentario |
|---|---|---|---|
| **OpenAPI nativo + Scalar** | Documentación interactiva | 🟢 | Ya decidido en 02. En Java, `springdoc` 3.3.0 📦 |
| **OpenAPI versionado en `docs/api/openapi.json`** | Que cada PR muestre qué cambió en el contrato, y que el frontend y Java partan del mismo archivo | 🟢 | Se genera al compilar con `Microsoft.Extensions.ApiDescription.Server` (línea 10.x) |
| **oasdiff** v1.46.0 📦 | Fallar el PR si el contrato rompe compatibilidad | 🟡 | Se ejecuta como imagen Docker |
| **Archivos `.http`** | Probar a mano desde el IDE | 🟢 | Uno por módulo, versionado |
| **Hurl** 8.1 📦 | *Smoke test* tras cada despliegue | 🟡 | Texto plano, ideal para CI. Bruno, si prefieres interfaz gráfica. Postman no: sus colecciones viven en la nube |
| **orval** u **openapi-typescript** 📦 | Cliente TypeScript generado | 🟡 | Se decide en 05 |

### 2.9 Documentación y gestión

| Herramienta | Decisión |
|---|---|
| **ADR en Markdown** (`docs/adr/NNNN-titulo.md`) | 🟢 Formato Nygard: contexto, decisión, consecuencias. Una página. Sin herramienta |
| **Mermaid** para C4 (contexto y contenedores) | 🟢 GitHub lo dibuja solo. Structurizr aporta poco con dos diagramas |
| **GitHub Projects + Issues** | 🟢 Un tablero con `Pendiente / En curso (máx. 2) / Hecho` y un hito por cada H0–H7. El límite de 2 es lo que evita dejar cosas a medias, que es como quedó el repo |
| **Plantilla de PR y de *issue*** | 🟢 En §8.6 |

### 2.10 Calidad del código

| Herramienta | Para qué | Prioridad | Decisión |
|---|---|---|---|
| **Analizadores del SDK** (`latest-recommended`) | Errores y rendimiento | 🟢 | 02 comprobó que CA1309 habría detectado BUG-006 |
| **Meziantou.Analyzer** 3.0.359 📦 | `CancellationToken` olvidados, cultura en cadenas | 🟡 | MIT. Uno solo: no acumules Roslynator y Sonar encima |
| **`dotnet format`** | Formato | 🟢 | Ya viene en el SDK. CSharpier es buena alternativa, pero **no los dos** |
| **lefthook** 2.3.3 📦 | Ganchos de git para backend y frontend | 🟢 | MIT, un binario. Husky.Net solo cubre .NET |
| **Conventional Commits** | Historial legible | 🟢 | Con squash solo cuenta el **título del PR**: lo valida una expresión regular en la CI (§3.2) ✅. `commitlint` 📦 hace lo mismo con más dependencias |
| **Dependabot** | Actualizar NuGet, npm, imágenes y *actions* | 🟢 | Agrupado y mensual. Renovate es más potente y pide más configuración |
| **CodeQL** | Análisis de seguridad | 🟢 si el repo es público | Gratis en públicos; en privados es de pago ⚠️ |
| **gitleaks** v8.30.1 📦 | Secretos en el historial | 🟢 | MIT |
| **Trivy** 0.77.0 📦 | Vulnerabilidades en dependencias e imagen | 🟡 | Apache-2.0. Grype es equivalente: uno basta |
| **`gh release create --generate-notes`** | Versión y notas | 🟡 | Un comando al cerrar cada hito. **release-please** 17.13.1 📦 y semantic-release automatizan lo mismo, pero sus PR creados con el token por defecto no disparan la CI y acaban pidiendo un token propio. Déjalos para F2 |
| **SonarQube Cloud** | Panel de calidad | 🔵 opcional | Gratis en repos públicos ⚠️. Aporta como escaparate, repite mucho de lo anterior |

### 2.11 Desarrollo asistido por IA (Claude Code)

Con una sola persona, un asistente bien configurado hace de segundo par de ojos. Lo que marca la diferencia es el contexto que lee en cada sesión, no la cantidad de automatismos.

| Pieza | Qué hace | Prioridad |
|---|---|---|
| **`CLAUDE.md`** en la raíz | Comandos, arquitectura, reglas que no se rompen. Corto: se carga siempre | 🟢 (texto completo en §8.4) |
| **`.claude/settings.json`** | Permisos: compilar y probar sin preguntar; prohibido leer `.env` y hacer `push --force` | 🟢 (§8.5) |
| **Gancho de formato** (`PostToolUse`) | `dotnet format` tras cada edición | 🔵 Innecesario: `lefthook` ya lo hace antes de cada commit, y lanzarlo en cada edición es lento |
| **Comandos propios** (`.claude/skills/`) | `cerrar-hallazgo BUG-003`, `nuevo-modulo Cinemas`, `adr` | 🟡 Cuando repitas el mismo encargo por tercera vez |
| **`/code-review`** y **`/security-review`** | Revisión del *diff* antes de abrir el PR | 🟢 Ya vienen incluidos |

**Hábitos que evitan sustos**

1. Un encargo = un hallazgo o un caso de uso = un PR. "Hazme el módulo Bookings" sale mal; "implementa RN-RES-002 con su prueba de concurrencia" sale bien.
2. Pide primero la prueba que falla y después el arreglo.
3. Las migraciones, los permisos y todo lo que mueva dinero se leen línea a línea.
4. No pegues secretos ni datos reales de clientes en la conversación.

---

## 3. CI/CD con GitHub Actions

### 3.1 Flujo de trabajo

```mermaid
flowchart LR
    R[Rama corta<br/>1–3 días] --> PR[Pull request]
    PR --> CI{ci-ok}
    CI -->|rojo| R
    CI -->|verde| SQ[Squash a main]
    SQ --> IMG[Construir imágenes<br/>SBOM + escaneo]
    IMG --> ST[Staging<br/>migrar → desplegar → smoke]
    ST --> AP{Aprobación manual}
    AP --> PROD[Producción<br/>la misma imagen]
```

- **Trunk-based.** `main` siempre se puede desplegar. No hay rama `develop`: con una persona solo añade fusiones.
- **PR de menos de ~400 líneas.** Si crece, se parte por caso de uso.
- **Funciones a medias:** se fusionan apagadas por configuración, no se dejan semanas en una rama.
- **Protección de `main`** (Settings → Rules): PR obligatorio, check **`ci-ok`** obligatorio, solo *squash*, borrar la rama al fusionar y prohibir `force push`. No exijas aprobaciones: trabajando solo, no podrías fusionar nada.

| Entorno | Cuándo existe | Datos | Pagos |
|---|---|---|---|
| **Local** | Siempre | Semilla | `FakePaymentGateway` |
| **CI** | En cada PR | Postgres desechable (Testcontainers) | `FakePaymentGateway` |
| **Staging** (la demo del portafolio) | Desde el primer endpoint público | Semilla, se puede borrar | *Sandbox* de la pasarela |
| **Producción** | Solo si hay ventas reales | Reales, con PITR | Pasarela real |

### 3.2 Integración continua: `ci.yml`

Un solo archivo con todo el monorepo. Tres detalles que suelen fallar:

1. **Un único check obligatorio (`ci-ok`).** Si filtras con `on.pull_request.paths` y marcas ese workflow como obligatorio, un PR que no toca esas rutas se queda esperando para siempre. Aquí el filtro va dentro y `ci-ok` siempre termina.
2. **Ante la duda, se ejecuta.** Si `git diff` falla, el filtro devuelve `true` ✅.
3. **El contrato OpenAPI y el cliente generado se regeneran y se comparan.** Si alguien cambia un endpoint y no actualiza el JSON, el PR falla.

```yaml
# .github/workflows/ci.yml — un solo workflow y un solo check obligatorio: "ci-ok"
name: ci
on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

jobs:
  # Decide qué partes del monorepo cambiaron. En main se ejecuta todo.
  changes:
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    outputs:
      backend: ${{ steps.filter.outputs.backend }}
      frontend: ${{ steps.filter.outputs.frontend }}
      java: ${{ steps.filter.outputs.java }}
    steps:
      - uses: actions/checkout@v5
        with:
          fetch-depth: 0
          persist-credentials: false
      - name: Título del PR en formato Conventional Commits
        if: github.event_name == 'pull_request'
        env:
          TITLE: ${{ github.event.pull_request.title }}
        run: |
          re='^(feat|fix|refactor|perf|test|docs|build|ci|chore|revert)(\([a-z0-9-]+\))?!?: .+'
          [[ "$TITLE" =~ $re ]] || { echo "::error::Título no válido. Ejemplo: feat(bookings): bloquear butacas"; exit 1; }
      - id: filter
        env:
          BASE: ${{ github.event.pull_request.base.sha }}
        run: |
          # Carpeta inexistente → se omite. En main (sin BASE) → se ejecuta.
          # git diff --quiet: 0 = sin cambios, 1 = cambios, >1 = error → ante la duda, se ejecuta.
          changed() {
            [[ -d "$1" ]] || { echo false; return; }
            [[ -n "$BASE" ]] || { echo true; return; }
            if git diff --quiet "$BASE...HEAD" -- .github/workflows/ci.yml "$@"; then echo false; else echo true; fi
          }
          {
            echo "backend=$(changed backend docs/api)"
            echo "frontend=$(changed frontend docs/api)"
            echo "java=$(changed java docs/api)"
          } | tee -a "$GITHUB_OUTPUT"

  backend:
    needs: changes
    if: needs.changes.outputs.backend == 'true'
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    defaults:
      run:
        working-directory: backend
    steps:
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
      - uses: actions/setup-dotnet@v5
        with:
          global-json-file: backend/global.json
      - run: dotnet tool restore                    # dotnet-ef y reportgenerator, fijados en .config/dotnet-tools.json
      - run: dotnet restore CinemaBookingSystem.slnx
      - run: dotnet format CinemaBookingSystem.slnx --no-restore --verify-no-changes
      - run: dotnet build CinemaBookingSystem.slnx -c Release --no-restore -warnaserror

      - name: Pruebas (unitarias, arquitectura e integración con Testcontainers)
        run: >
          dotnet test CinemaBookingSystem.slnx -c Release --no-build
          --collect:"XPlat Code Coverage" --logger trx --results-directory ../artifacts/tests

      - name: Resumen de cobertura
        if: always()
        run: |
          dotnet reportgenerator "-reports:../artifacts/tests/**/coverage.cobertura.xml" \
            "-targetdir:../artifacts/coverage" "-reporttypes:MarkdownSummaryGithub" "-classfilters:-*.Migrations.*"
          cat ../artifacts/coverage/SummaryGithub.md >> "$GITHUB_STEP_SUMMARY"

      - name: Migraciones al día en cada módulo
        env:
          MODULES: Movies                           # añade aquí cada módulo nuevo: "Movies Cinemas Showtimes"
        run: |
          for m in $MODULES; do
            dotnet ef migrations has-pending-model-changes --configuration Release --no-build \
              --context "${m}DbContext" \
              --project "src/Modules/$m/CinemaBookingSystem.Modules.$m.Infrastructure" \
              --startup-project src/Api/CinemaBookingSystem.Api
          done

      - name: El contrato OpenAPI versionado coincide con el código
        run: git diff --exit-code -- ../docs/api

      - uses: actions/upload-artifact@v5
        if: failure()
        with:
          name: resultados-backend
          path: artifacts/tests
          retention-days: 7

  frontend:
    needs: changes
    if: needs.changes.outputs.frontend == 'true'
    runs-on: ubuntu-24.04
    timeout-minutes: 15
    defaults:
      run:
        working-directory: frontend
    steps:
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
      - uses: actions/setup-node@v6
        with:
          node-version-file: frontend/.nvmrc
      - run: npm install --global pnpm@12.30.1
      - run: pnpm install --frozen-lockfile
      - name: El cliente de API generado (orval) coincide con docs/api/openapi.json
        run: pnpm --filter ./packages/api-client run generate && git diff --exit-code -- packages/api-client
      - run: pnpm -r run lint
      - run: pnpm -r run typecheck
      - run: pnpm -r run test
      - run: pnpm -r run build

  # Solo existe si haces la versión Java (documento 04).
  java:
    needs: changes
    if: needs.changes.outputs.java == 'true'
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    defaults:
      run:
        working-directory: java
    steps:
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
      - uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: "25"
          cache: maven
      - run: ./mvnw --batch-mode --no-transfer-progress verify   # incluye Testcontainers y ArchUnit

  # Único check obligatorio en la protección de rama. Un job omitido cuenta como correcto.
  ci-ok:
    if: always()
    needs: [changes, backend, frontend, java]
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    steps:
      - env:
          RESULTS: ${{ join(needs.*.result, ' ') }}
        run: |
          echo "Resultados: $RESULTS"
          [[ " $RESULTS " != *" failure "* && " $RESULTS " != *" cancelled "* ]]
```

**Notas**

- `dotnet-ef` y `reportgenerator` van fijados en `backend/.config/dotnet-tools.json` (`dotnet new tool-manifest`), con `dotnet-ef` en **10.0.16**: la última publicada es 11.x y no corresponde a .NET 10.
- **Cobertura:** se publica como información y **no bloquea** al principio. Cuando `Bookings`, `Pricing` y `Payments` existan, exige ≥ 90 % en sus proyectos `Domain`. Un umbral global solo produce pruebas de relleno.
- **`TreatWarningsAsErrors` y vulnerabilidades de NuGet:** un CVE nuevo convertiría cualquier PR en rojo aunque no toque dependencias. Añade a `Directory.Build.props` `<WarningsNotAsErrors>$(WarningsNotAsErrors);NU1901;NU1902</WarningsNotAsErrors>`: los de gravedad baja y media avisan; los altos y críticos bloquean.
- **Fijar las *actions* por SHA.** No pude consultar cuál es la última versión mayor de cada una (esta sesión solo accede a tu repositorio) ⚠️. Al crear los archivos, comprueba las versiones y cámbialas por su SHA (`uses: actions/checkout@<sha> # v5.x`); Dependabot las mantiene al día. `zizmor` da ese aviso 22 veces y otro menor, por instalar pnpm con `npm install --global` (lleva la versión fijada, así que lo acepto) ✅.

### 3.3 Seguridad: `security.yml` y `dependabot.yml`

```yaml
# .github/workflows/security.yml
name: security
on:
  pull_request:
  push:
    branches: [main]
  schedule:
    - cron: "17 5 * * 1"        # lunes: detecta CVE nuevos aunque no haya commits

permissions:
  contents: read

concurrency:
  group: security-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

jobs:
  secrets:
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v5
        with:
          fetch-depth: 0          # revisa todo el historial, no solo el último commit
          persist-credentials: false
      - run: docker run --rm -v "$PWD:/repo:ro" zricethezav/gitleaks:v8.30.1 git /repo --redact --verbose

  dependencies:
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
      - name: Trivy (dependencias, Dockerfile y compose)
        run: >
          docker run --rm -v "$PWD:/repo:ro" aquasec/trivy:0.77.0 fs /repo
          --scanners vuln,misconfig --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1

  codeql:                         # gratis en repositorios públicos
    if: github.event.repository.visibility == 'public'
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    permissions:
      contents: read
      security-events: write
    strategy:
      fail-fast: false
      matrix:
        language: [csharp, javascript-typescript, actions]
    steps:
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
      - uses: github/codeql-action/init@v4
        with:
          languages: ${{ matrix.language }}
          build-mode: none
      - uses: github/codeql-action/analyze@v4
```

```yaml
# .github/dependabot.yml — mensual y agrupado: pocos PR, y los parches de seguridad llegan aparte y al momento
version: 2
updates:
  - package-ecosystem: nuget
    directory: /backend
    schedule: { interval: monthly }
    cooldown: { default-days: 7 }
    groups:
      microsoft: { patterns: ["Microsoft.*", "System.*", "Npgsql*", "EFCore.*"], update-types: [minor, patch] }
      resto: { patterns: ["*"], update-types: [minor, patch] }
    ignore:
      - dependency-name: "Microsoft.*"              # con net10.0, todo Microsoft.* se queda en 10.x
        update-types: ["version-update:semver-major"]
  - package-ecosystem: npm
    directory: /frontend
    schedule: { interval: monthly }
    cooldown: { default-days: 7 }
    groups:
      npm: { patterns: ["*"], update-types: [minor, patch] }
  - package-ecosystem: docker-compose
    directory: /
    schedule: { interval: monthly }
    cooldown: { default-days: 7 }
  - package-ecosystem: docker
    directory: /backend
    schedule: { interval: monthly }
    cooldown: { default-days: 7 }
  - package-ecosystem: github-actions
    directory: /
    schedule: { interval: monthly }
    cooldown: { default-days: 7 }
    groups:
      actions: { patterns: ["*"] }
```

La **primera** ejecución de `gitleaks` puede señalar las credenciales de desarrollo que ya están en el historial (SEC-003). Son locales: cámbialas, confirma que no se usan en ningún otro sitio y anótalas en `.gitleaksignore`. No hace falta reescribir el historial.

### 3.4 Imágenes: `backend/Dockerfile` y `frontend/Dockerfile`

```dockerfile
# syntax=docker/dockerfile:1
# backend/Dockerfile — dos imágenes desde la misma compilación: "api" y "migrator"
FROM mcr.microsoft.com/dotnet/sdk:10.0-noble AS build
WORKDIR /src
COPY . .
RUN --mount=type=cache,id=nuget,target=/root/.nuget/packages \
    dotnet publish src/Api/CinemaBookingSystem.Api/CinemaBookingSystem.Api.csproj -c Release -o /app /p:UseAppHost=false

# Un ejecutable de migraciones por módulo. Añade cada módulo nuevo a MODULES.
FROM build AS bundles
ARG MODULES="Movies"
RUN --mount=type=cache,id=nuget,target=/root/.nuget/packages \
    dotnet tool restore && mkdir /bundles && \
    for m in $MODULES; do \
      dotnet ef migrations bundle --configuration Release --context "${m}DbContext" \
        --project "src/Modules/$m/CinemaBookingSystem.Modules.$m.Infrastructure" \
        --startup-project src/Api/CinemaBookingSystem.Api -o "/bundles/efbundle-$m" || exit 1; \
    done

# Necesita shell para recorrer los bundles, por eso no usa la variante "chiseled"
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble AS migrator
COPY --from=bundles /bundles /bundles
USER $APP_UID
ENTRYPOINT ["/bin/sh", "-c", "for b in /bundles/efbundle-*; do echo \"== $b\"; \"$b\" --connection \"$MIGRATIONS_CONNECTION\" || exit 1; done"]

# Sin shell, sin root, con ICU y zonas horarias
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled-extra AS api
ARG VERSION=dev
ENV OTEL_RESOURCE_ATTRIBUTES=service.version=$VERSION
WORKDIR /app
COPY --from=build /app .
EXPOSE 8080
ENTRYPOINT ["dotnet", "CinemaBookingSystem.Api.dll"]
```

```dockerfile
# syntax=docker/dockerfile:1
# frontend/Dockerfile — se construye desde la raíz del repo: docker build -f frontend/Dockerfile .
FROM node:24-alpine AS build
RUN npm install --global pnpm@12.30.1
WORKDIR /src/frontend
COPY frontend/ ./
RUN pnpm install --frozen-lockfile && pnpm -r run build

FROM caddy:2.11.9-alpine
COPY --from=build /src/frontend/apps/web/dist /srv/web
COPY --from=build /src/frontend/apps/backoffice/dist /srv/backoffice
# COPY --from=build /src/frontend/apps/door/dist /srv/door      (cuando exista, en H6)
```

Acompáñalos de `backend/.dockerignore` (`**/bin`, `**/obj`, `**/.env*`, `**/TestResults`, `**/.vs`) y de un `.dockerignore` en la raíz con `**/node_modules`, `**/dist`, `.git` y `backend`.

`dotnet ef migrations bundle` arranca el host para descubrir el `DbContext`. Si `Program.cs` exige secretos al arrancar, fallará al construir la imagen: añade un `IDesignTimeDbContextFactory` por módulo con una cadena de conexión ficticia.

### 3.5 Despliegue continuo: `cd.yml`

```yaml
# .github/workflows/cd.yml — se construye UNA vez y esa misma imagen (por digest) pasa por todos los entornos
name: cd
on:
  push:
    branches: [main]
    paths: ["backend/**", "frontend/**", "deploy/**", ".github/workflows/cd.yml"]
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: cd
  cancel-in-progress: false       # nunca cortar un despliegue a medias

env:
  REGISTRY: ghcr.io
  IMAGE_PREFIX: ghcr.io/alegxrcia/cinema     # GHCR exige minúsculas

jobs:
  images:
    runs-on: ubuntu-24.04
    timeout-minutes: 25
    permissions:
      contents: read
      packages: write
    outputs:
      api: ${{ steps.api.outputs.digest }}
      migrator: ${{ steps.migrator.outputs.digest }}
      web: ${{ steps.web.outputs.digest }}
    steps:
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
      - uses: docker/setup-buildx-action@v3
      - uses: docker/login-action@v3
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - id: api
        uses: docker/build-push-action@v6
        with:
          context: backend
          target: api
          push: true
          tags: ${{ env.IMAGE_PREFIX }}-api:${{ github.sha }}
          build-args: VERSION=${{ github.sha }}
          provenance: mode=max
          sbom: true              # el SBOM viaja con la imagen: docker buildx imagetools inspect
          cache-from: type=gha
          cache-to: type=gha,mode=max
      - id: migrator
        uses: docker/build-push-action@v6
        with:
          context: backend
          target: migrator
          push: true
          tags: ${{ env.IMAGE_PREFIX }}-migrator:${{ github.sha }}
          cache-from: type=gha
      - id: web
        uses: docker/build-push-action@v6
        with:
          context: .
          file: frontend/Dockerfile
          push: true
          tags: ${{ env.IMAGE_PREFIX }}-web:${{ github.sha }}
          provenance: mode=max
          sbom: true
      - name: Escanear las imágenes antes de desplegar
        env:
          API: ${{ env.IMAGE_PREFIX }}-api@${{ steps.api.outputs.digest }}
          WEB: ${{ env.IMAGE_PREFIX }}-web@${{ steps.web.outputs.digest }}
        run: |
          for image in "$API" "$WEB"; do
            docker run --rm -v "$HOME/.docker/config.json:/root/.docker/config.json:ro" aquasec/trivy:0.77.0 \
              image "$image" --severity CRITICAL --ignore-unfixed --exit-code 1
          done

  staging:
    needs: images
    runs-on: ubuntu-24.04
    timeout-minutes: 15
    environment:
      name: staging
      url: ${{ vars.BASE_URL }}
    env: &deploy_env              # las variables y secretos salen del "environment" de GitHub
      SSH_KEY: ${{ secrets.DEPLOY_SSH_KEY }}
      SSH_KNOWN_HOSTS: ${{ vars.DEPLOY_KNOWN_HOSTS }}
      TARGET: ${{ vars.DEPLOY_TARGET }}
      BASE_URL: ${{ vars.BASE_URL }}
      API_IMAGE: ghcr.io/alegxrcia/cinema-api@${{ needs.images.outputs.api }}
      MIGRATOR_IMAGE: ghcr.io/alegxrcia/cinema-migrator@${{ needs.images.outputs.migrator }}
      WEB_IMAGE: ghcr.io/alegxrcia/cinema-web@${{ needs.images.outputs.web }}
    steps: &deploy_steps
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
      - name: Migrar y desplegar
        run: ./deploy/prod/deploy.sh
      - name: Smoke test
        run: >
          docker run --rm -v "$PWD/deploy:/deploy:ro" ghcr.io/orange-opensource/hurl:8.1.0
          --test --retry 10 --retry-interval 3000 --variable "base_url=$BASE_URL" /deploy/smoke.hurl

  production:
    needs: [images, staging]
    if: vars.PRODUCTION_ENABLED == 'true'      # apagado hasta que exista producción
    runs-on: ubuntu-24.04
    timeout-minutes: 15
    environment:
      name: production            # con "required reviewers": el job espera tu aprobación
      url: ${{ vars.BASE_URL }}
    env: *deploy_env
    steps: *deploy_steps
```

```bash
#!/usr/bin/env bash
# deploy/prod/deploy.sh — lo ejecuta cd.yml. Orden: copiar → descargar → migrar → levantar. Si la migración falla, no se toca la API.
set -euo pipefail
: "${SSH_KEY:?}" "${SSH_KNOWN_HOSTS:?}" "${TARGET:?}" "${API_IMAGE:?}" "${MIGRATOR_IMAGE:?}" "${WEB_IMAGE:?}"
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
(umask 077; printf '%s\n' "$SSH_KEY" > "$tmp/key"; printf '%s\n' "$SSH_KNOWN_HOSTS" > "$tmp/known_hosts")
remote() { ssh -i "$tmp/key" -o UserKnownHostsFile="$tmp/known_hosts" -o StrictHostKeyChecking=yes "$TARGET" "$@"; }

tar -C "$here" -cf - compose.yaml Caddyfile | remote 'tar -C /opt/cinema -xf -'
printf 'API_IMAGE=%s\nMIGRATOR_IMAGE=%s\nWEB_IMAGE=%s\n' "$API_IMAGE" "$MIGRATOR_IMAGE" "$WEB_IMAGE" \
  | remote 'cd /opt/cinema && { [ ! -f images.env ] || cp images.env images.previous.env; } && cat > images.env'

remote bash -s <<'REMOTE'
set -euo pipefail
cd /opt/cinema
dc() { docker compose --env-file .env --env-file images.env "$@"; }
dc --profile migrate pull --quiet
dc run --rm migrator </dev/null
dc up -d --wait --remove-orphans
docker image prune -f >/dev/null
REMOTE
```

**Las cuatro reglas del despliegue**

1. **Se construye una vez.** Producción recibe exactamente la imagen que pasó por staging, identificada por *digest*, no por etiqueta.
2. **Migrar antes de desplegar, y con otro usuario.** El contenedor `migrator` usa `cinema_owner`; la API usa `cinema_app`, que no puede crear ni borrar tablas.

   ```sql
   -- deploy/prod/roles.sql — una sola vez, con el superusuario. Las contraseñas se generan, no se escriben aquí
   CREATE ROLE cinema_owner LOGIN PASSWORD :'owner_password';   -- migraciones: crea y altera tablas
   CREATE ROLE cinema_app   LOGIN PASSWORD :'app_password';     -- la API: solo lee y escribe datos
   CREATE DATABASE cinema OWNER cinema_owner;
   CREATE DATABASE keycloak;
   \connect cinema
   ALTER DEFAULT PRIVILEGES FOR ROLE cinema_owner GRANT USAGE ON SCHEMAS TO cinema_app;
   ALTER DEFAULT PRIVILEGES FOR ROLE cinema_owner GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO cinema_app;
   ALTER DEFAULT PRIVILEGES FOR ROLE cinema_owner GRANT USAGE, SELECT ON SEQUENCES TO cinema_app;
   -- En la migración de cada módulo: REVOKE UPDATE, DELETE ON <modulo>.audit_log FROM cinema_app;  (auditoría inalterable)
   ```
3. **Toda migración es compatible con la versión anterior de la API** (*expandir → migrar datos → contraer*). Renombrar una columna son tres PR: añadir la nueva y escribir en ambas, pasar las lecturas, borrar la vieja. Así volver atrás es solo volver a la imagen anterior.
4. **Volver atrás tarda un minuto:** `cp images.previous.env images.env && docker compose --env-file .env --env-file images.env up -d --wait`. **No** se deshacen migraciones en producción; se corrige hacia delante. Practícalo una vez en staging antes de necesitarlo.

**Preparación, una sola vez**

| Dónde | Qué |
|---|---|
| GitHub → Environments → `staging` | Secreto `DEPLOY_SSH_KEY`; variables `DEPLOY_TARGET` (`deploy@host`), `DEPLOY_KNOWN_HOSTS` (salida de `ssh-keyscan`, **contrastada** con la consola del proveedor) y `BASE_URL` |
| VPS | Usuario `deploy` sin contraseña, carpeta `/opt/cinema`, archivos `.env` y `*.env` con permisos `600`, y `docker login ghcr.io` con un token de solo lectura si las imágenes son privadas |
| `production` | Igual, más *required reviewers*: gratis en repos públicos; en privados depende del plan ⚠️ |

### 3.6 Versionado

- **Imágenes:** por SHA del commit. **Hitos:** `gh release create v0.1.0 --generate-notes` al cerrar cada uno (`v0.x` hasta la primera venta real, que es la `v1.0.0`).
- **API:** `/api/v1`. Los cambios aditivos no suben de versión; los que rompen, sí. `oasdiff breaking` en el PR lo comprueba cuando el frontend esté desplegado.

---

## 4. Dónde alojarlo

> Todos los precios son **órdenes de magnitud de memoria** ⚠️. Consulta la página de cada proveedor antes de contratar.

### 4.1 Lo que condiciona la elección

Este sistema tiene tres rasgos que descartan muchas opciones "gratis":

1. **La API no puede dormirse.** La expiración de bloqueos y el outbox corren dentro de ella, y el mapa en vivo mantiene conexiones abiertas. Si la plataforma apaga el contenedor sin tráfico, los correos y las confirmaciones se retrasan hasta la siguiente visita.
2. **Keycloak necesita memoria** (cuenta con 512 MB–1 GB). No cabe en casi ningún plan gratuito.
3. **La base de datos guarda dinero y boletos.** En producción real hace falta recuperación a un instante concreto (PITR), no solo una copia diaria.

### 4.2 Opciones

| Opción | Coste mensual ⚠️ | A favor | En contra | Para qué |
|---|---|---|---|---|
| **VPS (2 vCPU, 4 GB) + docker compose + Caddy** | 5–12 € | Todo en un sitio, precio fijo, Keycloak incluido, igual que en local | Parches y copias a tu cargo. Un solo punto de fallo | ✅ **Portafolio y staging** |
| VPS + **Dokploy** o **Coolify** | Igual | Panel, TLS y copias programadas | Otra aplicación que proteger y actualizar; pide más memoria | Si prefieres un panel a la terminal |
| **Azure Container Apps + PostgreSQL Flexible Server** | 50–120 € | Escala, *jobs* para migrar, identidades administradas, PITR | Coste mínimo aunque no haya ventas (réplica siempre encendida) | ✅ **Producción real** con .NET |
| AWS ECS Fargate + RDS | 60–140 € | Muy demandado en ofertas de empleo | Más piezas: ALB, VPC, IAM | Si tu objetivo laboral es AWS |
| AWS App Runner | — | — | Comprueba si sigue admitiendo clientes nuevos antes de planteártelo | No |
| Fly.io, Railway, Render | 15–40 € | Despliegue muy rápido | Keycloak y Postgres suman; los planes gratuitos se duermen | Demo corta |
| Kubernetes gestionado | 100 € o más | Estándar del sector | Mantenerlo ocupa más tiempo que la aplicación | 🔴 No. Si quieres aprenderlo, hazlo aparte con `kind` |

**Postgres gestionado**, si separas la base de datos del VPS: **Neon** (ramas por PR, plan gratuito; revisa la suspensión por inactividad), **Supabase** (trae su propia autenticación, que aquí sobra), **Azure Flexible Server** o **RDS**. Comprueba que ofrece la versión 18 y las extensiones `btree_gist`, `pg_trgm`, `citext` y `unaccent`.

**Frontend en Cloudflare Pages o similar:** gratis y rápido, pero la API pasa a otro origen y obliga a configurar CORS. Servirlo desde el mismo Caddy lo evita (§4.3).

### 4.3 Recomendación: VPS con compose

```yaml
# deploy/prod/compose.yaml — se copia al VPS en /opt/cinema. Los secretos viven allí, en .env (chmod 600)
name: cinema
x-logs: &logs
  logging: { driver: json-file, options: { max-size: 10m, max-file: "5" } }
services:
  web:                                              # Caddy: TLS, archivos estáticos de las tres apps y proxy hacia la API
    <<: *logs
    image: ${WEB_IMAGE:?}
    restart: unless-stopped
    ports: ["80:80", "443:443", "443:443/udp"]
    environment: { DOMAIN: "${DOMAIN:?}" }
    volumes: ["./Caddyfile:/etc/caddy/Caddyfile:ro", "caddy_data:/data"]

  api:
    <<: *logs
    image: ${API_IMAGE:?}
    restart: unless-stopped
    read_only: true
    tmpfs: [/tmp]
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    mem_limit: 512m
    env_file: [api.env]                             # conexión con el usuario cinema_app (solo DML), claves de pago, HMAC…
    depends_on:
      postgres: { condition: service_healthy }

  migrator:
    profiles: [migrate]
    image: ${MIGRATOR_IMAGE:?}
    env_file: [migrator.env]                        # conexión con el usuario cinema_owner (DDL)
    depends_on:
      postgres: { condition: service_healthy }

  keycloak:
    <<: *logs
    image: keycloak/keycloak:26.8.4
    restart: unless-stopped
    command: ["start", "--proxy-headers=xforwarded", "--http-enabled=true"]
    mem_limit: 1g
    ports: ["127.0.0.1:8081:8080"]                  # consola de administración, solo por túnel SSH
    env_file: [keycloak.env]                        # KC_DB_*, KC_HOSTNAME=https://auth.…, KC_HOSTNAME_ADMIN=http://localhost:8081
    depends_on:
      postgres: { condition: service_healthy }

  postgres:
    <<: *logs
    image: postgres:18.7-alpine
    restart: unless-stopped                         # sin "ports": la base de datos no se expone a Internet
    env_file: [postgres.env]
    volumes: ["postgres_data:/var/lib/postgresql"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \"$$POSTGRES_USER\""]
      interval: 10s
      timeout: 3s
      retries: 10

volumes:
  postgres_data:
  caddy_data:
```

```text
# deploy/prod/Caddyfile — TLS automático y HTTP/2. Un dominio por aplicación (05 §1) y la API en el mismo origen: sin CORS
# comun <cámara>
(comun) {
	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
		X-Content-Type-Options nosniff
		Referrer-Policy strict-origin-when-cross-origin
		Permissions-Policy "camera={args[0]}, geolocation=(), microphone=()"
		-Server
	}
}

# app <carpeta> <cámara> <script-src>
(app) {
	import comun {args[1]}
	# Solo la página que recupera la sesión en segundo plano puede ir dentro de un iframe, y únicamente en el propio sitio (05 §6.5)
	@silencioso path /silent-callback.html
	@resto not path /silent-callback.html
	header @silencioso Content-Security-Policy "default-src 'self'; script-src {args[2]}; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self' https://auth.{$DOMAIN}; frame-src 'self' https://auth.{$DOMAIN}; frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'"
	header @resto Content-Security-Policy "default-src 'self'; script-src {args[2]}; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self' https://auth.{$DOMAIN}; frame-src 'self' https://auth.{$DOMAIN}; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'"

	# Tiempo real (SignalR). Caddy detecta el cambio a WebSocket sin configurar nada
	@hubs path /hubs/*
	handle @hubs {
		reverse_proxy api:8080
	}
	@api path /api/* /health/live
	handle @api {
		encode zstd gzip
		reverse_proxy api:8080
	}
	handle {
		encode zstd gzip
		root * /srv/{args[0]}
		try_files {path} /index.html
		file_server
	}
}

{$DOMAIN} {
	import app web () "'self'"
}

admin.{$DOMAIN} {
	import app backoffice () "'self'"
}

puerta.{$DOMAIN} {
	import app door (self) "'self' 'wasm-unsafe-eval'"
}

auth.{$DOMAIN} {
	import comun ()
	@interno path /admin* /metrics* /health*
	respond @interno 403
	reverse_proxy keycloak:8080
}
```

La consola de administración de Keycloak queda cerrada a Internet. Para entrar: `ssh -L 8081:localhost:8081 deploy@host` y abre `http://localhost:8081/admin`.

**Mínimos del servidor**

- Acceso SSH solo con clave; cortafuegos con 22, 80 y 443; actualizaciones de seguridad automáticas (`unattended-upgrades`). Ojo: **los puertos que publica Docker se saltan `ufw`**; por eso Postgres no publica ninguno y Keycloak solo lo hace en `127.0.0.1`.
- **Copias:** `pg_dump -Fc` nocturno de `cinema` y `keycloak`, cifrado y subido a otro proveedor (R2, B2), con 14 días de retención.
- **Una copia sin restaurar no es una copia.** Restaura en local una vez por trimestre y apunta cuánto tardas.
- Con ventas reales, `pg_dump` se queda corto: puedes perder hasta un día. Es el momento de pasar a Postgres gestionado con PITR (o `pgBackRest`).

### 4.4 Conexiones largas: lo que pide SignalR

Cada persona mirando un mapa mantiene un WebSocket abierto varios minutos. Las trampas están en el camino, no en el código:

| Punto | Riesgo | Qué hacer |
|---|---|---|
| **Proxy** | El cambio a WebSocket no pasa | Caddy lo hace solo ✅. En nginx hay que añadir las cabeceras `Upgrade` y `Connection` |
| **Tiempo de espera por inactividad** | El balanceador corta conexiones calladas. Valores habituales ⚠️: ALB de AWS 60 s, Cloudflare unos 100 s | SignalR envía un latido cada 15 s (`KeepAliveInterval`). Con eso basta |
| **Duración máxima** | Algunas plataformas cortan aunque haya latidos: Azure Container Apps, a los 240 s ⚠️ | Aceptarlo: el cliente vuelve solo y recarga el mapa (05 §3.6). Nada puede depender de que la conexión dure |
| **Token en la URL** | El `access_token` del hub del backoffice acaba en los registros del proxy y de ASP.NET Core | Filtrarlo en los dos sitios (debajo) |
| **Despliegues** | Apagar la API con conexiones abiertas | Nada especial: medido con 50 conexiones, se detiene en 27 ms ✅ |
| **Reconexión en masa** | Tras un despliegue, todos vuelven a la vez y piden el mapa completo | Espera con margen aleatorio en el cliente ✅ y mapa con `ETag` |
| **Java detrás de Caddy** | Spring rechaza el WebSocket con `403` | `server.forward-headers-strategy: native` ✅ (04 §5.8) |

Si activas el registro de accesos de Caddy, quita el token de la URL ✅:

```caddyfile
log {
	format filter {
		request>uri query {
			delete access_token
		}
	}
}
```

En la API, `"Microsoft.AspNetCore.Hosting.Diagnostics": "Warning"`: con el nivel de fábrica escribe la URL completa de cada petición (03 §4.5.7).

Si algo de esto falla, la compra sigue funcionando con la consulta periódica. Por eso el orden es: primero consulta periódica (H4), después SignalR.

### 4.5 Infraestructura como código

| Fase | Qué usar |
|---|---|
| Portafolio | **Nada más que `deploy/prod/`** y una página en `docs/runbooks/servidor.md` con los pasos para recrear el VPS. Con un servidor, Terraform cuesta más de lo que ahorra |
| Producción en la nube | **OpenTofu** (MPL-2.0, compatible con Terraform): sirve para cualquier proveedor y es lo que más se pide. Bicep solo si vas a quedarte en Azure; Pulumi si quieres escribirlo en C# |

### 4.6 Cuándo pasar del VPS a la nube gestionada

Cuando se cumpla **una**: hay dinero real de clientes, una caída de una hora cuesta más que el hosting de un mes, o necesitas más de una réplica. Lo que cambia es dónde corren las imágenes, no las imágenes. Con la segunda réplica entran el *backplane* de SignalR (§2.3) y las claves de Data Protection compartidas. No hacen falta sesiones afines, porque SignalR va solo por WebSocket.

---

## 5. Observabilidad

### 5.1 Qué se emite

Todo por **OTLP**; el destino es configuración. En local, Aspire Dashboard. En staging/producción, Grafana Cloud.

| Señal | Contenido | Regla |
|---|---|---|
| **Trazas** | ASP.NET Core, HttpClient, Npgsql y un *span* por comando del dispatcher | El outbox guarda el `traceparent`: así la traza une la compra, el webhook y el correo |
| **Métricas** | Las del runtime más las de negocio (§5.2) | **Nunca** un `bookingId` o `seatId` como etiqueta: disparan el número de series. `cinema_id` sí |
| **Logs** | Serilog en JSON, con `TraceId`, `BookingId` y `UserId` como propiedades | Sin correos, teléfonos, tokens, QR ni cuerpos de peticiones (SEC-002) |

### 5.2 Métricas de negocio

Un `Meter` llamado `Cinema.Bookings`, `Cinema.Payments`, etc. por módulo:

| Métrica | Tipo | Para qué sirve |
|---|---|---|
| `cinema.holds.created` · `cinema.holds.conflicts` | Contador | Demanda real y butacas disputadas |
| `cinema.holds.expired` | Contador | Abandono. Si sube de golpe, suele ser la pasarela, no el cliente |
| `cinema.bookings.confirmed` | Contador | **Conversión** = confirmadas / bloqueos creados |
| `cinema.payments.finished{result,provider}` | Contador | Tasa de aprobación por proveedor |
| `cinema.payments.late` | Contador | Pagos llegados con el bloqueo vencido (RN-RES-019) |
| `cinema.refunds.failed` | Contador | Dinero que se debe. Objetivo: 0 pendientes |
| `cinema.webhooks.rejected{reason}` | Contador | Firma inválida: configuración rota o ataque |
| `cinema.outbox.oldest_seconds` | Medidor | La mejor señal única de que algo se atascó |
| `cinema.hold.duration` | Histograma | Latencia de la operación más delicada |
| `signalr.server.active_connections` | Sube y baja, **de serie** | Conexiones abiertas a los hubs. Si crece y no baja de noche, hay una fuga. Basta con añadir el *meter* `Microsoft.AspNetCore.Http.Connections` a OpenTelemetry |
| **`cinema.integrity.violations`** | Medidor | Filas que devuelve `load/verify.sql`, ejecutada cada hora. **Siempre 0** |

Compilado con .NET 10 ✅:

```csharp
using System.Diagnostics.Metrics;

public sealed class BookingMetrics
{
    public Counter<long> HoldsCreated { get; }
    public Counter<long> HoldConflicts { get; }

    public BookingMetrics(IMeterFactory factory)
    {
        var meter = factory.Create("Cinema.Bookings");          // el host libera el Meter
        HoldsCreated = meter.CreateCounter<long>("cinema.holds.created", "{hold}");
        HoldConflicts = meter.CreateCounter<long>("cinema.holds.conflicts", "{hold}");
    }
}
```

**Excluye `/hubs/*` de la telemetría HTTP general.** Una petición de 10 minutos dispara el p95 y deja una traza interminable. En .NET, `.DisableHttpMetrics()` en cada hub (compilado ✅) y un filtro en la instrumentación de trazas, que además evita guardar el token de la URL.

### 5.3 Objetivos de servicio (SLO)

Pocos y sobre lo que nota el cliente. Son un punto de partida; ajústalos con un mes de datos.

| Recorrido | Objetivo (30 días) |
|---|---|
| Bloquear butacas (`HoldSeats`) | 99,5 % de respuestas sin 5xx y p95 < 800 ms |
| Cartelera, mapa y disponibilidad (sin contar los hubs) | 99,5 % sin 5xx y p95 < 300 ms |
| De webhook recibido a reserva confirmada | 99 % en menos de 30 s |
| De confirmada a correo enviado | 95 % en menos de 60 s (01) |
| **Doble venta** | **0. No es un objetivo con margen: un solo caso es una incidencia** |

### 5.4 Alertas

Si una alerta no te haría levantarte de la mesa, es un panel. Empieza con cinco:

| Alerta | Condición | Qué hacer primero |
|---|---|---|
| 🔴 Integridad | `cinema.integrity.violations > 0` | Cerrar la venta de esa función |
| 🔴 Outbox atascado | Mensaje más antiguo > 5 min | Mirar el último error del procesador |
| 🔴 Confirmaciones paradas | Hay bloqueos, pero 0 confirmaciones en 30 min en horario de venta | Estado de la pasarela y de los webhooks |
| 🟠 Errores | 5xx > 2 % durante 10 min | ¿Hubo un despliegue? Volver atrás |
| 🟠 Reembolso fallido | Cualquiera sin resolver > 24 h | Revisión manual (RN-PAY) |

Más una comprobación externa gratuita (Uptime Kuma en otra máquina, o un servicio) sobre `GET /api/v1/movies?pageSize=1`, que atraviesa el proxy, la API y la base de datos: si el servidor entero cae, las alertas internas caen con él.

Cada alerta 🔴 enlaza a una página en `docs/runbooks/`. Escríbela al crear la alerta, no durante la incidencia.

---

## 6. Seguridad

### 6.1 Amenazas del flujo de compra (STRIDE)

| | Amenaza concreta | Defensa | Regla |
|---|---|---|---|
| **S** Suplantación | Webhook falso que dice "pagado" | Firma HMAC y, además, consulta al proveedor antes de confirmar | RN-PAY-005/006 |
| **S** | QR inventado o copiado | Token firmado y un solo uso en puerta | RN-TKT-002/003 |
| **T** Manipulación | El cliente envía el precio o cambia el importe | El precio sale de la cotización guardada en el servidor | RN-PAY-001 |
| **T** | Comprar la butaca bloqueada por otro | Clave primaria en BD y comprobación de titular al confirmar | RN-RES-002 |
| **R** Repudio | "Yo no cancelé esa función" | `audit_log` que la aplicación no puede modificar ni borrar (§3.5) | RN-USR-008 |
| **I** Fuga de información | Ver la reserva de otro cambiando el id (IDOR) | Comprobar el titular en cada consulta y responder `404`, no `403` | RN-USR-003 |
| **I** | Datos personales en logs o en el QR | Lista de campos prohibidos y una prueba que lo comprueba | SEC-002 |
| **D** Denegación | Un bot bloquea toda la sala cada 8 minutos | Límites por cliente, un bloqueo por función, reto antibots (§6.5) | RN-RES-008/009 |
| **D** | Alguien abre miles de conexiones a los hubs y agota el servidor | Tope de conexiones por IP (§6.5), 5 funciones por conexión y mensajes de 4 KB | — |
| **S** | Avisos falsos: un cliente publica "butaca libre" para los demás | En SignalR el cliente solo puede llamar a los métodos del hub. **En STOMP hay que prohibirlo a mano** (04 §5.8) | — |
| **E** Escalada | Un gerente cancela funciones de otro complejo | Alcance por complejo en la autorización, no solo en la interfaz | RN-USR-006/007 |

Las cuatro que hay que probar siempre: **webhook falso, precio manipulado, reserva ajena y alcance de otro complejo**. Cada una es una prueba de integración con nombre propio.

### 6.2 Nivel de exigencia

**OWASP ASVS nivel 1 completo** antes de publicar la demo, y **nivel 2** en autenticación, control de acceso, lógica de negocio y API antes de cobrar de verdad. No lo leas entero: copia los capítulos que aplican a un *issue* por módulo y márcalos.

### 6.3 Secretos

| Entorno | Dónde viven | Nunca |
|---|---|---|
| Local | `.env` para compose y `dotnet user-secrets` para la API | En `appsettings.*.json` (SEC-003) |
| CI/CD | GitHub Environments, uno por entorno | Secretos de producción visibles para un PR |
| VPS | Archivos `*.env` con permisos `600`, uno por servicio | Un único `.env` con todo: así Caddy no ve la clave de pagos |
| Nube | Key Vault o Secrets Manager con identidad administrada | Claves de larga duración: usa OIDC desde GitHub |

**Inventario mínimo:** contraseñas de `cinema_owner` y `cinema_app`, administrador de Keycloak, clave de API y secreto de webhook de la pasarela, credencial SMTP y **claves HMAC de los boletos y del `X-Booking-Token`** (distintas entre sí). Para poder rotar la de los boletos sin invalidar los boletos vendidos, el token debe decir con qué clave se firmó; el prefijo `t1.` de ADR-015 puede cumplir ese papel. Guarda copia en un gestor de contraseñas: perderla invalida todos los QR emitidos.

### 6.4 Cabeceras, CORS y sesión

- **Cabeceras y CSP:** las pone Caddy (§4.3), siguiendo 05 §6.5. Estrena la CSP como `Content-Security-Policy-Report-Only` y pásala a obligatoria cuando no haya avisos. Permite pósters de cualquier `https:`; ciérrala cuando los sirvas desde tu dominio.
- **CORS:** la API se sirve en el mismo origen que cada aplicación, así que en producción **no hace falta abrirlo**. En local, solo los puertos de las tres apps. Nunca `*` con credenciales.
- **`UseForwardedHeaders`** con la red del proxy como única de confianza. Sin esto, la API ve siempre la IP de Caddy, y **los límites por IP se comparten entre todos los clientes**.
- **Tokens:** en memoria, como decide 05. *Access token* de 5–10 minutos y *refresh* con rotación.
- **Hub público sin autenticación:** el mapa es público, y eso obliga a que el aviso diga solo "disponible / no disponible". Quién tiene la butaca y si está bloqueada o vendida se queda en el servidor.
- **Hub del backoffice con JWT:** un WebSocket del navegador no puede enviar `Authorization`, así que el token va en la URL. La API solo lo acepta bajo `/hubs`, y la conexión se cierra cuando caduca (03 §4.5.7).

### 6.5 Límites de peticiones y antibots

Los valores parten de 03 §4.9. Lo que cambia es lo que se cuenta **por IP**, que aquí es más holgado.

| Operación | Límite inicial | Por |
|---|---|---|
| `POST /bookings` | 10 por minuto · invitados: 60 por minuto | Usuario · IP |
| `checkout` | 5 por minuto | Reserva |
| `lookup` y `cancellation-link` | 5 cada 15 minutos | IP. Evita adivinar códigos |
| Lecturas públicas | 120 por minuto · invitados: el límite general | Usuario · IP |
| Hubs (`/hubs/*`) | 50 conexiones **abiertas a la vez** entre los tres | IP |
| Toda la API | 600 por minuto | IP |
| Webhooks | 300 por minuto y 64 KB por petición | Proveedor |
| Inicio de sesión | Lo gestiona Keycloak | Cuenta |

**Por qué más holgado por IP.** Un invitado no tiene identidad hasta su primer bloqueo, así que solo queda su IP. Pero el Wi-Fi del cine y muchas redes móviles comparten una IP entre cientos de personas, y la consulta periódica (una cada 15 s) agota 120 peticiones por minuto con solo 30 espectadores. Por lo mismo el tope es de 50 conexiones en vivo: con 5, el sexto cliente del vestíbulo se quedaría sin mapa en vivo.

Compilado y probado con .NET 10 ✅: la 11.ª petición de un usuario recibe `429` y otro usuario pasa; un invitado llega a 60; de 52 conexiones de SignalR se aceptan 50, y al cerrar una se libera la plaza; en `Production` los límites no se pueden apagar.

```csharp
using System.Security.Claims;
using System.Threading.RateLimiting;

public static class RateLimits
{
    public const string HoldSeats = "hold-seats";
    public const string Hubs = "hubs";

    public static IServiceCollection AddCinemaRateLimits(this IServiceCollection services, IHostEnvironment env, IConfiguration cfg)
    {
        // Solo se puede apagar fuera de producción (prueba de carga)
        var enabled = env.IsProduction() || cfg.GetValue("RateLimiting:Enabled", true);

        return services.AddRateLimiter(o =>
        {
            o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            o.OnRejected = (ctx, _) =>
            {
                if (ctx.Lease.TryGetMetadata(MetadataName.RetryAfter, out var wait))
                    ctx.HttpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling(wait.TotalSeconds)).ToString();
                return ValueTask.CompletedTask;
            };

            // Red de seguridad por IP, holgada: el Wi-Fi del cine es UNA sola IP para mucha gente
            o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(http => PerMinute(enabled, "ip:" + Ip(http), 600));
            // Bloquear butacas: 10 por minuto por usuario. Un invitado aún no tiene identidad: 60 por minuto por IP
            o.AddPolicy(HoldSeats, http => http.User.FindFirstValue("sub") is { } user
                ? PerMinute(enabled, "hold:user:" + user, 10)
                : PerMinute(enabled, "hold:ip:" + Ip(http), 60));
            // Conexiones ABIERTAS a la vez por IP, sumando los tres hubs. La plaza se libera al cerrarse
            o.AddPolicy(Hubs, http => enabled
                ? RateLimitPartition.GetConcurrencyLimiter("hub:" + Ip(http), _ => new() { PermitLimit = 50, QueueLimit = 0 })
                : RateLimitPartition.GetNoLimiter("apagado"));
        });
    }

    private static string Ip(HttpContext http) => http.Connection.RemoteIpAddress?.ToString() ?? "desconocida";

    private static RateLimitPartition<string> PerMinute(bool enabled, string key, int permits) => enabled
        ? RateLimitPartition.GetFixedWindowLimiter(key, _ => new() { PermitLimit = permits, Window = TimeSpan.FromMinutes(1) })
        : RateLimitPartition.GetNoLimiter("apagado");
}
```

Estos límites frenan errores y abusos torpes, no a alguien decidido que rote direcciones IP. Para eso está la **escalera antibots**, un peldaño cada vez y solo si los datos lo piden: un bloqueo activo por cliente y función (MVP) → límites (MVP) → tope de bloqueos vencidos (RN-RES-009, F2) → **Cloudflare Turnstile** antes de bloquear butacas (F2, gratis ⚠️) → sala de espera virtual (F3, solo para grandes estrenos).

### 6.6 Webhooks

1. Leer el cuerpo **en bruto**, antes de deserializar: cualquier reformateo rompe la firma.
2. Comprobar firma y antigüedad (5 minutos). Si falla: `401`, métrica y ningún detalle en la respuesta.
3. Insertar en el inbox con `ProviderEventId` único. Si ya existe, responder `200` y terminar.
4. Responder `200` en menos de 2 s y procesar después. Si se tarda, la pasarela reintenta y multiplica la carga.
5. Al procesar, **consultar el pago al proveedor** y comparar importe y moneda con la reserva.

```csharp
using System.Security.Cryptography;
using System.Text;

public static class WebhookSignature
{
    private static readonly TimeSpan Tolerance = TimeSpan.FromMinutes(5);

    /// Firma = HMAC-SHA256("{timestamp}.{cuerpo}") en hexadecimal. Adáptalo al formato de tu pasarela, o usa su SDK.
    public static bool IsValid(ReadOnlySpan<byte> rawBody, string timestamp, string signatureHex, string secret, DateTimeOffset now)
    {
        if (!long.TryParse(timestamp, out var unix)) return false;
        if (Math.Abs(now.ToUnixTimeSeconds() - unix) > Tolerance.TotalSeconds) return false;      // evita reenvíos antiguos

        byte[] signed = [.. Encoding.UTF8.GetBytes(timestamp + "."), .. rawBody];
        var expected = HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), signed);

        Span<byte> received = stackalloc byte[HMACSHA256.HashSizeInBytes];
        return signatureHex.Length == received.Length * 2
            && Convert.FromHexString(signatureHex, received, out _, out _) == System.Buffers.OperationStatus.Done
            && CryptographicOperations.FixedTimeEquals(expected, received);                        // comparación en tiempo constante
    }
}
```

Probado con una firma válida y con cuatro inválidas: cuerpo cambiado, 6 minutos de antigüedad, firma corta y firma no hexadecimal ✅. **Si la pasarela trae su propio verificador en el SDK, úsalo**; esto sirve para `FakePaymentGateway` y para proveedores sin SDK.

### 6.7 PCI-DSS

Con **checkout alojado por redirección** corresponde normalmente el **SAQ A**, el cuestionario más corto. Los requisitos sobre scripts de la página de pago cambiaron en 2025 ⚠️: confirma la versión vigente con la pasarela o el banco adquirente. Lo que te mantiene dentro:

- Redirigir a la pasarela, no incrustar un formulario de tarjeta propio.
- No registrar **jamás** número de tarjeta ni CVV. Guarda solo los últimos 4 dígitos y la marca que devuelva la pasarela.
- No aceptar tarjetas por chat ni teléfono, ni apuntarlas en taquilla.

### 6.8 Datos personales

En República Dominicana aplica la **Ley 172-13** ⚠️. Si el cine es real, **que lo revise un abogado**; esto es solo la parte técnica.

| Obligación | Cómo se cumple | Cuándo |
|---|---|---|
| Consentimiento con versión del texto | Tabla `consents` (RN-USR-009) | MVP |
| Pedir lo mínimo | Invitado: solo el correo. Nombre y teléfono, opcionales | MVP |
| Acceso y supresión | Anonimizar la cuenta y conservar los importes (RN-USR-010) | F2. Hasta entonces, un script probado |
| Conservación limitada | Tarea que anonimiza pasados `{DataRetentionYears}` | F2 |
| Encargados del tratamiento | Lista de proveedores (hosting, correo, pagos) en la política de privacidad | Antes de vender |
| Copias de seguridad | Cifradas y con caducidad: un dato borrado también debe desaparecer de ellas | Con la primera copia |

**Los datos de producción nunca se copian a staging ni a tu portátil.**

### 6.9 Antes de abrir al público

- [ ] Las cuatro pruebas de §6.1 en verde.
- [ ] `gitleaks`, Trivy y CodeQL sin hallazgos altos.
- [ ] Un escaneo pasivo de **OWASP ZAP** contra staging, revisado.
- [ ] Consola de Keycloak y Postgres inaccesibles desde fuera, comprobado desde otra red.
- [ ] Usuario administrador inicial de Keycloak sustituido por uno personal con 2FA.
- [ ] Copia restaurada con éxito al menos una vez.
- [ ] `SECURITY.md` con un correo de contacto.

---

## 7. Calidad y pruebas

La estrategia dentro del backend está en 02 §8. Aquí va lo que cruza frontend, backend y plataforma.

### 7.1 Qué probar y dónde

| Nivel | Qué | Herramienta | Cuándo corre | Cuántas |
|---|---|---|---|---|
| Unitarias | Dominio: precios, estados, reglas de butacas | xUnit v3 + Shouldly · Vitest | Cada PR | Muchas |
| Integración | Endpoint → base de datos real | Testcontainers + Respawn | Cada PR | Una feliz y los errores clave por caso de uso |
| Arquitectura | Límites entre módulos | NetArchTest (AT-01 a AT-09 de 03) | Cada PR | 9 |
| Contrato | El OpenAPI y el cliente generado están al día | `git diff` en CI | Cada PR | 2 |
| E2E | Recorridos completos en navegador | Playwright | En `main` y antes de cada hito | **5, no 50** |
| Carga | Doble venta y mapa en vivo | k6 + SQL | Semanal y al tocar `HoldSeats` | 1 |
| Seguridad | Dependencias, secretos, ASVS | §3.3 y §6.9 | Cada PR y semanal | — |

**Mejor inversión por hora:** las de integración. Los fallos más graves de 02 eran de cableado (handlers sin registrar, cambios que no se guardan, SQL inválido) y ninguno se ve con dobles de prueba.

### 7.2 Contrato

- **OpenAPI como fuente de verdad**, versionado en `docs/api/openapi.json`. `orval` genera el cliente; la CI falla si no coincide.
- **Schemathesis** (4.36.4 📦) lanza peticiones derivadas del OpenAPI y detecta errores 500 y respuestas no documentadas. Pruébalo a mano al cerrar H4 y mételo en CI si encuentra cosas.
- **Pact:** 🔴 no. Sirve cuando equipos distintos despliegan por separado; aquí el mismo PR cambia ambos lados.
- **Versión Java:** la misma colección de pruebas HTTP debe pasar contra los dos backends. Escríbela en **Hurl**, no en C#.

### 7.3 Recorridos E2E

| # | Recorrido | Hito |
|---|---|---|
| 1 | Invitado: cartelera → función → 2 butacas → pago aprobado → ve el QR | H5–H6 |
| 2 | Pago rechazado → reintenta con las mismas butacas | H5 |
| 3 | Dos navegadores eligen la misma butaca → el segundo ve el aviso y su mapa se actualiza. Se repite **con `/hubs/*` bloqueado**: debe actualizarse por consulta periódica | H4 |
| 4 | Puerta: escanear un boleto válido y volver a escanearlo → rechazado | H6 |
| 5 | Backoffice: crear función → publicar → aparece en la cartelera | H2–H3 |

Selectores por rol accesible (`getByRole`), sin esperas fijas, y `@axe-core/playwright` en cada pantalla para accesibilidad. La expiración del bloqueo se prueba con un `HoldTtlMinutes` corto en ese entorno, no esperando 8 minutos.

### 7.4 Prueba de carga: 1000 personas, 100 butacas

**Criterios de aceptación de H4**

| Criterio | Umbral |
|---|---|
| Butacas concedidas a dos reservas | **0**, en k6 (`count<=1` por butaca) y en SQL (0 filas) |
| Respuestas distintas de 201, 409 o 429 | 0 |
| Todo 409 trae `code` y `takenSeatIds` | 100 % |
| Misma `Idempotency-Key` desde 20 clientes | 1 sola reserva |
| p95 de `HoldSeats` | < 800 ms (en un *runner* compartido es orientativo) |

```javascript
// load/hold-seats.js
// Escenario: N usuarios (por defecto 1000) compiten a la vez por M butacas (por defecto 100) de UNA función.
// Criterio de aceptación (RN-RES-002): ninguna butaca se concede a dos reservas → umbral por butaca count<=1.
// Ejecutar: k6 run -e BASE_URL=http://localhost:5000 -e SHOWTIME_ID=<uuid> -e SEATS_FILE=./seats.json load/hold-seats.js
// La duración debe ser < {HoldTtlMinutes} (8 min): si un bloqueo vence, re-adquirir la butaca es legítimo (RN-RES-004).
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5000';
const SHOWTIME_ID = __ENV.SHOWTIME_ID || '00000000-0000-0000-0000-000000000001';
const VUS = Number(__ENV.VUS || 1000);
const MAX_SEATS_PER_BOOKING = Number(__ENV.MAX_SEATS || 4);
const TOKEN = __ENV.TOKEN || '';                       // vacío = compra como invitado (RN-USR-001)

// Butacas: archivo JSON ["<seatId>", ...] sacado del mapa de la función; si no existe, ids sintéticos S001..S100.
const SEATS = __ENV.SEATS_FILE
  ? JSON.parse(open(__ENV.SEATS_FILE))
  : Array.from({ length: Number(__ENV.SEAT_COUNT || 100) }, (_, i) => `S${String(i + 1).padStart(3, '0')}`);

// Un umbral por butaca: si dos respuestas 201 conceden la misma butaca, el test FALLA (exit code 99).
const perSeatThresholds = Object.fromEntries(SEATS.map((s) => [`seat_granted{seat:${s}}`, ['count<=1']]));

export const options = {
  scenarios: {
    contention: { executor: 'per-vu-iterations', vus: VUS, iterations: 1, maxDuration: '3m', exec: 'contention' },
    idempotency: { executor: 'per-vu-iterations', vus: 20, iterations: 1, startTime: '0s', maxDuration: '1m', exec: 'idempotency' },
  },
  thresholds: {
    ...perSeatThresholds,
    seat_granted: [`count<=${SEATS.length}`],
    unexpected_status: ['count==0'],                              // 5xx, 400, 422… = error de la API
    'checks{scenario:contention}': ['rate==1'],
    'http_req_duration{name:HoldSeats}': ['p(95)<800'],           // SLO de HoldSeats bajo contención
    idem_original_creations: ['count==1'],                        // misma Idempotency-Key → 1 sola reserva
  },
  summaryTrendStats: ['avg', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

const seatGranted = new Counter('seat_granted');
const unexpected = new Counter('unexpected_status');
const conflicts = new Counter('hold_conflicts');
const idemOriginal = new Counter('idem_original_creations');
const seatsPerBooking = new Trend('seats_per_booking');

http.setResponseCallback(http.expectedStatuses(201, 409, 429));  // 409/429 son respuestas de negocio válidas

const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
  const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
});
const headers = (key) => ({
  'Content-Type': 'application/json',
  'Idempotency-Key': key,
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
});

// 70 % de los usuarios va a la "zona caliente" (centro de la sala): maximiza la contención.
function pickSeats() {
  const n = 1 + Math.floor(Math.random() * MAX_SEATS_PER_BOOKING);
  const hot = Math.random() < 0.7;
  const all = SEATS.slice(0, -1);                                       // la última butaca es del escenario de idempotencia
  const pool = hot ? all.slice(Math.floor(all.length * 0.4), Math.floor(all.length * 0.6)) : all;
  const start = Math.floor(Math.random() * Math.max(1, pool.length - n));
  return pool.slice(start, start + n);                                  // bloque contiguo, como un grupo real
}

export function contention() {
  const seatIds = pickSeats();
  const body = JSON.stringify({ showtimeId: SHOWTIME_ID, seatIds });
  const res = http.post(`${BASE_URL}/api/v1/bookings`, body, { headers: headers(uuid()), tags: { name: 'HoldSeats' } });

  if (res.status === 201) {
    const granted = (res.json('booking.lines') || []).map((l) => l.seatId);
    granted.forEach((s) => seatGranted.add(1, { seat: String(s) }));
    seatsPerBooking.add(granted.length);
  } else if (res.status === 409) {
    conflicts.add(1);
  } else if (res.status !== 429) {
    unexpected.add(1, { status: String(res.status) });
  }
  check(res, {
    'status 201|409|429': (r) => [201, 409, 429].includes(r.status),
    '409 trae código estable y butacas en conflicto': (r) =>
      r.status !== 409 || (r.json('code') === 'Booking.Seat.AlreadyTaken' && (r.json('takenSeatIds') || []).length > 0),
    '201 trae id, líneas y expiración': (r) =>
      r.status !== 201 || (!!r.json('booking.id') && !!r.json('booking.holdExpiresAtUtc') && r.json('booking.lines').length === seatIds.length),
  });
}

// Doble clic / reintento de red: 20 VUs envían la MISMA petición con la MISMA Idempotency-Key (RN-RES-029).
export function setup() {
  return { idemKey: uuid() };                            // setup() corre UNA vez: la clave es común a todos los VUs
}

export function idempotency(data) {
  const body = JSON.stringify({ showtimeId: SHOWTIME_ID, seatIds: [SEATS[SEATS.length - 1]] });
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = http.post(`${BASE_URL}/api/v1/bookings`, body, { headers: headers(data.idemKey), tags: { name: 'HoldSeatsIdem' } });
    if (res.status === 409 && res.json('code') === 'Idempotency.InProgress') { sleep(Number(res.headers['Retry-After'] || 1)); continue; }
    if (res.status === 201 && res.headers['Idempotency-Replayed'] !== 'true') idemOriginal.add(1);
    if (![201, 409].includes(res.status)) unexpected.add(1, { status: String(res.status), scenario: 'idempotency' });
    return;
  }
}

export function teardown() {
  // La verificación DEFINITIVA es SQL (ver workflow load-test): duplicados en bookings.seat_allocations = 0.
  const res = http.get(`${BASE_URL}/api/v1/showtimes/${SHOWTIME_ID}/seat-map`, { tags: { name: 'SeatMap' } });
  check(res, { 'mapa de butacas disponible tras la prueba': (r) => r.status === 200 });
}
```

**Probado, pero no contra tu API** (todavía no existe). Lo ejecuté con k6 2.4.0 frente a un simulador en Node que cumple el contrato de `POST /bookings` de 03 §4.5 ✅:

| Simulador | Resultado de k6 | Butacas duplicadas |
|---|---|---|
| Correcto | Termina bien (código 0): 952 conflictos y 0 respuestas inesperadas | 0 |
| Con un error a propósito (comprueba y luego escribe) | **Falla (código 99)** y nombra cada butaca duplicada | 57, las mismas que contó el simulador |

Es decir: el script **detecta** la doble venta. Los tiempos de respuesta del simulador no dicen nada de tu API.

**`load/verify.sql` es la comprobación que manda.** La consulta que propone 02 (agrupar `seat_allocations`) da siempre 0 por construcción, porque la clave primaria ya impide duplicados ahí. Esta cruza las **reservas** con las asignaciones. En Postgres devolvió 0 filas con datos coherentes y detectó los tres fallos que provoqué ✅:

```sql
-- load/verify.sql — cada fila devuelta es una incoherencia. Lo correcto es 0 filas.
-- 1) La misma butaca en dos reservas activas (mira las reservas, no la tabla protegida por la clave primaria)
SELECT 'butaca en dos reservas', b.showtime_id, l.seat_id, count(*)
  FROM bookings.bookings b JOIN bookings.booking_lines l ON l.booking_id = b.id
 WHERE b.status = 'Confirmed' OR (b.status IN ('Held', 'PaymentPending') AND b.hold_expires_at_utc > now())
 GROUP BY b.showtime_id, l.seat_id HAVING count(*) > 1
UNION ALL
-- 2) Reserva activa cuya butaca no está asignada, o está asignada a otra reserva
SELECT 'reserva sin su asignación', b.showtime_id, l.seat_id, 1
  FROM bookings.bookings b JOIN bookings.booking_lines l ON l.booking_id = b.id
  LEFT JOIN bookings.seat_allocations a ON a.showtime_id = b.showtime_id AND a.seat_id = l.seat_id
 WHERE (b.status = 'Confirmed' OR (b.status IN ('Held', 'PaymentPending') AND b.hold_expires_at_utc > now()))
   AND a.booking_id IS DISTINCT FROM b.id
UNION ALL
-- 3) Asignación que apunta a una reserva inexistente (butaca perdida)
SELECT 'asignación huérfana', a.showtime_id, a.seat_id, 1
  FROM bookings.seat_allocations a LEFT JOIN bookings.bookings b ON b.id = a.booking_id
 WHERE a.status IN ('Held', 'Sold') AND b.id IS NULL;
```

```yaml
# .github/workflows/load-test.yml — prueba de doble venta. Obligatoria para cerrar H4 y antes de tocar HoldSeats.
name: load-test
on:
  workflow_dispatch:
    inputs:
      vus:
        description: Usuarios simultáneos
        default: "1000"
  schedule:
    - cron: "43 4 * * 0"

permissions:
  contents: read

jobs:
  double-sale:
    runs-on: ubuntu-24.04
    timeout-minutes: 25
    env:
      COMPOSE_FILE: compose.yaml:load/compose.load.yaml
      VUS: ${{ inputs.vus || '1000' }}
      SHOWTIME_ID: 00000000-0000-7000-8000-000000000001     # función de 100 butacas creada por el seed
    steps:
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
      - run: cp .env.example .env
      - run: docker compose up -d --build --wait postgres keycloak
      - run: docker compose run --rm migrator
      - run: docker compose up -d --build api
      - run: curl --retry 40 --retry-delay 2 --retry-all-errors -fsS http://localhost:5000/health/ready
      - name: Función semilla de 100 butacas estándar y lista de identificadores
        run: |
          docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < load/seed.sql
          curl -fsS "http://localhost:5000/api/v1/showtimes/$SHOWTIME_ID/seat-map" | jq '[.seats[].seatId]' > load/seats.json
          test "$(jq length load/seats.json)" -eq 100
      - name: k6
        run: >
          docker run --rm --network host -v "$PWD/load:/load:ro" grafana/k6:2.4.0 run --no-usage-report
          -e BASE_URL=http://localhost:5000 -e SEATS_FILE=/load/seats.json
          -e SHOWTIME_ID="$SHOWTIME_ID" -e VUS="$VUS" /load/hold-seats.js
      - name: Comprobación definitiva en la base de datos
        if: always()
        run: |
          rows=$(docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -qAt -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
            < load/verify.sql)
          echo "Incoherencias encontradas: ${rows:-ninguna}"
          test -z "$rows"
      - if: failure()
        run: docker compose logs --tail 200 api postgres
```

`load/compose.load.yaml` pone `ASPNETCORE_ENVIRONMENT=LoadTest` y `RateLimiting__Enabled=false`, porque los 1000 usuarios salen de la misma IP. `load/seed.sql` se escribe en H4: crea la función con el identificador fijo del workflow y una sala de 100 butacas **estándar** (las accesibles responderían `422`).

**Mapa en vivo, cuando se añada SignalR.** k6 abre WebSocket, pero no habla el protocolo de SignalR ⚠️. Para esto basta un script corto de Node con `@microsoft/signalr` que abra conexiones mientras corre la prueba de arriba, con los límites apagados:

| Criterio | Umbral |
|---|---|
| Conexiones simultáneas en una función | 500 durante 5 minutos, sin cortes provocados por la API |
| Del *commit* al evento recibido | p95 < 2 s |
| p95 de `HoldSeats` con esas conexiones abiertas | Sigue < 800 ms |
| Conexiones a Postgres | **No crecen** con el número de espectadores: si cada conexión consulta la base, el diseño está mal |
| Reinicio de la API a mitad | Apaga en menos de 5 s y los clientes vuelven solos |
| Consulta periódica de `seat-map` con `If-None-Match` (1000 clientes cada 15 s) | p95 < 300 ms y mayoría de respuestas `304` |

### 7.5 Fallos provocados

No hace falta una herramienta de caos. `FakePaymentGateway` provoca los casos que en producción llegan solos, y cada uno es una prueba de integración:

| Provocar | Resultado esperado |
|---|---|
| El mismo webhook 3 veces | Una confirmación, un correo |
| Webhook "aprobado" antes que "pendiente" | Queda confirmada, sin retroceder |
| Pago con el bloqueo vencido y la butaca libre | Se confirma (RN-RES-019) |
| Pago con el bloqueo vencido y la butaca ya vendida | Reembolso automático del 100 % (E-04) |
| Matar la API entre el *commit* y el envío del correo | El outbox lo envía al volver |
| Pasarela caída 10 minutos | `503` con `Retry-After`; las butacas se liberan solas |
| Correo caído | La compra se confirma igual y el correo sale después |

### 7.6 Datos semilla

- **Un comando** (`task seed`) que crea 2 complejos, 4 salas con distribuciones distintas (incluida una con butacas dobles y accesibles), 12 películas, tarifas y funciones **de hoy a 7 días**, siempre relativas a la fecha actual.
- Idempotente, con identificadores fijos, y pasando por los casos de uso reales, no con `INSERT`. Así la semilla prueba el sistema cada vez que se ejecuta. (La de la prueba de carga sí usa SQL, por rapidez.)
- Usuarios de Keycloak en `realm-cinema.json`, uno por rol, solo para local y staging.
- Bogus solo para volumen, con correos en `example.com`.

---

## 8. Estructura del repositorio y plantillas

### 8.1 Estructura objetivo

Es la de [03 §2.1](03-plan-implementacion-dotnet.md), completada con lo que aporta este documento:

```text
cinema-booking-system/
├── README.md · CLAUDE.md · SECURITY.md
├── compose.yaml · .env.example          # entorno local
├── Taskfile.yml · lefthook.yml
├── .claude/          settings.json · skills/
├── .github/          workflows/{ci,cd,security,load-test}.yml · dependabot.yml · pull_request_template.md
├── backend/          CinemaBookingSystem.slnx · src/ · tests/ · Dockerfile · .config/dotnet-tools.json
├── frontend/         apps/{web,backoffice,door} · packages/ · Dockerfile · .nvmrc     (ver 05)
├── java/             opcional                                                         (ver 04)
├── load/             hold-seats.js · seed.sql · verify.sql · compose.load.yaml
├── deploy/
│   ├── postgres/01-keycloak.sql · keycloak/realm-cinema.json · smoke.hurl
│   └── prod/         compose.yaml · Caddyfile · deploy.sh · roles.sql
└── docs/             adr/ · analisis/ · api/openapi.json · runbooks/
```

**Única diferencia con 03:** el compose local va en la raíz (`compose.yaml`) y no en `deploy/`. Así basta con `docker compose up`, y también lo encuentra solo el soporte de compose de Spring Boot si haces la versión Java.

`global.json`, `Directory.Build.props`, `Directory.Packages.props` y `.editorconfig` están completos en **02 §12.3**; van en `backend/`. Cambia dos cosas: añade `WarningsNotAsErrors` (§3.2) y sustituye `AwesomeAssertions` por `Shouldly` (03 ADR-021) y quita el paquete `SignalR.StackExchangeRedis`: solo hace falta con más de una réplica.

**Añade al `.gitignore`:**

```gitignore
.env.*
!.env.example
*.env
artifacts/
dist/
target/
TestResults/
playwright-report/
test-results/
load/seats.json
.claude/settings.local.json
```

### 8.2 Entorno local: `compose.yaml`

```yaml
# compose.yaml, en la raíz para que baste con `docker compose up`. Antes: cp .env.example .env
name: cinema
services:
  postgres:
    image: postgres:18.7-alpine
    environment:
      POSTGRES_USER: ${POSTGRES_USER:?copia .env.example a .env}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?}
      POSTGRES_DB: ${POSTGRES_DB:?}
    ports: ["127.0.0.1:5432:5432"]                  # solo accesible desde tu máquina
    volumes:
      - postgres_data:/var/lib/postgresql           # ruta nueva desde la versión 18
      - ./deploy/postgres:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \"$$POSTGRES_USER\" -d \"$$POSTGRES_DB\""]
      interval: 5s
      timeout: 3s
      retries: 20

  keycloak:
    image: keycloak/keycloak:26.8.4
    command: ["start-dev", "--import-realm"]
    environment:
      KC_DB: postgres
      KC_DB_URL: jdbc:postgresql://postgres:5432/keycloak
      KC_DB_USERNAME: ${POSTGRES_USER}
      KC_DB_PASSWORD: ${POSTGRES_PASSWORD}
      KC_BOOTSTRAP_ADMIN_USERNAME: ${KEYCLOAK_ADMIN:?}
      KC_BOOTSTRAP_ADMIN_PASSWORD: ${KEYCLOAK_ADMIN_PASSWORD:?}
      KC_HOSTNAME: http://localhost:8080            # mismo emisor (iss) dentro y fuera de Docker
      KC_HOSTNAME_BACKCHANNEL_DYNAMIC: "true"
      KC_HEALTH_ENABLED: "true"
    ports: ["127.0.0.1:8080:8080"]
    volumes: ["./deploy/keycloak:/opt/keycloak/data/import:ro"]      # realm-cinema.json
    depends_on:
      postgres: { condition: service_healthy }
    healthcheck:                                    # la imagen no trae curl
      test: ["CMD-SHELL", "exec 3<>/dev/tcp/127.0.0.1/9000 && printf 'GET /health/ready HTTP/1.1\\r\\nHost: localhost\\r\\nConnection: close\\r\\n\\r\\n' >&3 && grep -q '\"UP\"' <&3"]
      interval: 10s
      timeout: 5s
      retries: 30

  mailpit:
    image: axllent/mailpit:v1.35.1
    ports: ["127.0.0.1:8025:8025", "127.0.0.1:1025:1025"]           # web · SMTP

  dashboard:                                        # trazas, métricas y logs por OTLP; se vacía al reiniciar
    image: mcr.microsoft.com/dotnet/aspire-dashboard:13.6
    environment:
      DOTNET_DASHBOARD_UNSECURED_ALLOW_ANONYMOUS: "true"
    ports: ["127.0.0.1:18888:18888", "127.0.0.1:4317:18889"]        # web · OTLP gRPC

  # --- Solo con: docker compose --profile app up. A diario, ejecuta la API desde el IDE ---
  migrator:
    profiles: [app]
    build: { context: backend, target: migrator }
    environment:
      MIGRATIONS_CONNECTION: Host=postgres;Database=${POSTGRES_DB};Username=${POSTGRES_USER};Password=${POSTGRES_PASSWORD}
    depends_on:
      postgres: { condition: service_healthy }

  api:
    profiles: [app]
    build: { context: backend, target: api }
    environment:
      ASPNETCORE_ENVIRONMENT: Development
      ConnectionStrings__Database: Host=postgres;Database=${POSTGRES_DB};Username=${POSTGRES_USER};Password=${POSTGRES_PASSWORD}
      Auth__Authority: http://localhost:8080/realms/cinema
      Auth__MetadataAddress: http://keycloak:8080/realms/cinema/.well-known/openid-configuration
      Auth__Audience: cinema-api
      Cors__AllowedOrigins__0: http://localhost:5173
      OTEL_SERVICE_NAME: cinema-api
      OTEL_EXPORTER_OTLP_ENDPOINT: http://dashboard:18889
      Smtp__Host: mailpit
      Smtp__Port: "1025"
    ports: ["127.0.0.1:5000:8080"]
    depends_on:
      postgres: { condition: service_healthy }
      keycloak: { condition: service_healthy }

volumes:
  postgres_data:
```

```dotenv
# .env.example — copia a .env (ignorado por git). Solo para desarrollo local.
POSTGRES_USER=cinema
POSTGRES_PASSWORD=solo-local
POSTGRES_DB=cinema
KEYCLOAK_ADMIN=admin
KEYCLOAK_ADMIN_PASSWORD=solo-local
```

`deploy/postgres/01-keycloak.sql` contiene una línea: `CREATE DATABASE keycloak;`. Validado con `docker compose config` ✅; **no lo he levantado**.

### 8.3 Comandos: `Taskfile.yml` y `lefthook.yml`

**Taskfile** en lugar de Makefile: es un solo binario y funciona igual en Windows, donde `make` no viene instalado.

```yaml
# Taskfile.yml — los mismos comandos en Windows, macOS y Linux. Instalar: https://taskfile.dev
version: "3"
dotenv: [".env"]
vars:
  SLN: backend/CinemaBookingSystem.slnx
tasks:
  default: { cmds: ["task --list"], silent: true }

  up:
    desc: Levanta Postgres, Keycloak, Mailpit y el panel de telemetría
    cmds: ["docker compose up -d --wait"]
  down:
    desc: Para el entorno y conserva los datos
    cmds: ["docker compose --profile app down"]
  reset:
    desc: Borra los datos locales y empieza de cero
    prompt: Se borrará la base de datos local. ¿Continuar?
    cmds: ["docker compose --profile app down --volumes", { task: up }, { task: migrate }]

  api:
    desc: Ejecuta la API con recarga automática
    cmds: ["dotnet watch --project backend/src/Api/CinemaBookingSystem.Api"]
  web:
    desc: Ejecuta la web pública
    dir: frontend
    cmds: ["pnpm --filter ./apps/web dev"]

  test:
    desc: Pruebas de backend (necesita Docker en marcha)
    cmds: ["dotnet test {{.SLN}}"]
  check:
    desc: Lo mismo que hará la CI, antes de abrir el PR
    cmds:
      - dotnet format {{.SLN}} --verify-no-changes
      - dotnet build {{.SLN}} -c Release -warnaserror
      - dotnet test {{.SLN}} -c Release --no-build

  migration:
    desc: "Crea una migración: task migration M=Movies N=AddPosterUrl"
    dir: backend
    requires: { vars: [M, N] }
    cmds:
      - >-
        dotnet ef migrations add {{.N}} --context {{.M}}DbContext
        --project src/Modules/{{.M}}/CinemaBookingSystem.Modules.{{.M}}.Infrastructure
        --startup-project src/Api/CinemaBookingSystem.Api
  migrate:
    desc: Aplica las migraciones pendientes en local
    cmds: ["docker compose run --rm --build migrator"]
```

```yaml
# lefthook.yml — activar una vez con: lefthook install
pre-commit:
  parallel: true
  jobs:
    - name: formato C#
      root: backend/
      glob: "*.cs"
      run: dotnet format whitespace CinemaBookingSystem.slnx --include {staged_files}
      stage_fixed: true
    - name: formato frontend
      root: frontend/
      glob: "*.{ts,tsx,css,json}"
      run: pnpm exec prettier --write {staged_files}
      stage_fixed: true
```

### 8.4 `CLAUDE.md`

Corto a propósito: se carga en cada sesión y remite a los documentos en vez de repetirlos.

```markdown
# Cinema Booking System

Venta de entradas de cine: cartelera, butacas numeradas, pago, boleto con QR y control en puerta.
Monolito modular en .NET 10 + PostgreSQL 18 + Keycloak. Frontend en React (monorepo pnpm). Lo mantiene una sola persona.

## Estado
Sprint 0 en curso: ver `docs/analisis/02-auditoria-tecnica-dotnet.md` §10 (pasos E0–E11).
**No empieces módulos nuevos hasta cerrar E0–E9.** Actualiza este bloque al cerrar cada hito.

## Antes de cambiar algo, lee
- Reglas de negocio (`RN-*`): `docs/analisis/01-dominio-y-reglas-de-negocio.md`. Busca la regla por su ID; no leas el archivo entero.
- Endpoints, tablas y códigos de error: `docs/analisis/03-plan-implementacion-dotnet.md` §3 y §4.
- Decisiones: `docs/adr/`. Si vas a contradecir una, dilo antes de escribir código.

## Comandos
- `task up` · `task api` · `task test` · `task check` (lo mismo que la CI) · `task migration M=Movies N=Nombre`
- Una sola prueba: `dotnet test backend/CinemaBookingSystem.slnx --filter "FullyQualifiedName~HoldSeats"`

## Arquitectura
- Módulos en `backend/src/Modules/<Modulo>/`: `Domain` → `Application` → `Infrastructure` (incluye `Endpoints/`) y `Contracts`.
- Un módulo solo puede referenciar `*.Contracts` de otro. Sin FK ni consultas SQL entre esquemas.
- Escritura con EF Core; lectura con Dapper en los *query handlers*.
- Casos de uso con el `IDispatcher` propio. **Nada de MediatR.**
- Entre módulos: interfaz `I<Modulo>Api` si necesitas la respuesta ahora; evento por outbox si reaccionas a algo que ya pasó.

## Reglas que no se rompen
1. **Doble venta:** la impide la PK `(showtime_id, seat_id)` de `bookings.seat_allocations`. No la sustituyas por comprobaciones en código ni por caché.
2. **Dinero:** siempre `Money`, nunca `double` ni `decimal` suelto. El importe sale del servidor, jamás de la petición.
3. **Pagos:** confirma el webhook verificado o la consulta al proveedor, nunca la vuelta del navegador. Todo es idempotente.
4. **Tiempo:** `TimeProvider`, nunca `DateTime.Now/UtcNow`. Se guarda en UTC y se muestra en la hora del cine.
5. **Errores:** `Result<T>` para lo esperable y ProblemDetails con `code` estable. Los `code` son contrato: no se renombran.
6. **Autorización:** cada endpoint la declara. Comprueba también el alcance por complejo y el titular de la reserva.
7. **Logs:** sin correos, teléfonos, tokens, QR ni cuerpos de petición.
8. **Migraciones:** compatibles con la versión anterior de la API. Nunca edites una ya fusionada.
9. **Tiempo real:** SignalR sobre consulta periódica. Los hubs solo suscriben y avisan; las órdenes van por HTTP. Nada puede depender de que la conexión siga abierta.

## Forma de trabajar
- Un encargo = un caso de uso o un hallazgo = un PR pequeño. Título en Conventional Commits: `fix(movies): …`.
- Primero la prueba que falla. Cada regla del MVP lleva `[Trait("RN", "RN-RES-002")]`.
- Toda consulta Dapper y todo endpoint llevan prueba de integración contra Postgres real.
- Si cambia un endpoint: regenera `docs/api/openapi.json` y el cliente (`pnpm --filter ./packages/api-client run generate`).
- No añadas dependencias sin preguntar. Comprueba antes su licencia.
- Código, nombres de API y tablas en inglés; documentación y mensajes al usuario en español.
```

### 8.5 `.claude/`

```json
{
  "permissions": {
    "allow": [
      "Bash(task up)",
      "Bash(task test)",
      "Bash(task check)",
      "Bash(dotnet build:*)",
      "Bash(dotnet test:*)",
      "Bash(dotnet format:*)",
      "Bash(pnpm -r run:*)",
      "Bash(git status)",
      "Bash(git diff:*)",
      "Bash(git log:*)"
    ],
    "ask": [
      "Bash(git push:*)",
      "Bash(dotnet add:*)",
      "Bash(pnpm add:*)",
      "Bash(task reset)"
    ],
    "deny": [
      "Read(./.env)",
      "Read(./deploy/prod/*.env)",
      "Bash(git push --force:*)",
      "Bash(git push -f:*)",
      "Bash(dotnet ef database drop:*)"
    ]
  }
}
```

Denegar la lectura de `.env` es una barrera frente a descuidos, no una garantía: un comando de terminal podría leerlo igual. La protección de verdad es que ahí solo haya credenciales locales.

```markdown
---
name: cerrar-hallazgo
description: Corrige un hallazgo de la auditoría técnica (BUG-, ARQ-, DDD-, SEC-, CFG-, DX-, PERF-) con su prueba de regresión.
---
Hallazgo: $ARGUMENTS

1. Busca el ID en `docs/analisis/02-auditoria-tecnica-dotnet.md` y lee solo ese apartado y los que cite.
2. Comprueba que el fallo sigue existiendo en el código actual. Si ya no, dilo y para.
3. Escribe una prueba que falle por ese motivo y enséñame el fallo.
4. Aplica el cambio mínimo. No arregles otros hallazgos de paso: anótalos.
5. Ejecuta `task check`.
6. Marca el hallazgo como cerrado en el documento, con el número de PR cuando exista.
```

Se usa con `/cerrar-hallazgo BUG-003`. Para el Sprint 0 es el que más partido da, porque el trabajo consiste justo en eso.

### 8.6 PR, README y contribución

```markdown
## Qué cambia y por qué
<!-- Regla o hallazgo: RN-RES-002, BUG-003… -->

## Cómo lo he comprobado
<!-- Prueba añadida, petición .http, captura -->

## Lista
- [ ] `task check` en verde
- [ ] Prueba de integración: caso correcto y al menos un error
- [ ] Autorización declarada y probada (titular y complejo)
- [ ] Migración incluida y compatible con la versión anterior
- [ ] `docs/api/openapi.json` y cliente regenerados, si cambió la API
- [ ] ADR, si se tomó una decisión
```

**README**, en este orden y en una sola pantalla: qué es, con una captura o GIF de la compra · enlace a la demo · cómo arrancarlo en 3 comandos (`cp .env.example .env`, `task up`, `task api`) · tabla de direcciones y usuarios de prueba · diagrama de módulos · enlaces a `docs/`. Para un portafolio es la pieza que más se lee: dedícale una tarde al cerrar H4.

**CONTRIBUTING.md:** no lo escribas mientras trabajes solo. Lo que diría ya está en `CLAUDE.md`, en la plantilla de PR y en la CI.

---

## 9. Hoja de ruta de adopción

Las horas son **estimaciones mías sin datos de velocidad** y cuentan solo el trabajo de herramientas, no el de producto. Parte de Sprint 0 ya está incluida en E1, E8 y E9 de 02.

| Fase (03) | Se añade | Horas | Está hecho cuando… |
|---|---|---:|---|
| **Sprint 0** | `global.json`, CPM y analizadores (E1) · `ci.yml`, `security.yml`, Dependabot y protección de `main` (E8) · `compose.yaml`, `.env.example`, Dockerfile (E9) · Taskfile, lefthook, `CLAUDE.md`, plantilla de PR · primeros ADR | 20–28 | Un PR con una prueba rota **no se puede** fusionar, y el proyecto arranca en una máquina limpia con 3 comandos |
| **A** Cimientos | VPS, `cd.yml` a staging, `migrator`, *smoke test*, copias · OpenAPI versionado y cliente generado | 12–16 | Fusionar en `main` actualiza la demo sin tocar el servidor |
| **B** Programación | Grafana Cloud con trazas y errores · primeros E2E (recorrido 5) | 6–10 | Sabes en qué consulta se va el tiempo sin abrir el código |
| **C** Venta | **`load-test.yml` y `verify.sql`** · métricas de negocio · E2E 2 y 3 · límites y registros de los hubs | 12–16 | 1000 usuarios, 100 butacas, **0 dobles ventas**, tres veces seguidas |
| **D** Operación | Fallos provocados (§7.5) · 5 alertas con su *runbook* · correo real · E2E 1 y 4 | 10–14 | Tiras la pasarela en staging y te enteras por la alerta, no por un cliente |
| **E** Salida | *Sandbox* de la pasarela y después la real · lista de §6.9 · ZAP · restaurar una copia. Si hay ventas reales: Postgres con PITR y OpenTofu | 16–24 | La lista de §6.9 está completa |
| **F2** | Quartz, PDF y *wallet*, Turnstile, flags por complejo, segunda réplica | — | Solo cuando se cumpla la señal de §2.3 |

**Si vas con prisa**, este es el orden de valor. Haz los tres primeros aunque no hagas nada más:

1. `ci.yml` con pruebas de integración.
2. `compose.yaml` que arranque a la primera.
3. Prueba de doble venta.
4. Despliegue automático a staging.
5. `CLAUDE.md`.

**Regla para no sobrecargarte:** como mucho **una herramienta nueva por sprint**, y siempre dentro de una tarea de producto que la necesite. Si dos meses después no ha evitado ningún problema, quítala.

---

## Anexo A · Qué se validó y qué no

### Ejecutado en esta sesión ✅

| Qué | Resultado |
|---|---|
| `docker compose config` sobre el compose **actual** del repo | Falla: `service "seq" refers to undefined volume seq-data` |
| `docker compose config` sobre `compose.yaml`, su variante de carga y el de producción | Válidos |
| `actionlint` 1.7.12 sobre los 4 workflows | Sin errores. Detectó uno en mi primer borrador, ya corregido |
| `check-jsonschema` sobre `dependabot.yml` y `Taskfile.yml` | Válidos |
| `zizmor` 1.33.1, sin conexión | 22 avisos por *actions* sin fijar por SHA y 1 por la instalación global de pnpm (§3.2) |
| Lógica del filtro de cambios, del título del PR y de `ci-ok` | Probada en un repositorio temporal: cambios en docs, backend, `ci.yml`, `main` y base inexistente |
| Script de k6 2.4.0 contra un simulador correcto y otro defectuoso | Pasa y falla cuando debe (§7.4) |
| `load/verify.sql` en PostgreSQL 19 (PGlite, en memoria) | 0 filas con datos coherentes; detecta los 3 fallos provocados |
| `RateLimits.cs`, `Webhook.cs`, `Metrics.cs` con .NET 10 | Compilan sin avisos. Límites, tope de conexiones y firmas, probados |
| Hub de SignalR en Chromium, a través del `Caddyfile` de §4.3 con TLS y CSP | Conecta por `wss://` sin infracciones de la CSP. Avisos, cortes y reinicio de la API, correctos (05 §3.6) |
| Apagado de la API con 50 conexiones de SignalR | 27 ms |
| Filtro de Caddy para el `access_token` | El registro guarda la URL sin el token |
| Ruta de datos de `postgres:18.7-alpine` | Leída en los metadatos de la imagen |
| `Caddyfile` de §4.3 con Caddy v2, dominios locales y páginas de prueba | Configuración válida. La CSP sale como se espera en las tres aplicaciones, y solo `/silent-callback.html` admite `iframe`. No se probó el paso de peticiones a Keycloak |

### Sin validar ⚠️

- **Ningún workflow se ha ejecutado en GitHub.** Pasan el análisis estático, nada más.
- **No se ha construido ninguna imagen ni levantado ningún contenedor.** Los Dockerfile suponen la estructura de E1–E2, que aún no existe.
- `deploy.sh` (solo sintaxis de Bash), `roles.sql`, `smoke.hurl` y `lefthook.yml` no se han probado. Tampoco el acceso a la consola de Keycloak por túnel.
- SignalR a través de un balanceador en la nube, con varias réplicas y con el *backplane*. Los tiempos de espera de §4.4 son de memoria.
- La prueba de carga contra la API real: es el criterio de salida de H4.
- Versiones mayores de las *actions*, precios, planes gratuitos, cobertura de las pasarelas por país y requisitos legales o de PCI.

## Anexo B · Ajustes que este documento pide a los demás

> **Estado: todos aplicados** el 2026-12-21. Se conserva la tabla como registro.

| Documento | Ajuste |
|---|---|
| **02** §12.4 y §12.6 | Usar el Dockerfile, el compose y la CI de aquí |
| **02** §9.5 y §11.3 | SignalR solo por WebSocket: sin sesiones afines, y *backplane* solo con más de una réplica |
| **03** §2.1 | `compose.yaml` en la raíz; `ci.yml` en lugar de `backend-ci.yml` |
| **03** §4.9 | Límites por IP más holgados para invitados: 60 bloqueos por minuto, 600 peticiones por minuto y 50 conexiones en vivo. Motivo: el Wi-Fi del cine es una sola IP (§6.5) |
| **05** | CSP confirmada en Chromium (05 §6.5): `script-src 'self'` basta. Se añadieron `'unsafe-inline'` en estilos y las excepciones de `iframe` para recuperar la sesión |

---

*Fin del documento. Las versiones caducan: al implementar cada pieza, comprueba la vigente.*
