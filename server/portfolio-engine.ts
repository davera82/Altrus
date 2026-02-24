import { getValorCuota, ValorCuotaSeries } from "./valor-cuota-fetcher";
import { getDolarHistorico, DolarHistorico, findClosestDolar } from "./dolar-historico-fetcher";
import { storage } from "./storage";
import type { PortfolioHolding, PortfolioTransaction } from "@shared/schema";

interface HoldingPosition {
  holdingId: string;
  foRun: number;
  serie: string;
  units: number;
  monedaSerie: string;
}

interface DailyPortfolioValue {
  date: string;
  value: number;
  cuota: number;
}

export interface TWRResult {
  sinceInception: number | null;
  sinceInceptionCLP: number | null;
  mtd: number | null;
  ytd: number | null;
  m3: number | null;
  m6: number | null;
  y1: number | null;
  y3: number | null;
  y5: number | null;
  portfolioVolatility: number | null;
  currentCuota: number | null;
  dailyValues: DailyPortfolioValue[];
}

function getClosestDolarValue(dolarData: DolarHistorico[], date: string): number | null {
  const closest = findClosestDolar(dolarData, date);
  return closest ? closest.valor : null;
}

function findClosestPrice(days: { date: string; price: number }[], targetDate: string): number | null {
  if (days.length === 0) return null;
  let best = days[0];
  let bestDiff = Math.abs(new Date(days[0].date).getTime() - new Date(targetDate).getTime());
  for (const d of days) {
    const diff = Math.abs(new Date(d.date).getTime() - new Date(targetDate).getTime());
    if (diff < bestDiff) {
      best = d;
      bestDiff = diff;
    }
  }
  if (bestDiff > 7 * 24 * 60 * 60 * 1000) return null;
  return best.price;
}

