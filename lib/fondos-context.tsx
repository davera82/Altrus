import React, { createContext, useContext, useMemo, useState, useCallback, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { type CMFFondo, type CMFResponse, type FondoAgrupado, agruparFondos } from "@/lib/fondos-data";

interface FondosContextValue {
  fondos: CMFFondo[];
  fondosAgrupados: FondoAgrupado[];
  agfs: string[];
  categorias: string[];
  categoriasDetalle: string[];
  monedas: string[];
  fechaReporte: string;
  fechaCierre: string;
  fechaStats: string;
  totalFondosUnicos: number;
  totalAGFs: number;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
  compareList: FondoAgrupado[];
  addToCompare: (fondo: FondoAgrupado) => boolean;
  removeFromCompare: (foRun: number) => void;
  clearCompare: () => void;
}

const FondosContext = createContext<FondosContextValue | null>(null);

export function FondosProvider({ children }: { children: ReactNode }) {
  const { data, isLoading, isError, refetch } = useQuery<CMFResponse>({
    queryKey: ["/api/fondos"],
    staleTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
  });

  const fondosAgrupados = useMemo(
    () => agruparFondos(data?.fondos ?? []),
    [data?.fondos]
  );

  const [compareList, setCompareList] = useState<FondoAgrupado[]>([]);

  const addToCompare = useCallback((fondo: FondoAgrupado) => {
    let added = false;
    setCompareList((prev) => {
      if (prev.length >= 3 || prev.some((f) => f.foRun === fondo.foRun)) return prev;
      added = true;
      return [...prev, fondo];
    });
    return added;
  }, []);

  const removeFromCompare = useCallback((foRun: number) => {
    setCompareList((prev) => prev.filter((f) => f.foRun !== foRun));
  }, []);

  const clearCompare = useCallback(() => {
    setCompareList([]);
  }, []);

  const value = useMemo(
    () => ({
      fondos: data?.fondos ?? [],
      fondosAgrupados,
      agfs: data?.agfs ?? [],
      categorias: data?.categorias ?? [],
      categoriasDetalle: data?.categoriasDetalle ?? [],
      monedas: data?.monedas ?? [],
      fechaReporte: data?.fechaReporte ?? "",
      fechaCierre: data?.fechaCierre ?? "",
      fechaStats: data?.fechaStats ?? "",
      totalFondosUnicos: data?.totalFondosUnicos ?? 0,
      totalAGFs: data?.totalAGFs ?? 0,
      isLoading,
      isError,
      refetch,
      compareList,
      addToCompare,
      removeFromCompare,
      clearCompare,
    }),
    [data, fondosAgrupados, isLoading, isError, refetch, compareList, addToCompare, removeFromCompare, clearCompare]
  );

  return (
    <FondosContext.Provider value={value}>{children}</FondosContext.Provider>
  );
}

export function useFondos() {
  const context = useContext(FondosContext);
  if (!context) {
    throw new Error("useFondos must be used within a FondosProvider");
  }
  return context;
}

interface FondosInversionContextValue {
  fondos: CMFFondo[];
  fondosAgrupados: FondoAgrupado[];
  agfs: string[];
  categorias: string[];
  categoriasDetalle: string[];
  totalFondosUnicos: number;
  totalAGFs: number;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

const FondosInversionContext = createContext<FondosInversionContextValue | null>(null);

export function FondosInversionProvider({ children }: { children: ReactNode }) {
  const { data, isLoading, isError, refetch } = useQuery<CMFResponse>({
    queryKey: ["/api/fondos-inversion"],
    staleTime: 1000 * 60 * 60,
    refetchOnWindowFocus: false,
    retry: 2,
  });

  const fondosAgrupados = useMemo(
    () => agruparFondos(data?.fondos ?? []),
    [data?.fondos]
  );

  const value = useMemo(
    () => ({
      fondos: data?.fondos ?? [],
      fondosAgrupados,
      agfs: data?.agfs ?? [],
      categorias: data?.categorias ?? [],
      categoriasDetalle: data?.categoriasDetalle ?? [],
      totalFondosUnicos: data?.totalFondosUnicos ?? 0,
      totalAGFs: data?.totalAGFs ?? 0,
      isLoading,
      isError,
      refetch,
    }),
    [data, fondosAgrupados, isLoading, isError, refetch]
  );

  return (
    <FondosInversionContext.Provider value={value}>{children}</FondosInversionContext.Provider>
  );
}

export function useFondosInversion() {
  const context = useContext(FondosInversionContext);
  if (!context) {
    throw new Error("useFondosInversion must be used within a FondosInversionProvider");
  }
  return context;
}
