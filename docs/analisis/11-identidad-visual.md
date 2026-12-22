# 11 · Identidad visual y guía de diseño

Cómo se ve, cómo se comporta y cómo habla el sistema. Sale de las [diez demos](10-demos-del-sistema.md), con sus contradicciones resueltas ([§11](#11-decisiones-cerradas)).

> **Los valores viven en un solo archivo,** [`tokens.json`](../identidad/tokens.json). De él salen los estilos de las demos y el tema de Tailwind. Si un número de este documento no coincide, manda el archivo.

| Necesitas | Está en |
|---|---|
| Valores de color, letra, espacio y esquinas | [`docs/identidad/tokens.json`](../identidad/tokens.json) |
| El tema para React y Tailwind | [`docs/identidad/theme.css`](../identidad/theme.css) |
| Las piezas ya hechas, en CSS | [`docs/demo/componentes.css`](../demo/componentes.css) |
| El símbolo y el logotipo | [`docs/identidad/logo`](../identidad/logo) |
| Verlo funcionando | [`docs/demo/index.html`](../demo/index.html), con doble clic |

1. [La idea](#1-la-idea)
2. [Marca](#2-marca)
3. [Color](#3-color)
4. [Letra y jerarquía](#4-letra-y-jerarquía)
5. [Espacio, esquinas y movimiento](#5-espacio-esquinas-y-movimiento)
6. [Piezas](#6-piezas)
7. [Pantallas](#7-pantallas)
8. [Textos y datos](#8-textos-y-datos)
9. [Accesibilidad](#9-accesibilidad)
10. [En el código](#10-en-el-código)
11. [Decisiones cerradas](#11-decisiones-cerradas)
12. [Qué está comprobado y qué no](#12-qué-está-comprobado-y-qué-no)

---

## 1. La idea

**Sala a oscuras.** En un cine todo está oscuro menos lo que importa. Aquí igual: el fondo se calla, y la luz y el color aparecen solo cuando dicen algo.

| Se ve | Significa | Token |
|---|---|---|
| Negro cálido | La sala. No compite con nada | `bg`, `panel`, `raise` |
| Crema | La luz de la pantalla: lo que lees, **lo que está elegido** y lo que te llevas en papel | `ink` |
| Dorado, índigo, turquesa o ciruela | **En qué sala** | `brass`, `indigo`, `teal`, `plum` |
| Rojo lleno | **Tu decisión**: la butaca que eliges y el botón que hace avanzar | `action` |
| Granate con borde rosa | **Un problema**, o algo que se va a perder | `danger` |

**Cinco principios**

1. **Una pantalla, una decisión.** Hay un solo botón rojo. Si parecen hacer falta dos, son dos pasos o uno es secundario.
2. **La cifra, antes que la explicación.** RD$160.00 se ve primero; de dónde sale, debajo.
3. **El detalle, cuando se pide.** Lo técnico y lo raro se abre con «Ver» o al tocar la fila.
4. **Nada se dice solo con color.** Siempre hay además un signo, un texto o una forma.
5. **Todo aviso dice qué hacer ahora.** Un código de error no es un mensaje.

---

## 2. Marca

El símbolo junta las dos formas que más se repiten en el sistema: **la curva de la pantalla y la butaca elegida**. No usa letras, así que sirve aunque cambie el nombre.

| Archivo | Cuándo |
|---|---|
| `logotipo.svg`, `simbolo.svg` | Portada, bienvenida y correos. La butaca va en rojo |
| `logotipo-crema.svg`, `simbolo-crema.svg` | **Dentro de la aplicación.** Ahí el rojo se reserva para el botón principal |
| `logotipo-negro.svg`, `simbolo-negro.svg` | Sobre papel: boletos, facturas e informes |
| `icono-app.svg` | Pestaña del navegador y aplicación instalada |

- **Tamaño mínimo:** 16 px el símbolo y 24 px de alto el logotipo.
- **Aire:** alrededor, al menos el grueso de un brazo de la butaca, una octava parte de su alto.
- **No se hace:** pintar la butaca de otro color, separar la curva, ponerlo sobre una foto o sobre un color de sala, ni añadir sombra.

**«Cine Andino» es un nombre inventado** para las demos. Si se cambia, solo hay que rehacer los tres logotipos con texto. La demo de la factura y los boletos lo llevan escrito, pero son de ejemplo.

Se parte de la idea de una aplicación de cine conocida, no de su marca: el símbolo, los iconos, los colores y los pósteres son propios. No se usan nombres, logotipos ni carteles ajenos.

---

## 3. Color

**Un solo tema, oscuro, en las tres aplicaciones.** También en el backoffice.

### 3.1 Fondo y texto

| Token | Valor | Uso |
|---|---|---|
| `bg` | `#0c0b0a` | Fondo de la pantalla |
| `panel` | `#171513` | Paneles y tablas |
| `raise` | `#221f1c` | Botones, campos y fila elegida |
| `line` | `#36312c` | Separa. Es decorativa: nunca es la única señal de un control |
| `edge` | `#8b8379` | Borde que hay que ver: campos y casillas |
| `ink` | `#f6f2ec` | Texto, lo elegido, papel y foco |
| `soft` | `#b4aca2` | Texto de apoyo. Nada imprescindible va aquí |
| `on-ink` | `#12100e` | Texto sobre crema |

Son **tres planos y ninguno más**. Un panel no va dentro de otro: se separa con una `line`.

### 3.2 Estados

| Estado | Texto, icono o barra | Etiqueta: fondo y texto | Ejemplos |
|---|---|---|---|
| Correcto | `ok` | `ok-bg` + `ok-ink` | Aceptada, Publicada, Cerrado |
| En espera | `warn` | `warn-bg` + `warn-ink` | Borrador, En tránsito, último minuto del bloqueo |
| Problema | `danger` | `danger-bg` + `danger-ink` | Rechazada, hueco sin cubrir, diferencia con el banco |
| Neutro | `soft` | `raise` + `ink` | Archivada, Sin ventas |

**`action` nunca significa error, y `danger` nunca es un botón de avanzar.** Los dos son rojizos, así que los separan el relleno, el borde y siempre un signo o un texto.

### 3.3 Salas

Cada color trae cuatro valores: relleno, `-edge` para el borde, y `-glow` y `-deep` para el degradado del fondo.

| Token | Sala |
|---|---|
| `brass` | Sala 1 |
| `indigo` | Sala 2 |
| `teal` | Sala 3 |
| `plum` | Sala 4 |

- Una sala conserva su color en todas partes: cartelera, mapa, programación, cierre y factura.
- El color es un **dato de la sala** (`theme`), no se deduce de su número. A partir de la quinta se repiten, siempre con el nombre al lado.
- Sirven para otras categorías **solo si en esa vista no hay salas**. En el cuadrante distinguen puestos, y por eso allí las funciones van en gris.
- Nunca más de cuatro categorías por color. La quinta se resuelve con texto.

Los estados de una butaca, uno a uno, están en [09 §3](09-demo-visual-y-flujo-de-reserva.md#3-lenguaje-visual).

### 3.4 Papel

Boletos, facturas e informes para imprimir van en crema con tinta oscura (`ink` de fondo; `on-ink`, `on-ink-soft` y `on-ink-line` encima), con un corte o una perforación. El QR lleva siempre fondo blanco puro y margen.

### 3.5 Gráficos

- Una medida, un color: `ink` para el valor y `raise` para lo que falta.
- Más oscuro o más claro del mismo tono si es una escala, como la semana de precios.
- El rótulo va junto al dato, no en una leyenda lejana. Con tres o más series, tabla además del gráfico.

---

## 4. Letra y jerarquía

**Figtree** para todo, y la monoespaciada del sistema solo para código y archivos TXT.

| Estilo | Tamaño | Peso | Para |
|---|---|---|---|
| `display` | 48 px, 32 en móvil | 700 | Título de la pantalla. **Uno** |
| `figure-lg` | 44 px | 700 | La cifra por la que se abrió la pantalla. **Una como mucho** |
| `title` | 28 px | 700 | Título de una hoja o de un resultado |
| `figure` | 26 px | 700 | Cifras de resumen |
| `heading` | 21 px | 700 | Título de un panel, total |
| `subhead` | 17 px | 600 | Nombre de cada cosa de una lista |
| `body` | 16 px | 400 | Párrafos y todo lo que se escribe |
| `control` | 15 px | 600 | Botones, pestañas y filas de tabla (en filas, 400) |
| `meta` | 14 px | 400 | Dato de apoyo, en `soft` |
| `micro` | 13 px | 600 | Etiquetas y cabeceras. **Es el mínimo** |

**El orden de lectura de toda pantalla**

1. **Dónde estoy:** el título.
2. **Cómo va:** la cifra o el estado.
3. **Qué hago:** el botón rojo.
4. **Con qué:** la lista, el mapa o la tabla.
5. **Lo demás:** en `soft`, o cerrado hasta que se pida.

- **Dentro de un panel, tres niveles como mucho:** nombre, dato y apoyo.
- **Dos textos vecinos se distinguen por peso o por color,** no solo por uno o dos píxeles.
- **Prueba rápida:** entorna los ojos. Si no sabes cuál es la acción, sobra algo.
- Las cifras van con ancho fijo (`tabular-nums`) para que no bailen.
- Un párrafo no pasa de 66 caracteres por línea. Solo hay mayúsculas sostenidas en el veredicto de la puerta y en el rótulo PANTALLA.

---

## 5. Espacio, esquinas y movimiento

**Espacio:** 4, 8, 12, 16, 20, 32 y 48 px. Lo que va junto está más cerca que lo que no.

| Entre | px |
|---|---|
| Un nombre y su dato | 4 |
| Botones vecinos, icono y texto | 8 |
| Campos de un formulario | 12 |
| Paneles; margen lateral en móvil | 16 |
| El borde de un panel y su contenido | 20, y 16 en móvil |
| Bloques de una pantalla | 32 |

**Esquinas:** la forma dice qué es cada cosa.

| Token | Valor | Qué es |
|---|---|---|
| `radius-full` | Redondo | **Se pulsa:** botones, pestañas. También etiquetas y barras |
| `radius-block` | 12 px | Está dentro de algo: campos, funciones, avisos |
| `radius-panel` | 22 px | Contiene: paneles, hojas, boletos |
| `radius-mark` | 6 px | Lo muy pequeño: casillas y celdas |

**Sombra:** solo lo que flota de verdad, como un aviso, un menú o un diálogo.

**Movimiento:** 120 ms para un cambio de color y 200 ms para lo que entra, sale o cambia de tamaño. Nada se mueve por adorno ni retrasa una acción. Con «reducir movimiento» activado no hay animación. Lo que cambia por otra persona, como una butaca que se ocupa, cambia sin destello y se avisa con texto.

**Anchos:** 1.240 px de contenido. A los 680 px deja de ser un teléfono, y a los 1.000 aparece el panel lateral.

---

## 6. Piezas

La columna «Base» dice con qué se construye en React. La clase es la de [`componentes.css`](../demo/componentes.css).

| Pieza | Reglas | Clase | Base |
|---|---|---|---|
| **Botón principal** | Rojo. Uno por pantalla. Dice la acción y el dato: «Pagar RD$320.00» | `.btn.main` | `button` |
| **Botón normal** | Gris con borde. Todos los demás | `.btn` | `button` |
| **Botón que destruye** | Granate con borde rosa. Pide confirmación con las consecuencias en cifras | `.btn.risk` | `button` |
| **Pestañas y opciones** | La elegida, en crema. Crema en un botón significa «elegido», nunca «púlsame» | `.tabs`, `.btn.on` | `tabs` |
| **Etiqueta** | Una palabra o dos. Estados de §3.2 | `.pill` | `badge` |
| **Campo** | Rótulo siempre visible, borde `edge`, letra de 16 px. El error va debajo y dice cómo arreglarlo | `.fld` | `input`, `select` |
| **Aviso breve** | Crema, abajo, unos 5 segundos. Solo para lo que ya pasó y no exige nada | `.toast` | `sonner` |
| **Mensaje fijo** | Dentro del panel afectado. Se queda hasta resolverse | `.err`, `.warn` | Propio |
| **Diálogo** | Una pregunta, la consecuencia y dos botones. En móvil sube desde abajo | `.ask`, `.sheet` | `dialog` |
| **Tabla** | Texto a la izquierda, cifras a la derecha, total con línea más gruesa. En móvil, cada fila es una ficha | `.rep`, `.stack` | `table` |
| **Cifras de resumen** | Número grande y rótulo debajo. Cuatro como mucho | `.facts` | Propio |
| **Avance** | Barra con su número escrito | `.mbar`, `.sq` | Propio |
| **Pasos** | Verde hecho, crema actual, hueco lo que falta | `.stp` | Propio |
| **Butaca y mapa** | [09 §3 y §4](09-demo-visual-y-flujo-de-reserva.md) y [05 §3](05-frontend-react.md#3-mapa-de-butacas) | `.sm`, `.s` | Propio |
| **Hora de una función** | Color de la sala, hora grande, sala y formato debajo | `.times` | Propio |
| **Línea de tiempo** | Una fila por sala o persona. Borrador a trazos. Si no cabe la hora final, solo el comienzo | `.tl`, `.sh` | Propio |
| **Boleto y factura** | Papel (§3.4) | `.tk`, `.rcp` | Propio |
| **Veredicto de la puerta** | Pantalla entera, icono y una palabra. Se entiende a un metro | `.vd` | Propio |
| **Menú lateral** | Agrupado por trabajo, no por módulo. Solo lo que esa persona puede usar | `.side` | Propio |
| **Carga y vacío** | Bloques con la forma de lo que viene. Vacío: qué falta y un botón para empezar | `.skel`, `.empty` | `skeleton` |

**Todo lo que se pulsa tiene seis estados:** normal, al pasar, con foco, elegido o pulsado, apagado y trabajando. Al trabajar, el botón se apaga y dice qué hace («Publicando…»); no cambia de ancho. Si un botón está apagado y no es evidente por qué, el motivo se escribe al lado.

**Iconos:** [Lucide](https://lucide.dev), que es el juego de shadcn/ui, con trazo de 2 px y puntas redondas. Son propios la butaca, la reclinable, la silla de ruedas y el acompañante. Un icono sin texto solo vale para volver, cerrar y ampliar, y lleva su nombre accesible. No se usan emojis.

---

## 7. Pantallas

| | Web del público | Puerta | Backoffice |
|---|---|---|---|
| **Dónde se usa** | Teléfono, con prisa | De pie, con una mano y poca luz | Escritorio, horas seguidas |
| **Manda** | El póster y las butacas | El veredicto | La tabla o la línea de tiempo |
| **Densidad** | Aire | Un solo elemento | Compacta, filas de 44 px |
| **Título** | La película | El nombre de la puerta | El objeto y la fecha: «Programación, miércoles 23» |
| **Botón rojo** | Fijo abajo, con el importe | Fijo abajo, a todo el ancho | Arriba a la derecha |
| **Hora** | 6:40 p. m. | 18:40 | 18:40 |

**Compra.** Una columna. Arriba, película, día y sala; en el centro, la decisión; abajo, lo elegido, el total y el botón. El fondo toma el color de la sala desde el mapa hasta los boletos. La página del banco se ve distinta a propósito: quien paga debe notar que salió del cine.

**Backoffice.** Siempre el mismo esqueleto, para no tener que aprender cada pantalla:

```text
┌──────────┬──────────────────────────────────────────────┐
│ Símbolo  │ Título y fecha            [Normal] [ROJO]    │
│          │ Cifras de resumen, si las hay                │
│ Menú por ├───────────────────────────────┬──────────────┤
│ trabajo  │ Trabajo: tabla, mapa o línea  │ Detalle de   │
│          │ de tiempo                     │ lo elegido   │
└──────────┴───────────────────────────────┴──────────────┘
```

- **Tocar algo abre su detalle al lado,** sin cambiar de página. En móvil, el detalle baja o sale en una hoja.
- **Lo que choca se ve donde ocurre:** borde `danger` en los dos bloques, y el motivo en el detalle.
- **Lo que hace otra persona a la vez** se avisa con su nombre, sin mover nada de sitio.
- **Todo lo que se arrastra tiene además botones** para hacer lo mismo.
- **Un lote que aprueba otra persona** enseña los pasos y quién hizo cada uno.

**Carga, vacío y error** de cada pantalla: [05 §4.3](05-frontend-react.md#43-vacío-carga-y-error). Un fallo de red nunca se parece a un boleto falso.

---

## 8. Textos y datos

Se habla de **tú**, en presente y con palabras del cine, no del programa. Frases cortas y sin signos de exclamación.

| En vez de | Se escribe |
|---|---|
| Error 409: conflicto de recursos | G8 acaba de ocuparse. Elige otra |
| Operación rechazada por la entidad | El banco no aprobó el pago. Tus butacas siguen apartadas |
| Email inválido | Escribe un correo válido: ahí llegan los boletos |
| Usuario sin privilegios de aprobación | Quien prepara el lote no puede aprobarlo |
| Aceptar | Cancelar y devolver RD$6,400.00 |

- **Un botón dice lo que hace,** con un verbo. Nunca «Aceptar», «OK» o «Enviar».
- **Un error dice qué pasó, qué se conserva y qué hacer.** El código técnico va aparte, para soporte.
- **El texto no nombra colores:** «los huecos sin cubrir», no «los huecos rojos».
- Mayúscula solo al empezar y en nombres propios.
- Una palabra para cada cosa: *función* (no pase), *butaca* (no asiento), *boleto* (no ticket), *sala*, *reserva*, *cartelera*, *cuadrante*.

| Dato | Formato |
|---|---|
| Dinero | `RD$1,234.50`, con dos decimales. En una tabla con una sola moneda, `RD$` puede ir solo en el total |
| Negativo | `−RD$320.00`, con signo menos de verdad y no entre paréntesis |
| Fecha | `mié, 23 dic`; en papel, `23 dic 2026` |
| Hora | Público y papel: `6:40 p. m.`. Personal: `18:40` |
| Pasada la medianoche | La fecha real y la palabra «Trasnoche» |
| Porcentaje | `17 %`, con espacio |
| Cuenta bancaria | `•••• 0417` en cuanto se aprueba el lote |
| Sin dato | `—`, nunca `0` ni un hueco |

---

## 9. Accesibilidad

Objetivo: **WCAG 2.2 AA** ([05 §6.3](05-frontend-react.md#63-accesibilidad-wcag-22-aa)). Desde el diseño:

- **Contraste:** 4.5 en texto y 3 en bordes e iconos con significado. Lo mide `build.mjs`.
- **Tamaño:** 44 px de alto en todo lo que se pulsa. Dentro del mapa, 40 px con la sala ampliada. Las casillas del cierre miden 26, por encima del mínimo de 24.
- **Foco:** anillo crema de 3 px, separado 2. Sobre papel, oscuro. No se quita nunca.
- **Teclado:** todo se puede hacer sin ratón, y el foco no se pierde cuando algo se redibuja.
- **Avisos en vivo:** se anuncian con `aria-live`. El contador, solo a los 2 minutos y a los 30 segundos.
- **Ancho:** funciona a 360 px sin desplazarse de lado. Solo la línea de tiempo y el mapa ampliado se desplazan, y dentro de su marco.

---

## 10. En el código

`theme.css` va en `packages/ui`. **Apaga los colores, tamaños y esquinas de fábrica de Tailwind:** `bg-red-500` o `rounded-3xl` no existen, y así nadie se sale de la paleta sin querer. También traduce los nombres que usa shadcn/ui.

```css
@import "tailwindcss";
@import "./theme.css";
```

El botón es la única pieza de shadcn/ui que hay que cambiar a mano:

```ts
export const button = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-4.5 text-control transition-colors duration-(--motion-fast) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-45',
  {
    variants: { kind: {
      main:  'border-action bg-action text-on-color hover:border-action-edge',
      plain: 'border-line bg-raise text-ink hover:border-soft',
      risk:  'border-danger bg-danger-bg text-danger-ink hover:border-danger-ink',
    } },
    defaultVariants: { kind: 'plain' },
  });
```

Para lo elegido no hay una variante de botón: se usa `tabs` o `toggle-group`, con `data-[state=active]:bg-ink data-[state=active]:text-on-ink`.

**Cambiar un valor:** edita `tokens.json` y ejecuta `node docs/identidad/build.mjs`. Con `--check` no escribe nada y falla si un par de colores no llega al contraste, si los archivos están desfasados o si hay un color, un tamaño o una esquina suelta en los estilos de las demos. Conviene ponerlo en la CI cuando exista `packages/ui`.

**Antes de dar una pantalla por terminada,** además de [05 §8.3](05-frontend-react.md#83-cuándo-está-terminada-una-pantalla):

- [ ] Hay un solo botón rojo, y dice lo que hace.
- [ ] Con los ojos entornados se distinguen título, cifra y acción.
- [ ] Se entiende en blanco y negro.
- [ ] No hay ningún color, tamaño ni esquina escrito a mano.
- [ ] Los errores dicen qué hacer y están junto a lo que falla.
- [ ] Tiene carga, vacío y error.
- [ ] Se usa con teclado y a 360 px.

---

## 11. Decisiones cerradas

Al juntar las once vistas aparecieron contradicciones. Quedan así, y las demos ya las cumplen.

| Había | Queda |
|---|---|
| El rojo valía para comprar, cancelar, avisar de un hueco y marcar un error | Solo la decisión. Problemas y acciones que destruyen, en granate con borde rosa |
| El crema valía para lo elegido y para algunos botones | Solo lo elegido |
| En el cuadrante, el dorado era a la vez «Sala 1» y «Acomodación» | Allí el color es el puesto; las funciones, en gris |
| Preferente y VIP tenían en Tarifas un color distinto que en el mapa | Preferente, el de su sala aclarado; VIP, ciruela y reclinable |
| «Hecho» era turquesa en unas listas y verde en otras | Verde |
| Los campos tenían un borde con contraste 2.1 | `edge`: 4.4 |
| Las demos enseñaban 18:40 y el código de 05, 6:40 p. m. | Público, 12 horas; personal, 24 |
| 05 permitía un backoffice claro y 09 decía un solo tema | Un solo tema, oscuro |
| 25 tamaños de letra, 19 esquinas y una docena de negros | 11 estilos, 4 esquinas y 3 planos |

---

## 12. Qué está comprobado y qué no

**Comprobado:**

- 53 pares de color con el contraste que piden. El más justo es el texto blanco sobre rojo: 4.63, con un mínimo de 4.5.
- El tema compila con Tailwind 4.3.5 y da los valores esperados en Chromium, incluido el botón de §10. Las clases de fábrica no generan nada.
- Las demos con estos estilos: 47 situaciones y 11 vistas a 390, 720 y 1.280 px, sin errores ni desplazamiento lateral.
- El símbolo se distingue a 16 px y en una sola tinta.

**Sin comprobar:**

- **Los componentes reales de shadcn/ui.** Se probaron sus nombres de clase, no sus archivos.
- **Con personas.** Nadie ajeno al proyecto ha usado las pantallas.
- **Un lector de pantalla real** y una impresora de boletos.
- **El espaciado de las demos** es anterior a esta escala y no siempre coincide: hay 6, 10, 14 y 18 px. En código nuevo manda §5.
- **El nombre y el símbolo** no se han buscado en el registro de marcas. Haría falta para un uso comercial.