export async function calculateTWR(
  portfolioId: string,
  fundDataMap: Map<string, any>,
  foRunCurrencies: Map<number, Set<string>>
): Promise<TWRResult | null> {
  const portfolio = await storage.getPortfolio(portfolioId);
  if (!portfolio) return null;

  const holdings = await storage.getHoldings(portfolioId);
  if (holdings.length === 0) return null;

  const transactions = await storage.getTransactions(portfolioId);

  const inceptionDate = portfolio.inceptionDate
    || holdings.reduce((oldest, h) => h.purchaseDate < oldest ? h.purchaseDate : oldest, holdings[0].purchaseDate);

  const today = new Date().toISOString().split("T")[0];
  const portfolioCurrency = portfolio.currency || "CLP";

  const uniqueFoRuns = new Set(holdings.map(h => h.foRun));
  const cuotaMap = new Map<string, { date: string; price: number }[]>();

  for (const foRun of uniqueFoRuns) {
    try {
      const allSeries = await getValorCuota(foRun, null, inceptionDate, today);
      for (const s of allSeries) {
        cuotaMap.set(`${foRun}-${s.serieName}`, s.days);
      }
    } catch (err) {
      console.warn(`[TWR] Error fetching cuota for foRun=${foRun}: ${(err as Error).message}`);
    }
  }

  const needsFX = holdings.some(h => {
    const fund = fundDataMap.get(`${h.foRun}-${h.serie}`);
    const serieMoneda = fund?.moneda || "CLP";
    return serieMoneda !== portfolioCurrency;
  });

  let dolarData: DolarHistorico[] = [];
  if (needsFX) {
    try {
      dolarData = await getDolarHistorico(inceptionDate, today);
    } catch {}
  }

  const sortedTx = [...transactions].sort((a, b) => a.date.localeCompare(b.date));

  const allDates = new Set<string>();
  for (const [, days] of cuotaMap) {
    for (const d of days) {
      if (d.date >= inceptionDate && d.date <= today) allDates.add(d.date);
    }
  }
  const dateList = Array.from(allDates).sort();
  if (dateList.length < 2) return null;

  const positions: Map<string, HoldingPosition> = new Map();
  let totalUnitsPortfolio = 0;
  let portfolioCuota = 100;
  const dailyValues: DailyPortfolioValue[] = [];

  let txIndex = 0;
  let initialized = false;

  for (const date of dateList) {
    while (txIndex < sortedTx.length && sortedTx[txIndex].date <= date) {
      const tx = sortedTx[txIndex];
      const holdingKey = tx.holdingId || `${tx.foRun}-${tx.serie}`;
      const fund = fundDataMap.get(`${tx.foRun}-${tx.serie}`);
      const serieMoneda = fund?.moneda || "CLP";
      const cuotaDays = cuotaMap.get(`${tx.foRun}-${tx.serie}`);
      const cuotaPrice = cuotaDays ? findClosestPrice(cuotaDays, tx.date) : null;

      if (cuotaPrice && cuotaPrice > 0) {
        const txAmount = parseFloat(tx.amount);

        if (initialized && totalUnitsPortfolio > 0) {
          const portfolioValueBefore = computePortfolioValue(positions, cuotaMap, dolarData, portfolioCurrency, date);
          if (portfolioValueBefore > 0) {
            portfolioCuota = portfolioCuota * (portfolioValueBefore / (totalUnitsPortfolio * (portfolioCuota / 100) * 100 / portfolioCuota));
          }
        }

        let amountInPortfolioCurrency = txAmount;
        if (serieMoneda !== portfolioCurrency) {
          const dolar = getClosestDolarValue(dolarData, tx.date);
          if (dolar) {
            if (serieMoneda === "USD" && portfolioCurrency === "CLP") amountInPortfolioCurrency = txAmount * dolar;
            else if (serieMoneda === "CLP" && portfolioCurrency === "USD") amountInPortfolioCurrency = txAmount / dolar;
          }
        }

        const fundUnits = txAmount / cuotaPrice;

        if (tx.type === "buy") {
          const existing = positions.get(holdingKey);
          if (existing) {
            existing.units += fundUnits;
          } else {
            positions.set(holdingKey, {
              holdingId: tx.holdingId || "",
              foRun: tx.foRun,
              serie: tx.serie,
              units: fundUnits,
              monedaSerie: serieMoneda,
            });
          }

          if (initialized && portfolioCuota > 0) {
            const newPortfolioUnits = amountInPortfolioCurrency / portfolioCuota;
            totalUnitsPortfolio += newPortfolioUnits;
          } else {
            totalUnitsPortfolio = amountInPortfolioCurrency / portfolioCuota;
            initialized = true;
          }
        } else if (tx.type === "sell") {
          const existing = positions.get(holdingKey);
          if (existing) {
            existing.units = Math.max(0, existing.units - fundUnits);
            if (existing.units <= 0.001) positions.delete(holdingKey);
          }
          if (initialized && portfolioCuota > 0) {
            const removedPortfolioUnits = amountInPortfolioCurrency / portfolioCuota;
            totalUnitsPortfolio = Math.max(0, totalUnitsPortfolio - removedPortfolioUnits);
          }
        }
      }
      txIndex++;
    }

    if (!initialized) continue;

    const portfolioValue = computePortfolioValue(positions, cuotaMap, dolarData, portfolioCurrency, date);

    if (portfolioValue > 0 && totalUnitsPortfolio > 0) {
      portfolioCuota = portfolioValue / totalUnitsPortfolio;
      dailyValues.push({ date, value: portfolioValue, cuota: Math.round(portfolioCuota * 10000) / 10000 });
    }
  }

  if (dailyValues.length < 2) return null;

  const currentCuota = dailyValues[dailyValues.length - 1].cuota;
  const sinceInception = Math.round(((currentCuota / 100) - 1) * 10000) / 100;

  const now = new Date();
  const periodDates: Record<string, string> = {
    mtd: new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split("T")[0],
    ytd: `${now.getFullYear()}-01-01`,
    m3: new Date(new Date(now).setMonth(now.getMonth() - 3)).toISOString().split("T")[0],
    m6: new Date(new Date(now).setMonth(now.getMonth() - 6)).toISOString().split("T")[0],
    y1: new Date(new Date(now).setFullYear(now.getFullYear() - 1)).toISOString().split("T")[0],
    y3: new Date(new Date(now).setFullYear(now.getFullYear() - 3)).toISOString().split("T")[0],
    y5: new Date(new Date(now).setFullYear(now.getFullYear() - 5)).toISOString().split("T")[0],
  };

  const periodReturns: Record<string, number | null> = {};
  for (const [key, startDate] of Object.entries(periodDates)) {
    const startValue = findClosestDailyValue(dailyValues, startDate);
    if (startValue && startValue.cuota > 0) {
      periodReturns[key] = Math.round(((currentCuota / startValue.cuota) - 1) * 10000) / 100;
    } else {
      periodReturns[key] = null;
    }
  }

  const volatility = calculatePortfolioVolatility(dailyValues);

  return {
    sinceInception,
    sinceInceptionCLP: null,
    mtd: periodReturns.mtd,
    ytd: periodReturns.ytd,
    m3: periodReturns.m3,
    m6: periodReturns.m6,
    y1: periodReturns.y1,
    y3: periodReturns.y3,
    y5: periodReturns.y5,
    portfolioVolatility: volatility,
    currentCuota: Math.round(currentCuota * 100) / 100,
    dailyValues,
  };
}

