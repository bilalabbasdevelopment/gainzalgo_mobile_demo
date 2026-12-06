import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../constants/theme';
import { formatPct, formatPrice } from '../utils/format';

interface Props {
  price: number | null;
  changePercent: number | null;
  compact?: boolean;
}

export function PriceDisplay({ price, changePercent, compact = false }: Props) {
  const positive = (changePercent ?? 0) >= 0;
  return (
    <View style={[styles.row, compact && styles.rowCompact]}>
      <Text style={[styles.price, compact && styles.priceCompact]} numberOfLines={1}>
        {price == null ? '—' : formatPrice(price)}
      </Text>
      {changePercent == null ? null : (
        <Text
          style={[styles.change, compact && styles.changeCompact, { color: positive ? theme.candleUp : theme.candleDown }]}
          numberOfLines={1}
        >
          {formatPct(changePercent)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexShrink: 1, minWidth: 0 },
  rowCompact: { gap: 6 },
  price: { color: theme.text, fontSize: 16, fontWeight: '600', flexShrink: 1 },
  priceCompact: { fontSize: 14 },
  change: { fontSize: 13, fontWeight: '600', flexShrink: 0 },
  changeCompact: { fontSize: 11 },
});
