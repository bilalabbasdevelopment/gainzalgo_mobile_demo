import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertsPanel } from '../components/AlertsPanel';
import { ChartHeader } from '../components/ChartHeader';
import { ReplayControls } from '../components/ReplayControls';
import { TradingChart } from '../components/TradingChart';
import { CHART_SYMBOL } from '../constants/market';
import { theme } from '../constants/theme';
import { useAlerts } from '../hooks/useAlerts';
import { useMarketData } from '../hooks/useMarketData';
import { useReplay } from '../hooks/useReplay';
import { useSymbolPrices } from '../hooks/useSymbolPrices';
import { Timeframe } from '../types/market';

export default function ChartScreen() {
  const { width } = useWindowDimensions();
  const compact = width < 390;
  const [timeframe, setTimeframe] = useState<Timeframe>('1m');
  const [live, setLive] = useState(true);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [watchSymbols, setWatchSymbols] = useState<string[]>([CHART_SYMBOL]);
  const market = useMarketData(timeframe, live);
  const replay = useReplay(market.candles);
  const prices = useSymbolPrices(watchSymbols);
  const alerts = useAlerts(prices);

  useEffect(() => {
    const next = alerts.data?.instruments.map((instrument) => instrument.symbol);
    if (!next || next.length === 0) return;
    setWatchSymbols((current) => {
      const same = current.length === next.length && current.every((symbol, index) => symbol === next[index]);
      return same ? current : next;
    });
  }, [alerts.data]);

  useEffect(() => {
    setLive(!replay.active);
  }, [replay.active]);

  const displayed = replay.active ? replay.visible : market.candles;
  const hover = hoverTime == null ? null : displayed.find((candle) => candle.time === hoverTime) ?? null;
  const last = displayed[displayed.length - 1] ?? null;
  const headerPrice = replay.active ? last?.close ?? null : market.price ?? last?.close ?? null;

  const changeTimeframe = (next: Timeframe) => {
    replay.exit();
    setLive(true);
    setHoverTime(null);
    setTimeframe(next);
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ChartHeader
        price={headerPrice}
        changePercent={market.changePercent}
        candle={hover ?? last}
        timeframe={timeframe}
        onTimeframe={changeTimeframe}
        connected={market.connected}
        live={live}
        replaySelecting={replay.phase === 'selecting'}
        replayActive={replay.active}
        alertsOpen={alertsOpen}
        onReplay={() => {
          if (replay.active) replay.exit();
          else if (replay.phase === 'selecting') replay.cancelSelecting();
          else replay.beginSelecting();
        }}
        onAlerts={() => setAlertsOpen((open) => !open)}
      />
      {market.error ? (
        <View style={styles.errorBar}>
          <Text style={styles.errorText}>{market.error}</Text>
          <Pressable onPress={market.reload}>
            <Text style={styles.retry}>Retry</Text>
          </Pressable>
        </View>
      ) : null}
      <View style={styles.chart}>
        <TradingChart
          candles={displayed}
          resetKey={replay.active ? 'replay' : `live-${timeframe}`}
          loading={market.loading && displayed.length === 0}
          onCrosshair={setHoverTime}
          onCandleClick={(time) => {
            if (replay.phase === 'selecting') replay.startAt(time);
          }}
        />
        {replay.phase === 'selecting' ? (
          <View style={[styles.hint, compact && styles.hintCompact]}>
            <Text style={[styles.hintText, compact && styles.hintTextCompact]}>
              Tap a candle to start replay from there
            </Text>
            <Pressable onPress={replay.cancelSelecting} hitSlop={8} style={styles.hintCancelButton}>
              <Text style={styles.hintCancel}>Cancel</Text>
            </Pressable>
          </View>
        ) : null}
        {replay.active ? (
          <ReplayControls
            playing={replay.phase === 'playing'}
            speed={replay.speed}
            cursor={replay.cursor}
            total={replay.total}
            onJumpStart={replay.jumpToStart}
            onToggle={replay.toggle}
            onStepBack={() => replay.step(-1)}
            onStepForward={() => replay.step(1)}
            onSpeed={replay.cycleSpeed}
            onExit={replay.exit}
          />
        ) : null}
        {alertsOpen && alerts.data ? (
          <AlertsPanel
            data={alerts.data}
            notice={alerts.notice}
            busy={alerts.busy}
            onClose={() => setAlertsOpen(false)}
            onAddInstrument={alerts.addInstrument}
            onRemoveInstrument={alerts.removeInstrument}
            onSave={alerts.save}
            onCreateAlert={alerts.createAlert}
            onUpdateAlert={alerts.updateAlert}
            onToggleAlert={alerts.toggleAlert}
            onDeleteAlert={alerts.deleteAlert}
            onSendConfirmation={(email) => void alerts.sendConfirmation(email)}
            onRefreshStatus={() => void alerts.refreshEmailStatus()}
            onSaveWebhook={(url) => void alerts.saveWebhook(url)}
            onClearWebhook={alerts.clearWebhook}
            onClearNotice={alerts.clearNotice}
          />
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  chart: { flex: 1 },
  errorBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: 12,
    marginBottom: 6,
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#2a1216',
  },
  errorText: { color: theme.text, flex: 1, marginRight: 8, fontSize: 12 },
  retry: { color: theme.green, fontWeight: '800' },
  hint: {
    position: 'absolute',
    top: 10,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(18, 20, 23, 0.94)',
    borderWidth: 1,
    borderColor: theme.border,
  },
  hintCompact: {
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  hintText: { color: theme.text, fontSize: 12, textAlign: 'center', flexShrink: 1 },
  hintTextCompact: { fontSize: 11 },
  hintCancelButton: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: theme.panelRaised,
  },
  hintCancel: { color: theme.green, fontSize: 12, fontWeight: '700' },
});
