import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { CHART_LABEL } from '../../constants/market';
import { radius, theme } from '../../constants/theme';
import { formatPrice } from '../../utils/format';
import { TradeSide } from '../../utils/paperTrading';
import { AppText, Button, Field, ToggleRow } from '../ui';
import { Sheet } from '../ui';

interface Props {
  visible: boolean;
  price: number | null;
  hasPosition: boolean;
  onClose: () => void;
  /** Returns an error message, or null when the simulated position opened. */
  onConfirm: (order: { side: TradeSide; size: number; takeProfit: number | null; stopLoss: number | null }) => string | null;
}

function parse(value: string): number {
  return Number(value.replace(/,/g, '').trim());
}

/** Paper-trading panel: Buy or Sell, size, optional TP/SL, confirm. No broker order is placed. */
export function TradingSheet({ visible, price, hasPosition, onClose, onConfirm }: Props) {
  const [side, setSide] = useState<TradeSide>('buy');
  const [size, setSize] = useState('0.01');
  const [useTp, setUseTp] = useState(false);
  const [useSl, setUseSl] = useState(false);
  const [tp, setTp] = useState('');
  const [sl, setSl] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Suggest TP/SL 1% / 0.5% away from the current replay price on the right side.
  useEffect(() => {
    if (!visible || price == null) return;
    setError(null);
    const up = side === 'buy' ? 1 : -1;
    setTp(String(Number((price * (1 + 0.01 * up)).toFixed(2))));
    setSl(String(Number((price * (1 - 0.005 * up)).toFixed(2))));
  }, [visible, side, price]);

  const quantity = parse(size);
  const notional = price != null && Number.isFinite(quantity) ? quantity * price : null;

  const confirm = () => {
    const problem = onConfirm({
      side,
      size: quantity,
      takeProfit: useTp ? parse(tp) : null,
      stopLoss: useSl ? parse(sl) : null,
    });
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <Sheet visible={visible} title="Trading" onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <AppText style={styles.copy}>Practise on the replay. This is a simulated trade; no broker order is placed.</AppText>

        <View style={styles.segment} accessibilityRole="radiogroup">
          {(['buy', 'sell'] as const).map((value) => {
            const selected = side === value;
            const color = value === 'buy' ? theme.accent : theme.danger;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setSide(value)}
                style={[styles.segmentItem, selected && { backgroundColor: color }]}
              >
                <AppText weight="bold" style={{ color: selected ? theme.accentInk : color, fontSize: 15 }}>
                  {value === 'buy' ? 'Buy' : 'Sell'}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        <AppText style={styles.hint}>
          {side === 'buy' ? 'Buy practises an upward position.' : 'Sell practises a downward position.'}
        </AppText>

        <View style={styles.entry}>
          <AppText style={styles.hint}>Entry ({CHART_LABEL}, current replay candle close)</AppText>
          <AppText weight="semibold" style={styles.entryPrice}>{price == null ? '—' : formatPrice(price)}</AppText>
        </View>

        <Field label="Size (BTC)" value={size} onChangeText={setSize} keyboardType="decimal-pad" />
        <AppText style={styles.hint}>{notional == null ? ' ' : `≈ ${formatPrice(notional)} USDT`}</AppText>

        <ToggleRow label="Take profit (TP)" hint="Closes the trade in profit at this price." value={useTp} onChange={setUseTp} />
        {useTp ? <Field value={tp} onChangeText={setTp} keyboardType="decimal-pad" accessibilityLabel="Take-profit price" /> : null}
        <ToggleRow label="Stop loss (SL)" hint="Limits the loss at this price." value={useSl} onChange={setUseSl} />
        {useSl ? <Field value={sl} onChangeText={setSl} keyboardType="decimal-pad" accessibilityLabel="Stop-loss price" /> : null}

        {error ? <AppText style={styles.error}>{error}</AppText> : null}
        {hasPosition ? <AppText style={styles.error}>Close the open position before starting another.</AppText> : null}

        <Button
          label={side === 'buy' ? 'Confirm Buy' : 'Confirm Sell'}
          onPress={confirm}
          disabled={hasPosition || price == null}
          style={side === 'sell' ? styles.sell : undefined}
        />
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingBottom: 8, gap: 10 },
  copy: { color: theme.muted, fontSize: 13, lineHeight: 19 },
  segment: {
    flexDirection: 'row',
    padding: 4,
    gap: 4,
    borderRadius: radius.row,
    backgroundColor: theme.tile,
    borderWidth: 1,
    borderColor: theme.border,
  },
  segmentItem: { flex: 1, minHeight: 40, borderRadius: radius.small, alignItems: 'center', justifyContent: 'center' },
  hint: { color: theme.faint, fontSize: 12 },
  entry: {
    padding: 12,
    gap: 2,
    borderRadius: radius.row,
    backgroundColor: theme.tile,
    borderWidth: 1,
    borderColor: theme.border,
  },
  entryPrice: { fontSize: 18, fontVariant: ['tabular-nums'] },
  error: { color: theme.danger, fontSize: 13 },
  sell: { backgroundColor: theme.danger },
});
