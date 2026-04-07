import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo } from "react";

type CurrencyCode = "BDT" | "USD";

interface CurrencyContextValue {
  currency: CurrencyCode;
  symbol: string;
  setCurrency: (c: CurrencyCode) => void;
  toggle: () => void;
  convert: (bdtAmount: number) => number;
  formatPrice: (bdtAmount: number, decimals?: number) => string;
}

const RATE_BDT_TO_USD = 120;
const STORAGE_KEY = "subspot_currency";

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrencyState] = useState<CurrencyCode>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "BDT" || saved === "USD") return saved;
    return "BDT";
  });
  const [detected, setDetected] = useState(false);

  useEffect(() => {
    if (localStorage.getItem(STORAGE_KEY)) {
      setDetected(true);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("https://ipapi.co/json/", { signal: AbortSignal.timeout(5000) });
        if (cancelled) return;
        const data = await res.json();
        if (cancelled) return;
        const code: CurrencyCode = data.country_code === "BD" ? "BDT" : "USD";
        setCurrencyState(code);
        localStorage.setItem(STORAGE_KEY, code);
      } catch {
        // default to BDT on error
      } finally {
        if (!cancelled) setDetected(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const setCurrency = useCallback((c: CurrencyCode) => {
    setCurrencyState(c);
    localStorage.setItem(STORAGE_KEY, c);
  }, []);

  const toggle = useCallback(() => {
    setCurrency(currency === "BDT" ? "USD" : "BDT");
  }, [currency, setCurrency]);

  const convert = useCallback((bdtAmount: number) => {
    if (currency === "BDT") return bdtAmount;
    return bdtAmount / RATE_BDT_TO_USD;
  }, [currency]);

  const formatPrice = useCallback((bdtAmount: number, decimals?: number) => {
    const sym = currency === "BDT" ? "৳" : "$";
    const converted = currency === "BDT" ? bdtAmount : bdtAmount / RATE_BDT_TO_USD;
    const dec = decimals ?? (currency === "USD" ? 2 : 2);
    return `${sym}${converted.toFixed(dec)}`;
  }, [currency]);

  const value = useMemo<CurrencyContextValue>(() => ({
    currency,
    symbol: currency === "BDT" ? "৳" : "$",
    setCurrency,
    toggle,
    convert,
    formatPrice,
  }), [currency, setCurrency, toggle, convert, formatPrice]);

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error("useCurrency must be used within CurrencyProvider");
  return ctx;
}
