# 05 · Frontend en React — Sistema de reservas de cine

> **Rol:** arquitectura frontend. **Fecha de las versiones:** 21-12-2026.
> **Fuentes de verdad:** `01-dominio-y-reglas-de-negocio.md` (reglas, códigos `RN-*` y `HU-*`) y `02-auditoria-tecnica-dotnet.md` (arquitectura, hitos H0–H7). Los nombres de rutas y campos siguen a `03-plan-implementacion-dotnet.md`, que al escribir esto llegaba hasta §4.4 (Pricing).
> **Decisiones ya cerradas en 02, que aquí no se reabren:** API bajo `/api/v1` con OpenAPI y ProblemDetails, Keycloak con PKCE, módulo **Bookings** y **checkout alojado** por la pasarela.

## Cómo leer este documento

| Marca | Significado |
|---|---|
| ✅ **Verificado** | Lo ejecuté en un proyecto de prueba fuera del repositorio. La lista completa está en §0.2. |
| 📦 | Versión leída en registry.npmjs.org el 21-12-2026. Que exista no significa que la haya probado. |
| 🔶 | Recomendación o conocimiento general, **sin probar aquí**. |
| 🔴 **G-xx** | Hueco que el backend tiene que resolver. Están reunidos en §5.8. |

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
- **El frontend no sabe si detrás hay .NET o Java.** Solo depende del OpenAPI y de un canal de tiempo real estándar. Por eso recomiendo **SSE en lugar de SignalR** (§3.6). Es la única diferencia con 02, y 04 llega a la misma conclusión.
- **Mapa de butacas:** botones HTML en una cuadrícula CSS, no Canvas. La selección es local, y las butacas se bloquean al pulsar "Continuar". El tiempo real solo informa: quien decide es el intento de bloqueo (RN-RES-028).
- **Pago:** la URL de retorno nunca se trata como éxito. La pantalla consulta la reserva hasta que llega a un estado final.
- **Se puede empezar antes que el backend**, con mocks generados desde un borrador del OpenAPI. Hay 10 huecos de contrato por resolver (§5.8); los más urgentes son G-07 y G-08, que bloquean H1; los más delicados, la identidad del invitado (G-01) y la geometría del mapa (G-04).

### 0.2 Qué ejecuté de verdad

Proyecto de prueba mínimo: dos pantallas, el mapa de butacas, el bloqueo con clave de idempotencia y un OpenAPI 3.1 de muestra con dos endpoints. No forma parte del repositorio.

| Comprobación | Resultado |
|---|---|
| `npm install` del stack de §2.1 | ✅ Sin conflictos, con ESLint 9 (con ESLint 10 falla, ver §2.7) |
| orval genera *hooks* de React Query tipados, mocks MSW y datos faker desde OpenAPI 3.1 | ✅ |
| `tsc --noEmit` con TypeScript 6.0.3 | ✅ Sin errores |
| El mismo proyecto con TypeScript 7.1.2 (compilador nativo) | ✅ Sin errores; 0,30 s frente a 2,06 s, en un proyecto muy pequeño |
| ESLint 9 con reglas con tipos, `jsx-a11y` y `react-hooks` | ✅ Sin errores |
| Vitest 5, Testing Library y MSW 3 | ✅ 10 pruebas en 3 archivos |
| `vite build` con división de código por ruta | ✅ Paquete principal 102 kB gzip; ruta de butacas 4,5 kB gzip |
| axe (reglas WCAG 2.0, 2.1 y 2.2 A/AA) en Chromium, sobre un mapa de 5 butacas | ✅ 0 infracciones |

**Sin verificar:** rendimiento con más de 400 butacas, lectores de pantalla reales, zoom táctil, conexiones SSE o SignalR, inicio de sesión contra Keycloak, checkout alojado, escaneo de QR y PWA, shadcn/ui, Storybook, el monorepo pnpm, los E2E de compra, y las alternativas Next.js, TanStack Start y React Router 8.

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

**Orden de construcción:** no hace falta crear las tres el primer día. Empieza por `backoffice` y `web` en H1. `door` se crea en H6.

### 1.3 Monorepo

```text
frontend/
├─ apps/
│  ├─ web/
│  ├─ backoffice/
│  └─ door/                 # se crea en H6
├─ packages/
│  ├─ api-client/           # salida de orval + mutator + mocks MSW
│  ├─ ui/                   # tokens y componentes shadcn/ui
│  ├─ seat-map/             # mapa, sincronización por versión, puerto de tiempo real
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

Para `web`, el SEO importa al salir a producción. **Punto de decisión: final de H5.**

1. **Si es un proyecto de aprendizaje o portafolio:** quédate en la SPA y genera las etiquetas Open Graph de `/peliculas/{slug}` en el servidor o en el *edge*.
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

En la prueba, `input` apuntaba a un `openapi.yaml` local. La ruta de arriba supone que se adopta la carpeta `docs/api/` de 06.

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

export const http = async <T>(url: string, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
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

Faltan dos cabeceras, que no probé: `X-Booking-Token` para las reservas de invitado (03 §3.1) e `If-Match` en las ediciones del backoffice (03 §3.2). Esta última tiene un problema: como la configuración devuelve solo el cuerpo, **el `ETag` se pierde** 🔴 G-08.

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
export const formatShowtime = (utc: string, timeZone: string, locale = 'es-CO') =>
  new Intl.DateTimeFormat(locale, {
    timeZone, weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit',
  }).format(new Date(utc));
```

Dos trampas, comprobadas en Node ✅:

