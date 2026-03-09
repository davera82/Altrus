import { getValorCuota } from "./ffmm-valor-cuota";
import { getDolarHistorico, DolarHistorico, findClosestDolar } from "./dolar-historico-fetcher";
import { storage } from "./storage";
import type { PortfolioTransaction } from "@shared/schema";

function todayChile(): string {
  const d = new Date();
  const clStr = d.toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
  return clStr;
}

function localDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

interface FundPosition {
  foRun: number;
  serie: string;
  units: number;
  moneda: string;
}

interface DailySnapshot {
  date: string;
  cuota: number;
  portfolioValue: number;
  totalUnits: number;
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
  dailyValues: DailySnapshot[];
  auditLog: string[];
}

export interface PositionValue {
  foRun: number;
  serie: string;
  units: number;
  cuotaPrice: number;
  valueInFundCurrency: number;
  valueInPortfolioCurrency: number;
  moneda: string;
  fxRate: number | null;
}

export interface PortfolioSnapshot {
  totalValue: number;
  positions: PositionValue[];
  auditLog: string[];
}

function findPrice(days: { date: string; price: number }[], target: string): number | null {
  let best: { date: string; price: number } | null = null;
  for (const d of days) {
    if (d.date <= target) {
      if (!best || d.date > best.date) best = d;
    }
  }
  if (!best) return null;
  const diffMs = new Date(target).getTime() - new Date(best.date).getTime();
  if (diffMs > 7 * 86400000) return null;
  return best.price;
}

function findFx(dolarData: DolarHistorico[], target: string): number | null {
  const d = findClosestDolar(dolarData, target);
  return d ? d.valor : null;
}

function addDaysStr(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T12:00:00");
  d.setDate(d.getDate() + days);
  return localDateStr(d);
}

function findFxForward(dolarData: DolarHistorico[], afterDate: string): number | null {
  let best: DolarHistorico | null = null;
  for (const d of dolarData) {
    if (d.fecha > afterDate) {
      if (!best || d.fecha < best.fecha) best = d;
    }
  }
  if (!best) return null;
  const diffMs = new Date(best.fecha).getTime() - new Date(afterDate).getTime();
  if (diffMs > 7 * 86400000) return null;
  return best.valor;
}

function getFxForDate(
  dolarData: DolarHistorico[],
  date: string,
  isLastDate: boolean,
  needsTPlus1: boolean,
): number | null {
  if (isLastDate && needsTPlus1) {
    const forward = findFxForward(dolarData, date);
    if (forward) return forward;
  }
  return findFx(dolarData, date);
}

function posValueInPortfolioCurrencyEx(
  units: number,
  price: number,
  moneda: string,
  portfolioCurrency: string,
  dolarData: DolarHistorico[],
  date: string,
  isLastDate: boolean,
  needsTPlus1: boolean,
): { value: number; fx: number | null } {
  let value = safeNum(units * price);
  let fx: number | null = null;
  if (moneda !== portfolioCurrency) {
    fx = getFxForDate(dolarData, date, isLastDate, needsTPlus1);
    if (!fx || fx <= 0) return { value: 0, fx: null };
    if (moneda === "USD" && portfolioCurrency === "CLP") value = safeNum(value * fx);
    else if (moneda === "CLP" && portfolioCurrency === "USD") value = safeNum(value / fx);
  }
  return { value, fx };
}

function safeNum(v: number): number {
  if (v == null || !isFinite(v) || isNaN(v)) return 0;
  return v;
}

function posValueInPortfolioCurrency(
  units: number,
  price: number,
  moneda: string,
  portfolioCurrency: string,
  dolarData: DolarHistorico[],
  date: string,
): { value: number; fx: number | null } {
  let value = safeNum(units * price);
  let fx: number | null = null;
  if (moneda !== portfolioCurrency) {
    fx = findFx(dolarData, date);
    if (!fx || fx <= 0) return { value: 0, fx: null };
    if (moneda === "USD" && portfolioCurrency === "CLP") value = safeNum(value * fx);
    else if (moneda === "CLP" && portfolioCurrency === "USD") value = safeNum(value / fx);
  }
  return { value, fx };
}

