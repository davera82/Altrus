# Altrus

## Overview
Altrus is a mobile application designed for comparing Chilean mutual funds (Fondos Mutuos). It enables users to analyze funds based on profitability, total expense ratio (TAC), volatility, and risk. The project's core purpose is to provide comprehensive tools for financial education and portfolio management, utilizing real-time financial data to facilitate informed investment decisions. The long-term vision is to establish Altrus as a leading platform for mutual fund analysis and personal finance management in Chile, offering transparent and accessible financial insights.

## User Preferences
- The AI should maintain a formal Spanish communication style ("usted").
- Responses should be concise and strict, answering only what is asked without providing extra data.
- The AI should act as a Spanish-speaking Chilean financial advisor, including a mandatory disclaimer in its responses.
- Responses should stream paragraph-by-paragraph with 350ms delays between paragraphs for a human-like feel.
- When the AI is processing, a WhatsApp-style typing indicator (3 animated bouncing dots) should be displayed, and the header subtitle should change to "escribiendo...".

## System Architecture
The application comprises a frontend developed with Expo + React Native and a backend powered by an Express TypeScript server.

**Frontend:**
- Built with Expo Router for file-based navigation.
- Features a professional finance theme using petroleum blue (#1B3A4B accent, #2D6A8A light, #0F2530 dark), cool gray (#F5F5F4) background, green (#22C55E/#4ADE80) for positive returns, red (#DC2626/#F87171) for negative returns, and the Inter font family. Light mode dashboard has white header; dark mode retains navy gradient. Tab bar uses icon-only design with petroleum blue halo on selected tab. Fund cards have 20px border radius with subtle shadows.
- Key user interfaces include:
    - **Dashboard, Ranking, Comparador, Educación:** For fund analysis, comparison, and financial literacy.
    - **Legal y Privacidad:** A dedicated screen for legal documents and data management, including a "Delete All Data" function for Apple Guideline 5.1 compliance.
    - **Fund Detail:** Provides in-depth fund information, including technical data, risk profiles (SRRI gauge), and rentability tables.
    - **Carteras (Portfolios):** Supports portfolio management through a **cuotas-based transaction system** for buying and selling fund units, automatically fetching `valor cuota` from CMF. This includes consolidated returns, risk indicators, compositional charts, TWR quota-based valuation, contribution analysis with FX decomposition, and PDF report generation. A "Cargar Demo" button is available for reviewers.

**Backend:**
- An Express TypeScript server manages data fetching and processing.
- **FFMM Data Fetching:** Integrates with `FI-API.replit.app` to retrieve fund lists, performance metrics, risk statistics, historical `valor cuota`, and portfolio compositions. Data is cached for performance.
- **Historical FX Rates:** `server/dolar-historico-fetcher.ts` obtains historical exchange rates for calculations.
- **Portfolio Engine:** `server/portfolio-engine.ts` calculates Time-Weighted Returns (TWR) using a quota-based valuation model. It includes `computePositionValues` for market value calculation, volatility analysis, and daily attribution for contribution analysis. A **T+1 FX Rule** is applied for CLP portfolios with USD funds, using the next business day's Dólar Observado for valuation on report dates.
- **AI Chat Assistant:** "Altrus," powered by OpenAI (gpt-5.2), is integrated via `server/chat-handler.ts` for fund data summaries and streams SSE responses.
- **Data Reconciliation:** Implements fuzzy matching for CMF `serie` names and includes FX fallback mechanisms when forward rates or API cuota prices are unavailable.
- **Authentication & Subscription:** JWT-based authentication with email verification and password reset. Users receive a verification email upon registration (via Resend). Password reset flow sends a time-limited link (1 hour) to the user's email. The `RESEND_API_KEY` environment variable must be set for email delivery; `FROM_EMAIL` can optionally be set for the sender address. A 3-tier subscription model (Básico / Pro / Asesor) is implemented via RevenueCat, gating features:
    - **Básico** (default): FM dashboard list, mercados, educación. No ranking, FI, carteras, chat, or PDF reports.
    - **Pro**: All Básico + FI dashboard, ranking, comparador, 2 carteras, chat IA (5 consultas/día).
    - **Asesor**: All Pro + 50 carteras, chat IA ilimitado, reportes PDF.
  Server-side enforcement via `requireTier("pro", "asesor")` middleware and `TIER_PORTFOLIO_LIMITS`. Chat daily limit tracked in-memory with `GET /api/chat/usage` endpoint.
- **App Store Compliance:** Subscription screen includes full Apple-compliant auto-renewal disclosure text and tappable links to public Privacy Policy (`/privacy`) and Terms of Use (`/terms`) web pages. Backend serves these at `GET /privacy` and `GET /terms`. Landing page links to both.

**Data Model:**
- `CMFFondo` and `FondoAgrupado` objects represent individual and grouped fund series, respectively, identified by `foRun`.
- `CMFFondo` includes `fechaValorCuota` (real date of quota value used for return calculations) and `valorCuotaActual` per serie.
- `FISerieReturn` includes `periodDates` with `fechaInicio`/`fechaFin` per return period (MTD, YTD, 3M, 6M, 1A, 3A, 5A).
- Risk data includes TAC, SRRI, and Volatilidad.
- Returns are covered for MTD, 3M, 6M, YTD, 1Y, 3Y, 5Y.
- Currency formatting adheres to Chilean standards ($9.200.000) for CLP and US format for USD, with all monetary displays convertible to a "master currency."
- Contribution analysis employs Brinson attribution with high precision.

## External Dependencies
- **CMF (Comisión para el Mercado Financiero):** Source for internal regulations PDFs.
- **FI API (`FI-API.replit.app`):** Primary source for all fund data (FFMM and FI funds), including lists, rentabilidades, stats, historical `valor cuota`, and portfolio compositions.
  - **FI returns:** `fecha_valor_cuota` and `valor_cuota_actual` reflect the real data used in return calculations. Each return period includes `fecha_inicio` and `fecha_fin` fields.
  - **FFMM returns:** `/ffmm/rentabilidades` now includes `fecha_valor_cuota` and `valor_cuota_actual` per serie. 100% of series have dates. Intelligent series name matching handles variants (e.g., INSTITUCIO vs INSTITUCIONAL).
  - **FI ranking sort:** Uses `bestRent*Precio` fields (valor cuota sin dividendos) for ordering.
- **mindicador.cl:** Provides historical Dólar Observado and other Chilean market indicators.
- **OpenAI (gpt-5.2):** Powers the "Altrus" AI chat assistant.
- **PostgreSQL:** Database for portfolio management features, managed with Drizzle ORM.
- **Google Fonts:** Inter font family.
- **expo-print & expo-sharing:** Used for PDF report generation.
- **react-native-svg:** For rendering SVG charts.
- **RevenueCat:** Manages the 3-tier subscription system.
- **EAS (Expo Application Services):** Configured via `eas.json` for native builds (development, preview, production profiles). See `PUBLISHING.md` for the complete App Store / Google Play publishing guide.