- `new Date('2026-12-21')` se interpreta en UTC. En Bogotá da el **20 de diciembre a las 19:00**. `businessDate` se trata siempre como texto `YYYY-MM-DD`, nunca como `Date`.
- Una función del sábado 26 a las 00:30 pertenece a la cartelera del **viernes 25** (RN-SHW-011). Hay que mostrar la fecha real y la etiqueta "Trasnoche", o el cliente llegará un día antes.

**Dinero:** la API envía `{ amount, currency }` y el frontend **solo formatea**. No calcula totales ni impuestos (RN-PAY-001). `Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' })` produce `$ 28.000` ✅.

### 2.6 Autenticación

- **Authorization Code con PKCE.** Un cliente público de Keycloak por app: `cinema-web`, `cinema-backoffice` y `cinema-door`.
- **Tokens en memoria**, con `InMemoryWebStorage` de `oidc-client-ts`. Nunca en `localStorage`. Al recargar, la sesión se recupera con el SSO de Keycloak 🔶. Eso exige que Keycloak esté en el mismo dominio registrable (`auth.ejemplo.com` y `www.ejemplo.com`), porque los navegadores bloquean cookies de terceros.
- **Antes de producción**, valora un **BFF** con cookies `HttpOnly` para `backoffice`, como ya apunta 02.
- **Permisos:** salen de `GET /me`, no de leer el token. Ocultar un botón es comodidad; quien protege es la API.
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

El snapshot de 02 §9.5 solo trae `seatId` y `status`. **Para el MVP propongo que `GET /seat-map` devuelva las dos partes juntas** 🔴 G-04. Es una sola petición, y es lo que probé ✅. Si el peso molesta más adelante, el layout se separa a `/seat-layouts/{layoutVersionId}`.

```ts
type SeatMapSnapshot = {
  showtimeId: string;
  layoutVersionId: string;
  version: number;       // sube de uno en uno con cada cambio de disponibilidad
  columns: number;
  rows: number;
  seats: {
    seatId: string;
    label: string;       // "F12"
    rowLabel: string;    // "F"
    number: number;      // 12
    gridX: number;       // posición en la cuadrícula; un pasillo es una columna sin butacas
    gridY: number;
    seatType: 'Standard' | 'Preferred' | 'Vip' | 'LoveSeat' | 'WheelchairSpace' | 'Companion' | 'Motion';
    status: 'Available' | 'Held' | 'Sold' | 'Blocked';
    pairedSeatId?: string | null;
  }[];
};
```

`gridX` y `gridY` no se deducen de la fila y el número: hay pasillos, filas incompletas y salas numeradas de derecha a izquierda. Los nombres son los de 03 §4.2; mi prototipo usó `x`, `y` y `type`.

### 3.2 Cómo se dibuja

| Técnica | Accesibilidad | 400–500 butacas | Zoom | Veredicto |
|---|---|---|---|---|
| **HTML + CSS Grid, un `<button>` por butaca** | Nativa: foco, teclado, nombre | Suficiente en teoría 🔶 | Cambiando el tamaño de celda | ✅ |
| SVG | Hay que añadir roles, foco y teclado a mano | Similar | Muy cómodo | Solo para la pantalla y adornos |
| Canvas (`react-konva` 📦 19.3.2) | **Ninguna**: exige una versión paralela en HTML | Excelente | Excelente | Solo para estadios con miles de asientos |

**Zoom en el móvil:** una sala de 20 columnas a 32 px mide unos 700 px, el doble que un teléfono.

- **MVP:** contenedor con desplazamiento nativo y botones `−` y `+` que cambian el tamaño de celda con una variable CSS. No necesita librería, funciona con teclado y no interfiere con el gesto de página.
- **Después**, si las pruebas con usuarios lo piden: pellizco con `react-zoom-pan-pinch` 📦 4.4.0. Los botones se conservan, porque WCAG 2.5.1 exige una alternativa al gesto.
- El objetivo táctil mínimo es de 24 × 24 px (WCAG 2.5.8). No permitas alejar por debajo de ese tamaño y seguir seleccionando.

**Rendimiento:** cada butaca es un componente con `memo`, así que un cambio repinta una butaca y no 400. Solo funciona si `onToggle` es estable (`useCallback`). **Mide en H4 con una sala de 500 en un Android de gama media**; el objetivo es INP por debajo de 200 ms.

### 3.3 Estados visibles

| En datos | Condición | Lo que ve el cliente | ¿Se puede pulsar? |
|---|---|---|---|
| `Available` | — | Libre, con el color de su tipo | Sí |
| `Available` | En mi selección | **Seleccionada** | Sí, para quitarla |
| `Held` | De mi reserva actual | **Tuya** | Sí |
| `Held` | De otro | Ocupada | No |
| `Sold` | — | Ocupada | No |
| `Blocked` | — | No disponible | No |

- HU-03 pide mostrar `Held` y `Sold` igual. Distinguirlos hace que la gente se quede esperando a que venza un bloqueo ajeno.
- **Nunca solo con color** (WCAG 1.4.1): la seleccionada lleva una marca, la ocupada un aspa, y la silla de ruedas su icono.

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
| RN-RES-012 silla de ruedas | Al elegirla se abre un diálogo con la casilla de declaración. La butaca de acompañante solo se ofrece junto a su espacio | MVP |
| RN-RES-015 un tipo de boleto por butaca | Paso "Boletos": un selector por butaca, con `ADULT` por defecto | MVP |
| RN-RES-016 clasificación restringida | Casilla obligatoria antes de pagar | MVP |
| RN-RES-017 menor con adulto | Si hay `CHILD` sin `ADULT` ni `SENIOR`, se avisa en el paso "Boletos" | MVP |
| RN-PRC-009 tipo no elegible | El servidor solo devuelve los tipos aplicables a esa función | MVP |
| RN-RES-010 butaca huérfana | Se marca la butaca que quedaría aislada y se propone otra. Se activa con `preventOrphanSeats` | F2 |
| RN-RES-014 butaca doble | Pulsar una mitad selecciona las dos | F2 |

