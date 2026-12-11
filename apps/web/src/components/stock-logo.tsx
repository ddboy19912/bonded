/** Tickers with a logo in public/brand/stocks (see the README there for sources and licences). */
export const STOCK_LOGOS: ReadonlySet<string> = new Set([
  "AAPL",
  "MSFT",
  "NVDA",
  "AMZN",
  "GOOGL",
  "META",
  "TSLA",
  "JPM",
  "NFLX",
]);

/**
 * A stock's logo on a small white chip, the way brokerage apps show them. A ticker without a logo
 * gets its first letter instead.
 */
export function StockLogo({ symbol, size = 20 }: { symbol: string; size?: number }) {
  const has = STOCK_LOGOS.has(symbol);
  return (
    <span
      className="stock-logo"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.5) }}
      aria-hidden
    >
      {has ? (
        <img src={`/brand/stocks/${symbol.toLowerCase()}.svg`} alt="" draggable={false} />
      ) : (
        symbol.slice(0, 1)
      )}
    </span>
  );
}

/** A ticker with its logo in front. */
export function Ticker({ symbol, size }: { symbol: string; size?: number }) {
  return (
    <span className="ticker">
      <StockLogo symbol={symbol} size={size} />
      <span>{symbol}</span>
    </span>
  );
}