export async function calculateTWR(
  portfolioId: string,
  fundDataMap: Map<string, any>,
  _foRunCurrencies: Map<number, Set<string>>,
): Promise<TWRResult | null> {
  const audit: string[] = [];
  try {
  audit.push(`=== TWR ENGINE START (portfolio ${portfolioId}) ===`);

  const portfolio = await storage.getPortfolio(portfolioId);
  if (!portfolio) { audit.push("ERROR: Portfolio not found"); return null; }

  const holdings = await storage.getHoldings(portfolioId);
  if (holdings.length === 0) { audit.push("ERROR: No holdings"); return null; }

  const transactions = await storage.getTransactions(portfolioId);
  if (transactions.length === 0) { audit.push("ERROR: No transactions"); return null; }

  const portfolioCurrency = portfolio.currency || "CLP";
  audit.push(`Portfolio currency: ${portfolioCurrency}`);
  audit.push(`Holdings: ${holdings.length}, Transactions: ${transactions.length}`);

  const sortedTx = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
  const inceptionDate = portfolio.inceptionDate || sortedTx[0].date;
  const today = todayChile();
  audit.push(`Inception: ${inceptionDate}, Today: ${today}`);

  const uniqueFoRuns = new Set(holdings.map(h => h.foRun));
  const cuotaMap = new Map<string, { date: string; price: number }[]>();

  const holdingSerieNames = new Map<number, Set<string>>();
  for (const h of holdings) {
    if (!holdingSerieNames.has(h.foRun)) holdingSerieNames.set(h.foRun, new Set());
    holdingSerieNames.get(h.foRun)!.add(h.serie);
  }
  for (const tx of sortedTx) {
    if (!holdingSerieNames.has(tx.foRun)) holdingSerieNames.set(tx.foRun, new Set());
    holdingSerieNames.get(tx.foRun)!.add(tx.serie);
  }

  for (const foRun of uniqueFoRuns) {
    try {
      const allSeries = await getValorCuota(foRun, null, inceptionDate, today);
      for (const s of allSeries) {
        cuotaMap.set(`${foRun}-${s.serieName}`, s.days);
        audit.push(`Loaded cuota: foRun=${foRun} serie=${s.serieName} days=${s.days.length}`);
      }
      const hSeries = holdingSerieNames.get(foRun);
      if (hSeries) {
        for (const hSerie of hSeries) {
          const hKey = `${foRun}-${hSerie}`;
          if (!cuotaMap.has(hKey)) {
            const hUpper = hSerie.toUpperCase().trim();
            const match = allSeries.find(s => {
              const cmfUpper = s.serieName.toUpperCase().trim();
              return cmfUpper === hUpper || hUpper.startsWith(cmfUpper) || cmfUpper.startsWith(hUpper);
            });
            if (match) {
              cuotaMap.set(hKey, match.days);
              audit.push(`Mapped cuota ${foRun}-${match.serieName} → ${hKey}`);
            }
          }
        }
      }
    } catch (err) {
      audit.push(`ERROR fetching cuota foRun=${foRun}: ${(err as Error).message}`);
    }
  }

  const needsFX = holdings.some(h => {
    const fund = fundDataMap.get(`${h.foRun}-${h.serie}`);
    return (fund?.moneda || "CLP") !== portfolioCurrency;
  });

  const needsTPlus1 = portfolioCurrency === "CLP" && holdings.some(h => {
    const fund = fundDataMap.get(`${h.foRun}-${h.serie}`);
    return (fund?.moneda || "CLP") === "USD";
  });

  let dolarData: DolarHistorico[] = [];
  if (needsFX) {
    try {
      const fxEndDate = needsTPlus1 ? addDaysStr(today, 7) : today;
      dolarData = await getDolarHistorico(inceptionDate, fxEndDate);
      audit.push(`FX data loaded: ${dolarData.length} entries (T+1=${needsTPlus1}, fxEnd=${fxEndDate})`);
    } catch (err) {
      audit.push(`ERROR fetching FX: ${(err as Error).message}`);
    }
  }

  const allDates = new Set<string>();
  for (const [, days] of cuotaMap) {
    for (const d of days) {
      if (d.date >= inceptionDate && d.date <= today) allDates.add(d.date);
    }
  }
  const dateList = Array.from(allDates).sort();
  if (dateList.length < 2) { audit.push("ERROR: Not enough dates"); return null; }

  let VC = 100;
  let totalPortfolioUnits = 0;
  const positions = new Map<string, FundPosition>();
  let txIdx = 0;
  let initialized = false;
  const dailyValues: DailySnapshot[] = [];
  let prevDate: string | null = null;

  audit.push(`--- DAILY LOOP (${dateList.length} dates) ---`);

  const reportEndDate = today;

  for (const date of dateList) {
    const isLast = (date === dateList[dateList.length - 1]) && (date <= reportEndDate);

    if (initialized && prevDate && positions.size > 0) {
      let totalValuePrev = 0;
      const posReturns: { key: string; weight: number; ret: number }[] = [];

      for (const [key, pos] of positions) {
        if (pos.units <= 0) continue;
        const days = cuotaMap.get(key);
        if (!days) continue;

        const pricePrev = findPrice(days, prevDate);
        const priceToday = findPrice(days, date);
        if (!pricePrev || !priceToday || pricePrev <= 0) continue;

        const vPrev = posValueInPortfolioCurrencyEx(
          pos.units, pricePrev, pos.moneda, portfolioCurrency, dolarData, prevDate, false, needsTPlus1
        );
        const vToday = posValueInPortfolioCurrencyEx(
          pos.units, priceToday, pos.moneda, portfolioCurrency, dolarData, date, isLast, needsTPlus1
        );

        if (vPrev.value <= 0) continue;
        const dayRet = (vToday.value / vPrev.value) - 1;
        if (!isFinite(dayRet) || isNaN(dayRet)) continue;
        totalValuePrev += vPrev.value;
        posReturns.push({
          key,
          weight: vPrev.value,
          ret: dayRet,
        });
      }

      if (totalValuePrev > 0) {
        let portfolioReturnDay = 0;
        for (const pr of posReturns) {
          const w = pr.weight / totalValuePrev;
          portfolioReturnDay += w * pr.ret;
        }

        const prevVC = VC;
        VC = safeNum(VC * (1 + portfolioReturnDay));
        if (VC <= 0) VC = prevVC;

        if (dailyValues.length < 10 || Math.abs(portfolioReturnDay) > 0.003) {
          const parts = posReturns.map(pr =>
            `${pr.key}:w=${(pr.weight / totalValuePrev * 100).toFixed(1)}%,r=${(pr.ret * 100).toFixed(4)}%`
          ).join("; ");
          audit.push(`${date}: VC ${prevVC.toFixed(4)}→${VC.toFixed(4)} (dayRet=${(portfolioReturnDay * 100).toFixed(4)}%) [${parts}]`);
        }
      }
    }

    while (txIdx < sortedTx.length && sortedTx[txIdx].date <= date) {
      const tx = sortedTx[txIdx];
      const fundKey = `${tx.foRun}-${tx.serie}`;
      const fund = fundDataMap.get(fundKey);
      const serieMoneda = fund?.moneda || "CLP";

      const cuotaDays = cuotaMap.get(fundKey);
      const cuotaPrice = cuotaDays ? findPrice(cuotaDays, tx.date) : null;

      if (!cuotaPrice || cuotaPrice <= 0) {
        audit.push(`${tx.date}: SKIP tx ${tx.type} ${fundKey} (no cuota price)`);
        txIdx++;
        continue;
      }

      const txAmount = parseFloat(tx.amount);
      const fundUnits = txAmount / cuotaPrice;

      let amountInPortfolioCurrency = txAmount;
      if (serieMoneda !== portfolioCurrency) {
        const fx = findFx(dolarData, tx.date);
        if (fx) {
          if (serieMoneda === "USD" && portfolioCurrency === "CLP") amountInPortfolioCurrency = txAmount * fx;
          else if (serieMoneda === "CLP" && portfolioCurrency === "USD") amountInPortfolioCurrency = txAmount / fx;
        }
      }

      if (tx.type === "buy") {
        const existing = positions.get(fundKey);
        if (existing) {
          existing.units += fundUnits;
        } else {
          positions.set(fundKey, { foRun: tx.foRun, serie: tx.serie, units: fundUnits, moneda: serieMoneda });
        }

        if (!initialized) {
          VC = 100;
          totalPortfolioUnits = amountInPortfolioCurrency / VC;
          initialized = true;
          audit.push(`${tx.date}: INIT BUY ${fundKey} txAmt=${txAmount} cuota=${cuotaPrice.toFixed(4)} fundUnits=${fundUnits.toFixed(6)} amtPortCcy=${amountInPortfolioCurrency.toFixed(2)} VC=100 pUnits=${totalPortfolioUnits.toFixed(6)}`);
        } else {
          const newPUnits = amountInPortfolioCurrency / VC;
          totalPortfolioUnits += newPUnits;
          audit.push(`${tx.date}: BUY ${fundKey} txAmt=${txAmount} cuota=${cuotaPrice.toFixed(4)} fundUnits=${fundUnits.toFixed(6)} amtPortCcy=${amountInPortfolioCurrency.toFixed(2)} VC=${VC.toFixed(4)} newPUnits=${newPUnits.toFixed(6)} totalPUnits=${totalPortfolioUnits.toFixed(6)}`);
        }
      } else if (tx.type === "sell") {
        const existing = positions.get(fundKey);
        if (existing) {
          existing.units = Math.max(0, existing.units - fundUnits);
          if (existing.units <= 0.001) positions.delete(fundKey);
        }
        if (VC > 0) {
          const removedPUnits = amountInPortfolioCurrency / VC;
          totalPortfolioUnits = Math.max(0, totalPortfolioUnits - removedPUnits);
          audit.push(`${tx.date}: SELL ${fundKey} txAmt=${txAmount} cuota=${cuotaPrice.toFixed(4)} fundUnits=${fundUnits.toFixed(6)} removedPUnits=${removedPUnits.toFixed(6)} totalPUnits=${totalPortfolioUnits.toFixed(6)} VC=${VC.toFixed(4)}`);
        }
      }
      txIdx++;
    }

    if (initialized && totalPortfolioUnits > 0) {
      const portfolioValue = totalPortfolioUnits * VC;
      dailyValues.push({
        date,
        cuota: Math.round(VC * 10000) / 10000,
        portfolioValue: Math.round(portfolioValue * 100) / 100,
        totalUnits: totalPortfolioUnits,
      });
    }

    prevDate = date;
  }

  if (dailyValues.length < 2) { audit.push("ERROR: Not enough daily values"); return null; }

  const lastDailyEntry = dailyValues[dailyValues.length - 1];
  const currentCuota = lastDailyEntry.cuota;
  const lastDataDate = lastDailyEntry.date;
  const sinceInception = Math.round(((currentCuota / 100) - 1) * 10000) / 100;
  audit.push(`--- RESULTS ---`);
  audit.push(`Final VC: ${currentCuota.toFixed(4)}, Since inception: ${sinceInception.toFixed(2)}%`);
  audit.push(`Daily values count: ${dailyValues.length}, Last data date: ${lastDataDate}`);
  audit.push(`Last portfolio value: ${lastDailyEntry.portfolioValue.toFixed(2)}`);

  const refDate = new Date(lastDataDate + "T12:00:00");
  const periodDates: Record<string, string> = {
    mtd: localDateStr(new Date(refDate.getFullYear(), refDate.getMonth(), 0)),
    ytd: `${refDate.getFullYear() - 1}-12-31`,
    m3: localDateStr(new Date(new Date(refDate).setMonth(refDate.getMonth() - 3))),
    m6: localDateStr(new Date(new Date(refDate).setMonth(refDate.getMonth() - 6))),
    y1: localDateStr(new Date(new Date(refDate).setFullYear(refDate.getFullYear() - 1))),
    y3: localDateStr(new Date(new Date(refDate).setFullYear(refDate.getFullYear() - 3))),
    y5: localDateStr(new Date(new Date(refDate).setFullYear(refDate.getFullYear() - 5))),
  };

  const periodReturns: Record<string, number | null> = {};
  for (const [key, startDate] of Object.entries(periodDates)) {
    const snap = findSnapshot(dailyValues, startDate);
    if (snap && snap.cuota > 0) {
      periodReturns[key] = Math.round(((currentCuota / snap.cuota) - 1) * 10000) / 100;
      audit.push(`Period ${key}: startDate=${startDate} startVC=${snap.cuota.toFixed(4)} return=${periodReturns[key]!.toFixed(2)}%`);
    } else {
      periodReturns[key] = null;
      audit.push(`Period ${key}: startDate=${startDate} NO DATA`);
    }
  }

  const volatility = calculateVolatility(dailyValues, audit);

  return {
    sinceInception: safeNum(sinceInception),
    sinceInceptionCLP: null,
    mtd: periodReturns.mtd != null ? safeNum(periodReturns.mtd) : null,
    ytd: periodReturns.ytd != null ? safeNum(periodReturns.ytd) : null,
    m3: periodReturns.m3 != null ? safeNum(periodReturns.m3) : null,
    m6: periodReturns.m6 != null ? safeNum(periodReturns.m6) : null,
    y1: periodReturns.y1 != null ? safeNum(periodReturns.y1) : null,
    y3: periodReturns.y3 != null ? safeNum(periodReturns.y3) : null,
    y5: periodReturns.y5 != null ? safeNum(periodReturns.y5) : null,
    portfolioVolatility: volatility != null ? safeNum(volatility) : null,
    currentCuota: safeNum(Math.round(currentCuota * 100) / 100),
    dailyValues,
    auditLog: audit,
  };
  } catch (err) {
    audit.push(`FATAL ERROR: ${(err as Error).message}`);
    console.error("[TWR] Fatal error in calculateTWR:", (err as Error).message);
    return null;
  }
}