### 3.6 Tiempo real

**Recomiendo SSE en lugar de SignalR.** Es una discrepancia con 02 §9.5 y con el ADR-018 de 03, que hay que resolver **antes de H4** 🔴 G-05. 04 recomienda SSE para la estrategia de dos backends.

| Criterio | SignalR | **SSE** |
|---|---|---|
| ¿Sirve igual contra .NET, Spring y Quarkus? | No. No hay servidor oficial para Java | **Sí**, es un estándar del navegador |
| Dirección | Doble | Solo del servidor al cliente, que es lo que hace falta |
| Peso en el cliente | Una librería | Ninguno: `EventSource` es nativo |
| Reconexión | Incluida | Incluida |
| Pegas | Protocolo propio | No envía cabecera `Authorization` (el mapa es público, no afecta). Con HTTP/1.1, unas 6 conexiones por dominio: hace falta **HTTP/2** |

En cualquier caso, el canal queda detrás de una interfaz, y cambiarlo no toca las pantallas. Este código compila y pasa el lint ✅, pero **no lo he conectado a un servidor**:

```ts
// packages/seat-map/src/channel.ts
export type SeatMapChannel = {
  subscribe: (
    showtimeId: string,
    handlers: { onOpen: () => void; onDelta: (delta: SeatsChanged) => void },
  ) => () => void;
};

export const createSseChannel = (baseUrl: string): SeatMapChannel => ({
  subscribe(showtimeId, { onOpen, onDelta }) {
    const source = new EventSource(`${baseUrl}/api/v1/showtimes/${showtimeId}/seat-events`);
    source.onopen = onOpen; // también salta en cada reconexión automática
    source.addEventListener('seats-changed', (e: MessageEvent<string>) => {
      onDelta(JSON.parse(e.data) as SeatsChanged);
    });
    return () => source.close();
  },
});
```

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
// packages/seat-map/src/useLiveSeatMap.ts  (compila; no probado con servidor)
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

- **Sin tiempo real, la compra funciona igual.** Si el canal cae, se consulta el mapa cada 15 segundos y al volver a la pestaña.
- El mapa puede entregarse en H4 solo con consulta periódica, y añadir SSE después sin rehacer nada. Coincide con 03, que marca el *polling* como imprescindible y el tiempo real como deseable.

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
    API-->>A: 201 Held, holdExpiresAtUtc
    API-->>B: seats-changed v42 (F11 y F12 ocupadas)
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
5. **El bloqueo propio también genera un aviso.** Antes de quitar una butaca hay que comprobar que no pertenezca a la reserva actual, o el usuario verá desaparecer las suyas.

### 3.8 Contador del bloqueo

- Parte de `holdExpiresAtUtc`, que calcula el servidor. Nunca de "8 minutos desde que pulsé".
- **El reloj del usuario puede estar mal.** Se corrige con la hora del servidor 🔴 G-06:

```ts
// Al recibir la reserva
const offsetMs = Date.parse(booking.serverTimeUtc) - Date.now();
// En cada tic
const remainingMs = Date.parse(booking.holdExpiresAtUtc) - (Date.now() + offsetMs);
```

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
| `/peliculas/$slug` | Detalle y funciones |
| `/funciones/$showtimeId/butacas` | Mapa |
| `/reservas/$bookingId/boletos` | Tipos de boleto |
| `/reservas/$bookingId/pago` | Datos y pago |
| `/reservas/$bookingId/resultado` | Retorno de la pasarela y confirmación |
| `/reservas/$bookingId` | Boletos y cancelación |
| `/mis-reservas` | Historial, con sesión |
| `/buscar-reserva` | Código y correo, para invitados |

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
│ │      │ 2D Doblada  desde $18.000│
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
│ F11 VIP   [Adulto       ▾] 28.000│
│ F12 VIP   [Niño (≤ 11)  ▾] 22.000│
│ Cargo por servicio (2)      4.000│
│ Total                     $54.000│
│ Impuestos incluidos              │
├──────────────────────────────────┤
│ Correo   [____________________]  │
│ Nombre   [____________________]  │
│ ☐ Acepto los términos            │
│ ☐ Entiendo que se pedirá documento│
│ [       Pagar $54.000          ] │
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

En el MVP basta con una tabla por sala y un formulario. La línea de tiempo es de solo lectura; **arrastrar funciones queda para F2**, porque el solape lo decide el servidor y el arrastre exige una alternativa accesible.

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

Se guarda el layout completo, no celda a celda. Un layout publicado no se edita: se crea una versión nueva a partir de él.

### 4.3 Vacío, carga y error

