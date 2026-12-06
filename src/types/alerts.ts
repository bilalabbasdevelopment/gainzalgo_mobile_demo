export type AlertCondition = 'crosses_above' | 'crosses_below' | 'reaches';

export interface Instrument {
  symbol: string;
  base: string;
  quote: string;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  condition: AlertCondition;
  price: number;
  enabled: boolean;
  createdAt: number;
  triggeredAt: number | null;
  lastDelivery: string | null;
}

export interface DestinationConfig {
  email: string;
  emailConfirmed: boolean;
  discordWebhookUrl: string;
}

export interface AppData {
  instruments: Instrument[];
  alerts: PriceAlert[];
  destinations: DestinationConfig;
  deviceId: string;
}

export type AlertTab = 'chart' | 'all' | 'destinations';