export async function computePositionValues(
  portfolioId: string,
  targetDate: string,
  fundDataMap: Map<string, any>,
  useTPlus1Fx: boolean = false,
): Promise<PortfolioSnapshot> {
  const audit: string[] = [];
  try {
  audit.push(`=== POSITION VALUES at ${targetDate} (T+1=${useTPlus1Fx}) ===`);

  const portfolio = await storage.getPortfolio(portfolioId);
  if (!portfolio) return { totalValue: 0, positions: [], auditLog: audit };

  const portfolioCurrency = portfolio.currency || "CLP";
  const allTx = await storage.getTransactions(portfolioId);
  const txBefore = allTx
    .filter(t => t.date <= targetDate)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (txBefore.length === 0) {
    audit.push("No transactions before target date");
    return { totalValue: 0, positions: [], auditLog: audit };
  }

  const earliestDate = txBefore[0].date;
  const uniqueFoRuns = new Set(txBefore.map(t => t.foRun));
  const cuotaMap = new Map<string, { date: string; price: number }[]>();

  const txSerieNames = new Map<number, Set<string>>();
  for (const tx of txBefore) {
    if (!txSerieNames.has(tx.foRun)) txSerieNames.set(tx.foRun, new Set());
    txSerieNames.get(tx.foRun)!.add(tx.serie);
  }

  for (const foRun of uniqueFoRuns) {
    try {
      const series = await getValorCuota(foRun, null, earliestDate, targetDate);
      for (const s of series) {
        cuotaMap.set(`${foRun}-${s.serieName}`, s.days);
      }
      const txSeries = txSerieNames.get(foRun);
      if (txSeries) {
        for (const txSerie of txSeries) {
          const txKey = `${foRun}-${txSerie}`;
          if (!cuotaMap.has(txKey)) {
            const txUpper = txSerie.toUpperCase().trim();
            const match = series.find(s => {
              const cmfUpper = s.serieName.toUpperCase().trim();
              return cmfUpper === txUpper || txUpper.startsWith(cmfUpper) || cmfUpper.startsWith(txUpper);
            });
            if (match) {
              cuotaMap.set(txKey, match.days);
              audit.push(`Mapped cuota ${foRun}-${match.serieName} → ${txKey}`);
            }
          }
        }
      }
    } catch (err) {
      audit.push(`ERROR cuota foRun=${foRun}: ${(err as Error).message}`);
    }
  }

  const needsFX = txBefore.some(t => {
    const fund = fundDataMap.get(`${t.foRun}-${t.serie}`);
    return (fund?.moneda || "CLP") !== portfolioCurrency;
  });

  const needsTPlus1 = useTPlus1Fx && portfolioCurrency === "CLP" && txBefore.some(t => {
    const fund = fundDataMap.get(`${t.foRun}-${t.serie}`);
    return (fund?.moneda || "CLP") === "USD";
  });

  let dolarData: DolarHistorico[] = [];
  if (needsFX) {
    try {
      const fxEndDate = needsTPlus1 ? addDaysStr(targetDate, 7) : targetDate;
      dolarData = await getDolarHistorico(earliestDate, fxEndDate);
    } catch {}
  }

  const posMap = new Map<string, FundPosition>();

  for (const tx of txBefore) {
    const key = `${tx.foRun}-${tx.serie}`;
    const fund = fundDataMap.get(key);
    const serieMoneda = fund?.moneda || "CLP";
    const days = cuotaMap.get(key);
    const cuotaPrice = days ? findPrice(days, tx.date) : null;

    const txAmount = parseFloat(tx.amount);
    let fundUnits: number;

    if (cuotaPrice && cuotaPrice > 0) {
      fundUnits = txAmount / cuotaPrice;
    } else if (tx.units != null && parseFloat(tx.units) > 0) {
      fundUnits = parseFloat(tx.units);
      audit.push(`Using stored units for ${tx.date} ${key} ${tx.type}: ${fundUnits.toFixed(6)} (no API cuota)`);
    } else {
      audit.push(`Skip tx ${tx.date} ${key} ${tx.type}: no cuota and no stored units`);
      continue;
    }

    const existing = posMap.get(key);

    if (tx.type === "buy") {
      if (existing) existing.units += fundUnits;
      else posMap.set(key, { foRun: tx.foRun, serie: tx.serie, units: fundUnits, moneda: serieMoneda });
      audit.push(`Replay BUY ${tx.date} ${key}: ${txAmount}/${cuotaPrice ? cuotaPrice.toFixed(4) : 'stored'}=${fundUnits.toFixed(6)} units`);
    } else if (tx.type === "sell") {
      if (existing) {
        existing.units = Math.max(0, existing.units - fundUnits);
        if (existing.units <= 0.001) posMap.delete(key);
      }
      audit.push(`Replay SELL ${tx.date} ${key}: ${fundUnits.toFixed(6)} units removed`);
    }
  }

  let totalValue = 0;
  const positionValues: PositionValue[] = [];

  const latestTxVC = new Map<string, number>();
  for (const tx of txBefore) {
    if (tx.valorCuota != null) {
      const vc = parseFloat(tx.valorCuota);
      if (vc > 0) latestTxVC.set(`${tx.foRun}-${tx.serie}`, vc);
    }
  }

  for (const [key, pos] of posMap) {
    if (pos.units <= 0) continue;
    const days = cuotaMap.get(key);
    let price = days ? findPrice(days, targetDate) : null;

    if (!price) {
      const fallbackVC = latestTxVC.get(key);
      if (fallbackVC) {
        price = fallbackVC;
        audit.push(`Using stored valorCuota fallback for ${key} at ${targetDate}: ${price.toFixed(4)}`);
      } else {
        audit.push(`No price at ${targetDate} for ${key}`);
        continue;
      }
    }

    const valueInFundCurrency = pos.units * price;
    const { value: valueInPortCcy, fx } = posValueInPortfolioCurrencyEx(
      pos.units, price, pos.moneda, portfolioCurrency, dolarData, targetDate, true, needsTPlus1
    );

    totalValue += valueInPortCcy;
    positionValues.push({
      foRun: pos.foRun,
      serie: pos.serie,
      units: pos.units,
      cuotaPrice: price,
      valueInFundCurrency,
      valueInPortfolioCurrency: valueInPortCcy,
      moneda: pos.moneda,
      fxRate: fx,
    });

    audit.push(`${key}: ${pos.units.toFixed(6)} × ${price.toFixed(4)} = ${valueInFundCurrency.toFixed(2)} ${pos.moneda}` +
      (fx ? ` → ${valueInPortCcy.toFixed(2)} ${portfolioCurrency} (fx=${fx.toFixed(2)})` : ` = ${valueInPortCcy.toFixed(2)} ${portfolioCurrency}`));
  }

  audit.push(`TOTAL: ${totalValue.toFixed(2)} ${portfolioCurrency}`);
  return { totalValue: safeNum(totalValue), positions: positionValues, auditLog: audit };
  } catch (err) {
    audit.push(`FATAL ERROR: ${(err as Error).message}`);
    console.error("[PositionValues] Fatal error:", (err as Error).message);
    return { totalValue: 0, positions: [], auditLog: audit };
  }
}

