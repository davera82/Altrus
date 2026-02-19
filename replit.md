# Clarity Fondos Chile

## Overview
Mobile app for comparing Chilean mutual funds (Fondos Mutuos) by profitability, TAC (costs), volatility and risk. Built with Expo + React Native and Express backend.

## Architecture
- **Frontend**: Expo Router with file-based routing, React Native
- **Backend**: Express TypeScript server on port 5000
- **Data**: Real-time CMF data (2,035 entries from 22 AGFs), grouped into 445 unique funds by foRun
- **Grouping**: `FondoAgrupado` type groups multiple series (A, APV, I, etc.) under one fund via `agruparFondos()` in `lib/fondos-data.ts`
- **State**: FondosContext provides both raw `fondos` and `fondosAgrupados` via React Context + React Query
- **Font**: Inter (Google Fonts via @expo-google-fonts/inter)

## Key Screens
1. **Dashboard** (`app/(tabs)/index.tsx`) - Shows one card per grouped fund (445 total), with TAC badge (amber), series count badge, "Mejor 1 Ano" (best return across series), AGF/Category filters, Top 5 performers
2. **Comparador** (`app/(tabs)/comparador.tsx`) - Select up to 3 grouped funds, compare TAC (min) + best returns across series (Mejor 1A/3A/5A/10A)
3. **Educacion** (`app/(tabs)/educacion.tsx`) - Financial education (TAC, Volatility, Fund types, etc.)
4. **Fund Detail** (`app/fondo/[id].tsx`) - id = foRun. Shows all series with selectable chips, ficha tecnica per serie (incl. TAC), and rentability comparison tables (nominal & real) with TAC row first across all series

## Data Model
- `CMFFondo`: Individual series entry (nombre, agf, serie, foRun, rentNominal1a/3a/5a/10a, rentReal1a/3a/5a/10a, tac, etc.)
- `FondoAgrupado`: Grouped fund (foRun, nombre, agf, series[], bestRent1a, seriesCount, tacRange{min,max})
- Navigation uses foRun as the fund identifier (not individual series id)
- TAC source: CMF Excel (articles-91847_document_2.xlsx), matched by foRun+serie, ~1917/2035 entries have TAC

## Theme
- Emerald green (#10B981) + Deep blue (#0A1628)
- Dark mode support via useColorScheme
- Custom Inter font family

## Recent Changes
- Feb 2026: Initial build with real CMF data
- Feb 2026: Grouped funds by foRun - Dashboard shows 445 unique funds instead of 2,035 individual series. Fund detail shows all series in comparison tables. Comparador compares best returns across series.
- Feb 2026: TAC integration - Backend downloads/parses TAC Excel from CMF, merges by foRun+serie. TAC shown on Dashboard cards (amber badge), Fund Detail (ficha tecnica + first row in series table), and Comparador (TAC min row). formatTac() helper in fondos-data.ts. Amber color scheme (#FBBF24/#D97706).
