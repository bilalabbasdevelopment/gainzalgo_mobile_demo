import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CHART_LABEL } from '../constants/market';
import { theme } from '../constants/theme';
import { Candle, Timeframe } from '../types/market';
import { formatPrice, formatVolume } from '../utils/format';
import { PriceDisplay } from './PriceDisplay';
import { TimeframeSelector } from './TimeframeSelector';

interface Props {
  price: number | null;
  changePercent: number | null;
  candle: Candle | null;
  timeframe: Timeframe;
  onTimeframe: (timeframe: Timeframe) => void;
  connected: boolean;
  live: boolean;
  replaySelecting: boolean;
  replayActive: boolean;
  alertsOpen: boolean;
  onReplay: () => void;
  onAlerts: () => void;
}

export function ChartHeader({
  price,
  changePercent,
  candle,
  timeframe,
  onTimeframe,
  connected,
  live,
  replaySelecting,
  replayActive,
  alertsOpen,
  onReplay,
  onAlerts,
}: Props) {
  const { width } = useWindowDimensions();
  const compact = width < 390;

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <View style={styles.top}>
        <View style={styles.identity}>
          <Text style={[styles.symbol, compact && styles.symbolCompact]} numberOfLines={1}>
            {CHART_LABEL}
          </Text>
          <PriceDisplay price={price} changePercent={changePercent} compact={compact} />
        </View>
        <Text
          style={[styles.link, { color: live && connected ? theme.candleUp : theme.faint }, compact && styles.linkCompact]}
          numberOfLines={1}
        >
          {live ? (connected ? 'Live' : 'Reconnecting') : 'Replay'}
        </Text>
      </View>

      {candle ? (
        <View style={styles.ohlcBlock}>
          <Text style={[styles.ohlc, compact && styles.ohlcCompact]} numberOfLines={2}>
            {`O ${formatPrice(candle.open)}  H ${formatPrice(candle.high)}  L ${formatPrice(candle.low)}  C ${formatPrice(candle.close)}`}
          </Text>
          <Text style={[styles.ohlc, styles.volume, compact && styles.ohlcCompact]} numberOfLines={1}>
            {`Vol ${formatVolume(candle.volume)}`}
          </Text>
        </View>
      ) : (
        <Text style={styles.ohlc}> </Text>
      )}

      <View style={styles.tools}>
        <View style={styles.timeframes}>
          <TimeframeSelector value={timeframe} onChange={onTimeframe} compact />
        </View>
        <View style={styles.actions}>
          <Pressable
            onPress={onReplay}
            style={[styles.action, (replaySelecting || replayActive) && styles.actionOn]}
          >
            <Text style={[styles.actionText, (replaySelecting || replayActive) && styles.actionTextOn]}>
              Replay
            </Text>
          </Pressable>
          <Pressable onPress={onAlerts} style={[styles.action, alertsOpen && styles.actionOn]}>
            <Text style={[styles.actionText, alertsOpen && styles.actionTextOn]}>Alerts</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 8,
    gap: 5,
    backgroundColor: theme.bg,
  },
  wrapCompact: {
    paddingHorizontal: 8,
    gap: 4,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  symbol: { color: theme.text, fontSize: 15, fontWeight: '700', flexShrink: 0 },
  symbolCompact: { fontSize: 14 },
  link: { fontSize: 12, fontWeight: '600', flexShrink: 0 },
  linkCompact: { fontSize: 11 },
  ohlcBlock: { gap: 2 },
  ohlc: { color: theme.muted, fontSize: 11, lineHeight: 15 },
  ohlcCompact: { fontSize: 10, lineHeight: 14 },
  volume: { color: theme.muted },
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 28,
  },
  timeframes: {
    flex: 1,
    minWidth: 0,
    minHeight: 28,
  },
  actions: {
    flexDirection: 'row',
    gap: 4,
    flexShrink: 0,
  },
  action: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: theme.panelRaised,
    minHeight: 26,
    justifyContent: 'center',
  },
  actionOn: { backgroundColor: theme.green },
  actionText: { color: theme.text, fontSize: 11, fontWeight: '700' },
  actionTextOn: { color: theme.greenInk },
});
