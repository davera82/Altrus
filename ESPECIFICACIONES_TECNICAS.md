# Altrus — Especificaciones Técnicas para el Equipo de Desarrollo

## 1. Visión General del Producto

**Altrus** es una aplicación móvil (iOS + Android) y web para el mercado chileno que permite a usuarios analizar, comparar y gestionar inversiones en:

- **FFMM** — Fondos Mutuos (regulados por CMF, ~2.400 series activas)
- **FI** — Fondos de Inversión (regulados por CMF, ~615 fondos curados)

Funcionalidades principales:
- Ranking y comparación de fondos por rentabilidad, riesgo (SRRI, volatilidad), TAC y desempeño
- Gestión de carteras con cálculo de retornos TWR (cuota-based)
- Chat IA financiero (asistente "Altrus", powered by OpenAI)
- Reportes PDF exportables
- Autenticación con verificación de email y recuperación de contraseña
- Sistema de suscripción de 3 niveles (Básico / Pro / Asesor) vía RevenueCat

---

## 2. Stack Tecnológico

### Frontend
| Tecnología | Versión | Uso |
|---|---|---|
| React Native | 0.81.5 | Framework base |
| Expo | ~54.0.27 | Plataforma y herramientas |
| Expo Router | ~6.0.17 | Navegación file-based |
| TypeScript | ~5.9.2 | Lenguaje |
| React Query (@tanstack) | ^5.83.0 | Server state / data fetching |
| React Native Reanimated | ~4.1.1 | Animaciones |
| React Native SVG | 15.12.1 | Gráficos SVG |
| React Native Gesture Handler | ~2.28.0 | Gestos táctiles |
| React Native Keyboard Controller | ^1.20.6 | Manejo de teclado |
| expo-print + expo-sharing | ^15.0.8 | Generación y compartición de PDFs |
| expo-secure-store | ^15.0.8 | Almacenamiento seguro de tokens JWT |
| expo-linear-gradient | ~15.0.8 | Gradientes UI |
| RevenueCat (react-native-purchases) | ^9.7.2 | In-app purchases |
| Inter Font (@expo-google-fonts) | ^0.4.2 | Tipografía |

### Backend
| Tecnología | Versión | Uso |
|---|---|---|
| Node.js | v22.x | Runtime |
| Express | ^5.0.1 | Framework HTTP |
| TypeScript (tsx) | ^4.20.6 | Lenguaje + compilación en caliente |
| Drizzle ORM | ^0.39.3 | Acceso a base de datos |
| PostgreSQL | — | Base de datos (externa, Supabase) |
| OpenAI SDK | ^6.22.0 | Chat IA (streaming SSE) |
| bcryptjs | ^3.0.3 | Hash de contraseñas |
| jsonwebtoken | ^9.0.3 | JWT auth |
| Resend | (vía API key) | Envío de emails transaccionales |
| compression | ^1.8.1 | Compresión gzip de respuestas |

### Infraestructura
- **Plataforma de desarrollo:** Replit
- **Base de datos:** PostgreSQL en Supabase (se accede vía variable `DATABASE_URL`)
- **Datos financieros upstream:** `https://FI-API.replit.app` (API propietaria que scrapa CMF/AAFM)
- **Dominio producción:** `altrus.replit.app`
- **Build nativo:** EAS (Expo Application Services)

---

## 3. Arquitectura del Sistema

