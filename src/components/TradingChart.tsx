import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { Signal } from '../../shared/signals';
import { CHART_HTML } from '../constants/chartHtml';
import { CHART_LABEL } from '../constants/market';
import { radius, theme } from '../constants/theme';
import { Candle } from '../types/market';
import { AppText } from './ui';

export interface ChartPriceLine {
  price: number;
  title: string;
  color: string;
  dashed?: boolean;
}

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
  /** What a screen reader announces for the chart, e.g. timeframe, last close and latest signal. */
  summary: string;
  /** Changing this replaces the whole series instead of streaming updates. */
  resetKey: string;
  loading: boolean;
  markers: Signal[];
  lines: ChartPriceLine[];
  onCrosshair: (time: number | null) => void;
  onCandleClick: (time: number) => void;
}

export function TradingChart({ candles, summary, resetKey, loading, markers, lines, onCrosshair, onCandleClick }: Props) {
  const webRef = useRef<WebView<object>>(null);
  const appliedRef = useRef<AppliedChart | null>(null);
  const [ready, setReady] = useState(false);
  const [chartError, setChartError] = useState<string | null>(null);

  const send = (message: object) => {
    webRef.current?.injectJavaScript(`window.__onMessage && window.__onMessage(${JSON.stringify(message)}); true;`);
  };

  useEffect(() => {
    if (!ready) return;
    const last = candles[candles.length - 1];
    const previous = appliedRef.current;
    const sameSeries = previous?.key === resetKey;

    if (!last) {
      if (previous) send({ type: 'setData', candles: [], fit: 'fit' });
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
      // History changed (backfill or replay step back): replace without moving the view.
      send({ type: 'setData', candles, fit: 'none' });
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

  const markersKey = markers.map((signal) => `${signal.time}${signal.side}`).join(',');
  useEffect(() => {
    if (ready) send({ type: 'markers', markers });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, markersKey]);

  const linesKey = JSON.stringify(lines);
  useEffect(() => {
    if (ready) send({ type: 'lines', lines });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, linesKey]);

  return (
    <View style={styles.wrap} accessible accessibilityRole="image" accessibilityLabel={summary}>
      <WebView<object>
        ref={webRef}
        originWhitelist={['*']}
        source={{ html: CHART_HTML }}
        onMessage={(event) => {
          try {
            const message = JSON.parse(event.nativeEvent.data) as { type: string; time?: number | null; message?: string };
            if (message.type === 'ready') setReady(true);
            if (message.type === 'chartError') setChartError(message.message ?? 'The chart could not start.');
            if (message.type === 'crosshair') onCrosshair(message.time ?? null);
            if (message.type === 'candleClick' && message.time != null) onCandleClick(message.time);
          } catch {
            // Ignore anything that is not one of our messages.
          }
        }}
        javaScriptEnabled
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
          <ActivityIndicator color={theme.accent} />
          <AppText style={styles.loadingText}>Loading {CHART_LABEL}</AppText>
        </View>
      ) : null}
      {chartError ? <AppText style={styles.error}>{chartError}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.bg },
  web: { flex: 1, backgroundColor: theme.bg },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(5, 5, 8, 0.72)',
  },
  loadingText: { color: theme.muted, fontSize: 13 },
  error: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    color: theme.danger,
    backgroundColor: theme.floating,
    padding: 10,
    borderRadius: radius.small,
    overflow: 'hidden',
  },
});
