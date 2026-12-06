import { Candle } from '../types/market';

/**
 * Proprietary GainzAlgo buy/sell markers are not available in this project.
 * A real integration would call GainzAlgo's indicator engine or a licensed API
 * and return those results. This provider intentionally returns no signals.
 */
export interface GainzSignal {
  time: number;
  side: 'buy' | 'sell';
  takeProfit: number;
  stopLoss: number;
}

export interface SignalProvider {
  getSignals(candles: Candle[]): Promise<GainzSignal[]>;
}

export const unavailableSignalProvider: SignalProvider = {
  async getSignals() {
    return [];
  },
};
