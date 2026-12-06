import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { formatPair } from '../../../shared/alerts';
import { radius, theme } from '../../constants/theme';
import type { AlertsController } from '../../hooks/useAlerts';
import type { AlertTab, AlertTimeframe } from '../../types/alerts';
import { AppText, Notice, Sheet } from '../ui';
import { AllAlertsTab } from './AllAlertsTab';
import { DestinationsTab } from './DestinationsTab';
import { ThisChartTab } from './ThisChartTab';

const TABS: { id: AlertTab; label: string }[] = [
  { id: 'chart', label: 'This chart' },
  { id: 'all', label: 'All alerts' },
  { id: 'destinations', label: 'Destinations' },
];

interface Props {
  visible: boolean;
  initialTab: AlertTab;
  symbol: string;
  signalsLabel: string;
  timeframe: AlertTimeframe;
  alerts: AlertsController;
  onClose: () => void;
}

export function AlertsSheet({ visible, initialTab, symbol, signalsLabel, timeframe, alerts, onClose }: Props) {
  const [tab, setTab] = useState<AlertTab>(initialTab);

  useEffect(() => {
    if (visible) {
      setTab(initialTab);
      void alerts.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialTab]);

  return (
    <Sheet visible={visible} title={`Alert: ${signalsLabel} on ${formatPair(symbol)}`} onClose={onClose} fullHeight showClose>
      <View style={styles.tabs} accessibilityRole="tablist">
        {TABS.map((item) => {
          const selected = tab === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setTab(item.id)}
              style={[styles.tab, selected && styles.tabOn]}
            >
              <AppText weight="medium" style={[styles.tabText, selected && styles.tabTextOn]} numberOfLines={1}>
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {alerts.notice ? (
        <View style={styles.notice}>
          <Notice text={alerts.notice} onDismiss={alerts.clearNotice} />
        </View>
      ) : null}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        {tab === 'chart' ? (
          <ThisChartTab
            symbol={symbol}
            defaultTimeframe={timeframe}
            alerts={alerts}
            onManage={() => setTab('all')}
            onSetUpDestinations={() => setTab('destinations')}
          />
        ) : null}
        {tab === 'all' ? <AllAlertsTab alerts={alerts} defaultTimeframe={timeframe} /> : null}
        {tab === 'destinations' ? <DestinationsTab alerts={alerts} /> : null}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', marginHorizontal: 17, gap: 8 },
  tab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.row,
    backgroundColor: theme.tile,
  },
  tabOn: { backgroundColor: theme.accentSoft },
  tabText: { color: theme.text, fontSize: 14 },
  tabTextOn: { color: theme.accent },
  notice: { marginHorizontal: 17, marginTop: 10 },
  body: { padding: 17, paddingBottom: 24 },
});
