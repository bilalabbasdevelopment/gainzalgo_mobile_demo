import { StyleSheet, View } from 'react-native';
import { timeframeLabel } from '../../shared/alerts';
import { theme } from '../constants/theme';
import { Candle, Timeframe } from '../types/market';
import { formatPrice } from '../utils/format';
import { AppText } from './ui';

interface Props {
  timeframe: Timeframe;
  candle: Candle | null;
  status: string | null;
}

/** The site's OHLC legend: "1D  O …  H …  L …  C …  -1.42 (-1.01%)" in 11px #6b7280. */
export function Legend({ timeframe, candle, status }: Props) {
  const change = candle ? candle.close - candle.open : 0;
  const pct = candle && candle.open ? (change / candle.open) * 100 : 0;
  const color = change >= 0 ? theme.candleUp : theme.candleDown;
  const sign = change > 0 ? '+' : '';

  // One line like the site; BTC prices are long, so the text shrinks to fit instead of wrapping.
  return (
    <View style={styles.row}>
      <AppText style={styles.text} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {timeframeLabel(timeframe)}
        {candle ? (
          <>
            {GAP}O {formatPrice(candle.open)}
            {GAP}H {formatPrice(candle.high)}
            {GAP}L {formatPrice(candle.low)}
            {GAP}C {formatPrice(candle.close)}
            {GAP}
            <AppText style={{ color }}>
              {sign}
              {formatPrice(change)} ({sign}
              {pct.toFixed(2)}%)
            </AppText>
          </>
        ) : null}
        {status ? <AppText style={styles.status}>{GAP}{status}</AppText> : null}
      </AppText>
    </View>
  );
}

const GAP = '\u2002';

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: theme.bg,
  },
  text: { color: theme.faint, fontSize: 11, fontVariant: ['tabular-nums'] },
  status: { color: theme.muted },
});
