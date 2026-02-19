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
- **Fallback**: CMF parser kept as backup if AAFM API fails (`server/cmf-parser.ts`)

## Key Screens
1. **Dashboard** (`app/(tabs)/index.tsx`) - Shows one card per grouped fund (440 total), with TAC badge (amber), series count badge, "Mejor 1 Ano" (best return across series), AGF/Category filters, Top 5 performers
2. **Comparador** (`app/(tabs)/comparador.tsx`) - Select up to 3 grouped funds, compare TAC (min) + best returns across series (Mejor 1A/3A/5A)
3. **Educacion** (`app/(tabs)/educacion.tsx`) - Financial education (TAC, Volatility, Fund types, etc.)
4. **Fund Detail** (`app/fondo/[id].tsx`) - id = foRun. Shows all series with selectable chips, ficha tecnica per serie (incl. TAC), and nominal rentability comparison tables with TAC row first across all series

## Data Model
- `CMFFondo`: Individual series entry (nombre, agf, serie, foRun, rentNominal1a/3a/5a, tac, indRarPond, etc.)
- `FondoAgrupado`: Grouped fund (foRun, nombre, agf, series[], bestRent1a, seriesCount, tacRange{min,max})
- Navigation uses foRun as the fund identifier (not individual series id)
- TAC source: AAFM funds-stats endpoint, 61% coverage (1,530/2,527 entries)
- Return periods: 1y, 3y, 5y (nominal only; AAFM does not provide real/inflation-adjusted returns or 10y data)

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