| Pantalla | Cargando | Vacío | Error |
|---|---|---|---|
| Cartelera | Esqueleto con el tamaño real, para no mover la página | "No hay funciones el lunes. La próxima es el martes 29", con enlace | Última cartelera en caché y aviso |
| Mapa | Esqueleto de sala | Función agotada: otras horas de la misma película | "Reintentar"; si `Showtime.SalesClosed`, explicar y volver |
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
      const booking = await mutation.mutateAsync({
        data: { showtimeId, seatIds: sorted, accessibilityDeclared },
        headers: { 'Idempotency-Key': intent.current.key },
      });
      intent.current = null;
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
| Botón Atrás desde la pasarela | La página puede venir de la caché del navegador. Al volver (evento `pageshow`) se consulta la reserva y se ofrece continuar el pago abierto |
| Recarga en la pantalla de resultado | Solo consulta `GET /bookings/{id}`; no crea nada |
| Pago rechazado | La reserva vuelve a `Held`. Reintentar es otra intención, con clave nueva y hasta 3 intentos (RN-RES-020) |
| El banco abre otro navegador en el móvil | No hay `sessionStorage`, y con ella falta el token de invitado. El `bookingId` va en la URL de retorno y se ofrece buscar por código y correo |

**Pantalla de resultado:** consulta la reserva cada 1, 2, 3 y 5 segundos, y luego cada 5 hasta los 60. Se detiene en `Confirmed`, `ConfirmationFailed`, `Expired` o al volver a `Held`. Los parámetros que añada la pasarela, como `?status=approved`, **se ignoran** (RN-PAY-005).

---

## 5. Contrato que el frontend necesita

Lista guiada por el consumidor: qué necesita cada pantalla, no qué ofrece la base de datos. Debe cumplirla cualquiera de los dos backends.

**Cómo leer las tablas**

- Todas las rutas van bajo `/api/v1`.
- **Columna "03":** ✓ = 03 ya define la misma ruta. ✓+ = existe, pero la pantalla necesita algo más, indicado en negrita. ＋ = no aparece en 03 hasta §4.4; Bookings, Payments, Users y el check-in aún no estaban escritos.
- **Acceso:** `A` anónimo · `T` titular (sesión o `X-Booking-Token`) · `S` con sesión · `P` personal con permiso.
- 🔑 = exige `Idempotency-Key`. `If-Match` = control de concurrencia (03 §3.2).
- Los códigos con asterisco (`*`) son propuestas mías; el resto viene de 01, 02 o 03.

### 5.1 Tipos compartidos

```ts
type Money = { amount: number; currency: string };                     // 03 §3.2
type Page<T> = { items: T[]; page: number; pageSize: number; totalCount: number };

type Booking = {
  id: string;
  bookingCode: string | null;                                          // null hasta confirmar
  status: 'Held' | 'PaymentPending' | 'Confirmed' | 'Expired' | 'Abandoned'
        | 'ConfirmationFailed' | 'CancellationRequested' | 'Refunded' | 'RefundFailed';
  serverTimeUtc: string;                                               // G-06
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
             qrToken: string }[];                                      // vacío hasta confirmar
  cancellation: { allowed: boolean; deadlineUtc: string | null; reasonCode: string | null;
                  refundAmount: Money | null };
};
```

Todas las pantallas de compra trabajan con este único `Booking`. Así, cualquier respuesta actualiza la misma entrada de caché y no hay que recomponer datos en el cliente.

- `cancellation` lo decide el servidor. La interfaz no debe calcular plazos ni importes de reembolso.
- `eligibleTicketTypes` evita una petición por butaca y aplica RN-PRC-009 en el servidor.

### 5.2 Catálogo y cartelera (`web`, H1–H3)

| Método | Ruta | Acceso | Forma de datos | 03 |
|---|---|---|---|---|
| GET | `/cinemas?city=` | A | → `[{ id, code, name, city, address, timeZoneId }]` + **`currency`** | ✓+ |
| GET | `/cinemas/{cinemaId}` | A | → detalle con horario y salas | ✓ |
| GET | `/cinemas/{cinemaId}/showtimes?date=` | A | → `{ businessDate, timeZoneId, movies: [{ movie, showtimes: [{ id, startsAtLocal, startsAtUtc, auditorium, format, version, fromPrice, onSale, soldOut }] }] }` + **`nextBusinessDateWithShowtimes`**, para el estado vacío | ✓+ |
| GET | `/movies?search=&genreId=&page=&pageSize=` | A | → `Page<{ id, localTitle, originalTitle, posterUrl, runtimeMinutes, classification, genres }>` + **`slug`** | ✓+ |
| GET | `/movies/coming-soon?page=&pageSize=` | A | → igual, con `localReleaseDate` | ✓ |
| GET | `/movies/{movieId}` | A | → ficha con sinopsis, tráiler, reparto y **`slug`** | ✓+ |
| GET | `/movies/{movieId}/showtimes?cinemaId=&from=&to=` | A | → `[{ businessDate, cinema, showtimes }]` | ✓ |
| GET | `/genres` | A | → `[{ id, name }]` | ✓ |
| GET | `/showtimes/{showtimeId}` | A | → película, clasificación, complejo, sala, horarios, versión, `salesStatus` | ✓ |
| GET | `/config/public` | A | → `{ maxTicketsPerBooking, preventOrphanSeats, guestPhoneRequired, termsVersion, termsUrl, defaultLocale, nowShowingHorizonDays }` 🔴 G-09 | ＋ |

"Trasnoche" no necesita un campo propio: se deduce si la fecha de `startsAtLocal` es distinta de `businessDate`.

Si prefieres no añadir `slug`, la URL puede ser `/peliculas/{id}/{titulo-en-minusculas}`: el servidor usa el `id` y el texto es decorativo.

### 5.3 Compra (`web`, H4–H7)