```
┌─────────────────────────────────────────────────────────────────┐
│                        CLIENTE EXPO (RN)                        │
│  app/(tabs)/         app/fondo/   app/fi-fondo/  app/cartera/  │
│  index (FFMM list)   [id]         [rut]          [id]          │
│  ranking             fondo detail  FI detail     cartera detail │
│  comparador                                                     │
│  mercados                                                       │
│  educacion                                                      │
│  carteras                                                       │
│                                                                 │
│  lib/fondos-context.tsx  →  React Query  →  getApiUrl()        │
└───────────────────────────────┬─────────────────────────────────┘
                                │ HTTPS REST + SSE
                                │ Puerto 5000 (dev) / 3000 (preview)
┌───────────────────────────────▼─────────────────────────────────┐
│                     BACKEND EXPRESS (server/)                   │
│                                                                 │
│  routes.ts           ←→  storage.ts (Drizzle/PG)               │
│  auth-middleware.ts  ←→  portfolio-engine.ts (TWR/cálculos)    │
│  chat-handler.ts     ←→  ffmm-fetcher.ts (cache FFMM)          │
│  email-service.ts    ←→  fi-fetcher.ts + fi-returns-calculator │
│                      ←→  dolar-historico-fetcher.ts             │
│                      ←→  market-data-fetcher.ts                │
│                      ←→  news-fetcher.ts                       │
│                      ←→  ffmm-cartera.ts + ffmm-valor-cuota.ts │
└───────────────────────────────┬─────────────────────────────────┘
                                │
           ┌────────────────────┼────────────────────┐
           ▼                    ▼                    ▼
   FI-API.replit.app    mindicador.cl           Supabase (PG)
   (FFMM + FI data)     (Dólar histórico)      (users, portfolios,
                                                transactions)
```

---

## 4. Estructura de Archivos

```
altrus/
├── app/                          # Rutas Expo Router
│   ├── _layout.tsx               # Root layout (providers, fonts, auth gate)
│   ├── (tabs)/
│   │   ├── _layout.tsx           # Tab bar layout (NativeTabs, 5 tabs)
│   │   ├── index.tsx             # Dashboard FFMM (~46KB — pantalla principal)
│   │   ├── ranking.tsx           # Ranking FFMM + FI (~54KB)
│   │   ├── comparador.tsx        # Comparador de fondos (~47KB)
│   │   ├── mercados.tsx          # Datos de mercado y noticias
│   │   ├── educacion.tsx         # Módulos educativos
│   │   └── carteras.tsx          # Lista de carteras
│   ├── fondo/[id].tsx            # Detalle de FFMM (id = "foRun-serie")
│   ├── fi-fondo/[rut].tsx        # Detalle de FI (rut = "XXXX-D")
│   ├── cartera/[id].tsx          # Detalle y gestión de cartera
│   ├── auth/
│   │   ├── login.tsx             # Inicio de sesión
│   │   ├── register.tsx          # Registro + envío de verificación email
│   │   └── forgot-password.tsx   # Recuperación de contraseña
│   ├── profile.tsx               # Perfil de usuario + RevenueCat
│   ├── subscription.tsx          # Pantalla de planes (Apple-compliant)
│   └── legal.tsx                 # Política de privacidad + términos
│
├── server/                       # Backend Express
│   ├── index.ts                  # Entry point, CORS, puertos 5000/3000
│   ├── routes.ts                 # TODOS los endpoints (~92KB, ~2100 líneas)
│   ├── auth-middleware.ts        # JWT verify + requireTier()
│   ├── storage.ts                # CRUD Drizzle (users, portfolios, holdings, txns)
│   ├── ffmm-fetcher.ts           # Cache FFMM + scheduler + sentinel fecha
│   ├── ffmm-cartera.ts           # Composición de cartera por foRun
│   ├── ffmm-valor-cuota.ts       # Histórico valor cuota FFMM individual
│   ├── fi-fetcher.ts             # Cache FI funds (lista estática + valor cuota)
│   ├── fi-returns-calculator.ts  # Batch rentabilidades FI + sentinel fecha
│   ├── portfolio-engine.ts       # Motor TWR, volatilidad, atribución (~32KB)
│   ├── dolar-historico-fetcher.ts # USD/CLP histórico desde mindicador.cl
│   ├── market-data-fetcher.ts    # Indicadores de mercado
│   ├── news-fetcher.ts           # Noticias financieras
│   ├── chat-handler.ts           # IA chat (OpenAI streaming SSE)
│   ├── email-service.ts          # Resend (verificación, reset password)
│   ├── cmf-folleto-fetcher.ts    # PDFs folleto CMF
│   ├── cmf-parser.ts             # Parser XLS reglamento CMF
│   ├── revenueCatClient.ts       # RevenueCat REST API (server-side)
│   ├── seedRevenueCat.ts         # Seed inicial RevenueCat
│   └── xls-parser.ts             # Parser Excel AAFM
│
├── lib/                          # Código compartido frontend
│   ├── fondos-data.ts            # Tipos TypeScript + lógica derivada FondoAgrupado
│   ├── fondos-context.tsx        # React Context con datos FFMM + estado global
│   ├── query-client.ts           # React Query client + getApiUrl() + apiRequest()
│   ├── portfolio-report.ts       # Generación de PDF reportes cartera
│   ├── revenuecat.tsx            # Hook useSubscription() + manejo de planes
│   ├── useTheme.ts               # Hook tema (dark/light mode)
│   └── altrus-logo-base64.ts     # Logo embebido para PDFs
│
├── components/                   # Componentes reutilizables
│   ├── ChatOverlay.tsx           # Chat IA overlay (streaming SSE)
│   ├── FIFundSection.tsx         # Sección FI en dashboard
│   ├── LineChart.tsx             # Gráfico de línea custom (valor cuota histórico)
│   ├── PieChart.tsx              # Gráfico de torta (composición cartera)
│   ├── CalendarPicker.tsx        # Selector de fecha custom
│   ├── UpgradePrompt.tsx         # Prompt upgrade para features premium
│   ├── DisclaimerBanner.tsx      # Banner disclaimer legal
│   ├── ErrorBoundary.tsx         # Error boundary React
│   └── KeyboardAwareScrollViewCompat.tsx
│
├── contexts/
│   └── AuthContext.tsx           # Auth state global (JWT, usuario, tier)
│
├── constants/
│   └── colors.ts                 # Paleta de colores del design system
│
├── shared/
│   └── schema.ts                 # Esquema Drizzle (PostgreSQL) + tipos Zod
│
├── app.json                      # Config Expo (bundle IDs, splash, plugins)
├── eas.json                      # Perfiles de build EAS (dev/preview/prod)
├── drizzle.config.ts             # Config Drizzle ORM
├── package.json
└── PUBLISHING.md                 # Guía publicación App Store / Google Play
```

