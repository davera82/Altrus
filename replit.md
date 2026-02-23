# Clarity Fondos Chile

## Overview
Mobile app for comparing Chilean mutual funds (Fondos Mutuos) by profitability, TAC (costs), volatility and risk. Built with Expo + React Native and Express backend.

## Architecture
- **Frontend**: Expo Router with file-based routing, React Native
- **Backend**: Express TypeScript server on port 5000
- **Data**: AAFM API (api.dashboardffmm.abaqus.cl) serving 2,527 fund series from 440 unique funds across 22 AGFs
- **Fetcher**: `server/aafm-fetcher.ts` batch-fetches fund-series-returns + funds-stats (TAC/volatility/SRRI) with 10 funds/batch, 100ms delay
- **Cache**: 6-hour TTL with JSON persistence in /tmp/aafm_fondos_parsed.json
- **Grouping**: `FondoAgrupado` type groups multiple series (A, APV, I, etc.) under one fund via `agruparFondos()` in `lib/fondos-data.ts`
- **State**: FondosContext provides both raw `fondos` and `fondosAgrupados` via React Context + React Query
- **Font**: Inter (Google Fonts via @expo-google-fonts/inter)
- **Fallback**: CMF parser kept as backup if AAFM API fails (`server/cmf-parser.ts`). CMF TAC Excel used as fallback when AAFM stats coverage <50%

## Key Screens
1. **Dashboard** (`app/(tabs)/index.tsx`) - Shows one card per grouped fund (440 total), with SRRI badge ("SRRI X/7"), Vol badge, TAC badge (amber), series count badge, "Mejor 1 Ano" (best return across series), AGF/Category filters, Top 5 performers
2. **Ranking** (`app/(tabs)/ranking.tsx`) - Funds ranked by RAR or return period (MTD/3M/6M/YTD/1A/3A/5A). Category filter (Todas/Accionario/Deuda/Balanceado/Estructurado/Otros). Medal colors for top 3. Shows SRRI badge, AGF, and secondary metric per card.
3. **Comparador** (`app/(tabs)/comparador.tsx`) - Select up to 3 grouped funds, compare SRRI, Riesgo, Volatilidad, RAR, TAC (min) + returns across all periods (MTD/3M/6M/YTD/1A/3A/5A)
4. **Educacion** (`app/(tabs)/educacion.tsx`) - Financial education (TAC, Volatility, Fund types, etc.)
5. **Fund Detail** (`app/fondo/[id].tsx`) - id = foRun. Shows all series with selectable chips, ficha tecnica per serie (TAC, SRRI, Volatilidad, RAR), Perfil de Riesgo section with visual SRRI gauge (1-7 color-coded segments), and nominal rentability table with 7 periods (MTD/3M/6M/YTD/1A/3A/5A)

## Data Model
- `CMFFondo`: Individual series entry (nombre, agf, serie, foRun, rentMtd/rent3m/rent6m/rentYtd/rentNominal1a/3a/5a, tac, volatilidad, srri, indRarPond, fechaInicio, tipoFondo, registroCMF)
- `FondoAgrupado`: Grouped fund (foRun, nombre, agf, series[], bestRentMtd/3m/6m/Ytd/1a/3a/5a, bestRar, seriesCount, tacRange, srriRange, volatilityRange, bestSrri, antiguedadAnos, tipoFondo, reglamentoCMFUrl)
- Navigation uses foRun as the fund identifier (not individual series id)
- Risk data: TAC (~74% coverage from CMF fallback), SRRI (1-7 scale, depends on AAFM stats availability), Volatilidad (%, same), RAR (same)
- Return periods: mtd, 3m, 6m, ytd, 1y, 3y, 5y (nominal only; AAFM does not provide real/inflation-adjusted returns or 10y data)
- Fund metadata: operations_start_date → antiguedadAnos (calculated), fund_type → tipoFondo, registration_number → registroCMF
- CMF Reglamento Interno URL: `https://www.cmfchile.cl/institucional/inc/reglamento/reg_int_ffmm.php?run_ffmm={foRun}` (returns PDF directly)

## AAFM API Endpoints
- `GET /api/funds-list/` - List all active funds with UUID, run, name, category
- `GET /api/fund-series-returns/?fund_ids=UUID` - Returns per share class (mtd, 3m, 6m, ytd, 1y, 3y, 5y)
- `GET /api/funds-stats/?fund_ids=UUID&period=1Y` - TAC, volatility, SRRI per series