| Método | Ruta | Acceso | Petición → respuesta | Errores que la interfaz trata | 03 |
|---|---|---|---|---|---|
| GET | `/showtimes/{showtimeId}/seat-map` | A | → `{ showtimeId, layoutVersionId, version, columns, rows, seats: [{ seatId, label, rowLabel, number, gridX, gridY, seatType, status, pairedSeatId? }] }` + `ETag` 🔴 G-04 | `409 Showtime.SalesClosed` | ＋ |
| GET | `/showtimes/{showtimeId}/seat-events` | A | `text/event-stream`: evento `seats-changed` con `{ showtimeId, version, changes: [{ seatId, status }] }` y un comentario cada 15–30 s para mantener la conexión 🔴 G-05 | — | ＋ |
| POST 🔑 | `/bookings` | A | `{ showtimeId, seatIds[], accessibilityDeclared? }` → `201 Booking` + **`bookingToken`** si es invitado 🔴 G-01, G-02 | `409 Booking.Seat.AlreadyTaken` (con `takenSeatIds`), `409 Showtime.SalesClosed`, `422 Booking.TooManySeats`, `422 Booking.Seat.AccessibleRequiresDeclaration`, `429` | ＋ |
| GET | `/bookings/{bookingId}` | T | → `Booking`. Es la consulta de la pantalla de resultado | `404` | ＋ |
| PUT | `/bookings/{bookingId}/ticket-types` | T | `{ lines: [{ seatId, ticketTypeCode }] }` → **`200 Booking`**, no `204`: la pantalla necesita el precio nuevo | `422 Pricing.TicketType.NotEligibleForClassification`, `422 Booking.MinorRequiresAdult`*, `409 Booking.HoldExpired`* | ＋ |
| DELETE | `/bookings/{bookingId}` | T | Abandonar y liberar butacas → `204` | `409 Booking.InvalidState`* | ＋ |
| POST 🔑 | `/bookings/{bookingId}/checkout` | T | `{ customer: { email, fullName, phone? }, termsAccepted, termsVersion, ageNoticeAccepted? }` → `200 { redirectUrl, booking }`. **Sin importe** (RN-PAY-001) 🔴 G-10 | `409 Booking.HoldExpired`*, `422 Booking.AgeNoticeRequired`*, `422 Booking.PaymentAttemptsExhausted`*, `503` | ＋ |
| POST 🔑 | `/bookings/{bookingId}/cancel` | T | → `202 Booking` | `422 Booking.Cancellation.DeadlinePassed`, `422 Booking.Cancellation.TicketsUsed` | ＋ |
| POST | `/bookings/lookup` | A | `{ bookingCode, email }` → `200 { booking, bookingToken }`; el token es **solo de lectura** | `404` igual si falla el código o el correo; `429` | ＋ |
| POST | `/bookings/{bookingId}/cancellation-link` | T | Envía al correo el enlace firmado (RN-USR-003) → `202` | `429` | ＋ |

- El `lookup` va por **POST** para que el correo no quede en URL, historial ni registros. Necesita límite de peticiones: el código tiene 8 caracteres.
- Para **cancelar**, el invitado usa el token que llega en ese enlace. El de la compra y el del `lookup` no bastan (RN-USR-003).
- **Sugerencia:** publicar un único estado `Taken` en lugar de `Held` y `Sold`. La interfaz los muestra igual (HU-03), y así nadie puede vigilar cuándo vence un bloqueo ajeno ni medir las ventas de un competidor.
- El checkout alojado de pruebas (`FakePaymentGateway`) debe ser una **página real** que redirige de vuelta, con botones "aprobar", "rechazar" y "no responder". Sin ella no se pueden escribir los E2E de pago.

### 5.4 Cuenta (`web` y `backoffice`, H1)

| Método | Ruta | Acceso | Forma de datos | 03 |
|---|---|---|---|---|
| GET | `/me` | S | → `{ userId, fullName, email, permissions: string[], scope: { isGlobal, cinemaIds[] } }` | ＋ |
| GET | `/me/bookings?status=&page=&pageSize=` | S | → `Page<{ id, bookingCode, status, movieTitle, posterUrl, cinemaName, startsAtUtc, timeZoneId, seatLabels[], total }>` | ＋ |

El registro, la contraseña y la verificación del correo ocurren en las páginas de Keycloak. No hacen falta endpoints ni formularios propios, solo un tema visual.

### 5.5 Puerta (`door`, H6)

| Método | Ruta | Acceso | Forma de datos | 03 |
|---|---|---|---|---|
| POST 🔑 | `/check-ins` | P `bookings.checkin` | `{ token, gate, deviceId }` → **`200`** `{ result, seatLabel?, auditoriumName?, movieTitle?, startsAtLocal?, notices: string[], firstUse?: { atUtc, gate } }` 🔴 G-03 | ＋ |
| POST 🔑 | `/check-ins/manual` | P | `{ bookingCode, seatLabel, gate, deviceId }` → igual. Para pantallas rotas | ＋ |
| GET | `/check-ins/showtimes?cinemaId=&date=` | P | → `[{ showtimeId, movieTitle, auditoriumName, startsAtLocal, sold, checkedIn }]` | ＋ |

`result` es uno de `Valid`, `AlreadyUsed`, `OutsideWindow`, `OtherCinema`, `Voided` o `NotFound`.

- **`200` incluso si se rechaza la entrada:** la petición funcionó y quedó registrada (RN-TKT-008). Así un error HTTP significa solo "no se pudo comprobar", y la pantalla nunca confunde un fallo de red con un boleto falso.
- El token viaja en el cuerpo, nunca en la URL.

### 5.6 Backoffice

03 ya define casi todo lo necesario. Aquí constan las rutas que usará cada pantalla y lo que falta.

