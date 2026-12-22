# 05 · Frontend en React — Sistema de reservas de cine

> **Rol:** arquitectura frontend. **Fecha de las versiones:** 21-12-2026.
> **Fuentes de verdad:** `01-dominio-y-reglas-de-negocio.md` (reglas, códigos `RN-*` y `HU-*`) y **`03-plan-implementacion-dotnet.md`** (contrato HTTP en §3.2 y §4, calendario en §6.3). **Si algo difiere, manda 03.** La equivalencia entre los hitos H0–H7 de 02 y los sprints está en 03 §6.5.
> **Decisiones cerradas que aquí no se reabren:** API bajo `/api/v1` con OpenAPI y ProblemDetails, Keycloak con PKCE, módulo **Bookings**, **checkout alojado** por la pasarela y **SignalR** para los avisos en vivo (03 ADR-018).

## Cómo leer este documento

| Marca | Significado |
|---|---|
| ✅ **Verificado** | Lo ejecuté en un proyecto de prueba fuera del repositorio. La lista completa está en §0.2. |
| 📦 | Versión leída en registry.npmjs.org el 21-12-2026. Que exista no significa que la haya probado. |
| 🔶 | Recomendación o conocimiento general, **sin probar aquí**. |
| **G-xx** | Necesidad que planteó el frontend y que 03 ya resolvió. Están reunidas en §5.8. |

## Índice

