import AsyncStorage from '@react-native-async-storage/async-storage';
import { CHART_SYMBOL } from '../constants/market';
import { AppData, DestinationConfig, Instrument, PriceAlert } from '../types/alerts';

const KEY = 'gainzalgo.v1';

function createId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function defaultDestinations(): DestinationConfig {
  return { email: '', emailConfirmed: false, discordWebhookUrl: '' };
}

export function defaultAppData(): AppData {
  const btc: Instrument = { symbol: CHART_SYMBOL, base: 'BTC', quote: 'USDT' };
  return {
    instruments: [btc],
    alerts: [],
    destinations: defaultDestinations(),
    deviceId: createId(),
  };
}

function sanitize(raw: Partial<AppData> | null): AppData {
  const base = defaultAppData();
  if (!raw || typeof raw !== 'object') return base;
  const instruments = Array.isArray(raw.instruments)
    ? raw.instruments.filter((item): item is Instrument => Boolean(item?.symbol && item.base && item.quote))
    : base.instruments;
  const alerts = Array.isArray(raw.alerts)
    ? raw.alerts.filter((item): item is PriceAlert => Boolean(item?.id && item.symbol && item.condition && item.price))
    : [];
  return {
    instruments: instruments.length > 0 ? instruments : base.instruments,
    alerts,
    destinations: { ...base.destinations, ...(raw.destinations ?? {}) },
    deviceId: typeof raw.deviceId === 'string' && raw.deviceId.length > 8 ? raw.deviceId : base.deviceId,
  };
}

export async function loadAppData(): Promise<AppData> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return defaultAppData();
  try {
    return sanitize(JSON.parse(raw) as Partial<AppData>);
  } catch {
    return defaultAppData();
  }
}

export async function saveAppData(data: AppData): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(data));
}

export { createId };