| Método | Ruta (`/admin/...`) | Forma de datos, resumida | Hito | 03 |
|---|---|---|---|---|
| GET · POST | `/movies` | Lista paginada con `status` y `missingToPublish[]` · alta → `201` | H1 | ✓ |
| GET · PUT `If-Match` · DELETE | `/movies/{movieId}` | Detalle · edición → `204` · solo borradores | H1 | ✓ |
| PUT | `/movies/{movieId}/genres` · `/cast` · `/runtime` | Reemplazan la lista o la duración → `204` | H1 | ✓ |
| POST | `/movies/{movieId}/publish` · `/archive` · `/restore` | → `204`; `422 Movie.Publish.Incomplete` con `missingFields[]` | H1 | ✓ |
| GET · POST · PUT | `/genres`, `/genres/{genreId}`, `/activate`, `/deactivate` | `{ name }` | H1 | ✓ |
| GET | `/classifications` | Catálogo del sistema configurado | H1 | ✓ |
| GET · POST | `/cinemas` | Lista según el alcance · alta | H1 | ✓ |
| GET · PUT `If-Match` | `/cinemas/{cinemaId}`, `/operating-hours` | Datos, parámetros y horario | H1 | ✓ |
| GET · POST | `/cinemas/{cinemaId}/auditoriums` | Salas con capacidad y estado | H1 | ✓ |
| POST · DELETE | `/auditoriums/{auditoriumId}/maintenance` | → `{ id, conflictingShowtimes[] }` | H1 | ✓ |
| POST | `/auditoriums/{auditoriumId}/layouts` | Desde cero o copia → `201` borrador | H1 | ✓ |
| GET · PUT `If-Match` | `/layouts/{layoutId}`, `/layouts/{layoutId}/seats` | Butacas con `gridX`, `gridY`, `seatType`, `pairedSeatId?`. Errores **con `seatIds[]`**, para marcarlos en el editor | H1 | ✓+ |
| POST | `/layouts/{layoutId}/publish` | → `204`; `422 SeatLayout.WheelchairWithoutCompanion` | H1 | ✓ |
| GET | `/cinemas/{cinemaId}/schedule?from=&to=` | Parrilla por sala con limpieza y mantenimientos | H2 | ✓ |
| POST · GET · PUT · DELETE | `/showtimes`, `/showtimes/{showtimeId}` | Alta y edición; `409 Showtime.Overlap` con `conflictingShowtimeId` | H2 | ✓ |
| POST | `/showtimes/{showtimeId}/publish` · `/cancel` | Cancelar: `{ reason, notes? }` → `202` | H2, H7 | ✓ |
| GET | `/showtimes/{showtimeId}/cancellation-impact` | → `{ bookings, tickets, refundTotal }`. Para la confirmación: "Se reembolsarán 84 boletos, $2.310.000" | H7 | ＋ |
| GET | `/showtimes/conflicts?cinemaId=` | Funciones que revisar | H2 | ✓ |
| GET · PUT | `/ticket-types`, `/cinemas/{cinemaId}/day-parts`, `/cinemas/{cinemaId}/fee-policy` | Configuración de tarifas | H3 | ✓ |
| GET · POST · PUT · DELETE | `/cinemas/{cinemaId}/price-lists`, `/price-lists/{priceListId}` | Tarifario con reglas; publicar aparte | H3 | ✓ |
| POST | `/pricing/simulate` | Cotización con la regla aplicada en cada paso | H3 | ✓ |
| POST · DELETE | `/showtimes/{showtimeId}/seat-blocks` | `{ seatIds[], reason }` | H4 | ＋ |
| GET | `/bookings?search=&showtimeId=&status=&page=` | Busca por código o correo → página | H5 | ＋ |
| GET | `/bookings/{bookingId}` | `Booking` + `timeline[]` y `payments[]` | H5 | ＋ |
| POST 🔑 | `/bookings/{bookingId}/refunds` | `{ reason }` → `202` | H7 | ＋ |
| GET | `/refunds?status=RefundFailed&page=` | Cola de reembolsos que atender a mano | H7 | ＋ |
| GET · PUT | `/users?search=`, `/users/{userId}/roles` | `{ roles[], cinemaIds[] }` | H1 | ＋ |
| GET | `/audit-log?entity=&entityId=&page=` | `{ occurredAt, actorName, action, before, after }` | H2 | ＋ |

### 5.7 Requisitos generales

1. **Todos los códigos de respuesta declarados en OpenAPI**, también los errores. Lo que no se declara, orval no lo tipa.
2. **`operationId` estable y legible** (`holdSeats`, `getSeatMap`). De ahí sale el nombre de cada *hook*: si cambia, se rompe el código del frontend. Los dos backends deben usar los mismos.
3. **Enumeraciones como texto**, con sus valores en el esquema.
4. **`required` y `nullable` correctos.** Un esquema con todo opcional llena la interfaz de comprobaciones inútiles.
5. **CORS** con orígenes explícitos, y estas cabeceras 🔴 G-07:

```text
Access-Control-Allow-Headers:  Authorization, Content-Type, Idempotency-Key, If-Match, X-Booking-Token
Access-Control-Expose-Headers: ETag, Location, Retry-After
```

6. `Cache-Control: no-cache` junto al `ETag` en el mapa. El navegador revalida solo y no hay que programar nada en el cliente.

### 5.8 Huecos por resolver con el backend