---

## 5. Base de Datos (PostgreSQL / Drizzle ORM)

### Tablas

#### `users`
| Campo | Tipo | Descripción |
|---|---|---|
| `id` | `varchar` (UUID) | PK, auto-generated |
| `email` | `text` | Único, requerido |
| `password` | `text` | Hash bcrypt |
| `subscription_tier` | `text` | `"basico"` \| `"pro"` \| `"asesor"` |
| `revenuecat_id` | `text` | ID del cliente en RevenueCat |
| `email_verified` | `boolean` | Default `false` |
| `verification_token` | `text` | Token de verificación de email |
| `verification_token_expires` | `timestamp` | Expiración token verificación |
| `reset_token` | `text` | Token reset de contraseña |
| `reset_token_expires` | `timestamp` | Expiración (1 hora) |
| `created_at` | `timestamp` | Auto |

#### `portfolios`
| Campo | Tipo | Descripción |
|---|---|---|
| `id` | `varchar` (UUID) | PK |
| `user_id` | `varchar` | FK → users.id (cascade delete) |
| `name` | `text` | Nombre de la cartera |
| `description` | `text` | Descripción opcional |
| `inception_date` | `date` | Fecha de inicio de la cartera |
| `currency` | `text` | `"CLP"` \| `"USD"` |
| `created_at`, `updated_at` | `timestamp` | Auto |

