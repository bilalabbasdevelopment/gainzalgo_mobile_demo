import { useEffect, useState } from 'react';
import { connectMiniTickers } from '../services/websocket';

export function useSymbolPrices(symbols: string[]) {
  const [prices, setPrices] = useState<Record<string, number>>({});
  const key = Array.from(new Set(symbols.map((symbol) => symbol.toUpperCase())))
    .sort()
    .join(',');

  useEffect(() => {
    const list = key ? key.split(',') : [];
    if (list.length === 0) return undefined;
    return connectMiniTickers(list, (symbol, price) => {
      setPrices((current) => (current[symbol] === price ? current : { ...current, [symbol]: price }));
    });
  }, [key]);

  return prices;
}
