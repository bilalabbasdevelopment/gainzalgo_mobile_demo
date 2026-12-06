import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { CHART_HTML } from '../constants/chartHtml';
import { theme } from '../constants/theme';
import { Candle } from '../types/market';

interface AppliedChart {
  key: string;
  length: number;
  time: number;
  close: number;
  high: number;
  low: number;
  volume: number;
}

interface Props {
  candles: Candle[];
  resetKey: string;
  loading: boolean;
  onCrosshair: (time: number | null) => void;
  onCandleClick: (time: number) => void;
}

export function TradingChart({ candles, resetKey, loading, onCrosshair, onCandleClick }: Props) {
  const webRef = useRef<WebView<object>>(null);
  const appliedRef = useRef<AppliedChart | null>(null);
  const [ready, setReady] = useState(false);
  const [chartError, setChartError] = useState<string | null>(null);

  const send = (message: object) => {
    webRef.current?.injectJavaScript(
      `window.__onMessage && window.__onMessage(${JSON.stringify(message)}); true;`,
    );
  };

  useEffect(() => {
    if (!ready) return;
    const last = candles[candles.length - 1];
    const previous = appliedRef.current;
    const sameSeries = previous?.key === resetKey;

    if (!last) {
      send({ type: 'setData', candles: [], fit: 'fit' });
      appliedRef.current = null;
      return;
    }

    const unchanged =
      sameSeries &&
      previous.length === candles.length &&
      previous.time === last.time &&
      previous.close === last.close &&
      previous.high === last.high &&
      previous.low === last.low &&
      previous.volume === last.volume;
    if (unchanged) return;

    if (!sameSeries || !previous) {
      send({ type: 'setData', candles, fit: resetKey.startsWith('replay') ? 'end' : 'fit' });
    } else if (candles.length === previous.length + 1 && last.time > previous.time) {
      send({ type: 'update', candle: last });
    } else if (candles.length === previous.length && last.time === previous.time) {
      send({ type: 'update', candle: last });
    } else {
      send({ type: 'setData', candles, fit: 'end' });
    }

    appliedRef.current = {
      key: resetKey,
      length: candles.length,
      time: last.time,
      close: last.close,
      high: last.high,
      low: last.low,
      volume: last.volume,
    };
  }, [candles, ready, resetKey]);

  return (
    <View style={styles.wrap}>
      <WebView<object>
        ref={webRef}
        originWhitelist={['*']}
        source={{ html: CHART_HTML }}
        onMessage={(event) => {
          try {
            const message = JSON.parse(event.nativeEvent.data) as {
              type: string;
              time?: number | null;
              message?: string;
            };
            if (message.type === 'ready') setReady(true);
            if (message.type === 'chartError') setChartError(message.message ?? 'Chart failed to load');
            if (message.type === 'crosshair') onCrosshair(message.time ?? null);
            if (message.type === 'candleClick' && message.time != null) onCandleClick(message.time);
          } catch {
            setChartError('Chart message could not be read.');
          }
        }}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        setSupportMultipleWindows={false}
        androidLayerType="hardware"
        style={styles.web}
        containerStyle={styles.web}
      />
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={theme.green} />
          <Text style={styles.loadingText}>Loading BTC/USDT</Text>
        </View>
      ) : null}
      {chartError ? <Text style={styles.error}>{chartError}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.chart },
  web: { flex: 1, backgroundColor: theme.chart },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(7, 8, 10, 0.72)',
  },
  loadingText: { color: theme.muted, fontSize: 13 },
  error: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    color: theme.danger,
    backgroundColor: 'rgba(18, 20, 23, 0.92)',
    padding: 10,
    borderRadius: 8,
    overflow: 'hidden',
  },
});