#### `portfolio_holdings`
| Campo | Tipo | Descripción |
|---|---|---|
| `id` | `varchar` (UUID) | PK |
| `portfolio_id` | `varchar` | FK → portfolios.id |
| `fo_run` | `integer` | Identificador FFMM (RUN del fondo) |
| `serie` | `text` | Serie del fondo (ej: "A", "B", "APV") |
| `purchase_date` | `date` | Fecha de compra |
| `amount_invested` | `decimal(18,2)` | Monto invertido en moneda original |
| `current_amount` | `decimal(18,2)` | Valor actual (calculado) |
| `units` | `decimal(18,6)` | Cuotas compradas |
| `valor_cuota` | `decimal(18,6)` | Valor cuota al momento de compra |
| `notes` | `text` | Notas opcionales |

#### `portfolio_transactions`
| Campo | Tipo | Descripción |
|---|---|---|
| `id` | `varchar` (UUID) | PK |
| `portfolio_id` | `varchar` | FK → portfolios.id |
| `holding_id` | `varchar` | FK → portfolio_holdings.id (nullable) |
| `type` | `text` | `"buy"` \| `"sell"` \| `"dividend"` |
| `fo_run` | `integer` | RUN del fondo |
| `serie` | `text` | Serie del fondo |
| `date` | `date` | Fecha de la transacción |
| `amount` | `decimal(18,2)` | Monto en moneda original |
| `units` | `decimal(18,6)` | Cuotas transadas |
| `valor_cuota` | `decimal(18,6)` | Valor cuota en la fecha |
| `currency` | `text` | `"CLP"` \| `"USD"` |
| `exchange_rate` | `decimal(12,4)` | Tipo de cambio usado |
| `notes` | `text` | |

---

## 6. API REST Endpoints

**Base URL desarrollo:** `http://localhost:5000`
**Base URL producción:** `https://altrus.replit.app`

Todos los endpoints protegidos requieren header: `Authorization: Bearer <JWT>`

### Autenticación
| Método | Endpoint | Auth | Descripción |
|---|---|---|---|
| `POST` | `/api/auth/register` | No | Registro + envío email verificación |
| `GET` | `/api/auth/verify-email?token=` | No | Verificar email |
| `POST` | `/api/auth/resend-verification` | Sí | Reenviar email verificación |
| `POST` | `/api/auth/login` | No | Login → devuelve JWT |
| `GET` | `/api/auth/me` | Sí | Info usuario actual + tier |
| `POST` | `/api/auth/forgot-password` | No | Solicitar reset de contraseña |
| `GET` | `/api/auth/reset-password-page` | No | Página HTML de reset (web) |
| `POST` | `/api/auth/reset-password` | No | Ejecutar reset con token |
| `PUT` | `/api/auth/subscription` | Sí | Actualizar tier (RevenueCat webhook) |
| `DELETE` | `/api/auth/account` | Sí | Eliminar cuenta y todos sus datos |

### Datos FFMM
| Método | Endpoint | Auth | Descripción |
|---|---|---|---|
| `GET` | `/api/fondos` | No | Lista completa FFMM (~2.400 series) con `fechaCierre` y `fechaValorCuota` |
| `GET` | `/api/fondos/refresh` | No | Forzar re-fetch desde FI-API |
| `GET` | `/api/cartera/:foRun` | No | Composición de cartera del fondo |
| `GET` | `/api/reglamento/:foRun` | No | URL PDF reglamento CMF |
| `GET` | `/api/folleto/:foRun/:serie` | No | URL PDF folleto CMF |
| `GET` | `/api/valor-cuota/:foRun` | No | Histórico valor cuota (array fecha/valor) |
| `GET` | `/api/valor-cuota/:foRun/return` | No | Rentabilidad calculada en rango de fechas |
| `GET` | `/api/valor-cuota/:foRun/day-price` | No | Precio en una fecha específica |

### Datos FI (Fondos de Inversión)
| Método | Endpoint | Auth / Tier | Descripción |
|---|---|---|---|
| `GET` | `/api/fi-funds` | No | Lista fondos FI con valor cuota actual |
| `GET` | `/api/fi-ranking` | No | Ranking FI con rentabilidades bulk |
| `GET` | `/api/fi-returns/:rut` | Sí / Pro+ | Rentabilidades detalladas por fondo |
| `GET` | `/api/fi-dividendos/:rut` | Sí / Pro+ | Dividendos de un FI |
| `GET` | `/api/fi-portfolio/:rut` | Sí / Pro+ | Composición de cartera FI |
| `POST` | `/api/fi-funds/refresh` | No | Forzar re-fetch fondos FI |
| `GET` | `/api/fi-health` | No | Health check datos FI |

