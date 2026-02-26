import { fetchFIList, fetchFICuotas, fetchFICartera, runFullScrape } from "./fi-scraper";

async function testListFetch() {
  console.log("=== TEST 1: Fetch fund list ===");
  const funds = await fetchFIList();
  console.log(`Total funds: ${funds.length}`);
  console.log(`FIRES: ${funds.filter((f) => f.tipo === "FIRES").length}`);
  console.log(`FINRE: ${funds.filter((f) => f.tipo === "FINRE").length}`);

  if (funds.length === 0) {
    console.log("FAIL: No funds found");
    return null;
  }

  console.log("\nSample funds:");
  for (const f of funds.slice(0, 5)) {
    console.log(`  ${f.rutNum} | ${f.nombre} | ${f.administradora} | ${f.tipo} | row=${f.cmfRow}`);
  }

  return funds;
}

async function testCuotasFetch(funds: any[]) {
  console.log("\n=== TEST 2: Fetch cuotas for first 3 funds ===");
  const testFunds = funds.slice(0, 3);

  for (const fund of testFunds) {
    try {
      const toDate = new Date();
      const fromDate = new Date(toDate.getTime() - 30 * 24 * 60 * 60 * 1000);
      const data = await fetchFICuotas(fund, fromDate, toDate);
      console.log(`\n${fund.nombre} (${fund.rutNum}):`);
      console.log(`  Entries: ${data.entries.length}`);
      if (data.entries.length > 0) {
        const first = data.entries[0];
        console.log(`  First: ${first.fecha} | Serie ${first.serie} | ${first.moneda} | VL=${first.valorLibro} | VE=${first.valorEconomico}`);
        const last = data.entries[data.entries.length - 1];
        console.log(`  Last:  ${last.fecha} | Serie ${last.serie} | ${last.moneda} | VL=${last.valorLibro} | VE=${last.valorEconomico}`);
      } else {
        console.log("  WARNING: No entries found");
      }
    } catch (err: any) {
      console.log(`  FAIL: ${err.message}`);
    }

    await new Promise((r) => setTimeout(r, 2000));
  }
}

async function testCarteraFetch(funds: any[]) {
  console.log("\n=== TEST 3: Fetch cartera for first 2 funds ===");
  const now = new Date();
  const quarters = [3, 6, 9, 12];
  let qMonth = quarters.filter((q) => q <= now.getMonth() + 1).pop();
  let qYear = now.getFullYear();
  if (!qMonth) {
    qMonth = 12;
    qYear -= 1;
  }
  const idx = quarters.indexOf(qMonth);
  if (idx > 0) {
    qMonth = quarters[idx - 1];
  } else {
    qMonth = 12;
    qYear -= 1;
  }
  const periodo = `${qYear}${qMonth.toString().padStart(2, "0")}`;

  console.log(`Using periodo: ${periodo}`);

  const testCarteraFunds = [
    funds.find((f) => f.rutNum === 9383) || funds[1],
    funds.find((f) => f.rutNum === 9368) || funds[4],
  ].filter(Boolean);

  for (const fund of testCarteraFunds) {
    try {
      const data = await fetchFICartera(fund.rutNum, periodo);
      console.log(`\n${fund.nombre} (${fund.rutNum}):`);
      console.log(`  Nacional holdings: ${data.nacional.length}`);
      console.log(`  Extranjera holdings: ${data.extranjera.length}`);
      if (data.nacional.length > 0) {
        const h = data.nacional[0];
        console.log(`  Sample nac: ${h.nemotecnico} | ${h.tipoInstrumento} | ${h.riesgo} | VCierre=${h.valorizacionCierre} | Mon=${h.monedaLiquidacion} | %Fondo=${h.pctActivoFondo}`);
      }
      if (data.extranjera.length > 0) {
        const h = data.extranjera[0];
        console.log(`  Sample ext: ${h.isinCusip} | ${h.nemotecnico} | ${h.nombreEmisor} | ${h.tipoInstrumento} | VCierre=${h.valorizacionCierre} | Mon=${h.monedaLiquidacion} | %Fondo=${h.pctActivoFondo}`);
      }
    } catch (err: any) {
      console.log(`  FAIL: ${err.message}`);
    }

    await new Promise((r) => setTimeout(r, 2000));
  }
}

async function main() {
  console.log("Starting FI Scraper Tests...\n");
  const startTime = Date.now();

  try {
    const funds = await testListFetch();
    if (!funds || funds.length === 0) {
      console.log("\nAborting: no funds found");
      return;
    }

    await testCuotasFetch(funds);
    await testCarteraFetch(funds);

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`\n=== All tests complete in ${elapsed}s ===`);
  } catch (err: any) {
    console.log(`\nFATAL ERROR: ${err.message}`);
    console.log(err.stack);
  }
}

main();
