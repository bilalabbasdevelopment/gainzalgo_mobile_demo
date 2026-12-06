import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  Scissors,
  SkipForward,
  StepBack,
  StepForward,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, theme } from '../../constants/theme';
import { formatPct, formatPrice } from '../../utils/format';
import { pnlAt, pnlPercentAt, Position } from '../../utils/paperTrading';
import { UpdateInterval, updateIntervalButtonLabel, updateIntervalLabel } from '../../utils/replayLogic';
import { AppText } from '../ui';

interface Props {
  playing: boolean;
  speed: number;
  updateInterval: UpdateInterval;
  intervalOptions: UpdateInterval[];
  cursor: number;
  total: number;
  atEnd: boolean;
  currentClose: number | null;
  position: Position | null;
  hidden: boolean;
  /** Development screenshots only. */
  menuInitiallyOpen?: boolean;
  onReselect: () => void;
  onToggle: () => void;
  onStepBack: () => void;
  onStepForward: () => void;
  onJumpToEnd: () => void;
  onSpeed: () => void;
  onUpdateInterval: (next: UpdateInterval) => void;
  onHide: (hidden: boolean) => void;
  onClosePosition: () => void;
  onExit: () => void;
}

function Control({
  icon: Icon,
  label,
  onPress,
  disabled,
  muted,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  muted?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.control, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Icon size={20} color={muted ? theme.faint : theme.text} strokeWidth={2} />
    </Pressable>
  );
}

const Divider = () => <View style={styles.divider} />;

/**
 * The site's docked replay bar: select a different bar, play/pause, step back,
 * step forward, jump to real time, speed, bar counter, hide and exit.
 */
