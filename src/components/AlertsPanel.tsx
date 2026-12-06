import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { MAX_INSTRUMENTS } from '../constants/market';
import { theme } from '../constants/theme';
import { searchUsdtSymbols } from '../services/marketData';
import { checkServer } from '../services/delivery';
import { AlertCondition, AlertTab, AppData, Instrument } from '../types/alerts';
import { formatTriggeredAt } from '../utils/date';
import { formatPrice, formatSymbol } from '../utils/format';
import { AlertDestinations } from './AlertDestinations';

const TABS: { id: AlertTab; label: string }[] = [
  { id: 'chart', label: 'This chart' },
  { id: 'all', label: 'All alerts' },
  { id: 'destinations', label: 'Destinations' },
];

const CONDITIONS: { id: AlertCondition; label: string }[] = [
  { id: 'crosses_above', label: 'Crosses above' },
  { id: 'crosses_below', label: 'Crosses below' },
  { id: 'reaches', label: 'Reaches' },
];

interface Props {
  data: AppData;
  notice: string | null;
  busy: boolean;
  onClose: () => void;
  onAddInstrument: (instrument: Instrument) => void;
  onRemoveInstrument: (symbol: string) => void;
  onSave: () => void;
  onCreateAlert: (input: { symbol: string; condition: AlertCondition; priceText: string }) => boolean;
  onUpdateAlert: (id: string, input: { condition: AlertCondition; priceText: string; enabled: boolean }) => boolean;
  onToggleAlert: (id: string) => void;
  onDeleteAlert: (id: string) => void;
  onSendConfirmation: (email: string) => void;
  onRefreshStatus: () => void;
  onSaveWebhook: (url: string) => void;
  onClearWebhook: () => void;
  onClearNotice: () => void;
}

