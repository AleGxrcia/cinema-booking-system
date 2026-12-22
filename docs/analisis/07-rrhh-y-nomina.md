# 07 · RRHH y nómina — Análisis de dominio y de conveniencia

> **Rol del autor:** analista de negocio / experto en operación de cines, personal y nómina.
> **Fecha del análisis:** 2026-12-21 · **Rama:** `claude/zealous-ritchie-6vytdh` (commit `3ae473c`).
> **Alcance:** decidir si conviene añadir RRHH y nómina al proyecto y, por si la respuesta es sí, dejar el dominio listo para implementar: reglas, estados, cálculo, datos, historias y permisos.
> **Endpoints y horas:** los pone el arquitecto .NET en [§18](#18-diseño-técnico-en-net-y-coste).
> **Fuente de verdad:** para las reglas de personal y nómina manda este documento; para todo lo demás, [01](01-dominio-y-reglas-de-negocio.md). El encaje técnico sigue lo decidido en [03](03-plan-implementacion-dotnet.md).

> ✅ **Decidido el 2026-12-22:** el país es **República Dominicana** y al dueño del proyecto le interesan **ofertas de ERP**. Con eso, la versión mínima del cuadrante pasa de «puede convenir» a **siguiente ampliación tras el final «Portafolio»**, detrás de la factura electrónica. El orden completo está en [08 §1](08-republica-dominicana-y-erp.md#1-respuesta-corta).

⚠️ **Los únicos límites legales reales están en [§7.9](#79-reglas-de-república-dominicana), con su fuente y sin validar.** Todos los demás valores de los ejemplos son ficticios y están marcados. Los reales se toman de una fuente oficial y los valida un contador o asesor laboral.

## Cómo leer este documento

- **Alcance (Alc.):** cada regla, historia, caso límite, tabla y pantalla dice a cuál pertenece.
  - **B** (reducido): personal, cuadrante, asistencia y prenómina exportable. Un solo módulo, sin un solo importe.
  - **C** (completo): todo B más la nómina. Lo marcado `C` se suma a lo marcado `B`.
- **IDs:** `RN-HR-NNN` (recursos humanos) y `RN-NOM-NNN` (nómina). Las historias siguen en `HU-16`, las preguntas en `Q-21` y los casos límite usan `EH-NN`.
- **Prioridad:** `Must`, `Should` o `Could` **dentro de su alcance**. Una regla `Must` de alcance C no es obligatoria si se elige B.
- **Dónde vive:** igual que en 01: `Agregado`, `ServicioDominio`, `Política`, `BD`, `App`, `UI`.
- Los **parámetros configurables** van entre llaves: `{MissingClockOutGraceMinutes}`. Su lista completa está en §5.10 y §6.9.

---

## Índice

1. [¿Conviene?](#1-conviene)
2. [Por qué un cine lo necesita](#2-por-qué-un-cine-lo-necesita)
3. [Glosario ES/EN](#3-glosario-esen)
4. [Límites entre contextos](#4-límites-entre-contextos)
5. [Módulo HumanResources](#5-módulo-humanresources)
6. [Módulo Payroll](#6-módulo-payroll)
7. [Motores de cálculo](#7-motores-de-cálculo)
8. [Máquinas de estado](#8-máquinas-de-estado)
9. [Catálogo de reglas de negocio](#9-catálogo-de-reglas-de-negocio)
10. [Casos límite y concurrencia](#10-casos-límite-y-concurrencia)
11. [Historias de usuario (Gherkin)](#11-historias-de-usuario-gherkin)
12. [Roles y permisos](#12-roles-y-permisos)
13. [Modelo de datos](#13-modelo-de-datos)
14. [Pantallas](#14-pantallas)
15. [Tiempo real: dónde aporta SignalR y dónde no](#15-tiempo-real-dónde-aporta-signalr-y-dónde-no)
16. [Alcance y orden de construcción](#16-alcance-y-orden-de-construcción)
17. [Preguntas abiertas](#17-preguntas-abiertas)
18. [Diseño técnico en .NET y coste](#18-diseño-técnico-en-net-y-coste)
- [Anexo A · Choques con los demás documentos](#anexo-a--choques-con-los-demás-documentos)
- [Anexo B · Qué se ha comprobado](#anexo-b--qué-se-ha-comprobado)
- [Anexo C · Trazabilidad historias ↔ reglas](#anexo-c--trazabilidad-historias--reglas)

---

## 1. ¿Conviene?

### 1.1 Respuesta corta

**Ahora no. Al terminar el proyecto principal, sí conviene una versión mínima de 132 h. El módulo de RRHH completo (B, 355 h) y la nómina (C), no.**

- **No entra en el plan actual.** Las cerca de 995 h del final «Portafolio» se quedan como están. Añadir otro módulo antes de vender la primera entrada empeora el riesgo principal, que es no terminar.
- **Al terminar, la versión mínima es una buena ampliación.** Lo que vale la pena es una cadena concreta: *la programación de funciones dice cuánta gente hace falta → dos gerentes arman el cuadrante en vivo → un motor pequeño clasifica las horas en nocturnas, festivas y extra*. Es propio de un cine y enseña tres cosas que el resto del proyecto no enseña (§1.3).
- **El resto de B no compensa.** Cuesta 223 h más, y casi todo son fichas, permisos, correos y aprobaciones, que el proyecto ya demuestra. Solo añade una pieza nueva: corregir horas ya exportadas.
- **C repite lo que Tarifas ya demuestra**, pide conocimiento legal que una persona sola no puede mantener al día, y en un cine real se compraría hecho.

### 1.2 Como negocio: ¿construir o comprar?

Una cadena real lo compra. Los casos publicados que encontré apuntan todos ahí:

| Cadena | Qué usa | Para qué |
|---|---|---|
| Cineworld | [CoreHR, hoy Access Group](https://www.theaccessgroup.com/en-gb/hr/case-studies-testimonials/cineworld/) | Nómina, asistencia y RRHH |
| ODEON | [Quinyx](https://quinyx.com/press/odeon-cinemas-group-chooses-quinyx) | Cuadrante, asistencia y previsión |
| REEL Cinemas | [Employment Hero](https://employmenthero.com/uk/case-studies/reel-cinemas/) | Pasar las horas a la nómina |
| PVR (India) | [UKG](https://www.ukg.in/customers/pvr) | Cuadrante y asistencia, antes en hojas de cálculo |
| Alamo Drafthouse | [Crunchtime](https://www.crunchtime.com/hubfs/Case%20Studies/Alamo%20Drafthouse%20Cinema%20Crunchtime%20Inventory%20Labor%20Insights%20Case%20Study.pdf?hsLang=en) | Personal según la programación de películas |

Son textos comerciales de los proveedores: sirven para ver **qué compran** las cadenas, no para fiarse de los porcentajes de mejora. Tampoco son una muestra: una cadena que se lo construye en casa no aparece en estos casos.

El motivo de comprar es sencillo. Las reglas de nómina cambian cada año, un error tiene consecuencias legales y el resultado no distingue a un cine de otro.

| Parte | ¿Propia de un cine? | Lo razonable en un cine real |
|---|---|---|
| Necesidad de personal según funciones, aforo y limpieza de sala | **Sí** | Construir o integrar: los datos están en el sistema de funciones |
| Turnos con cierre a la 01:30 y día operativo con corte a las 05:00 | **Sí, en parte** (también bares y teatros) | Integrar |
| Marcajes, disponibilidad, permutas | No: cualquier comercio | Comprar |
| Contratos, documentos, vacaciones | No | Comprar |
| Nómina, impuestos, seguridad social, recibo electrónico | No | **Comprar siempre** |

**Consecuencia honesta:** el argumento de negocio para C es nulo. El de B también es débil: el cuadrante se compra igualmente, y hay productos que ya parten de la programación (es lo que usa Alamo Drafthouse). B se justifica como pieza de portafolio, no como ahorro. Por eso termina en un archivo que se entrega a otro programa, igual que el cobro termina en una pasarela.

### 1.3 Como portafolio: ¿qué demuestra que no esté ya?

| Capacidad | ¿Ya está en el proyecto? | ¿Qué añade este módulo? |
|---|---|---|
| Restricciones `EXCLUDE` sobre rangos | Sí: funciones y tarifarios | Nada nuevo (turnos y contratos repiten la técnica) |
| Concurrencia e idempotencia | Sí: butacas, pagos, webhooks | Un matiz en B: el tope semanal es una **suma**, no un rango, y necesita bloqueo de fila (comprobado en §10) |
| Dinero, redondeo, vigencias y desglose explicado | Sí: Tarifas | Casi nada: C es el mismo patrón con más pasos |
| Permisos por complejo | Sí: Usuarios | Nada en B |
| Eventos con *outbox* | Sí: todo el proyecto | Nada |
| Tiempo real del servidor al navegador, con grupos y permisos | Sí: mapa, resultado del pago y panel del complejo | Nada |
| **Tiempo real de ida y vuelta, con presencia** | **No** | **B:** dos gerentes sobre el mismo cuadrante |
| **Aritmética de tiempo de verdad**: turnos que cruzan medianoche, festivos y cambio de hora | Solo en parte (el fin de una función) | **B:** clasificar minutos, con pruebas por propiedades |
| **Un módulo que usa los datos de otro para sugerir una decisión** | No | **B:** funciones → personal necesario |
| **Separación de funciones** (quien calcula no aprueba) | No | **C** |
| **Auditoría de lecturas** y confidencialidad de verdad | No | **C** (en B, una versión pequeña) |
| **Proceso por lotes** con progreso y recálculo | Parecido: cancelar una función con 60 reservas | C, poco |
| **Correcciones retroactivas sobre algo cerrado** | No | **B**, en minutos; C, en dinero |

B aporta cuatro piezas nuevas con un módulo, y la versión mínima conserva las tres primeras. C añade dos más y exige otro módulo entero, además de los datos de un país.

Hay un riesgo de imagen que también cuenta: una nómina incompleta se nota. Quien entreviste y conozca el tema preguntará por el impuesto, las horas extra o la liquidación de *su* país, y «los valores son ficticios» es una respuesta honesta pero floja. Con B esa pregunta casi no aparece: el sistema clasifica horas y el importe lo pone otro.

### 1.4 Coste y riesgo

- El plan ya son **unas 995 h** en solitario y a tiempo parcial (fases 0 a D), y **abandonarlo a mitad** es el primer riesgo de [PLAN-MAESTRO](../PLAN-MAESTRO.md). Cada módulo añadido antes de la primera demo completa sube ese riesgo sin acercar la demo.
- El tamaño de cada alcance, contado sobre este documento (las horas, en [§18](#18-diseño-técnico-en-net-y-coste)):

| | B | C añade | C en total |
|---|---|---|---|
| Reglas de negocio | 75 | 71 | 146 |
| Historias | 10 | 10 | 20 |
| Tablas | 17 | 14 | 31 |
| Pantallas | 11 | 9 | 20 |
| Módulos nuevos | 1 | 1 | 2 |

  Como referencia, todo el producto de 01 (once contextos y tres fases) son 180 reglas y 15 historias.
- **C tiene un coste que no acaba nunca:** mantener al día las reglas de un país.
- **C trae datos que no conviene tener en un portafolio:** salarios, documentos y fechas de nacimiento. En la demo son inventados, pero el diseño, los permisos y las pruebas hay que hacerlos igual.

### 1.5 Los tres alcances

| | **A · Fuera** | **B · Reducido** | **C · Completo** |
|---|---|---|---|
| Qué incluye | Nada. El módulo Usuarios ya da acceso al personal con su complejo | Personas, contratos sin salario, cuadrante con necesidad calculada, marcajes, ausencias y prenómina exportable | B + salarios, paquete de país, corrida, aprobación, cierre, recibos, pagos, ajustes y liquidación |
| Horas (§18) | 0 | **Mínima: 132** · completo: 355 | 620–755 |
| Módulos | — | `HumanResources` | `HumanResources` + `Payroll` |
| Datos sensibles | Ninguno nuevo | Documento y fecha de nacimiento. En la mínima, ninguno | Además, salarios y recibos |
| Depende del país | No | Poco: límites de jornada, horas nocturnas y festivos | Mucho |
| Qué enseña de nuevo | — | Cuadrante colaborativo, clasificación de horas, corrección por diferencias, funciones → personal | Además, separación de funciones y confidencialidad |
| Se puede enseñar en 3 minutos | — | Sí: programar un estreno y ver cómo falta gente | Difícil: mucha explicación previa |
| Riesgo de dejarlo a medias | Nulo | Medio: se puede cortar en tres entregas útiles (§16) | Alto: salvo el motor suelto (C1), hasta cerrar una corrida no hay nada que enseñar |

### 1.6 Recomendación y qué la cambiaría

1. **Ahora: A.** Terminar el final «Portafolio» sin tocar el plan.
2. **Al terminarlo: la versión mínima** ([§18.8](#188-historias-y-horas)): personal de ejemplo, necesidad calculada, cuadrante en vivo y clasificador de horas. Es la parte más propia de un cine y la menos repetida. Con el perfil ERP decidido, va por delante de los reportes de taquilla y por detrás de la factura electrónica ([08 §1](08-republica-dominicana-y-erp.md#1-respuesta-corta)). La versión Java sigue su propio calendario (04).
3. **B completo: no**, salvo que ocurra algo de la tabla siguiente. La versión mínima no lo impide: es un trozo de B, no un prototipo aparte.
4. **C: no.** Queda documentado aquí, y eso ya demuestra que se ha pensado. El **archivo TXT para pagar por banco** no necesita C: recibe los importes ya calculados y se hace aparte, en 38 h ([08 §6](08-republica-dominicana-y-erp.md#6-archivos-txt-pago-de-nómina-y-tss)).

| Qué tendría que pasar | Cambio |
|---|---|
| De 20 ofertas a las que te presentarías de verdad, 5 o más piden ERP, RRHH, nómina, turnos o control horario (umbral orientativo) | La versión mínima pasa por delante de los reportes (**ya aplicado**, porque te interesa ERP), y B completo se vuelve a valorar con esas 20 ofertas en la mano |
| Un cine u otro negocio real quiere usarlo | B completo, y se integra con su programa de nómina |
| El final «Portafolio» llega antes de lo previsto **con horas reales registradas** | La versión mínima, sin quitar nada |
| Entrevistas en una empresa de nómina o de RRHH, país decidido **y** un asesor laboral que revise las reglas | C, solo para ese país |
| Van dos sprints seguidos por debajo de lo planificado | Ni la mínima: se cierra lo empezado |

> **Sobre «dos módulos».** La decisión de partida era separar `HumanResources` y `Payroll`. Es correcta **si se hace C**: los salarios tienen otros permisos, otro ritmo y otras reglas de cierre. En B solo existe `HumanResources`, porque no hay nada que calcular en dinero. El diseño de §4 permite añadir `Payroll` después sin rehacer B.

Lo que sigue analiza las dos versiones completas, para que la decisión se pueda tomar con todo a la vista.

---

## 2. Por qué un cine lo necesita

Un cine de ocho salas no necesita la misma gente a las 15:00 que a las 21:30. El pico no depende de cuántas entradas se venden en el día, sino de **cuántas funciones empiezan o terminan a la vez**:

- **Antes de cada función** se juntan las colas: taquilla, dulcería y control de acceso.
- **Al terminar**, la sala tiene que quedar limpia dentro de los minutos de limpieza que Funciones ya reserva (01, RN-SHW-005). Si tres salas terminan en el mismo cuarto de hora, hacen falta tres equipos o una de las siguientes empieza tarde.
- **El último pase** marca el cierre. Una película larga a las 23:00 mueve el fin de turno a las 02:00, ya en el día siguiente del calendario.
- **La plantilla** suele ser joven, a tiempo parcial, con disponibilidad cambiante y repartida entre complejos cercanos.

| Sale de la programación (propio del cine) | Es RRHH genérico |
|---|---|
| Cuánta gente hace falta, en qué puesto y a qué hora | Datos de la persona y contrato |
| A qué hora se abre y se cierra el complejo cada día | Vacaciones, permisos y bajas |
| Aviso si la programación cambia con el cuadrante ya publicado | Documentos y vencimientos |
| Día operativo con corte a las 05:00 | Salarios, impuestos, recibos |
| Estrenos y maratones: excepciones de horario | Liquidación al salir |

La columna izquierda es la que da sentido a que esto viva **dentro** de este proyecto. Si se construye algo, que sea eso.

---

## 3. Glosario ES/EN

En el código se usan los términos en inglés.

| Español | Código | Alc. | Definición |
|---|---|---|---|
| Empleado | `Employee` | B | Persona con relación laboral con la cadena. **No** es un usuario |
| Puesto | `Position` | B | Lo que hace: acomodador, taquilla, dulcería, limpieza, proyección, responsable de turno, gerente, oficina |
| Contrato | `Contract` | B | Condiciones vigentes entre dos fechas: tipo, puesto y jornada. **No** contiene el salario |
| Baja laboral | `Termination` | B | Fin de la relación. No confundir con baja médica |
| Asignación | `CinemaAssignment` | B | Complejo donde puede trabajar. Una es su sede (`home`) |
| Disponibilidad | `AvailabilityRule` | B | Franjas en que no puede, o prefiere, trabajar |
| Juego de reglas laborales | `LaborRuleSet` | B | Límites de jornada de un país, con vigencia |
| Festivo laboral | `LaborHoliday` | B | Festivo a efectos de trabajo. Puede no coincidir con el de tarifas |
| Cuadrante | `Roster` | B | Turnos de un complejo en una semana |
| Turno | `Shift` | B | Tramo planificado de una persona en un puesto |
| Vacante | `OpenShift` | B | Turno sin persona |
| Turno partido | `SplitShift` | B | Un solo turno con una pausa larga |
| Necesidad de personal | `StaffingDemand` | B | Gente que pide la programación por puesto y franja |
| Marcaje | `ClockEvent` | B | Entrada, salida o pausa registrada |
| Jornada trabajada | `WorkEntry` | B | Lo que sale de los marcajes: lo real y lo aprobado |
| Incidencia | `AttendanceIssue` | B | Algo que revisar: falta la salida, retraso, trabajo sin turno |
| Ausencia | `Absence` | B | Vacaciones, permiso, baja médica o parental |
| Cubeta de horas | `HourBucket` | B | Clase de minutos: trabajados, nocturnos, festivos, extra |
| Prenómina | `PrePayroll` | B | Horas y ausencias aprobadas y clasificadas, sin importes |
| Saldo de vacaciones | `LeaveBalance` | C | Suma del libro de movimientos |
| Permuta | `ShiftSwap` | C | Cambio de turno entre compañeros |
| Remuneración | `Compensation` | C | Tarifa por hora o salario mensual, con vigencia |
| Grupo de pago | `PayGroup` | C | Personas con el mismo país, moneda y frecuencia |
| Paquete de país | `CountryPack` | C | Conceptos, bases, tramos, topes y redondeo, por fecha |
| Concepto | `PayConcept` | C | Cada línea posible del recibo |
| Devengo | `Earning` | C | Lo que suma |
| Deducción | `Deduction` | C | Lo que resta |
| Aporte del empleador | `EmployerContribution` | C | Lo que paga la empresa además del salario |
| Base | `CalculationBase` | C | Suma de conceptos sobre la que se aplica un porcentaje |
| Periodo | `PayPeriod` | C | Fechas que se pagan juntas |
| Corrida | `PayrollRun` | C | Un cálculo del periodo: ordinaria o extraordinaria |
| Recibo | `Payslip` | C | Resultado de una persona en una corrida |
| Ajuste retroactivo | `RetroAdjustment` | C | Corrección de un periodo cerrado, pagada en el abierto |
| Anticipo | `SalaryAdvance` | C | Dinero entregado antes del pago |
| Arrastre | `CarryOver` | C | Deducción que no cupo en el neto y pasa al siguiente |
| Liquidación | `FinalSettlement` | C | Pago por salida |

---

## 4. Límites entre contextos

### 4.1 La frase que separa los dos módulos

> **HumanResources sabe cuándo trabajó cada persona y qué clase de horas fueron. Payroll sabe cuánto valen.**

De ahí salen las demás decisiones:

- El **contrato** (HR) dice «40 horas semanales, acomodador». El **salario** (Payroll) dice «10,00 la hora». Ninguna pantalla ni consulta de HR puede enseñar un salario, porque no lo tiene.
- **Clasificar minutos** (nocturnos, festivos, extra) es de HR y existe en B. **Ponerles recargo** es de Payroll.
- Payroll **no recalcula horas**; si están mal, se corrigen en HR.

### 4.2 Mapa

```mermaid
flowchart LR
    SHW[Showtimes<br/>funciones] -->|programación del día| HR
    CIN[Cinemas<br/>aforo, zona, horario] -->|complejo y salas| HR
    HR[HumanResources<br/>quién, cuándo, qué horas]
    HR -.->|fin de relación o de asignación| USR[Users<br/>acceso y roles]
    HR -.->|cuadrante, cambios, ausencias| NOT[Notifications]
    HR -->|CSV de prenómina · alcance B| EXT[(Programa de<br/>nómina externo)]
    HR -->|horas aprobadas · alcance C| PAY[Payroll<br/>cuánto vale]
    PAY -.->|recibo disponible| NOT
    PAY -->|asiento en CSV · alcance C| CONT[(Contabilidad<br/>externa)]
    classDef c stroke-dasharray: 5 5
    class PAY,CONT c
```

Línea continua: consulta o archivo. Línea de puntos: evento. Los recuadros con borde discontinuo solo existen en C.

### 4.3 De quién es cada dato

| Dato | Dueño | Los demás |
|---|---|---|
| Cuenta, correo de acceso, roles | Users | HR guarda solo `user_id` |
| Persona, contrato, puesto, horas | HumanResources | Payroll los lee; guarda copia en el recibo |
| Salario, recibo, pago | Payroll | Nadie más los ve ni los guarda |
| Complejo, sala, aforo, zona horaria, corte del día | Cinemas | HR los consulta |
| Funciones | Showtimes | HR las consulta; **nunca** las cambia |
| Festivos de tarifas | Pricing | Independientes de los festivos laborales |

### 4.4 Empleado no es usuario

| Situación | Empleado | Usuario |
|---|---|---|
| Persona de limpieza que no usa el sistema | Sí | No |
| Cliente que compra entradas | No | Sí |
| Gerente | Sí | Sí, con rol y complejo |
| Asesor externo de nómina | No | Sí, con permiso de nómina |
| Persona que se fue el mes pasado | Sí (`Former`) | Puede seguir como **cliente**, sin roles de personal |

La última fila importa: al irse, a la persona **se le quitan los roles de personal, no la cuenta**. Es la misma que usa para comprar entradas.

**El acceso es asimétrico a propósito:**

- **La salida quita acceso sola.** Una baja que nadie comunica es un agujero de seguridad.
- **La entrada nunca lo da sola.** HR propone («es acomodador en Centro: suele llevar el rol `Usher`») y lo asigna quien administra Users. Así un error de RRHH no crea permisos.

### 4.5 Consultas y eventos

Siguen ADR-009 (03 §1.4): si hace falta la respuesta para decidir ahora, se consulta; si se reacciona a algo que ya pasó, evento. Y D-10: ningún evento sin consumidor.

**Consultas síncronas** (solo lectura):

| Quién pregunta | A quién | Para qué | Alc. |
|---|---|---|---|
| HR | Showtimes | Funciones **no canceladas** de un complejo entre dos fechas operativas: sala, inicio, fin y ocupada hasta. **Método nuevo** en su API pública | B |
| HR | Cinemas | Aforo de las salas, zona horaria, corte del día, horario de apertura y país | B |
| HR | Users | Comprobar que el usuario existe y que su correo está verificado, al vincular | B |
| Payroll | HR | Horas aprobadas y clasificadas del periodo, ausencias, contratos vigentes; con una huella del contenido | C |

**Eventos:**

| Evento | Publica | Consume | Alc. | Notas |
|---|---|---|---|---|
| `hr.employment-ended.v1` | HR | Users (retira todos los roles de personal); Payroll (prepara la liquidación) | B | Lleva `userId` y fecha. **Nunca** el motivo |
| `hr.assignment-ended.v1` | HR | Users (retira los roles de ese complejo) | B | |
| `hr.roster-published.v1` | HR | Notifications | B | Un correo por persona con sus turnos |
| `hr.shift-changed.v1` | HR | Notifications | B | Solo si el turno ya estaba publicado |
| `hr.absence-decided.v1` | HR | Notifications | B | Sin el tipo de ausencia en el texto |
| `hr.work-adjusted.v1` | HR | Notifications | B | Solo si se aprobaron menos minutos de los marcados (RN-HR-052) |
| `hr.approved-work-changed.v1` | HR | Payroll (marca la corrida como desactualizada, o propone un ajuste) | C | En B no se publica: no habría quien lo consuma |
| `payroll.period-closed.v1` | Payroll | HR (marca las horas como liquidadas) | C | |
| `payroll.payslip-issued.v1` | Payroll | Notifications | C | «Tienes un recibo nuevo». **Sin importes** |

HR **no** consume eventos de Funciones. La necesidad de personal se calcula al abrir el cuadrante, y así siempre es la actual. Para saber si la programación cambió después de publicar basta con comparar una huella (RN-HR-037).

---

## 5. Módulo HumanResources

Esquema `hr`. Es el único módulo de B. Lo que solo pide C está marcado.

### 5.1 Personas

`Employee` guarda lo mínimo que ve quien arma turnos: número de empleado, nombre visible, correo de trabajo, cuenta vinculada y hasta cuándo es menor de edad.

Lo sensible (nombre legal, documento, fecha de nacimiento, domicilio, contacto de emergencia) va en **otra tabla**, con otro permiso y lectura registrada. El cuadrante recibe solo «es menor: sí/no», nunca la edad.

La **situación** se calcula, no se guarda, para que no haya que cambiarla con una tarea nocturna:

| Situación | Condición, en la fecha consultada |
|---|---|
| `Upcoming` | Tiene contrato firmado que aún no empieza |
| `OnLeave` | Contrato vigente y ausencia aprobada ese día |
| `Active` | Contrato vigente y sin ausencia |
| `Former` | Ningún contrato vigente ni futuro |

### 5.2 Contratos

- Tipos: `Permanent`, `FixedTerm` y `Seasonal` (los refuerzos de verano o Navidad).
- Cada fila es una **vigencia**. Cambiar de puesto o de jornada crea una versión nueva y cierra la anterior el día previo, en la misma transacción.
- Motivos: `Hire`, `TermsChange`, `Renewal`, `Rehire`.
- Quien vuelve recupera **su misma ficha** con un contrato nuevo. No recupera los accesos.
- Un empleado tiene **un** contrato vigente aunque trabaje en varios complejos. Para eso están las asignaciones: varias a la vez, una de ellas sede.

### 5.3 Salida de la empresa

Registrar la baja con su último día hace, en una transacción:

1. Ajusta el fin del contrato vigente.
2. Convierte en **vacantes** los turnos posteriores a ese día.
3. Cancela las ausencias futuras.
4. Programa la retirada de accesos para el corte operativo del día siguiente al último, o la hace **al momento** si se marca «retirar acceso ahora».

En ese instante se publica `hr.employment-ended.v1`. El motivo de la baja no sale del módulo.

### 5.4 Reglas laborales por país

`LaborRuleSet` guarda los límites con vigencia: edad mínima, descanso entre turnos, topes diario y semanal, minutos ordinarios por día, franja nocturna, límites para menores y preaviso del cuadrante. Cada juego lleva una **nota de fuente obligatoria** y una marca de «ficticio». Los festivos laborales van en su propia tabla, por país y región.

Es la única parte de B que depende del país, y cabe en una fila.

### 5.5 Disponibilidad

Franjas semanales en que la persona no puede o prefiere trabajar. En el cuadrante es un **aviso**, no un bloqueo: el gerente decide, y puede haber hablado con la persona. Lo que sí bloquea está en RN-HR-027 a 033.

### 5.6 Necesidad de personal a partir de las funciones

Esta es la pieza que justifica el módulo. Cada complejo define reglas sencillas con un **motor de demanda**:

| `driver` | Cuándo cuenta | Ejemplo de regla |
|---|---|---|
| `OpeningHours` | Mientras el complejo está abierto | 1 responsable de turno siempre |
| `Entrance` | Desde `offset_before_min` antes del inicio hasta `offset_after_min` después | 1 acomodador por cada 150 butacas que abren a la vez |
| `Exit` | Desde el fin de la función hasta que la sala queda libre (`EndsAt` → `OccupiedUntil`) | 1 persona de limpieza, 2 si la sala pasa de 100 butacas |

Cálculo: se divide el día operativo en franjas de 30 minutos y, en cada una, se toma el **máximo** simultáneo, mirando cada minuto. Con muestras cada 5 se escapa una limpieza que empieza a las 20:58, y la franja de las 20:30 parece cubierta. Usa el **aforo**, no las ventas: el cuadrante se publica cuando casi no hay ventas (la previsión con ventas es C, `Could`).

**Ejemplo** (reglas inventadas; películas con 20 min de anuncios y 15 de limpieza):

| Sala | Aforo | Inicio | Fin | Libre |
|---|---|---|---|---|
| 1 | 180 | 16:00 | 19:06 | 19:21 |
| 2 | 120 | 16:30 | 18:40 | 18:55 |
| 3 | 60 | 17:15 | 19:13 | 19:28 |
| 2 | 120 | 19:10 | 21:20 | 21:35 |
| 1 | 180 | 19:30 | 22:36 | 22:51 |
| 3 | 60 | 19:30 | 21:28 | 21:43 |

Regla de entrada: de 20 min antes a 10 después, uno por cada 150 butacas, redondeando hacia arriba. **Suma las salas** que abren a la vez, porque el control es común. Regla de salida: una persona por cada 100 butacas, también hacia arriba, pero **sala por sala**, porque cada una se limpia por separado.

| Franja | Acomodadores | Limpieza | Responsable |
|---|---|---|---|
| 15:30–16:00 | 2 | 0 | 1 |
| 16:00–16:30 | 2 | 0 | 1 |
| 16:30–17:30 | 1 | 0 | 1 |
| 17:30–18:30 | 0 | 0 | 1 |
| 18:30–19:00 | 1 | 2 | 1 |
| **19:00–19:30** | **3** | **3** | **1** |
| 19:30–20:00 | 2 | 0 | 1 |

La franja de las 19:00 es la que un gerente con experiencia ve a ojo y uno nuevo no: tres salas entran mientras dos se están limpiando. El cuadrante la pinta en rojo si hay menos gente.

### 5.7 Cuadrante y turnos

- Un cuadrante por complejo y semana, de lunes a domingo por **fecha operativa**. Un turno del domingo que acaba el lunes a la 01:30 es del domingo.
- El turno guarda inicio y fin en UTC, su pausa y **hasta cuándo descansa la persona** (`rest_until`). Es la misma idea que los minutos de limpieza de una función: el turno ocupa a la persona hasta que ha descansado, y así la base de datos impide tanto el solape como el descanso corto con una sola restricción.
- Un turno partido es **un** turno con una pausa larga. Así no choca consigo mismo por el descanso mínimo.
- Borrador: solo lo ve quien lo arma. Al publicar, cada persona ve los suyos y recibe un correo.
- Un turno puede estar **vacante**. Publicar con vacantes se permite, con aviso.
- Una vez empezado, el turno ya no se edita: lo que pasó se corrige en la asistencia.

### 5.8 Asistencia

1. La persona marca desde «Mi espacio», o el gerente lo registra por ella. En C, también en un quiosco del complejo.
2. El marcaje se guarda tal cual, para siempre. Corregirlo es **añadir** otro que apunta al primero, con motivo.
3. Los marcajes forman una jornada (`WorkEntry`), que se casa con el turno más cercano.
4. Al cerrar la jornada, pasa a revisión. El gerente aprueba las horas, y si cambia algo dice por qué.
5. Si falta la salida, la jornada queda **incompleta** y aparece en su lista. El sistema no se inventa la hora.

Se guardan las dos cosas, **lo marcado y lo aprobado**. Es lo que permite resolver una reclamación tres meses después.

### 5.9 Ausencias

Tipos: `Vacation`, `SickLeave`, `PaidLeave`, `UnpaidLeave`, `Parental`. De una baja médica se guarda «justificante recibido», **nunca** el diagnóstico.

Al aprobar una ausencia que coincide con turnos, estos pasan a vacantes en la misma transacción y el cuadrante avisa. En C se añade el saldo de vacaciones: un **libro de movimientos** (acumulado, disfrutado, caducado, ajustado) cuya suma es el saldo. No hay una columna «saldo» que se pueda descuadrar.

### 5.10 Prenómina exportable y parámetros

La prenómina es la salida de B: un archivo con horas y ausencias aprobadas, clasificadas, para el programa de nómina que use la empresa. No lleva importes.

**Se exportan diferencias, no totales.** El sistema recuerda lo que ya entregó de cada jornada. En cada exportación calcula la clasificación actual, le resta lo ya exportado y escribe solo lo que cambió:

| Exportación | Qué pasó | Qué sale |
|---|---|---|
| 1 (mayo) | La jornada del 20 de mayo se aprobó de 17:02 a 23:01 | `WORKED +359`, `NIGHT +61` |
| 2 (repetida por error) | Nada cambió | Nada |
| 3 (junio) | Se descubre que salió a las 22:30 | `WORKED −31`, `NIGHT −31`, con fecha del 20 de mayo |

La suma de lo exportado siempre es igual a la clasificación actual. Con esto, repetir una exportación no duplica nada, lo aprobado tarde sale en la siguiente y una corrección de un mes ya pagado viaja sola. Los tres casos están probados contra PostgreSQL (Anexo B).

| Parámetro (B) | Por defecto | Qué controla |
|---|---|---|
| `{ContractExpiryNoticeDays}` | 30 | Aviso antes de que venza un contrato |
| `{DemandSlotMinutes}` | 30 | Franja de la necesidad de personal |
| `{ClockInWindowMinutes}` | 60 | Distancia máxima para casar un marcaje con un turno |
| `{MissingClockOutGraceMinutes}` | 120 | Espera tras el fin del turno antes de marcar «falta la salida» |
| `{MaxOpenHours}` | 16 | Lo mismo, cuando no hay turno |
| `{ClockToleranceMinutes}` | 5 | Diferencia con el turno que no se considera incidencia |
| `{BreakIsPaid}` | `false` | Si la pausa cuenta como trabajada |
| `{SelfClockInAllowed}` | `true` | Si se puede marcar desde el móvil |
| `{TeamRosterVisible}` | `true` | Si el empleado ve el cuadrante publicado de sus compañeros |

Los límites de jornada **no** están aquí: viven en `LaborRuleSet`, porque dependen del país y de la fecha.

---

## 6. Módulo Payroll

Esquema `payroll`. **Todo este capítulo es alcance C.**

### 6.1 Remuneración

`Compensation` dice cuánto cobra la persona desde una fecha: por hora o por mes, con cuatro decimales. Cambiarla crea una vigencia nueva. Se aplica la tarifa **vigente en la fecha operativa del turno**: si el aumento entra el 16 de mayo, el turno del 15 que acaba a las 00:45 del 16 se paga con la tarifa anterior.

Cada persona pertenece a un **grupo de pago**: mismo país, moneda y frecuencia (semanal, quincenal o mensual).

### 6.2 Conceptos

| Lado | Ejemplos | Quién lo paga |
|---|---|---|
| **Devengo** | Horas, salario mensual, recargo nocturno, festivo, extra, transporte, gratificación, ajuste retroactivo | — |
| **Deducción** | Aporte del empleado a la seguridad social, impuesto, anticipo, arrastre, embargo | El empleado |
| **Aporte del empleador** | Seguridad social patronal, formación, riesgos laborales | La empresa; no afecta al neto |

Cada concepto declara su método de cálculo, a qué bases alimenta, su prioridad si es deducción y si es obligatorio.

### 6.3 Periodo y corrida

Un **periodo** es un rango de fechas de un grupo de pago. Dentro hay una corrida **ordinaria** y, si hace falta, **extraordinarias** (liquidaciones, gratificaciones).

| Paso | Quién | Qué ocurre |
|---|---|---|
| Preparar | Analista | Revisa horas pendientes, altas, bajas y ajustes |
| Calcular | Sistema | Toma una foto de las entradas y calcula persona a persona |
| Revisar | Analista | Mira variaciones contra el periodo anterior y resuelve los casos marcados |
| Enviar | Analista | La corrida queda bloqueada para edición |
| Aprobar o devolver | **Otra persona** | Aprueba *ese* cálculo, o lo devuelve con un motivo |
| Cerrar | Aprobador | Se emiten y numeran los recibos. Desde aquí nada se edita |
| Pagar | Analista | Se exporta la lista y se registra el resultado |

### 6.4 Recalcular sin miedo

Tres mecanismos, que juntos resuelven casi todos los casos raros:

1. **Huella de las entradas.** Al calcular se guarda un *hash* de horas, salarios, ajustes y versión del paquete. Si algo cambia, la huella no coincide y la corrida no se puede enviar ni aprobar hasta recalcular.
2. **Número de cálculo.** Cada recálculo lo sube en uno. Se aprueba un número concreto: si entretanto alguien recalculó, la aprobación falla.
3. **Recalcular sustituye.** Borra el borrador y lo vuelve a escribir. Nunca suma encima.

### 6.5 Neto que no alcanza

El neto nunca es negativo. Primero van las deducciones obligatorias. Después las demás, por prioridad, con un límite sobre lo que queda (`{MaxOtherDeductionPercent}`). Lo que no cabe se **arrastra** al siguiente recibo. Si ni siquiera caben las obligatorias, el recibo se marca para revisar y la corrida no avanza.

### 6.6 Corregir lo que ya se pagó

Un periodo cerrado no se reabre. La corrección entra como **ajuste** en el periodo abierto, indicando de cuál viene. Primero, manual y aprobado por otra persona; más adelante (`Could`), automático: recalcular el periodo original con los datos corregidos y pagar la diferencia.

### 6.7 Salida del empleado

La liquidación va en una corrida extraordinaria: salario pendiente, vacaciones no disfrutadas, parte proporcional de los pagos adicionales y deudas vivas. El paquete de país dice qué conceptos aplican. La **indemnización**, si la hay, se introduce a mano con el documento del asesor: depende del motivo de la salida y es donde más se litiga.

### 6.8 Pago y contabilidad

- **El sistema no mueve dinero.** Genera la lista de pagos, y alguien registra qué se pagó y qué falló. No guarda cuentas bancarias.
- «Pagado» no es un estado de la corrida, sino lo que dicen sus órdenes de pago. Así la corrida cerrada es inmutable de verdad.
- Al cerrar se genera un **asiento** por complejo, con debe igual a haber, exportable a la contabilidad que use la empresa.

### 6.9 Parámetros

| Parámetro (C) | Por defecto | Qué controla |
|---|---|---|
| `{MaxOtherDeductionPercent}` | 30 % (valor de ejemplo) | Parte del neto disponible que se puede descontar por anticipos y similares |
| `{VarianceAlertPercent}` | 25 % | Variación contra el periodo anterior que obliga a una explicación |
| `{MinGroupSizeForCost}` | 5 | Mínimo de personas para mostrar un coste agregado |
| `{PackDateBasis}` | Último día del periodo | Con qué fecha se elige el paquete de país |
| `{RetroUsesOriginalPack}` | `true` | Si un ajuste automático usa las reglas del periodo original |

---

## 7. Motores de cálculo

Son **dos**, y solo el primero existe en B:

```mermaid
flowchart LR
    W[Jornadas aprobadas] --> K[Clasificador de minutos<br/>alcance B]
    L[Reglas laborales<br/>y festivos] --> K
    K --> X[Prenómina CSV<br/>alcance B]
    K --> M[Motor de nómina<br/>alcance C]
    S[Remuneraciones<br/>y ajustes] --> M
    Q[Paquete de país] --> M
    M --> R[Recibos con traza<br/>alcance C]
```

Los dos son **funciones puras**: reciben datos y devuelven datos. No leen la base de datos, ni el reloj, ni la configuración. Es lo que permite probarlos con miles de casos generados en segundos.

### 7.1 Clasificador de minutos (B)

**Entrada:** jornadas aprobadas de una persona, zona horaria de cada complejo, reglas laborales vigentes y festivos. **Salida:** minutos por cubeta y jornada.

| Cubeta | Qué cuenta | Reloj que manda |
|---|---|---|
| `WORKED` | Todos los minutos trabajados, sin la pausa no pagada | Instantes UTC |
| `NIGHT` | Los que caen en la franja nocturna | Hora **local** del complejo |
| `HOLIDAY` | Los que caen en un festivo | **Fecha natural** local |
| `OVERTIME` | Los que pasan de los ordinarios del día | **Fecha operativa** |

Tres cosas que se suelen hacer mal:

1. **Las cubetas se solapan.** `NIGHT` no se resta de `WORKED`: una hora puede ser nocturna, festiva y extra a la vez. Son etiquetas, no un reparto.
2. **Hay dos calendarios.** El turno del miércoles 19 de 20:00 a 01:00 pertenece entero al **19** para el periodo y las horas extra. Pero su última hora es del **20**, y si ese día es festivo, esa hora es festiva.
3. **La duración se mide en UTC.** El día del cambio de hora, un turno de 22:00 a 04:00 no dura 6 horas:

| Turno en `Europe/Madrid` | Reloj de pared | Duración real |
|---|---|---|
| 30 → 31 oct 2027 (se atrasa) | 22:00–04:00 | **7 h** |
| 27 → 28 mar 2027 (se adelanta) | 22:00–04:00 | **5 h** |

**Algoritmo:** quitar la pausa, cortar cada tramo en los puntos donde el reloj local cruza las 00:00 o el inicio o fin de la franja nocturna, etiquetar cada trozo y sumar. Las horas extra son los **últimos** minutos del día operativo.

**Cómo probarlo:** una segunda implementación, lenta y evidente, que recorre minuto a minuto. Las dos deben coincidir siempre. Es una prueba de propiedades fácil de explicar en una entrevista, y así se verificó el ejemplo de §7.6.

### 7.2 Motor de nómina: orden de cálculo (C)

El orden es fijo. Un concepto solo puede depender de pasos anteriores.

| Paso | Qué se calcula | Detalle |
|---|---|---|
| 0 | Foto de entradas | Horas, tarifas, ajustes, arrastres, contrato y paquete. Se guarda su huella |
| 1 | Devengos | Una línea por concepto, tarifa y complejo |
| 2 | Bases | Suma de los devengos que declaran alimentarlas, con su tope |
| 3 | Aportes del empleado | Porcentaje de su base |
| 4 | Base imponible | La base de impuesto menos lo que el paquete diga que se resta |
| 5 | Impuesto | Por tramos |
| 6 | Otras deducciones | Por prioridad y con límite; lo que no cabe se arrastra |
| 7 | **Neto** | Devengos − deducciones. Nunca negativo |
| 8 | Aportes del empleador | No afectan al neto |
| 9 | Coste | Devengos + aportes del empleador, repartido por complejo |

### 7.3 Paquete de país (C)

Un documento con versión y fechas de vigencia. Una vez publicado no se edita. Usa un conjunto **cerrado** de métodos:

| Método | Parámetros | Para qué |
|---|---|---|
| `HoursTimesRate` | cubeta, factor | Horas ordinarias y recargos |
| `PeriodSalary` | forma de prorratear | Salario mensual |
| `FixedAmount` | importe, por día o por periodo | Transporte, dietas |
| `PercentOfBase` | base, porcentaje, si ignora el tope | Aportes |
| `BracketTable` | base, tramos | Impuesto progresivo |
| `Manual` | — | Ajustes, anticipos, indemnización |

**No admite fórmulas escritas a mano.** Un lenguaje de fórmulas parece más flexible, pero es otro proyecto: hay que analizarlo, asegurarlo, probarlo y explicarlo. Con seis métodos se cubre el ejemplo entero, y si un país pide otro, se añade en código, con sus pruebas.

Al publicar se valida: códigos únicos, bases existentes, tramos contiguos y crecientes con el último abierto, sin ciclos, y una **nota de fuente**. Si no está marcado como ficticio, exige además el nombre de quien lo revisó.

### 7.4 Redondeo

- Se redondea **una vez por línea**, al final de su cálculo, con el modo y el incremento del paquete.
- Los totales suman líneas ya redondeadas. Así lo que se ve en el recibo cuadra sumando con una calculadora.
- Tarifas con cuatro decimales, importes con dos (o ninguno, según la moneda). Siempre `decimal`, nunca `double`.
- Al repartir un total entre complejos, el céntimo que sobra va al que tenía el **resto mayor**. La suma es siempre exacta.

### 7.5 Traza de cada línea

Cada línea guarda de dónde sale. Es lo que convierte «¿por qué cobré esto?» en una consulta y no en una investigación:

```json
{
  "concept": "NIGHT", "method": "HoursTimesRate", "pack": "ZZ-DEMO v1", "cinema": "CTR",
  "inputs": { "minutes": 450, "rate": "10.5000", "factor": "0.20" },
  "sources": [
    { "businessDate": "2027-05-19", "minutes": 180 },
    { "businessDate": "2027-05-20", "minutes": 60 },
    { "businessDate": "2027-05-31", "minutes": 210 }
  ],
  "formula": "450 × 10,50 × 0,20 / 60", "unrounded": "15.7500", "amount": "15.75"
}
```

### 7.6 Ejemplo completo con valores ficticios

> 🧪 **EJEMPLO FICTICIO.** El país `ZZ`, la persona, las tarifas, los porcentajes, los topes, los tramos y los límites de jornada están inventados y redondeados para que se sigan a mano. **No corresponden a ningún país.** `XTS` es el código que ISO 4217 reserva para pruebas.

**Reglas laborales de `ZZ`:** noche de 22:00 a 06:00 · hasta 8 h ordinarias por día · descanso mínimo de 12 h · máximo 9 h al día y 45 a la semana · festivo: jueves 20 de mayo.

**Paquete `ZZ-DEMO v1`:**

```json
{
  "name": "ZZ-DEMO", "version": 1, "currency": "XTS", "fictitious": true,
  "rounding": { "mode": "HalfUp", "increment": "0.01" },
  "bases": {
    "SOCIAL": { "cap": { "amount": "2500.00", "per": "Month" } },
    "TAX":    { "minus": ["SOC"] }
  },
  "concepts": [
    { "code": "BASIC",      "side": "Earning",   "method": "HoursTimesRate", "bucket": "WORKED",   "factor": "1.00", "feeds": ["SOCIAL", "TAX"] },
    { "code": "NIGHT",      "side": "Earning",   "method": "HoursTimesRate", "bucket": "NIGHT",    "factor": "0.20", "feeds": ["SOCIAL", "TAX"] },
    { "code": "HOLIDAY",    "side": "Earning",   "method": "HoursTimesRate", "bucket": "HOLIDAY",  "factor": "0.50", "feeds": ["SOCIAL", "TAX"] },
    { "code": "OVERTIME",   "side": "Earning",   "method": "HoursTimesRate", "bucket": "OVERTIME", "factor": "0.50", "feeds": ["SOCIAL", "TAX"] },
    { "code": "TRANSPORT",  "side": "Earning",   "method": "FixedAmount", "amount": "2.50", "per": "WorkedDay", "feeds": [] },
    { "code": "RETRO",      "side": "Earning",   "method": "Manual", "feeds": ["SOCIAL", "TAX"] },
    { "code": "SOC",        "side": "Deduction", "method": "PercentOfBase", "base": "SOCIAL", "rate": "0.05", "mandatory": true, "priority": 10 },
    { "code": "INCOME_TAX", "side": "Deduction", "method": "BracketTable", "base": "TAX", "mandatory": true, "priority": 20,
      "brackets": [ { "upTo": "500.00", "rate": "0.00" }, { "upTo": "1500.00", "rate": "0.10" }, { "upTo": null, "rate": "0.20" } ] },
    { "code": "ADVANCE",    "side": "Deduction", "method": "Manual", "mandatory": false, "priority": 50 },
    { "code": "SOC_ER",     "side": "Employer",  "method": "PercentOfBase", "base": "SOCIAL", "rate": "0.10" },
    { "code": "TRAINING",   "side": "Employer",  "method": "PercentOfBase", "base": "SOCIAL", "uncapped": true, "rate": "0.01" }
  ]
}
```

**Ana Ficticia**, acomodadora por horas en dos complejos: Centro (`CTR`, su sede) y Norte (`NTE`). Tarifa de 10,00 hasta el 15 de mayo de 2027 y **10,50 desde el 16**. Periodo: mayo de 2027. Además, un ajuste de abril (1,5 h olvidadas × 10,00 = 15,00) y un anticipo de 100,00.

**Paso 1 — Clasificar (alcance B).** Minutos por turno:

| Fecha operativa | Complejo | Horario | `WORKED` | `NIGHT` | `HOLIDAY` | `OVERTIME` | Tarifa |
|---|---|---|---|---|---|---|---|
| sáb 1 | CTR | 16:00–22:00 | 360 | 0 | 0 | 0 | 10,00 |
| dom 2 | CTR | 15:00–21:00 | 360 | 0 | 0 | 0 | 10,00 |
| sáb 8 | CTR | 18:00–00:45 | 405 | 165 | 0 | 0 | 10,00 |
| dom 9 | CTR | 16:00–22:20 | 380 | 20 | 0 | 0 | 10,00 |
| vie 14 | NTE | 17:00–23:10 | 370 | 70 | 0 | 0 | 10,00 |
| sáb 15 | NTE | 16:00–22:00 | 360 | 0 | 0 | 0 | 10,00 |
| dom 16 | CTR | 15:00–21:00 | 360 | 0 | 0 | 0 | 10,50 |
| mié 19 | CTR | 20:00–01:00 | 300 | 180 | **60** | 0 | 10,50 |
| jue 20 (festivo) | CTR | 17:00–23:00 | 360 | 60 | 360 | 0 | 10,50 |
| sáb 22 | CTR | 12:00–21:30, pausa 16:00–16:30 | 540 | 0 | 0 | **60** | 10,50 |
| dom 23 | NTE | 16:00–22:05 | 365 | 5 | 0 | 0 | 10,50 |
| sáb 29 | CTR | 16:00–22:00 | 360 | 0 | 0 | 0 | 10,50 |
| lun 31 | CTR | 19:00–01:30 (acaba en junio) | 390 | 210 | 0 | 0 | 10,50 |
| **Total** | | **13 turnos** | **4.910** | **710** | **420** | **60** | |

**En B el proceso termina aquí**, con este archivo:

```csv
employee_number,business_date_from,business_date_to,cinema,bucket,quantity,unit
E1,2027-05-01,2027-05-31,CTR,WORKED,3815,min
E1,2027-05-01,2027-05-31,CTR,NIGHT,635,min
E1,2027-05-01,2027-05-31,CTR,HOLIDAY,420,min
E1,2027-05-01,2027-05-31,CTR,OVERTIME,60,min
E1,2027-05-01,2027-05-31,NTE,WORKED,1095,min
E1,2027-05-01,2027-05-31,NTE,NIGHT,75,min
```

**Paso 2 — Devengos (alcance C, desde aquí).** Importe = minutos × tarifa × factor ÷ 60, redondeado por línea:

| Concepto | Complejo | Minutos | Tarifa | Factor | Importe |
|---|---|---|---|---|---|
| `BASIC` | CTR | 1.505 | 10,00 | 1,00 | 250,83 |
| `BASIC` | NTE | 730 | 10,00 | 1,00 | 121,67 |
| `BASIC` | CTR | 2.310 | 10,50 | 1,00 | 404,25 |
| `BASIC` | NTE | 365 | 10,50 | 1,00 | 63,88 |
| `NIGHT` | CTR | 185 | 10,00 | 0,20 | 6,17 |
| `NIGHT` | NTE | 70 | 10,00 | 0,20 | 2,33 |
| `NIGHT` | CTR | 450 | 10,50 | 0,20 | 15,75 |
| `NIGHT` | NTE | 5 | 10,50 | 0,20 | 0,18 |
| `HOLIDAY` | CTR | 420 | 10,50 | 0,50 | 36,75 |
| `OVERTIME` | CTR | 60 | 10,50 | 0,50 | 5,25 |
| `TRANSPORT` | CTR | 10 días | 2,50 | — | 25,00 |
| `TRANSPORT` | NTE | 3 días | 2,50 | — | 7,50 |
| `RETRO` (abril) | CTR | — | — | — | 15,00 |
| **Total devengado** | | | | | **954,56** |

**Pasos 3 a 7 — Bases, deducciones y neto:**

| Paso | Cálculo | Resultado |
|---|---|---|
| Base social | 954,56 − 32,50 de transporte; no llega al tope de 2.500 | 922,06 |
| `SOC` | 922,06 × 5 % = 46,103 | **46,10** |
| Base de impuesto | 922,06 − 46,10 | 875,96 |
| `INCOME_TAX` | 500 × 0 % + 375,96 × 10 % = 37,596 | **37,60** |
| Disponible | 954,56 − 46,10 − 37,60 | 870,86 |
| `ADVANCE` | 100,00; cabe en el límite del 30 % (261,26) | **100,00** |
| **Neto** | 954,56 − 183,70 | **770,86** |

**Pasos 8 y 9 — Coste y asiento:**

| Aporte del empleador | Cálculo | Importe |
|---|---|---|
| `SOC_ER` | 922,06 × 10 % | 92,21 |
| `TRAINING` | 922,06 × 1 % | 9,22 |

| Complejo | Devengos | Aportes repartidos | Coste |
|---|---|---|---|
| Centro | 759,00 | 80,74 | 839,74 |
| Norte | 195,56 | 20,69 | 216,25 |
| **Total** | **954,56** | **101,43** | **1.055,99** |

El reparto va en proporción a la base social de cada complejo (734,00 y 188,06): 80,7427 y 20,6873. Truncando faltaría un céntimo, y va a Norte, que tiene el resto mayor.

| Asiento | Debe | Haber |
|---|---|---|
| Gasto de personal (Centro 759,00 · Norte 195,56) | 954,56 | |
| Aportes de la empresa (Centro 80,74 · Norte 20,69) | 101,43 | |
| Neto por pagar | | 770,86 |
| Seguridad social por pagar (46,10 + 92,21) | | 138,31 |
| Formación por pagar | | 9,22 |
| Impuesto retenido por pagar | | 37,60 |
| Anticipos al personal | | 100,00 |
| **Total** | **1.055,99** | **1.055,99** |

### 7.7 Ejemplos cortos para las pruebas

Todos con el paquete ficticio.

| Caso | Entrada | Resultado |
|---|---|---|
| **Tope y tercer tramo** | 160 h × 20,00 = 3.200,00 | `SOC` 125,00 (sobre 2.500) · base de impuesto 3.075,00 · `INCOME_TAX` 415,00 · `TRAINING` 32,00 (sin tope) · **neto 2.660,00** |
| **Anticipo que no cabe** | Devengado 200,00; anticipo de 120,00 | `SOC` 10,00 · impuesto 0 · disponible 190,00 · se descuenta el 30 % = 57,00 · **se arrastran 63,00** · neto 133,00 |
| **Mensual con salida el 17 de mayo, días naturales** | 1.800,00 × 17 ÷ 31 | 987,10 |
| **El mismo, con mes de 30 días** | 1.800,00 × 17 ÷ 30 | 1.020,00 |

Los dos últimos muestran por qué el prorrateo va en el paquete y no en el código: la misma salida cambia 32,90 según la convención.

### 7.8 Qué suele variar entre países

> ⚠️ **Pendiente de validar.** Tabla escrita de memoria, como lista de temas que preguntar. No lleva cifras a propósito. Cada celda se comprueba con la fuente oficial y con un contador o asesor laboral antes de programar nada.

| País | Impuesto y seguridad social | Pagos adicionales | Entrega electrónica |
|---|---|---|---|
| **México** | ISR, IMSS, INFONAVIT | Aguinaldo, prima vacacional, PTU | CFDI de nómina |
| **Colombia** | Retención en la fuente, salud, pensión, ARL, parafiscales | Prima de servicios, cesantías e intereses, auxilio de transporte | Nómina electrónica (DIAN), PILA |
| **España** | IRPF, cotizaciones a la Seguridad Social | Pagas extraordinarias, según convenio | Comunicación de bases y cuotas; registro de jornada |
| **Argentina** | Ganancias, aportes y contribuciones | SAC | Libro de Sueldos Digital |
| **Chile** | Impuesto único, AFP, salud, seguro de cesantía | Gratificación | Libro de Remuneraciones Electrónico |
| **Perú** | Quinta categoría, ONP o AFP, EsSalud | Gratificaciones, CTS | Planilla electrónica |
| **República Dominicana** | ISR, aportes a la TSS | Salario de Navidad | Archivo mensual de la TSS. Las reglas de jornada, en §7.9 |

| Tema | Qué preguntar | Afecta a |
|---|---|---|
| Frecuencia de pago | ¿Semanal, quincenal, mensual? ¿Impuesto por periodo o acumulado en el año? | Payroll |
| Franja nocturna | ¿De qué hora a qué hora? ¿Se paga por hora o por jornada completa? | **B** y C |
| Horas extra | ¿Por día, por semana o las dos? ¿Con varios niveles? | **B** y C |
| Domingos y festivos | ¿Se pagan distinto o se compensan con descanso? ¿Hay festivos regionales? | **B** y C |
| Menores | Edad mínima, horario, permisos y trabajos prohibidos. ¿Influye la clasificación de la película? | **B** |
| Descanso y topes | Entre turnos, semanal, pausas dentro del turno | **B** |
| Registro de jornada | ¿Obligatorio? ¿Con qué formato y conservación? | **B** |
| Preaviso del cuadrante | ¿Hay un mínimo? ¿Se compensa el cambio tardío? | **B** |
| Datos personales y de salud | Base legal, conservación, acceso del trabajador | **B** y C |
| Vacaciones | Días, acumulación, caducidad, pago al salir | C |
| Topes y tramos | Con qué índice se actualizan y cada cuánto | C |
| Convenio colectivo | ¿Hay uno del sector de exhibición? | C |
| Liquidación | Conceptos según el motivo de salida, plazos | C |

### 7.9 Reglas de República Dominicana

> ⚠️ Del Código de Trabajo (Ley 16-92), **según lo que citaba un buscador**, sin abrir el texto oficial. Varias copias coinciden. Un abogado laboral las confirma antes de usarlas en un negocio real. Fuentes en [08 §10](08-republica-dominicana-y-erp.md#10-fuentes).

| Regla | Valor | Artículo | Parámetro |
|---|---|---|---|
| Jornada normal | 8 h al día y 44 a la semana | 147 | `ordinary_daily_minutes` 480, `ordinary_weekly_minutes` 2640 |
| Horas extra | +35 % hasta 68 h semanales; +100 % a partir de ahí | 203 | `second_tier_weekly_minutes` 4080 |
| Noche | De 21:00 a 7:00 | 149 | `night_from`, `night_to` |
| Jornada mixta | Con menos de 3 h de noche no es nocturna; con 3 h o más, **lo es entera** | 149 | `night_shift_from_minutes` 180 |
| Recargo nocturno | +15 % | 204 | Solo se clasifica: el importe lo pone la nómina |
| Festivo trabajado | +100 % | 205 | Igual |
| Descanso semanal | 36 h seguidas | 163 | `min_weekly_rest_minutes` 2160 |
| Descanso entre turnos, horario de menores y tope de horas extra | **No los encontré** | — | Se dejan los valores ficticios, marcados |

**Qué cambia en el clasificador** (§7.1):

| Turno | Regla genérica: noche por minutos | Regla de RD |
|---|---|---|
| 16:00–23:59 | 179 min de noche | 0: es jornada mixta |
| 16:00–00:00 | 180 min de noche | **480: el turno entero es nocturno** |
| 20:00–01:00 | 240 min de noche | **300: entero** |

| Semana | Extra al 35 % | Extra al 100 % |
|---|---:|---:|
| 6 días de 8 h (48 h) | 4 h | — |
| Un día de 10 h y cuatro de 8 h (42 h) | 2 h, por el día | — |
| 6 días de 12 h (72 h) | 24 h | 4 h |

Dos lecturas por confirmar: que en la jornada mixta las horas de noche no llevan recargo, y que el umbral se mide por día operativo si alguien hace dos turnos. Las dos son un parámetro o una línea.

```csharp
public static List<WeekMinutes> Classify(IEnumerable<WeekEntry> entries, WeekRules rules, IReadOnlySet<DateOnly> holidays)
{
    var result = new List<WeekMinutes>(); int week = 0, ordinary = 0;           // acumulados de la semana
    foreach (var day in entries.GroupBy(e => e.BusinessDate).OrderBy(g => g.Key))
    {
        var parts = day.OrderBy(e => e.InUtc).Select(e => (e.Id, M: Measure(e, rules, holidays))).ToList();
        var nightToday = parts.Sum(p => p.M.Night); var today = 0;
        foreach (var (id, m) in parts)
        {
            // Con umbral, la jornada es nocturna entera o no lo es
            var night = rules.NightShiftFromMinutes is { } from ? (nightToday >= from ? m.Worked : 0) : m.Night;
            var daily = Over(today, m.Worked, rules.OrdinaryDailyMinutes);      // pasa del día
            var normal = m.Worked - daily;                                      // lo que ya es extra por día no cuenta otra vez
            var weekly = Over(ordinary, normal, rules.OrdinaryWeeklyMinutes);   // pasa de la semana
            var second = Over(week, m.Worked, rules.SecondTierWeeklyMinutes);   // parte de las extra con el recargo mayor
            today += m.Worked; week += m.Worked; ordinary += normal;
            result.Add(new(id, m.Worked, night, m.Holiday, daily + weekly, Math.Min(second, daily + weekly)));
        }
    }
    return result;
}
static int Over(int before, int minutes, int limit) => Math.Max(0, before + minutes - limit) - Math.Max(0, before - limit);
```

`Measure` es el recorrido de §18.5 sin cambios. `Overtime2` es la parte de `Overtime` que lleva el recargo mayor. **Probado:** los casos de las dos tablas y 6.000 semanas al azar iguales a una versión que recorre minuto a minuto.

**En el cuadrante:** si a un turno le faltan o le sobran 30 minutos o menos para cruzar el umbral, se avisa: «Terminando a las 23:45, este turno no sería nocturno». Es una ayuda, no un bloqueo.

---

## 8. Máquinas de estado

### 8.1 Empleado (calculada) · B

```mermaid
stateDiagram-v2
    [*] --> Upcoming: contrato firmado con inicio futuro
    Upcoming --> Active: llega la fecha de inicio
    Active --> OnLeave: empieza una ausencia aprobada
    OnLeave --> Active: termina la ausencia
    Active --> Former: pasa el último día
    OnLeave --> Former: pasa el último día
    Former --> Upcoming: readmisión con contrato nuevo
```

Nadie ejecuta estas transiciones: son el resultado de mirar contratos y ausencias en una fecha.

### 8.2 Contrato · B

```mermaid
stateDiagram-v2
    [*] --> Draft: preparar
    Draft --> Signed: firmar, sin solape con otro
    Draft --> [*]: borrar
    Signed --> Signed: cerrar vigencia por cambio o baja
    Signed --> Voided: anular, solo sin horas aprobadas
    Voided --> [*]
```

### 8.3 Cuadrante y turno · B

```mermaid
stateDiagram-v2
    state Cuadrante {
        [*] --> Draft
        Draft --> Published: publicar y avisar
        Published --> Published: volver a publicar, versión + 1
    }
    state Turno {
        [*] --> SDraft
        SDraft: Draft
        SPublished: Published
        SDraft --> SPublished: se publica el cuadrante
        SDraft --> [*]: borrar
        SPublished --> SPublished: cambiar o reasignar, avisa
        SPublished --> Cancelled: cancelar con motivo, avisa
        Cancelled --> [*]
    }
```

«Vacante» no es un estado: es un turno sin persona, en cualquiera de ellos. «No se presentó» tampoco: es un turno publicado que terminó sin jornada.

### 8.4 Jornada trabajada · B

```mermaid
stateDiagram-v2
    [*] --> Open: marca la entrada
    Open --> PendingReview: marca la salida
    Open --> Incomplete: pasa el margen sin salida
    Incomplete --> PendingReview: se añade la salida con motivo
    PendingReview --> Approved: otra persona aprueba
    PendingReview --> Discarded: marcaje erróneo, con motivo
    Incomplete --> Discarded: marcaje erróneo, con motivo
    Approved --> PendingReview: reabrir con motivo
```

Reabrir una jornada ya exportada es válido. La diferencia sale sola en la siguiente exportación (§5.10).

### 8.5 Ausencia · B

```mermaid
stateDiagram-v2
    [*] --> Requested: la pide el empleado o la registra RRHH
    Requested --> Approved: aprueba otra persona y los turnos pasan a vacantes
    Requested --> Rejected: con motivo
    Requested --> Cancelled: la retira
    Approved --> Cancelled: antes de empezar, o por RRHH con motivo
    Rejected --> [*]
    Cancelled --> [*]
```

Cancelar una ausencia aprobada **no** devuelve los turnos: puede que ya los tenga otra persona. El cuadrante lo señala y decide el gerente.

### 8.6 Corrida de nómina · C

```mermaid
stateDiagram-v2
    [*] --> Draft: abrir
    Draft --> Calculating: calcular
    Calculating --> Calculated: terminó, con o sin recibos por revisar
    Calculating --> Failed: error del proceso
    Failed --> Calculating: reintentar
    Calculated --> Calculating: recalcular, número + 1
    Calculated --> PendingApproval: enviar, sin pendientes ni cambios
    PendingApproval --> Calculated: devolver con motivo
    PendingApproval --> Approved: aprueba otra persona ese número
    Approved --> Calculated: devolver antes de cerrar
    Approved --> Closed: cerrar y emitir recibos
    Draft --> Voided: anular
    Calculated --> Voided: anular
    Closed --> [*]
    Voided --> [*]
```

`Closed` no tiene salida. No existe «reabrir».

### 8.7 Periodo, recibo y orden de pago · C

```mermaid
stateDiagram-v2
    state Periodo {
        [*] --> Open
        Open --> PClosed: ordinaria cerrada y ninguna extraordinaria viva
        PClosed: Closed
        PClosed --> [*]
    }
    state Recibo {
        [*] --> RDraft
        RDraft: Draft
        RDraft --> NeedsReview: no caben las obligatorias, falta un dato
        NeedsReview --> RDraft: recalcular tras corregir
        RDraft --> Issued: se cierra la corrida
        Issued --> [*]
    }
    state Orden_de_pago {
        [*] --> Pending
        Pending --> Sent: exportada
        Sent --> Paid: registrada como pagada
        Sent --> Failed: rechazada, se crea otra
        Paid --> [*]
        Failed --> [*]
    }
```

---

## 9. Catálogo de reglas de negocio

**146 reglas:** 75 de alcance B y 71 que solo existen en C. La prioridad es relativa a su alcance.

### 9.1 Personas, contratos y accesos

| ID | Alc. | Regla | Justificación | Prioridad | Dónde vive |
|---|---|---|---|---|---|
| RN-HR-001 | B | Un empleado es una **persona**, no un usuario. Puede existir sin cuenta y sigue existiendo cuando pierde el acceso. | Hay personal que no usa el sistema, y usuarios que no son personal. | Must | Agregado:Employee |
| RN-HR-002 | B | Una cuenta se vincula como máximo a un empleado, y un empleado a una cuenta. | Un marcaje o un recibo tiene un solo titular. | Must | Agregado:Employee + **BD** (única) |
| RN-HR-003 | B | Vincular una cuenta es una acción **manual** de `HrManager`, con el correo de la cuenta verificado. Nunca ocurre sola porque coincidan los correos. | Quien se registre con el correo de otro vería sus turnos y, en C, sus recibos. | Must | App + consulta a Users |
| RN-HR-004 | B | Documento único por país y tipo. Quien vuelve recupera su ficha, con un contrato `Rehire`. | Dos fichas parten el historial y permiten dos contratos a la vez. | Must | **BD** (única) + App |
| RN-HR-005 | B | Los datos sensibles van en otra tabla, con el permiso `employees.sensitive`. El cuadrante solo sabe si la persona es menor. | Mínimo privilegio. Para armar turnos no hace falta la fecha de nacimiento. | Must | BD (tabla aparte) + autorización |
| RN-HR-006 | B | La situación (`Upcoming`, `Active`, `OnLeave`, `Former`) se **calcula** a partir de contratos y ausencias en la fecha consultada. | Un estado guardado se queda viejo si falla la tarea que lo cambia. | Must | Agregado:Employee |
| RN-HR-007 | B | Dos contratos firmados de la misma persona no se solapan ni un día. Los borradores sí pueden. | Dos contratos vigentes dan dos jornadas y dos puestos contradictorios. | Must | Agregado:Contract + **BD** (`EXCLUDE`) |
| RN-HR-008 | B | Cambiar puesto o jornada crea una **versión nueva** desde una fecha y cierra la anterior el día previo, en la misma transacción. | Las horas de marzo se juzgan con el contrato de marzo. | Must | Agregado:Contract |
| RN-HR-009 | B | Un contrato temporal o de temporada exige fecha de fin. Se avisa `{ContractExpiryNoticeDays}` días antes. | Un contrato vencido por descuido tiene consecuencias legales. | Must (el aviso, Should) | Agregado:Contract + BD (`CHECK`) |
| RN-HR-010 | B | Un contrato firmado no se edita. Se anula solo si no hay horas aprobadas en su vigencia. | Con horas hechas, el contrato existió: se cierra, no se borra. | Must | Agregado:Contract |
| RN-HR-011 | B | No se firma un contrato si la persona no llega a la edad mínima del juego de reglas en la fecha de inicio. | Trabajo infantil. | Must | ServicioDominio:LaborRules |
| RN-HR-012 | B | Una persona trabaja solo en complejos con asignación vigente. En cada momento tiene **una sola** sede. | Decide qué gerente la ve y aprueba sus ausencias. | Must | Agregado:Employee + **BD** (`EXCLUDE`) |
| RN-HR-013 | B | La baja laboral fija el último día, cierra el contrato, deja vacantes los turnos posteriores y cancela las ausencias futuras, todo en una transacción. | Un turno de alguien que ya no está es un hueco que nadie ve. | Must | App |
| RN-HR-014 | B | Tras el último día, los roles de personal se retiran **solos**. Con «retirar acceso ahora», en el momento. La cuenta de cliente se conserva. | Un acceso olvidado es un riesgo; la persona sigue pudiendo comprar entradas. | Must | App (tarea) + evento → Users |
| RN-HR-015 | B | El alta **no** otorga roles. HR propone el del puesto y lo asigna quien administra Users. | Un error de RRHH no debe crear permisos. | Must | UI + Users |
| RN-HR-016 | B | Al terminar una asignación se retiran los roles con alcance en ese complejo, y sus turnos posteriores allí quedan vacantes. | Mismo motivo que RN-HR-014, por complejo. | Must | App + evento → Users |
| RN-HR-017 | B | El motivo de la baja solo lo ve `HrManager`. No va en eventos, correos ni pantallas del gerente. | Dato delicado y sin utilidad fuera de RRHH. | Must | Autorización + contrato del evento |
| RN-HR-018 | B | Un empleado con historia no se borra nunca. | Sus horas son un registro que puede exigirse años después. | Must | Agregado:Employee |
| RN-HR-019 | C | Pasado el plazo legal de conservación, los datos personales se anonimizan y las horas se conservan. | Protección de datos. El plazo depende del país. | Could | App (tarea) |
| RN-HR-020 | C | De cada documento se guarda tipo, fecha y vencimiento, **no el archivo**. Se avisa antes de vencer. | Guardar identificaciones escaneadas multiplica el riesgo sin aportar nada a la demo. | Should | App |

### 9.2 Límites laborales

| ID | Alc. | Regla | Justificación | Prioridad | Dónde vive |
|---|---|---|---|---|---|
| RN-HR-021 | B | Descansos, topes, franja nocturna y reglas de menores salen de un **juego de reglas** por país y fecha. Ningún límite está en el código. | Cambian por ley y por país. | Must | Política:LaborRuleSet |
| RN-HR-022 | B | Un juego publicado no se edita: se publica otro con vigencia posterior. Lleva fuente obligatoria y la marca de ficticio, que se ve en pantalla. | Nadie debe tomar un valor de ejemplo por una norma. | Must | Agregado:LaborRuleSet + **BD** (`EXCLUDE`) |
| RN-HR-023 | B | Los festivos laborales son un calendario propio, por país y región, independiente del de tarifas. | «Miércoles de cine» no es festivo, y un festivo regional puede no cambiar el precio. | Must | Política:LaborHoliday |

### 9.3 Cuadrante y turnos

| ID | Alc. | Regla | Justificación | Prioridad | Dónde vive |
|---|---|---|---|---|---|
| RN-HR-024 | B | Hay un cuadrante por complejo y semana (lunes a domingo, por fecha operativa). | Es como se trabaja y se publica en un cine. | Must | Agregado:Roster + **BD** (única) |
| RN-HR-025 | B | El turno pertenece a la **fecha operativa** de su inicio, con el corte del complejo (05:00 por defecto), aunque termine al día siguiente. | Coherente con RN-SHW-011: la trasnoche del viernes la trabaja el turno del viernes. | Must | Agregado:Shift |
| RN-HR-026 | B | Los turnos se guardan en UTC y se muestran en la hora del complejo. La duración se calcula **siempre** en UTC. | El día del cambio de hora, restar horas de pared da una hora de más o de menos. | Must | VO:ShiftPeriod |
| RN-HR-027 | B | Una persona no tiene dos turnos que se solapen, **aunque sean en complejos distintos**. | Nadie está en dos sitios. Es el error típico cuando dos gerentes comparten plantilla. | Must | ServicioDominio:ShiftAssignment + **BD** (`EXCLUDE`) |
| RN-HR-028 | B | Entre el fin de un turno y el inicio del siguiente hay al menos el descanso mínimo. | Seguridad y ley. Cerrar a la 01:30 y abrir a las 10:00 es lo que hay que impedir. | Must | Misma restricción, con `rest_until` |
| RN-HR-029 | B | Acortar el descanso exige el permiso `roster.override` y un motivo, y queda auditado. Para menores no se permite. | En un estreno puede pasar; que quede escrito quién lo decidió. | Should | ServicioDominio:ShiftAssignment + BD (`CHECK`) |
| RN-HR-030 | B | El tiempo de un turno, sin la pausa no pagada, no supera el tope diario. | Ley y cansancio. | Must | ServicioDominio:LaborRules |
| RN-HR-031 | B | La suma semanal de la persona **en todos los complejos** no supera el tope. Se comprueba bloqueando su fila, dentro de la transacción. | Es una suma, así que `EXCLUDE` no sirve. Sin el bloqueo, dos gerentes a la vez se la saltan (probado: 3.000 minutos con un tope de 2.700). | Must | ServicioDominio:LaborRules + bloqueo de fila |
| RN-HR-032 | B | Los menores tienen su propio tope diario y una hora límite de salida, sin excepciones. | Ley. | Must | ServicioDominio:LaborRules |
| RN-HR-033 | B | Solo se asigna a quien ese día tiene contrato vigente, asignación al complejo y ninguna ausencia aprobada. | Evita turnos imposibles. | Must | ServicioDominio:ShiftAssignment |
| RN-HR-082 | B | Cada semana hay al menos un descanso seguido del mínimo del país (36 h en República Dominicana). Se mira con el último turno de la semana anterior y el primero de la siguiente. | Ley. Salir el sábado a las 23:00 y entrar el lunes a las 8:00 son 33 h: no llega. | Must | ServicioDominio:LaborRules |
| RN-HR-034 | B | Fuera de su disponibilidad, o en un puesto distinto del contrato: **aviso**, no bloqueo. | En un cine pequeño todos hacen de todo, y a veces ya se habló con la persona. | Should | UI + ServicioDominio |
| RN-HR-035 | B | Un turno puede quedar vacante. Se publica con aviso. | Primero se decide qué hace falta y después quién. | Must | Agregado:Shift |
| RN-HR-036 | B | La necesidad de personal se calcula desde las funciones no canceladas y el **aforo**, por puesto y franja de `{DemandSlotMinutes}`. Falta de gente = aviso. | Es el valor propio del módulo. Bloquear impediría publicar un día complicado. | Must | ServicioDominio:StaffingDemand |
| RN-HR-037 | B | Al publicar se guarda una huella de la necesidad. Si después cambia la programación, el cuadrante muestra «la programación cambió» y dónde falta o sobra gente. **Nunca** mueve turnos solo. | Una función añadida a última hora no puede cambiarle el turno a alguien sin que un humano lo decida. | Should | Agregado:Roster |
| RN-HR-038 | B | Publicar valida todo y devuelve **todos** los problemas juntos. | Corregir de uno en uno desespera. | Must | Agregado:Roster |
| RN-HR-039 | B | Publicar o cambiar turnos con menos preaviso que el del juego de reglas exige un motivo. | La vida del empleado, y en algunos lugares la ley. | Should | Agregado:Roster |
| RN-HR-040 | B | Cambiar un turno publicado avisa **solo** a los afectados. Publicado no se borra: se cancela. Un borrador sí se borra. | Menos ruido y un rastro de lo que se comunicó. | Must | Agregado:Shift + evento |
| RN-HR-041 | B | Un turno que ya empezó no se edita en el cuadrante. | Desde ahí manda lo que pasó: la asistencia. | Must | Agregado:Shift |
| RN-HR-042 | B | Editar exige la versión que se estaba viendo. Si cambió, se rechaza y se muestra la actual. | Dos personas sobre la misma semana es lo normal. | Must | Agregado:Shift (concurrencia optimista) |
| RN-HR-043 | B | Copiar la semana anterior crea un borrador. Quien no pueda ese día (contrato, ausencia, descanso) deja la vacante, con la lista de motivos. | Ahorra casi todo el trabajo repetido sin arrastrar errores. | Should | App |
| RN-HR-044 | C | Una permuta la acepta el compañero, la aprueba el gerente y vuelve a pasar todas las validaciones. | Entre la propuesta y la aprobación pueden cambiar los turnos. | Should | Agregado:ShiftSwap |
| RN-HR-045 | C | Con ventas suficientes, la necesidad puede calcularse con la ocupación prevista en vez del aforo. | Más ajustado, pero exige historia de ventas. | Could | ServicioDominio:StaffingDemand |

### 9.4 Asistencia

| ID | Alc. | Regla | Justificación | Prioridad | Dónde vive |
|---|---|---|---|---|---|
| RN-HR-046 | B | Un marcaje no se edita ni se borra. Corregirlo es **añadir** otro que lo sustituye, con motivo y autor. | Es una prueba. Si se puede reescribir, no vale. | Must | Agregado:WorkEntry + **BD** (*trigger*) |
| RN-HR-047 | B | El mismo marcaje enviado dos veces cuenta una. | Doble toque y mala cobertura. | Must | **BD** (`client_request_id` único) |
| RN-HR-048 | B | Una persona tiene como máximo una jornada abierta en toda la cadena. | Marcar en Norte sin haber salido de Centro es una incidencia, no dos jornadas. | Must | **BD** (índice único parcial) |
| RN-HR-049 | B | El marcaje se casa con el turno de la persona en ese complejo más cercano, dentro de `{ClockInWindowMinutes}`. Sin turno se acepta como «trabajo sin turno». | Quien vino a cubrir una falta trabajó de verdad. | Must | ServicioDominio:EntryMatcher |
| RN-HR-050 | B | Si falta la salida, la jornada pasa a `Incomplete` tras `{MissingClockOutGraceMinutes}` o `{MaxOpenHours}`. **Nunca se completa sola.** | Inventar la hora paga de más o de menos, y nadie se entera. | Must | App (tarea) + Agregado:WorkEntry |
| RN-HR-051 | B | Un turno publicado que terminó sin marcaje aparece como «sin marcaje». El gerente decide: no vino, o se registra a mano con motivo. | El sistema no distingue una falta de un olvido. | Must | Consulta + App |
| RN-HR-052 | B | Se guardan los minutos **marcados y los aprobados**. Si difieren, hay motivo, y si se recortan, el empleado recibe aviso. | Transparencia y defensa ante reclamaciones. | Must | Agregado:WorkEntry + **BD** (`CHECK`) |
| RN-HR-053 | B | Nadie aprueba ni corrige **sus propias** horas, ni aprueba sus ausencias. | Fraude evidente; el gerente también trabaja por horas. | Must | Autorización + Agregado |
| RN-HR-054 | B | Solo las horas aprobadas salen a la prenómina o a la nómina. | Lo pendiente puede estar mal. | Must | App |
| RN-HR-055 | B | Los minutos no se redondean. `{ClockToleranceMinutes}` solo decide si la diferencia se muestra como incidencia. | Redondear siempre a favor de la empresa acaba en reclamaciones. | Must | ServicioDominio:HourClassifier |
| RN-HR-056 | B | Sin marcaje de pausa se propone la del turno, y quien aprueba la confirma. `{BreakIsPaid}` decide si cuenta. | Casi nadie marca la pausa; darla por hecha sin mirar es injusto. | Should | Agregado:WorkEntry |
| RN-HR-057 | B | Cada marcaje lleva su origen: `Self` o `ManagerEntry`. El propio se muestra como «sin verificar ubicación». | Un marcaje desde casa es posible; lo filtra quien aprueba. | Should | Agregado:ClockEvent |
| RN-HR-058 | C | Quiosco en el complejo con PIN personal. **Sin biometría ni seguimiento de ubicación.** | Datos especialmente protegidos por un beneficio mínimo. | Could | App |

### 9.5 Ausencias

| ID | Alc. | Regla | Justificación | Prioridad | Dónde vive |
|---|---|---|---|---|---|
| RN-HR-059 | B | Dos ausencias pedidas o aprobadas de la misma persona no se solapan. | Se contarían dos veces los días. | Must | **BD** (`EXCLUDE`) |
| RN-HR-060 | B | Aprobar una ausencia deja vacantes sus turnos de esas fechas, en la misma transacción. | Si van por separado, un día aparece con turno y ausencia a la vez. | Must | App |
| RN-HR-061 | B | Trabajar en un día de ausencia aprobada es una incidencia que hay que resolver antes de aprobar las horas. | O no estaba ausente, o no debía trabajar. | Should | ServicioDominio:EntryMatcher |
| RN-HR-062 | B | De una baja médica **no se guarda el diagnóstico** ni existe un campo donde escribirlo. El gerente ve «ausente», sin el tipo. | Dato de salud. Lo que no se guarda no se filtra. | Must | Modelo de datos + autorización |
| RN-HR-063 | B | Vacaciones y permisos los decide el gerente de la sede. Bajas médicas y parentales, `HrManager`. | El gerente organiza el servicio; lo médico no pasa por él. | Must | Autorización |
| RN-HR-064 | B | Una baja médica puede registrarse con fecha pasada. | Nadie avisa antes de enfermar. | Must | Agregado:Absence |
| RN-HR-065 | C | El saldo de vacaciones es la suma de un libro de movimientos. No existe una columna editable. | Explica el saldo y no se descuadra. | Must | Agregado:LeaveLedger |
| RN-HR-066 | C | La acumulación periódica es idempotente: una por persona, tipo y fecha. | Repetir la tarea no regala días. | Must | **BD** (índice único parcial) |

### 9.6 Clasificación y prenómina

| ID | Alc. | Regla | Justificación | Prioridad | Dónde vive |
|---|---|---|---|---|---|
| RN-HR-067 | B | Clasificar es una **función pura**: mismas entradas, mismo resultado, sin reloj ni base de datos. | Se prueba con miles de casos y se puede repetir años después. | Must | ServicioDominio:HourClassifier |
| RN-HR-068 | B | `NIGHT`, `HOLIDAY` y `OVERTIME` son **subconjuntos** de `WORKED` y se solapan entre sí. | Restar unas de otras es el error que hace que las horas no cuadren. | Must | ServicioDominio:HourClassifier |
| RN-HR-069 | B | Nocturnidad y festivo se miden con el reloj y la **fecha natural** locales. Periodo y extra, con la **fecha operativa**. | La hora después de medianoche del 19 ya es festivo del 20, pero la trabajó el turno del 19. | Must | ServicioDominio:HourClassifier |
| RN-HR-070 | B | Son extra los minutos que pasan de los ordinarios del día operativo, sumando los complejos. Se etiquetan los **últimos**. | Un minuto es extra una sola vez, y saber cuál importa si además es nocturno. | Must | ServicioDominio:HourClassifier |
| RN-HR-071 | B | Horas extra por semana, sin contar dos veces las que ya lo son por día, y con un segundo tramo. | En República Dominicana se cuentan por día **y** por semana (§7.9). En el cuadrante no hay semanas partidas; en la prenómina, sí. | Must | ServicioDominio:HourClassifier |
| RN-HR-072 | B | Cada exportación contiene la **diferencia** entre la clasificación actual y lo ya exportado. | Repetir no duplica, lo tardío entra y lo corregido viaja solo. | Must | ServicioDominio:PrePayrollLedger |
| RN-HR-073 | B | No hay dos exportaciones simultáneas: la segunda falla y se reintenta. | Las dos calcularían las mismas diferencias. | Must | **BD** (`seq` única) |
| RN-HR-074 | B | Una línea exportada es inmutable. | Ya está en manos de otro sistema. | Must | **BD** (*trigger*) |
| RN-HR-075 | B | Antes de exportar se listan las jornadas sin aprobar del periodo, y hay que confirmar. | Que nadie cobre de menos por un olvido del gerente. | Must | App + UI |
| RN-HR-076 | B | El archivo lleva número de empleado, fechas, complejo, cubeta y cantidad. Sin nombre ni documento. | Los archivos se reenvían por correo. | Should | App |

### 9.7 Visibilidad y auditoría

| ID | Alc. | Regla | Justificación | Prioridad | Dónde vive |
|---|---|---|---|---|---|
| RN-HR-077 | B | El gerente ve a las personas asignadas a **sus** complejos. Si comparten plantilla, ve que alguien está ocupado en otro, no los detalles. | Necesita saber que no puede contar con él, no dónde está. | Must | Autorización |
| RN-HR-078 | B | El empleado ve lo suyo: turnos publicados, marcajes, horas y ausencias. | Transparencia básica. | Must | Autorización |
| RN-HR-079 | B | Con `{TeamRosterVisible}`, ve también nombre, puesto y horario de sus compañeros del cuadrante publicado. Una ausencia no se ve. | Equivale al cuadrante pegado en la pared del office. | Should | Política |
| RN-HR-080 | B | Toda escritura queda auditada con antes y después. Los valores sensibles se guardan enmascarados. | RN-USR-008, sin convertir la auditoría en una copia de los datos. | Must | Shared (auditoría) |
| RN-HR-081 | B | Leer datos sensibles de otra persona o descargar una exportación queda registrado. | Saber quién miró, no solo quién cambió. | Should | App |

### 9.8 Remuneración

| ID | Alc. | Regla | Justificación | Prioridad | Dónde vive |
|---|---|---|---|---|---|
| RN-NOM-001 | C | El salario existe **solo** en Payroll. HR no lo guarda, ni lo consulta, ni lo muestra. | Lo que no está no se filtra por un permiso mal puesto. | Must | Límite de módulo |
| RN-NOM-002 | C | Una persona tiene una sola remuneración vigente cada día. Cambiarla crea una vigencia nueva. | Dos tarifas a la vez no tienen respuesta correcta. | Must | Agregado:Compensation + **BD** (`EXCLUDE`) |
| RN-NOM-003 | C | Se paga con la tarifa vigente en la **fecha operativa** del turno, también después de medianoche. | Un turno, una tarifa. Partirlo a las 00:00 confunde a todos. | Must | ServicioDominio:PayrollEngine |
| RN-NOM-004 | C | Sin contrato vigente no hay remuneración, y viceversa: horas aprobadas sin tarifa marcan el recibo para revisar. | Detecta altas a medias. | Must | ServicioDominio:PayrollEngine |
| RN-NOM-005 | C | Un grupo de pago tiene un país, una moneda y una frecuencia. No se convierten monedas. | Mezclarlas obliga a elegir tipos de cambio. | Must | Agregado:PayGroup |
| RN-NOM-006 | C | Nadie registra ni cambia su propia remuneración. | Control mínimo. | Must | Autorización |

### 9.9 Paquete de país

| ID | Alc. | Regla | Justificación | Prioridad | Dónde vive |
|---|---|---|---|---|---|
| RN-NOM-007 | C | Conceptos, porcentajes, tramos, topes y redondeo viven en el paquete. Ninguno está en el código. | Cambian cada año. | Must | Política:CountryPack |
| RN-NOM-008 | C | Un paquete publicado es inmutable. Un cambio es otra versión con otra vigencia. | Un recibo de 2027 debe poder explicarse en 2030. | Must | Agregado:CountryPack + **BD** (`EXCLUDE`) |
| RN-NOM-009 | C | Un paquete **no ficticio** no se publica sin fuente y sin el nombre de quien lo revisó. | Impide que una tasa inventada se use en serio. | Must | **BD** (`CHECK`) |
| RN-NOM-010 | C | El paquete se elige con la fecha `{PackDateBasis}` y queda fijado en la corrida. | Si cambia a mitad de mes, tiene que haber una sola respuesta. | Must | App |
| RN-NOM-011 | C | Solo hay métodos de cálculo cerrados. No se admiten fórmulas escritas por el usuario. | Un lenguaje de fórmulas es otro producto, con sus fallos de seguridad. | Must | ServicioDominio:PayrollEngine |
| RN-NOM-012 | C | Cada concepto declara qué bases alimenta. El motor nunca pregunta por el nombre de un concepto. | Añadir un concepto no debe tocar código. | Must | Agregado:CountryPack |
| RN-NOM-013 | C | Un concepto solo depende de pasos anteriores. Los ciclos se rechazan al publicar. | El orden de §7.2 es parte del contrato. | Must | Agregado:CountryPack |
| RN-NOM-014 | C | Los tramos son contiguos, crecientes, y el último está abierto. | Un hueco deja ingresos sin gravar sin que nada falle. | Must | Agregado:CountryPack |
| RN-NOM-015 | C | Topes y tramos se aplican al **periodo**, no a la corrida: una extraordinaria tiene en cuenta lo ya calculado en la ordinaria. | Si no, partir el pago en dos reduce el impuesto. | Must | ServicioDominio:PayrollEngine |
| RN-NOM-016 | C | Se redondea una vez por línea y se suman líneas redondeadas. | El recibo cuadra con una calculadora. | Must | ServicioDominio:PayrollEngine |
| RN-NOM-017 | C | Cada línea guarda entradas, fórmula, versión del paquete y valor antes de redondear. | Responder «¿por qué?» sin volver a calcular. | Must | Agregado:Payslip |
| RN-NOM-018 | C | Con un paquete ficticio, pantallas y recibos llevan la marca «EJEMPLO FICTICIO». | Nadie debe confundirlo con un documento real. | Must | UI |

### 9.10 Periodo y corrida

| ID | Alc. | Regla | Justificación | Prioridad | Dónde vive |
|---|---|---|---|---|---|
| RN-NOM-019 | C | Los periodos de un grupo no se solapan ni dejan huecos. | Un día fuera de todo periodo no se paga. | Must | **BD** (`EXCLUDE`) + App |
| RN-NOM-020 | C | Una sola corrida ordinaria no anulada por periodo. Extraordinarias, las que hagan falta. | Dos ordinarias pagan dos veces. | Must | **BD** (índice único parcial) |
| RN-NOM-021 | C | Al calcular se toma una foto de las entradas y se guarda su huella. | Permite saber si algo cambió después. | Must | Agregado:PayrollRun |
| RN-NOM-022 | C | Calcular es **idempotente**: mismas entradas y paquete dan el mismo resultado, y recalcular sustituye al borrador. | Se recalcula muchas veces antes de aprobar. | Must | ServicioDominio:PayrollEngine |
| RN-NOM-023 | C | Cada empleado se calcula por separado. El fallo de uno no detiene a los demás y deja su recibo en `NeedsReview`. | Una ficha mala no puede parar 200 pagos. | Must | App |
| RN-NOM-024 | C | Solo cuenta el último cálculo: un proceso atrasado no puede escribir si `calculation_no` ya avanzó. | Un proceso colgado que despierta no pisa el resultado bueno. | Must | App + BD |
| RN-NOM-025 | C | No se envía una corrida con recibos por revisar, y con horas sin aprobar hay que confirmarlo. | Mejor frenar que pagar mal. | Must | Agregado:PayrollRun |
| RN-NOM-026 | C | **Quien calcula o envía no aprueba.** | Separación de funciones: el control básico contra el fraude. | Must | Agregado:PayrollRun + **BD** (`CHECK`) |
| RN-NOM-027 | C | Se aprueba un **número de cálculo** concreto. Si ya no es el vigente, falla. | No aprobar algo distinto de lo que se vio. | Must | BD (`UPDATE` condicionado) |
| RN-NOM-028 | C | Si las entradas cambiaron desde el cálculo, no se puede enviar ni aprobar hasta recalcular. | Horas corregidas a última hora. | Must | Agregado:PayrollRun |
| RN-NOM-029 | C | Devolver exige un motivo y deja la corrida editable. | Rastro de las idas y vueltas. | Must | Agregado:PayrollRun |
| RN-NOM-030 | C | Cerrar emite y numera los recibos en una transacción: o todos o ninguno. **Una corrida cerrada no se modifica ni se reabre.** | Lo pagado es un hecho. | Must | Agregado:PayrollRun + **BD** (*trigger*) |
| RN-NOM-031 | C | El periodo se cierra con la ordinaria cerrada y ninguna extraordinaria a medias. | Evita dejar trabajo colgado en un mes cerrado. | Must | Agregado:PayPeriod |
| RN-NOM-032 | C | Una variación mayor que `{VarianceAlertPercent}` contra el periodo anterior exige una explicación antes de enviar. | Detecta el cero de más, el error más caro y más común. | Should | ServicioDominio:VarianceCheck |

### 9.11 Recibo

| ID | Alc. | Regla | Justificación | Prioridad | Dónde vive |
|---|---|---|---|---|---|
| RN-NOM-033 | C | Devengos − deducciones = neto, y cada total es la suma de sus líneas. | Integridad básica. | Must | Agregado:Payslip + **BD** (`CHECK`) |
| RN-NOM-034 | C | El neto **nunca es negativo**. | Nadie paga por trabajar; la deuda se gestiona aparte. | Must | Agregado:Payslip + **BD** (`CHECK`) |
| RN-NOM-035 | C | Primero las deducciones obligatorias. Después las demás, por prioridad y hasta `{MaxOtherDeductionPercent}`. El resto se arrastra. | Protege el ingreso de la persona sin perder la deuda. | Must | ServicioDominio:PayrollEngine |
| RN-NOM-036 | C | Si no caben las obligatorias, el recibo pasa a `NeedsReview`. No se recortan solas. | Reducir un aporte legal no lo decide el programa. | Must | ServicioDominio:PayrollEngine |
| RN-NOM-037 | C | El recibo guarda una copia del nombre, documento, puesto y contrato de ese momento. | Cambiar de puesto no reescribe recibos viejos. | Must | Agregado:Payslip |
| RN-NOM-038 | C | Un recibo emitido no se edita ni se borra. | Es un documento entregado. | Must | **BD** (*trigger*) |
| RN-NOM-039 | C | Alta, baja o cambio de salario mensual a mitad de periodo se prorratea según el método del paquete. | La misma salida da 987,10 o 1.020,00 según la convención. | Must | ServicioDominio:PayrollEngine |
| RN-NOM-040 | C | Horas y recargos se cargan al complejo donde se trabajaron. Los aportes del empleador se reparten en proporción, con el resto mayor. | Coste real por complejo, exacto al céntimo. | Should | ServicioDominio:CostAllocation |
| RN-NOM-041 | C | Sin ninguna línea no se crea recibo. | Un recibo a cero confunde. | Should | App |

### 9.12 Ajustes, anticipos y pagos

| ID | Alc. | Regla | Justificación | Prioridad | Dónde vive |
|---|---|---|---|---|---|
| RN-NOM-042 | C | Lo que cambia de un periodo cerrado se paga como **ajuste** en el abierto, con referencia al original. Nunca editando. | Historia inmutable, corrección visible. | Must | Agregado:Adjustment |
| RN-NOM-043 | C | Un ajuste manual exige motivo y la aprobación de otra persona. | Es la vía más fácil para añadirse dinero. | Must | Agregado:Adjustment + **BD** (`CHECK`) |
| RN-NOM-044 | C | Ajuste automático: recalcular el periodo original con los datos corregidos y pagar la diferencia. Con `{RetroUsesOriginalPack}`, usa sus reglas. | Evita calcular a mano, pero es la parte más difícil del motor. | Could | ServicioDominio:RetroCalculator |
| RN-NOM-045 | C | Un anticipo queda como deuda y se descuenta en el siguiente recibo. Máximo uno abierto por persona. | Acumular anticipos termina en netos de cero. | Should | Agregado:SalaryAdvance |
| RN-NOM-046 | C | Un pago de más se recupera con el mismo límite que las demás deducciones. | Un error de la empresa no puede vaciar un sueldo. | Should | ServicioDominio:PayrollEngine |
| RN-NOM-047 | C | Un recibo tiene como máximo **una** orden de pago viva. | No pagar dos veces. | Must | **BD** (índice único parcial) |
| RN-NOM-048 | C | «Pagado» sale de las órdenes de pago. No modifica la corrida ni el recibo. | Conserva la inmutabilidad. | Must | Consulta |
| RN-NOM-049 | C | El sistema **no mueve dinero** ni guarda cuentas bancarias: exporta la lista y registra el resultado. | Riesgo enorme sin valor para el proyecto. | Must | App |
| RN-NOM-050 | C | Con neto cero no se crea orden de pago. | No hay nada que pagar. | Should | App |
| RN-NOM-051 | C | Un pago fallido se reintenta con una orden **nueva**. La fallida se conserva. | Trazabilidad con el banco. | Must | Agregado:PaymentOrder |

### 9.13 Salida y contabilidad

| ID | Alc. | Regla | Justificación | Prioridad | Dónde vive |
|---|---|---|---|---|---|
| RN-NOM-052 | C | La liquidación va en una corrida extraordinaria, con las mismas reglas de aprobación y cierre. | Suele tener un plazo legal que no espera al fin de mes. | Must | App |
| RN-NOM-053 | C | El paquete define los conceptos de la liquidación. La **indemnización** se introduce a mano, con motivo y documento de apoyo. | Depende del motivo y es donde más se litiga: no se automatiza. | Must | Política + App |
| RN-NOM-054 | C | No se cierra una liquidación con horas sin aprobar. La deuda que no cabe se informa; el neto sigue sin ser negativo. | Es el último recibo: no hay siguiente donde corregir. | Must | Agregado:PayrollRun |
| RN-NOM-055 | C | Cada corrida cerrada produce un asiento por complejo con **debe = haber**. | Un asiento descuadrado no entra en ninguna contabilidad. | Should | ServicioDominio:JournalBuilder |
| RN-NOM-056 | C | Exportar el asiento otra vez da el mismo contenido y la misma referencia. | Permite detectar que ya se cargó. | Should | App |

### 9.14 Confidencialidad

| ID | Alc. | Regla | Justificación | Prioridad | Dónde vive |
|---|---|---|---|---|---|
| RN-NOM-057 | C | Los importes los ven solo los permisos `payroll.*`. El gerente del complejo, **no**. | El salario del equipo no hace falta para armar turnos. | Must | Autorización |
| RN-NOM-058 | C | `Admin` **no** recibe `payroll.*` por defecto, ni puede dárselo a sí mismo. | Quien administra el sistema no tiene por qué ver sueldos. | Must | Users + autorización |
| RN-NOM-059 | C | Cada **lectura** de salario, recibo o exportación de otra persona queda registrada: quién, de quién, qué y cuándo. | En una filtración de sueldos la pregunta es quién miró. | Must | Agregado:AccessLog |
| RN-NOM-060 | C | El empleado ve sus recibos emitidos, y solo los suyos. No ve borradores. | Un borrador puede estar mal. | Must | Autorización |
| RN-NOM-061 | C | Ningún importe va en eventos, correos, *logs*, trazas, mensajes de tiempo real ni URL. | Son los sitios por donde se escapan los datos sin que nadie los pida. | Must | Contratos + prueba automática |
| RN-NOM-062 | C | Un coste agregado se muestra solo si el grupo tiene `{MinGroupSizeForCost}` personas o más. | Con dos personas, el total revela el sueldo de la otra. | Should | Consulta |
| RN-NOM-063 | C | El recibo de quien prepara o aprueba la nómina se marca para quien aprueba. | No puede saltarse su propio control en silencio. | Should | UI |
| RN-NOM-064 | C | Recibos y registros de acceso se conservan el plazo legal del país. | Pendiente de validar. | Should | Política |

---

## 10. Casos límite y concurrencia

La última columna dice cómo se ha comprobado: **✔** ejecutado contra PostgreSQL 16 o con el script de cálculo; **—** diseño sin ejecutar.

### 10.1 Cuadrante y asistencia

| ID | Alc. | Escenario | Qué debe pasar | Regla | Comprobado |
|---|---|---|---|---|---|
| EH-01 | B | Los gerentes de Centro y Norte asignan a Ana el mismo sábado, a la vez | Entra uno. El otro recibe el conflicto: «ya tiene turno a esa hora» | RN-HR-027 | ✔ dos sesiones |
| EH-02 | B | Los dos le añaden un turno distinto; cada uno cabe en el tope semanal, juntos no | Entra uno. **Sin bloquear la fila de Ana entran los dos** (3.000 min con tope de 2.700) | RN-HR-031 | ✔ con y sin bloqueo |
| EH-03 | B | Cierra a las 01:30 y le ponen turno a las 10:00 | Se rechaza por descanso (8 h 30 min de 12) | RN-HR-028 | ✔ |
| EH-04 | B | Descanso exacto, ni un minuto más | Se acepta: el rango no incluye su final | RN-HR-028 | ✔ |
| EH-05 | B | Dos gerentes editan el mismo turno | El segundo recibe la versión actual y decide. Con tiempo real, lo ve antes de guardar | RN-HR-042 | — |
| EH-06 | B | Cancelan una función después de publicar el cuadrante | «La programación cambió»: sobra gente de 19:00 a 19:30. Nadie pierde el turno solo | RN-HR-037 | — |
| EH-07 | B | Marca la entrada dos veces por mala cobertura | Un solo marcaje | RN-HR-047 | ✔ |
| EH-08 | B | Olvida marcar la salida | `Incomplete`. El gerente añade la salida con motivo | RN-HR-050 | — |
| EH-09 | B | Olvidó salir en Centro el viernes y marca en Norte el sábado | La del viernes ya pasó a `Incomplete` por `{MaxOpenHours}`, así que entra. Si aún está abierta, se rechaza y se le explica | RN-HR-048 | ✔ la restricción |
| EH-10 | B | Turno de 19:00 a 01:30 el último día del mes | Entero de mayo, por fecha operativa | RN-HR-025 | ✔ |
| EH-11 | B | Turno de 20:00 a 01:00 la víspera de un festivo | Una hora festiva; las horas extra, sobre el día 19 | RN-HR-069 | ✔ |
| EH-12 | B | Turno de 22:00 a 04:00 la noche del cambio de hora | 7 h en octubre y 5 h en marzo. El descanso también se mide en tiempo real | RN-HR-026 | ✔ |
| EH-13 | B | La hora que se repite en octubre: marca la salida a las 02:30 | Se guarda el instante UTC, así que no hay duda. Si lo teclea el gerente, la pantalla pregunta cuál de las dos | RN-HR-026 | — |
| EH-14 | B | Aprueban vacaciones mientras otro gerente le asigna un turno esos días | Las dos operaciones bloquean la fila de la persona. La segunda ve a la primera | RN-HR-033, 060 | ✔ dos sesiones |
| EH-15 | B | Se registra una baja médica con fecha de hace tres días | Se acepta. Los turnos pasados quedan justificados y los futuros, vacantes | RN-HR-064 | — |
| EH-16 | B | Ana cumple 18 a mitad de semana | Se mira la edad **el día del turno** | RN-HR-032 | — |
| EH-17 | B | Vacante de 17:00 a 23:00 asignada a quien ya trabaja a esa hora | Se rechaza igual que un turno nuevo | RN-HR-027 | ✔ |
| EH-18 | B | Se exporta dos veces mayo | La segunda sale vacía | RN-HR-072 | ✔ |
| EH-19 | B | Dos personas exportan a la vez | Una falla y reintenta | RN-HR-073 | ✔ dos sesiones |
| EH-20 | B | Se corrige una jornada de mayo ya exportada | En junio sale la diferencia, en negativo si toca, con su fecha de mayo | RN-HR-072 | ✔ |
| EH-21 | B | Despiden a alguien a mediodía con sesión abierta | «Retirar acceso ahora»: Users quita los roles e invalida la caché de permisos, así que la siguiente petición ya no pasa. Sus conexiones en vivo se cierran al caducar el token, en 10 minutos como mucho (§18.4) | RN-HR-014 | — |
| EH-22 | B | La única cuenta `Admin` es de quien se va | Users rechaza quitar el último `Admin`. La baja se registra igual y queda un aviso para resolverlo | RN-HR-014 | — |

### 10.2 Nómina

| ID | Alc. | Escenario | Qué debe pasar | Regla | Comprobado |
|---|---|---|---|---|---|
| EH-23 | C | Aprueban mientras otra persona recalcula | La aprobación espera, ve que el número cambió y afecta a 0 filas: «hay un cálculo más nuevo» | RN-NOM-027 | ✔ dos sesiones |
| EH-24 | C | Un gerente corrige horas con la corrida ya enviada | La huella deja de coincidir. No se puede aprobar: devolver y recalcular | RN-NOM-028 | — |
| EH-25 | C | Lo mismo, con la corrida ya cerrada | Nada cambia en ella. Se propone un ajuste para el periodo abierto | RN-NOM-042 | — |
| EH-26 | C | Quien calculó intenta aprobar | Se rechaza, también en la base de datos | RN-NOM-026 | ✔ |
| EH-27 | C | Aumento el 16 de mayo, con un turno del 15 que pasa de medianoche | Ese turno entero, con la tarifa anterior | RN-NOM-003 | — |
| EH-28 | C | Aumento a mitad de periodo | Dos líneas por concepto, una por tarifa | RN-NOM-002 | ✔ en el ejemplo |
| EH-29 | C | Aumento con fecha de marzo registrado en mayo | Marzo y abril no se tocan: ajuste en mayo | RN-NOM-042 | — |
| EH-30 | C | Salida el 17 con salario mensual | Prorrateo según el paquete | RN-NOM-039 | ✔ |
| EH-31 | C | Trabaja en dos complejos con la misma tarifa | Un recibo, con líneas por complejo; el coste se reparte | RN-NOM-040 | ✔ en el ejemplo |
| EH-32 | C | El anticipo no cabe | Se descuenta hasta el límite y el resto se arrastra | RN-NOM-035 | ✔ |
| EH-33 | C | El proceso se cae con 80 de 200 recibos hechos | Se reintenta. El recálculo sustituye y no duplica | RN-NOM-022, 024 | — |
| EH-34 | C | El proceso caído despierta cuando otro ya terminó | Su `calculation_no` es viejo: no escribe nada | RN-NOM-024 | — |
| EH-35 | C | Pulsan «pagar» dos veces | Una sola orden viva por recibo | RN-NOM-047 | ✔ |
| EH-36 | C | El banco rechaza un pago | La orden queda `Failed` y se crea otra | RN-NOM-051 | ✔ |
| EH-37 | C | Descubren un error en un recibo emitido | No se edita ni se borra. Ajuste con referencia | RN-NOM-038 | ✔ |
| EH-38 | C | Gratificación en corrida extraordinaria del mismo mes | El tope y los tramos cuentan lo ya calculado en la ordinaria | RN-NOM-015 | — |
| EH-39 | C | Un complejo tiene solo dos empleados | Su coste agregado no se muestra al gerente | RN-NOM-062 | — |
| EH-40 | C | Alguien deja la empresa debiendo un anticipo mayor que su liquidación | Neto 0, y la deuda queda informada | RN-NOM-054 | — |

---

## 11. Historias de usuario (Gherkin)

Las de alcance C son HU-26 a HU-35.

### 11.1 Alcance B

#### HU-16 · Dar de alta a una persona con su contrato · B

> Como **responsable de RRHH**, quiero registrar a una persona con su contrato y sus complejos para que se le puedan asignar turnos.

```gherkin
# language: es
Característica: Alta de una persona

  Escenario: Alta completa
    Dado que no existe nadie con el documento "TEST-001"
    Cuando registro a "Ana Ficticia" con contrato temporal del 2027-01-01 al 2027-12-31
    Y le asigno la sede "Centro" y el complejo "Norte"
    Entonces aparece como "Active" el 2027-01-01
    Y se puede asignar en los cuadrantes de Centro y de Norte
    Y no tiene acceso al sistema hasta que se vincule una cuenta

  Escenario: Contratos que se tocan
    Dado que Ana tiene un contrato firmado hasta el 2027-05-15
    Cuando firmo otro que empieza el 2027-05-15
    Entonces se rechaza porque se solapan un día
    Y con inicio el 2027-05-16 se acepta

  Escenario: Alguien que vuelve
    Dado que el documento "TEST-001" pertenece a una persona en situación "Former"
    Cuando intento darla de alta de nuevo
    Entonces se me ofrece su ficha existente con un contrato de readmisión
    Y sus accesos anteriores no se recuperan
```

#### HU-17 · Armar el cuadrante según la programación · B

> Como **gerente**, quiero ver cuánta gente pide la programación para que ningún estreno me pille sin personal.

```gherkin
# language: es
Característica: Cuadrante con necesidad de personal

  Antecedentes:
    Dado el cuadrante de Centro para la semana del 2027-05-17
    Y la programación del sábado 22 con funciones a las 16:00, 16:30, 17:15, 19:10, 19:30 y 19:30

  Escenario: La franja crítica se ve
    Cuando abro el sábado
    Entonces la franja de 19:00 a 19:30 pide 3 acomodadores y 3 de limpieza
    Y la de 17:30 a 18:30 pide 0 acomodadores

  Escenario: Falta gente
    Dado que solo hay 2 acomodadores de 19:00 a 19:30
    Entonces la franja se marca con "falta 1 acomodador"
    Y puedo guardar de todas formas

  Escenario: Persona ocupada en otro complejo
    Dado que Bruno trabaja en Norte el sábado de 17:00 a 23:00
    Cuando le asigno un turno en Centro ese sábado a las 18:00
    Entonces se rechaza con "ocupado a esa hora"
    Y no se me dice en qué complejo ni en qué puesto está

  Esquema del escenario: Descanso entre turnos
    Dado que las reglas de ejemplo piden 12 horas de descanso
    Y que Ana termina el jueves a las <fin>
    Cuando le asigno un turno el viernes a las <inicio>
    Entonces el resultado es <resultado>

    Ejemplos:
      | fin   | inicio | resultado |
      | 23:00 | 11:00  | aceptado  |
      | 23:00 | 10:59  | rechazado |
```

#### HU-18 · Publicar el cuadrante · B

> Como **gerente**, quiero publicar la semana y que cada persona reciba sus turnos.

```gherkin
# language: es
Característica: Publicación del cuadrante

  Escenario: Publicar con avisos
    Dado un borrador con una vacante y una franja con falta de gente
    Cuando publico y confirmo los avisos
    Entonces cada persona ve sus turnos y recibe un correo
    Y la vacante queda visible para mí

  Escenario: Varios errores a la vez
    Dado un borrador con un contrato vencido y un tope semanal superado
    Cuando intento publicar
    Entonces recibo los dos problemas juntos, con la persona y el día
    Y no se publica nada

  Escenario: La programación cambia después
    Dado un cuadrante publicado
    Cuando se añade una función a las 19:20 del sábado
    Entonces al abrirlo veo "la programación cambió" y la franja afectada
    Y ningún turno se ha movido

  Escenario: Cambiar un turno publicado
    Cuando muevo el turno de Ana de las 16:00 a las 17:00
    Entonces solo Ana recibe un aviso
```

#### HU-19 · Editar el cuadrante entre dos · B

> Como **gerente**, quiero ver lo que otra persona cambia en el mismo cuadrante mientras lo tengo abierto.

```gherkin
# language: es
Característica: Edición simultánea

  Escenario: Ver a la otra persona
    Dado que Carla y Diego tienen abierto el mismo cuadrante
    Entonces cada uno ve que el otro está dentro
    Y cuando Carla mueve un turno, Diego lo ve sin recargar

  Escenario: Los dos sobre el mismo turno
    Dado que Diego está editando un turno que Carla acaba de guardar
    Cuando Diego guarda
    Entonces recibe un conflicto con la versión de Carla
    Y puede aplicar la suya o quedarse con la de ella

  Escenario: Sin tiempo real
    Dado que la conexión en vivo no está disponible
    Entonces todo funciona igual, y los cambios ajenos se ven al recargar o al guardar

  Escenario: Permiso por complejo
    Dado que Carla solo gestiona Centro
    Cuando intenta seguir en vivo el cuadrante de Norte
    Entonces se le deniega
```

#### HU-20 · Consultar mis turnos · B

> Como **empleado**, quiero ver en el móvil cuándo trabajo y con quién.

```gherkin
# language: es
Característica: Mi espacio

  Escenario: Mis próximos turnos
    Dado que Ana tiene turnos publicados en Centro y en Norte
    Cuando abre "Mi espacio"
    Entonces ve los dos con complejo, puesto, hora local y pausa
    Y un turno de 19:00 a 01:30 aparece en el día en que empieza

  Escenario: Los borradores no se ven
    Dado un turno de Ana en un cuadrante sin publicar
    Entonces Ana no lo ve

  Escenario: Cuenta sin vincular
    Dado un usuario que no está vinculado a ningún empleado
    Cuando abre "Mi espacio"
    Entonces ve que debe pedir la vinculación a RRHH
```

#### HU-21 · Marcar entrada y salida · B

> Como **empleado**, quiero marcar mi jornada; como **gerente**, corregir lo que falte dejando rastro.

```gherkin
# language: es
Característica: Marcajes

  Escenario: Jornada normal
    Dado que Ana tiene turno de 17:00 a 23:00
    Cuando marca la entrada a las 17:02 y la salida a las 23:01
    Entonces hay una jornada de 359 minutos pendiente de aprobar

  Escenario: Doble toque
    Cuando la misma petición de entrada llega dos veces
    Entonces hay un solo marcaje

  Escenario: Falta la salida
    Dado que Ana marcó la entrada a las 17:02 y nada más
    Cuando pasan 2 horas del fin de su turno
    Entonces la jornada queda "Incomplete" y aparece en la lista del gerente
    Y ninguna hora de salida se ha rellenado sola

  Escenario: Corrección con rastro
    Cuando el gerente añade la salida a las 23:00 con el motivo "olvidó marcar"
    Entonces el marcaje original sigue existiendo
    Y se ve quién lo corrigió y por qué
```

#### HU-22 · Aprobar horas · B

> Como **gerente**, quiero revisar solo lo raro y aprobar el resto de una vez.

```gherkin
# language: es
Característica: Aprobación de horas

  Escenario: Aprobar en bloque
    Dado que 20 jornadas del día coinciden con su turno, con menos de 5 minutos de diferencia
    Y que 2 tienen incidencias
    Cuando apruebo las que no tienen incidencias
    Entonces quedan 2 pendientes

  Escenario: Recortar horas
    Cuando apruebo la jornada de Ana hasta las 22:30 en vez de las 23:01
    Entonces tengo que escribir un motivo
    Y Ana recibe un aviso con el cambio

  Escenario: Mis propias horas
    Dado que el gerente también trabajó ese día
    Entonces no puede aprobar su jornada
    Y le aparece a otra persona con permiso
```

#### HU-23 · Pedir y decidir ausencias · B

> Como **empleado**, quiero pedir días libres; como **gerente**, decidir sabiendo qué turnos quedan sin cubrir.

```gherkin
# language: es
Característica: Ausencias

  Escenario: Aprobar con turnos asignados
    Dado que Ana pide del 1 al 10 de junio y tiene 4 turnos en esas fechas
    Cuando el gerente aprueba
    Entonces los 4 turnos quedan vacantes en el mismo momento
    Y Ana recibe la respuesta

  Escenario: Baja médica
    Cuando RRHH registra una baja médica con fecha de hace tres días
    Entonces se acepta
    Y no hay ningún campo donde escribir el diagnóstico
    Y el gerente ve "ausente", sin el tipo

  Escenario: Fechas que se pisan
    Dado que Ana ya tiene pedido del 1 al 10 de junio
    Cuando pide del 10 al 12
    Entonces se rechaza
```

#### HU-24 · Exportar la prenómina · B

> Como **responsable de RRHH**, quiero entregar las horas clasificadas al programa de nómina sin repetir ni olvidar nada.

```gherkin
# language: es
Característica: Prenómina

  Escenario: Primera exportación
    Dado que el turno de Ana del 20 de mayo está aprobado de 17:02 a 23:01
    Cuando exporto mayo
    Entonces el archivo incluye 359 minutos trabajados y 61 nocturnos de ese día
    Y no contiene ningún importe ni el nombre de Ana

  Escenario: Exportar otra vez
    Cuando exporto mayo de nuevo sin que nada haya cambiado
    Entonces la exportación sale vacía

  Escenario: Corregir después de exportar
    Dado que la salida se corrige a las 22:30 con motivo
    Cuando exporto junio
    Entonces sale -31 trabajados y -31 nocturnos, con fecha del 20 de mayo

  Escenario: Jornadas pendientes
    Dado que quedan 3 jornadas de mayo sin aprobar
    Cuando voy a exportar
    Entonces veo de quién son y tengo que confirmar
    Y si se aprueban más tarde, salen en la siguiente exportación

  Escenario: Festivo después de medianoche
    Dado que el jueves 20 es festivo
    Y que Ana trabajó el miércoles 19 de 20:00 a 01:00
    Entonces tiene 60 minutos festivos y 180 nocturnos, con fecha del 19
```

#### HU-25 · Dar de baja y cortar accesos · B

> Como **responsable de RRHH**, quiero que al irse alguien no quede ni un turno ni un acceso suyo.

```gherkin
# language: es
Característica: Salida de la empresa

  Escenario: Salida programada
    Cuando registro que el último día de Ana es el 2027-06-15
    Entonces sus turnos desde el 16 quedan vacantes
    Y sigue entrando al sistema hasta que acaba su último día operativo
    Y después pierde los roles de personal sin que nadie haga nada

  Escenario: Retirada inmediata
    Cuando registro la baja con "retirar acceso ahora"
    Entonces su siguiente petición con permisos de personal se rechaza
    Y su cuenta de cliente sigue funcionando

  Escenario: Motivo reservado
    Entonces el gerente ve que Ana se va el 15 de junio
    Y no ve el motivo
```

### 11.2 Alcance C

#### HU-26 · Fijar la remuneración · C

```gherkin
# language: es
Característica: Remuneración con vigencias

  Escenario: Aumento a mitad de mes
    Dado que Ana cobra 10,00 por hora
    Cuando registro 10,50 desde el 2027-05-16
    Entonces la tarifa anterior termina el 2027-05-15
    Y el turno que empieza el 15 y acaba después de medianoche se paga a 10,00

  Escenario: Fecha en un periodo cerrado
    Dado que abril está cerrado
    Cuando registro un aumento desde el 1 de abril
    Entonces abril no cambia
    Y se propone un ajuste para el periodo abierto

  Escenario: Confidencialidad
    Dado un gerente de complejo
    Cuando abre la ficha de Ana
    Entonces no hay ningún importe ni indicio de que exista
```

#### HU-27 · Publicar un paquete de país · C

```gherkin
# language: es
Característica: Paquete de país

  Escenario: Tramos con un hueco
    Dado un borrador con tramos hasta 500 y desde 600
    Cuando lo publico
    Entonces se rechaza indicando el hueco

  Escenario: Paquete real sin revisor
    Dado un paquete que no está marcado como ficticio
    Cuando lo publico sin indicar quién lo revisó
    Entonces se rechaza

  Escenario: Cambio de año
    Dado un paquete publicado y usado en una corrida cerrada
    Cuando publico la versión 2 desde el 2028-01-01
    Entonces los recibos de 2027 siguen explicándose con la versión 1
```

#### HU-28 · Calcular la corrida · C

```gherkin
# language: es
Característica: Cálculo de la nómina

  Escenario: Ejemplo de referencia
    Dado el paquete "ZZ-DEMO v1" y los 13 turnos de Ana de §7.6
    Cuando calculo mayo
    Entonces el devengado es 954,56, las deducciones 183,70 y el neto 770,86
    Y el coste total es 1.055,99

  Escenario: Calcular dos veces
    Cuando calculo otra vez sin cambios
    Entonces los recibos son idénticos y no hay líneas repetidas
    Y el número de cálculo sube en uno

  Escenario: Una ficha con problemas
    Dado que a Bruno le falta la tarifa
    Cuando calculo
    Entonces los demás se calculan
    Y el recibo de Bruno queda para revisar
    Y la corrida no se puede enviar
```

#### HU-29 · Revisar, aprobar y cerrar · C

```gherkin
# language: es
Característica: Aprobación con dos personas

  Escenario: Quien calcula no aprueba
    Dado que Elena calculó y envió la corrida
    Cuando Elena intenta aprobarla
    Entonces se rechaza
    Y Fabio puede aprobarla

  Escenario: Recalculada mientras se revisaba
    Dado que Fabio está viendo el cálculo 3
    Y que la corrida se devuelve y se calcula otra vez
    Cuando Fabio aprueba el cálculo 3
    Entonces se rechaza y se le ofrece ver el cálculo 4

  Escenario: Cambiaron las horas
    Dado que se corrigió una jornada después del cálculo
    Cuando intento enviar
    Entonces se me pide recalcular y se indica qué cambió

  Escenario: Cerrar
    Cuando Fabio cierra la corrida aprobada
    Entonces todos los recibos quedan emitidos y numerados
    Y ninguna edición posterior es posible
```

#### HU-30 · Corregir un periodo cerrado · C

```gherkin
# language: es
Característica: Ajuste retroactivo

  Escenario: Horas olvidadas de abril
    Dado que abril está cerrado y a Ana le faltan 1,5 horas a 10,00
    Cuando se registra el ajuste con motivo y lo aprueba otra persona
    Entonces el recibo de mayo tiene una línea "RETRO" de 15,00 que cita abril
    Y el recibo de abril no ha cambiado

  Escenario: Aprobarse a uno mismo
    Cuando quien creó el ajuste intenta aprobarlo
    Entonces se rechaza
```

#### HU-31 · Consultar mi recibo · C

```gherkin
# language: es
Característica: Mis recibos

  Escenario: Entender una línea
    Dado el recibo emitido de mayo
    Cuando Ana abre la línea "Nocturno 15,75"
    Entonces ve 450 minutos, tarifa 10,50, recargo 20 % y los tres turnos de donde salen

  Escenario: Solo los míos
    Cuando Ana pide el recibo de Bruno
    Entonces la respuesta es la misma que si no existiera

  Escenario: Valores de ejemplo
    Dado que se usó un paquete ficticio
    Entonces el recibo muestra "EJEMPLO FICTICIO" en pantalla y al imprimir
```

#### HU-32 · Liquidar una salida · C

```gherkin
# language: es
Característica: Liquidación

  Escenario: Salario mensual proporcional
    Dado un salario de 1.800,00 y una salida el 17 de mayo
    Cuando el paquete prorratea por días naturales
    Entonces el devengo es 987,10
    Y con meses de 30 días sería 1.020,00

  Escenario: Horas sin aprobar
    Dado que queda una jornada pendiente
    Cuando intento cerrar la liquidación
    Entonces se rechaza
```

#### HU-33 · Saber quién vio los salarios · C

```gherkin
# language: es
Característica: Auditoría de lecturas

  Escenario: Consulta registrada
    Cuando Elena abre la remuneración de Ana
    Entonces queda registrado quién, de quién, qué y cuándo
    Y el registro no contiene el importe

  Escenario: El propio recibo
    Cuando Ana abre su recibo
    Entonces no se registra como acceso de un tercero

  Escenario: El administrador del sistema
    Dado un usuario con rol "Admin" y ningún otro
    Cuando consulta la auditoría general
    Entonces no aparece ningún importe de nómina
```

#### HU-34 · Saldo de vacaciones · C

```gherkin
# language: es
Característica: Libro de vacaciones

  Escenario: Saldo explicado
    Dado que Ana acumuló 10 días y disfrutó 4
    Entonces su saldo es 6 y puede ver los movimientos que lo forman

  Escenario: La tarea se ejecuta dos veces
    Cuando la acumulación de mayo se lanza otra vez
    Entonces el saldo no cambia
```

#### HU-35 · Registrar pagos y exportar el asiento · C

```gherkin
# language: es
Característica: Pago y contabilidad

  Escenario: Pago rechazado
    Dado que el pago de Ana falló
    Cuando se registra el rechazo
    Entonces se puede crear otra orden y la fallida se conserva
    Y la corrida cerrada no ha cambiado

  Escenario: Asiento cuadrado
    Cuando exporto el asiento de mayo
    Entonces el debe y el haber son 1.055,99
    Y los costes son 839,74 en Centro y 216,25 en Norte
```

---

## 12. Roles y permisos

### 12.1 Roles nuevos

| Rol | Alc. | Alcance por complejo | Para qué |
|---|---|---|---|
| `HrManager` | B | No (toda la cadena) | Personas, contratos, bajas, datos sensibles, exportar prenómina |
| `PayrollAnalyst` | C | No | Remuneraciones, ajustes, calcular y enviar |
| `PayrollApprover` | C | No | Aprobar, devolver, cerrar. No puede editar |

`CinemaManager` gana el cuadrante, la asistencia y las ausencias **de sus complejos**. «Empleado» **no es un rol**: es quien tiene la cuenta vinculada a una ficha, y solo da acceso a lo propio.

### 12.2 Permisos nuevos

ⓒ = limitado a los complejos del usuario.

| Permiso | Alc. | Da acceso a |
|---|---|---|
| `employees.read` ⓒ | B | Nombre, puesto, jornada y situación |
| `employees.manage` | B | Alta, contratos, asignaciones, baja, vinculación |
| `employees.sensitive` | B | Documento, nacimiento, domicilio, motivo de baja, tipo de ausencia médica |
| `roster.manage` ⓒ | B | Armar y publicar cuadrantes, reglas de personal del complejo |
| `roster.override` | B | Acortar un descanso con motivo |
| `attendance.manage` ⓒ | B | Marcajes ajenos y aprobación de horas |
| `absences.approve` ⓒ | B | Decidir vacaciones y permisos |
| `prepayroll.export` | B | Exportar horas y ver exportaciones |
| `labor-rules.manage` | B | Reglas laborales y festivos |
| `payroll.read` | C | Ver remuneraciones y recibos ajenos |
| `payroll.calculate` | C | Remuneraciones, ajustes, calcular, enviar, pagos |
| `payroll.approve` | C | Aprobar, devolver, cerrar |
| `payroll.configure` | C | Paquetes de país |
| `payroll.accounting` | C | Asiento por complejo, sin detalle por persona |
| `payroll.audit` | C | Registro de lecturas |

### 12.3 Matriz

✔ sí · ⓒ solo sus complejos · — no

| Operación | Empleado (lo suyo) | `CinemaManager` | `HrManager` | `PayrollAnalyst` | `PayrollApprover` | `Finance` | `Admin` |
|---|---|---|---|---|---|---|---|
| Ver turnos | ✔ y los del equipo | ⓒ | ✔ | — | — | — | ✔ |
| Armar y publicar el cuadrante | — | ⓒ | ✔ | — | — | — | ✔ |
| Acortar un descanso | — | — | ✔ | — | — | — | ✔ |
| Marcar jornada | ✔ | ⓒ por otros | ✔ por otros | — | — | — | ✔ por otros |
| Aprobar horas | — | ⓒ, nunca las suyas | ✔, nunca las suyas | — | — | — | ✔, nunca las suyas |
| Pedir ausencia | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Decidir vacaciones y permisos | — | ⓒ, nunca las suyas | ✔, nunca las suyas | — | — | — | ✔, nunca las suyas |
| Decidir bajas médicas | — | — | ✔ | — | — | — | — |
| Alta, contrato y baja laboral | — | — | ✔ | — | — | — | — |
| Ver datos sensibles | ✔ | — | ✔ | — | — | — | — |
| Ver motivo de la baja laboral | — | — | ✔ | — | — | — | — |
| Exportar prenómina (B) | — | — | ✔ | — | — | — | — |
| Dar o quitar roles | — | — | propone | — | — | — | ✔ |
| **Ver salarios y recibos (C)** | ✔ | **—** | **—** | ✔ | ✔ | — | **—** |
| Cambiar un salario (C) | — | — | — | ✔, nunca el suyo | — | — | — |
| Calcular y enviar (C) | — | — | — | ✔ | — | — | — |
| **Aprobar y cerrar (C)** | — | — | — | **—** | ✔, si no calculó | — | — |
| Registrar pagos (C) | — | — | — | ✔ | — | — | — |
| Exportar el asiento, solo totales (C) | — | — | — | ✔ | — | ✔ | — |
| Paquetes de país (C) | — | — | — | ✔ prepara | ✔ publica | — | — |
| Ver el registro de lecturas (C) | — | — | — | — | ✔ | — | — |

**Todo empleado** puede además ver sus horas aprobadas y, en C, sus recibos emitidos, tenga el rol que tenga.

### 12.4 Qué ve el gerente de un complejo

| Sí | No |
|---|---|
| Nombre, puesto y jornada semanal de su equipo | Documento, nacimiento, domicilio |
| Turnos, marcajes, horas aprobadas y pendientes | Turnos de esa persona en otro complejo: solo «ocupado» |
| «Ausente del 3 al 7» | Si es médica o de otro tipo, ni el justificante |
| Que alguien se va, y cuándo | Por qué |
| Horas planificadas contra trabajadas de su complejo | **Salarios, recibos y coste por persona** |
| En C, coste laboral agregado si son `{MinGroupSizeForCost}` o más | El agregado de un grupo pequeño, del que se deduce un sueldo |

Quitarle los salarios no le resta capacidad para gestionar: decide con **horas**, que es lo que controla.

### 12.5 `Admin` no lo ve todo

Hoy `Admin` tiene todos los permisos. Este módulo necesita una excepción: `employees.manage`, `employees.sensitive`, `prepayroll.export` y todo `payroll.*` **no** van incluidos, y `Admin` **no puede asignárselos a sí mismo**. Otra cuenta con ese permiso, o una carga inicial documentada, hace la primera asignación. Es un cambio en Users (Anexo A).

---

## 13. Modelo de datos

Orientativo, pero **ejecutado**: es el mismo SQL que se aplicó en un PostgreSQL 16 local, con 61 pruebas de restricciones y 5 de dos sesiones simultáneas (Anexo B). El proyecto usará PostgreSQL 18.

Sigue las convenciones de 03: un esquema por módulo, sin claves foráneas entre esquemas, `snake_case`, estados como texto con `CHECK` y `xmin` como token de concurrencia. Las tablas de *outbox*, *inbox* y auditoría salen de la plantilla de módulo y no se repiten aquí.

### 13.1 Qué protege la base de datos y qué no

| Regla | Mecanismo | ¿Basta la base de datos? |
|---|---|---|
| Turnos sin solape y con descanso | `EXCLUDE` sobre `[inicio, descanso hasta)` | Sí |
| Contratos, remuneraciones, paquetes, periodos y ausencias sin solape | `EXCLUDE` sobre fechas | Sí |
| Una sola sede a la vez | `EXCLUDE` con `WHERE (is_home)` | Sí |
| Una jornada abierta, una corrida ordinaria, una orden de pago viva | Índice único parcial | Sí |
| Quien calcula no aprueba; neto no negativo; el recibo cuadra | `CHECK` | Sí |
| Marcajes, exportaciones y recibos emitidos inmutables | *Trigger* | Sí |
| **Tope semanal de horas** | `SELECT … FOR UPDATE` sobre el empleado + suma | **No:** es de aplicación |
| **Ausencia contra turno, contrato contra turno** | El mismo bloqueo de fila | **No:** cruza tablas |
| Límites diarios y de menores | Aplicación, con el juego de reglas vigente | **No** |
| Aprobar lo que se vio | `UPDATE … WHERE calculation_no = :visto` | Sí, si la aplicación mira las filas afectadas |

> **Regla práctica:** toda operación que asigne algo a una persona (turno, ausencia, contrato, asignación, baja) **empieza bloqueando su fila** en `hr.employees`. Una sola costumbre cubre todos los cruces.

### 13.2 Alcance B: esquema `hr` (17 tablas)

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE SCHEMA hr;

-- Personas y contratos -------------------------------------------------------
CREATE TABLE hr.positions (
    code varchar(20) PRIMARY KEY, name varchar(60) NOT NULL,
    is_rosterable boolean NOT NULL DEFAULT true,            -- OFFICE no entra en el cuadrante
    suggested_role varchar(40), is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE hr.employees (
    id uuid PRIMARY KEY, employee_number varchar(20) NOT NULL UNIQUE,
    display_name varchar(120) NOT NULL, work_email varchar(254),
    user_id uuid UNIQUE,                                    -- sin FK: vive en users; NULL = sin acceso
    minor_until date,                                       -- derivada al guardar; evita exponer la fecha de nacimiento
    anonymized_at timestamptz
);
CREATE TABLE hr.employee_private (                          -- otra tabla, otro permiso, lecturas auditadas
    employee_id uuid PRIMARY KEY REFERENCES hr.employees,
    legal_name varchar(200) NOT NULL, document_type varchar(20) NOT NULL, document_number varchar(40) NOT NULL,
    country_code char(2) NOT NULL, birth_date date NOT NULL, personal_email varchar(254), phone varchar(30),
    address varchar(250), emergency_contact varchar(200),
    UNIQUE (country_code, document_type, document_number)
);
CREATE TABLE hr.contracts (                                 -- una fila por vigencia; cambiar condiciones = fila nueva
    id uuid PRIMARY KEY, employee_id uuid NOT NULL REFERENCES hr.employees,
    kind text NOT NULL CHECK (kind IN ('Permanent','FixedTerm','Seasonal')),
    reason text NOT NULL CHECK (reason IN ('Hire','TermsChange','Renewal','Rehire')),
    position_code varchar(20) NOT NULL REFERENCES hr.positions,
    country_code char(2) NOT NULL, weekly_minutes int NOT NULL CHECK (weekly_minutes BETWEEN 1 AND 10080),
    starts_on date NOT NULL, ends_on date,                  -- ends_on incluido
    status text NOT NULL CHECK (status IN ('Draft','Signed','Voided')),
    CHECK (ends_on IS NULL OR ends_on >= starts_on),
    CHECK (kind = 'Permanent' OR ends_on IS NOT NULL),
    CONSTRAINT ex_contracts_no_overlap EXCLUDE USING gist (
        employee_id WITH =, daterange(starts_on, ends_on, '[]') WITH &&
    ) WHERE (status = 'Signed')
);
CREATE TABLE hr.terminations (
    id uuid PRIMARY KEY, employee_id uuid NOT NULL REFERENCES hr.employees,
    last_day date NOT NULL, reason_code varchar(30) NOT NULL, notes varchar(500),   -- confidencial
    revoke_access_now boolean NOT NULL DEFAULT false, access_revoked_at timestamptz,
    registered_by uuid NOT NULL, registered_at timestamptz NOT NULL,
    UNIQUE (employee_id, last_day)
);
CREATE TABLE hr.cinema_assignments (
    id uuid PRIMARY KEY, employee_id uuid NOT NULL REFERENCES hr.employees, cinema_id uuid NOT NULL,
    is_home boolean NOT NULL, starts_on date NOT NULL, ends_on date,
    access_revoked_at timestamptz,                          -- ya se avisó a Users de que terminó
    CHECK (ends_on IS NULL OR ends_on >= starts_on),
    CONSTRAINT ex_assignments_same_cinema EXCLUDE USING gist (
        employee_id WITH =, cinema_id WITH =, daterange(starts_on, ends_on, '[]') WITH &&),
    CONSTRAINT ex_assignments_one_home EXCLUDE USING gist (
        employee_id WITH =, daterange(starts_on, ends_on, '[]') WITH &&) WHERE (is_home)
);
CREATE TABLE hr.availability_rules (
    id uuid PRIMARY KEY, employee_id uuid NOT NULL REFERENCES hr.employees,
    kind text NOT NULL CHECK (kind IN ('Unavailable','Preferred')),
    day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),   -- como en cinemas
    from_time time NOT NULL, to_time time NOT NULL,          -- to_time <= from_time: cruza la medianoche
    valid_from date NOT NULL, valid_to date
);

-- Parámetros laborales por país, con vigencia --------------------------------
CREATE TABLE hr.labor_rule_sets (
    id uuid PRIMARY KEY, country_code char(2) NOT NULL, name varchar(80) NOT NULL,
    valid_from date NOT NULL, valid_to date,
    status text NOT NULL CHECK (status IN ('Draft','Published','Retired')),
    is_fictitious boolean NOT NULL, source_note varchar(500) NOT NULL,
    min_rest_minutes int NOT NULL CHECK (min_rest_minutes >= 0),
    max_daily_minutes int NOT NULL, max_weekly_minutes int NOT NULL,
    ordinary_daily_minutes int NOT NULL, night_from time NOT NULL, night_to time NOT NULL,
    min_hiring_age int NOT NULL, minor_age int NOT NULL, minor_max_daily_minutes int NOT NULL, minor_latest_end time NOT NULL,
    roster_notice_days int NOT NULL,
    -- NULL = ese país no tiene la regla (§7.9)
    ordinary_weekly_minutes int, second_tier_weekly_minutes int, night_shift_from_minutes int, min_weekly_rest_minutes int,
    CHECK (second_tier_weekly_minutes > ordinary_weekly_minutes),
    CHECK (ordinary_daily_minutes <= max_daily_minutes AND minor_max_daily_minutes <= max_daily_minutes),
    CONSTRAINT ex_labor_rules_one_published EXCLUDE USING gist (
        country_code WITH =, daterange(valid_from, valid_to, '[]') WITH &&) WHERE (status = 'Published')
);
CREATE TABLE hr.labor_holidays (
    country_code char(2) NOT NULL, region varchar(20) NOT NULL DEFAULT '*', day date NOT NULL,
    name varchar(80) NOT NULL, source_note varchar(300) NOT NULL,
    PRIMARY KEY (country_code, region, day)
);

-- Cuadrante --------------------------------------------------------------------
CREATE TABLE hr.staffing_rules (                            -- cuánta gente pide la programación
    id uuid PRIMARY KEY, cinema_id uuid NOT NULL, position_code varchar(20) NOT NULL REFERENCES hr.positions,
    driver text NOT NULL CHECK (driver IN ('OpeningHours','Entrance','Exit')),
    offset_before_min int NOT NULL DEFAULT 0, offset_after_min int NOT NULL DEFAULT 0,
    seats_per_person int CHECK (seats_per_person > 0), min_people int NOT NULL CHECK (min_people >= 0),
    is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE hr.rosters (
    id uuid PRIMARY KEY, cinema_id uuid NOT NULL, week_start date NOT NULL CHECK (extract(isodow FROM week_start) = 1),
    status text NOT NULL CHECK (status IN ('Draft','Published')), published_version int NOT NULL DEFAULT 0,
    change_seq int NOT NULL DEFAULT 0,                      -- sube de uno en uno con cada cambio de turno (§18.6)
    demand_hash char(64), published_at timestamptz, published_by uuid,
    UNIQUE (cinema_id, week_start)
);
CREATE TABLE hr.shifts (
    id uuid PRIMARY KEY, roster_id uuid NOT NULL REFERENCES hr.rosters,
    cinema_id uuid NOT NULL, business_date date NOT NULL,
    position_code varchar(20) NOT NULL REFERENCES hr.positions,
    employee_id uuid REFERENCES hr.employees,               -- NULL = vacante
    starts_at_utc timestamptz NOT NULL, ends_at_utc timestamptz NOT NULL,
    break_starts_at_utc timestamptz, break_ends_at_utc timestamptz,
    rest_until_utc timestamptz NOT NULL,                    -- fin + descanso mínimo (o menos, con excepción)
    status text NOT NULL CHECK (status IN ('Draft','Published','Cancelled')),
    override_reason varchar(300), override_by uuid,
    CHECK (starts_at_utc < ends_at_utc AND ends_at_utc <= rest_until_utc),
    CHECK (ends_at_utc - starts_at_utc <= interval '16 hours'),            -- cordura; el tope real es de aplicación
    CHECK ((break_starts_at_utc IS NULL) = (break_ends_at_utc IS NULL)),
    CHECK (break_starts_at_utc IS NULL OR (starts_at_utc < break_starts_at_utc
           AND break_starts_at_utc < break_ends_at_utc AND break_ends_at_utc < ends_at_utc)),
    CHECK ((override_reason IS NULL) = (override_by IS NULL)),
    CONSTRAINT ex_shifts_person_rest EXCLUDE USING gist (                  -- cualquier complejo
        employee_id WITH =, tstzrange(starts_at_utc, rest_until_utc, '[)') WITH &&
    ) WHERE (status <> 'Cancelled')
);
CREATE INDEX ix_shifts_roster ON hr.shifts (roster_id, business_date);

-- Ausencias ----------------------------------------------------------------------
CREATE TABLE hr.absences (
    id uuid PRIMARY KEY, employee_id uuid NOT NULL REFERENCES hr.employees,
    kind text NOT NULL CHECK (kind IN ('Vacation','SickLeave','PaidLeave','UnpaidLeave','Parental')),
    starts_on date NOT NULL, ends_on date NOT NULL, CHECK (ends_on >= starts_on),
    status text NOT NULL CHECK (status IN ('Requested','Approved','Rejected','Cancelled')),
    evidence_received boolean NOT NULL DEFAULT false,       -- nunca el diagnóstico
    requested_by uuid NOT NULL, decided_by uuid, decided_at timestamptz, decision_note varchar(300),
    CHECK (status NOT IN ('Approved','Rejected') OR decided_by IS NOT NULL),
    CONSTRAINT ex_absences_no_overlap EXCLUDE USING gist (
        employee_id WITH =, daterange(starts_on, ends_on, '[]') WITH &&
    ) WHERE (status IN ('Requested','Approved'))
);

-- Asistencia ---------------------------------------------------------------------
CREATE TABLE hr.work_entries (
    id uuid PRIMARY KEY, employee_id uuid NOT NULL REFERENCES hr.employees,
    cinema_id uuid NOT NULL, shift_id uuid UNIQUE REFERENCES hr.shifts,     -- NULL = trabajo sin turno
    business_date date NOT NULL,
    clock_in_utc timestamptz NOT NULL, clock_out_utc timestamptz,           -- lo marcado
    approved_in_utc timestamptz, approved_out_utc timestamptz,              -- lo que cuenta
    approved_break_in_utc timestamptz, approved_break_out_utc timestamptz,
    adjustment_reason varchar(300), approved_by uuid, approved_at timestamptz,
    status text NOT NULL CHECK (status IN ('Open','Incomplete','PendingReview','Approved','Discarded')),
    CHECK (clock_out_utc IS NULL OR clock_out_utc > clock_in_utc),
    CHECK (status NOT IN ('PendingReview') OR clock_out_utc IS NOT NULL),
    CHECK (status <> 'Approved' OR (approved_in_utc < approved_out_utc AND approved_by IS NOT NULL)),
    CHECK (status <> 'Approved' OR (approved_in_utc = clock_in_utc AND approved_out_utc IS NOT DISTINCT FROM clock_out_utc)
           OR adjustment_reason IS NOT NULL),
    CONSTRAINT ex_work_entries_person EXCLUDE USING gist (
        employee_id WITH =, tstzrange(approved_in_utc, approved_out_utc, '[)') WITH &&
    ) WHERE (status = 'Approved')
);
CREATE UNIQUE INDEX ux_work_entries_one_open ON hr.work_entries (employee_id) WHERE status = 'Open';
CREATE TABLE hr.clock_events (                              -- solo INSERT: corregir = añadir
    id uuid PRIMARY KEY, employee_id uuid NOT NULL REFERENCES hr.employees, cinema_id uuid NOT NULL,
    work_entry_id uuid REFERENCES hr.work_entries,
    kind text NOT NULL CHECK (kind IN ('In','Out','BreakStart','BreakEnd')),
    occurred_at_utc timestamptz NOT NULL, recorded_at_utc timestamptz NOT NULL,
    source text NOT NULL CHECK (source IN ('ManagerEntry','Self','Kiosk')), recorded_by uuid NOT NULL,
    corrects_event_id uuid REFERENCES hr.clock_events, reason varchar(300),
    client_request_id uuid NOT NULL UNIQUE,                 -- doble toque o reintento = mismo marcaje
    CHECK (corrects_event_id IS NULL OR reason IS NOT NULL)
);

-- Prenómina: libro de lo ya exportado ----------------------------------------------
CREATE TABLE hr.prepayroll_exports (
    id uuid PRIMARY KEY, seq int NOT NULL UNIQUE,           -- máx + 1: dos exportaciones a la vez no caben
    period_start date NOT NULL, period_end date NOT NULL CHECK (period_end >= period_start),
    content_hash char(64) NOT NULL,
    created_by uuid NOT NULL, created_at timestamptz NOT NULL
);
CREATE TABLE hr.prepayroll_lines (
    export_id uuid NOT NULL REFERENCES hr.prepayroll_exports,
    work_entry_id uuid REFERENCES hr.work_entries, absence_id uuid REFERENCES hr.absences,
    bucket text NOT NULL CHECK (bucket IN ('WORKED','NIGHT','HOLIDAY','OVERTIME','ABSENCE')),
    business_date date NOT NULL, cinema_id uuid,            -- NULL en ausencias
    quantity int NOT NULL CHECK (quantity <> 0),            -- minutos, o días si es ausencia; negativo = corrige
    rule_set_id uuid REFERENCES hr.labor_rule_sets,         -- con qué reglas se clasificó; NULL en ausencias
    CHECK ((bucket = 'ABSENCE') = (rule_set_id IS NULL)),
    CHECK (num_nonnulls(work_entry_id, absence_id) = 1 AND (bucket = 'ABSENCE') = (absence_id IS NOT NULL)),
    CONSTRAINT ux_prepayroll_lines UNIQUE NULLS NOT DISTINCT (export_id, work_entry_id, absence_id, bucket, business_date)
);
CREATE FUNCTION hr.reject_change() RETURNS trigger LANGUAGE plpgsql AS
$$ BEGIN RAISE EXCEPTION '% es inmutable', TG_TABLE_NAME USING ERRCODE = 'restrict_violation'; END $$;
CREATE TRIGGER tr_clock_events_immutable BEFORE UPDATE OR DELETE ON hr.clock_events
    FOR EACH ROW EXECUTE FUNCTION hr.reject_change();
CREATE TRIGGER tr_prepayroll_lines_immutable BEFORE UPDATE OR DELETE ON hr.prepayroll_lines
    FOR EACH ROW EXECUTE FUNCTION hr.reject_change();
```

**La consulta de la prenómina**, que escribe solo diferencias. `current_classification` es lo que devuelve el clasificador:

```sql
INSERT INTO hr.prepayroll_lines (export_id, work_entry_id, bucket, business_date, cinema_id, quantity, rule_set_id)
SELECT :export_id, c.work_entry_id, c.bucket, c.business_date, c.cinema_id, c.minutes - coalesce(d.minutes, 0), c.rule_set_id
FROM current_classification c
LEFT JOIN (SELECT work_entry_id, bucket, sum(quantity) AS minutes
           FROM hr.prepayroll_lines WHERE work_entry_id IS NOT NULL GROUP BY 1, 2) d
       ON d.work_entry_id = c.work_entry_id AND d.bucket = c.bucket
WHERE c.minutes <> coalesce(d.minutes, 0);
```

`current_classification` tiene que incluir **con cero minutos** las cubetas y jornadas que ya se exportaron y ahora no tienen nada (por ejemplo, una jornada descartada). Si se omiten, su corrección no sale.

### 13.3 Alcance C: ampliación de `hr` (3 tablas) y esquema `payroll` (11 tablas)

```sql
CREATE SCHEMA payroll;

-- Añadidos a hr que solo pide el alcance C ------------------------------------------
CREATE TABLE hr.leave_ledger (                              -- el saldo es la suma; no hay columna "saldo"
    id uuid PRIMARY KEY, employee_id uuid NOT NULL REFERENCES hr.employees, kind text NOT NULL,
    entry_date date NOT NULL, days numeric(6,2) NOT NULL CHECK (days <> 0),
    source text NOT NULL CHECK (source IN ('Accrual','Taken','Reversal','Expiry','Adjustment','PaidOut')),
    absence_id uuid REFERENCES hr.absences, note varchar(300)
);
CREATE UNIQUE INDEX ux_leave_ledger_accrual ON hr.leave_ledger (employee_id, kind, entry_date) WHERE source = 'Accrual';
CREATE TABLE hr.employee_documents (                        -- solo metadatos: el archivo no se guarda aquí
    id uuid PRIMARY KEY, employee_id uuid NOT NULL REFERENCES hr.employees, kind varchar(40) NOT NULL,
    received_on date, expires_on date, note varchar(300)
);
CREATE TABLE hr.shift_swaps (
    id uuid PRIMARY KEY, shift_id uuid NOT NULL REFERENCES hr.shifts,
    from_employee_id uuid NOT NULL, to_employee_id uuid NOT NULL, CHECK (from_employee_id <> to_employee_id),
    status text NOT NULL CHECK (status IN ('Proposed','Accepted','Approved','Rejected','Withdrawn')), decided_by uuid
);

-- Qué vale -----------------------------------------------------------------------------
CREATE TABLE payroll.pay_groups (                           -- mismo país, moneda y frecuencia
    id uuid PRIMARY KEY, name varchar(80) NOT NULL UNIQUE, country_code char(2) NOT NULL, currency char(3) NOT NULL,
    frequency text NOT NULL CHECK (frequency IN ('Weekly','Biweekly','SemiMonthly','Monthly'))
);
CREATE TABLE payroll.compensations (
    id uuid PRIMARY KEY, employee_id uuid NOT NULL, contract_id uuid NOT NULL,      -- sin FK: otro módulo
    pay_group_id uuid NOT NULL REFERENCES payroll.pay_groups,
    kind text NOT NULL CHECK (kind IN ('Hourly','Monthly')), amount numeric(12,4) NOT NULL CHECK (amount > 0),
    valid_from date NOT NULL, valid_to date, reason varchar(200) NOT NULL, created_by uuid NOT NULL,
    status text NOT NULL CHECK (status IN ('Active','Voided')),
    CHECK (valid_to IS NULL OR valid_to >= valid_from),
    CONSTRAINT ex_compensations_no_overlap EXCLUDE USING gist (
        employee_id WITH =, daterange(valid_from, valid_to, '[]') WITH &&) WHERE (status = 'Active')
);
CREATE TABLE payroll.country_packs (
    id uuid PRIMARY KEY, country_code char(2) NOT NULL, name varchar(80) NOT NULL, version int NOT NULL,
    valid_from date NOT NULL, valid_to date, currency char(3) NOT NULL, definition jsonb NOT NULL,
    definition_hash char(64) NOT NULL, is_fictitious boolean NOT NULL, source_note varchar(500) NOT NULL,
    status text NOT NULL CHECK (status IN ('Draft','Published','Retired')), published_by uuid, reviewed_by varchar(120),
    UNIQUE (country_code, version),
    CHECK (status <> 'Published' OR is_fictitious OR reviewed_by IS NOT NULL),      -- nadie publica tasas reales sin revisor
    CONSTRAINT ex_country_packs_one_published EXCLUDE USING gist (
        country_code WITH =, daterange(valid_from, valid_to, '[]') WITH &&) WHERE (status = 'Published')
);

-- Periodo, corrida y recibo -------------------------------------------------------------
CREATE TABLE payroll.periods (
    id uuid PRIMARY KEY, pay_group_id uuid NOT NULL REFERENCES payroll.pay_groups,
    starts_on date NOT NULL, ends_on date NOT NULL, payment_date date NOT NULL,
    status text NOT NULL CHECK (status IN ('Open','Closed')), closed_at timestamptz,
    CHECK (ends_on >= starts_on),
    CONSTRAINT ex_periods_no_overlap EXCLUDE USING gist (
        pay_group_id WITH =, daterange(starts_on, ends_on, '[]') WITH &&)
);
CREATE TABLE payroll.runs (
    id uuid PRIMARY KEY, period_id uuid NOT NULL REFERENCES payroll.periods,
    kind text NOT NULL CHECK (kind IN ('Regular','OffCycle')), purpose varchar(60),
    status text NOT NULL CHECK (status IN ('Draft','Calculating','Calculated','PendingApproval','Approved','Closed','Failed','Voided')),
    calculation_no int NOT NULL DEFAULT 0, country_pack_id uuid REFERENCES payroll.country_packs, input_hash char(64),
    calculated_by uuid, submitted_by uuid, approved_by uuid, approved_at timestamptz, closed_at timestamptz,
    return_reason varchar(300),
    CHECK (status NOT IN ('Approved','Closed') OR (approved_by IS NOT NULL AND input_hash IS NOT NULL)),
    CONSTRAINT ck_runs_segregation CHECK (approved_by IS NULL OR
        (approved_by IS DISTINCT FROM calculated_by AND approved_by IS DISTINCT FROM submitted_by))
);
CREATE UNIQUE INDEX ux_runs_one_regular ON payroll.runs (period_id) WHERE kind = 'Regular' AND status <> 'Voided';
CREATE TABLE payroll.payslips (
    id uuid PRIMARY KEY, run_id uuid NOT NULL REFERENCES payroll.runs, employee_id uuid NOT NULL,
    calculation_no int NOT NULL, status text NOT NULL CHECK (status IN ('Draft','NeedsReview','Issued')),
    number varchar(30) UNIQUE, currency char(3) NOT NULL,
    employee_snapshot jsonb NOT NULL,                       -- nombre, documento, puesto y contrato de entonces
    gross numeric(12,2) NOT NULL, deductions numeric(12,2) NOT NULL, net numeric(12,2) NOT NULL,
    employer_cost numeric(12,2) NOT NULL, issued_at timestamptz,
    UNIQUE (run_id, employee_id),
    CHECK (net = gross - deductions), CHECK (status = 'NeedsReview' OR net >= 0),
    CHECK (status <> 'Issued' OR (number IS NOT NULL AND issued_at IS NOT NULL))
);
CREATE TABLE payroll.payslip_lines (
    payslip_id uuid NOT NULL REFERENCES payroll.payslips ON DELETE CASCADE, line_no int NOT NULL,
    side text NOT NULL CHECK (side IN ('Earning','Deduction','Employer')), concept varchar(30) NOT NULL,
    cinema_id uuid, quantity numeric(12,4), unit varchar(10), rate numeric(14,6),
    amount numeric(12,2) NOT NULL, origin_period_id uuid REFERENCES payroll.periods,
    explain jsonb NOT NULL, PRIMARY KEY (payslip_id, line_no)
);
CREATE TABLE payroll.adjustments (                          -- entrada manual o retroactiva; la aprueba otra persona
    id uuid PRIMARY KEY, employee_id uuid NOT NULL, target_period_id uuid NOT NULL REFERENCES payroll.periods,
    origin_period_id uuid REFERENCES payroll.periods, concept varchar(30) NOT NULL, amount numeric(12,2) NOT NULL CHECK (amount <> 0),
    reason varchar(300) NOT NULL, created_by uuid NOT NULL, approved_by uuid, CHECK (approved_by IS DISTINCT FROM created_by)
);
CREATE TABLE payroll.carry_overs (                          -- lo que no cupo en el neto
    id uuid PRIMARY KEY, employee_id uuid NOT NULL, concept varchar(30) NOT NULL,
    from_payslip_id uuid NOT NULL REFERENCES payroll.payslips, amount numeric(12,2) NOT NULL CHECK (amount > 0),
    settled_payslip_id uuid REFERENCES payroll.payslips, UNIQUE (from_payslip_id, concept)
);
CREATE TABLE payroll.payment_orders (                       -- registro del pago; el dinero sale por el banco
    id uuid PRIMARY KEY, payslip_id uuid NOT NULL REFERENCES payroll.payslips, amount numeric(12,2) NOT NULL CHECK (amount > 0),
    status text NOT NULL CHECK (status IN ('Pending','Sent','Paid','Failed')), external_ref varchar(80), idempotency_key uuid NOT NULL UNIQUE
);
CREATE UNIQUE INDEX ux_payment_orders_one_live ON payroll.payment_orders (payslip_id) WHERE status <> 'Failed';
CREATE TABLE payroll.access_log (                           -- LECTURAS de datos salariales
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, occurred_at timestamptz NOT NULL, actor_user_id uuid NOT NULL,
    subject_employee_id uuid, resource varchar(40) NOT NULL, resource_id uuid, purpose varchar(200), record_count int NOT NULL
);

-- Lo cerrado no se toca ---------------------------------------------------------------------
CREATE FUNCTION payroll.guard_closed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE closed boolean;
BEGIN
    IF TG_TABLE_NAME = 'runs' THEN closed := OLD.status = 'Closed';
    ELSIF TG_TABLE_NAME = 'payslips' THEN closed := OLD.status = 'Issued';
    ELSE SELECT p.status = 'Issued' INTO closed FROM payroll.payslips p
         WHERE p.id = CASE WHEN TG_OP = 'INSERT' THEN NEW.payslip_id ELSE OLD.payslip_id END;
    END IF;
    IF closed THEN RAISE EXCEPTION '% cerrada: corrige con un ajuste', TG_TABLE_NAME USING ERRCODE = 'restrict_violation'; END IF;
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER tr_runs_closed BEFORE UPDATE OR DELETE ON payroll.runs FOR EACH ROW EXECUTE FUNCTION payroll.guard_closed();
CREATE TRIGGER tr_payslips_closed BEFORE UPDATE OR DELETE ON payroll.payslips FOR EACH ROW EXECUTE FUNCTION payroll.guard_closed();
CREATE TRIGGER tr_lines_closed BEFORE INSERT OR UPDATE OR DELETE ON payroll.payslip_lines FOR EACH ROW EXECUTE FUNCTION payroll.guard_closed();
```

---

## 14. Pantallas

Todo va dentro del `backoffice` que ya existe. **No hace falta una aplicación nueva.** «Mi espacio» es una sección de esa misma aplicación, pensada primero para el móvil, que ve cualquier empleado vinculado aunque no tenga ningún rol.

### 14.1 Alcance B (11 pantallas)

| # | Pantalla | Quién | Lo que no puede faltar |
|---|---|---|---|
| P-01 | Personas | RRHH, gerente ⓒ | Búsqueda, situación, contratos por vencer |
| P-02 | Ficha de persona | RRHH, gerente ⓒ (parcial) | Pestañas de contratos, complejos y datos sensibles (solo RRHH), y botón de salida |
| P-03 | **Cuadrante semanal** | Gerente ⓒ | Ver §14.3 |
| P-04 | Reglas de personal del complejo | Gerente ⓒ | Editar la regla y ver al lado cómo cambia un día real |
| P-05 | Asistencia del día | Gerente ⓒ | Quién llegó, quién falta, incidencias, aprobar en bloque |
| P-06 | Ausencias | Gerente ⓒ, RRHH | Bandeja, calendario y **turnos que quedarían sin cubrir** |
| P-07 | Prenómina | RRHH | Pendientes, vista previa de diferencias, historial |
| P-08 | Reglas laborales y festivos | RRHH | Vigencia, fuente y marca de ficticio bien visible |
| P-09 | Mi espacio · Turnos | Empleado | Semana, complejo, compañeros |
| P-10 | Mi espacio · Marcaje y horas | Empleado | Un botón grande. Lo marcado frente a lo aprobado |
| P-11 | Mi espacio · Ausencias | Empleado | Pedir, retirar, estado |

### 14.2 Alcance C (9 más)

| # | Pantalla | Quién | Lo que no puede faltar |
|---|---|---|---|
| P-12 | Remuneraciones | Analista | Historial con vigencias |
| P-13 | Ajustes y anticipos | Analista, aprobador | Periodo de origen, motivo, quién aprueba |
| P-14 | Corrida | Analista, aprobador | Pasos, progreso, número de cálculo, variaciones, aviso de datos cambiados |
| P-15 | Recibo con traza | Analista, aprobador | Cada línea se abre y enseña su cuenta |
| P-16 | Paquetes de país | Analista, aprobador | Comparar versiones y probar con un caso antes de publicar |
| P-17 | Pagos y asiento | Analista, Finanzas (solo asiento) | Fallidos, exportación |
| P-18 | Registro de lecturas | Aprobador | Filtro por persona consultada y por quien consulta |
| P-19 | Mi espacio · Recibos | Empleado | Lista, detalle explicado, versión para imprimir |
| P-20 | Mi espacio · Saldo y permutas | Empleado | Movimientos que forman el saldo |

### 14.3 El cuadrante

Es la pantalla que se enseña en una demo. Aquí, con las funciones de §5.6; `▓` es la película y `░` la limpieza:

```text
Centro · semana del 17 de mayo            [Copiar semana anterior]  [Publicar]
Viendo ahora: Carla, Diego        ⚠ La programación cambió: sábado, 19:00–19:30

SÁBADO 22        ·   16  ·   17  ·   18  ·   19  ·   20  ·   21  ·   22  ·
Sala 1               ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░
Sala 2                   ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░
Sala 3                         ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░
Acomodador pide   2   2   1   1   0   0   1   3   2   0   0   0   0   0   0
           hay    2   2   2   2   2   2   2   ✖2  2   1   1   1   1   0   0
Limpieza pide     0   0   0   0   0   0   2   3   0   0   0   3   3   0   2
           hay    0   0   0   0   0   0   3   3   3   3   3   3   3   3   3
Ana F.           ├─────────────────── Acomodador ───────────────────┤
Carlos F.        ├─────────── Acomodador ───────────┤
Elisa, Iván, Leo                         ├──────────── Limpieza ────────────┤
(vacante)                                ├───────── Acomodador ─────────┤  [Asignar]
Bruno F.               ocupado en otro complejo de 17:00 a 23:00
```

- **Funciones arriba, personas abajo**, en el mismo eje de tiempo. La relación se entiende sin explicarla.
- Arrastrar un turno valida al soltar y dice **por qué** no se puede.
- Todo se puede hacer también con teclado y con un formulario. Una rejilla que solo funciona arrastrando no es accesible.
- En el móvil, el gerente ve un día en lista y no la rejilla.

---

## 15. Tiempo real: dónde aporta SignalR y dónde no

El proyecto ya tendrá tres *hubs*: mapa de butacas, compra y backoffice (03 §4.5.7). El cuadrante usa la misma técnica en un hub propio del módulo, porque es el único en el que el cliente también manda algo (§18.6). El resto de avisos cabe en el de backoffice.

| Dónde | Alc. | ¿Aporta? | Por qué |
|---|---|---|---|
| **Cuadrante con dos editores** | B | **Sí, y es lo único nuevo** | Es el primer caso de ida y vuelta: *presencia* («Diego está aquí»), cambios turno a turno y aviso antes de chocar. El mapa de butacas solo recibe |
| Marcajes del día | B | Algo | El gerente ve llegar a su gente. Es un aviso más en el grupo del complejo, barato pero sin novedad |
| Aprobador de nómina con la corrida abierta | C | Sí, un poco | «Esta corrida se ha recalculado» evita aprobar en vano |
| Progreso de la corrida | C | **Casi nada** | Con decenas de empleados termina enseguida. Vale una consulta cada pocos segundos. Una barra de progreso para algo instantáneo es adorno |
| Mis turnos, mis recibos | B/C | No | Se miran una vez. Para avisar está el correo |
| Contratos, bajas, aprobaciones | B/C | No | Nadie espera delante de la pantalla |
| Marcar la entrada | B | No | Es una orden: va por HTTP y necesita respuesta fiable |

**Reglas de uso**, las mismas del resto del proyecto:

1. **Las órdenes van por HTTP.** El hub suscribe y avisa. Si se cae, todo sigue funcionando y el choque se detecta al guardar (RN-HR-042).
2. **Un grupo por complejo y semana.** El permiso `roster.manage` ⓒ se comprueba al unirse.
3. **El mensaje lleva qué cambió, su versión y quién lo hizo.** Si la versión salta, el cliente recarga.
4. **Nunca datos sensibles ni importes** (RN-NOM-061), tampoco el motivo de una ausencia.
5. **La presencia caduca.** Va por conexión, no por usuario (hay quien abre dos pestañas), y se borra al desconectar. Con una réplica basta la memoria; con varias, el *backplane* de Redis ya previsto **no** la comparte: solo reenvía mensajes. Habría que guardarla aparte.

El módulo define su propio puerto de avisos, como hace Bookings. En la versión Java, los mismos mensajes van por STOMP, y la presencia se obtiene de los eventos de conexión y suscripción.

---

## 16. Alcance y orden de construcción

Para una persona a tiempo parcial, la regla es la del resto del plan: **cada entrega termina en algo que se puede enseñar**, y se puede parar en cualquiera sin dejar nada a medias.

### 16.1 Alcance B, en tres entregas

> **Lo recomendado es más corto:** la versión mínima de [§18.8](#188-historias-y-horas) toma la necesidad de personal y el cuadrante de B1, el clasificador de B2 y la edición en vivo de B3. Las tres entregas siguientes son B completo.

| Entrega | Qué se enseña | Historias | Reglas principales |
|---|---|---|---|
| **B1 · Cuánta gente hace falta** ⭐ | Programar tres funciones y ver aparecer el hueco de las 19:00. Dos gerentes intentan coger a la misma persona y solo uno puede | HU-16 (sin readmisión), HU-17, HU-18, HU-20 | RN-HR-001, 005, 007, 012, 021–028, 030–033, 035, 036, 038, 040 |
| **B2 · Qué horas salieron** ⭐ | Un turno de 20:00 a 01:00 en víspera de festivo, clasificado. Corregirlo después de exportar | HU-21, HU-22, HU-24 | RN-HR-046–056, 067–070, 072–075 |
| **B3 · El día a día** | Dos personas en el mismo cuadrante, en vivo. Alguien se va y pierde el acceso solo | HU-19, HU-23, HU-25 | RN-HR-013, 014, 016, 017, 042, 059–064 |

Mientras no exista B3, los accesos se quitan a mano en Users, como ya prevé el plan.

**Lo primero que se quita si el tiempo aprieta**, en este orden: copiar la semana, marcaje desde el móvil (lo registra el gerente), ver el cuadrante del equipo, excepciones de descanso, disponibilidad y ausencias pedidas por el empleado (las registra RRHH).

**No se quita:** descanso y solape, clasificador con sus pruebas, exportar diferencias y que nadie apruebe sus horas. Sin eso es una tabla con fechas.

### 16.2 Alcance C, si algún día procede

| Entrega | Qué se enseña | Historias |
|---|---|---|
| **C1 · El motor, sin pantallas** | El ejemplo de §7.6 como prueba automática, y 20.000 casos al azar que nunca dan un neto negativo | HU-27, HU-28 en parte |
| **C2 · La corrida con dos personas** | Calcular, enviar, que otra apruebe, cerrar | HU-26, HU-28, HU-29 |
| **C3 · Recibo y confidencialidad** | «¿Por qué 15,75?» y «¿quién miró mi sueldo?» | HU-31, HU-33 |
| **C4 · Correcciones y salida** | Ajuste de un mes cerrado, liquidación, pagos | HU-30, HU-32, HU-34, HU-35 |

C1 tiene sentido suelto: es un motor pequeño, puro y muy probado, sin interfaz ni datos personales. Si apetece tocar nómina **sin** comprometerse con C, ese es el sitio donde parar.

### 16.3 Qué tiene más valor de portafolio

| Pieza | Valor | Alc. | Qué se cuenta |
|---|---|---|---|
| Necesidad de personal desde las funciones | **Alto** | B | Un módulo que usa datos de otro para ayudar a decidir. Es lo más propio de un cine |
| Clasificador con dos implementaciones | **Alto** | B | Pruebas por propiedades, zonas horarias, cambio de hora |
| Tope semanal con bloqueo de fila | **Alto** | B | Un fallo de concurrencia que `EXCLUDE` no cubre, con la prueba que lo demuestra |
| Cuadrante colaborativo | **Alto** | B | SignalR de ida y vuelta, presencia, conflicto resuelto con criterio |
| Exportar diferencias | Medio-alto | B | Idempotencia y corrección sobre algo ya entregado |
| Accesos que se cierran solos | Medio | B | Evento entre módulos con un efecto de seguridad claro |
| Separación de funciones y auditoría de lecturas | Medio-alto | C | Control interno, habitual en banca y en sistemas de gestión |
| Motor con paquete de país | Medio | C | Se parece mucho a Tarifas |
| Vacaciones, documentos, permutas | Bajo | C | Pantallas de mantenimiento |

**Para Java:** el clasificador es el mejor candidato para hacerlo dos veces. Es una función pura, sin infraestructura, y los mismos casos en un archivo JSON sirven para las dos versiones. Obliga a aprender `java.time` de verdad.

---

## 17. Preguntas abiertas

Continúan las Q-01 a Q-20 de 01 §15. Ninguna bloquea el plan actual.

| ID | Alc. | Pregunta | Mientras no respondas | Por qué importa |
|---|---|---|---|---|
| **Q-21** | B/C | **¿Para qué país?** | ✅ **República Dominicana.** Las pruebas siguen usando también el país ficticio `ZZ` | Fija jornada, nocturnidad, festivos y horas extra en B, y absolutamente todo en C. Es la misma pregunta que Q-01 |
| **Q-22** | — | ¿Qué alcance: A, B o C? | ✅ **La versión mínima, después del final «Portafolio» y de la factura electrónica** | §1.6 |
| Q-23 | — | ¿Te interesan ofertas de ERP, RRHH, nómina o control horario? | ✅ **Sí, ERP.** El orden de ampliaciones está en 08 §1 | Es lo que más cambiaría la recomendación |
| Q-24 | C | ¿Tienes un contador o asesor laboral que revise las reglas? | No: solo paquetes ficticios | Sin revisor no se publica un paquete real (RN-NOM-009) |
| Q-25 | B | ¿El personal se comparte entre complejos? | Sí | Si no, sobran las asignaciones múltiples y la regla más vistosa |
| Q-26 | B | ¿Las horas extra se cuentan por día o por semana? | ✅ En RD, **las dos**, sin contarlas dos veces (§7.9) | RN-HR-071 |
| Q-27 | B | ¿La pausa se paga? | No | Cambia todos los totales |
| Q-28 | B | ¿Se puede marcar desde el móvil propio? | Sí, sin verificar ubicación y con aprobación | La alternativa es que lo registre el gerente |
| Q-29 | B | ¿Se contratan menores? | Sí, con sus límites; en la demo, una persona ficticia | Si no, basta con la edad mínima |
| Q-30 | B | ¿Quién aprueba las horas del gerente? | `HrManager` | RN-HR-053 |
| Q-31 | B | ¿Los empleados ven los turnos de sus compañeros? | Sí: nombre, puesto y horario | Costumbre en el sector, pero es un dato personal |
| Q-32 | B | ¿Qué programa de nómina recibe el archivo? | Ninguno: CSV genérico | Uno real tendría su propio formato |
| Q-33 | B | ¿Semana de lunes a domingo? | Sí | Algunas cadenas trabajan de jueves a miércoles, por los estrenos |
| Q-34 | C | ¿Semanal, quincenal o mensual? ¿Por horas o salario fijo? | Mensual, por horas | Los tramos del impuesto dependen de la frecuencia |
| Q-35 | C | ¿El gerente debe ver el coste laboral en dinero? | No, solo horas | Confidencialidad (RN-NOM-062) |
| Q-36 | C | ¿Quiénes calculan y aprueban? | Dos usuarios de demo distintos | Con uno solo no se puede cerrar ninguna nómina |
| Q-37 | C | Un ajuste retroactivo, ¿con las reglas de entonces o con las de ahora? | Con las de entonces | Depende del país |

> Q-33 merece un comentario. La «semana de cine» comercial suele empezar el día de los estrenos (01), pero la laboral suele ir de lunes a domingo. Son dos calendarios distintos y aquí manda el laboral.

---

## 18. Diseño técnico en .NET y coste

> **Autor:** arquitecto .NET. Sigue las convenciones de [03](03-plan-implementacion-dotnet.md). Nada de esto está en el plan principal: la versión mínima (§18.8) es una ampliación posterior a S14, en el orden de [08 §1](08-republica-dominicana-y-erp.md#1-respuesta-corta); el resto solo se usaría si algún día se hace B completo.

### 18.1 Respuesta corta

| Qué | Backend | Frontend | Total | A 17,5 h/semana |
|---|---:|---:|---:|---|
| **Versión mínima** ⭐ (§18.8) | 76 h | 56 h | **132 h** | ≈ 8 semanas |
| B1 · Cuánta gente hace falta | 104 h | 74 h | 178 h | ≈ 11 semanas |
| B2 · Qué horas salieron | 62 h | 40 h | 102 h | ≈ 6 semanas |
| B3 · El día a día | 43 h | 32 h | 75 h | ≈ 5 semanas |
| **B completo** (B1 + B2 + B3) | **209 h** | **146 h** | **355 h** | ≈ 22 semanas |
| C, además de B | | | 265–400 h | 17–25 semanas |

**B completo no compensa como ampliación. La versión mínima, sí.** B completo suma un 36 % a las 995 h del proyecto. A cambio enseña cuatro cosas nuevas (§1.3), y la versión mínima ya enseña tres: que un módulo use los datos de otro para sugerir una decisión, la aritmética de tiempo y el tiempo real de ida y vuelta. También incluye el tope semanal con bloqueo. Lo que queda fuera son sobre todo fichas, permisos, correos y aprobaciones, que el proyecto ya demuestra.

La versión mínima además evita los datos sensibles, y con ellos casi todos los choques del Anexo A.

### 18.2 Proyectos, agregados y puertos

Un módulo, `HumanResources`, con los cuatro proyectos de siempre (03 §3.1), esquema `hr` y las tablas de [§13.2](#132-alcance-b-esquema-hr-17-tablas).

| Agregado | Contenido | Protege |
|---|---|---|
| `Employee` | Ficha, cuenta vinculada, complejos asignados | RN-HR-001 a 006, 012, 018 |
| `EmployeePrivate` | Documento, nacimiento y contacto. **Aparte**, para que ninguna consulta de la ficha lo cargue por accidente | RN-HR-004, 005, 081 |
| `Contract` | Una vigencia; cambiar condiciones crea otra | RN-HR-007 a 011 |
| `Termination` | Último día, motivo y corte de accesos | RN-HR-013, 014, 017 |
| `Roster` | Semana de un complejo, publicación, huella de la necesidad y `ChangeSeq` | RN-HR-024, 035 a 040, 043 |
| `Shift` | **Agregado propio**, no hijo de `Roster`: dos personas editan turnos distintos sin chocar | RN-HR-025 a 034, 041, 042 |
| `WorkEntry` | Jornada con sus marcajes, lo marcado y lo aprobado | RN-HR-046 a 057 |
| `Absence` | Solicitud y decisión | RN-HR-059 a 064 |
| `LaborRuleSet`, `StaffingRules`, `PrePayrollExport` | Parámetros por país, reglas por complejo y libro de lo exportado | RN-HR-021 a 023, 036, 072 a 076 |

**Servicios de dominio**, todos funciones puras: `ShiftAssignmentPolicy` (devuelve **todos** los incumplimientos, como `ShowtimeSchedulingPolicy`), `StaffingDemand`, `EntryMatcher`, `HourClassifier` y `PrePayrollLedger`.

**Puertos de Application:** `IEmployeeLock` (bloquea una o varias personas, en orden), `ICinemaSchedule`, `ICinemaOperations` e `IAccountDirectory` (adaptadores de las API de Showtimes, Cinemas y Users), `IRosterNotifier` e `IRosterVersions` (tiempo real).

| Tarea | Frecuencia | Qué hace |
|---|---|---|
| `EndAccessWorker` | 15 min | Busca bajas y asignaciones cuyo último día operativo ya terminó y sin `access_revoked_at`. Publica el evento y pone la marca en la misma transacción |
| `MissingClockOutWorker` | 5 min | Pasa a `Incomplete` lo que superó el margen (RN-HR-050) |

**Cambios hechos en §13.2** al encajarlo con 03. Las 61 pruebas del Anexo B se repitieron con ellos y pasan:

1. `availability_rules.day_of_week` va de 0 a 6, como el horario de apertura de Cinemas.
2. `rosters.change_seq`: un contador que sube de uno en uno, para que el cliente note que se perdió un aviso. `xmin` no sirve: no es consecutivo.
3. `cinema_assignments.access_revoked_at`: sin esa marca, la tarea publicaría el mismo evento en cada pasada.
4. `rule_set_id` pasa de la exportación a la **línea**. Una exportación de junio con una corrección de mayo puede usar dos juegos de reglas, y con complejos de dos países, seguro.

`labor_holidays.region` se queda, pero en B solo se usa `*`: Cinemas no guarda la región del complejo. Un festivo regional exigiría añadirla allí.

### 18.3 Endpoints

Convenciones de 03 §3: `/api/v1`, `ProblemDetails` con `code`, `version` en el detalle e `If-Match` en cada edición (`409 Common.ConcurrencyConflict`). No se repiten los errores comunes. ⓒ = se comprueba el complejo.

**Personas y contratos (B1)**

| Método y ruta | `operationId` | Permiso | Cuerpo → respuesta | Errores propios |
|---|---|---|---|---|
| `GET /admin/positions` | `listPositions` | `employees.read` | → `[{code, name, isRosterable}]` | |
| `GET /admin/employees?search=&cinemaId=&status=&expiringWithinDays=&page=&pageSize=` | `listEmployees` | `employees.read` ⓒ | → página de `{id, employeeNumber, displayName, position, status, homeCinemaId, contractEndsOn?}` | |
| `POST /admin/employees` | `createEmployee` | `employees.manage` | `{displayName, workEmail?, private:{legalName, countryCode, documentType, documentNumber, birthDate, …}}` → `201` | `409 Employee.DocumentExists` con `employeeId` |
| `GET /admin/employees/{employeeId}` | `getEmployee` | `employees.read` ⓒ | → ficha, contratos, complejos y `version`. Sin datos sensibles | |
| `PUT /admin/employees/{employeeId}` | `updateEmployee` | `employees.manage` | `{displayName, workEmail?}` → `204` | |
| `GET /admin/employees/{employeeId}/private` | `getEmployeePrivate` | `employees.sensitive` | → datos sensibles. La lectura queda registrada | |
| `PUT /admin/employees/{employeeId}/private` | `updateEmployeePrivate` | `employees.sensitive` | Datos sensibles → `204` | `409 Employee.DocumentExists` |
| `PUT /admin/employees/{employeeId}/account` | `linkEmployeeAccount` | `employees.manage` | `{userId \| null}` → `204` | `409 Employee.AccountAlreadyLinked`, `422 Employee.AccountEmailNotVerified` |
| `PUT /admin/employees/{employeeId}/assignments` | `replaceCinemaAssignments` | `employees.manage` | `{assignments:[{cinemaId, isHome, startsOn, endsOn?}]}` → `204` | `422 Employee.HomeCinemaRequired`, `409 Employee.AssignmentOverlap` |
| `POST /admin/employees/{employeeId}/contracts` | `createContract` | `employees.manage` | `{kind, reason, positionCode, countryCode, weeklyMinutes, startsOn, endsOn?}` → `201` borrador | `422 Contract.EndDateRequired` |
| `POST /admin/contracts/{contractId}/sign` | `signContract` | `employees.manage` | → `204`. Si cambia condiciones, cierra el anterior el día previo | `409 Contract.Overlap`, `409 Contract.NotDraft`, `422 Contract.BelowMinimumAge` |
| `POST /admin/contracts/{contractId}/void` | `voidContract` | `employees.manage` | `{reason}` → `204` | `409 Contract.HasApprovedHours` |

**Cuadrante (B1)**

| Método y ruta | `operationId` | Permiso | Cuerpo → respuesta | Errores propios |
|---|---|---|---|---|
| `GET /admin/cinemas/{cinemaId}/rosters/{weekStart}` | `getRoster` | `roster.manage` ⓒ | → `{status, changeSeq, demandChanged, days:[{businessDate, screenings[], demand[]}], shifts[], people[]}`. De quien trabaja en otro complejo solo llega `busy:[{fromUtc, toUtc}]` | `422 Roster.WeekStartNotMonday` |
| `POST /admin/cinemas/{cinemaId}/rosters/{weekStart}/shifts` | `createShift` | `roster.manage` ⓒ | `{positionCode, employeeId?, startsAtLocal, endsAtLocal, breakStartsAtLocal?, breakEndsAtLocal?, override?:{reason, restMinutes}}` → `201 {id, version, changeSeq, warnings[]}`. Crea el cuadrante si no existe | `409 Shift.EmployeeBusy`, `422 Shift.WeeklyLimitExceeded`, `.DailyLimitExceeded`, `.RestTooShort`, `.MinorNotAllowed`, `.EmployeeNotEligible`, `.InvalidLocalTime`, `403 Shift.OverrideNotAllowed` |
| `PUT /admin/shifts/{shiftId}` | `updateShift` | `roster.manage` ⓒ | Igual que el alta → `200 {version, changeSeq, warnings[]}` | Los del alta + `409 Shift.AlreadyStarted` |
| `DELETE /admin/shifts/{shiftId}` | `removeShift` | `roster.manage` ⓒ | → `200 {changeSeq}`. El borrador se borra; el publicado se cancela | `409 Shift.AlreadyStarted` |
| `POST /admin/cinemas/{cinemaId}/rosters/{weekStart}/publish` | `publishRoster` | `roster.manage` ⓒ | `{acceptWarnings, shortNoticeReason?}` → `200 {withoutEmail[]}` | `422 Roster.NotPublishable` con `problems[]`, `409 Roster.WarningsNotAccepted`, `422 Roster.ShortNoticeReasonRequired` |
| `POST /admin/cinemas/{cinemaId}/rosters/{weekStart}/copy-previous` | `copyPreviousRoster` | `roster.manage` ⓒ | → `200 {created, vacant:[{shiftId, reason}]}` | `409 Roster.NotEmpty` |
| `GET /admin/cinemas/{cinemaId}/staffing-rules` | `listStaffingRules` | `roster.manage` ⓒ | → `[{positionCode, driver, offsetBeforeMin, offsetAfterMin, seatsPerPerson?, minPeople}]` | |
| `PUT /admin/cinemas/{cinemaId}/staffing-rules` | `replaceStaffingRules` | `roster.manage` ⓒ | La lista completa → `204` | |
| `POST /admin/cinemas/{cinemaId}/staffing-rules/preview` | `previewStaffingDemand` | `roster.manage` ⓒ | `{businessDate, rules[]}` → `demand[]`, sin guardar nada | |

**Mi espacio.** Basta con tener una ficha vinculada; si no, `404 Employee.NotLinked`.

| Método y ruta | `operationId` | Entrega | Cuerpo → respuesta | Errores propios |
|---|---|---|---|---|
| `GET /me/employee` | `getMyEmployee` | B1 | → `{displayName, position, cinemas[]}` | |
| `GET /me/shifts?from=&to=` | `listMyShifts` | B1 | → turnos **publicados**, de todos sus complejos | |
| `GET /me/team-roster?cinemaId=&weekStart=` | `getMyTeamRoster` | B1 | → nombre, puesto y horario de los compañeros | |
| `POST /me/clock-events` | `clockMyself` | B2 | `{kind, cinemaId}` + `Idempotency-Key` → `201 {workEntryId, status}` | `409 WorkEntry.AlreadyOpen`, `409 WorkEntry.NotOpen`, `403 Attendance.SelfClockInDisabled`, `422 Employee.NotAssignedToCinema` |
| `GET /me/work-entries?from=&to=` | `listMyWorkEntries` | B2 | → lo marcado frente a lo aprobado, con el motivo | |
| `POST /me/absences` | `requestAbsence` | B3 | `{kind, startsOn, endsOn}` → `201` | `409 Absence.Overlap`, `403 Absence.RequiresHr` |
| `GET /me/absences` | `listMyAbsences` | B3 | → lista con estado | |
| `POST /me/absences/{absenceId}/cancel` | `cancelMyAbsence` | B3 | → `204` | `409 Absence.InvalidState` |

**Asistencia y prenómina (B2)**

| Método y ruta | `operationId` | Permiso | Cuerpo → respuesta | Errores propios |
|---|---|---|---|---|
| `GET /admin/cinemas/{cinemaId}/attendance?businessDate=` | `getAttendanceDay` | `attendance.manage` ⓒ | → `[{employee, shift?, workEntry?, issues[]}]` | |
| `POST /admin/cinemas/{cinemaId}/clock-events` | `recordClockEvent` | `attendance.manage` ⓒ | `{employeeId, kind, occurredAtLocal, repeatedHour?: First \| Second, correctsEventId?, reason}` + `Idempotency-Key` → `201` | `409 WorkEntry.AlreadyOpen`, `422 WorkEntry.AmbiguousLocalTime` |
| `POST /admin/work-entries/{workEntryId}/approve` | `approveWorkEntry` | `attendance.manage` ⓒ | `{inUtc?, outUtc?, breakInUtc?, breakOutUtc?, reason?}` → `204` | `403 WorkEntry.OwnHours`, `422 WorkEntry.ReasonRequired`, `409 WorkEntry.InvalidState`, `409 WorkEntry.Overlap`, `409 WorkEntry.DuringAbsence` |
| `POST /admin/cinemas/{cinemaId}/work-entries/approve-matching` | `approveMatchingWorkEntries` | `attendance.manage` ⓒ | `{businessDate}` → `200 {approved, skipped:[{workEntryId, reason}]}` | |
| `POST /admin/work-entries/{workEntryId}/reopen` | `reopenWorkEntry` | `attendance.manage` ⓒ | `{reason}` → `204` | `409 WorkEntry.InvalidState`, `403 WorkEntry.OwnHours` |
| `POST /admin/work-entries/{workEntryId}/discard` | `discardWorkEntry` | `attendance.manage` ⓒ | `{reason}` → `204` | Los mismos |
| `GET /admin/prepayroll/preview?from=&to=` | `previewPrePayroll` | `prepayroll.export` | → `{pending[], lines[]}` | |
| `POST /admin/prepayroll/exports` | `createPrePayrollExport` | `prepayroll.export` | `{periodStart, periodEnd, acceptPending}` + `Idempotency-Key` → `201 {id, seq, lines}` | `409 PrePayroll.ExportInProgress`, `409 PrePayroll.PendingEntries` |
| `GET /admin/prepayroll/exports` | `listPrePayrollExports` | `prepayroll.export` | → historial | |
| `GET /admin/prepayroll/exports/{exportId}/file` | `downloadPrePayrollExport` | `prepayroll.export` | → CSV. La descarga queda registrada | |
| `GET /admin/labor-rules?countryCode=` | `listLaborRules` | `labor-rules.manage` | → juegos de reglas y festivos | |
| `POST /admin/labor-rules` | `publishLaborRules` | `labor-rules.manage` | Los límites, la vigencia y la fuente → `201` | `409 LaborRules.PeriodOverlap` |
| `PUT /admin/labor-holidays/{countryCode}/{year}` | `replaceLaborHolidays` | `labor-rules.manage` | `{days:[{day, name, sourceNote}]}` → `204` | |

**Ausencias y salida (B3)**

| Método y ruta | `operationId` | Permiso | Cuerpo → respuesta | Errores propios |
|---|---|---|---|---|
| `GET /admin/absences?cinemaId=&status=&from=&to=` | `listAbsences` | `absences.approve` ⓒ | → lista. El tipo médico solo llega con `employees.sensitive` | |
| `GET /admin/absences/{absenceId}/impact` | `getAbsenceImpact` | `absences.approve` ⓒ | → turnos que quedarían vacantes | |
| `POST /admin/absences/{absenceId}/decide` | `decideAbsence` | `absences.approve` ⓒ | `{approve, note?}` → `200 {vacatedShifts}` | `403 Absence.OwnRequest`, `403 Absence.RequiresHr`, `409 Absence.InvalidState` |
| `POST /admin/absences/{absenceId}/cancel` | `cancelAbsence` | `employees.manage` | `{reason}` → `204` | `409 Absence.InvalidState` |
| `POST /admin/employees/{employeeId}/absences` | `registerAbsence` | `employees.manage` | `{kind, startsOn, endsOn, evidenceReceived}` → `201 {vacatedShifts}` | `409 Absence.Overlap` |
| `POST /admin/employees/{employeeId}/termination` | `terminateEmployee` | `employees.manage` | `{lastDay, reasonCode, notes?, revokeAccessNow}` → `201 {vacatedShifts, isLastAdmin}` | `409 Employee.AlreadyTerminated` |

La `Idempotency-Key` es la misma de 03, y su valor se guarda en `client_request_id`. No hace falta otro mecanismo para RN-HR-047.

### 18.4 Consultas, eventos y consumidor en Users

```csharp
// Showtimes.Contracts · IShowtimesApi. Borradores incluidos, canceladas no; rango cerrado de fechas operativas
Task<IReadOnlyList<ScheduledScreening>> GetCinemaScheduleAsync(Guid cinemaId, DateOnly from, DateOnly to, CancellationToken ct);
public sealed record ScheduledScreening(Guid ShowtimeId, Guid AuditoriumId, DateOnly BusinessDate, bool IsDraft,
    DateTime StartsAtUtc, DateTime EndsAtUtc, DateTime OccupiedUntilUtc);

// Cinemas.Contracts · ICinemasApi. Aforo = layout vigente de la sala; un borrador de función aún no tiene layout propio
Task<CinemaOperations?> GetCinemaOperationsAsync(Guid cinemaId, CancellationToken ct);
public sealed record CinemaOperations(Guid CinemaId, string Name, string CountryCode, string TimeZoneId, TimeOnly BusinessDayCutoff,
    IReadOnlyList<OpeningHours> OpeningHours, IReadOnlyList<AuditoriumCapacity> Auditoriums);
public sealed record OpeningHours(int DayOfWeek, TimeOnly OpensAt, TimeOnly ClosesAt);
public sealed record AuditoriumCapacity(Guid AuditoriumId, string Name, int Capacity);

// Users.Contracts · IUsersApi
Task<AccountForLinking?> GetAccountForLinkingAsync(Guid userId, CancellationToken ct);
public sealed record AccountForLinking(Guid UserId, string Email, bool EmailVerified, bool IsLastAdmin);

// HumanResources.Contracts
public sealed record EmploymentEndedV1(Guid EventId, DateTime OccurredAtUtc, Guid UserId, DateOnly LastDay) : IIntegrationEvent;
public sealed record AssignmentEndedV1(Guid EventId, DateTime OccurredAtUtc, Guid UserId, Guid CinemaId) : IIntegrationEvent;
public sealed record RosterPublishedV1(Guid EventId, DateTime OccurredAtUtc, Guid CinemaId, DateOnly WeekStart, IReadOnlyList<Guid> EmployeeIds) : IIntegrationEvent;
// ShiftChangedV1, AbsenceDecidedV1 y WorkAdjustedV1: solo identificadores, igual que las anteriores
```

- **Los eventos no llevan nombres ni correos.** Notifications pide el contenido a `IHumanResourcesApi.GetNoticeAsync(employeeId, …)` al enviar, como ya hace con el QR. El destinatario es el correo de trabajo o, si falta, el de la cuenta vinculada. Quien no tenga ninguno sale en `withoutEmail`, para avisarle en persona.
- **Sin cuenta vinculada no hay evento** de corte de accesos: no hay nada que cortar.

**Consumidor en Users**, con *inbox* y en una transacción:

1. Borra las asignaciones de rol de esa persona (o solo las de ese complejo) **con `assigned_at` anterior al evento**. Así, un evento atrasado no quita los roles de alguien readmitido.
2. Si es el último `Admin`, conserva **solo** ese rol, no lanza error (se reintentaría para siempre) y lo registra como error para que salte la alerta. RRHH ya lo sabía: la respuesta de la baja trae `isLastAdmin`.
3. Invalida la caché de permisos. La siguiente petición ya no pasa.

La conexión en vivo que esa persona tenga abierta no se corta al momento: dura lo que le quede al token, entre 5 y 10 minutos (06 §6.4). Un cuadrante no justifica más maquinaria.

### 18.5 Los puntos con riesgo

**Clasificador de minutos.** Corta donde el reloj local cruza la medianoche o un límite nocturno **y donde cambia el desfase con UTC**. Es el código ejecutado, completo:

```csharp
public sealed record LaborRules(TimeOnly NightFrom, TimeOnly NightTo, int OrdinaryDailyMinutes);
public sealed record WorkedEntry(Guid Id, TimeZoneInfo Zone, IReadOnlySet<DateOnly> Holidays, DateTime InUtc, DateTime OutUtc,
    (DateTime From, DateTime To)? UnpaidBreak = null);
public sealed record ClassifiedMinutes(Guid EntryId, int Worked, int Night, int Holiday, int Overtime);

public static class HourClassifier
{
    // Recibe TODAS las jornadas de una persona en una fecha operativa, sean del complejo que sean
    public static IReadOnlyList<ClassifiedMinutes> ClassifyDay(IEnumerable<WorkedEntry> entries, LaborRules rules)
    {
        var result = new List<ClassifiedMinutes>();
        var before = 0;                                                             // minutos ya trabajados ese día
        foreach (var entry in entries.OrderBy(e => e.InUtc))
        {
            int worked = 0, night = 0, holiday = 0;
            foreach (var (from, to) in WithoutBreak(entry))
                foreach (var (local, minutes) in SplitByLocalClock(from, to, entry.Zone, rules))
                {
                    worked += minutes;
                    if (TimeOnly.FromDateTime(local).IsBetween(rules.NightFrom, rules.NightTo)) night += minutes;
                    if (entry.Holidays.Contains(DateOnly.FromDateTime(local))) holiday += minutes;
                }
            var overtime = Math.Max(0, before + worked - rules.OrdinaryDailyMinutes) - Math.Max(0, before - rules.OrdinaryDailyMinutes);
            before += worked;
            result.Add(new(entry.Id, worked, night, holiday, overtime));
        }
        return result;
    }

    private static IEnumerable<(DateTime From, DateTime To)> WithoutBreak(WorkedEntry e) => e.UnpaidBreak is { } pause
        ? [(e.InUtc, pause.From), (pause.To, e.OutUtc)]
        : [(e.InUtc, e.OutUtc)];

    // Corta donde el reloj local cruza las 00:00 o un límite nocturno, Y donde cambia el desfase con UTC.
    // Dentro de cada trozo el desfase es constante, así que sumar y restar horas locales es seguro.
    private static IEnumerable<(DateTime Local, int Minutes)> SplitByLocalClock(DateTime from, DateTime to, TimeZoneInfo zone, LaborRules rules)
    {
        while (from < to)
        {
            var offset = zone.GetUtcOffset(from);
            var local = from + offset;
            DateTime Next(TimeOnly time)
            {
                var candidate = local.Date + time.ToTimeSpan();
                return (candidate > local ? candidate : candidate.AddDays(1)) - offset;
            }
            var end = new[] { to, OffsetChange(from, to, zone), Next(TimeOnly.MinValue), Next(rules.NightFrom), Next(rules.NightTo) }.Min();
            yield return (local, (int)(end - from).TotalMinutes);
            from = end;
        }
    }

    private static DateTime OffsetChange(DateTime from, DateTime to, TimeZoneInfo zone)
    {
        var offset = zone.GetUtcOffset(from);
        for (var low = from; low < to; low = low.AddHours(1))
        {
            var high = low.AddHours(1) < to ? low.AddHours(1) : to;
            if (zone.GetUtcOffset(high) == offset) continue;
            while (high - low > TimeSpan.FromMinutes(1))                            // bisección hasta el minuto exacto
            {
                var middle = low.AddMinutes((int)((high - low).TotalMinutes / 2));
                if (zone.GetUtcOffset(middle) == offset) low = middle; else high = middle;
            }
            return high;
        }
        return to;
    }
}
```

- Quien llama agrupa por persona y fecha operativa, en **todos** los complejos. Si no, las horas extra salen mal.
- **Pruebas por propiedades** con [CsCheck](https://github.com/AnthonyLloyd/CsCheck) (Apache-2.0): 100.000 casos contra una segunda versión que recorre minuto a minuto, y 50.000 que parten una jornada en dos sin que cambie la suma. Mezclan ocho zonas (una cambia media hora; otra, a medianoche), muchas jornadas cerca de un cambio de hora, franjas nocturnas al azar, pausas y festivos.
- **¿Sirven las pruebas?** Se metieron tres errores típicos y las tres veces fallaron, como debían: restar horas de pared, olvidar el cambio de desfase y dar por festiva toda la jornada según el día en que empieza.
- 73.000 jornadas (200 personas, un año) tardan 0,25 s. Por eso cada exportación puede reclasificar todo el historial, sin inventar un proceso incremental.

**Necesidad de personal.** `Missing` se calcula instante a instante. Restar «los que hacen falta» menos «los que hay en la franja» se equivoca si alguien llega a mitad: con un tercer acomodador que entra a las 19:20, a las 19:10 todavía falta uno. Extracto del cálculo de un puesto:

```csharp
// La diferencia entre lo que hace falta y lo que hay solo puede crecer cuando se abre una ventana o se va alguien
var instants = demand.SelectMany(d => d.windows).Select(w => w.From).Concat(people.Select(p => p.ToUtc)).ToHashSet();

for (var from = dayFromUtc; from < dayToUtc; from += slot)
{
    var to = from + slot;
    int needed = 0, missing = 0;
    foreach (var t in instants.Where(t => from < t && t < to).Append(from))
    {
        var now = demand.Sum(d => PeopleAt(t, d.rule, d.windows));      // varias reglas del mismo puesto se suman
        needed = Math.Max(needed, now);
        missing = Math.Max(missing, now - people.Count(p => p.FromUtc <= t && t < p.ToUtc));
    }
    result.Add(new(position.Key, from, to, needed, missing));
}
```

Cada regla se convierte antes en ventanas (`d.windows`): el horario, el rato de acceso de cada función, o su salida y limpieza. `PeopleAt` aplica el redondeo de §5.6. Las franjas se cuentan en UTC desde el corte del día, así que el día operativo del cambio de hora tiene 46 o 50 franjas de media hora en vez de 48.

**Tope semanal.** Es una suma, y `EXCLUDE` no la cubre. Extracto, dentro de una transacción `READ COMMITTED`:

```csharp
// 1. El bloqueo va SOLO, en su propia sentencia. Varias personas: ANY(@ids) ORDER BY id
await connection.ExecuteAsync("SELECT 1 FROM hr.employees WHERE id = @EmployeeId FOR UPDATE", shift, tx);

// 2. Después se lee. Todos los complejos, semana de lunes a domingo por fecha operativa, sin la pausa
var week = await connection.ExecuteScalarAsync<int>("""
    SELECT coalesce(sum(extract(epoch FROM ends_at_utc - starts_at_utc
                        - coalesce(break_ends_at_utc - break_starts_at_utc, interval '0')) / 60), 0)::int
    FROM hr.shifts
    WHERE employee_id = @EmployeeId AND id <> @Id AND status <> 'Cancelled'
      AND business_date BETWEEN date_trunc('week', @BusinessDate::timestamp)::date
                            AND date_trunc('week', @BusinessDate::timestamp)::date + 6
    """, shift, tx);
if (week + shift.WorkedMinutes > maxWeeklyMinutes) return "Shift.WeeklyLimitExceeded";

// … INSERT en hr.shifts. Si salta el EXCLUDE (23P01) → "Shift.EmployeeBusy" …

// 3. El cuadrante, siempre al final: primero personas y luego cuadrante evita interbloqueos
await connection.ExecuteAsync("UPDATE hr.rosters SET change_seq = change_seq + 1 WHERE id = @RosterId", shift, tx);
await tx.CommitAsync(ct);
```

> ⚠️ **Bloquear y sumar en la misma sentencia no sirve.** `SELECT (SELECT sum(…)) FROM hr.employees … FOR UPDATE` parece equivalente, pero la suma se hace con la foto tomada **antes** de esperar el bloqueo. Con dos gerentes a la vez superó el tope las 200 veces de 200, igual que sin bloqueo. Con el bloqueo aparte, 0 de 200.

Reasignar un turno toca a dos personas: se bloquean juntas y **ordenadas por `id`**. Sin orden, y con 5 ms entre un bloqueo y otro, hubo interbloqueo en 5 de 5 intentos; con orden, en ninguno.

**Exportar diferencias.** El cálculo son tres líneas. Unir las dos listas de claves es lo que hace que una jornada descartada salga en negativo:

```csharp
// current: clasificación de hoy. exported: suma de todo lo ya entregado. Una clave que desaparece cuenta como cero.
public static IReadOnlyDictionary<LedgerKey, int> Difference(IReadOnlyDictionary<LedgerKey, int> current, IReadOnlyDictionary<LedgerKey, int> exported) =>
    current.Keys.Union(exported.Keys)
        .Select(key => (key, quantity: current.GetValueOrDefault(key) - exported.GetValueOrDefault(key)))
        .Where(line => line.quantity != 0)
        .ToDictionary(line => line.key, line => line.quantity);
```

El orden dentro de la transacción importa: **primero se lee el número de exportación** (`max(seq) + 1`) y después lo ya exportado. Si otra exportación termina en medio, la clave única rechaza esta y se responde `409 PrePayroll.ExportInProgress`. Se forzó ese cruce: leyendo el número al final, salieron 718 minutos de una jornada de 359.

### 18.6 Cuadrante en vivo con dos editores

Va en un hub propio del módulo, `/hubs/rosters`, y no en el de backoffice. Los métodos de un hub no se pueden repartir entre módulos sin que `Shared` conozca el cuadrante, y registrar otro cuesta una línea en `MapHubs`. Mismas opciones y límites que `/hubs/backoffice` (03 §4.5.7).

| El cliente llama a | Respuesta | Qué hace |
|---|---|---|
| `JoinRoster(cinemaId, weekStart)` | `{changeSeq, presence}` | Comprueba `roster.manage` ⓒ y entra en el grupo `roster:{cinemaId}:{weekStart}`. Un cuadrante por conexión |
| `SetEditing(shiftId \| null)` | — | «Diego está editando este turno». Solo informa: **no bloquea** |
| `LeaveRoster()` | — | También ocurre al desconectar |

| El servidor avisa con | Contenido |
|---|---|
| `RosterChanged` | `{cinemaId, weekStart, changeSeq, by, changes:[{shiftId, kind: Saved \| Removed, shift?}]}`. Sale después del *commit* |
| `EditorsChanged` | `{cinemaId, weekStart, revision, editors:[{userId, name, editingShiftId?}]}`. La **lista entera**, no «entró» o «salió» |

Errores: `Common.CinemaOutOfScope` y `Roster.NotJoined`.

- **La presencia** es un diccionario en memoria: cuadrante → conexión → persona. Dos pestañas cuentan como una persona. La lista y su `revision` se obtienen dentro del mismo `lock`; así, si dos avisos se cruzan, el cliente descarta el viejo.
- **Reglas del cliente:** `changeSeq` igual al suyo + 1 → aplica; mayor → vuelve a pedir el cuadrante; menor o igual → ignora. En `EditorsChanged` ignora una `revision` vieja.
- **Al reconectar** no queda nada: ni grupo ni presencia. Se repite `JoinRoster` y, si `changeSeq` avanzó, se pide `getRoster`. Tras reiniciar el servidor, `revision` vuelve a empezar: vale la que trae `JoinRoster`.
- **Quien se queda sin red sigue apareciendo hasta 30 s**, el tiempo de espera de SignalR por defecto. Si cierra la pestaña, desaparece al instante.
- **Choque:** guardar con una versión vieja da `409` con el turno actual en `current`. La pantalla enseña las dos versiones y deja elegir (HU-19).
- **Con dos réplicas** haría falta guardar la presencia fuera, como avisa §15.

### 18.7 Pruebas clave y criterio de terminado

- **Unitarias:** la tabla de §5.6, las 13 jornadas de §7.6, los tres casos de §5.10 y las propiedades. Los ejemplos van en un JSON, para que la versión Java use los mismos.
- **Integración:** dos gerentes con el tope semanal, 100 veces; aprobar una ausencia mientras se asigna un turno; exportar, repetir, corregir y descartar; otra exportación a mitad; `EmploymentEndedV1` duplicado y atrasado.
- **Permisos:** `Admin` recibe `403` en los datos sensibles y en la prenómina; un gerente no aprueba sus horas; ninguna respuesta para gerentes contiene el tipo de ausencia ni el motivo de una baja.
- **Hub:** los seis casos de §18.10.
- **Terminado:** 03 §3.6, más la demo de cada entrega (§16.1) grabada en menos de tres minutos con datos ficticios marcados como tales.

### 18.8 Historias y horas

Tallas y criterio de 03 §8: S ≤ 4 h, M 5–12, L 13–24. El frontend se calibró con 05 §8.2: el cuadrante cuesta como el editor de salas (F2, 35 h) y las demás pantallas, entre 5 y 14 h.

| ID | Backend | Entrega | Prioridad | Talla | h | Depende de | Referencias |
|---|---|---|---|---|---:|---|---|
| HRS-01 | Módulo, esquema `hr`, semilla ficticia `ZZ`, rol `HrManager` y permisos, con `Admin` excluido de RRHH | B1 | Must | M | 10 | S14 | RN-HR-021, §12 |
| HRS-02 | Personas, con datos sensibles aparte y lecturas registradas | B1 | Must | M | 12 | HRS-01 | RN-HR-001, 004, 005, 080, 081 |
| HRS-03 | Contratos por vigencia y complejos asignados | B1 | Must | M | 12 | HRS-02 | RN-HR-007 a 012 |
| HRS-04 | Vincular una cuenta con el correo verificado | B1 | Must | S | 3 | HRS-02 | RN-HR-002, 003 |
| HRS-05 | Regla laboral vigente por país y fecha, desde la semilla | B1 | Must | S | 4 | HRS-01 | RN-HR-021 a 023 |
| HRS-06 | Métodos nuevos en Showtimes y Cinemas | B1 | Must | S | 4 | HRS-01 | §18.4 |
| HRS-07 | Necesidad de personal y reglas por complejo | B1 | Must | M | 10 | HRS-06 | RN-HR-036 |
| HRS-08 | Cuadrante y turnos, con todos los incumplimientos a la vez | B1 | Must | L | 19 | HRS-03, HRS-05 | RN-HR-024 a 033, 041, 082 |
| HRS-09 | Tope semanal y solape con dos gerentes a la vez | B1 | Must | M | 7 | HRS-08 | RN-HR-027, 028, 031 |
| HRS-10 | Publicar, avisos y correo por persona | B1 | Must | M | 12 | HRS-08 | RN-HR-035, 038, 040 |
| HRS-11 | Mis turnos | B1 | Must | S | 3 | HRS-04, HRS-10 | RN-HR-078 |
| HRS-12 | Copiar la semana, cuadrante del equipo y acortar un descanso | B1 | Should | M | 8 | HRS-10 | RN-HR-029, 043, 079 |
| HRS-13 | Marcajes y jornadas, propios y del gerente | B2 | Must | L | 16 | HRS-10 | RN-HR-046 a 049, 057 |
| HRS-14 | Asistencia del día: quién falta y qué no cuadra | B2 | Must | M | 8 | HRS-13 | RN-HR-050, 051, 055 |
| HRS-15 | Aprobar, recortar, reabrir y aprobar en bloque; nunca las propias | B2 | Must | M | 10 | HRS-14 | RN-HR-052 a 056 |
| HRS-16 | Clasificador con las reglas de RD, sus propiedades y los casos en JSON | B2 | Must | M | 12 | HRS-05 | RN-HR-067 a 071 |
| HRS-17 | Prenómina por diferencias y CSV | B2 | Must | M | 12 | HRS-15, HRS-16 | RN-HR-072 a 076 |
| HRS-18 | Publicar reglas laborales y festivos | B2 | Should | S | 4 | HRS-05 | RN-HR-022, 023 |
| HRS-19 | Cuadrante en vivo: hub, presencia y avisos | B3 | Must | M | 10 | HRS-08 | RN-HR-042, HU-19 |
| HRS-20 | «La programación cambió» y publicar con poco preaviso | B3 | Should | M | 5 | HRS-10 | RN-HR-037, 039 |
| HRS-21 | Ausencias que dejan los turnos vacantes | B3 | Must | M | 12 | HRS-10 | RN-HR-059 a 064 |
| HRS-22 | Salida de la empresa y corte de accesos | B3 | Must | M | 10 | HRS-10 | RN-HR-013, 014, 016, 017 |
| HRS-23 | Consumidor en Users y caso del último `Admin` | B3 | Must | M | 6 | HRS-22 | RN-HR-014, EH-22 |

| ID | Frontend | Entrega | Talla | h | Depende de |
|---|---|---|---|---:|---|
| HRS-24 | Personas y ficha (P-01, P-02) | B1 | L | 18 | HRS-03, HRS-04 |
| HRS-25 | Cuadrante (P-03): eje de tiempo, necesidad, arrastrar, formulario con teclado y lista en el móvil | B1 | XL | 36 | HRS-07, HRS-08 |
| HRS-26 | Publicar, con todos los problemas y avisos | B1 | M | 6 | HRS-10, HRS-25 |
| HRS-27 | Reglas de personal con vista previa (P-04) | B1 | M | 8 | HRS-07 |
| HRS-28 | Mi espacio: turnos (P-09) | B1 | M | 6 | HRS-11 |
| HRS-29 | Asistencia del día (P-05) | B2 | L | 14 | HRS-15 |
| HRS-30 | Mi espacio: marcaje y horas (P-10) | B2 | M | 8 | HRS-13 |
| HRS-31 | Prenómina (P-07) | B2 | M | 10 | HRS-17 |
| HRS-32 | Reglas laborales y festivos (P-08) | B2 | M | 8 | HRS-18 |
| HRS-33 | Cuadrante en vivo y resolver el choque | B3 | M | 12 | HRS-19, HRS-25 |
| HRS-34 | Ausencias del gerente y del empleado (P-06, P-11) | B3 | L | 15 | HRS-21 |
| HRS-35 | Registrar la salida | B3 | M | 5 | HRS-22 |

No se incluye la disponibilidad (RN-HR-034): no aparece en ninguna demo.

**Lo mínimo que merece la pena enseñar: 132 h.** Eran 125 antes de elegir país: las reglas de RD suman 3 h al cuadrante y 4 al clasificador.

| Pieza | Backend | Frontend |
|---|---:|---:|
| Módulo y semilla: personas con nombre, puesto, horas y complejos. **Sin** documentos, contratos editables, cuentas ni rol nuevo | 10 | — |
| HRS-05, HRS-06 y HRS-07 · Necesidad de personal | 18 | 8 (HRS-27) |
| HRS-08 y HRS-09 · Cuadrante, tope y descanso semanal | 26 | 36 (HRS-25) |
| HRS-16 · Clasificador, aplicado a los turnos **planificados** | 12 | incluido en HRS-25 |
| HRS-19 · Dos editores en vivo | 10 | 12 (HRS-33) |
| **Total** | **76** | **56** |

La demo: programas un estreno, aparece el hueco de las 19:00, dos gerentes en dos pantallas intentan cubrirlo con la misma persona, solo uno puede, y abajo se ve cuántas horas de la semana son nocturnas, festivas o extra. No hace falta marcar ninguna entrada. Basta con `roster.manage`, que recibirían `CinemaManager` y `Admin`.

**Sprints.** Contando backend y frontend a 35 h por sprint y el 9 % de margen de PLAN-MAESTRO, y dejando S15–S16 para la fase E:

| | Sprints | Si empieza al terminar la fase D (mediados de marzo de 2028) |
|---|---|---|
| Versión mínima | S17–S20 | Mediados de mayo de 2028. Con la factura electrónica delante, principios de junio (08 §1) |
| B completo | S17–S27: B1 hasta la mitad de S22, B2 hasta S25, B3 hasta S27 | Mediados de agosto de 2028 |

### 18.9 Choques del Anexo A: solución

Salvo la máscara del 2, nada de esto se aplica hoy. La última columna dice si también hace falta en la versión mínima.

| # | Solución | Qué línea cambiaría si se hace B | ¿Mínima? |
|---|---|---|---|
| 1 | La matriz enumera los permisos de `Admin`, sin los tres de RRHH. `HrManager` solo lo da quien ya lo tiene (`403 User.Role.NotGrantable`) o la configuración `BootstrapHrManagers[]` | 03 §4.7: «`Admin` los tiene todos con alcance global» y los errores de `PUT /admin/users/{userId}/roles` | No |
| 2 | Ocultar **al escribir** ya está en el plan (03 §3.4). Aquí se marcan las columnas de `hr` y se anotan las lecturas con `action = Read` | 03 §3.4, los valores de `action` | No |
| 3 | El consumidor de §18.4 | 03 §4.7: «Eventos: ninguno en el MVP»; 03 §4.11, catálogo de eventos | No |
| 4 | Conservar solo ese rol, alertar y avisar antes con `isLastAdmin` | 03 §4.7, junto a `409 User.Role.LastAdmin` | No |
| 5 | `GetCinemaScheduleAsync` | 03 §4.3, línea «API pública (`IShowtimesApi`)», y la tabla de consultas de 03 §1.4 | **Sí** |
| 6 | `GetCinemaOperationsAsync` | 03 §4.2, línea «API pública (`ICinemasApi`)», y la misma tabla | **Sí** |
| 7 | Hub propio. **`JoinCinema` no se toca** | 03 §4.5.7, tabla de hubs: una fila. En 03 y 06 §6.5, el límite de 50 conexiones suma cuatro hubs y no tres. 05, tabla de hubs | **Sí** |
| 8 | `HrManager`, global. `CinemaManager` gana cuatro permisos | 03 §4.7, matriz; 01 RN-USR-005. El `CHECK` de la tabla no cambia | Solo `roster.manage` |
| 9 | «Mi espacio» es una sección del `backoffice` que se abre si `GET /me/employee` responde, aunque `permissions` esté vacío | 05 §1.1, fila `backoffice` (usuarios y dispositivo) y su menú | No |
| 10 | Cuatro plantillas y `dedupe_key = '{tipo}:{eventId}:{employeeId}'`. `booking_id` ya admite nulos | 03 §4.8, tabla de correos | No |
| 11 | Las copias ya van cifradas y caducan a los 14 días. Falta el plazo de conservación del personal y no registrar esos campos en los *logs* | 06 §6.8, tabla de obligaciones | No |

Además crecerían los catálogos de 03 §4.10 (errores), §4.12 (operaciones) y el diagrama de módulos.

### 18.10 Qué se ejecutó y qué no

**Ejecutado** en .NET 10 y PostgreSQL 16 local, con datos ficticios. Son pruebas de laboratorio, no código del proyecto.

| Qué | Resultado |
|---|---|
| Clasificador: 13 jornadas de §7.6, casos de §5.10, noches del cambio de hora en `Europe/Madrid` (420 y 300 min) y propiedades | Todo coincide |
| Necesidad de personal: tabla de §5.6, el resto del día de §14.3, cambio de hora y 3.000 días al azar contra un cálculo minuto a minuto | Todo coincide |
| Tope semanal, interbloqueo y 20 asignaciones a la vez de la misma persona | 0 de 200 superan el tope; 1 entra y 19 se rechazan |
| Exportar, repetir, corregir, descartar y dos exportaciones cruzadas | +359/+61, nada, −31/−31, −328/−30; la cruzada se rechaza |
| §13.2 corregido, con las 61 pruebas del Anexo B | 61 de 61 |
| Hub con el cliente oficial `@microsoft/signalr`: dos editores y un tercero en otro complejo, `409` en el mismo turno, dos pestañas, reconexión, 20 personas entrando y saliendo, y un cliente congelado | 6 de 6. El congelado desaparece a los 30,2 s |

**No ejecutado:** los endpoints, el consumidor de Users, los correos y las tareas; el hub contra la base de datos (usó memoria y tokens firmados en local); la pantalla del cuadrante; PostgreSQL 18; más de una réplica. **Las horas son una estimación previa**, como las del resto del plan.

### 18.11 Alcance C: estimación gruesa

Backend y frontend juntos, **además** de B. Sin diseño detallado, el margen es amplio.

| Entrega | Horas | Qué la hace crecer |
|---|---:|---|
| **C1** · El motor, sin pantallas | 35–50 | Horas extra por semana, varias frecuencias de pago |
| **C2** · La corrida con dos personas | 80–120 | Recalcular con cambios a mitad, 2FA para los roles de nómina |
| **C3** · Recibo y confidencialidad | 60–90 | PDF, recibo electrónico oficial, registro de lecturas en todas partes |
| **C4** · Correcciones y salida | 90–140 | Liquidación, saldo de vacaciones, pagos devueltos |
| **Total** | **265–400** | |

- **Lo que más lo dispara es un país real:** entre 40 y 80 h más por país, un asesor que lo revise y mantenimiento cada año.
- C2 a C4 necesitan las horas aprobadas de B2. **C1 no necesita nada:** recibe un JSON y devuelve otro. Es lo único de C que tiene sentido suelto.
- Confirma la recomendación de §1: C, no.

---

## Anexo A · Choques con los demás documentos

Lo que habría que cambiar fuera de este módulo. Solo se ha aplicado la parte del 2 que ya le sirve al plan actual: la auditoría oculta los datos personales (03 §3.4).

| # | Alc. | Dónde | Qué dice hoy | Qué haría falta |
|---|---|---|---|---|
| 1 | B | 03 §4.7 | `Admin` tiene **todos** los permisos | Excepciones: `employees.manage`, `employees.sensitive`, `prepayroll.export` y `payroll.*`. Y que no pueda dárselos a sí mismo |
| 2 | B | 03 §4.7 | `GET /admin/audit-log` lee todos los esquemas y devuelve antes y después | Marcar como personales las columnas sensibles de `hr`, con el mecanismo de 03 §3.4, y excluir todo `payroll` |
| 3 | B | 03 §4.7 | Users no consume eventos | Consumidor con *inbox* para `hr.employment-ended.v1` y `hr.assignment-ended.v1`, que quite roles e invalide la caché |
| 4 | B | 03 §4.7 | Quitar el último `Admin` da error | Definir qué pasa cuando es quien se va (EH-22) |
| 5 | B | 03 §4.3 | `IShowtimesApi` responde por película, sala o complejo, pensando en funciones futuras | Un método que dé la **programación de un complejo entre dos fechas operativas** |
| 6 | B | 03 §4.2 | `ICinemasApi` da los datos de **una** sala | Una consulta por complejo: aforos, horario, zona, corte y país |
| 7 | B | 03 §4.5.7 | `JoinCinema` comprueba `bookings.checkin` ⓒ | Otro grupo por complejo y semana con `roster.manage` ⓒ, y presencia, que hoy no existe |
| 8 | B | 03 §4.7 y 01 RN-USR-005 | Diez roles | `HrManager`; en C, `PayrollAnalyst` y `PayrollApprover` |
| 9 | B | 05 | El backoffice es para quien tiene rol | «Mi espacio» lo abre cualquier empleado vinculado, desde el móvil |
| 10 | B | 03 §4.8 | Plantillas de correo de compras | Cuadrante publicado, turno cambiado, ausencia resuelta, horas ajustadas; en C, recibo disponible |
| 11 | B | 06 | Copias de seguridad y *logs* | Las copias pasan a contener documentos y nacimientos: cifrado y conservación. Filtrar esos campos en los *logs* |
| 12 | C | 03 §3.5 | `Currency` es un catálogo cerrado | Admitir `XTS` **solo** en demo y pruebas |
| 13 | C | 06 | — | 2FA obligatorio para los roles de nómina |
| 14 | C | Datos de demo | Un usuario por rol | Dos personas para calcular y aprobar |

---

## Anexo B · Qué se ha comprobado

| Qué | Cómo | Resultado |
|---|---|---|
| El SQL de §13 | Aplicado en una base vacía de PostgreSQL 16.15 local | Sin errores. 17 tablas de B y 14 de C |
| Restricciones | 61 pruebas: lo que debe entrar entra, y lo que no, falla con el código esperado | 61 de 61 |
| Mismo empleado, dos complejos, dos sesiones | Dos transacciones a la vez | Una entra; la otra, `23P01` |
| Tope semanal **sin** bloqueo | Dos transacciones a la vez | **Falla como se temía:** 3.000 minutos con tope de 2.700 |
| Tope semanal **con** `FOR UPDATE` | Igual | 2.640 minutos; la segunda se rechaza |
| Ausencia contra turno | Igual, con el mismo bloqueo | La asignación se rechaza |
| Aprobar mientras se recalcula | Igual | 0 filas: no aprueba |
| Dos exportaciones a la vez | Igual | Una entra; la otra, `23505` |
| Ejemplo de §7.6 | Clasificación por tramos y minuto a minuto; importes con el cálculo directo y con un motor que solo lee el JSON | Todos coinciden, y debe = haber |
| Neto nunca negativo | 20.000 casos al azar con el paquete de ejemplo | Ninguno negativo; todos cuadran |
| Cambio de hora | `Europe/Madrid`, octubre y marzo de 2027 | 7 h y 5 h |
| Necesidad de personal de §5.6 | Script minuto a minuto | Coincide con la tabla |
| Diagramas | Todos dibujados con Mermaid | Sin errores |

**Lo que no se ha comprobado:** nada de esto es código del proyecto (son guiones de prueba en SQL y Python); no hay interfaz probada; lo ejecutado después en .NET, con SignalR incluido, está en §18.10; no se ha medido rendimiento; PostgreSQL 18 no se ha usado; los casos de §1.2 se tomaron de los resúmenes de una búsqueda, sin leer cada página entera; y **ninguna norma laboral o fiscal se ha consultado**.

---

## Anexo C · Trazabilidad historias ↔ reglas

| Historia | Alc. | Reglas |
|---|---|---|
| HU-16 Alta | B | RN-HR-001 a 012, 015 |
| HU-17 Cuadrante | B | RN-HR-024 a 036, 043, 077 |
| HU-18 Publicar | B | RN-HR-037 a 041 |
| HU-19 Edición simultánea | B | RN-HR-027, 031, 042 |
| HU-20 Mis turnos | B | RN-HR-003, 025, 078, 079 |
| HU-21 Marcajes | B | RN-HR-046 a 051, 055 a 057 |
| HU-22 Aprobar horas | B | RN-HR-052 a 056 |
| HU-23 Ausencias | B | RN-HR-059 a 064 |
| HU-24 Prenómina | B | RN-HR-021 a 023, 067 a 070, 072 a 076, 081 |
| HU-25 Salida y accesos | B | RN-HR-013, 014, 016 a 018 |
| HU-26 Remuneración | C | RN-NOM-001 a 006, 042, 057 |
| HU-27 Paquete de país | C | RN-NOM-007 a 014, 018 |
| HU-28 Calcular | C | RN-NOM-003, 004, 015 a 017, 019 a 024, 033 a 036, 039 a 041 |
| HU-29 Aprobar y cerrar | C | RN-NOM-025 a 032, 038, 063 |
| HU-30 Corregir | C | RN-NOM-042 a 046 |
| HU-31 Mi recibo | C | RN-NOM-017, 018, 037, 060, 061 |
| HU-32 Liquidación | C | RN-NOM-039, 052 a 054 |
| HU-33 Lecturas | C | RN-NOM-057 a 059, 061, 062, 064 |
| HU-34 Vacaciones | C | RN-HR-065, 066 |
| HU-35 Pagos y asiento | C | RN-NOM-047 a 051, 055, 056 |

Sin historia propia: RN-HR-080 (auditoría, transversal) y RN-HR-019, 020, 044, 045 y 058, que son ampliaciones de C.