function findSnapshot(values: DailySnapshot[], target: string): DailySnapshot | null {
  let best: DailySnapshot | null = null;
  for (const v of values) {
    if (v.date <= target) {
      if (!best || v.date > best.date) best = v;
    }
  }
  if (!best) return null;
  const diff = new Date(target).getTime() - new Date(best.date).getTime();
  if (diff > 10 * 86400000) return null;
  return best;
}

function calculateVolatility(values: DailySnapshot[], audit: string[]): number | null {
  if (values.length < 30) {
    audit.push(`Volatility: SKIP (${values.length} values, need ≥30)`);
    return null;
  }

  const logReturns: number[] = [];
  for (let i = 1; i < values.length; i++) {
    if (values[i].cuota > 0 && values[i - 1].cuota > 0) {
      logReturns.push(Math.log(values[i].cuota / values[i - 1].cuota));
    }
  }

  if (logReturns.length < 20) {
    audit.push(`Volatility: SKIP (${logReturns.length} log returns, need ≥20)`);
    return null;
  }

  const mean = logReturns.reduce((s, v) => s + v, 0) / logReturns.length;
  const variance = logReturns.reduce((s, v) => s + (v - mean) ** 2, 0) / (logReturns.length - 1);
  if (!isFinite(variance) || isNaN(variance) || variance < 0) {
    audit.push(`Volatility: SKIP (invalid variance=${variance})`);
    return null;
  }
  const dailyStdev = Math.sqrt(variance);
  const annualized = dailyStdev * Math.sqrt(252);
  const result = Math.round(annualized * 10000) / 100;
  if (!isFinite(result) || isNaN(result)) {
    audit.push(`Volatility: SKIP (invalid result=${result})`);
    return null;
  }

  audit.push(`Volatility: ${logReturns.length} log returns, mean=${mean.toFixed(8)}, dailyσ=${dailyStdev.toFixed(8)}, annualizedσ=${result.toFixed(2)}%`);
  return result;
}