0. [Resumen y qué se verificó](#0-resumen-y-qué-se-verificó)
1. [Aplicaciones necesarias](#1-aplicaciones-necesarias)
2. [Decisión de stack](#2-decisión-de-stack)
3. [Mapa de butacas](#3-mapa-de-butacas)
4. [Flujos de pantalla](#4-flujos-de-pantalla)
5. [Contrato que el frontend necesita](#5-contrato-que-el-frontend-necesita)
6. [Estructura, diseño, rendimiento y seguridad](#6-estructura-diseño-rendimiento-y-seguridad)
7. [Pruebas](#7-pruebas)
8. [Plan por sprints y salida a producción](#8-plan-por-sprints-y-salida-a-producción)

---

## 0. Resumen y qué se verificó

### 0.1 Lo esencial

- **Tres aplicaciones en un monorepo pnpm**: `web` (público), `backoffice` y `door` (PWA pequeña para la puerta). Comparten el cliente de API, el mapa de butacas y los componentes.
- **Stack:** React 19, TypeScript 6.0, Vite 8, TanStack Router y Query, React Hook Form con Zod, Tailwind 4 con shadcn/ui, y cliente de API generado con **orval** a partir del OpenAPI.
- **Las pantallas no saben si detrás hay .NET o Java.** Dependen del OpenAPI y de una interfaz de avisos en vivo con dos adaptadores: **SignalR** para .NET y **STOMP** para Spring (§3.6).
- **Mapa de butacas:** botones HTML en una cuadrícula CSS, no Canvas. La selección es local, y las butacas se bloquean al pulsar "Continuar". El tiempo real solo informa: quien decide es el intento de bloqueo (RN-RES-028).
- **Pago:** la URL de retorno nunca se trata como éxito. La pantalla consulta la reserva hasta que llega a un estado final.
- **Se puede empezar antes que el backend**, con mocks generados desde el OpenAPI. El contrato está cerrado en 03 y los 10 huecos que planteó el frontend están resueltos (§5.8).
- **Dos ajustes pendientes en la CSP de 06**, comprobados en el navegador: `script-src 'self'` basta, pero `style-src` y `frame-src` no (§6.5).

### 0.2 Qué ejecuté de verdad

Proyecto de prueba mínimo, fuera del repositorio: el mapa de butacas, el bloqueo con clave de idempotencia, el token de invitado y un OpenAPI 3.1 de muestra con tres operaciones (`getSeatMap`, `holdSeats` y `getBooking`), con los nombres de 03.

| Comprobación | Resultado |
|---|---|
| `npm install` del stack de §2.1 | ✅ Sin conflictos, con ESLint 9 (con ESLint 10 falla, ver §2.7) |
| orval genera *hooks* de React Query tipados, mocks MSW y datos faker desde OpenAPI 3.1 | ✅ |
| `tsc --noEmit` con TypeScript 6.0.3 | ✅ Sin errores |
| El mismo proyecto con TypeScript 7.1.2 (compilador nativo) | ✅ Sin errores; 0,30 s frente a 2,06 s, en un proyecto muy pequeño |
| ESLint 9 con reglas con tipos, `jsx-a11y` y `react-hooks` | ✅ Sin errores |
| Vitest 5, Testing Library y MSW 3 | ✅ 12 pruebas en 3 archivos |
| `vite build` con división de código por ruta | ✅ Paquete principal 102 kB gzip; ruta de butacas 5 kB gzip |
| axe (reglas WCAG 2.0, 2.1 y 2.2 A/AA) en Chromium, sobre un mapa de 5 butacas | ✅ 0 infracciones |
| Mapa en vivo en Chromium, a través de Caddy con TLS y la CSP de 06, contra un hub de **SignalR** (.NET 10) y contra **STOMP** (Spring Boot 4.2) | ✅ Los dos aplican el aviso, se recuperan de un salto de versión, vuelven tras un corte y tras reiniciar la API, y no dejan conexiones abiertas |
| Aviso del resultado del pago contra un hub de prueba, con el cliente en Node | ✅ Recarga al unirse y con cada cambio; un rechazo del servidor no se reintenta |
| CSP de 06 §4.3 sobre el build, en Chromium | ⚠️ Scripts, sí; estilos y renovación de sesión, no (§6.5) |

**Sin verificar:** rendimiento con más de 400 butacas, lectores de pantalla reales, zoom táctil, los avisos en vivo contra la API real, inicio de sesión contra Keycloak, checkout alojado, escaneo de QR y PWA, shadcn/ui, Storybook, el monorepo pnpm, los E2E de compra, y las alternativas Next.js, TanStack Start y React Router 8.

---

## 1. Aplicaciones necesarias

### 1.1 Las tres aplicaciones

| App | Usuarios | Dispositivo principal | Qué contiene en el MVP | Requisitos propios |
|---|---|---|---|---|
| **`web`** | Cliente, invitado o registrado | Móvil | Cartelera, detalle, funciones, butacas, checkout, boletos con QR, consulta y cancelación de reserva | SEO, carga rápida, accesibilidad |
| **`backoffice`** | `ContentManager`, `CinemaManager`, `Scheduler`, `PricingManager`, `SupportAgent`, `Finance`, `Admin` | Escritorio | Películas, complejos, salas, editor de layout, programación, tarifas, cancelaciones, reembolsos, usuarios, auditoría | Tablas densas, formularios largos, permisos |
| **`door`** | `Usher`, `CinemaManager` | Móvil del cine | Escanear QR, resultado a pantalla completa, código manual, contador de la función | Cámara, instalable, uso con una mano y poca luz |

La taquilla (POS) es F2. Cuando llegue, será una cuarta app o una sección del backoffice, y reutilizará el paquete `seat-map`.

### 1.2 ¿Una app o varias?

| Criterio | Una sola SPA con rutas protegidas | **Tres apps en un monorepo** ✅ |
|---|---|---|
| Superficie de ataque | El público descarga el código de administración, aunque sea por partes | Cada una con su dominio, su CSP y su cliente de Keycloak |
| Peso | Exige vigilar que nada del backoffice acabe en el paquete público | Separación natural |
| Despliegue | Un cambio de tarifas obliga a publicar la web de venta | Independiente |
| Sesión | Un cliente y un empleado comparten configuración | El backoffice puede exigir sesión corta y 2FA (F2) |
| Coste inicial | Menor | Uno o dos días más de configuración |

**Decisión:** tres apps. El coste extra es pequeño porque la lógica está en paquetes compartidos.

**Orden de construcción:** no hace falta crear las tres el primer día. Empieza por `backoffice` y `web`. `door` se crea en F7 (§8.2).

### 1.3 Monorepo

```text
frontend/
├─ apps/
│  ├─ web/
│  ├─ backoffice/
│  └─ door/                 # se crea en F7
├─ packages/
│  ├─ api-client/           # salida de orval + mutator + mocks MSW
│  ├─ ui/                   # tokens y componentes shadcn/ui
│  ├─ seat-map/             # mapa y sincronización por versión
│  ├─ realtime/             # conexión a los hubs: SignalR y, para Java, STOMP
│  ├─ domain-utils/         # dinero, fechas del cine, traducción de códigos de error
│  └─ config/               # tsconfig, eslint y prettier compartidos
├─ pnpm-workspace.yaml
└─ package.json
```

- **pnpm workspaces** 📦 12.30.1: suficiente para empezar.
- **Turborepo** 📦 2.11.17: aporta caché de tareas. Añádelo cuando la CI del frontend pase de unos 5 minutos, no antes.
- **En el mismo repositorio que el backend**, en `frontend/`. Así un único PR cambia el endpoint, el OpenAPI y la pantalla, y los dos backends (.NET y Java) comparten el mismo cliente.

---

## 2. Decisión de stack

### 2.1 Stack elegido

| Área | Elección | Versión 📦 | Por qué |
|---|---|---|---|
| UI | React | 19.3.1 | Preferencia del proyecto |
| Lenguaje | TypeScript, modo estricto | **6.0.3** | La 7 aún no es compatible con las herramientas de lint (§2.7) |
| Compilación | Vite | 8.4.5 | Rápido, sin servidor propio en producción |
| Rutas | TanStack Router | 1.171.0 | Parámetros y filtros de URL tipados; muy útil en cartelera y tablas |
| Datos del servidor | TanStack Query | 5.108.9 | Caché, reintentos, actualización directa desde tiempo real |
| Avisos en vivo | `@microsoft/signalr` (y `@stomp/stompjs` contra Java) | 11.0.0 / 7.5.0 | El cliente oficial de cada backend, detrás de una interfaz común (§3.6) |
| Formularios | React Hook Form + Zod | 7.94.0 / 4.6.7 | Maduros; los errores por campo de ProblemDetails encajan bien |
| Estilos | Tailwind CSS | 4.3.5 | Tokens en CSS, sin coste en ejecución |
| Componentes | shadcn/ui sobre Radix | CLI 4.24.1 / 1.9.1 | El código queda en el repo y la accesibilidad base viene hecha |
| Cliente de API | **orval** | 8.55.0 | Genera *hooks*, tipos y mocks desde el mismo OpenAPI |
| Autenticación | react-oidc-context + oidc-client-ts | 3.3.1 / 3.5.0 | OIDC estándar con PKCE, sin atarse a Keycloak |
| Textos | i18next + react-i18next | 27.2.16 / 18.0.4 | Español por defecto y listo para más idiomas (01 §8.6) |
| Fechas y dinero | `Intl` del navegador; `date-fns` + `@date-fns/tz` si hay que calcular | 4.4.0 / 1.5.0 | Mostrar no necesita librería |
| Tablas (backoffice) | TanStack Table | 9.3.3 | Sin estilos impuestos |

**Estado de cliente:** no instales Zustand (📦 5.1.0) de entrada. La selección de butacas cabe en un `useReducer` y el resto es estado del servidor o de la URL. Añádelo si dos ramas lejanas del árbol necesitan compartir algo que no sea ninguno de los dos.

### 2.2 Vite SPA, Next.js o TanStack Start

| Criterio | **Vite SPA** ✅ para empezar | TanStack Start 📦 1.170.1 | Next.js 📦 16.5.3 | React Router 📦 8.5.5 (modo framework) |
|---|---|---|---|---|
| SEO de cartelera y películas | Débil: Google ejecuta JavaScript, pero las vistas previas de WhatsApp y redes no | Bueno (SSR y prerender) | **Muy bueno** (SSR, ISR) | Bueno |
| Servidor en producción | Ninguno, archivos estáticos | Node o *edge* | Node o plataforma | Node o *edge* |
| Backend separado (.NET o Java) | Encaja sin fricción | Bien | Aparece un segundo backend en Node | Bien |
| Cambio desde la SPA elegida | — | **Bajo**: mismo router | Alto: otro router y otro modelo de datos | Medio |
| Valor en el currículum | Medio | Medio | **Alto** | Medio |

**Decisión:** SPA con Vite para las tres apps. `backoffice` y `door` no necesitan SEO y se quedan así.

Para `web`, el SEO importa al salir a producción. **Punto de decisión: al terminar F6**, con la primera compra completa.

1. **Si es un proyecto de aprendizaje o portafolio:** quédate en la SPA y genera las etiquetas Open Graph de `/peliculas/{slug}-{id}` en el servidor o en el *edge*.
2. **Si va a vender de verdad:** migra `web` a TanStack Start, que reutiliza rutas y *loaders*.
3. **Elige Next.js desde el primer día** solo si el SEO es requisito inicial o quieres practicarlo. Úsalo entonces solo en `web`, y sin duplicar en sus *route handlers* reglas que ya están en la API.

### 2.3 Generación del cliente de API

| Herramienta | A favor | En contra | Veredicto |
|---|---|---|---|
| **orval** 8.55.0 | *Hooks* de Query, tipos, mocks MSW y faker de una vez | Configuración con matices (abajo) | ✅ Elegida |
| @hey-api/openapi-ts 0.99.0 | Muy activa, por plugins | Aún en 0.x | Buena alternativa |
| openapi-typescript 7.13.0 + openapi-fetch 0.17.0 | Mínima y ligera | Exige TypeScript 5; sin mocks | No por ahora |

Configuración ✅ verificada:

```ts
// packages/api-client/orval.config.ts
import { defineConfig } from 'orval';

export default defineConfig({
  cinema: {
    input: { target: '../../../docs/api/openapi.json' }, // el contrato versionado que propone 06
    output: {
      target: './src/generated/cinema.ts',
      schemas: './src/generated/model',
      client: 'react-query',
      httpClient: 'fetch',
      mode: 'tags-split',
      mock: true,
      headers: true, // sin esto, orval OMITE Idempotency-Key aunque sea obligatoria
      override: {
        mutator: { path: './src/http.ts', name: 'http' },
        fetch: { includeHttpResponseReturnType: false }, // devuelve el cuerpo, no { data, status }
      },
    },
  },
});
```

En la prueba, `input` apuntaba a un `openapi.yaml` local. La ruta de arriba es la que fija 06 §2.8.

El *mutator* es el único punto por el que pasan todas las llamadas ✅:

```ts
// packages/api-client/src/http.ts
export type ProblemDetails = {
  type?: string; title?: string; status?: number; detail?: string;
  code?: string; traceId?: string; errors?: Record<string, string[]>;
  [k: string]: unknown;
};

export class ApiError extends Error {
  constructor(public readonly problem: ProblemDetails, public readonly status: number) {
    super(problem.title ?? `HTTP ${status}`);
  }
}

let getToken: () => string | undefined = () => undefined;
export const setTokenProvider = (fn: () => string | undefined) => { getToken = fn; };

let getBookingToken: (bookingId: string) => string | null = () => null;
export const setBookingTokenProvider = (fn: typeof getBookingToken) => { getBookingToken = fn; };
const BOOKING_URL = /\/api\/v1\/bookings\/([0-9a-f-]{36})/;

export const http = async <T>(url: string, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  // Invitado: el token de esa reserva, salvo que la llamada ya traiga uno (el del enlace de cancelación)
  const bookingId = BOOKING_URL.exec(url)?.[1];
  const bookingToken = bookingId && !headers.has('X-Booking-Token') ? getBookingToken(bookingId) : null;
  if (bookingToken) headers.set('X-Booking-Token', bookingToken);

  const res = await fetch(`${import.meta.env.VITE_API_URL ?? ''}${url}`, { ...init, headers });
  const isJson = (res.headers.get('content-type') ?? '').includes('json');
  const body: unknown =
    res.status === 204 ? undefined : isJson ? await res.json() : await res.text();
  if (!res.ok) throw new ApiError((body ?? {}) as ProblemDetails, res.status);
  return body as T;
};

// orval usa estos dos tipos para tipar TError y el cuerpo de las mutaciones
export type ErrorType<E> = ApiError & { problem: E };
export type BodyType<B> = B;
```

**Token de invitado** ✅. 03 §4.5.4 define una sola cabecera, `X-Booking-Token`, firmada por el servidor. Se guarda en `localStorage`, que comparten las pestañas, para que "una reserva `Held` por función" (RN-RES-008) valga también entre ellas:

```ts
// packages/api-client/src/guest-bookings.ts
const tokenKey = (bookingId: string) => `cinema:token:${bookingId}`;
const heldKey = (showtimeId: string) => `cinema:held:${showtimeId}`;

export const saveGuestBooking = (showtimeId: string, bookingId: string, token: string) => {
  localStorage.setItem(tokenKey(bookingId), token);
  localStorage.setItem(heldKey(showtimeId), bookingId);
};
export const guestToken = (bookingId: string) => localStorage.getItem(tokenKey(bookingId));
export const heldTokenFor = (showtimeId: string) => {
  const bookingId = localStorage.getItem(heldKey(showtimeId));
  return bookingId ? guestToken(bookingId) : null;
};
// al arrancar la app: setBookingTokenProvider(guestToken)
```

El token `purchase` caduca 24 horas después de la función. Al arrancar conviene borrar los de reservas pasadas.

**Ediciones del backoffice.** El cliente generado devuelve solo el cuerpo, así que la versión no se lee del `ETag` sino del campo `version` del detalle (03 §3.2). Se envía tal cual en `If-Match`, entre comillas: `` headers: { 'If-Match': `"${movie.version}"` } ``. Ante `409 Common.ConcurrencyConflict`, se avisa de que otra persona lo cambió y se ofrece recargar, sin perder lo escrito.

### 2.4 Tratamiento de errores

Tres niveles, siempre a partir de `code` y nunca del texto de `title`:

| Tipo | Ejemplo | Dónde se muestra |
|---|---|---|
| Por campo (`errors`) | Título obligatorio | Junto al campo, con `setError` de React Hook Form |
| De negocio (`code`) | `Booking.Seat.AlreadyTaken` | En la pantalla, con una acción concreta |
| Técnico (5xx, red) | Sin conexión | Aviso con "Reintentar" y el `traceId` para soporte |

```ts
// packages/domain-utils/src/error-messages.ts
export const errorKey = (code?: string) => (code ? `errors.${code}` : 'errors.unknown');
// i18next: t(errorKey(e.problem.code), { defaultValue: t('errors.unknown') })
```

i18next interpreta el punto como separador de niveles. Los códigos llevan puntos, así que hay que usar claves anidadas o `keySeparator: false` en ese *namespace*.

**Reintentos en TanStack Query:** solo en consultas y solo ante fallos de red o 5xx. Las mutaciones no se reintentan solas, salvo que lleven `Idempotency-Key`.

### 2.5 Fechas y dinero

**Fechas:** la hora se muestra siempre en la zona del cine, no en la del navegador (RN-USR-014).

```ts
export const formatShowtime = (utc: string, timeZone: string, locale = 'es-DO') =>
  new Intl.DateTimeFormat(locale, {
    timeZone, weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit',
  }).format(new Date(utc));
```

Dos trampas, comprobadas en Node ✅:

- `new Date('2026-12-21')` se interpreta en UTC. En Santo Domingo da el **20 de diciembre a las 20:00**. `businessDate` se trata siempre como texto `YYYY-MM-DD`, nunca como `Date`.
- Una función del sábado 26 a las 00:30 pertenece a la cartelera del **viernes 25** (RN-SHW-011). Hay que mostrar la fecha real y la etiqueta "Trasnoche", o el cliente llegará un día antes.

`es-DO` da 12 horas, «6:40 p. m.», que es lo que ve el público. En `door` y `backoffice` se añade `hourCycle: 'h23'` ([11 §8](11-identidad-visual.md#8-textos-y-datos)).

**Dinero:** la API envía `{ amount, currency }` y el frontend **solo formatea**. No calcula totales ni impuestos (RN-PAY-001). `Intl.NumberFormat('es-DO', { style: 'currency', currency: 'DOP' })` produce `RD$280.00` ✅.

### 2.6 Autenticación

- **Authorization Code con PKCE.** Un cliente público de Keycloak por app: `cinema-web`, `cinema-backoffice` y `cinema-door`.
- **Tokens en memoria**, con `InMemoryWebStorage` de `oidc-client-ts`. Nunca en `localStorage`. Al recargar, la sesión se recupera con el SSO de Keycloak en un `iframe` oculto 🔶. Eso exige dos cosas: que Keycloak esté en el mismo dominio registrable, como en 06 §4.3 (`auth.{dominio}`), porque los navegadores bloquean cookies de terceros; y **permitir ese `iframe` en la CSP**, que hoy lo bloquea (§6.5).
- **Antes de producción**, valora un **BFF** con cookies `HttpOnly` para `backoffice`, como ya apunta 02.
- **Permisos:** salen de `permissions` en `GET /me`, no de leer el token ni de `roles`. Ocultar un botón es comodidad; quien protege es la API.
- **Iniciar sesión a mitad de compra** saca al usuario de la página. La ruta de vuelta viaja en `state`. El bloqueo sigue vivo en el servidor, y el contador continúa al volver.

### 2.7 Incompatibilidades encontradas al instalar

| Hallazgo | Consecuencia |
|---|---|
| `typescript-eslint` 8.77 admite TypeScript `<6.1.0` | Fijar **TypeScript 6.0.3**. La 7 puede usarse aparte, solo como comprobación rápida |
| `openapi-typescript` 7.13 exige TypeScript 5 | Otro motivo para elegir orval |
| `eslint-plugin-jsx-a11y` 6.10.2 no acepta ESLint 10 | Fijar **ESLint 9.39.5** |
| `eslint-plugin-react-hooks` 7 cambió su configuración plana | Usar `reactHooks.configs.flat['recommended-latest']` |
| MSW 3 renombró `onUnhandledRequest` | Ahora es `onUnhandledFrame`; muchos ejemplos en la red están obsoletos |
| orval exige Node ≥ 22.19 | Usar **Node 24 LTS o 26 LTS** y fijarlo en `.nvmrc` y `engines` |

Fija estas versiones y deja que Renovate o Dependabot avise cuando se levanten los límites.

---

## 3. Mapa de butacas

Es la pantalla más difícil y la que decide si el producto se siente fiable. Conviene construirla como paquete aparte (`packages/seat-map`): la usan la web, el editor de layout, el bloqueo de butacas del gerente y, en F2, la taquilla.

### 3.1 Modelo de datos

La geometría y la disponibilidad cambian a ritmos distintos:

| Parte | Contenido | Cambia | Caché |
|---|---|---|---|
| **Layout** | Filas, columnas, posición, etiqueta, tipo, pareja | Nunca: las versiones publicadas son inmutables | Larga |
| **Disponibilidad** | `version` y estado de cada butaca | Cada pocos segundos | Ninguna; se revalida con `ETag` |

`GET /showtimes/{showtimeId}/seat-map` **devuelve las dos partes juntas** (03 §4.5.5) en una sola petición ✅. Lleva `ETag` y `Cache-Control: no-cache`: si nada cambió, la respuesta es un `304` sin cuerpo.

```ts
type SeatMapSnapshot = {
  showtimeId: string;
  layoutId: string;
  version: number;       // sube de uno en uno con cada cambio de disponibilidad
  salesStatus: 'NotYetOnSale' | 'OnSale' | 'Closed' | 'Cancelled';
  columns: number;
  rows: number;
  seatStyle: 'Rocker' | 'Recliner';    // qué butaca se dibuja
  seatSpacing: 'Even' | 'Pairs';       // de dos en dos: solo visual (09 §4.1)
  seats: {
    seatId: string;
    label: string;       // "F12"
    rowLabel: string;    // "F"
    number: number;      // 12
    gridX: number;       // posición en la cuadrícula; un pasillo es una columna sin butacas
    gridY: number;
    seatType: 'Standard' | 'Preferred' | 'Vip' | 'LoveSeat' | 'WheelchairSpace' | 'Companion' | 'Motion';
    status: 'Available' | 'Taken';
    pairedSeatId?: string | null;
  }[];
};
```

`gridX` y `gridY` no se deducen de la fila y el número: hay pasillos, filas incompletas y salas numeradas de derecha a izquierda.

- **El público solo ve `Taken`**, no si la butaca está bloqueada, vendida o reservada por el cine. Así nadie vigila cuándo vence un bloqueo ajeno.
- El personal usa otra ruta, `GET /admin/showtimes/{showtimeId}/seat-map`, con `Available`, `Held`, `Sold` y `Blocked` (con motivo).
- Pedir el mapa **no falla si la venta cerró**: se mira `salesStatus`. Si no es `OnSale`, el mapa queda de solo lectura, sin botón "Continuar" y con la explicación.

### 3.2 Cómo se dibuja

| Técnica | Accesibilidad | 400–500 butacas | Zoom | Veredicto |
|---|---|---|---|---|
| **HTML + CSS Grid, un `<button>` por butaca** | Nativa: foco, teclado, nombre | Suficiente en teoría 🔶 | Cambiando el tamaño de celda | ✅ |
| SVG | Hay que añadir roles, foco y teclado a mano | Similar | Muy cómodo | Solo para la pantalla y adornos |
| Canvas (`react-konva` 📦 19.3.2) | **Ninguna**: exige una versión paralela en HTML | Excelente | Excelente | Solo para estadios con miles de asientos |

**Zoom en el móvil:** una sala de 20 columnas a 32 px mide unos 700 px, el doble que un teléfono.

- **MVP:** se abre con la sala entera. Si la butaca mide menos de 24 px, **el primer toque acerca** a 40 px y el segundo elige; un botón vuelve a la vista general ([09 §2](09-demo-visual-y-flujo-de-reserva.md#2-de-las-fotos-al-diseño)). Solo cambia una variable CSS y se desplaza con el gesto normal: no necesita librería y funciona con teclado.
- **Después**, si las pruebas con usuarios lo piden: pellizco con `react-zoom-pan-pinch` 📦 4.4.0. Los botones se conservan, porque WCAG 2.5.1 exige una alternativa al gesto.
- El objetivo táctil mínimo es de 24 × 24 px (WCAG 2.5.8). No permitas alejar por debajo de ese tamaño y seguir seleccionando.

**Rendimiento:** cada butaca es un componente con `memo`, así que un cambio repinta una butaca y no 400. Solo funciona si `onToggle` es estable (`useCallback`). **Mide en F5 con una sala de 500 en un Android de gama media**; el objetivo es INP por debajo de 200 ms.

### 3.3 Estados visibles

En la web pública:

| En datos | Condición | Lo que ve el cliente | ¿Se puede pulsar? |
|---|---|---|---|
| `Available` | — | Libre, con el color de su tipo | Sí |
| `Available` | En mi selección | **Seleccionada** | Sí, para quitarla |
| `Taken` | Está en `booking.lines` de mi reserva | **Tuya** | Sí |
| `Taken` | No es mía | Ocupada | No |

- **Las butacas propias también llegan como `Taken`.** El componente recibe aparte los `seatId` de la reserva actual (`ownSeatIds`) ✅. Sin eso, quien vuelve al mapa ve sus butacas como ajenas.
- **Nunca solo con color** (WCAG 1.4.1): la seleccionada lleva una marca, la ocupada va hueca y sin número, y la silla de ruedas lleva su icono. Todos los estados están en [09 §3](09-demo-visual-y-flujo-de-reserva.md#3-lenguaje-visual).
- En el backoffice, el mismo componente distingue `Held`, `Sold` y `Blocked`, para bloquear y liberar butacas.

### 3.4 Accesibilidad

Implementado y probado ✅ (pruebas unitarias y axe; **falta probar con lectores de pantalla**):

- **Una sola parada de tabulador** para todo el mapa. Dentro se mueve con flechas, que saltan los pasillos. Espacio o Intro seleccionan.
- Nombre completo en cada botón: "Fila F, butaca 12, VIP, disponible".
- `aria-pressed` para la selección, y `aria-disabled` en lugar de `disabled`, para que una butaca ocupada siga siendo alcanzable y se anuncie.
- Una región `aria-live` con el contador: "2 de 4 butacas seleccionadas".

Pendiente de construir:

- **Alternativa en lista** ("Elegir por lista"): filas desplegables con las butacas libres. Recorrer 400 botones con lector de pantalla es agotador aunque sea correcto.
- **"Mejores butacas juntas"**: el usuario indica cuántas quiere y se le proponen. Ayuda a todos. Puede esperar a F2.

### 3.5 Reglas de 01 reflejadas en la pantalla

El servidor valida siempre. La interfaz solo evita el error y lo explica.

| Regla | Comportamiento | Fase |
|---|---|---|
| RN-RES-007 máximo de boletos | Al llegar al límite, las demás quedan en `aria-disabled` y se explica. El límite viene de `GET /config/public`, no del código | MVP |
| RN-RES-008 una reserva `Held` por función | Volver al mapa y continuar **sustituye** la reserva. Se avisa si ya había otra | MVP |
| RN-RES-011 butacas contiguas | Recomendación discreta, no bloquea | MVP |
| RN-RES-012 silla de ruedas | Al elegirla se abre un diálogo con la casilla de declaración. La butaca de acompañante solo se ofrece junto a su espacio; si no, `422 Booking.Seat.CompanionWithoutWheelchair`. Si el espacio ya está ocupado, se pregunta si acompaña a esa persona | MVP |
| RN-RES-015 un tipo de boleto por butaca | Paso "Boletos": un selector por butaca. El servidor empieza con `ADULT`, y con `COMPANION` en la de acompañante | MVP |
| RN-RES-016 clasificación restringida | Casilla obligatoria antes de pagar | MVP |
| RN-RES-017 menor con adulto | Si hay `CHILD` sin `ADULT` ni `SENIOR`, se avisa en el paso "Boletos" | MVP |
| RN-PRC-009 tipo no elegible | El servidor solo devuelve los tipos aplicables a esa función | MVP |
| RN-RES-010 butaca huérfana | Se marca la butaca que quedaría aislada y se propone otra. Se activa con `preventOrphanSeats` | F2 |
| RN-RES-014 butaca doble | Pulsar una mitad selecciona las dos | F2 |

### 3.6 Tiempo real

**SignalR sobre consulta periódica** (03 ADR-018 y §4.5.7). La base es pedir el mapa cada 15 segundos, imprescindible desde F5. SignalR se añade encima en S10 y es prescindible.

| Hub | Pantalla | Qué hace la web con el aviso | Desde |
|---|---|---|---|
| `/hubs/showtimes` | Mapa de butacas | Aplica el cambio, o vuelve a pedir el mapa si falta una versión | S10 |
| `/hubs/bookings` | Resultado del pago | Vuelve a pedir la reserva. La consulta periódica de esa pantalla sigue activa | S11 |
| `/hubs/backoffice` | Ocupación en vivo del complejo | Sustituye los totales de esa función | S12 |

- **Las órdenes van siempre por HTTP.** Ningún hub bloquea butacas ni cobra.
- **El mapa es público** y no envía ningún token. El hub del backoffice sí, y en un WebSocket solo puede ir en la URL: por eso el registro de la librería está apagado.
- **50 conexiones por IP** entre los tres hubs (06 §6.5). Si se supera, el cliente lo reintenta cada vez más despacio y mientras tanto queda la consulta periódica.
- **Peso medido:** el adaptador de SignalR añade unos 16 kB gzip y el de STOMP, unos 6. Se cargan con la ruta que los usa, no en el paquete principal.

**Una sola función gestiona la conexión de los tres hubs** ✅:

```ts
// packages/realtime/src/hub.ts
import { HttpTransportType, HubConnectionBuilder, LogLevel, type HubConnection } from '@microsoft/signalr';

type Options = {
  on: Record<string, (message: never) => void>;
  /** Unirse al grupo y recargar. Se repite en cada reconexión: el servidor no recuerda los grupos. */
  join: (hub: HubConnection) => Promise<void>;
  accessToken?: () => string;
};

// 1, 2, 4… hasta 30 s, más un margen aleatorio para que no vuelvan todos a la vez tras un despliegue
export const backoffMs = (attempt: number) =>
  Math.min(30_000, 1_000 * 2 ** Math.min(attempt, 5)) + Math.random() * 1_000;

export function connectHub(url: string, { on, join, accessToken }: Options): () => void {
  // Solo WebSocket y sin negociación. Si no está disponible, queda la consulta periódica.
  const hub = new HubConnectionBuilder()
    .withUrl(url, {
      transport: HttpTransportType.WebSockets,
      skipNegotiation: true,
      ...(accessToken && { accessTokenFactory: accessToken }),
    })
    .configureLogging(LogLevel.None) // con el nivel de fábrica, el token acaba en la consola
    .build();
  let closed = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const retry = () => {
    if (!closed) timer = setTimeout(() => void start(), backoffMs(attempt++));
  };
  const start = async () => {
    try {
      await hub.start();
    } catch {
      retry(); // no llegó a abrirse: onclose no salta
      return;
    }
    try {
      await join(hub);
      attempt = 0;
    } catch (error) {
      if (String(error).includes('HubException')) closed = true; // rechazo del servidor: insistir no lo arregla
      await hub.stop(); // onclose decide si se reintenta
    }
  };

  for (const [name, handler] of Object.entries(on)) hub.on(name, handler);
  // Sin withAutomaticReconnect: no reintenta si el servidor cierra a propósito, y se rinde al cuarto intento
  hub.onclose(retry);
  void start();

  return () => {
    closed = true;
    clearTimeout(timer);
    void hub.stop();
  };
}
```

El mapa queda detrás de una interfaz, de modo que las pantallas no saben cómo llegan los avisos ✅:

```ts
// packages/seat-map/src/channel.ts
export type SeatMapChannel = {
  subscribe: (
    showtimeId: string,
    handlers: { onOpen: () => void; onDelta: (delta: SeatsChanged) => void },
  ) => () => void;
};

// packages/seat-map/src/signalr-channel.ts
export const createSignalRChannel = (baseUrl: string): SeatMapChannel => ({
  subscribe: (showtimeId, { onOpen, onDelta }) =>
    connectHub(`${baseUrl}/hubs/showtimes`, {
      on: { SeatsChanged: (delta: SeatsChanged) => onDelta(delta) },
      join: async (hub) => {
        await hub.invoke('JoinShowtime', showtimeId);
        onOpen(); // vuelve a pedir el mapa: cubre lo perdido sin conexión
      },
    }),
});

// apps/web/src/features/checkout/watch-booking.ts
/** Avisa de que la reserva ha cambiado. Quien llama vuelve a pedirla: el aviso no trae los QR. */
export const watchBooking = (baseUrl: string, bookingId: string, token: string | null, onChange: () => void) =>
  connectHub(`${baseUrl}/hubs/bookings`, {
    on: { BookingStatusChanged: () => onChange() },
    join: async (hub) => {
      await hub.invoke('JoinBooking', bookingId, token);
      onChange();
    },
  });
```

**Contra Java solo cambia el adaptador.** La librería de STOMP sí reintenta sin rendirse, así que no necesita código propio ✅:

```ts
// packages/seat-map/src/stomp-channel.ts
import { Client, ReconnectionTimeMode } from '@stomp/stompjs';

export const createStompChannel = (baseUrl: string): SeatMapChannel => ({
  subscribe(showtimeId, { onOpen, onDelta }) {
    const url = new URL('/hubs/showtimes', baseUrl || window.location.origin);
    url.protocol = url.protocol.replace('http', 'ws');

    const client = new Client({
      brokerURL: url.href,
      reconnectDelay: 1_000, // 1, 2, 4… hasta 30 s, sin rendirse
      maxReconnectDelay: 30_000,
      reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
      heartbeatIncoming: 15_000,
      heartbeatOutgoing: 15_000,
      onConnect: () => {
        client.subscribe(`/topic/showtimes.${showtimeId}`, (m) => onDelta(JSON.parse(m.body) as SeatsChanged));
        // El servidor contesta aquí cuando la suscripción anterior ya vale: desde ahora no se pierde nada
        client.subscribe(`/app/showtimes.${showtimeId}`, () => onOpen());
      },
    });
    client.activate();
    return () => void client.deactivate();
  },
});
```

Se elige con `VITE_REALTIME=signalr|stomp` e importación dinámica, para no enviar las dos librerías al navegador.

**Sincronización por versión** ✅ probada:

```ts
// packages/seat-map/src/seat-map-sync.ts
export function applySeatsChanged(snapshot: SeatMapSnapshot, delta: SeatsChanged) {
  // duplicado, atrasado o de otra función: se ignora
  if (delta.showtimeId !== snapshot.showtimeId || delta.version <= snapshot.version) {
    return { snapshot, needsResync: false };
  }
  // falta algún mensaje: se vuelve a pedir la instantánea
  if (delta.version !== snapshot.version + 1) return { snapshot, needsResync: true };

  const changes = new Map(delta.changes.map((c) => [c.seatId, c.status]));
  return {
    needsResync: false,
    snapshot: {
      ...snapshot,
      version: delta.version,
      seats: snapshot.seats.map((s) => {
        const status = changes.get(s.seatId);
        return status ? { ...s, status } : s;
      }),
    },
  };
}
```

```ts
// packages/seat-map/src/useLiveSeatMap.ts
export function useLiveSeatMap(showtimeId: string, channel: SeatMapChannel) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const queryKey = getGetSeatMapQueryKey(showtimeId);
    const resync = () => void queryClient.invalidateQueries({ queryKey });
    return channel.subscribe(showtimeId, {
      onOpen: resync, // cubre lo perdido durante la desconexión
      onDelta: (delta) => {
        const current = queryClient.getQueryData<SeatMapSnapshot>(queryKey);
        const result = current && applySeatsChanged(current, delta);
        if (!result || result.needsResync) resync();
        else queryClient.setQueryData(queryKey, result.snapshot);
      },
    });
  }, [channel, queryClient, showtimeId]);

  return useGetSeatMap(showtimeId);
}
```

Probado en Chromium contra los dos servidores ✅: aplica un aviso sin pedir el mapa, vuelve a pedirlo si falta una versión y recupera lo perdido tras un corte. Se reconecta en uno o dos segundos. **Falta probarlo contra la API real** y con el token de Keycloak en el hub del backoffice.

- **Sin tiempo real, la compra funciona igual.** Consulta cada 15 segundos con el canal cerrado, cada 60 con el canal abierto, y siempre al volver a la pestaña. La de 60 cubre el caso de que se pierda justo el último aviso.
- Un bloqueo que vence no genera aviso hasta el barrido del servidor, 30 segundos como máximo. Por eso una butaca puede verse libre un poco antes en la consulta que en el canal. No es un error.

### 3.7 Dos personas quieren la misma butaca

```mermaid
sequenceDiagram
    autonumber
    actor A as Ana
    actor B as Beto
    participant API
    A->>API: GET /showtimes/{id}/seat-map (v41)
    B->>API: GET /showtimes/{id}/seat-map (v41)
    Note over A,B: Los dos marcan F12. Es una selección local.
    A->>API: POST /bookings [F11, F12]
    API-->>A: 201 {booking Held, bookingToken}
    API-->>B: seats-changed v42 (F11 y F12 Taken)
    Note over B: F12 se quita de su selección y se anuncia.
    B->>API: POST /bookings [F12, F13], si pulsó antes de recibir el aviso
    API-->>B: 409 AlreadyTaken, takenSeatIds [F12]
    Note over B: F12 se marca, F13 sigue elegida y el mapa se refresca.
```

Reglas de la interfaz:

1. **No se bloquea butaca a butaca**, sino toda la selección al pulsar "Continuar". Menos peticiones y menos bloqueos abandonados.
2. **No hay actualización optimista del bloqueo.** Mostrar "es tuya" y retirarlo después es peor que esperar medio segundo.
3. Si otra persona ocupa una butaca elegida, se quita de la selección con un aviso visible y anunciado: "La butaca F12 acaba de ocuparse".
4. Ante un `409`, se conserva el resto. El error trae `takenSeatIds` (03 §3.2).
5. **El bloqueo propio también genera un aviso.** Antes de quitar una butaca hay que comprobar que no esté en `booking.lines`, o el usuario verá desaparecer las suyas.
6. **Ampliar la selección no choca consigo mismo.** Pasar de F11 y F12 a F11, F12 y F13 sustituye el bloqueo en una sola transacción. Si F13 ya no está libre, **se conserva el anterior** (03 §4.5.3), y la interfaz lo dice: "Sigues teniendo F11 y F12".

### 3.8 Contador del bloqueo

- Parte de `holdExpiresAtUtc`, que calcula el servidor. Nunca de "8 minutos desde que pulsé".
- **El reloj del usuario puede estar mal.** Se corrige con `serverTimeUtc`, que viene en cada `Booking`:

```ts
// Al recibir la reserva
const offsetMs = Date.parse(booking.serverTimeUtc) - Date.now();
// En cada tic
const remainingMs = Date.parse(booking.holdExpiresAtUtc) - (Date.now() + offsetMs);
```

- **Un `201` repetido por idempotencia puede traer un `serverTimeUtc` antiguo**, porque el servidor devuelve la respuesta original. Si la respuesta llegó tras un reintento, pide `GET /bookings/{bookingId}` antes de arrancar el contador. Si no, marcaría tiempo de más.
- El restante se **recalcula** en cada tic, no se resta de uno en uno. Los móviles congelan los temporizadores en segundo plano.
- Al iniciar el pago, el servidor amplía el plazo **una sola vez** (RN-RES-006), y el contador adopta el valor nuevo.
- Lectores de pantalla: se anuncia a los 2 minutos y a los 30 segundos, no cada segundo.
- **Al vencer:** se detiene la compra, se explica y se ofrece "Volver a elegir". Los datos personales ya escritos se conservan.
- El contador es informativo. Aunque marque 0:03, la respuesta válida es la del servidor.

---

## 4. Flujos de pantalla

### 4.1 Compra

```mermaid
flowchart TD
    A[Cartelera del cine y la fecha] --> B[Detalle de película]
    A --> C
    B --> C[Elegir función]
    C --> D[Mapa de butacas]
    D -->|Continuar: POST /bookings| E{¿Bloqueadas?}
    E -->|409| D
    E -->|201| F[Tipos de boleto y precio]
    F --> G[Datos, términos y aviso de edad]
    G -->|Pagar: POST checkout| H[[Página de la pasarela]]
    H -->|vuelve| I[Confirmando tu pago]
    H -->|Atrás: POST checkout/cancel| G
    I -->|Confirmed| J[Boletos con QR]
    I -->|Held: pago rechazado| K[Reintentar, máximo 3]
    K --> H
    I -->|ConfirmationFailed| L[Reembolso en curso]
    I -->|Expired| M[La reserva venció]
    D -. vence .-> M
    F -. vence .-> M
    G -. vence .-> M
    M --> D
```

Rutas de `web`:

| Ruta | Pantalla |
|---|---|
| `/` | Cartelera; cine y fecha en la URL: `?cine=andino&fecha=2026-12-25` |
| `/peliculas/$slugId` | Detalle y funciones. La URL es `/peliculas/{slug}-{id}` (03 §4.1) |
| `/funciones/$showtimeId/butacas` | Mapa |
| `/reservas/$bookingId/boletos` | Tipos de boleto |
| `/reservas/$bookingId/pago` | Datos y pago |
| `/reservas/$bookingId/resultado` | Retorno de la pasarela y confirmación |
| `/reservas/$bookingId` | Boletos y cancelación |
| `/reservas/$bookingId/cancelar` | Destino del enlace que recibe el invitado por correo |
| `/mis-reservas` | Historial, con sesión |
| `/buscar-reserva` | Código y correo, para invitados |

El enlace de cancelación debe llevar el token detrás de `#` (`…/cancelar#t=…`): esa parte de la URL no viaja al servidor ni queda en sus registros. 03 §4.5.5 fija ese formato.

El cine y la fecha van en la URL para poder compartir el enlace y para que el botón Atrás funcione.

### 4.2 Pantallas principales

**Cartelera (móvil)**

```text
┌──────────────────────────────────┐
│ 📍 Cine Andino ▾         Entrar  │
├──────────────────────────────────┤
│ [Hoy 25] [Sáb 26] [Dom 27] [ › ] │
│ Formato ▾   Idioma ▾   Género ▾  │
├──────────────────────────────────┤
│ ┌──────┐ La casa del río         │
│ │póster│ 118 min · +12 · Drama   │
│ │      │ 2D Doblada  desde  RD$180│
│ └──────┘ [16:10] [18:40] [21:05] │
│          3D Subtitulada          │
│          [19:30] [00:30 Trasn.]  │
├──────────────────────────────────┤
│ ┌──────┐ Órbita                  │
│ │póster│ 141 min · +15 · Acción  │
│ │      │ [17:00] [20:10 AGOTADA] │
│ └──────┘                         │
└──────────────────────────────────┘
```

**Butacas (móvil)**

```text
┌──────────────────────────────────┐
│ ‹  La casa del río               │
│    Vie 25 dic · 18:40 · Sala 3   │
├──────────────────────────────────┤
│      ───── P A N T A L L A ───── │
│  A   □ □ □   □ □ □ □   □ □ □     │
│  B   □ □ ×   × □ □ □   □ □ □     │
│  F   ◇ ◇ ◇   ■ ■ ◇ ◇   ◇ ◇ ◇     │
│  J   ♿ C     □ □ □ □   × ×       │
│                       [ − ] [ + ]│
│ □ Libre ■ Tuya × Ocupada ◇ VIP   │
│ Elegir por lista                 │
├──────────────────────────────────┤
│ F11, F12 · 2 de 10               │
│ [          Continuar           ] │
└──────────────────────────────────┘
```

**Boletos y pago**

```text
┌──────────────────────────────────┐
│ ‹  Tus boletos        ⏱ 06:42    │
├──────────────────────────────────┤
│ F11 VIP   [Adulto       ▾] 280.00│
│ F12 VIP   [Niño (≤ 11)  ▾] 220.00│
│ Cargo por servicio (2)      40.00│
│ Total                   RD$540.00│
│ Impuestos incluidos              │
├──────────────────────────────────┤
│ Correo   [____________________]  │
│ Nombre (opcional) [___________]  │
│ ☐ Acepto los términos            │
│ ☐ Quiero recibir novedades       │
│ ☐ Entiendo que se pedirá documento│
│ [       Pagar RD$540.00        ] │
│ Pagarás en la página segura del  │
│ proveedor de pagos.              │
└──────────────────────────────────┘
```

**Puerta**

```text
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│ Sala 3 · 18:40   │  │                  │  │                  │
│ ┌──────────────┐ │  │     ✔ VÁLIDO     │  │  ✖ YA UTILIZADO  │
│ │    cámara    │ │  │                  │  │                  │
│ │     [QR]     │ │  │  Sala 3 · F12    │  │  18:22, puerta 2 │
│ └──────────────┘ │  │ ⚠ Pedir documento│  │                  │
│ Escribir código  │  │                  │  │                  │
│ Entraron 84/120  │  │ [ Siguiente ]    │  │ [ Siguiente ]    │
└──────────────────┘  └──────────────────┘  └──────────────────┘
```

"Pedir documento" sale de `notices` (`CheckId` o `CheckAge`). El código manual pide el código de reserva y la butaca.

El resultado combina color, icono, texto, vibración y sonido. Quien revisa entradas mira a la gente, no a la pantalla.

**Programación (backoffice)**

```text
┌───────────┬──────────────────────────────────────────────────────┐
│ Películas │ Programación   Cine Andino ▾   ‹ Vie 25 dic ›  [+ Función]
│ Complejos │        12     14     16     18     20     22     00   │
│ Program.◄ │ Sala 1 ▐La casa del río▌▒ ▐Órbita─────────▌▒          │
│ Tarifas   │ Sala 2      ▐Borrador···▌▒    ▐Órbita────────▌▒       │
│ Reservas  │ Sala 3 ▐Mantenimiento▌  ▐La casa del río▌▒ ▐Trasn.▌▒  │
│ Usuarios  │ ▒ limpieza   ··· borrador                            │
└───────────┴──────────────────────────────────────────────────────┘
```

En el MVP basta con una tabla por sala y un formulario. La línea de tiempo es de solo lectura; **arrastrar funciones queda para F2**, porque el solape lo decide el servidor y el arrastre exige una alternativa accesible. La [demo](10-demos-del-sistema.md) ya enseña las dos cosas: se arrastra o se usan botones de hora, y varios toques seguidos se envían como un solo cambio.

**Ocupación en vivo (backoffice)**

```text
┌──────────────────────────────────────────────────────────────┐
│ Hoy en Cine Andino                              ● En directo  │
│ 18:40  Sala 3  La casa del río  ████████████░░░  84/120  70 % │
│                                 Han entrado 51                │
│ 19:30  Sala 1  Órbita           ██████░░░░░░░░░  60/150  40 % │
└──────────────────────────────────────────────────────────────┘
```

La carga inicial sale de `GET /check-ins/showtimes`, y `/hubs/backoffice` actualiza cada fila. Si se pierde la conexión, el indicador pasa a "Actualizado hace 40 s" y la tabla se pide cada 30 segundos.

**Editor de layout (backoffice)**

```text
┌──────────────────────────────────────────────────────────────┐
│ Sala 3 · Layout v4 (borrador)       [Validar]  [Publicar]     │
│ Filas [12]  Columnas [18]  Numerar [izq → der ▾]              │
│ Pincel: (•) Estándar ( ) VIP ( ) ♿ ( ) Acompañante ( ) Pasillo│
│  A  □ □ □ · □ □ □ □ □ □ · □ □ □                               │
│  F  ◇ ◇ ◇ · ◇ ◇ ◇ ◇ ◇ ◇ · ◇ ◇ ◇                               │
│ Capacidad 186 · ♿ 4 · ⚠ J1 no tiene acompañante al lado      │
└──────────────────────────────────────────────────────────────┘
```

**Una sala nueva empieza pegando su plano en texto**, con vista previa; el pincel queda para retocar ([09 §4](09-demo-visual-y-flujo-de-reserva.md#4-una-sala-es-un-texto)). Se guarda el layout completo, no celda a celda. **El editor genera el `seatId` de cada butaca nueva** (`crypto.randomUUID()`): así puede emparejar una silla de ruedas con su acompañante antes de guardar, y marcar en el mapa los `seatIds[]` que devuelven los errores. Un layout publicado no se edita: se crea una versión nueva a partir de él.

### 4.3 Vacío, carga y error

| Pantalla | Cargando | Vacío | Error |
|---|---|---|---|
| Cartelera | Esqueleto con el tamaño real, para no mover la página | "No hay funciones el lunes. La próxima es el martes 29", con enlace | Última cartelera en caché y aviso |
| Mapa | Esqueleto de sala | Función agotada: otras horas de la misma película | "Reintentar". Venta cerrada no es un error: lo dice `salesStatus`. Si se cierra justo al bloquear, `409 Showtime.SalesClosed`: explicar y volver |
| Boletos | Precio atenuado mientras se recalcula | — | Junto a la butaca afectada |
| Confirmando pago | "Estamos confirmando tu pago" | — | A los 60 segundos: "Está tardando más de lo normal. Te escribiremos al correo", con el código de reserva |
| Tablas del backoffice | Filas esqueleto | "Aún no hay películas" y botón para crear | Mantiene filtros y permite reintentar |
| Puerta | Marco de cámara | — | Sin red: pantalla distinta de "inválido". **Un fallo técnico nunca debe parecer un boleto falso** |

### 4.4 Idempotencia: bloqueo y pago

**Una clave por intención, no por petición.** Pulsar dos veces o reintentar tras un corte usa la misma clave. Cambiar la selección crea otra.

Este *hook* está probado ✅:

```ts
type Intent = { key: string; signature: string };

export function useHoldSelection(showtimeId: string) {
  const intent = useRef<Intent | null>(null);
  const mutation = useHoldSeatsMutation();

  const hold = async (seatIds: string[], accessibilityDeclared = false) => {
    const sorted = [...seatIds].sort();
    const signature = JSON.stringify([showtimeId, sorted, accessibilityDeclared]);
    if (intent.current?.signature !== signature) {
      intent.current = { key: crypto.randomUUID(), signature }; // otra selección, otra intención
    }
    try {
      const previous = heldTokenFor(showtimeId); // el servidor sustituye ese bloqueo (RN-RES-008)
      const { booking, bookingToken } = await mutation.mutateAsync({
        data: { showtimeId, seatIds: sorted, accessibilityDeclared },
        headers: {
          'Idempotency-Key': intent.current.key,
          ...(previous && { 'X-Booking-Token': previous }),
        },
      });
      intent.current = null;
      if (bookingToken) saveGuestBooking(showtimeId, booking.id, bookingToken); // solo invitados
      return booking;
    } catch (e) {
      const retryable =
        !(e instanceof ApiError) || e.status >= 500 || e.problem.code === 'Idempotency.InProgress';
      if (!retryable) intent.current = null; // respuesta definitiva
      throw e;
    }
  };

  return { hold, isPending: mutation.isPending, error: mutation.error };
}
```

Dos errores fáciles de cometer, cubiertos por las pruebas:

- **Conservar la clave tras una respuesta definitiva.** Si el bloqueo vence y el cliente elige las mismas butacas, el servidor repetiría el `201` antiguo, con una reserva ya vencida.
- **Conservar la clave al cambiar de butacas tras un corte.** El servidor respondería `422 Idempotency.KeyReused`.

**En el pago hay una dificultad más: el usuario sale de la página.**

| Situación | Qué hace la interfaz |
|---|---|
| Doble clic en "Pagar" | Botón desactivado mientras espera, y misma clave |
| Corte antes de recibir `redirectUrl` | Reintenta con la misma clave, guardada en `sessionStorage` junto al `bookingId` |
| Botón Atrás desde la pasarela | La página puede venir de la caché del navegador. Al volver (evento `pageshow`) se consulta la reserva. Si sigue en `PaymentPending`, se ofrecen dos salidas: **seguir pagando** (mismo checkout, misma clave) o **cambiar la compra** (`POST …/checkout/cancel`, que la devuelve a `Held`) |
| Al cancelar el checkout, el pago ya se había hecho | `409 Payment.AlreadyProcessed`: se pasa a la pantalla de resultado y sigue la confirmación |
| La pasarela no responde (`503 Payment.GatewayUnavailable`) | "Reintentar", con la misma clave: el servidor reutiliza el intento |
| Se pide otro pago con uno abierto y la clave ya no está, por ejemplo en otra pestaña (`409 Booking.PaymentInProgress`) | Se ofrece anular ese intento (`POST …/checkout/cancel`) y volver a pagar |
| Recarga en la pantalla de resultado | Solo consulta `GET /bookings/{id}`; no crea nada |
| Pago rechazado | La reserva vuelve a `Held`. Reintentar es otra intención, con clave nueva y hasta 3 intentos (RN-RES-020) |
| El banco abre otro navegador en el móvil | Falta el token de invitado, y `GET /bookings/{id}` responde `404`. No se muestra un error: "Te enviaremos los boletos al correo en cuanto se confirme el pago", con acceso a buscar la reserva con el código que llega en ese correo |

**Pantalla de resultado:** consulta la reserva cada 1, 2, 3 y 5 segundos, y luego cada 5 hasta los 60. Se detiene en `Confirmed`, `ConfirmationFailed`, `Expired` o al volver a `Held`. Los parámetros que añada la pasarela, como `?status=approved`, **se ignoran** (RN-PAY-005).

---

## 5. Contrato que el frontend necesita

Es la vista del consumidor sobre el catálogo de 03 §4: qué usa cada pantalla y qué hace con cada error. **Manda 03**; si una fila difiere, está mal aquí. Debe cumplirlo cualquiera de los dos backends.

**Cómo leer las tablas**

- Todas las rutas van bajo `/api/v1`.
- **Operación:** el `operationId` de 03 §4.12. De él sale el nombre del *hook*: `holdSeats` genera `useHoldSeats`.
- **Acceso:** `A` anónimo · `T` titular (sesión o `X-Booking-Token`) · `S` con sesión · `P` personal con permiso.
- 🔑 = exige `Idempotency-Key`. `If-Match` = exige la versión (03 §3.2).
- **Sprint:** en cuál entrega 03 esa operación (03 §6.3 y §8). Donde 03 no lo dice expresamente, es el de la historia más cercana.

### 5.1 Tipos compartidos

```ts
type Money = { amount: number; currency: string };                     // 03 §3.2
type Page<T> = { items: T[]; page: number; pageSize: number; totalCount: number };

type Booking = {                                                       // 03 §4.5.5
  id: string;
  bookingCode: string | null;                                          // null hasta confirmar
  status: 'Held' | 'PaymentPending' | 'Confirmed' | 'Expired' | 'Abandoned'
        | 'ConfirmationFailed' | 'CancellationRequested' | 'Refunded' | 'RefundFailed';
  serverTimeUtc: string;                                               // para el contador
  holdExpiresAtUtc: string | null;
  paymentAttemptsLeft: number;
  showtime: {
    id: string; movieTitle: string; posterUrl: string | null;
    classification: { code: string; label: string; requiresAgeNotice: boolean };
    cinemaName: string; auditoriumName: string; format: string; version: string;
    startsAtUtc: string; startsAtLocal: string; timeZoneId: string; businessDate: string;
  };
  lines: {
    seatId: string; seatLabel: string; seatType: string;
    ticketTypeCode: string; price: Money;
    eligibleTicketTypes: { code: string; name: string; price: Money; requiresId: boolean }[];
  }[];
  totals: { tickets: Money; serviceFee: Money; tax: Money; total: Money };
  tickets: { id: string; seatLabel: string; status: 'Issued' | 'CheckedIn' | 'Voided' | 'Expired';
             requiresIdCheck: boolean; qrToken: string }[];            // vacío hasta confirmar
  cancellation: { allowed: boolean; deadlineUtc: string | null; reasonCode: string | null;
                  refundAmount: Money | null };
};

// holdSeats y lookupBooking responden con la misma forma
type BookingWithToken = { booking: Booking; bookingToken?: string };   // en holdSeats, solo para invitados
```

Todas las pantallas de compra trabajan con este único `Booking`. Así, cualquier respuesta actualiza la misma entrada de caché y no hay que recomponer datos en el cliente.

- `cancellation` lo decide el servidor. La interfaz no calcula plazos ni importes de reembolso.
- `eligibleTicketTypes` llega filtrado por clasificación (RN-PRC-009) y con el precio de esa butaca.

### 5.2 Catálogo y cartelera (`web`)

| Método | Ruta | Operación | Acceso | Forma de datos | Sprint |
|---|---|---|---|---|---|
| GET | `/cinemas?city=` | `listCinemas` | A | → `[{ id, code, name, city, address, timeZoneId, currency }]` | S2 |
| GET | `/cinemas/{cinemaId}` | `getCinema` | A | → detalle con horario y salas | S3 |
| GET | `/cinemas/{cinemaId}/showtimes?date=` | `getCinemaBillboard` | A | → `{ businessDate, timeZoneId, movies: [{ movie, showtimes: [{ id, startsAtLocal, startsAtUtc, auditorium, format, version, fromPrice, onSale, soldOut }] }], nextBusinessDateWithShowtimes }` | S7 |
| GET | `/movies?search=&genreId=&page=&pageSize=` | `listMovies` | A | → `Page<{ id, slug, localTitle, originalTitle, posterUrl, runtimeMinutes, classification, genres }>` | S5 |
| GET | `/movies/coming-soon?page=&pageSize=` | `listComingSoonMovies` | A | → igual, con `localReleaseDate` | S5 |
| GET | `/movies/{movieId}` | `getMovie` | A | → ficha con `slug`, sinopsis, tráiler y reparto | S5 |
| GET | `/movies/{movieId}/showtimes?cinemaId=&from=&to=` | `listMovieShowtimes` | A | → `[{ businessDate, cinema, showtimes }]`, 14 días como máximo | S7 |
| GET | `/genres` | `listGenres` | A | → `[{ id, name }]` | S0.3 |
| GET | `/showtimes/{showtimeId}` | `getShowtime` | A | → película, clasificación, complejo, sala, horarios, versión, `salesStatus` | S7 |
| GET | `/config/public` | `getPublicConfig` | A | → `{ maxTicketsPerBooking, preventOrphanSeats, guestPhoneRequired, termsVersion, termsUrl, defaultLocale, nowShowingHorizonDays }` | S9 |

- "Trasnoche" no necesita un campo propio: se deduce si la fecha de `startsAtLocal` es distinta de `businessDate`.
- **Solo cuenta el `id`.** La URL es `/peliculas/{slug}-{id}` y el `slug` es decorativo: el `id` son los últimos 36 caracteres (`slugId.slice(-36)`). Cambiar un título no rompe enlaces.

### 5.3 Compra (`web`)

| Método | Ruta | Operación | Acceso | Petición → respuesta | Errores que la interfaz trata | Sprint |
|---|---|---|---|---|---|---|
| GET | `/showtimes/{showtimeId}/seat-map` | `getSeatMap` | A | → `{ showtimeId, layoutId, version, salesStatus, columns, rows, seats: [{ seatId, label, rowLabel, number, gridX, gridY, seatType, status, pairedSeatId? }] }`, con `status` `Available` o `Taken` | — | S9 |
| POST 🔑 | `/bookings` | `holdSeats` | A | `{ showtimeId, seatIds[], accessibilityDeclared? }` → `201 { booking, bookingToken? }`. El invitado que ya tiene un token lo envía, para sustituir su bloqueo | `409 Booking.Seat.AlreadyTaken` (con `takenSeatIds[]`), `409 Showtime.SalesClosed`, `422 Booking.TooManySeats`, `422 Booking.Seat.AccessibleRequiresDeclaration`, `422 Booking.Seat.CompanionWithoutWheelchair`, `422 Booking.Seat.Unknown` (recargar el mapa), `429` | S8 |
| GET | `/bookings/{bookingId}` | `getBooking` | T | → `Booking`. Es la consulta de la pantalla de resultado | `404 Booking.NotFound` | S8 |
| PUT | `/bookings/{bookingId}/ticket-types` | `changeTicketTypes` | T | `{ lines: [{ seatId, ticketTypeCode }] }` → `200 Booking` con el precio nuevo | `409 Booking.HoldExpired`, `409 Booking.InvalidState`, `422 Pricing.TicketType.NotEligibleForClassification`, `422 Booking.MinorRequiresAdult` | S9 |
| DELETE | `/bookings/{bookingId}` | `abandonBooking` | T | Abandonar y liberar butacas → `204` | `409 Booking.InvalidState` | S9 |
| POST 🔑 | `/bookings/{bookingId}/checkout` | `startCheckout` | T | `{ customer: { email, fullName?, phone? }, termsAccepted, termsVersion, ageNoticeAccepted?, marketingConsent? }` → `200 { redirectUrl, booking }`. **Sin importe** (RN-PAY-001) | `409 Booking.HoldExpired`, `409 Booking.PaymentInProgress`, `422 Booking.PaymentAttemptsExhausted`, `422 Booking.AgeNoticeRequired`, `422 Booking.TermsRequired`, `503 Payment.GatewayUnavailable` | S10 |
| POST | `/bookings/{bookingId}/checkout/cancel` | `cancelCheckout` | T | El cliente volvió atrás desde la pasarela → `200 Booking`, otra vez en `Held` | `409 Payment.AlreadyProcessed`, `409 Booking.HoldExpired` | S10 |
| POST | `/bookings/lookup` | `lookupBooking` | A | `{ bookingCode, email }` → `200 { booking, bookingToken }`; el token es de **solo lectura** y dura 1 hora | `404 Booking.NotFound`, igual si falla el código o el correo; `429` | S13 |
| POST | `/bookings/{bookingId}/cancellation-link` | `requestCancellationLink` | T (invitado) | Envía al correo el enlace firmado, válido 30 minutos → `202` | `409 Booking.InvalidState`, `429` | S14 |
| POST 🔑 | `/bookings/{bookingId}/cancel` | `cancelBooking` | S, o invitado con el token del enlace | → `202 Booking`, con el importe en `cancellation.refundAmount` | `403 Booking.CancellationLinkRequired`, `422 Booking.Cancellation.DeadlinePassed`, `422 Booking.Cancellation.Disabled`, `409 Booking.Cancellation.TicketsUsed` | S14 |

- **Una sola cabecera, tres ámbitos.** `X-Booking-Token` lleva el token de compra, el de consulta o el del enlace de cancelación. Con un token que no sea el del enlace, cancelar responde `403 Booking.CancellationLinkRequired`: la interfaz ofrece entonces "Enviarme el enlace".
- La pantalla de pago simulada es `/dev/fake-gateway/{sessionId}`, con los resultados `succeed`, `fail`, `succeed-late`, `duplicate` y `no-answer`. Es lo que usan los E2E de pago.

### 5.4 Cuenta (`web` y `backoffice`)

| Método | Ruta | Operación | Acceso | Forma de datos | Sprint |
|---|---|---|---|---|---|
| GET | `/me` | `getMe` | S | → `{ userId, fullName, email, emailVerified, phone, roles[], permissions[], scope: { isGlobal, cinemaIds[] } }`. El menú se decide con `permissions` | S1 |
| PUT | `/me` | `updateMe` | S | `{ fullName, phone? }` → `204` | S1 |
| PUT | `/me/consents` | `updateMyConsents` | S | `{ type, textVersion, granted }` → `204` | S10 |
| GET | `/me/bookings?period=upcoming&page=&pageSize=` | `listMyBookings` | S | `period`: `upcoming` o `past` → `Page<{ id, bookingCode, status, movieTitle, posterUrl, cinemaName, startsAtUtc, startsAtLocal, timeZoneId, seatLabels[], total }>` | S13 |

El registro, la contraseña y la verificación del correo ocurren en las páginas de Keycloak. No hacen falta endpoints ni formularios propios, solo un tema visual.

### 5.5 Puerta (`door`)

| Método | Ruta | Operación | Acceso | Forma de datos | Sprint |
|---|---|---|---|---|---|
| POST 🔑 | `/check-ins` | `checkInTicket` | P `bookings.checkin` | `{ token, cinemaId, gate?, deviceId? }` → `200 { result, seatLabel, auditoriumName, movieTitle, startsAtLocal, notices[], firstUse }` | S13 |
| POST 🔑 | `/check-ins/manual` | `checkInManually` | P `bookings.checkin` | `{ bookingCode, seatLabel, cinemaId, gate?, deviceId? }` → igual. Para pantallas rotas | S13 |
| GET | `/check-ins/showtimes?cinemaId=&date=` | `listCheckInShowtimes` | P `bookings.checkin` | → `[{ showtimeId, movieTitle, auditoriumName, startsAtLocal, capacity, sold, checkedIn }]`. También es la carga inicial de la ocupación en vivo (§3.6) | S13 |

- `result` es uno de `Valid`, `AlreadyUsed`, `OutsideWindow`, `OtherCinema`, `Voided` o `NotFound`.
- `notices` trae códigos, y el texto lo pone la app: `CheckId` es "Pedir documento" y `CheckAge`, "Verificar edad".
- **`cinemaId` es obligatorio.** Quien trabaja en varios complejos elige el suyo al empezar el turno; con uno solo, se toma de `scope.cinemaIds`.
- **`200` incluso si se rechaza la entrada.** Un error HTTP significa solo "no se pudo comprobar", y la pantalla nunca confunde un fallo de red con un boleto falso.
- **Una `Idempotency-Key` por escaneo.** Si se pierde la respuesta, el reintento con la misma clave repite `Valid`. Con otra clave saldría "YA UTILIZADO" para alguien que pagó.

### 5.6 Backoffice

| Método | Ruta (`/admin/...`) | Operación | Forma de datos, resumida | Sprint |
|---|---|---|---|---|
| GET · POST | `/movies` | `adminListMovies` · `createMovie` | Lista paginada con `status` y `missingToPublish[]` · alta → `201` | S0.3 |
| GET · PUT `If-Match` · DELETE | `/movies/{movieId}` | `adminGetMovie` · `updateMovie` · `deleteMovieDraft` | Detalle con `version` · edición → `204` · solo borradores | S0.3 |
| PUT | `/movies/{movieId}/genres` · `/cast` · `/runtime` | `replaceMovieGenres` · `replaceMovieCast` · `changeMovieRuntime` | Reemplazan la lista o la duración → `204` | S0.4 · `/runtime`, S7 |
| POST | `/movies/{movieId}/publish` · `/archive` · `/restore` | `publishMovie` · `archiveMovie` · `restoreMovie` | → `204`; `422 Movie.Publish.Incomplete` con `missingFields[]` | S0.4 · archivar con funciones futuras, S14 |
| GET · POST | `/genres` | `adminListGenres` · `createGenre` | `{ name }` | S0.3 |
| PUT · POST | `/genres/{genreId}` · `/activate` · `/deactivate` | `updateGenre` · `activateGenre` · `deactivateGenre` | → `204` | S0.3 |
| GET | `/classifications` | `listClassifications` | Catálogo del sistema configurado | S0.4 |
| GET · POST | `/cinemas` | `adminListCinemas` · `createCinema` | Lista según el alcance · alta, solo `Admin` | S2 |
| GET · PUT `If-Match` | `/cinemas/{cinemaId}` | `adminGetCinema` · `updateCinema` | Datos, parámetros y `version` | S2 |
| PUT | `/cinemas/{cinemaId}/operating-hours` | `replaceOperatingHours` | `{ days: [{ dayOfWeek, opensAt, closesAt }] }` | S2 |
| GET · POST | `/cinemas/{cinemaId}/auditoriums` | `listAuditoriums` · `createAuditorium` | Salas con capacidad y estado | S3 |
| GET · PUT | `/auditoriums/{auditoriumId}` | `getAuditorium` · `updateAuditorium` | Detalle, versiones de layout y mantenimientos | S3 |
| POST | `/auditoriums/{auditoriumId}/maintenance` | `addMaintenance` | → `201 { id, conflictingShowtimes[] }` | S3 |
| POST | `/auditoriums/{auditoriumId}/layouts` | `createLayout` | `{ plan, numbering, seatStyle, seatSpacing }` o `{ copyFromLayoutId }` → `201` borrador con sus butacas. `422 SeatLayout.InvalidPlan` con `lines[]` | S3 |
| GET | `/layouts/{layoutId}` | `getLayout` | → `{ id, auditoriumId, layoutNumber, status, capacity, columns, rows, seatStyle, seatSpacing, version, seats[] }` | S3 |
| PUT `If-Match` | `/layouts/{layoutId}/seats` | `replaceLayoutSeats` | `{ seats: [{ seatId, rowLabel, number, gridX, gridY, seatType, pairedSeatId? }] }` → `204`. Errores con `seatIds[]`, para marcarlos | S3 |
| POST · DELETE | `/layouts/{layoutId}/publish` · `/layouts/{layoutId}` | `publishLayout` · `deleteLayoutDraft` | → `204`; `422 SeatLayout.WheelchairWithoutCompanion` con `seatIds[]` | S3 |
| GET | `/cinemas/{cinemaId}/schedule?from=&to=` | `getCinemaSchedule` | Parrilla por sala con limpieza y mantenimientos | S5 |
| POST | `/showtimes` | `createShowtime` | Borrador → `201`; `409 Showtime.Overlap` con `conflictingShowtimeId` | S5 |
| GET · PUT `If-Match` · DELETE | `/showtimes/{showtimeId}` | `adminGetShowtime` · `updateShowtime` · `deleteShowtimeDraft` | Detalle con `hasSales` y `version` | S5 |
| POST | `/showtimes/{showtimeId}/publish` | `publishShowtime` | → `204`; `422 Showtime.NoApplicablePrice`, `422 Showtime.NoPublishedLayout` | S7 |
| GET | `/showtimes/conflicts?cinemaId=` | `listShowtimeConflicts` | Funciones que revisar | S7 |
| POST | `/showtimes/{showtimeId}/cancel` | `cancelShowtime` | `{ reason, notes? }` → `202`. Con ventas, solo `CinemaManager`: `403 Showtime.Cancel.RequiresManager` | S7 sin ventas, S14 con ventas |
| GET | `/showtimes/{showtimeId}/cancellation-impact` | `getCancellationImpact` | → `{ bookings, tickets, refundTotal }`. Para confirmar: "Se reembolsarán 84 boletos, $2.310.000" | S14 |
| GET · PUT | `/ticket-types` · `/ticket-types/{code}` | `listTicketTypes` · `upsertTicketType` | `{ name, minAge?, maxAge?, requiresId, isActive }` | S5 |
| GET · POST | `/cinemas/{cinemaId}/price-lists` | `listPriceLists` · `createPriceList` | Versiones con vigencia · borrador nuevo o copia | S5 |
| GET · PUT `If-Match` · DELETE | `/price-lists/{priceListId}` | `getPriceList` · `updatePriceList` · `deletePriceListDraft` | Tarifario con reglas y `version` | S6 |
| POST | `/price-lists/{priceListId}/publish` | `publishPriceList` | → `204`; `422 PriceList.AmbiguousRules`, `422 PriceList.MissingAdultPrice` | S6 |
| GET · PUT | `/cinemas/{cinemaId}/day-parts` | `getDayParts` · `replaceDayParts` | `{ dayParts: [{ name, from, to }] }` | S6 |
| GET · PUT | `/cinemas/{cinemaId}/fee-policy` | `getFeePolicy` · `updateFeePolicy` | `{ mode, amount, refundableOnCustomerCancel }` | S6 |
| GET · POST | `/tax-policies` | `listTaxPolicies` · `createTaxPolicy` | `{ countryCode, appliesTo, rate, includedInPrice, validFrom }` | S6 |
| POST | `/pricing/simulate` | `simulatePricing` | Cotización con la regla aplicada en cada paso | S6 |
| GET | `/showtimes/{showtimeId}/seat-map` | `adminGetSeatMap` | El mapa con `Available`, `Held`, `Sold` y `Blocked` (con motivo) | S9 |
| POST | `/showtimes/{showtimeId}/seat-blocks` · `/seat-blocks/release` | `blockSeats` · `releaseBlockedSeats` | `{ seatIds[], reason }` · `{ seatIds[] }` → `204` | S9 |
| GET | `/bookings?search=&cinemaId=&showtimeId=&status=&page=&pageSize=` | `adminListBookings` | Busca por código o correo → página. El correo llega enmascarado según el rol | S12 |
| GET | `/bookings/{bookingId}` | `adminGetBooking` | → `{ booking, timeline[], payments[], checkInAttempts[] }` | S12 |
| GET | `/payments` · `/payments/{paymentId}` | `adminListPayments` · `adminGetPayment` | Página · detalle con reembolsos y avisos | S16 |
| GET | `/refunds?status=ManualReview&page=&pageSize=` | `listRefunds` | Bandeja de Finanzas | S16 |
| POST | `/refunds/{refundId}/retry` · `/resolve` | `retryRefund` · `resolveRefund` | → `202` · `{ providerRefundId?, notes }` → `204` | S16 |
| GET | `/users?search=&role=&cinemaId=&page=&pageSize=` | `adminListUsers` | → página | S2 |
| GET | `/users/{userId}` | `adminGetUser` | Detalle con `assignments: [{ role, cinemaId? }]` y `version` | S2 |
| PUT `If-Match` | `/users/{userId}/roles` | `replaceUserRoles` | `{ assignments: [{ role, cinemaId? }] }` → `204`. Cada rol lleva su complejo | S2 |
| GET | `/audit-log?module=&entity=&entityId=&actorId=&from=&to=&page=&pageSize=` | `listAuditLog` | → página de `{ occurredAtUtc, actorName, module, entity, entityId, action, before, after }` | S2 |
| GET · POST | `/notifications` · `/notifications/{notificationId}/retry` | `adminListNotifications` · `retryNotification` | Correos fallidos y su reenvío | S15 |

- **Nota:** 03 §8 cubre `adminGetSeatMap` con BKG-12, en S9, y `adminListBookings` y `adminGetBooking` con BKG-18, en S12.
- **El reembolso manual de una reserva es F2** (RN-PAY-018). En el MVP los reembolsos son automáticos, y Finanzas atiende los que quedan en `ManualReview`. No hay botón "Reembolsar" en la ficha de la reserva.
- Las operaciones de menos uso (cerrar o reabrir un complejo, dar de baja una sala, quitar un mantenimiento, `acknowledgeRuntimeChange`, `syncPayment`) están en 03 §4 y no cambian ninguna decisión de esta parte.

### 5.7 Requisitos generales

03 §3.2 los recoge todos. Los que más afectan al cliente generado:

1. **Todas las respuestas declaradas en OpenAPI**, también los errores. Lo que no se declara, orval no lo tipa.
2. **`operationId` fijo.** Si cambia, se rompe el código del frontend. Un test de contrato del backend lo vigila.
3. **Enumeraciones como texto**, y `required` y `nullable` correctos. Un esquema con todo opcional llena la interfaz de comprobaciones inútiles.
4. **`Idempotency-Key`, `If-Match` y `X-Booking-Token` declarados como parámetros de cabecera.** Si no, orval no los incluye en los tipos.
5. **CORS solo en local.** En producción, la API se sirve en el mismo origen que cada app (06 §4.3), así que `VITE_API_URL` queda vacía. En desarrollo hacen falta los tres orígenes y las cabeceras de 03 §3.2.
6. **`429`** no trae una acción distinta según el caso: se respeta `Retry-After` y se avisa. En `lookup` y en el enlace de cancelación, el límite es de 5 cada 15 minutos.

### 5.8 Huecos resueltos

Los diez que planteó la primera versión de este documento. 03 §4.13 los responde uno a uno.

| # | Necesidad | Solución | En 03 |
|---|---|---|---|
| **G-01** | Identificar al invitado | `X-Booking-Token` firmado, con ámbitos `purchase`, `read` y `cancel`. Se guarda en `localStorage` | [§4.5.4](03-plan-implementacion-dotnet.md#454-cómo-se-identifica-un-invitado) |
| **G-02** | Ampliar la selección sin chocar con uno mismo | Misma transacción; si falla, se conserva el bloqueo anterior | [§4.5.3](03-plan-implementacion-dotnet.md#453-el-hold-paso-a-paso) |
| **G-03** | Que un reintento en la puerta no anule un boleto válido | La clave se guarda en la misma transacción que marca el boleto | [§4.5.6](03-plan-implementacion-dotnet.md#456-endpoints-de-personal) |
| **G-04** | Geometría del mapa | Una sola respuesta con posiciones y estado | [§4.5.5](03-plan-implementacion-dotnet.md#455-endpoints-del-cliente) |
| **G-05** | Canal en vivo que sirva para .NET y Java | SignalR en .NET y STOMP en Java, con los mismos mensajes y la consulta periódica como base | [§4.5.7](03-plan-implementacion-dotnet.md#457-tiempo-real-eventos-tareas-y-configuración) |
| **G-06** | Hora del servidor para el contador | `serverTimeUtc` en `Booking` | [§4.5.5](03-plan-implementacion-dotnet.md#455-endpoints-del-cliente) |
| **G-07** | Cabeceras CORS | Lista exacta, solo si la web va en otro origen | [§3.2](03-plan-implementacion-dotnet.md#32-contrato-http-adr-004) |
| **G-08** | Leer la versión para `If-Match` | `version` en el cuerpo del detalle | [§3.2](03-plan-implementacion-dotnet.md#32-contrato-http-adr-004) |
| **G-09** | Parámetros públicos | `GET /config/public` | [§4.9](03-plan-implementacion-dotnet.md#49-plataforma) |
| **G-10** | URL de retorno segura | La construye el servidor: `/reservas/{bookingId}/resultado` | [§4.5.5](03-plan-implementacion-dotnet.md#455-endpoints-del-cliente) |

---

## 6. Estructura, diseño, rendimiento y seguridad

### 6.1 Carpetas de cada app

```text
apps/web/src/
├─ routes/                      # TanStack Router: una ruta, un archivo, un paquete
│  ├─ __root.tsx
│  ├─ index.tsx                 # cartelera
│  ├─ funciones.$showtimeId.butacas.tsx
│  └─ reservas.$bookingId.pago.tsx
├─ features/
│  ├─ billboard/
│  ├─ checkout/                 # contador, idempotencia, consulta del resultado
│  └─ tickets/
├─ app/                         # proveedores: Query, OIDC, i18n
└─ test/                        # servidor MSW, fixtures
```

- Organización **por funcionalidad**, no por tipo de archivo. Una `feature` no importa de otra; lo común sube a un paquete.
- Las rutas son delgadas: leen parámetros y componen. La lógica vive en `features`.
- El código generado (`generated/`, `routeTree.gen.ts`) no se edita ni se revisa con lint, pero **sí se versiona**. La CI lo regenera y falla si hay diferencias: así un cambio de contrato se ve en el PR.
- Código y nombres de archivo en inglés, igual que el backend. Textos y URL públicas en español.

### 6.2 Sistema de diseño

**La guía completa está en [11](11-identidad-visual.md):** color, letra, piezas, pantallas y textos. Aquí, solo cómo se conecta:

- `packages/ui` importa [`theme.css`](../identidad/theme.css), que apaga la paleta de fábrica de Tailwind y traduce los nombres de shadcn/ui ✅. Se genera desde [`tokens.json`](../identidad/tokens.json).
- Componentes de shadcn/ui para el MVP: `button`, `input`, `select`, `dialog`, `form`, `table`, `tabs`, `sonner`, `skeleton` y `badge`. No instales el catálogo entero. `button` se sustituye por el de [11 §10](11-identidad-visual.md#10-en-el-código).
- **Las tres aplicaciones son oscuras, con un solo tema.** También el backoffice.
- Comprueba el contraste con axe en cada pantalla nueva.
- **Mantine** 📦 9.9.1 es la alternativa razonable para el backoffice si prefieres no montar tablas y fechas a mano. Elige una sola librería para todo; no mezcles.

### 6.3 Accesibilidad: WCAG 2.2 AA

Además del mapa (§3.4):

| Criterio | Aplicación |
|---|---|
| 2.2.1 Límite de tiempo | El bloqueo de butacas es un recurso disputado, uno de los casos en que la norma admite un límite. Aun así: avisar antes, y no perder lo ya escrito |
| 2.4.11 Foco no tapado | La barra inferior fija con "Continuar" no debe cubrir el elemento enfocado |
| 2.5.7 Arrastre | En el editor de layout, alternativa sin arrastrar: seleccionar un rango y aplicar tipo |
| 2.5.8 Tamaño del objetivo | 24 × 24 px como mínimo; 44 × 44 en las acciones principales |
| 3.3.7 Entrada redundante | No volver a pedir correo ni nombre en la misma compra |
| 3.3.8 Autenticación accesible | Permitir gestores de contraseñas y pegar |
| 4.1.3 Mensajes de estado | Butaca perdida, precio recalculado y contador, por `aria-live` |

axe detecta solo una parte de los problemas. Antes de publicar, haz una compra completa con teclado y otra con NVDA o VoiceOver.

### 6.4 Rendimiento

| Métrica | Objetivo (percentil 75) | Cómo |
|---|---|---|
| LCP | ≤ 2,5 s | Póster principal con `fetchpriority="high"`; el resto, `loading="lazy"` |
| INP | ≤ 200 ms | Butacas con `memo`; medir con 500 |
| CLS | ≤ 0,1 | `width` y `height` en cada póster; esqueletos del tamaño real |
| JavaScript inicial de `web` | ≤ 170 kB gzip | Mi prototipo parte de 102 kB sin OIDC, textos ni componentes. Se vigila con `size-limit` 📦 |

- **Pósters:** es lo que más pesa. AVIF o WebP en 2 o 3 anchos con `srcset`, desde una CDN. No sirvas el original de 3 MB.
- **División por ruta:** el plugin de TanStack Router la hace solo ✅.
- **Precarga:** traer el mapa al pasar por encima de una hora (`preload="intent"`), no todas las funciones.
- **Caché en Query:** cartelera 1 min, detalle 5 min, mapa 0.

### 6.5 Seguridad

| Riesgo | Medida |
|---|---|
| XSS | React escapa por defecto. Prohibir `dangerouslySetInnerHTML` con lint. Las URL de tráiler y póster se validan en el servidor: solo `https` y dominios permitidos |
| Robo de tokens | OIDC en memoria. `bookingToken` en `localStorage`: es un riesgo aceptado, porque solo da acceso a una reserva, caduca, y con él no se puede cancelar. BFF para el backoffice antes de producción |
| CSP | Ver abajo. Primero en modo `Report-Only` |
| Suplantación de clics | `frame-ancestors 'none'` |
| Manipular el precio | El navegador nunca envía el importe (RN-PAY-001) |
| Retorno de pago falso | La URL no confirma nada (§4.4) |
| Fuga del QR | Se dibuja en el navegador (`qrcode.react` 📦). Nunca con un servicio externo, ni en registros o analítica |
| Dependencias | Lockfile, `pnpm audit` en CI y actualizaciones agrupadas con Dependabot |
| Secretos | Todo lo que empieza por `VITE_` **acaba en el navegador**. Ahí no va ningún secreto |

**CSP: la pone Caddy (06 §4.3). ¿Basta `script-src 'self'` para `web` y `backoffice`? Sí. Lo que no basta son otras dos directivas.**

> El `Caddyfile` de 06 §4.3 **ya incorpora** las correcciones de esta tabla. Se conserva para explicar por qué están ahí.

Serví el build de Vite con la primera versión de esa política y lo abrí en Chromium ✅. La página usaba TanStack Router y Query, Zod, `Select` y `Dialog` de Radix, sonner y `qrcode.react`.

| Directiva de 06 | ¿Basta? | Qué ocurrió | Qué hacer |
|---|---|---|---|
| `script-src 'self'` | **Sí** | Vite no genera scripts en línea. Zod prueba si puede usar `eval`; el navegador lo impide y Zod sigue funcionando, pero queda un aviso en el informe | Llamar a `z.config({ jitless: true })` al arrancar. Con eso, ningún aviso |
| `style-src 'self'` | **No** | sonner y el `Select` de Radix insertan etiquetas `<style>`, y se bloquean: los avisos de sonner salen sin estilo y sin flotar (`position: static`). El atributo `style={{…}}` de React sí funciona | `style-src 'self' 'unsafe-inline'`. Con eso, ninguna infracción |
| `frame-src https://auth.…` y `frame-ancestors 'none'` | **No**, si la sesión se recupera con un `iframe` (§2.6) | El `iframe` de Keycloak termina en una página de la propia app, y las dos directivas la bloquean | `frame-src 'self' https://auth.…`, y `frame-ancestors 'self'` **solo** en `/silent-callback.html` |
| `connect-src`, `img-src`, `form-action` | Sí | La API y los hubs van en el mismo origen: `'self'` también cubre `wss://` ✅. A la pasarela se va con `location.assign`, que `form-action` no limita | Añadir el dominio de Sentry a `connect-src` cuando se instale |

- **Por qué aceptar `'unsafe-inline'` en estilos:** permite como mucho alterar el aspecto, no ejecutar código. La alternativa es un `nonce` distinto por respuesta, y exige generar `index.html` en cada petición en lugar de servir un archivo.
- La prueba del `iframe` usó un servidor que imitaba la redirección de Keycloak, no un Keycloak real. Corregir solo `frame-src` no basta: seguía bloqueado hasta cambiar también `frame-ancestors`.
- **Tráileres:** en el MVP, un enlace que abre YouTube en otra pestaña. Incrustarlos exige añadir `https://www.youtube-nocookie.com` a `frame-src`.
- **`door`** necesita los mismos cambios, además del `'wasm-unsafe-eval'` que 06 ya incluye.
- No uses `@vitejs/plugin-legacy`: añade scripts en línea.

### 6.6 App de puerta

- **PWA instalable** con `vite-plugin-pwa` 📦 2.0.0. En el MVP solo cachea la interfaz; **valida siempre en línea** (sin conexión es F3, RN-TKT-012).
- **Lectura del QR:** la API nativa `BarcodeDetector` no está en todos los navegadores, en particular en iOS 🔶. `barcode-detector` 📦 3.2.6 ofrece la misma API sobre WebAssembly. Sirve el archivo `.wasm` desde tu dominio, no desde una CDN ajena.
- La cámara exige HTTPS. Para probar en un móvil hace falta un túnel o el entorno de *staging*.
- **Elegir el complejo al empezar el turno**, porque `cinemaId` es obligatorio en cada validación. La puerta se guarda en el dispositivo.
- Ignorar el mismo código durante unos 3 segundos: la cámara lee varias veces por segundo.
- Pantalla siempre encendida con la API *Wake Lock*, y linterna si el dispositivo lo permite.
- **Haz una prueba de un día con un teléfono real al empezar F7**, antes de diseñar el resto. Es el mayor riesgo técnico de esta app.

### 6.7 Analítica y errores

- **Sentry** 📦 11.29.0 para errores, con el `traceId` de ProblemDetails como etiqueta: enlaza el fallo del navegador con la traza del backend.
- **Embudo mínimo:** `showtime_viewed` → `seats_held` → `checkout_started` → `booking_confirmed`, más `hold_expired`, `seat_conflict` y `payment_failed`. Los tres últimos indican si el plazo de 8 minutos es adecuado.
- Nunca se envían correo, nombre, código de reserva ni token de QR. Se piden permisos de cookies si la ley local lo exige.
- **PostHog** es opcional. Para empezar bastan estos eventos en una tabla propia o en los registros.

---

## 7. Pruebas

### 7.1 Qué se prueba y dónde

| Nivel | Herramienta | Qué cubre | Cuándo se ejecuta |
|---|---|---|---|
| Unidad | Vitest 📦 5.1.2 | Sincronización del mapa, contador, fechas y trasnoche, códigos de error | Cada PR |
| Componente | Testing Library + MSW 📦 3.0.13 | Pantallas con la API simulada: carga, vacío, error, conflicto | Cada PR |
| Contrato | Regenerar con orval y comparar | Que frontend y OpenAPI no se separen | Cada PR |
| Accesibilidad | `@axe-core/playwright` 📦 4.14.1 | Reglas A y AA en las pantallas principales | Cada PR |
| E2E | Playwright 📦 1.66.1 | Compra completa contra backend real | PR a `main` y cada noche |
| Rendimiento | `@lhci/cli` y `size-limit` | Presupuestos de §6.4 | PR a `main` |

El grueso va en **componente**. Los E2E son pocos, porque son lentos y frágiles.

**Mocks:** los que genera orval traen datos aleatorios. Sirven para desarrollar; en las pruebas usa *fixtures* fijos.

### 7.2 Recorridos E2E

| # | Recorrido | Posible desde |
|---|---|---|
| 1 | Compra feliz como invitado: cartelera → butacas → pago aprobado → QR en pantalla | S11 |
| 2 | **Carrera:** dos contextos de navegador piden la misma butaca. Uno sigue; el otro ve el aviso y conserva el resto | S9 |
| 3 | **Vencimiento** del bloqueo: mensaje, vuelta al mapa y butacas libres para otro | S9 |
| 4 | Pago rechazado, y reintento aprobado | S11 |
| 5 | Recarga en la pantalla de resultado, y Atrás desde la pasarela: un solo cobro | S11 |
| 6 | Doble escaneo en puerta: válido y luego "ya utilizado". Y el mismo escaneo repetido tras un corte: sigue siendo válido | S13 |
| 7 | El gerente cancela una función con ventas: la reserva pasa a reembolso | S14 |

- Para el vencimiento, el reloj de Playwright (`page.clock`) solo mueve el navegador. El servidor sigue a su ritmo: hay que levantar el backend de pruebas con un `HoldTtlMinutes` corto, y probar los avisos del contador en el nivel de componente.
- Para la carrera, usa dos `browser.newContext()`. Dos pestañas del mismo contexto comparten sesión, y RN-RES-008 haría que la segunda sustituyera a la primera.
- `AxeBuilder` necesita una página creada desde un contexto. Con `browser.newPage()` falla ✅.
- **Los mismos E2E deben pasar contra .NET y contra Java.** Es la mejor prueba de que los dos cumplen el contrato.

### 7.3 Storybook

**No en el MVP.** Con una persona o un equipo pequeño cuesta más mantenerlo que lo que aporta, y las pruebas de componente ya cubren los estados. Tiene sentido cuando haya varias personas tocando `packages/ui`, o como escaparate del mapa de butacas en el portafolio.

---

## 8. Plan por sprints y salida a producción

### 8.1 Qué se puede hacer antes de tener el backend

| Sin backend, con mocks | Necesita el backend real |
|---|---|
| Monorepo, diseño, navegación, textos | Inicio de sesión (basta con Keycloak en compose) |
| Cartelera, detalle, tablas y formularios | Validaciones de solape y precios |
| Mapa de butacas, selección, contador, conflicto simulado | Carrera real entre dos usuarios |
| Todas las pantallas del pago | Webhook, pago tardío, reembolso |
| Avisos en vivo, con un `SeatMapChannel` falso | Los tres hubs |

El contrato ya está cerrado en 03 §4. Falta pasarlo a un archivo: se escribe a mano `docs/api/openapi.json` con las operaciones de 03 §4.12, módulo a módulo, y el documento que genera el backend lo sustituye en cuanto existe.

### 8.2 Sprints

Sprints de dos semanas a unas 35 horas. Son **estimaciones previas, sin datos de velocidad**: recalcula al terminar F2. Las fases F son propias del frontend, y las S, de 03.

**Cómo leer la última columna:** es el sprint de 03 §6.3 que tiene que haber **terminado** para trabajar contra la API real. Con mocks se puede empezar antes.

| Fase | Entrega | Horas | Contra la API real, al cerrar |
|---|---|---|---|
| **F0** Cimientos | Monorepo, lint, CI, cliente generado, tokens, inicio de sesión, estructura de `web` y `backoffice` | 35 | **S0.2** para entrar con Keycloak. **S0.3** para la primera lista real de películas. `GET /me` llega en S1 |
| **F1** Backoffice: catálogo | Películas con lista de comprobación de publicación, géneros, complejos y salas, menú según permisos | 50 | **S0.4** películas y géneros · **S1** permisos · **S2** complejos · **S3** salas |
| **F2** Editor de layout | Cuadrícula, pinceles por tipo, validación, versiones. Nace `packages/seat-map` | 35 | **S3** |
| **F3** Cartelera y programación | *Primera mitad:* catálogo público, próximos estrenos, parrilla y borradores. *Segunda:* publicar, conflictos y cartelera por cine y fecha con trasnoche | 60 | **S5** la primera · **S7** la segunda |
| **F4** Tarifas | Tipos de boleto, tarifario, reglas, simulador. "Precio desde" en la cartelera | 35 | **S6** · **S7** para el "precio desde" |
| **F5** Butacas | Mapa, bloqueo, contador, conflictos y consulta periódica; después, avisos en vivo. E2E 2 y 3 | 60 | **S9** · **S10** para los avisos |
| **F6** Compra | Boletos, datos, pasarela simulada, volver atrás, resultado (con aviso en vivo) y QR en pantalla; después, consulta de invitado y mis reservas. E2E 1, 4 y 5 | 52 | **S9** tipos de boleto · **S10** checkout · **S11** resultado y QR · **S13** consulta y mis reservas |
| **F7** Puerta | Prueba de cámara, escaneo, resultados, código manual, contador. E2E 6 | 35 | **S13**. La prueba de cámara no necesita API |
| **F8** Operación | Usuarios y auditoría; bloqueo de butacas; reservas; ocupación en vivo del complejo; cancelación por el cliente y por el cine; bandeja de reembolsos. E2E 7 | 51 | **S2** usuarios y auditoría · **S9** bloqueo de butacas · **S12** consulta de reservas y ocupación en vivo · **S14** cancelaciones · **S16** Finanzas |
| **F9** Salida | Accesibilidad manual, rendimiento, CSP, SEO, pasarela real | 40 | **S15** pasarela real · **S16** cierre |

- **F4 va entre las dos mitades de F3.** Publicar una función exige que tenga precio (RN-SHW-014), y por eso 03 pone Tarifas antes que la cartelera.
- La primera compra completa en pantalla es posible al cerrar **S11**, el 1 de agosto de 2027 según 03, si F5 y F6 van al día.

**Total: unas 453 horas**, alrededor de 26 semanas a 17,5 h/semana; hasta S14, el final previsto, unas 413. Si lo hace la misma persona que el backend, 03 §0 calcula el conjunto en unas 995 h hasta S14 y 1.100 h con la fase opcional: unas 57 y 63 semanas sin colchón.

**Orden si trabajas solo:** alterna. Cierra un sprint del backend y haz enseguida su pantalla. Las fechas de 03 no cuentan ese tiempo, así que todo lo posterior se desplaza. A cambio, los fallos del contrato aparecen cuando aún es barato corregirlos.

**Para llegar antes a una compra que enseñar:** carga complejos, layouts y tarifas con datos de ejemplo, y salta de F0 a F3 (solo la cartelera), F5 y F6. El backoffice va después. No recortes el mapa, el contador ni la pantalla de resultado: son el producto.

### 8.3 Cuándo está terminada una pantalla

- Usa el cliente generado, sin `fetch` a mano.
- Tiene estados de carga, vacío y error.
- Se maneja con teclado, y axe no encuentra infracciones.
- Funciona a 360 px de ancho.
- Muestra las horas en la zona del cine: 6:40 p. m. al público y 18:40 al personal.
- Cumple la lista visual de [11 §10](11-identidad-visual.md#10-en-el-código).
- Los textos están en los archivos de traducción.
- Tiene una prueba de componente del caso feliz y otra de un error.

### 8.4 Lista para producción

**Compra**
- [ ] Los 7 recorridos E2E en verde contra *staging*
- [ ] Compra real de importe mínimo, y su reembolso, con la pasarela definitiva
- [ ] Probado en iPhone y en Android de gama media, incluido el retorno desde la app del banco
- [ ] Doble clic, recarga y Atrás no generan un segundo cobro

**Seguridad**
- [ ] CSP activa, no solo en modo informe, con los dos ajustes de §6.5
- [ ] Recargar la página conserva la sesión, con la CSP activa
- [ ] CORS cerrado en producción (mismo origen) y URL de retorno de Keycloak exactos, sin comodines
- [ ] Decisión sobre BFF tomada y escrita en un ADR
- [ ] Sin mapas de código fuente públicos; se suben solo a Sentry

**Calidad**
- [ ] Compra completa con lector de pantalla
- [ ] Mapa de 500 butacas medido en un móvil real, con INP por debajo de 200 ms
- [ ] Objetivos de §6.4 cumplidos en `web`
- [ ] Páginas de error 404 y de mantenimiento

**Operación**
- [ ] `index.html` sin caché; archivos con *hash*, con caché de un año
- [ ] Pestañas abiertas durante un despliegue: si falla la carga de un paquete antiguo, se recarga la página una vez
- [ ] Alertas por tasa de error y por caída de `booking_confirmed`
- [ ] Vuelta atrás ensayada
- [ ] Teléfonos de puerta configurados, con código manual y plan en papel si cae la red

**Contenido y legal**
- [ ] Términos, privacidad y política de cancelación publicados y con versión
- [ ] Etiquetas Open Graph, `sitemap.xml` y datos estructurados `Movie` y `ScreeningEvent`
- [ ] Aviso de cookies, si se usa analítica que lo exija

### 8.5 Riesgos principales

| Riesgo | Señal | Respuesta |
|---|---|---|
| El contrato cambia a menudo | Muchos cambios en el código generado | 03 §4 es la referencia: se cambia allí primero. `oasdiff` en CI (06) |
| El mapa va lento en móviles | INP alto con 500 butacas | Medir en F5, no al final. Alternativa: dibujar por zonas |
| Leer QR falla en algún teléfono | Prueba inicial de F7 | Código manual desde el primer día; comprar un modelo concreto para el personal |
| El SEO acaba siendo necesario | Poco tráfico orgánico, enlaces sin vista previa | Decisión al terminar F6 (§2.2) |
| Tres apps son demasiado para una persona | F1 y F2 se alargan | Atajo con datos de ejemplo (§8.2) |

### 8.6 Por dónde empezar

1. Pasar a `docs/api/openapi.json` las operaciones de Movies y `GET /me`, con los `operationId` de 03 §4.12.
2. Llevar a 06 los dos ajustes de la CSP (§6.5).
3. Crear `frontend/` con `apps/backoffice`, `packages/api-client` y `packages/ui`.
4. Copiar la configuración verificada: orval (§2.3), versiones fijadas (§2.7) y el *mutator*.
5. Hacer la lista de películas de punta a punta, con su prueba y su paso por CI. Esa pantalla es la plantilla de las demás.