function computePortfolioValue(
  positions: Map<string, HoldingPosition>,
  cuotaMap: Map<string, { date: string; price: number }[]>,
  dolarData: DolarHistorico[],
  portfolioCurrency: string,
  date: string,
): number {
  let total = 0;
  for (const [, pos] of positions) {
    const days = cuotaMap.get(`${pos.foRun}-${pos.serie}`);
    if (!days) continue;
    const price = findClosestPrice(days, date);
    if (!price) continue;

    let value = pos.units * price;

    if (pos.monedaSerie !== portfolioCurrency) {
      const dolar = getClosestDolarValue(dolarData, date);
      if (dolar) {
        if (pos.monedaSerie === "USD" && portfolioCurrency === "CLP") value *= dolar;
        else if (pos.monedaSerie === "CLP" && portfolioCurrency === "USD") value /= dolar;
      }
    }
    total += value;
  }
  return total;
}

function findClosestDailyValue(dailyValues: DailyPortfolioValue[], targetDate: string): DailyPortfolioValue | null {
  if (dailyValues.length === 0) return null;
  let best = dailyValues[0];
  let bestDiff = Math.abs(new Date(dailyValues[0].date).getTime() - new Date(targetDate).getTime());

  for (const dv of dailyValues) {
    if (dv.date <= targetDate) {
      const diff = Math.abs(new Date(dv.date).getTime() - new Date(targetDate).getTime());
      if (diff <= bestDiff) {
        best = dv;
        bestDiff = diff;
      }
    }
  }

  if (bestDiff > 10 * 24 * 60 * 60 * 1000) return null;
  return best;
}

function calculatePortfolioVolatility(dailyValues: DailyPortfolioValue[]): number | null {
  if (dailyValues.length < 30) return null;

  const logReturns: number[] = [];
  for (let i = 1; i < dailyValues.length; i++) {
    if (dailyValues[i - 1].cuota > 0 && dailyValues[i].cuota > 0) {
      logReturns.push(Math.log(dailyValues[i].cuota / dailyValues[i - 1].cuota));
    }
  }

  if (logReturns.length < 20) return null;

  const mean = logReturns.reduce((s, v) => s + v, 0) / logReturns.length;
  const variance = logReturns.reduce((s, v) => s + (v - mean) ** 2, 0) / (logReturns.length - 1);
  const dailyStdev = Math.sqrt(variance);
  const annualizedVol = dailyStdev * Math.sqrt(252);

  return Math.round(annualizedVol * 10000) / 100;
}