### Carteras (Portfolio Management)
| Método | Endpoint | Auth | Descripción |
|---|---|---|---|
| `GET` | `/api/portfolios` | Sí | Lista carteras del usuario |
| `POST` | `/api/portfolios` | Sí | Crear cartera |
| `GET` | `/api/portfolios/:id` | Sí | Detalle cartera + holdings + cálculo de valor actual |
| `PUT` | `/api/portfolios/:id` | Sí | Editar metadata de cartera |
| `DELETE` | `/api/portfolios/:id` | Sí | Eliminar cartera |
| `DELETE` | `/api/portfolios/all` | Sí | Eliminar TODAS las carteras del usuario |
| `GET` | `/api/portfolios/:id/twr` | Sí | Cálculo TWR completo de la cartera |
| `POST` | `/api/portfolios/:id/holdings` | Sí | Agregar holding (compra de cuotas) |
| `DELETE` | `/api/portfolios/:id/holdings/:holdingId` | Sí | Eliminar holding |
| `POST` | `/api/portfolios/:id/holdings/:holdingId/redeem` | Sí | Registrar rescate (venta) |
| `GET` | `/api/portfolios/:id/transactions` | Sí | Historial de transacciones |
| `POST` | `/api/portfolio-custom-returns` | No | Calcular retornos en período custom |

### Mercado y Datos Externos
| Método | Endpoint | Auth | Descripción |
|---|---|---|---|
| `GET` | `/api/market` | No | Indicadores de mercado (IPSA, dólar, UF, etc.) |
| `GET` | `/api/news` | No | Noticias financieras |
| `GET` | `/api/dolar-historico` | No | Serie histórica USD/CLP |

### Chat IA
| Método | Endpoint | Auth / Tier | Descripción |
|---|---|---|---|
| `POST` | `/api/chat` | Sí / Pro+ | Streaming SSE de respuesta IA |
| `GET` | `/api/chat/usage` | Sí | Consultas usadas hoy (Básico: 0, Pro: 5/día, Asesor: ilimitado) |

### Páginas Web (Compliance Apple)
| Método | Endpoint | Descripción |
|---|---|---|
| `GET` | `/` | Landing page estática |
| `GET` | `/privacy` | Política de privacidad (HTML) |
| `GET` | `/terms` | Términos de uso (HTML) |

---

## 7. Sistema de Suscripciones

### Tiers
| Feature | Básico (default) | Pro | Asesor |
|---|---|---|---|
| Dashboard FFMM | ✅ | ✅ | ✅ |
| Mercados + Educación | ✅ | ✅ | ✅ |
| Dashboard FI | ❌ | ✅ | ✅ |
| Ranking FFMM + FI | ❌ | ✅ | ✅ |
| Comparador | ❌ | ✅ | ✅ |
| Carteras | ❌ | 2 máx | 50 máx |
| Chat IA | ❌ | 5/día | Ilimitado |
| Reportes PDF | ❌ | ❌ | ✅ |
| Rentabilidades FI detalle | ❌ | ✅ | ✅ |

### Implementación
- **Frontend:** `lib/revenuecat.tsx` → `useSubscription()` hook
- **Backend enforcement:** `auth-middleware.ts` → `requireTier("pro", "asesor")` middleware
- **Límite carteras:** constante `TIER_PORTFOLIO_LIMITS = { basico: 0, pro: 2, asesor: 50 }`
- **Chat diario:** contador in-memory por userId con reset a medianoche

