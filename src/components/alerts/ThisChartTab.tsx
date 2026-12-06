import { Bell, ChevronRight, Send, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { DIRECTION_LABEL, formatPair } from '../../../shared/alerts';
import { SIGNAL_SOURCE_LABEL } from '../../../shared/signals';
import { radius, theme } from '../../constants/theme';
import type { AlertsController } from '../../hooks/useAlerts';
import type { AlertDirection, AlertTimeframe, DestinationKind } from '../../types/alerts';
import { AppText, Button, SectionLabel } from '../ui';
import {
  alertStatus,
  configuredKinds,
  DestinationChips,
  destinationsText,
  DirectionChips,
  EmptyLine,
  TimeframeChips,
} from './shared';

interface Props {
  symbol: string;
  defaultTimeframe: AlertTimeframe;
  alerts: AlertsController;
  onManage: () => void;
  onSetUpDestinations: () => void;
}

export function ThisChartTab({ symbol, defaultTimeframe, alerts, onManage, onSetUpDestinations }: Props) {
  const [timeframe, setTimeframe] = useState<AlertTimeframe>(defaultTimeframe);
  const [direction, setDirection] = useState<AlertDirection>('both');
  const ready = configuredKinds(alerts.destinations);
  const [destinations, setDestinations] = useState<DestinationKind[]>(ready);

  // When a destination is set up elsewhere, switch it on here by default.
  const readyKey = ready.join(',');
  useEffect(() => {
    setDestinations((current) => [...new Set([...current.filter((kind) => ready.includes(kind)), ...ready])]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyKey]);

  const mine = alerts.alerts.filter((alert) => alert.symbol === symbol);

  const create = async () => {
    await alerts.createAlert({ symbol, timeframe, direction, destinations });
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <View style={styles.cardHead}>
          <SectionLabel>New alert · {formatPair(symbol)}</SectionLabel>
          <AppText style={styles.source}>{SIGNAL_SOURCE_LABEL}</AppText>
        </View>

        <AppText weight="medium" style={styles.label}>Timeframe</AppText>
        <TimeframeChips value={timeframe} onChange={setTimeframe} />

        <AppText weight="medium" style={styles.label}>Signals</AppText>
        <DirectionChips value={direction} onChange={setDirection} />

        <AppText weight="medium" style={styles.label}>Send to</AppText>
        {ready.length === 0 ? (
          <Pressable onPress={onSetUpDestinations} style={styles.setup} accessibilityRole="button">
            <Send size={16} color={theme.accent} strokeWidth={2} />
            <AppText weight="semibold" style={styles.setupText}>Set up where alerts go</AppText>
            <ChevronRight size={16} color={theme.accent} strokeWidth={2} />
          </Pressable>
        ) : (
          <DestinationChips value={destinations} status={alerts.destinations} onChange={setDestinations} />
        )}

        <Button
          label="Create alert"
          icon={Bell}
          onPress={create}
          loading={alerts.busy}
          disabled={destinations.length === 0 || !alerts.configured}
        />
      </View>

      <View style={styles.listHead}>
        <SectionLabel>Alerts on this chart</SectionLabel>
        <Button label="Manage alerts" variant="ghost" compact onPress={onManage} />
      </View>
      {mine.length === 0 ? <EmptyLine text="No alerts are watching this instrument yet." /> : null}
      {mine.map((alert) => (
        <View key={alert.id} style={styles.row}>
          <View style={styles.rowText}>
            <AppText weight="semibold" style={styles.rowTitle}>
              {alert.timeframe} · {DIRECTION_LABEL[alert.direction]}
            </AppText>
            <AppText style={styles.meta}>{destinationsText(alert, alerts.destinations)}</AppText>
            <AppText style={[styles.meta, alert.enabled && alert.lastTriggeredAt ? styles.fired : null]}>
              {alertStatus(alert)}
            </AppText>
          </View>
          <Pressable
            onPress={() => void alerts.deleteAlert(alert.id)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${alert.timeframe} alert`}
            style={styles.trash}
          >
            <Trash2 size={18} color={theme.danger} strokeWidth={2} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  // Flat like the site's alert popup: content sits straight on the sheet, no inner card.
  card: { gap: 10 },
  cardHead: { gap: 2 },
  source: { color: theme.faint, fontSize: 14, lineHeight: 20 },
  label: { color: theme.muted, fontSize: 12, marginTop: 6 },
  setup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.small,
    borderWidth: 1,
    borderColor: theme.accentLine,
    backgroundColor: theme.accentSoft,
  },
  setupText: { flex: 1, color: theme.accent, fontSize: 14 },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: radius.row,
    backgroundColor: theme.tile,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 14 },
  meta: { color: theme.faint, fontSize: 12 },
  fired: { color: theme.accent },
  trash: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