export function AlertsPanel(props: Props) {
  const { width } = useWindowDimensions();
  const compact = width < 390;
  const [tab, setTab] = useState<AlertTab>('chart');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Instrument[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const [symbol, setSymbol] = useState(props.data.instruments[0]?.symbol ?? 'BTCUSDT');
  const [condition, setCondition] = useState<AlertCondition>('crosses_above');
  const [priceText, setPriceText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    if (tab !== 'destinations') return;
    let cancelled = false;
    setServerOnline(null);
    checkServer().then((online) => {
      if (!cancelled) setServerOnline(online);
    });
    return () => {
      cancelled = true;
    };
  }, [tab]);

  useEffect(() => {
    if (query.trim().length < 1) {
      setResults([]);
      setSearchError(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setSearching(true);
      searchUsdtSymbols(query)
        .then((rows) => {
          if (!cancelled) {
            setResults(rows);
            setSearchError(null);
          }
        })
        .catch((reason: unknown) => {
          if (!cancelled) setSearchError(reason instanceof Error ? reason.message : 'Search failed');
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const startEdit = (id: string) => {
    const alert = props.data.alerts.find((item) => item.id === id);
    if (!alert) return;
    setEditingId(id);
    setSymbol(alert.symbol);
    setCondition(alert.condition);
    setPriceText(String(alert.price));
    setTab('all');
  };

  const submitAlert = () => {
    const ok = editingId
      ? props.onUpdateAlert(editingId, { condition, priceText, enabled: true })
      : props.onCreateAlert({ symbol, condition, priceText });
    if (ok) {
      setEditingId(null);
      setPriceText('');
    }
  };

  return (
    <View style={[styles.panel, compact && styles.panelCompact]}>
      <View style={styles.header}>
        <Text style={[styles.title, compact && styles.titleCompact]} numberOfLines={1}>
          Alerts · BTC/USDT
        </Text>
        <Pressable onPress={props.onClose} hitSlop={8}>
          <Text style={styles.close}>✕</Text>
        </Pressable>
      </View>
      <View style={[styles.tabs, compact && styles.tabsCompact]}>
        {TABS.map((item) => {
          const selected = tab === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setTab(item.id)}
              style={[styles.tab, compact && styles.tabCompact, selected && styles.tabOn]}
            >
              <Text style={[styles.tabText, compact && styles.tabTextCompact, selected && styles.tabTextOn]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {props.notice ? (
        <Pressable onPress={props.onClearNotice} style={styles.notice}>
          <Text style={styles.noticeText}>{props.notice}</Text>
        </Pressable>
      ) : null}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        {tab === 'chart' ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Add instrument</Text>
            <TextInput
              value={query}
              onChangeText={setQuery}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="Type a symbol, e.g. ETH"
              placeholderTextColor={theme.faint}
              style={styles.input}
            />
            {searching ? <ActivityIndicator color={theme.green} /> : null}
            {searchError ? <Text style={styles.error}>{searchError}</Text> : null}
            {results.map((instrument) => (
              <Pressable
                key={instrument.symbol}
                style={styles.result}
                onPress={() => {
                  props.onAddInstrument(instrument);
                  setQuery('');
                  setResults([]);
                }}
              >
                <Text style={styles.resultText}>
                  {instrument.base}/{instrument.quote}
                </Text>
              </Pressable>
            ))}
            {props.data.instruments.map((instrument) => (
              <View key={instrument.symbol} style={styles.row}>
                <Text style={styles.rowText}>
                  {instrument.base}/{instrument.quote}
                </Text>
                <Pressable onPress={() => props.onRemoveInstrument(instrument.symbol)}>
                  <Text style={styles.remove}>Remove</Text>
                </Pressable>
              </View>
            ))}
            <Text style={styles.meta}>
              {props.data.instruments.length} / {MAX_INSTRUMENTS} instruments
            </Text>
            <Pressable onPress={props.onSave} style={styles.save}>
              <Text style={styles.saveText}>Save</Text>
            </Pressable>
          </View>
        ) : null}

        {tab === 'all' ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>{editingId ? 'Edit alert' : 'Create alert'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
              {props.data.instruments.map((instrument) => {
                const selected = symbol === instrument.symbol;
                return (
                  <Pressable
                    key={instrument.symbol}
                    disabled={Boolean(editingId)}
                    onPress={() => setSymbol(instrument.symbol)}
                    style={[styles.pill, selected && styles.pillOn]}
                  >
                    <Text style={[styles.pillText, selected && styles.pillTextOn]}>{formatSymbol(instrument.symbol)}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {CONDITIONS.map((item) => (
              <Pressable key={item.id} onPress={() => setCondition(item.id)} style={styles.choice}>
                <View style={[styles.radio, condition === item.id && styles.radioOn]} />
                <Text style={styles.rowText}>{item.label}</Text>
              </Pressable>
            ))}
            <TextInput
              value={priceText}
              onChangeText={setPriceText}
              keyboardType="decimal-pad"
              placeholder="Price"
              placeholderTextColor={theme.faint}
              style={styles.input}
            />
            <Pressable onPress={submitAlert} style={styles.save}>
              <Text style={styles.saveText}>{editingId ? 'Update alert' : 'Create alert'}</Text>
            </Pressable>
            {editingId ? (
              <Pressable onPress={() => setEditingId(null)}>
                <Text style={styles.link}>Cancel edit</Text>
              </Pressable>
            ) : null}
            {props.data.alerts.length === 0 ? <Text style={styles.meta}>No alerts yet.</Text> : null}
            {props.data.alerts.map((alert) => (
              <View key={alert.id} style={styles.alertCard}>
                <Text style={styles.rowText}>
                  {formatSymbol(alert.symbol)} {CONDITIONS.find((item) => item.id === alert.condition)?.label.toLowerCase()}{' '}
                  {formatPrice(alert.price)}
                </Text>
                <Text style={styles.meta}>
                  {alert.enabled ? 'Enabled' : 'Disabled'}
                  {alert.triggeredAt ? ` · Triggered ${formatTriggeredAt(alert.triggeredAt)}` : ' · Armed'}
                </Text>
                {alert.lastDelivery ? <Text style={styles.meta}>{alert.lastDelivery}</Text> : null}
                <View style={styles.alertActions}>
                  <Pressable onPress={() => props.onToggleAlert(alert.id)}>
                    <Text style={styles.link}>{alert.enabled ? 'Disable' : 'Enable'}</Text>
                  </Pressable>
                  <Pressable onPress={() => startEdit(alert.id)}>
                    <Text style={styles.link}>Edit</Text>
                  </Pressable>
                  <Pressable onPress={() => props.onDeleteAlert(alert.id)}>
                    <Text style={styles.remove}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {tab === 'destinations' ? (
          <AlertDestinations
            destinations={props.data.destinations}
            busy={props.busy}
            serverOnline={serverOnline}
            onSendConfirmation={props.onSendConfirmation}
            onRefreshStatus={props.onRefreshStatus}
            onSaveWebhook={props.onSaveWebhook}
            onClearWebhook={props.onClearWebhook}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    bottom: 8,
    maxWidth: 420,
    borderRadius: 16,
    backgroundColor: theme.panel,
    borderWidth: 1,
    borderColor: theme.border,
    overflow: 'hidden',
  },
  panelCompact: {
    left: 6,
    right: 6,
    top: 6,
    bottom: 6,
    borderRadius: 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 12,
    gap: 8,
  },
  title: { color: theme.text, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  titleCompact: { fontSize: 14 },
  close: { color: theme.muted, fontSize: 18 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 12 },
  tabsCompact: { paddingHorizontal: 10, paddingVertical: 10, gap: 5 },
  tab: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: theme.panelRaised },
  tabCompact: { paddingHorizontal: 8, paddingVertical: 5 },
  tabOn: { backgroundColor: theme.green },
  tabText: { color: theme.muted, fontSize: 12, fontWeight: '700' },
  tabTextCompact: { fontSize: 11 },
  tabTextOn: { color: theme.greenInk },
  notice: { marginHorizontal: 12, marginBottom: 8, padding: 8, borderRadius: 8, backgroundColor: '#241418' },
  noticeText: { color: theme.text, fontSize: 12 },
  body: { padding: 12, paddingTop: 0, gap: 8 },
  section: { gap: 8 },
  sectionLabel: { color: theme.text, fontSize: 13, fontWeight: '700' },
  input: {
    color: theme.text,
    backgroundColor: theme.input,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  result: { paddingVertical: 8 },
  resultText: { color: theme.green, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
  rowText: { color: theme.text, fontSize: 14 },
  remove: { color: theme.danger, fontWeight: '700' },
  meta: { color: theme.muted, fontSize: 12 },
  save: {
    alignSelf: 'flex-end',
    backgroundColor: theme.green,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  saveText: { color: theme.greenInk, fontWeight: '800' },
  error: { color: theme.danger, fontSize: 12 },
  pills: { gap: 6 },
  pill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: theme.panelRaised },
  pillOn: { backgroundColor: theme.green },
  pillText: { color: theme.muted, fontSize: 12, fontWeight: '700' },
  pillTextOn: { color: theme.greenInk },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  radio: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: theme.faint },
  radioOn: { borderColor: theme.green, backgroundColor: theme.green },
  link: { color: theme.green, fontWeight: '700' },
  alertCard: {
    gap: 4,
    padding: 10,
    borderRadius: 10,
    backgroundColor: theme.bg,
  },
  alertActions: { flexDirection: 'row', gap: 14, marginTop: 4 },
});
