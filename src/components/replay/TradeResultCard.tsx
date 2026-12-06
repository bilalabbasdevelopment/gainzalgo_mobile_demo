import { StyleSheet, View } from 'react-native';
import { radius, theme } from '../../constants/theme';
import { formatPct, formatPrice, formatTime } from '../../utils/format';
import { TradeResult } from '../../utils/paperTrading';
import { AppText, Button } from '../ui';

const REASON: Record<TradeResult['reason'], string> = {
  manual: 'Closed by you',
  take_profit: 'Take profit hit',
  stop_loss: 'Stop loss hit',
};

/** Entry, exit and result after a simulated trade closes. */
export function TradeResultCard({ result, onDone }: { result: TradeResult; onDone: () => void }) {
  const up = result.pnl >= 0;
  const color = up ? theme.candleUp : theme.candleDown;
  return (
    <View style={styles.overlay} pointerEvents="box-none">
      <View style={styles.card} accessibilityRole="summary">
        <View style={styles.head}>
          <AppText weight="bold" style={styles.title}>Trade closed</AppText>
          <AppText style={styles.reason}>{REASON[result.reason]}</AppText>
        </View>
        <AppText weight="bold" style={[styles.pnl, { color }]}>
          {up ? '+' : ''}
          {formatPrice(result.pnl)} USDT
        </AppText>
        <AppText weight="medium" style={[styles.pct, { color }]}>{formatPct(result.pnlPercent)}</AppText>
        <View style={styles.rows}>
          <Row label="Side" value={`${result.side === 'buy' ? 'Buy' : 'Sell'} · ${result.size} BTC`} />
          <Row label="Entry" value={`${formatPrice(result.entryPrice)} · ${formatTime(result.entryTime)}`} />
          <Row label="Exit" value={`${formatPrice(result.exitPrice)} · ${formatTime(result.exitTime)}`} />
        </View>
        <Button label="Done" variant="secondary" onPress={onDone} />
      </View>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <AppText style={styles.label}>{label}</AppText>
      <AppText weight="medium" style={styles.value}>{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: {
    width: '100%',
    maxWidth: 380,
    gap: 6,
    padding: 18,
    borderRadius: 20,
    backgroundColor: theme.sheet,
    borderWidth: 1,
    borderColor: theme.sheetBorder,
    shadowColor: theme.accent,
    shadowOpacity: 0.3,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 0 },
    elevation: 20,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: theme.textStrong, fontSize: 16 },
  reason: { color: theme.muted, fontSize: 12 },
  pnl: { fontSize: 28, letterSpacing: -0.6, fontVariant: ['tabular-nums'], marginTop: 4 },
  pct: { fontSize: 14, fontVariant: ['tabular-nums'] },
  rows: {
    gap: 8,
    marginVertical: 8,
    padding: 12,
    borderRadius: radius.row,
    backgroundColor: theme.tile,
    borderWidth: 1,
    borderColor: theme.border,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  label: { color: theme.faint, fontSize: 13 },
  value: { fontSize: 13, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' },
});
