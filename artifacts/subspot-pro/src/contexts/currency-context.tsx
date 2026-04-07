import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo } from "react";

type CurrencyConfig = {
  primary: string;
  secondary: string;
  exchangeRate: number;
};

interface CurrencyContextValue {
  currency: string;
  symbol: string;
  setCurrency: (c: string) => void;
  toggle: () => void;
  convert: (primaryAmount: number) => number;
  formatPrice: (primaryAmount: number, decimals?: number) => string;
  config: CurrencyConfig;
  setConfig: (cfg: CurrencyConfig) => void;
}

const STORAGE_KEY = "subspot_currency";
const MANUAL_KEY = "subspot_currency_manual";

const CURRENCY_SYMBOLS: Record<string, string> = {
  BDT: "৳",
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
  JPY: "¥",
  CNY: "¥",
  KRW: "₩",
  CAD: "C$",
  AUD: "A$",
  SGD: "S$",
  MYR: "RM",
  THB: "฿",
  PHP: "₱",
  PKR: "₨",
  SAR: "﷼",
  AED: "د.إ",
  TRY: "₺",
  RUB: "₽",
  BRL: "R$",
};

function getSymbol(code: string): string {
  return CURRENCY_SYMBOLS[code] || code;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [config, setConfigState] = useState<CurrencyConfig>(() => ({
    primary: "BDT",
    secondary: "USD",
    exchangeRate: 120,
  }));

  const [currency, setCurrencyState] = useState<string>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved || "BDT";
  });

  const [configLoaded, setConfigLoaded] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("auth_token");
    if (!token) {
      setConfigLoaded(true);
      return;
    }
    const base = import.meta.env.BASE_URL.replace(/\/$/, "");
    fetch(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data) return;
        const cfg: CurrencyConfig = {
          primary: data.primaryCurrency || "BDT",
          secondary: data.secondaryCurrency || "USD",
          exchangeRate: data.exchangeRate || 120,
        };
        setConfigState(cfg);

        const isManual = localStorage.getItem(MANUAL_KEY) === "1";
        if (isManual) {
          const saved = localStorage.getItem(STORAGE_KEY);
          if (saved && saved !== cfg.primary && saved !== cfg.secondary) {
            setCurrencyState(cfg.primary);
            localStorage.setItem(STORAGE_KEY, cfg.primary);
            localStorage.removeItem(MANUAL_KEY);
          }
        }
      })
      .catch(() => {})
      .finally(() => setConfigLoaded(true));
  }, []);

  useEffect(() => {
    if (!configLoaded) return;
    const isManual = localStorage.getItem(MANUAL_KEY) === "1";
    if (isManual) return;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && (saved === config.primary || saved === config.secondary)) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("https://ipapi.co/json/", { signal: AbortSignal.timeout(5000) });
        if (cancelled) return;
        const data = await res.json();
        if (cancelled) return;
        const detectedCode = data.country_code === "BD" ? config.primary : config.secondary;
        setCurrencyState(detectedCode);
        localStorage.setItem(STORAGE_KEY, detectedCode);
      } catch {
      }
    })();
    return () => { cancelled = true; };
  }, [configLoaded, config.primary, config.secondary]);

  const setCurrency = useCallback((c: string) => {
    setCurrencyState(c);
    localStorage.setItem(STORAGE_KEY, c);
    localStorage.setItem(MANUAL_KEY, "1");
  }, []);

  const toggle = useCallback(() => {
    setCurrency(currency === config.primary ? config.secondary : config.primary);
  }, [currency, config.primary, config.secondary, setCurrency]);

  const convert = useCallback((primaryAmount: number) => {
    if (currency === config.primary) return primaryAmount;
    return primaryAmount / config.exchangeRate;
  }, [currency, config.primary, config.exchangeRate]);

  const formatPrice = useCallback((primaryAmount: number, decimals?: number) => {
    const sym = getSymbol(currency);
    const converted = currency === config.primary ? primaryAmount : primaryAmount / config.exchangeRate;
    const dec = decimals ?? (currency === config.primary ? 2 : 2);
    return `${sym}${converted.toFixed(dec)}`;
  }, [currency, config.primary, config.exchangeRate]);

  const setConfig = useCallback((cfg: CurrencyConfig) => {
    setConfigState(cfg);
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && saved !== cfg.primary && saved !== cfg.secondary) {
      setCurrencyState(cfg.primary);
      localStorage.setItem(STORAGE_KEY, cfg.primary);
      localStorage.removeItem(MANUAL_KEY);
    }
  }, []);

  const value = useMemo<CurrencyContextValue>(() => ({
    currency,
    symbol: getSymbol(currency),
    setCurrency,
    toggle,
    convert,
    formatPrice,
    config,
    setConfig,
  }), [currency, setCurrency, toggle, convert, formatPrice, config, setConfig]);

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