## Theme
- Emerald green (#10B981) + Deep blue (#0A1628)
- Dark mode support via useColorScheme
- Custom Inter font family

## Recent Changes
- Feb 2026: Initial build with real CMF data
- Feb 2026: Grouped funds by foRun, TAC integration from CMF Excel
- Feb 2026: Migrated data source from CMF to AAFM API. Now fetching 2,527 fund series from 440 unique funds. Removed "Rentabilidad Real" section and 10-year returns (not available from AAFM). Changed all UI references from "CMF" to "AAFM". Implemented 6-hour cache with JSON persistence. Extended category mapping with 20+ AAFM-specific codes.
- Feb 2026: Added risk data throughout app. SRRI (1-7), Volatilidad, RAR from AAFM funds-stats. Dashboard cards show SRRI & Vol badges. Fund Detail has "Perfil de Riesgo" section with visual SRRI gauge, metrics row (Vol/RAR/TAC), and Ficha includes SRRI/Vol/RAR rows. Comparador table adds SRRI, Volatilidad, RAR comparison rows.
- Feb 2026: Added sub-annual return periods (MTD, 3M, 6M, YTD) throughout app. Fund Detail shows 7-period rentability table. Comparador includes all return periods. Created Ranking tab with category-based filtering and multi-metric sorting (RAR, MTD, 3M, 6M, YTD, 1A, 3A, 5A). Top 3 funds get medal highlights.
- Feb 2026: Replaced estimated portfolio composition with real CMF data. New `server/cmf-cartera-fetcher.ts` scrapes CMF cartera de inversiones page per fund (POST to ffm_cartera.php). Shows Renta Variable/Renta Fija/Otros percentages from official FECU accounting codes, plus detailed instrument breakdown. 24h cache with JSON persistence. Falls back to category-based estimates when CMF data unavailable. API endpoint: `GET /api/cartera/:foRun`.
- Feb 2026: Added stats persistence cache for risk indicators (TAC/SRRI/Volatilidad/RAR). When AAFM API returns null, falls back to last known cached values with fechaStats timestamp. Frontend shows "Indicadores de riesgo al DD/MM/YYYY" when using cached stats.
- Feb 2026: Added fund age (antigüedad), legal type (tipoFondo), and CMF reglamento PDF links. AAFM provides operations_start_date and fund_type for 100% of funds. Fund Detail has "Datos del Fondo" section with antigüedad, tipo legal, moneda, categoría, series count, and clickable "Ver PDF" reglamento link. Dashboard/Ranking cards show antigüedad badge. Comparador adds Antigüedad and Tipo Legal rows.
- Feb 2026: Added three SVG pie charts to Fund Detail cartera section. `components/PieChart.tsx` renders SVG arcs via react-native-svg. Three breakdowns: Tipo de Instrumento (from resumen FECU rows), Moneda (Nacional vs Extranjero from resumen totals, enriched with detail page currency data when available), Clasificación de Riesgo (from Nacional/Internacional detail pages, column 6). `PieSlice[]` interface with label/value/pct. Replaces old text-based instrument amount listing. `CarteraInversiones` extended with `monedaBreakdown`, `tipoInstrumentoBreakdown`, `riesgoBreakdown` fields.
- Feb 2026: Added weighted average maturity (plazo promedio ponderado) calculation for fixed income funds. Parses CMF Col[4] maturity dates from portfolio holdings, calculates days-to-maturity weighted by portfolio participation. Only shown when >=50% of portfolio has maturity data. Displayed in Fund Detail cartera section with days and years conversion. `plazoPromedioDias` field added to `CarteraInversiones` type.
- Feb 2026: Redesigned "Mercados" tab with LarrainVial-style sectioned tables. Backend returns `sections[]` with structured market data: Indicadores Chile (UF/UTM/Dólar Obs/IPC/TPM from mindicador.cl), Índices (IPSA, S&P 500, Dow Jones, NASDAQ 100/Comp, Bovespa, Merval, FTSE, DAX, IBEX, Nikkei, Hang Seng, Euro Stoxx 50), Monedas (10 currency pairs incl. LATAM), Commodities (Cobre, Petróleo WTI, Oro, Plata, Gas Natural), Renta Fija/Bonos (US Treasury 2Y/5Y/10Y), Criptomonedas (BTC/ETH). 10s cache, 1s frontend polling for live feel. News section below with 48h filter, Spanish-only, relevance scoring. API: `GET /api/market` returns `{sections[], lastUpdate}`, `GET /api/news` returns `{articles[], lastUpdate}`.
- Feb 2026: Fixed benchmark mapping for all fund categories. `inferBenchmark` in `lib/fondos-data.ts` checks "estructurado" before "accionario" to prevent Estructurado funds getting IPSA benchmark. Added granular debt benchmarks (Depósitos UF/CLP BCCh, Bonos UF Medio/Largo, JPM EMBI Global). Fixed same ordering in `inferComposicion` and `mapCategoriaFromAAFM`.
- Feb 2026: Fixed cartera currency detection for international ETFs. `server/cmf-cartera-fetcher.ts` now detects exchange suffixes (DE→EUR, LN→GBP, US→USD, etc.) via `EXCHANGE_SUFFIX_CURRENCY` map. Reordered `resolveCurrency` to check country-to-currency fallback before parent fund currency. Nacional page instruments now also checked for foreign exchange suffixes. AAFM fund-level currency now uses per-series `stats.currency` when available.
- Feb 2026: Added AI chat assistant "Clarity" via OpenAI (Replit AI Integrations, gpt-5.2). `server/chat-handler.ts` builds fund data summary (top/worst performers, TAC, RAR, category stats, full fund list) cached 30min. Streams SSE responses via `POST /api/chat`. Frontend `components/ChatOverlay.tsx` as FAB + Modal with message bubbles, conversation history (in-memory, last 20 messages). System prompt defines Spanish-speaking Chilean financial advisor personality with mandatory disclaimer. Chat accessible from all tabs via floating action button.
- Feb 2026: Enhanced chat with investment type field (`inv=Nacional/Internacional`) for currency exposure info. Added WhatsApp-style typing indicator (3 animated bouncing dots in assistant bubble) while AI processes. Header subtitle changes to "escribiendo..." during thinking. Responses stream paragraph-by-paragraph with 350ms delays between paragraphs for human-like feel. Chat data includes: nombre, agf, categoría, moneda, tipoInversión, series, rentabilidades (7 períodos), TAC, SRRI, volatilidad, RAR, patrimonio, benchmark, composición, tipo legal, antigüedad.
- Feb 2026: Added CMF TAC fallback when AAFM stats API coverage is below 50%. Downloads CMF TAC Excel (tac_sintetica) and applies to series missing TAC. Achieves ~74% TAC coverage even when AAFM stats endpoint returns empty data. SRRI/Volatilidad/RAR depend on AAFM stats API availability (currently intermittent). Chat updated to formal Spanish ("usted"), temperature 0.3, strict concise responses — answers only what's asked with no extra data.
- Feb 2026: Added portfolio management feature ("Carteras" tab). PostgreSQL-backed with `portfolios` and `portfolio_holdings` tables (Drizzle ORM). CRUD API: `GET/POST /api/portfolios`, `GET/PUT/DELETE /api/portfolios/:id`, `POST/DELETE /api/portfolios/:id/holdings/:holdingId`. Enhanced portfolio analytics endpoint computes: weighted TAC average (not range), weighted volatility, weighted RAR, inception-based return (selects applicable period from oldest purchase date), per-holding applicable return based on individual purchase dates, dólar observado for USD→CLP conversion, multi-currency support with CLP toggle, per-category/AGF/instrument-type/risk-classification distributions, consolidated top 15 holdings weighted across all funds, applicable return periods based on portfolio age. Frontend: `app/(tabs)/carteras.tsx` (list + create modal + delete), `app/cartera/[id].tsx` (detail with 8+ sections: metrics row, consolidated returns grid with CLP toggle, risk indicators, composition pie charts for asset type/currency/category/AGF, instrument type bars + pie, risk classification pie, top instruments ranked list, per-fund scrollable returns table with consolidated row, holdings cards with applicable return, summary info section). PDF report generation via `expo-print` + `expo-sharing` using HTML template (`lib/portfolio-report.ts`) with all distribution bars, consolidated returns table with CLP row for mixed-currency portfolios, risk metrics, top holdings table, detailed holdings table, and legal disclaimer including currency conversion notice.