### RevenueCat
- SDK: `react-native-purchases` ^9.7.2 + `replit-revenuecat-v2`
- Funciona en Expo Go (Preview API Mode en desarrollo)
- Server-side: `server/revenueCatClient.ts` para webhooks y validación

---

## 8. Autenticación (JWT)

- **Registro:** `POST /api/auth/register` → genera token de verificación → envía email vía Resend
- **Login:** `POST /api/auth/login` → devuelve `{ token, user }` con JWT firmado con `JWT_SECRET`
- **Token storage:** `expo-secure-store` en mobile, fallback localStorage en web
- **Duración JWT:** configurable (actualmente sin expiración — pendiente ajuste)
- **Middleware:** `auth-middleware.ts` verifica el header `Authorization: Bearer <JWT>`
- **Reset password:** token de 1 hora, enviado por email con link a `/auth/reset-password-page`
- **Verificación email:** token único enviado al registro, activación vía `/api/auth/verify-email`

---

## 9. Caché y Datos Financieros

### FFMM (Fondos Mutuos)
- **Fuente:** `https://FI-API.replit.app/ffmm/rentabilidades` (bulk, ~2.400 entradas)
- **Cache en disco:** `/tmp/ffmm_api_cache.json` (TTL: 1 hora activa, 24 horas stale)
- **Scheduler:** refresca entre 09:00-13:00 hora Chile cada 30 minutos
- **Sentinel FFMM:** llama `/ffmm/valor-cuota/8011` para obtener la fecha real del valor cuota (el bulk puede estar desactualizado)
- **Propagación de fecha:** `applyBestFechaCierre()` actualiza la fecha en todos los fondos del array en memoria cuando el sentinel detecta una fecha más reciente

### FI (Fondos de Inversión)
- **Lista:** `https://FI-API.replit.app/fondos` (estático, ~615 fondos) → cache `/tmp/fi_funds_cache.json`
- **Rentabilidades:** `https://FI-API.replit.app/rentabilidades` (bulk) → cache `/tmp/fi_returns_cache.json`
- **Sentinel FI:** llama individualmente a `/valor-cuota/7010`, `/valor-cuota/7015`, `/valor-cuota/7252` para obtener la fecha más reciente. Si el bulk está desfasado (fecha común >100 series = fecha de corte del cómputo bulk), actualiza todas esas series con la fecha del sentinel.
- **Auto-refresh upstream:** si `last_computed` tiene más de 16 horas, llama `POST /admin/refresh` en FI-API para disparar scraping CMF

### Composición de Cartera FFMM
- **Cache:** `/tmp/ffmm_cartera_cache.json` (en memoria: `Map<foRun, CarteraData>`)
- **Prefetch background:** al inicio, precarga composición de los ~442 foRun únicos
- **Endpoint FI-API:** `GET /cartera/{rut}` (retorna composición por tipo de activo)

---

## 10. Motor de Carteras (portfolio-engine.ts)

### Modelo de Valoración
- **Base:** cuotas (`units`) — cada transacción registra cuotas compradas/vendidas y valor cuota en la fecha
- **Valor actual:** `unidades_vigentes × valor_cuota_actual` (obtenido en tiempo real de FI-API)
- **TWR (Time-Weighted Return):** calculado período a período entre transacciones y al cierre, usando la fórmula estándar de retorno ponderado por tiempo

### Manejo de Divisas
- Fondos en USD dentro de carteras CLP: se aplica **regla T+1 FX** — se usa el Dólar Observado del día hábil siguiente a la fecha de la transacción
- Fuente FX: `mindicador.cl` para datos históricos

### Métricas Calculadas
- TWR total y anualizado
- Volatilidad diaria anualizada
- Atribución de retornos (Brinson attribution) por activo
- Análisis de contribución con descomposición FX

---

## 11. Chat IA (chat-handler.ts)

- **Modelo:** `gpt-5.2` (OpenAI)
- **Streaming:** Server-Sent Events (SSE), párrafos separados por 350ms para efecto humano
- **Rol:** Asesor financiero chileno con disclaimer obligatorio
- **Datos en contexto:** resumen del fondo consultado (rentabilidades, TAC, SRRI, composición) + datos de mercado actuales
- **Rate limiting:** 5 consultas/día para Pro, ilimitado para Asesor, 0 para Básico

