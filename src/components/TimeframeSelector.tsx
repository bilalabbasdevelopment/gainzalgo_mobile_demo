import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TIMEFRAMES } from '../constants/market';
import { theme } from '../constants/theme';
import { Timeframe } from '../types/market';

interface Props {
  value: Timeframe;
  onChange: (timeframe: Timeframe) => void;
  compact?: boolean;
}

export function TimeframeSelector({ value, onChange, compact = true }: Props) {
  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        style={styles.scroll}
        contentContainerStyle={styles.row}
      >
        {TIMEFRAMES.map((timeframe) => {
          const selected = timeframe === value;
          return (
            <Pressable
              key={timeframe}
              onPress={() => onChange(timeframe)}
              style={[styles.chip, compact && styles.chipCompact, selected && styles.chipOn]}
              hitSlop={4}
            >
              <Text style={[styles.label, compact && styles.labelCompact, selected && styles.labelOn]}>
                {timeframe}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    minHeight: 28,
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 0,
  },
  row: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 28,
    paddingRight: 2,
  },
  chip: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 5,
    minHeight: 24,
    justifyContent: 'center',
  },
  chipCompact: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    minHeight: 24,
  },
  chipOn: { backgroundColor: theme.green },
  label: { color: theme.muted, fontSize: 11, fontWeight: '600' },
  labelCompact: { fontSize: 10 },
  labelOn: { color: theme.greenInk },
});
