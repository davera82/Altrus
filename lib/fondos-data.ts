export interface FondoMutuo {
  id: string;
  nombre: string;
  agf: string;
  categoria: "Accionario" | "Deuda" | "Balanceado";
  tac: number;
  riesgo: "Bajo" | "Medio" | "Alto" | "Muy Alto";
  focoInversion: string;
  moneda: string;
  patrimonio: string;
  serieDescripcion: string;
  rentabilidad30d: number;
  rentabilidad1y: number;
  rentabilidadYTD: number;
  volatilidadAnual: number;
  rentabilidadHistorica: number[];
}

export const AGFS = [
  "Todos",
  "Fintual",
  "Banchile",
  "BICE",
  "BTG Pactual",
  "Santander",
  "Scotia",
  "Itau",
  "Security",
] as const;

export const CATEGORIAS = [
  "Todas",
  "Accionario",
  "Deuda",
  "Balanceado",
] as const;

export const fondosData: FondoMutuo[] = [
  {
    id: "1",
    nombre: "Risky Norris",
    agf: "Fintual",
    categoria: "Accionario",
    tac: 1.19,
    riesgo: "Alto",
    focoInversion: "Accionario Global (EE.UU., Europa, Asia)",
    moneda: "CLP",
    patrimonio: "$185.200 MM",
    serieDescripcion: "Serie APV / Cuenta 2",
    rentabilidad30d: 3.42,
    rentabilidad1y: 18.75,
    rentabilidadYTD: 8.12,
    volatilidadAnual: 14.8,
    rentabilidadHistorica: [2.1, 1.8, -0.5, 3.2, 2.8, 1.9, -1.2, 4.1, 2.5, 1.6, 3.4, 2.2],
  },
  {
    id: "2",
    nombre: "Seleccion Acciones Chilenas",
    agf: "Banchile",
    categoria: "Accionario",
    tac: 1.5,
    riesgo: "Alto",
    focoInversion: "Renta Variable Local (IPSA)",
    moneda: "CLP",
    patrimonio: "$92.800 MM",
    serieDescripcion: "Serie Clasica",
    rentabilidad30d: 2.87,
    rentabilidad1y: 12.34,
    rentabilidadYTD: 5.43,
    volatilidadAnual: 16.2,
    rentabilidadHistorica: [1.5, 2.3, -1.8, 2.1, 3.5, -0.6, 1.9, 2.8, 1.2, 3.1, 2.9, 0.8],
  },
  {
    id: "3",
    nombre: "Deuda Local",
    agf: "BTG Pactual",
    categoria: "Deuda",
    tac: 0.6,
    riesgo: "Bajo",
    focoInversion: "Renta Fija Nacional (Bonos, Depositos)",
    moneda: "CLP",
    patrimonio: "$320.500 MM",
    serieDescripcion: "Serie A",
    rentabilidad30d: 0.52,
    rentabilidad1y: 5.83,
    rentabilidadYTD: 2.91,
    volatilidadAnual: 2.1,
    rentabilidadHistorica: [0.4, 0.5, 0.3, 0.6, 0.5, 0.4, 0.5, 0.6, 0.4, 0.5, 0.5, 0.4],
  },
  {
    id: "4",
    nombre: "Estrategia Agresiva",
    agf: "BICE",
    categoria: "Accionario",
    tac: 1.8,
    riesgo: "Muy Alto",
    focoInversion: "Accionario Global + Emergentes",
    moneda: "USD",
    patrimonio: "$45.100 MM",
    serieDescripcion: "Serie B",
    rentabilidad30d: 4.15,
    rentabilidad1y: 22.41,
    rentabilidadYTD: 10.87,
    volatilidadAnual: 19.5,
    rentabilidadHistorica: [3.2, -1.5, 4.8, 2.1, -2.3, 5.1, 1.8, 3.6, -0.9, 4.2, 3.8, 2.5],
  },
  {
    id: "5",
    nombre: "Renta Chilena Balanceado",
    agf: "Santander",
    categoria: "Balanceado",
    tac: 1.25,
    riesgo: "Medio",
    focoInversion: "Mix Renta Fija y Variable Chile",
    moneda: "CLP",
    patrimonio: "$156.700 MM",
    serieDescripcion: "Serie Inversionista",
    rentabilidad30d: 1.68,
    rentabilidad1y: 9.56,
    rentabilidadYTD: 4.23,
    volatilidadAnual: 8.4,
    rentabilidadHistorica: [1.0, 0.8, -0.3, 1.5, 1.2, 0.6, 0.9, 1.4, 0.7, 1.1, 1.7, 0.5],
  },
  {
    id: "6",
    nombre: "Deposito Plus",
    agf: "Scotia",
    categoria: "Deuda",
    tac: 0.45,
    riesgo: "Bajo",
    focoInversion: "Depositos a Plazo y Money Market",
    moneda: "CLP",
    patrimonio: "$410.300 MM",
    serieDescripcion: "Serie Universal",
    rentabilidad30d: 0.38,
    rentabilidad1y: 4.52,
    rentabilidadYTD: 2.15,
    volatilidadAnual: 0.8,
    rentabilidadHistorica: [0.3, 0.4, 0.3, 0.4, 0.3, 0.4, 0.4, 0.3, 0.4, 0.4, 0.3, 0.4],
  },
  {
    id: "7",
    nombre: "Moderate Pitt",
    agf: "Fintual",
    categoria: "Balanceado",
    tac: 1.04,
    riesgo: "Medio",
    focoInversion: "Balanceado Global (60/40)",
    moneda: "CLP",
    patrimonio: "$98.400 MM",
    serieDescripcion: "Serie APV",
    rentabilidad30d: 1.23,
    rentabilidad1y: 8.91,
    rentabilidadYTD: 3.95,
    volatilidadAnual: 7.2,
    rentabilidadHistorica: [0.8, 0.6, 0.2, 1.1, 0.9, 0.5, 0.7, 1.2, 0.6, 0.9, 1.2, 0.4],
  },
  {
    id: "8",
    nombre: "Bonos Corporativos",
    agf: "Itau",
    categoria: "Deuda",
    tac: 0.75,
    riesgo: "Bajo",
    focoInversion: "Bonos Corporativos Investment Grade",
    moneda: "UF",
    patrimonio: "$78.600 MM",
    serieDescripcion: "Serie Preferente",
    rentabilidad30d: 0.61,
    rentabilidad1y: 6.42,
    rentabilidadYTD: 3.18,
    volatilidadAnual: 3.2,
    rentabilidadHistorica: [0.5, 0.6, 0.4, 0.5, 0.6, 0.5, 0.5, 0.6, 0.5, 0.5, 0.6, 0.5],
  },
  {
    id: "9",
    nombre: "Acciones Globales",
    agf: "Security",
    categoria: "Accionario",
    tac: 1.65,
    riesgo: "Alto",
    focoInversion: "Accionario Desarrollado (MSCI World)",
    moneda: "USD",
    patrimonio: "$62.100 MM",
    serieDescripcion: "Serie A",
    rentabilidad30d: 2.95,
    rentabilidad1y: 16.28,
    rentabilidadYTD: 7.35,
    volatilidadAnual: 13.6,
    rentabilidadHistorica: [2.0, 1.5, -0.8, 2.8, 2.3, 1.2, -0.5, 3.5, 2.0, 1.3, 2.9, 1.8],
  },
  {
    id: "10",
    nombre: "Balanceado Conservador",
    agf: "BTG Pactual",
    categoria: "Balanceado",
    tac: 0.85,
    riesgo: "Bajo",
    focoInversion: "Mixto Conservador (80% RF / 20% RV)",
    moneda: "CLP",
    patrimonio: "$134.200 MM",
    serieDescripcion: "Serie I",
    rentabilidad30d: 0.72,
    rentabilidad1y: 6.15,
    rentabilidadYTD: 2.85,
    volatilidadAnual: 3.8,
    rentabilidadHistorica: [0.5, 0.6, 0.2, 0.7, 0.6, 0.4, 0.5, 0.7, 0.5, 0.6, 0.7, 0.4],
  },
  {
    id: "11",
    nombre: "Renta Futura",
    agf: "Santander",
    categoria: "Deuda",
    tac: 0.55,
    riesgo: "Bajo",
    focoInversion: "Renta Fija Mediano Plazo UF",
    moneda: "UF",
    patrimonio: "$245.800 MM",
    serieDescripcion: "Serie Ejecutiva",
    rentabilidad30d: 0.48,
    rentabilidad1y: 5.21,
    rentabilidadYTD: 2.55,
    volatilidadAnual: 1.9,
    rentabilidadHistorica: [0.4, 0.4, 0.3, 0.5, 0.4, 0.4, 0.5, 0.5, 0.4, 0.4, 0.5, 0.4],
  },
  {
    id: "12",
    nombre: "Chile Activo",
    agf: "BICE",
    categoria: "Accionario",
    tac: 1.42,
    riesgo: "Alto",
    focoInversion: "Acciones Chilenas Mid & Large Cap",
    moneda: "CLP",
    patrimonio: "$38.900 MM",
    serieDescripcion: "Serie Classic",
    rentabilidad30d: 3.18,
    rentabilidad1y: 14.62,
    rentabilidadYTD: 6.78,
    volatilidadAnual: 15.1,
    rentabilidadHistorica: [1.8, 2.5, -1.2, 2.6, 3.2, -0.4, 1.6, 3.0, 1.4, 2.8, 3.2, 1.0],
  },
];