---

## 12. Design System

### Paleta de Colores (constants/colors.ts)
```typescript
{
  petrol: "#1B3A4B",       // Azul petróleo — color primario
  petrolLight: "#2D6A8A",  // Azul petróleo claro
  navy: "#0A1628",         // Azul marino — headers dark mode
  deepBlue: "#0F2530",     // Azul profundo — fondos oscuros
  positive: "#22C55E",     // Verde — rentabilidades positivas
  positiveLight: "#4ADE80",
  negative: "#DC2626",     // Rojo — rentabilidades negativas
  negativeLight: "#F87171",
  gold: "#D4A017",         // Dorado — highlights premium
  background: "#F5F5F4",   // Gris frío — fondo light mode
}
```

### Tipografía
- **Familia:** Inter (Google Fonts via `@expo-google-fonts/inter`)
- **Pesos disponibles:** 400 (Regular), 500 (Medium), 600 (SemiBold), 700 (Bold)

### Componentes Clave
- **Tab bar:** 5 tabs, solo íconos (sin texto), con halo de color petróleo en tab activo
- **Fund cards:** `borderRadius: 20`, sombras sutiles, gradientes para dark mode
- **SRRI gauge:** gauge visual de riesgo (escala 1-7), implementado con SVG
- **Gráfico valor cuota:** línea custom con área de relleno (`components/LineChart.tsx`)

### Orientación
- Solo portrait (bloqueado en `app.json: orientation: "portrait"`)
- Tablet deshabilitado (`supportsTablet: false`)

---

## 13. Variables de Entorno y Secrets

| Variable | Requerida | Descripción |
|---|---|---|
| `DATABASE_URL` | ✅ | URL PostgreSQL (Supabase) |
| `JWT_SECRET` | ✅ | Secreto para firma de tokens JWT |
| `RESEND_API_KEY` | ✅ | API Key Resend para emails transaccionales |
| `REVENUECAT_SECRET_KEY` | ✅ | Secret key RevenueCat (server-side) |
| `OPENAI_API_KEY` | ✅ | API Key OpenAI para chat IA |
| `FROM_EMAIL` | Opcional | Email remitente (default: noreply@altrus.cl) |
| `EXPO_PUBLIC_DOMAIN` | Auto | Dominio de la app (inyectado en build) |
| `REPLIT_DEV_DOMAIN` | Auto | Dominio dev Replit (inyectado por plataforma) |
| `PORT` | Auto | Puerto del backend (5000 dev, 3000 preview) |

---

## 14. Configuración de Build y Deploy

### Desarrollo Local
```bash
# Backend (puerto 5000)
PORT=5000 npm run server:dev

# Frontend Expo (puerto 8099)
EXPO_NO_PROMPT=1 \
EXPO_PACKAGER_PROXY_URL=https://$REPLIT_DEV_DOMAIN:5000 \
EXPO_PUBLIC_DOMAIN=$REPLIT_DEV_DOMAIN:5000 \
npx expo start --port 8099 --non-interactive
```

### Build Nativo (EAS)
```bash
# Desarrollo (simulador iOS)
eas build --profile development --platform ios

# Preview (APK Android / IPA distribución interna)
eas build --profile preview --platform all

# Producción (App Bundle Android / IPA App Store)
eas build --profile production --platform all
```

### Configuración App Store
- **Bundle ID iOS:** `com.altrus`
- **Package Android:** `com.altrus`
- **Build number iOS:** incremental desde `1`
- **Version Code Android:** incremental desde `1`
- Ver `PUBLISHING.md` para guía completa de publicación

---

## 15. Identificadores de Fondos