| # | Hueco | Por qué importa | Propuesta | Antes de |
|---|---|---|---|---|
| **G-01** | **Identidad del invitado.** 03 define `X-Booking-Token`, pero en el primer `POST /bookings` el invitado aún no tiene ninguno | Sin ella no se puede aplicar "una reserva `Held` por función" (RN-RES-008) a invitados | La respuesta incluye `bookingToken`. En el siguiente `POST /bookings`, el cliente lo envía y el servidor sustituye esa reserva. Se guarda en `sessionStorage`, porque hay que recuperarlo al volver de la pasarela | H4 |
| **G-02** | **Sustituir un bloqueo propio.** El cliente tiene F11 y F12, vuelve atrás y pide F11, F12 y F13 | Si el servidor trata sus propias butacas como ocupadas, responde `409` contra sí mismo | Liberar y adquirir en la misma transacción. Si la nueva selección falla, **se conserva la anterior** | H4 |
| **G-03** | **Check-in sin idempotencia.** RN-RES-029 no lo incluye | Si se pierde la respuesta y la app reintenta, un boleto válido aparece como "YA UTILIZADO" y se niega la entrada a alguien que pagó | `Idempotency-Key` por escaneo: el reintento repite "VÁLIDO" | H6 |
| **G-04** | **Geometría del mapa.** El snapshot de 02 solo trae `seatId` y `status` | No se puede dibujar la sala | Respuesta combinada (§3.1) | H4 |
| **G-05** | **SignalR o SSE** | SignalR ata el frontend a .NET | SSE en los dos backends, y consulta periódica como base | H4 |
| **G-06** | **Hora del servidor** | Un reloj de cliente desajustado muestra un contador falso | `serverTimeUtc` en `Booking` | H4 |
| **G-07** | **Cabeceras CORS** | Sin permitirlas, el navegador bloquea la petición; sin exponerlas, el código no puede leer `ETag` ni `Retry-After` | Lista de §5.7 | H1 |
| **G-08** | **`ETag` en el backoffice** | El cliente generado devuelve solo el cuerpo, y `PUT` exige `If-Match` | Repetir la versión en el cuerpo (`version`) y aceptar `If-Match: "{version}"` | H1 |
| **G-09** | **Parámetros públicos** | El máximo de boletos o la versión de los términos acabarían copiados en el código | `GET /config/public` | H4 |
| **G-10** | **URL de retorno del pago** | Si la envía el navegador, permite redirigir a sitios ajenos | La construye el servidor a partir de su configuración: `{webBaseUrl}/reservas/{bookingId}/resultado` | H5 |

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

Tokens en CSS, con el formato de Tailwind 4 🔶:

```css
@import "tailwindcss";

@theme {
  --color-brand: oklch(0.45 0.18 265);
  --color-seat-available: oklch(0.97 0.01 265);
  --color-seat-selected: oklch(0.42 0.17 265);
  --color-seat-taken: oklch(0.72 0.01 265);
  --color-seat-vip: oklch(0.80 0.13 85);
  --size-seat: 2rem;
}
```

- Componentes de shadcn/ui para el MVP: `button`, `input`, `select`, `dialog`, `form`, `table`, `tabs`, `sonner`, `skeleton` y `badge`. No instales el catálogo entero.
- Los colores son de ejemplo. Comprueba el contraste con axe al fijar los definitivos.
- Modo oscuro: después del MVP en `web`. En `door` conviene **desde el principio**, porque se usa en vestíbulos con poca luz.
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
| Robo de tokens | OIDC en memoria. `bookingToken` en `sessionStorage`: es un riesgo aceptado, porque solo da acceso a una reserva y caduca. BFF para el backoffice antes de producción |
| CSP | Ver abajo. Primero en modo `Report-Only` |
| Suplantación de clics | `frame-ancestors 'none'` |
| Manipular el precio | El importe nunca sale del navegador (RN-PAY-001) |
| Retorno de pago falso | La URL no confirma nada (§4.4) |
| Fuga del QR | Se dibuja en el navegador (`qrcode.react` 📦). Nunca con un servicio externo, ni en registros o analítica |
| Dependencias | Lockfile, `pnpm audit` en CI y actualizaciones agrupadas con Dependabot |
| Secretos | Todo lo que empieza por `VITE_` **acaba en el navegador**. Ahí no va ningún secreto |

Punto de partida para `web`, sin probar 🔶:

```text
default-src 'self';
script-src 'self';
style-src 'self';
img-src 'self' https://cdn.ejemplo.com data:;
connect-src 'self' https://api.ejemplo.com https://auth.ejemplo.com;
frame-src https://auth.ejemplo.com;
frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'
```

`frame-src` incluye tráileres si se incrustan, por ejemplo `https://www.youtube-nocookie.com`. Algunos componentes insertan estilos y pueden exigir ajustar `style-src`. En `door`, el lector de QR puede necesitar `'wasm-unsafe-eval'`.

### 6.6 App de puerta

- **PWA instalable** con `vite-plugin-pwa` 📦 2.0.0. En el MVP solo cachea la interfaz; **valida siempre en línea** (sin conexión es F3, RN-TKT-012).
- **Lectura del QR:** la API nativa `BarcodeDetector` no está en todos los navegadores, en particular en iOS 🔶. `barcode-detector` 📦 3.2.6 ofrece la misma API sobre WebAssembly. Sirve el archivo `.wasm` desde tu dominio, no desde una CDN ajena.
- La cámara exige HTTPS. Para probar en un móvil hace falta un túnel o el entorno de *staging*.
- Ignorar el mismo código durante unos 3 segundos: la cámara lee varias veces por segundo.
- Pantalla siempre encendida con la API *Wake Lock*, y linterna si el dispositivo lo permite.
- **Haz una prueba de un día con un teléfono real al empezar H6**, antes de diseñar el resto. Es el mayor riesgo técnico de esta app.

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