export function ReplayBar(props: Props) {
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(Boolean(props.menuInitiallyOpen));
  const { position, currentClose } = props;
  const pnl = position && currentClose != null ? pnlAt(position, currentClose) : null;
  const pnlPercent = position && currentClose != null ? pnlPercentAt(position, currentClose) : null;
  const up = (pnl ?? 0) >= 0;

  return (
    <View pointerEvents="box-none">
      {position ? (
        <View style={styles.position}>
          <View style={[styles.side, { backgroundColor: position.side === 'buy' ? theme.accentSoft : theme.dangerSoft }]}>
            <AppText weight="bold" style={{ fontSize: 11, color: position.side === 'buy' ? theme.accent : theme.danger }}>
              {position.side === 'buy' ? 'BUY' : 'SELL'}
            </AppText>
          </View>
          <View style={styles.positionText}>
            <AppText weight="medium" style={styles.positionLine} numberOfLines={1}>
              {position.size} BTC @ {formatPrice(position.entryPrice)}
            </AppText>
            <AppText style={[styles.positionPnl, { color: up ? theme.candleUp : theme.candleDown }]} numberOfLines={1}>
              PnL {pnl == null ? '—' : `${up ? '+' : ''}${formatPrice(pnl)}`} ({pnlPercent == null ? '—' : formatPct(pnlPercent)})
            </AppText>
          </View>
          <Pressable onPress={props.onClosePosition} style={styles.closeTrade} accessibilityRole="button">
            <AppText weight="semibold" style={styles.closeTradeText}>Close</AppText>
          </Pressable>
        </View>
      ) : null}

      {menuOpen && !props.hidden ? (
        // The site's "Update interval" menu: how often play updates, or the size of the steps a bar forms in.
        <View style={styles.menu} accessibilityRole="menu">
          <ScrollView style={styles.menuScroll} contentContainerStyle={styles.menuList}>
            {props.intervalOptions.map((option) => {
              const selected = option === props.updateInterval;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="menuitem"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    props.onUpdateInterval(option);
                    setMenuOpen(false);
                  }}
                  style={[styles.menuItem, selected && styles.menuItemOn]}
                >
                  <AppText weight="medium" style={[styles.menuText, selected && styles.menuTextOn]}>
                    {updateIntervalLabel(option)}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {props.hidden ? (
        <View style={[styles.showWrap, { paddingBottom: Math.max(8, insets.bottom) }]}>
          <Pressable
            onPress={() => props.onHide(false)}
            accessibilityRole="button"
            accessibilityLabel="Show replay bar"
            hitSlop={8}
            style={styles.show}
          >
            <ChevronUp size={16} color={theme.faint} strokeWidth={2} />
          </Pressable>
        </View>
      ) : (
        <View style={[styles.bar, { paddingBottom: Math.max(6, insets.bottom) }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.controls}>
            <Control icon={Scissors} label="Select a different bar to replay from" onPress={props.onReselect} />
            <Divider />
            <Control
              icon={props.playing ? Pause : Play}
              label={props.playing ? 'Pause replay' : 'Play replay'}
              onPress={props.onToggle}
              disabled={props.atEnd && !props.playing}
            />
            <Control icon={StepBack} label="Step back one bar" onPress={props.onStepBack} disabled={props.cursor === 0} />
            <Control icon={StepForward} label="Step forward one bar" onPress={props.onStepForward} disabled={props.atEnd} />
            <Control icon={SkipForward} label="Jump to real time" onPress={props.onJumpToEnd} disabled={props.atEnd} />
            <Divider />
            <Pressable
              onPress={props.onSpeed}
              accessibilityRole="button"
              accessibilityLabel={`Replay speed ${props.speed}x`}
              style={({ pressed }) => [styles.textControl, pressed && styles.pressed]}
            >
              <AppText weight="medium" style={styles.textControlLabel}>{props.speed}x</AppText>
            </Pressable>
            <Pressable
              onPress={() => setMenuOpen((open) => !open)}
              accessibilityRole="button"
              accessibilityLabel={`Update interval, currently ${updateIntervalLabel(props.updateInterval)}`}
              accessibilityState={{ expanded: menuOpen }}
              style={({ pressed }) => [styles.textControl, (pressed || menuOpen) && styles.pressed]}
            >
              <AppText weight="medium" style={styles.textControlLabel}>
                {updateIntervalButtonLabel(props.updateInterval)}
              </AppText>
            </Pressable>
            <Divider />
            <View style={styles.counter} accessible accessibilityLabel={`Bar ${props.cursor + 1} of ${props.total}`}>
              <AppText style={styles.counterText}>
                {props.cursor + 1} / {props.total}
              </AppText>
            </View>
            <Control icon={ChevronDown} label="Hide replay bar" onPress={() => props.onHide(true)} muted />
            <Control icon={X} label="Exit replay" onPress={props.onExit} muted />
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: theme.bg,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    paddingTop: 6,
  },
  controls: { alignItems: 'center', paddingHorizontal: 8, gap: 4 },
  control: { width: 44, height: 44, borderRadius: radius.small, alignItems: 'center', justifyContent: 'center' },
  textControl: { minWidth: 42, height: 44, borderRadius: radius.small, alignItems: 'center', justifyContent: 'center' },
  textControlLabel: { fontSize: 11, color: theme.text },
  divider: { width: 1, height: 20, backgroundColor: theme.border, marginHorizontal: 4 },
  counter: { height: 44, justifyContent: 'center', paddingHorizontal: 6 },
  counterText: { fontSize: 11, color: theme.faint, fontVariant: ['tabular-nums'] },
  pressed: { backgroundColor: theme.surface2 },
  disabled: { opacity: 0.35 },
  // In the layout above the bar (not floating), so Android delivers touches to it.
  menu: {
    alignSelf: 'flex-end',
    marginRight: 12,
    marginBottom: 6,
    width: 150,
    borderRadius: radius.small,
    backgroundColor: theme.floating,
    borderWidth: 1,
    borderColor: theme.border,
  },
  menuScroll: { maxHeight: 320 },
  menuList: { padding: 6, gap: 2 },
  menuItem: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 4 },
  menuItemOn: { backgroundColor: 'rgba(83, 244, 69, 0.2)' },
  menuText: { fontSize: 11, color: theme.faint },
  menuTextOn: { color: theme.accent },
  showWrap: { alignItems: 'center', paddingTop: 6 },
  show: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(17, 17, 21, 0.9)',
    borderWidth: 1,
    borderColor: theme.border,
  },
  position: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 12,
    marginBottom: 8,
    padding: 10,
    borderRadius: radius.row,
    backgroundColor: theme.floating,
    borderWidth: 1,
    borderColor: theme.border,
  },
  side: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  positionText: { flex: 1, gap: 1 },
  positionLine: { fontSize: 13, fontVariant: ['tabular-nums'] },
  positionPnl: { fontSize: 12, fontVariant: ['tabular-nums'] },
  closeTrade: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.small,
    justifyContent: 'center',
    backgroundColor: theme.tile,
    borderWidth: 1,
    borderColor: theme.border,
  },
  closeTradeText: { fontSize: 13 },
});
