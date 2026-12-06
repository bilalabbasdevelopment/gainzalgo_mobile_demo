import { TIMEFRAMES } from '../constants/market';

export type Timeframe = (typeof TIMEFRAMES)[number];

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}