export interface DailyAttributionResult {
  fundContributions: Map<string, number>;
  fxContribution: number;
  portfolioReturn: number;
  auditLog: string[];
}

export async function computeDailyAttribution(
  portfolioId: string,
  fromDate: string,
  toDate: string,
  fundDataMap: Map<string, any>,
): Promise<DailyAttributionResult> {
  const audit: string[] = [];
  audit.push(`=== DAILY ATTRIBUTION ${fromDate} → ${toDate} ===`);

  const portfolio = await storage.getPortfolio(portfolioId);
  if (!portfolio) return { fundContributions: new Map(), fxContribution: 0, portfolioReturn: 0, auditLog: audit };

  const portfolioCurrency = portfolio.currency || "CLP";
  const holdings = await storage.getHoldings(portfolioId);
  const allTx = await storage.getTransactions(portfolioId);
  const sortedTx = [...allTx].sort((a, b) => a.date.localeCompare(b.date));

  const uniqueFoRuns = new Set(holdings.map(h => h.foRun));
  const cuotaMap = new Map<string, { date: string; price: number }[]>();
  const earliestTx = sortedTx.length > 0 ? sortedTx[0].date : fromDate;

  const attrSerieNames = new Map<number, Set<string>>();
  for (const h of holdings) {
    if (!attrSerieNames.has(h.foRun)) attrSerieNames.set(h.foRun, new Set());
    attrSerieNames.get(h.foRun)!.add(h.serie);
  }
  for (const tx of sortedTx) {
    if (!attrSerieNames.has(tx.foRun)) attrSerieNames.set(tx.foRun, new Set());
    attrSerieNames.get(tx.foRun)!.add(tx.serie);
  }

  for (const foRun of uniqueFoRuns) {
    try {
      const series = await getValorCuota(foRun, null, earliestTx, toDate);
      for (const s of series) {
        cuotaMap.set(`${foRun}-${s.serieName}`, s.days);
      }
      const aSeries = attrSerieNames.get(foRun);
      if (aSeries) {
        for (const aSerie of aSeries) {
          const aKey = `${foRun}-${aSerie}`;
          if (!cuotaMap.has(aKey)) {
            const aUpper = aSerie.toUpperCase().trim();
            const match = series.find(s => {
              const cmfUpper = s.serieName.toUpperCase().trim();
              return cmfUpper === aUpper || aUpper.startsWith(cmfUpper) || cmfUpper.startsWith(aUpper);
            });
            if (match) {
              cuotaMap.set(aKey, match.days);
              audit.push(`Mapped cuota ${foRun}-${match.serieName} → ${aKey}`);
            }
          }
        }
      }
    } catch (err) {
      audit.push(`ERROR cuota foRun=${foRun}: ${(err as Error).message}`);
    }
  }

  const needsFX = holdings.some(h => {
    const fund = fundDataMap.get(`${h.foRun}-${h.serie}`);
    return (fund?.moneda || "CLP") !== portfolioCurrency;
  });

  const needsTPlus1 = portfolioCurrency === "CLP" && holdings.some(h => {
    const fund = fundDataMap.get(`${h.foRun}-${h.serie}`);
    return (fund?.moneda || "CLP") === "USD";
  });

  let dolarData: DolarHistorico[] = [];
  if (needsFX) {
    try {
      const fxEndDate = needsTPlus1 ? addDaysStr(toDate, 7) : toDate;
      dolarData = await getDolarHistorico(earliestTx, fxEndDate);
    } catch {}
  }

  const allDates = new Set<string>();
  for (const [, days] of cuotaMap) {
    for (const d of days) {
      if (d.date >= earliestTx && d.date <= toDate) allDates.add(d.date);
    }
  }
  const dateList = Array.from(allDates).sort();
  const reportEndDate = toDate;

  const positions = new Map<string, FundPosition>();
  let txIdx = 0;

  const fundContribAccum = new Map<string, number>();
  let fxContribAccum = 0;
  let cumulativeReturn = 0;
  let compoundFactor = 1;
  let prevDate: string | null = null;
  let initialized = false;
  let inPeriod = false;

  for (const date of dateList) {
    if (date > toDate) break;
    const isLast = (date === dateList[dateList.length - 1]) && (date <= reportEndDate);

    if (initialized && prevDate && positions.size > 0 && date >= fromDate) {
      inPeriod = true;
      let totalValuePrev = 0;
      const posData: { key: string; wLocal: number; rLocal: number; rTotal: number }[] = [];

      for (const [key, pos] of positions) {
        if (pos.units <= 0) continue;
        const days = cuotaMap.get(key);
        if (!days) continue;

        const pricePrev = findPrice(days, prevDate);
        const priceToday = findPrice(days, date);
        if (!pricePrev || !priceToday || pricePrev <= 0) continue;

        const rLocal = (priceToday / pricePrev) - 1;
        if (!isFinite(rLocal) || isNaN(rLocal)) continue;

        const vPrev = posValueInPortfolioCurrencyEx(pos.units, pricePrev, pos.moneda, portfolioCurrency, dolarData, prevDate, false, needsTPlus1);
        const vToday = posValueInPortfolioCurrencyEx(pos.units, priceToday, pos.moneda, portfolioCurrency, dolarData, date, isLast, needsTPlus1);
        if (vPrev.value <= 0) continue;

        const rTotal = (vToday.value / vPrev.value) - 1;
        if (!isFinite(rTotal) || isNaN(rTotal)) continue;

        totalValuePrev += vPrev.value;
        posData.push({ key, wLocal: vPrev.value, rLocal, rTotal });
      }

      if (totalValuePrev > 0) {
        let RL_t = 0;
        let R_portfolio_t = 0;

        const L_t = compoundFactor;

        for (const p of posData) {
          const w = p.wLocal / totalValuePrev;
          const cLocal = w * p.rLocal;

          RL_t += cLocal;
          R_portfolio_t += w * p.rTotal;

          const prev = fundContribAccum.get(p.key) || 0;
          fundContribAccum.set(p.key, prev + cLocal * L_t * 100);
        }

        const EFX_t = R_portfolio_t - RL_t;
        fxContribAccum += EFX_t * L_t * 100;

        compoundFactor *= (1 + R_portfolio_t);
        cumulativeReturn = (compoundFactor - 1) * 100;
      }
    } else if (initialized && prevDate && positions.size > 0 && date < fromDate) {
    }

    while (txIdx < sortedTx.length && sortedTx[txIdx].date <= date) {
      const tx = sortedTx[txIdx];
      const fundKey = `${tx.foRun}-${tx.serie}`;
      const fund = fundDataMap.get(fundKey);
      const serieMoneda = fund?.moneda || "CLP";
      const cuotaDays = cuotaMap.get(fundKey);
      const cuotaPrice = cuotaDays ? findPrice(cuotaDays, tx.date) : null;

      if (cuotaPrice && cuotaPrice > 0) {
        const txAmount = parseFloat(tx.amount);
        const fundUnits = txAmount / cuotaPrice;

        if (tx.type === "buy") {
          const existing = positions.get(fundKey);
          if (existing) existing.units += fundUnits;
          else positions.set(fundKey, { foRun: tx.foRun, serie: tx.serie, units: fundUnits, moneda: serieMoneda });
          if (!initialized) initialized = true;
        } else if (tx.type === "sell") {
          const existing = positions.get(fundKey);
          if (existing) {
            existing.units -= fundUnits;
            if (existing.units < 0.0001) positions.delete(fundKey);
          }
        }
      }
      txIdx++;
    }

    prevDate = date;
  }

  audit.push(`--- DAILY ATTRIBUTION RESULTS ---`);
  let sumFundContrib = 0;
  for (const [key, val] of fundContribAccum) {
    audit.push(`${key}: C_local = ${val.toFixed(4)}%`);
    sumFundContrib += val;
  }
  const linkedTotal = sumFundContrib + fxContribAccum;
  const residual = linkedTotal - cumulativeReturn;
  audit.push(`Σ C_local = ${sumFundContrib.toFixed(4)}%`);
  audit.push(`FX_Contribution = ${fxContribAccum.toFixed(4)}%`);
  audit.push(`Σ total (linked) = ${linkedTotal.toFixed(4)}%`);
  audit.push(`Cumulative portfolio return = ${cumulativeReturn.toFixed(4)}%`);
  audit.push(`Linking factor residual = ${residual.toFixed(10)}%`);

  return {
    fundContributions: fundContribAccum,
    fxContribution: fxContribAccum,
    portfolioReturn: cumulativeReturn,
    auditLog: audit,
  };
}
