# Altrus

## Overview
Altrus is a mobile application designed for comparing Chilean mutual funds (Fondos Mutuos). It allows users to analyze funds based on profitability, total expense ratio (TAC), volatility, and risk. The project aims to provide comprehensive tools for financial education and portfolio management, leveraging real-time financial data to help users make informed investment decisions. The long-term vision includes becoming a leading platform for mutual fund analysis and personal finance management in Chile, offering transparent and accessible financial insights.

## User Preferences
- The AI should maintain a formal Spanish communication style ("usted").
- Responses should be concise and strict, answering only what is asked without providing extra data.
- The AI should act as a Spanish-speaking Chilean financial advisor, including a mandatory disclaimer in its responses.
- Responses should stream paragraph-by-paragraph with 350ms delays between paragraphs for a human-like feel.
- When the AI is processing, a WhatsApp-style typing indicator (3 animated bouncing dots) should be displayed, and the header subtitle should change to "escribiendo...".

## System Architecture
The application is built using Expo + React Native for the frontend and an Express TypeScript server for the backend.

**Frontend:**
- Uses Expo Router for file-based routing.
- Implements a dark mode theme with Emerald green (#10B981) and Deep blue (#0A1628) colors.
- Utilizes the Inter font family from Google Fonts.
- Key screens include:
    - **Dashboard:** Displays grouped funds with badges for SRRI, volatility, TAC, and top performers.
    - **Ranking:** Ranks funds by various metrics and return periods, with category/moneda/enfoque/administradora(AGF) multiselect filters and medal highlights for top performers.
    - **Comparador:** Allows comparison of up to three grouped funds across multiple metrics and return periods.
    - **Educación:** Provides financial education content with link to Legal & Privacy screen.
    - **Legal y Privacidad:** Dedicated screen (`app/legal.tsx`) with Privacy Policy, Terms of Use, Data Sources, Legal Disclaimer, and "Delete All Data" mechanism (Apple Guideline 5.1 compliance).
    - **Fund Detail:** Shows detailed information for a selected fund, including all series, technical data (TAC, SRRI, Volatilidad, RAR), a risk profile section with a visual SRRI gauge, and a nominal rentability table.
    - **Carteras:** List shows Fondos count, Creada (date), Inicio (inception date). Enables portfolio management via "Administrador de Cartera" (gear icon → modal with Realizar Aporte / Realizar Rescate / Editar Cartera). **Cuotas-based transaction system**: user selects fund/serie/date, system auto-fetches valor cuota from CMF, then user enters number of cuotas (shares); computed monto = cuotas × valor cuota is displayed in an info box before confirmation. Redeem modal shows available cuotas per holding (computed from buy-sell transaction history), validates cuotas against available balance. Both buy and sell forms show valor cuota info card and computed monto card. `GET /api/valor-cuota/:foRun/day-price?serie=X&date=YYYY-MM-DD` endpoint fetches the closest valor cuota for any given day. DB stores `units` and `valor_cuota` columns on both `portfolio_holdings` and `portfolio_transactions` tables (nullable for backward compat with legacy monetary-only entries). Processing overlay with spinner shown during buy/sell operations. Custom period "Hasta" date limited to last available valor cuota date. Features: consolidated returns with date ranges, risk indicators (TAC, Vol. Real, SRRI gauge), compositional pie charts (Category, Currency by market value, AGF, Instrument, Risk, Country), TWR quota-based valuation with true portfolio volatility from daily log returns, market-value-based fund weights via computePositionValues, period summary with patrimonio/flows/net return, custom period TWR returns, navigable fund names, contribution analysis bar chart with FX decomposition (Local/FX segments), valor cuota evolution line chart, portfolio summary footer, multi-currency transaction form (CLP/USD), PDF report generation, and "Cargar Demo" button for Apple reviewer demo portfolio.

**Backend:**
- An Express TypeScript server running on port 5000.
- **FFMM data fetching** is handled by three modules, all sourcing from `FI-API.replit.app`:
    - `server/ffmm-fetcher.ts`: Fetches fund list, rentabilidades, and stats from `/ffmm`, `/ffmm/rentabilidades`, `/ffmm/stats`. Merges into `CMFFondo[]`. Uses `tipo_fondo` directly as `categoria` (8 values: Libre Inversión, Capitalización, Deuda < 90 días, Deuda > 365 días, Deuda < 365 días, Estructurados, Mixto, Inv. Calificados) and `categoria_descripcion` as `categoriaDetalle` (31 AAFM codes). Cache: 1h TTL in `/tmp/ffmm_api_cache.json`. Exports `getFFMMData()`, `startScheduler()`, `getAGFList()`, `getCategoriaList()`, `getCategoriaDetalleList()`.
    - `server/ffmm-valor-cuota.ts`: Fetches historical valor cuota from `/ffmm/valor-cuota/{rut}`. Maps `valor_libro` → `price`, parses DD/MM/YYYY dates. Cache: 6h in-memory. Same interface as old valor-cuota-fetcher.
    - `server/ffmm-cartera.ts`: Fetches portfolio composition from `/ffmm/portfolio/{rut}`. Maps asset_class_dist, risk_classification, top_issuers. Cache: 24h file+memory. Same interface as old cmf-cartera-fetcher.
- `lib/fondos-data.ts` groups multiple fund series into `FondoAgrupado` objects.
- `FondosContext` provides fund data via React Context and React Query.
- `server/dolar-historico-fetcher.ts` fetches historical exchange rates for custom return calculations.
- `server/portfolio-engine.ts` implements TWR (Time-Weighted Return) quota-based valuation: VC starts at 100, moves only by weighted fund returns (`VC_t = VC_{t-1} × (1 + Σ(w_i × r_i))`), cash flows add/remove portfolio units at current VC. Includes `computePositionValues()` for market value at any date (used for patrimonio actualizado and market-value-weighted distributions), and volatility from log returns (σ×√252). Contribution analysis uses daily attribution with linking factor: each day computes RL_t = Σ(w_{i,t-1} × r_local_{i,t}) and EFX_t = R_portfolio_t - RL_t; daily contributions are scaled by linking factor L_t = V_{t-1}/V_0 (compoundFactor) before accumulation, making Σ(C_local_i × L_t) + Σ(EFX_t × L_t) = geometric portfolio return exactly. API enforces identity by computing fxContribution = returnPct - assetContribution after rounding. MTD period starts from last day of previous month; YTD from Dec 31 of previous year (financial standard). **T+1 FX Rule**: For CLP portfolios with USD funds, the last day of any report uses the next business day's Dólar Observado (T+1) for valuing USD positions. `findFxForward()` finds the strictly next available FX rate after T. Prior days always use standard (backward-looking) FX. Transactions use trade-date FX. FX data range is extended +7 days to ensure T+1 availability even over weekends/holidays. This applies consistently across `calculateTWR`, `computeDailyAttribution`, and `computePositionValues` (via `useTPlus1Fx` parameter). Audit logs are maintained in backend only (not exposed in UI).
- An AI chat assistant, "Altrus," powered by OpenAI (gpt-5.2), is integrated via `server/chat-handler.ts`. It provides fund data summaries and streams SSE responses.
- **Serie name mapping**: CMF valor cuota API may return serie names (e.g., "ADC") that differ from AAFM/transaction serie names (e.g., "ADC-GP"). All cuotaMap lookups in `computePositionValues`, `calculateTWR`, and `computeDailyAttribution` include fuzzy matching (prefix-based) to resolve these mismatches.
- **FX fallback**: `getFxForDate()` with T+1 mode falls back to standard backward-looking FX when no forward rate is available (e.g., when the report date is today and no future FX data exists yet). Stored transaction `units` and `valorCuota` are used as fallbacks when API cuota prices are unavailable.

**Data Model:**
- `CMFFondo`: Represents individual fund series with detailed return, risk, and metadata.
- `FondoAgrupado`: Represents a grouped fund, consolidating data from multiple series.
- Navigation uses `foRun` as the fund identifier.
- Risk data includes TAC, SRRI (1-7 scale), and Volatilidad. RAR removed from portfolio indicators.
- Return periods covered are MTD, 3M, 6M, YTD, 1Y, 3Y, 5Y (nominal only).
- Fund metadata includes `antiguedadAnos`, `tipoFondo`, and `registroCMF`.
- CMF Reglamento Interno URLs are dynamically generated.
- Currency formatting uses full Chilean format ($9.200.000) with dots as thousands separators, no abbreviations.
- Portfolio "master currency" (CLP or USD) dictates all monetary displays: patrimonio, flows, transactions, and PDF report amounts are converted to portfolio currency using historical exchange rates (Dólar Observado at transaction date for flows, latest rate for current values). USD uses US format ($1,250.50), CLP uses Chilean format ($9.200.000).
- Contribution analysis uses Brinson attribution with 4-decimal precision to ensure Σ(C_i) + FX = Total Return identity.

## External Dependencies
- **CMF (Comisión para el Mercado Financiero):**
    - `cmfchile.cl/institucional/inc/reglamento/reg_int_ffmm.php` for internal regulations PDFs (folleto/reglamento interno).
- **FI API (`FI-API.replit.app`):** All fund data (FFMM + FI) comes from this API.
  - **FFMM endpoints:**
    - `GET /ffmm` → fund list (442 funds) as `{ funds: Record<rut, FIFund> }`. Backend: `server/ffmm-fetcher.ts`.
    - `GET /ffmm/rentabilidades` → returns by series (MTD, 3M, 6M, YTD, 1A, 3A, 5A). Backend: `server/ffmm-fetcher.ts`.
    - `GET /ffmm/stats` → risk/cost stats (tac, volatilidad, srri, rar, performance). Backend: `server/ffmm-fetcher.ts`.
    - `GET /ffmm/valor-cuota/{rut}?serie=X&desde=YYYY-MM-DD` → historical valor cuota (valor_libro, DD/MM/YYYY dates). Backend: `server/ffmm-valor-cuota.ts`.
    - `GET /ffmm/portfolio/{rut}` → portfolio composition (asset_class_dist, risk_classification, top_issuers). Backend: `server/ffmm-cartera.ts`.
  - **FI endpoints:**
    - `GET /fondos` → 959 funds with series, categories, types. Cached 1h in `/tmp/fi_funds_cache.json`. Backend proxy: `GET /api/fi-funds`.
    - `GET /fondos/{rut}` → fund detail. Backend proxy: `GET /api/fi-portfolio/:rut` (also uses `/portfolio/{rut}` with 1h LRU cache).
    - `GET /rentabilidades/{rut}` → pre-calculated returns (MTD, YTD, 3M, 6M, 1A, 3A, 5A) with `valor` (dividend-adjusted) and `valor_precio` (price-only). Backend proxy: `GET /api/fi-returns/:rut` with memory+disk cache.
    - `GET /dividendos?rut={rut}` → detected dividends with fecha, factor, drop_pct, series_affected. Backend proxy: `GET /api/fi-dividendos/:rut`.
    - `GET /portfolio/{rut}` → portfolio composition (top issuers, asset class distribution, risk classification).
    - `POST /api/fi-funds/refresh` triggers re-fetch from `/fondos`.
  Dashboard has two toggle tabs — "Fondos Mutuos" and "Fondos de Inversión" — both emerald green when active. `FIFundsListView` shows filter groups (Administradora, Tipo de Fondo, Categoría ACAFI), search bar, and fund cards with badges (category, tipo, currency, N series). Detail screen (`app/fi-fondo/[rut].tsx`) shows: Rentabilidades (dividend-adjusted, with "Retornos ajustados por dividendos" label), Dividendos Detectados section, Información General, asset composition, risk classification, and top issuers. RUTs in API use numeric format without check digit (e.g., 9280).
- **mindicador.cl:** For historical dólar observado and other Chilean market indicators (UF, UTM, Dólar Obs, IPC, TPM).
- **OpenAI (gpt-5.2):** For the "Altrus" AI chat assistant.
- **PostgreSQL:** Database for portfolio management features, managed with Drizzle ORM.
- **Google Fonts:** Inter font family via `@expo-google-fonts/inter`.
- **expo-print & expo-sharing:** For PDF report generation.
- **react-native-svg:** For rendering SVG pie charts.

## App Store Compliance (March 2026)
- **App Icon**: 1024x1024 square, no text, green shield + gold arrow + sprout on navy background. Files: icon.png, splash-icon.png, favicon.png, android-icon-foreground.png, altrus-logo.png.
- **Accessibility**: All interactive elements (Pressable/TouchableOpacity) have `accessibilityLabel`, `accessibilityRole`, and `accessibilityState` for VoiceOver/TalkBack. Covers all tabs, detail screens, modals, ChatOverlay, FI sections.
- **Privacy Manifest**: iOS `infoPlist` in app.json declares `NSPrivacyTracking: false`, `NSPrivacyAccessedAPITypes` (UserDefaults CA92.1). Privacy policy in legal.tsx updated to mention OpenAI AI chat data processing.
- **Spanish Tildes**: All legal and education text uses correct accents (Política, términos, aplicación, etc.) and proper ¿? punctuation.
- **Unused Deps Removed**: expo-location and expo-image-picker removed (no imports existed).