export function getTopPerformers(count: number = 5): FondoMutuo[] {
  return [...fondosData]
    .sort((a, b) => b.rentabilidad30d - a.rentabilidad30d)
    .slice(0, count);
}

export function getFondoById(id: string): FondoMutuo | undefined {
  return fondosData.find((f) => f.id === id);
}

export function filterFondos(
  agf: string,
  categoria: string,
  search: string
): FondoMutuo[] {
  return fondosData.filter((f) => {
    const matchAgf = agf === "Todos" || f.agf === agf;
    const matchCat = categoria === "Todas" || f.categoria === categoria;
    const matchSearch =
      !search ||
      f.nombre.toLowerCase().includes(search.toLowerCase()) ||
      f.agf.toLowerCase().includes(search.toLowerCase());
    return matchAgf && matchCat && matchSearch;
  });
}

export function getRiskColor(riesgo: string, isDark: boolean): string {
  switch (riesgo) {
    case "Bajo":
      return isDark ? "#34D399" : "#10B981";
    case "Medio":
      return isDark ? "#FBBF24" : "#F59E0B";
    case "Alto":
      return isDark ? "#F87171" : "#EF4444";
    case "Muy Alto":
      return isDark ? "#EF4444" : "#DC2626";
    default:
      return isDark ? "#94A3B8" : "#64748B";
  }
}

export const MESES = [
  "Ene", "Feb", "Mar", "Abr", "May", "Jun",
  "Jul", "Ago", "Sep", "Oct", "Nov", "Dic",
];