| # | Recorrido | Hito |
|---|---|---|
| 1 | Compra feliz como invitado: cartelera → butacas → pago aprobado → QR en pantalla | H6 |
| 2 | **Carrera:** dos contextos de navegador piden la misma butaca. Uno sigue; el otro ve el aviso y conserva el resto | H4 |
| 3 | **Vencimiento** del bloqueo: mensaje, vuelta al mapa y butacas libres para otro | H4 |
| 4 | Pago rechazado, y reintento aprobado | H5 |
| 5 | Recarga y botón Atrás en la pantalla de resultado: un solo cobro | H5 |
| 6 | Doble escaneo en puerta: válido y luego "ya utilizado" | H6 |
| 7 | El gerente cancela una función con ventas: la reserva pasa a reembolso | H7 |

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

La condición es **acordar primero un borrador del OpenAPI**. Se escribe a mano en `docs/api/openapi.json` a partir de §5, y el documento que genera el backend lo sustituye módulo a módulo.

### 8.2 Sprints

Sprints de dos semanas a unas 35 horas. Son **estimaciones previas, sin datos de velocidad**: recalcula al terminar F2. La numeración F es propia del frontend.

| Sprint | Entrega | Horas | Requiere |
|---|---|---|---|
| **F0** Cimientos | Monorepo, lint, CI, cliente generado desde el borrador, tokens, inicio de sesión con Keycloak, estructura de `web` y `backoffice` | 35 | Borrador de OpenAPI, Keycloak |
| **F1** Backoffice: catálogo | Películas con lista de comprobación de publicación, géneros, complejos y salas, permisos desde `/me` | 50 | H1 |
| **F2** Editor de layout | Cuadrícula, pinceles por tipo, validación, versiones. Nace `packages/seat-map` | 35 | H1 |
| **F3** Cartelera y programación | Cartelera por cine y fecha con trasnoche, detalle, próximos estrenos. Parrilla y formulario de funciones | 60 | H2 |
| **F4** Tarifas | Tarifario, reglas, simulador. "Precio desde" en la cartelera | 35 | H3 |
| **F5** Butacas | Mapa, bloqueo, contador, conflictos, consulta periódica y después SSE. E2E 2 y 3 | 60 | H4 |
| **F6** Compra | Boletos, datos, pasarela simulada, resultado, QR en pantalla, consulta de invitado. E2E 1, 4 y 5 | 50 | H5, H6 |
| **F7** Puerta | Prueba de cámara, escaneo, resultados, código manual, contador. E2E 6 | 35 | H6 |
| **F8** Operación | Cancelación por el cliente y por el cine, reembolsos, reservas, usuarios, auditoría. E2E 7 | 45 | H7 |
| **F9** Salida | Accesibilidad manual, rendimiento, CSP, SEO, pasarela real | 40 | H7 |

**Total: unas 445 horas**, alrededor de 25 semanas a 17,5 h/semana. Si lo hace la misma persona que el backend, **se suman** a los plazos de 03.

**Orden si trabajas solo:** alterna. Termina un hito del backend y haz enseguida su pantalla. Descubrirás los fallos del contrato cuando aún es barato corregirlos.

**Para llegar antes a una compra que enseñar:** carga complejos, layouts y tarifas con datos de ejemplo, y salta de F0 a F3 (solo la cartelera), F5 y F6. El backoffice va después. No recortes el mapa, el contador ni la pantalla de resultado: son el producto.

### 8.3 Cuándo está terminada una pantalla

- Usa el cliente generado, sin `fetch` a mano.
- Tiene estados de carga, vacío y error.
- Se maneja con teclado, y axe no encuentra infracciones.
- Funciona a 360 px de ancho.
- Muestra las horas en la zona del cine.
- Los textos están en los archivos de traducción.
- Tiene una prueba de componente del caso feliz y otra de un error.

### 8.4 Lista para producción

**Compra**
- [ ] Los 7 recorridos E2E en verde contra *staging*
- [ ] Compra real de importe mínimo, y su reembolso, con la pasarela definitiva
- [ ] Probado en iPhone y en Android de gama media, incluido el retorno desde la app del banco
- [ ] Doble clic, recarga y Atrás no generan un segundo cobro

**Seguridad**
- [ ] CSP activa, no solo en modo informe
- [ ] Orígenes de CORS y URL de retorno de Keycloak exactos, sin comodines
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
| El contrato cambia a menudo | Muchos cambios en el código generado | Borrador acordado por hito y `oasdiff` en CI (06) |
| El mapa va lento en móviles | INP alto con 500 butacas | Medir en F5, no al final. Alternativa: dibujar por zonas |
| Leer QR falla en algún teléfono | Prueba inicial de F7 | Código manual desde el primer día; comprar un modelo concreto para el personal |
| El SEO acaba siendo necesario | Poco tráfico orgánico, enlaces sin vista previa | Decisión al final de H5 (§2.2) |
| Tres apps son demasiado para una persona | F1 y F2 se alargan | Atajo con datos de ejemplo (§8.2) |

### 8.6 Por dónde empezar

1. Resolver G-07 y G-08 con el backend, porque bloquean H1. Los demás pueden esperar a su hito (§5.8).
2. Escribir el borrador de OpenAPI de H1 con los `operationId` definitivos.
3. Crear `frontend/` con `apps/backoffice`, `packages/api-client` y `packages/ui`.
4. Copiar la configuración verificada: orval (§2.3), versiones fijadas (§2.7) y el *mutator*.
5. Hacer la lista de películas de punta a punta, con su prueba y su paso por CI. Esa pantalla es la plantilla de las demás.