### FFMM
- **`foRun`** (`integer`): Identificador numérico del fondo en CMF. Único por fondo-agrupación. Ejemplo: `8011` (BANCHILE MONETARIO)
- **`serie`** (`string`): Clase de partícipes. Ejemplo: `"A"`, `"APV"`, `"B"`, `"INST"`
- **`id`** (`string`): Composición: `"${foRun}-${serie}"`. Ejemplo: `"8011-B"`
- **`FondoAgrupado`**: Agrupa todas las series de un mismo `foRun` para comparación

### FI
- **`rut`** (`string`): RUT chileno con dígito verificador. Ejemplo: `"7252-4"`
- Internamente se usa el RUT numérico (sin dígito verificador) para queries a FI-API: `"7252"`

---

## 16. APIs Externas Clave

### FI-API.replit.app (principal)

| Endpoint | Método | Descripción |
|---|---|---|
| `/ffmm/rentabilidades` | GET | Bulk FFMM con rentabilidades, stats, fecha corte |
| `/ffmm/valor-cuota/:foRun` | GET | Histórico valor cuota de un FFMM |
| `/fondos` | GET | Lista estática de ~615 FI con valor cuota actual |
| `/rentabilidades` | GET | Bulk FI con rentabilidades |
| `/valor-cuota/:rut` | GET | Histórico valor cuota de un FI (por RUT numérico) |
| `/cartera/:rut` | GET | Composición de cartera de un fondo |
| `/dividendos?rut=` | GET | Dividendos pagados por un FI |
| `POST /admin/refresh` | POST | Dispara re-scraping CMF (proceso de varias horas) |

**Notas importantes:**
- `fecha_valor_cuota` en el bulk puede estar desactualizado hasta 5 días hábiles respecto a los endpoints individuales
- Los retornos FI en el bulk son decimales (necesitan ×100 para obtener porcentaje)
- Los retornos FFMM en el bulk ya vienen en porcentaje (valor `0.09 = 0.09%`)
- `last_computed` indica cuándo se recalcularon los retornos; puede estar desfasado

### mindicador.cl
- Endpoint: `https://mindicador.cl/api/dolar/{YYYY-MM-DD}` 
- Proporciona el Dólar Observado (publicado por el Banco Central de Chile)
- Cache en memoria + TTL para evitar múltiples llamadas

---

## 17. Trabajo Pendiente / Open Issues

### Bugs conocidos
- [ ] El JWT no tiene fecha de expiración configurada (riesgo de seguridad — pendiente definir TTL)
- [ ] `last_computed` FFMM en FI-API a veces se queda desfasado varios días sin dispararse el refresh automático

### Features pendientes (roadmap)
- [ ] Push notifications (alertas de rentabilidad, noticias)
- [ ] Soporte multi-moneda en cartera (actualmente CLP o USD)
- [ ] Benchmark comparison en detalle de fondo
- [ ] Historial de rentabilidades FI por período (gráfico temporal)
- [ ] Widget iOS/Android con indicadores de mercado
- [ ] Modo offline (cache persistente en dispositivo)
- [ ] Comparador de FI (actualmente solo FFMM)
- [ ] Export a Excel de transacciones de cartera
- [ ] Integración directa con CMF SOAP API (alternativa a FI-API)

---

## 18. Credenciales de Testing

| Rol | Email | Contraseña | Tier |
|---|---|---|---|
| Test básico | `testui@test.cl` | `test1234` | Básico |
| Test pro | `davera@uc.cl` | *(consultar al owner)* | Pro |

---

## 19. Datos de Referencia Rápida

- **Fondos FFMM activos:** ~2.426 series (de ~442 foRuns únicos)
- **Fondos FI activos:** ~615 fondos curados
- **Fecha de actualización FFMM:** entre 09:00-13:00 hora Chile días hábiles
- **Fecha de actualización FI:** variable (depende de scraping CMF en FI-API)
- **Fecha sentinel FFMM actual:** `11/03/2026`
- **Fecha sentinel FI actual:** `11/03/2026` (1.526 series actualizadas)
- **Tipo de cambio:** Dólar Observado publicado por Banco Central (T+1)
