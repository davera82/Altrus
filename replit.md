# Clarity Fondos Chile

## Overview
Mobile app for comparing Chilean mutual funds (Fondos Mutuos) by profitability, TAC (costs), volatility and risk. Built with Expo + React Native and Express backend.

## Architecture
- **Frontend**: Expo Router with file-based routing, React Native
- **Backend**: Express TypeScript server on port 5000
- **Data**: Local JSON dataset in `lib/fondos-data.ts` with 12 real Chilean mutual funds
- **State**: Local state with useState, no persistence needed for this MVP
- **Charts**: react-native-chart-kit for fund performance visualization
- **Font**: Inter (Google Fonts via @expo-google-fonts/inter)

## Key Screens
1. **Dashboard** (`app/(tabs)/index.tsx`) - Search, AGF/Category filters, Top 5 performers, fund list
2. **Comparador** (`app/(tabs)/comparador.tsx`) - Select up to 3 funds, vertical comparison table
3. **Educacion** (`app/(tabs)/educacion.tsx`) - Financial education (TAC, Volatility, Fund types, etc.)
4. **Fund Detail** (`app/fondo/[id].tsx`) - Charts, technical sheet, performance summary

## Theme
- Emerald green (#10B981) + Deep blue (#0A1628)
- Dark mode support via useColorScheme
- Custom Inter font family

## Data Structure
Funds include: nombre, agf, categoria, tac, riesgo, focoInversion, moneda, patrimonio, rentabilidad (30d, 1y, YTD), volatilidadAnual, rentabilidadHistorica (12 months)

## Recent Changes
- Initial build: Feb 2026
