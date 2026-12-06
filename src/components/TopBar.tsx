import { Ellipsis } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { CHART_SYMBOL } from '../constants/market';
import { radius, theme } from '../constants/theme';
import { AppText, ToolbarButton } from './ui';

interface Props {
  signalsLabel: string;
  optionsOpen: boolean;
  onSignals: () => void;
  onOptions: () => void;
}

/**
 * The site's phone toolbar: instrument, the glowing indicator pill
 * ("GainzAlgo V2 Alpha" there; the demo signal source here) and the 44pt
 * Chart options button.
 */
export function TopBar({ signalsLabel, optionsOpen, onSignals, onOptions }: Props) {
  return (
    <View style={styles.bar}>
      <View style={styles.instrument} accessibilityRole="header">
        <AppText style={styles.instrumentText}>{CHART_SYMBOL}</AppText>
      </View>
      <View style={styles.divider} />
      <Pressable
        onPress={onSignals}
        accessibilityRole="button"
        accessibilityLabel={`${signalsLabel}. Opens alerts.`}
        style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
      >
        <View style={styles.dotGlow}>
          <View style={styles.dot} />
        </View>
        <AppText weight="medium" style={styles.pillText} numberOfLines={1}>
          {signalsLabel}
        </AppText>
      </Pressable>
      <View style={styles.spacer} />
      <ToolbarButton icon={Ellipsis} label="Chart options" onPress={onOptions} active={optionsOpen} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: theme.bg,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  instrument: { height: 44, justifyContent: 'center', paddingHorizontal: 4, borderRadius: radius.small },
  instrumentText: { fontSize: 16, color: theme.text },
  divider: { width: 1, height: 20, backgroundColor: theme.border },
  pill: {
    flexShrink: 1,
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: radius.row,
    backgroundColor: theme.tile,
    borderWidth: 1,
    borderColor: theme.pillBorder,
    shadowColor: theme.accent,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
  },
  pressed: { opacity: 0.8 },
  dotGlow: {
    width: 12,
    height: 12,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(83, 244, 69, 0.2)',
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.accent },
  pillText: { fontSize: 14, color: theme.textStrong, flexShrink: 1 },
  spacer: { flex: 1 },
});
