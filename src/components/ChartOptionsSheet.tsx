import { ArrowLeftRight, Bell, History, LogOut } from 'lucide-react-native';
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { theme } from '../constants/theme';
import { TIMEFRAME_GROUPS, timeframeLabel } from '../../shared/alerts';
import { Timeframe } from '../types/market';
import { AppText, Row, SectionLabel, Sheet, Tile, TileGrid } from './ui';

interface Props {
  visible: boolean;
  timeframe: Timeframe;
  replayActive: boolean;
  onClose: () => void;
  onTimeframe: (timeframe: Timeframe) => void;
  onAddAlert: () => void;
  onReplay: () => void;
  onTrading: () => void;
  onExitReplay: () => void;
}

/**
 * The site's phone "Chart options" drawer, limited to this demo's features:
 * Timeframe (Minutes / Hours / Days / Weeks / Months), Alerts and Replay.
 */
export function ChartOptionsSheet(props: Props) {
  const { visible, timeframe, replayActive, onClose } = props;

  // iOS cannot present a second modal while this one is still dismissing.
  const then = (action: () => void) => () => {
    onClose();
    setTimeout(action, Platform.OS === 'ios' ? 350 : 0);
  };

  return (
    <Sheet visible={visible} title="Chart options" onClose={onClose}>
      <ScrollView contentContainerStyle={styles.body}>
        <SectionLabel>Timeframe</SectionLabel>
        {TIMEFRAME_GROUPS.map((group) => (
          <View key={group.label} style={styles.group}>
            <SectionLabel sub>{group.label}</SectionLabel>
            <TileGrid>
              {group.items.map((item) => (
                <Tile
                  key={item}
                  label={timeframeLabel(item)}
                  selected={item === timeframe}
                  onPress={() => {
                    props.onTimeframe(item);
                    onClose();
                  }}
                />
              ))}
            </TileGrid>
          </View>
        ))}

        <SectionLabel style={styles.section}>Alerts</SectionLabel>
        <Row icon={Bell} label="Add alert" onPress={then(props.onAddAlert)} />

        <SectionLabel style={styles.section}>Replay</SectionLabel>
        <Row icon={History} label="Replay from a bar" onPress={then(props.onReplay)} />
        {replayActive ? (
          <>
            <Row icon={ArrowLeftRight} label="Trading" hint="Simulated Buy or Sell on the replay" onPress={then(props.onTrading)} />
            <Row icon={LogOut} label="Exit replay" onPress={then(props.onExitReplay)} />
          </>
        ) : null}

        {/* Lightweight Charts' license asks for a visible TradingView credit with a link. */}
        <AppText style={styles.credit}>
          Charting by{' '}
          <AppText
            style={styles.creditLink}
            accessibilityRole="link"
            onPress={() => void Linking.openURL('https://www.tradingview.com/')}
          >
            TradingView Lightweight Charts™
          </AppText>
        </AppText>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 17, paddingBottom: 8, gap: 8 },
  group: { gap: 8, marginTop: 4 },
  section: { marginTop: 12 },
  credit: { marginTop: 20, fontSize: 11, color: theme.faint, textAlign: 'center' },
  creditLink: { fontSize: 11, color: theme.muted, textDecorationLine: 'underline' },
});
