import { Scissors } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { timeframeLabel } from '../../shared/alerts';
import { computeSignals } from '../../shared/signals';
import { AlertsSheet } from '../components/alerts/AlertsSheet';
import { ChartOptionsSheet } from '../components/ChartOptionsSheet';
import { ChartAttribution } from '../components/GainzAlgoLogo';
import { Legend } from '../components/Legend';
import { ReplayBar } from '../components/replay/ReplayBar';
import { TradeResultCard } from '../components/replay/TradeResultCard';
import { TradingSheet } from '../components/replay/TradingSheet';
import { TopBar } from '../components/TopBar';
import { ChartPriceLine, TradingChart } from '../components/TradingChart';
import { AppText, Button, Notice } from '../components/ui';
import { CHART_LABEL, CHART_SYMBOL, SIGNALS_LABEL } from '../constants/market';
import { radius, theme } from '../constants/theme';
import { useAlerts } from '../hooks/useAlerts';
import { useMarketData } from '../hooks/useMarketData';
import { useReplay } from '../hooks/useReplay';
import { AlertTab } from '../types/alerts';
import { Timeframe } from '../types/market';
import { formatPrice } from '../utils/format';

export default function ChartScreen() {
  const [timeframe, setTimeframe] = useState<Timeframe>('1h');
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [alertsTab, setAlertsTab] = useState<AlertTab | null>(null);
  const [tradingOpen, setTradingOpen] = useState(false);
  const [barHidden, setBarHidden] = useState(false);
  // Live updates pause while picking a replay start and during replay, so candles do not shift underneath.
  const [live, setLive] = useState(true);
  const market = useMarketData(timeframe, live);
  const r = useReplay(market.candles, timeframe);
  const alerts = useAlerts();

  useEffect(() => {
    setLive(r.phase === 'idle');
    if (r.phase === 'idle') setBarHidden(false);
  }, [r.phase]);

  // Development only: open a given screen from a link (exp://…/--/?demo=options) so screenshots can be taken
  // without tapping. Release builds ignore the parameter.
  const [demo, setDemo] = useState<string | null>(null);
  const demoDone = useRef<string | null>(null);
  useEffect(() => {
    if (!__DEV__) return;
    const read = (url?: string | null) => setDemo(url?.match(/[?&]demo=([\w-]+)/)?.[1] ?? null);
    void Linking.getInitialURL().then(read);
    const sub = Linking.addEventListener('url', ({ url }) => read(url));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!__DEV__ || !demo || demoDone.current === demo || market.candles.length < 100) return;
    demoDone.current = demo;
    const from = market.candles[market.candles.length - 80].time;
    if (demo === 'options') setOptionsOpen(true);
    if (demo === 'alerts') setAlertsTab('chart');
    if (demo === 'alerts-all') setAlertsTab('all');
    if (demo === 'destinations') setAlertsTab('destinations');
    if (demo === 'pick') r.beginSelecting();
    if (demo === 'replay' || demo === 'trading' || demo === 'interval-menu') r.startAt(from);
    if (demo === 'trading') setTradingOpen(true);
    if (demo === 'intrabar') {
      r.startAt(from);
      r.setUpdateInterval('1m');
      r.toggle();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, market.candles.length]);

  const displayed = r.active ? r.visible : market.candles;
  const hover = hoverTime == null ? null : displayed.find((candle) => candle.time === hoverTime) ?? null;
  const last = displayed[displayed.length - 1] ?? null;

  // Signals print on closed candles only, so the live (still forming) candle is left out.
  const markers = useMemo(() => computeSignals(r.active ? displayed : displayed.slice(0, -1)), [displayed, r.active]);

  const lines: ChartPriceLine[] = useMemo(() => {
    const position = r.position;
    if (!position) return [];
    const buy = position.side === 'buy';
    const next: ChartPriceLine[] = [
      { price: position.entryPrice, title: buy ? 'Buy' : 'Sell', color: buy ? theme.candleUp : theme.candleDown },
    ];
    if (position.takeProfit != null) next.push({ price: position.takeProfit, title: 'TP', color: theme.candleUp, dashed: true });
    if (position.stopLoss != null) next.push({ price: position.stopLoss, title: 'SL', color: theme.candleDown, dashed: true });
    return next;
  }, [r.position]);

  const latestSignal = markers[markers.length - 1];
  const chartSummary = [
    `${CHART_LABEL} ${timeframeLabel(timeframe)} candlestick chart${r.active ? ' in replay' : ''}`,
    last ? `last close ${formatPrice(last.close)}` : 'loading',
    latestSignal ? `latest signal ${latestSignal.side.toUpperCase()} at ${formatPrice(latestSignal.price)}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  const changeTimeframe = (next: Timeframe) => {
    r.exit();
    setHoverTime(null);
    setTimeframe(next);
  };

  const legendStatus = r.active || r.phase === 'selecting' ? 'Replay' : market.connected ? null : 'Reconnecting…';

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <TopBar
        signalsLabel={SIGNALS_LABEL}
        optionsOpen={optionsOpen}
        onSignals={() => setAlertsTab('chart')}
        onOptions={() => setOptionsOpen(true)}
      />
      <Legend timeframe={timeframe} candle={hover ?? last} status={legendStatus} />
      {market.error ? (
        <View style={styles.errorBar}>
          <AppText style={styles.errorText}>{market.error}</AppText>
          <Button label="Retry" variant="ghost" compact onPress={market.reload} />
        </View>
      ) : null}

      <View style={styles.chart}>
        <TradingChart
          candles={displayed}
          summary={chartSummary}
          resetKey={r.active ? 'replay' : `live-${timeframe}`}
          loading={market.loading && displayed.length === 0}
          markers={markers}
          lines={lines}
          onCrosshair={setHoverTime}
          onCandleClick={(time) => {
            if (r.phase === 'selecting') r.startAt(time);
          }}
        />

        {displayed.length > 0 ? <ChartAttribution /> : null}

        {r.phase === 'selecting' ? (
          <View style={styles.hintWrap} pointerEvents="box-none">
            <View style={styles.hint}>
              <Scissors size={10} color={theme.accent} strokeWidth={2} />
              <AppText style={styles.hintText}>Tap a candle to start replay from there</AppText>
              <Pressable onPress={r.cancelSelecting} hitSlop={12} accessibilityRole="button">
                <AppText style={styles.hintCancel}>Cancel</AppText>
              </Pressable>
            </View>
          </View>
        ) : null}

        {alerts.notice && alertsTab == null ? (
          <View style={styles.toast}>
            <Notice text={alerts.notice} onDismiss={alerts.clearNotice} />
          </View>
        ) : null}

        {r.result ? <TradeResultCard result={r.result} onDone={r.dismissResult} /> : null}
      </View>

      {r.active ? (
        <ReplayBar
          playing={r.phase === 'playing'}
          speed={r.speed}
          updateInterval={r.updateInterval}
          intervalOptions={r.intervalOptions}
          onUpdateInterval={r.setUpdateInterval}
          cursor={r.cursor}
          total={r.total}
          atEnd={r.atEnd}
          currentClose={r.current?.close ?? null}
          position={r.position}
          hidden={barHidden}
          menuInitiallyOpen={__DEV__ && demo === 'interval-menu'}
          onReselect={r.beginSelecting}
          onToggle={r.toggle}
          onStepBack={r.stepBack}
          onStepForward={r.stepForward}
          onJumpToEnd={r.jumpToEnd}
          onSpeed={r.cycleSpeed}
          onHide={setBarHidden}
          onClosePosition={r.closeTrade}
          onExit={r.exit}
        />
      ) : (
        <SafeAreaView edges={['bottom']} style={styles.bottomInset} />
      )}

      <ChartOptionsSheet
        visible={optionsOpen}
        timeframe={timeframe}
        replayActive={r.active}
        onClose={() => setOptionsOpen(false)}
        onTimeframe={changeTimeframe}
        onAddAlert={() => setAlertsTab('chart')}
        onReplay={r.beginSelecting}
        onTrading={() => setTradingOpen(true)}
        onExitReplay={r.exit}
      />
      <AlertsSheet
        visible={alertsTab != null}
        initialTab={alertsTab ?? 'chart'}
        symbol={CHART_SYMBOL}
        signalsLabel={SIGNALS_LABEL}
        timeframe={timeframe}
        alerts={alerts}
        onClose={() => setAlertsTab(null)}
      />
      <TradingSheet
        visible={tradingOpen}
        price={r.current?.close ?? null}
        hasPosition={Boolean(r.position)}
        onClose={() => setTradingOpen(false)}
        onConfirm={(order) => r.placeOrder(order)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  chart: { flex: 1 },
  bottomInset: { backgroundColor: theme.bg },
  errorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginBottom: 8,
    paddingLeft: 12,
    borderRadius: radius.small,
    backgroundColor: theme.dangerSoft,
  },
  errorText: { flex: 1, fontSize: 12 },
  hintWrap: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  // The site's "Click a candle to start replay from there · Esc to cancel" pill.
  hint: {
    width: 200,
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: theme.floating,
    borderWidth: 1,
    borderColor: 'rgba(83, 244, 69, 0.5)',
  },
  hintText: { flex: 1, fontSize: 13, color: theme.text, lineHeight: 16 },
  hintCancel: { fontSize: 13, color: theme.faint, textDecorationLine: 'underline' },
  toast: { position: 'absolute', top: 8, left: 12, right: 12 },
});
