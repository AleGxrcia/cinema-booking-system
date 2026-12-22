# Plan maestro · Cinema Booking System

> **Empieza aquí.** Este documento resume nueve análisis detallados y dice qué hacer, en qué orden y por qué. Fecha: 2026-12-22. El código analizado es el del commit `2b66f77`.
> Cada tema enlaza con su documento. No hace falta leerlos enteros antes de empezar: se consultan cuando toque.

## Índice

1. [El norte](#1-el-norte)
2. [Dónde estás hoy](#2-dónde-estás-hoy)
3. [Las decisiones grandes](#3-las-decisiones-grandes)
4. [Qué le falta al negocio](#4-qué-le-falta-al-negocio)
5. [El camino, de principio a fin](#5-el-camino-de-principio-a-fin)
6. [Java: cuándo y cuánto](#6-java-cuándo-y-cuánto)
7. [Herramientas](#7-herramientas)
8. [Lo que solo tú puedes decidir](#8-lo-que-solo-tú-puedes-decidir)
9. [Riesgos](#9-riesgos)
10. [Tu primera semana](#10-tu-primera-semana)
11. [Mapa de documentos](#11-mapa-de-documentos)
12. [Qué está comprobado y qué no](#12-qué-está-comprobado-y-qué-no)

---

## 1. El norte

**Que una persona compre por internet una entrada para una función real, pague, reciba un QR y entre a la sala.** Sin que dos personas compren la misma butaca, sin cobros que no terminen en un boleto, y con el cine capaz de cancelar una función y devolver el dinero.

Eso es el MVP. Todo lo que no ayude a ese recorrido espera: taquilla, promociones, dulcería, puntos y reportes.

## 2. Dónde estás hoy

El proyecto está entre un 10 y un 15 % del MVP. La arquitectura es buena, pero **hoy no funciona nada de punta a punta**.

| Parte | Estado |
|---|---|
| Módulo Movies | Bien diseñado, pero no ejecuta ningún caso de uso |
| Showtimes, Reservations, Payments, Users | Vacíos: solo `Class1.cs` |
| Endpoints HTTP | Ninguno. Todas las rutas devuelven 404 |
| Pruebas, integración continua, Dockerfile, README | No existen |
| Frontend | No existe |

**Los errores que lo bloquean**, todos comprobados ejecutando el código (detalle en [02 §1.2](analisis/02-auditoria-tecnica-dotnet.md#12-los-12-hallazgos-más-importantes)):

| Qué pasa | Causa | ID |
|---|---|---|
| Ningún comando ni consulta se ejecuta | MediatR busca los *handlers* en el proyecto equivocado, y cuatro consultas no implementan la interfaz | BUG-001, 004 |
| Editar "funciona", pero no guarda nada | Los repositorios cargan los datos con `AsNoTracking()` | BUG-002 |
| Las 8 consultas fallan | SQL escrito para SQL Server contra una base PostgreSQL | BUG-003 |
| Validar un comando lo hace fallar | Conversión de tipos inválida en `ValidationBehavior` | BUG-005 |
| Crear o editar un género falla siempre | Una comparación que EF Core no puede traducir a SQL | BUG-006 |
| La API se queda sin conexiones | Las consultas abren conexiones y no las cierran | BUG-007 |
| No compila en Linux, Docker ni CI | La solución busca `Api` y la carpeta se llama `API` | BUG-014 |

Son errores concretos y localizados. **No hace falta reescribir el proyecto.**

## 3. Las decisiones grandes

| Pregunta | Respuesta | Por qué |
|---|---|---|
| **¿Hay que refactorizar?** | Sí, pero sin tirar nada: un Sprint 0 de unas 122 h | Los errores son locales. El diseño por módulos se conserva |
| **¿Migrar a Java?** | **No como sustituto. Sí como segunda versión para aprender** | Reescribir ahora retrasa el primer flujo que funcione y no arregla nada que el Sprint 0 no arregle antes |
| **¿Spring Boot o Quarkus?** | **Spring Boot 4.2 + Spring Modulith** | Es lo más parecido a lo que ya tienes, trae hechos los límites entre módulos y el envío fiable de eventos, y se pide más en ofertas de empleo |
| **¿Y NestJS?** | No para este proyecto | JavaScript no tiene un tipo decimal nativo para manejar dinero, y perderías lo ya hecho sin aprender Java |
| **¿Backend del producto?** | **.NET 10**, monolito modular | .NET 8 dejó de tener soporte en noviembre de 2026. Microservicios sería demasiado para una persona |
| **¿Frontend?** | **React 19 + TypeScript + Vite**: web de clientes, panel de administración y app de puerta | El cliente de la API se genera desde el contrato, así que sirve igual para .NET y para Java |
| **¿MediatR?** | Se quita. Un *dispatcher* propio de unas 100 líneas | Desde la versión 13 exige licencia comercial o RPL |
| **¿Usuarios y contraseñas?** | **Keycloak** autentica. Los roles y permisos viven en tu base de datos | No guardas contraseñas, y los permisos por complejo se pueden auditar y probar |
| **¿Cómo se evita la doble venta?** | Con la clave primaria `(showtime_id, seat_id)` de PostgreSQL | La base de datos lo impide aunque el código falle |
| **¿Avisos en vivo?** | **SignalR** en .NET: mapa de butacas, resultado del pago y ocupación del cine. En la versión Java, **WebSocket con STOMP** | Es la herramienta propia de .NET para esto y tiene tres usos reales. En Java no existe, y aprender la suya también suma. Si falla, la web sigue consultando cada 15 segundos |
| **¿Para qué país?** | **República Dominicana**: pesos (DOP), hora de Santo Domingo, ITBIS y factura electrónica de la DGII | Decidido el 2026-12-22. Los datos legales están sin validar por un profesional |
| **¿RRHH y nómina?** | **Al terminar, solo el cuadrante de personal** (132 h) y los archivos TXT de pago (38 h). El cálculo de la nómina, no | El cuadrante sale de la programación del cine y enseña algo nuevo. La nómina se compra hecha, cambia con la ley cada año y repite lo que Tarifas ya demuestra |
| **¿Pago?** | En la página de la pasarela. Primero una pasarela simulada; la real, al final | Nunca pasan datos de tarjeta por tu servidor, y no dependes de un tercero para avanzar |

Las 22 decisiones técnicas, con sus alternativas, están en [03 §1.2](analisis/03-plan-implementacion-dotnet.md#12-decisiones). La comparación puntuada de .NET, Spring Boot, Quarkus y NestJS está en [04 §1.3](analisis/04-migracion-java-y-comparativa-stacks.md#13-matriz-de-decisión-ponderada).

> **Matiz sobre Java.** La estrategia de dos versiones gana por poco (4,38 frente a 4,17 de quedarse solo con .NET), y gana **porque quieres aprender Java**. Si ese objetivo cambia, lo mejor es terminar solo en .NET.

## 4. Qué le falta al negocio

Tu división original tenía cinco módulos. Un cine necesita ocho:

| Módulo | Situación | De qué se ocupa |
|---|---|---|
| **Movies** | Corregir | Catálogo, estreno, clasificación por edades |
| **Cinemas** | 🆕 Nuevo | Complejos, salas y mapa de butacas. Sin él no se puede programar una función |
| **Showtimes** | Por hacer | Funciones, sin solapes en la misma sala |
| **Pricing** | 🆕 Nuevo | Tarifas por formato, butaca, tipo de boleto, día y hora |
| **Bookings** | Era Reservations | Butacas de cada función, bloqueo temporal, reserva, boletos y entrada |
| **Payments** | Por hacer | Cobros, avisos de la pasarela y reembolsos |
| **Users** | Por hacer | Perfiles, roles y permisos por complejo |
| **Notifications** | 🆕 Nuevo | Correos de confirmación, cancelación y reembolso |

**Las reglas que no se pueden romper** (de las 180 de [01 §7](analisis/01-dominio-y-reglas-de-negocio.md#7-catálogo-de-reglas-de-negocio)):

1. **Una butaca se vende una sola vez** por función (RN-RES-002).
2. **Dos funciones no se solapan** en una sala, contando publicidad y limpieza (RN-SHW-006).
3. **El bloqueo de butacas dura 8 minutos** y vence solo, sin depender de un proceso programado (RN-RES-004).
4. **No se publica una función sin precio** (RN-SHW-014). Por eso Pricing va antes que la cartelera.
5. **El importe lo calcula el servidor**, nunca el navegador (RN-PAY-001).
6. **Solo la pasarela confirma un pago**, con un aviso firmado o una consulta directa. Volver a la página no prueba nada (RN-PAY-005).
7. **Si el pago llega tarde**, se recuperan las butacas si siguen libres. Si no, se devuelve el dinero automáticamente (RN-RES-019).
8. **Si el cine cancela, devuelve el 100 %**, cargos incluidos (RN-SHW-020).
9. **Cada QR entra una sola vez** (RN-TKT-003). Un reintento por fallo de red no puede rechazar a quien ya pagó.
10. **La función de las 00:30 del sábado pertenece al viernes** en cartelera y reportes (RN-SHW-011).

**Lo que hay que cambiar en Movies:**

- `MovieStatus` mezcla tres cosas. Pasa a `Draft → Published → Archived`, y "Próximamente" y "En cartelera" se calculan.
- "Próximamente" usa el año de producción. Hace falta la **fecha de estreno local**.
- La clasificación por edades es solo la de Estados Unidos y vale `G` (apta para todos) si no se indica. Debe depender del país y ser obligatoria.

## 5. El camino, de principio a fin

**Supuesto:** una persona, 17,5 h por semana, empezando el 4 de enero de 2027. Trabajas por fases y en cada una haces primero el backend y enseguida su pantalla.

| Fase | Qué queda funcionando | Backend | Frontend | Total | Termina hacia |
|---|---|---:|---:|---:|---|
| **Sprint 0** | Lo que ya tienes: guarda, consulta, valida, con pruebas y CI | 122 h | — | 122 h | fin de febrero de 2027 |
| **A · Cimientos** | Usuarios con roles, complejos, salas y editor de butacas | 98 h | 120 h | 218 h | inicios de junio de 2027 |
| **B · Oferta** | Tarifas, programación y cartelera pública | 125 h | 95 h | 220 h | inicios de septiembre de 2027 |
| **C · Venta** | Elegir butacas en un mapa en vivo, pagar (simulado) y recibir el QR | 136 h | 112 h | 248 h | fin de diciembre de 2027 |
| **D · Operación** | Reembolsos, correos, entrada con QR y cancelaciones | 101 h | 86 h | 187 h | mediados de marzo de 2028 |
| **E · Salida** (opcional) | Pasarela en modo de prueba, endurecimiento y demo pública 1.0 | 64 h | 40 h | 104 h | fin de abril de 2028 |
| **Hasta D, el final previsto** | | **582 h** | **413 h** | **995 h** | **unas 62 semanas** |
| **Con la fase E** | | **646 h** | **453 h** | **1.099 h** | **unas 68 semanas** |

- Las fechas incluyen un 9 % de margen. No descuentan vacaciones ni las horas de Java.
- **Son estimaciones sin datos de tu ritmo real.** Apunta tus horas en el Sprint 0 y recalcula al cerrarlo.
- Las fechas de [03 §6](analisis/03-plan-implementacion-dotnet.md#6-roadmap-por-fases-y-sprints) son más tempranas porque cuentan solo el backend. **El orden de los sprints es el mismo.**

### Tres finales posibles

| Final | Qué enseñas | Horas | A 17,5 h/semana |
|---|---|---:|---|
| **Demo** | Compra completa con pago simulado. Complejos, salas y tarifas se cargan con datos de ejemplo, sin panel de administración | ≈ 660 h | ≈ 41 semanas |
| **Portafolio** ⭐ | Todo menos cobrar de verdad: fases 0 a D | ≈ 995 h | ≈ 62 semanas |
| **Con la fase E** | Además, pasarela en modo de prueba y versión 1.0 publicada | ≈ 1.100 h | ≈ 68 semanas |

**El objetivo es portafolio, así que el final previsto es la fase D**, pasando antes por la **Demo**. Haz primero las pantallas de cartelera, butacas y compra, y deja el panel de administración para después. Así tienes algo que enseñar meses antes, y nada de lo que hagas se tira. Con ese orden cambian las fechas de las fases A, B y C de la tabla anterior, pero no el total de horas.

### Después del final: lo que te acerca a un ERP

El cine es de **República Dominicana** y buscas trabajo de **ERP**, así que este es el orden. Nada de esto cuenta en las horas anteriores, y puedes parar después de cualquiera:

| Orden | Qué | Horas | Demo |
|---|---|---:|---|
| **1** | **Factura electrónica (e-CF)** | 67 (≈ 4 semanas) | Compras dos entradas y sale la factura con su QR. Si la DGII no responde, el boleto llega igual y la factura se envía después |
| **2** | **Cuadrante de personal**, con la ley dominicana | 132 (≈ 8 semanas) | Programas un estreno, el sistema avisa de que falta gente a las 19:00 y dos gerentes la asignan en vivo |
| **3** | **Archivos TXT** de pago de nómina por banco y de la TSS | 38 (≈ 2 semanas) | Subes 50 pagos, otra persona aprueba y descargas el archivo |

- **El e-CF va primero porque la ley lo exige**, lo necesita todo ERP del país y sale de la venta de entradas. Si buscas trabajo antes, se puede adelantar al final de la fase C.
- **El TXT no necesita construir la nómina:** recibe los importes ya calculados.
- **RRHH completo (355 h) y nómina (265–400 h más): no.** Estas tres piezas suman 237 h y enseñan más de un ERP dominicano.
- Java (J0 y J1, 60–80 h) sigue su propio calendario, en la [sección 6](#6-java-cuándo-y-cuánto). Después de todo esto vienen los reportes de taquilla.

El detalle está en [08](analisis/08-republica-dominicana-y-erp.md) y, para el cuadrante, en [07](analisis/07-rrhh-y-nomina.md).

### La regla que evita repetir la historia

Se fusionaron 21 PR sin que ningún caso de uso funcionara. A partir de ahora: **si no se puede enseñar funcionando, no está hecho.** Cada sprint de dos semanas termina en una demo de tres minutos.

El detalle está en [03 §6.3](analisis/03-plan-implementacion-dotnet.md#63-sprint-a-sprint) (sprints), [03 §8](analisis/03-plan-implementacion-dotnet.md#8-backlog-priorizado) (80 tareas, con un script para crearlas en GitHub) y [05 §8.2](analisis/05-frontend-react.md#82-sprints) (frontend).

## 6. Java: cuándo y cuánto

Java hace **la misma API, con las mismas reglas y el mismo frontend**, pero con su propia base de datos. Va siempre por detrás de .NET.

| Paso | Cuándo empieza | Qué haces | Qué aprendes |
|---|---|---|---|
| **J0** | Al cerrar el Sprint 0 | Movies en Spring Boot | Spring, JPA, validación, pruebas, seguridad |
| **J1** | Tras la primera compra completa (fin de C) | Bloqueo de butacas | Transacciones, concurrencia, eventos, tiempo real |
| **J2–J4** | Opcional | El resto del MVP | Sobre todo repite patrones |

- **J0 y J1 enseñan casi todo lo importante:** unas 60–80 h repartidas en diez semanas, según el [plan de estudio](analisis/04-migracion-java-y-comparativa-stacks.md#71-plan-de-diez-semanas) pensado para alguien que viene de .NET.
- **Esas horas no están en la tabla de la sección 5.** Si salen del mismo tiempo, retrasan el producto.
- **Regla de oro:** no se abre un PR de Java si la fase equivalente de .NET no está cerrada. Dos proyectos al 40 % valen menos que uno terminado.

La viabilidad está probada con un prototipo: Movies y el bloqueo de butacas en Spring Boot, con 32 pruebas en verde contra PostgreSQL. Una pone a 50 clientes a competir por las mismas butacas, y solo uno las consigue. El mapa en vivo también funciona: la misma pantalla de React habla con .NET o con Java cambiando un solo archivo.

## 7. Herramientas

**Regla:** como mucho una herramienta nueva por sprint, y solo si evita un fallo real.

| Momento | Herramientas |
|---|---|
| **Ya (Sprint 0)** | GitHub Actions · Testcontainers y xUnit · un `compose.yaml` con PostgreSQL 18, Keycloak y Mailpit · Dependabot y gitleaks · `CLAUDE.md` para trabajar con Claude Code |
| **Con el MVP** | **SignalR** (y STOMP en Java) · k6 (prueba de doble venta) · Playwright (recorridos completos) · QRCoder · Stripe en modo de prueba · Grafana Cloud |
| **Más adelante** | Redis, RabbitMQ, Quartz: solo si aparece la señal descrita en [06 §2.3](analisis/06-herramientas-devops-calidad-seguridad.md#23-caché-bloqueos-mensajería-y-tareas) |
| **Cambiar** | .NET 8 → 10 · PostgreSQL 15.6 → 18 · Seq pasa a ser opcional |
| **Quitar** | MediatR · `FluentValidation.AspNetCore` · registros en archivo |
| **No añadir** | Kafka · Kubernetes · Elasticsearch · MassTransit 9 · microservicios |

**Dónde publicarlo:** un servidor virtual pequeño con Docker para portafolio; Azure Container Apps con PostgreSQL gestionado si hay ventas reales. Los precios de 06 no están contrastados.

## 8. Lo que solo tú puedes decidir

El plan usa un valor por defecto en cada caso, así que **nada de esto te impide empezar**. La fecha límite es el sprint de 03 en el que cambiarlo empieza a costar.

| Pregunta | Mientras no respondas | Antes de |
|---|---|---|
| ¿Lleva ITBIS la entrada de cine? ¿Y otro impuesto a espectáculos? Se confirma con un contador | ITBIS del 18 % incluido en el precio | S5 |
| ¿El cliente puede cancelar? ¿Con qué plazo? | Sí, hasta 120 minutos antes, sin devolver el cargo por servicio | S10 |
| ¿Qué pasarela de pago? | Simulada, y Stripe en modo de prueba. Para cobrar de verdad, AZUL | S10, si el cobro será real |
| ¿Qué piden de verdad las ofertas de ERP que te interesan? Mira 20 | El orden de la sección 5 | El final de la fase D |

**Ya respondido:** República Dominicana, pesos, factura electrónica obligatoria y perfil ERP. Las 20 preguntas completas están en [01 §15](analisis/01-dominio-y-reglas-de-negocio.md#15-preguntas-abiertas-para-el-dueño-del-producto).

## 9. Riesgos

| Riesgo | Qué hacer |
|---|---|
| **Abandonarlo a mitad.** Más de un año en solitario es mucho | Una demo cada dos semanas. La Demo y el Portafolio ya son finales dignos |
| **Abrir .NET, Java y React a la vez** | Una sola tarea abierta. Java, siempre por detrás |
| **Volver a construir capas sin probarlas** | Nada se fusiona sin una prueba que pase por HTTP y base de datos |
| **Doble venta** | Clave primaria en la base de datos, y prueba de 1.000 usuarios contra 100 butacas antes de seguir a la fase de pago |
| **Cobrar sin entregar boleto** | Confirmación en una sola transacción, consulta a la pasarela y reembolso automático |
| **Estimaciones equivocadas** | Recalcular con horas reales al cerrar el Sprint 0, la cartelera y la primera compra |

## 10. Tu primera semana

1. **Lee** este documento y [03 §0](analisis/03-plan-implementacion-dotnet.md#0-resumen-a-dónde-vamos-y-cuánto-cuesta). Con eso basta.
2. **Instala** el SDK de .NET 10 y Docker.
3. **Arregla la solución:** renombrar `API` a `Api` (BUG-014). Los comandos exactos están en [03 §11](analisis/03-plan-implementacion-dotnet.md#11-cómo-retomar-el-proyecto-mañana), probados en una copia del repositorio.
4. **Crea una integración continua mínima** que solo compile, y protege `main`.
5. **Sube a .NET 10**, siguiendo [02 §7.2](analisis/02-auditoria-tecnica-dotnet.md#72-pasos-de-migración-verificados-en-una-copia-compila-con-0-errores-y-0-warnings-y-la-migración-existente-se-aplica).
6. **Escribe la prueba que hoy falla:** "cada comando y cada consulta tienen su *handler*". Es la que habría evitado el primer error.
7. **Quita MediatR** y pon el *dispatcher* propio hasta que esa prueba pase.

La siguiente meta es desactivar un género, volver a leerlo de la base de datos y ver que el cambio está ahí. Ese día el proyecto habrá guardado su primera modificación.

## 11. Mapa de documentos

| Documento | Ábrelo cuando… |
|---|---|
| [01 · Dominio y reglas de negocio](analisis/01-dominio-y-reglas-de-negocio.md) | Dudes de cómo funciona algo en un cine. Reglas, estados, casos límite e historias |
| [02 · Auditoría técnica .NET](analisis/02-auditoria-tecnica-dotnet.md) | Vayas a corregir un error. Cada uno trae ubicación y solución |
| [03 · Plan de implementación .NET](analisis/03-plan-implementacion-dotnet.md) | **A diario.** Tablas, endpoints, eventos, sprints y tareas |
| [04 · Java y comparativa](analisis/04-migracion-java-y-comparativa-stacks.md) | Empieces con Spring Boot |
| [05 · Frontend React](analisis/05-frontend-react.md) | Hagas una pantalla |
| [06 · Herramientas, DevOps y seguridad](analisis/06-herramientas-devops-calidad-seguridad.md) | Configures CI, despliegue, seguridad o pruebas |
| [07 · RRHH y nómina](analisis/07-rrhh-y-nomina.md) | Empieces el cuadrante de personal. Antes no hace falta |
| [08 · República Dominicana y ERP](analisis/08-republica-dominicana-y-erp.md) | Toques impuestos, factura electrónica, pagos reales o archivos TXT |
| [09 · Demo visual y flujo de reserva](analisis/09-demo-visual-y-flujo-de-reserva.md) | Quieras ver cómo queda la compra, pasar una sala a datos o seguir una reserva de punta a punta |
| [10 · Las demos del sistema](analisis/10-demos-del-sistema.md) | Quieras tocar cada parte antes de programarla, o enseñarla. Se abren con doble clic: [`docs/demo/index.html`](demo/index.html). También tiene el diseño del cierre del día |
| [11 · Identidad visual y guía de diseño](analisis/11-identidad-visual.md) | **Antes de cada pantalla.** Color, letra, piezas, textos y el tema de Tailwind |

**Si dos documentos se contradicen:** en reglas de negocio manda 01; en API, tablas, eventos y calendario del backend, 03; en herramientas y despliegue, 06; en pantallas, 05; en personal y nómina, 07; en datos del país y factura electrónica, 08; en aspecto visual, piezas y textos, 11; en planos de sala, 09; en el cierre del día, 10. El documento 02 es una foto del código actual, y su nota inicial lista lo que quedó superado.

## 12. Qué está comprobado y qué no

**Comprobado ejecutándolo:**

- Los errores críticos del código actual, reproducidos contra PostgreSQL.
- La subida a .NET 10 y el arreglo de la solución, en una copia: compila sin errores ni avisos.
- El bloqueo de butacas, en SQL con dos sesiones a la vez y en Java con 50 clientes compitiendo.
- Las tablas del plan .NET, creadas sobre una base vacía en PostgreSQL 16.
- El prototipo de Java: 32 de 32 pruebas.
- Los avisos en vivo en Chromium, a través de Caddy, contra SignalR y contra Spring: se recuperan de un corte y de un reinicio de la API en uno o dos segundos una vez que vuelve.
- El prototipo del mapa de butacas en React: 12 pruebas, sin fallos de accesibilidad en una sala pequeña.
- La política de seguridad del navegador, con el servidor web Caddy.
- Las piezas difíciles del cuadrante, en un laboratorio aparte: 53 pruebas de cálculo y concurrencia, 61 sobre las tablas y 6 de edición en vivo.
- La demo visual de la reserva, en Chromium, y el lector de planos en .NET: dan las mismas cuatro salas.
- Las diez demos del sistema, en Chromium y con pruebas de sus reglas. El detalle está en [10 §5](analisis/10-demos-del-sistema.md#5-qué-está-comprobado-y-qué-no).
- El cierre del día en PostgreSQL 16, con reembolsos llegando a la vez.
- El sistema visual: 53 pares de color con contraste suficiente, y el tema compilado con Tailwind 4.3.5.
- El cálculo de horas con la ley dominicana, la numeración de facturas sin huecos con 20 conexiones a la vez y la firma del XML.

**Sin comprobar:**

- **Las horas y las fechas.** Son la parte menos segura del plan.
- El inicio de sesión con Keycloak y una pasarela de pago real.
- Los avisos en vivo con varias copias de la API a la vez, y con muchos usuarios.
- La prueba de 1.000 usuarios contra la API: solo se ejecutó contra un simulador, porque la API de reservas aún no existe.
- PostgreSQL 18 con el esquema completo, el despliegue y la CI en GitHub.
- **Los datos legales y fiscales de República Dominicana.** Salen de un buscador, sin abrir los textos oficiales.
- La factura electrónica contra la DGII, AZUL, y los formatos de los bancos y de la TSS.
- Precios de hosting.
