import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { theme } from '../constants/theme';

interface Props {
  playing: boolean;
  speed: number;
  cursor: number;
  total: number;
  onJumpStart: () => void;
  onToggle: () => void;
  onStepBack: () => void;
  onStepForward: () => void;
  onSpeed: () => void;
  onExit: () => void;
}

export function ReplayControls({
  playing,
  speed,
  cursor,
  total,
  onJumpStart,
  onToggle,
  onStepBack,
  onStepForward,
  onSpeed,
  onExit,
}: Props) {
  const { width } = useWindowDimensions();
  const compact = width < 390;

  return (
    <View style={[styles.bar, compact && styles.barCompact]}>
      <Control label="|<<" onPress={onJumpStart} compact={compact} />
      <Control label="<" onPress={onStepBack} compact={compact} />
      <Control label={playing ? 'Pause' : 'Play'} onPress={onToggle} emphasis compact={compact} />
      <Control label=">" onPress={onStepForward} compact={compact} />
      <Control label={`${speed}x`} onPress={onSpeed} compact={compact} />
      <Text style={[styles.count, compact && styles.countCompact]}>
        {cursor + 1} / {total}
      </Text>
      <Control label="Exit" onPress={onExit} compact={compact} />
    </View>
  );
}

function Control({
  label,
  onPress,
  emphasis,
  compact,
}: {
  label: string;
  onPress: () => void;
  emphasis?: boolean;
  compact?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      style={[styles.button, compact && styles.buttonCompact, emphasis && styles.emphasis]}
    >
      <Text style={[styles.buttonText, compact && styles.buttonTextCompact, emphasis && styles.emphasisText]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(18, 20, 23, 0.94)',
    borderWidth: 1,
    borderColor: theme.border,
  },
  barCompact: {
    left: 8,
    right: 8,
    bottom: 12,
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 6,
  },
  button: {
    minWidth: 36,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: theme.panelRaised,
    alignItems: 'center',
  },
  buttonCompact: {
    minWidth: 32,
    paddingHorizontal: 7,
    paddingVertical: 5,
  },
  emphasis: { backgroundColor: theme.green },
  buttonText: { color: theme.text, fontSize: 12, fontWeight: '700' },
  buttonTextCompact: { fontSize: 11 },
  emphasisText: { color: theme.greenInk },
  count: { color: theme.muted, fontSize: 12, fontVariant: ['tabular-nums'], marginHorizontal: 2 },
  countCompact: { fontSize: 11 },
});
