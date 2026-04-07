import { useCurrency } from "@/contexts/currency-context";

interface CurrencyToggleProps {
  compact?: boolean;
  className?: string;
}

export function CurrencyToggle({ compact = false, className = "" }: CurrencyToggleProps) {
  const { currency, toggle, config, symbol } = useCurrency();
  const isPrimary = currency === config.primary;

  if (compact) {
    return (
      <button
        onClick={toggle}
        title={`Switch to ${isPrimary ? config.secondary : config.primary}`}
        className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold transition-all duration-200 border ${
          isPrimary
            ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25"
            : "bg-blue-500/15 border-blue-500/30 text-blue-300 hover:bg-blue-500/25"
        } ${className}`}
      >
        <span className="text-sm">{symbol}</span>
        <span>{currency}</span>
      </button>
    );
  }

  return (
    <button
      onClick={toggle}
      title={`Switch to ${isPrimary ? config.secondary : config.primary}`}
      className={`relative flex items-center w-[72px] h-7 rounded-full p-0.5 transition-all duration-300 border ${
        isPrimary
          ? "bg-emerald-500/10 border-emerald-500/30"
          : "bg-blue-500/10 border-blue-500/30"
      } ${className}`}
    >
      <div
        className={`absolute w-8 h-6 rounded-full transition-all duration-300 ${
          isPrimary
            ? "left-0.5 bg-emerald-500/30"
            : "left-[calc(100%-2.125rem)] bg-blue-500/30"
        }`}
      />
      <span className={`relative z-10 flex-1 text-center text-[11px] font-bold transition-colors ${
        isPrimary ? "text-emerald-300" : "text-slate-500"
      }`}>{config.primary}</span>
      <span className={`relative z-10 flex-1 text-center text-[11px] font-bold transition-colors ${
        !isPrimary ? "text-blue-300" : "text-slate-500"
      }`}>{config.secondary}</span>
    </button>
  );
}
