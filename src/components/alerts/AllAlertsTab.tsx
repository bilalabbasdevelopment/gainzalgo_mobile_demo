import { Plus, Trash2, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, View } from 'react-native';
import { DESTINATION_LABEL, formatPair } from '../../../shared/alerts';
import { radius, theme } from '../../constants/theme';
import type { AlertsController } from '../../hooks/useAlerts';
import { ExchangeSymbol, searchUsdtSymbols } from '../../services/marketData';
import type { AlertDirection, AlertPatch, AlertRule, AlertTimeframe, DestinationKind } from '../../types/alerts';
import { formatTriggeredAt } from '../../utils/date';
import { formatPrice } from '../../utils/format';
import { AppText, Button, Field, SectionLabel } from '../ui';
import { alertStatus, configuredKinds, DestinationChips, DirectionChips, EmptyLine, TimeframeChips } from './shared';

interface Draft {
  key: string;
  symbol: string;
  timeframe: AlertTimeframe;
  direction: AlertDirection;
  destinations: DestinationKind[];
}

interface RowValue {
  timeframe: AlertTimeframe;
  direction: AlertDirection;
  destinations: DestinationKind[];
  enabled: boolean;
}

export function AllAlertsTab({ alerts, defaultTimeframe }: { alerts: AlertsController; defaultTimeframe: AlertTimeframe }) {
  const [edits, setEdits] = useState<Record<string, AlertPatch>>({});
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ExchangeSymbol[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (query.trim().length < 1) {
      setResults([]);
      setSearchError(null);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setSearching(true);
      searchUsdtSymbols(query)
        .then((rows) => {
          if (cancelled) return;
          setResults(rows);
          setSearchError(rows.length === 0 ? 'No USDT market matches that.' : null);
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

  // Group saved alerts by instrument, in a stable order.
  const groups = useMemo(() => {
    const bySymbol = new Map<string, AlertRule[]>();
    for (const alert of alerts.alerts) bySymbol.set(alert.symbol, [...(bySymbol.get(alert.symbol) ?? []), alert]);
    return [...bySymbol.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [alerts.alerts]);

  const valueOf = (alert: AlertRule): RowValue => ({
    timeframe: alert.timeframe,
    direction: alert.direction,
    destinations: alert.destinations,
    enabled: alert.enabled,
    ...edits[alert.id],
  });

  const edit = (alert: AlertRule, patch: AlertPatch) => {
    setEdits((current) => {
      const merged: AlertPatch = { ...current[alert.id], ...patch };
      // Drop fields that are back to their saved value, so "Save" only lights up for real changes.
      for (const key of Object.keys(merged) as (keyof AlertPatch)[]) {
        if (JSON.stringify(merged[key]) === JSON.stringify(alert[key])) delete merged[key];
      }
      const next = { ...current };
      if (Object.keys(merged).length === 0) delete next[alert.id];
      else next[alert.id] = merged;
      return next;
    });
  };

  const addInstrument = (instrument: ExchangeSymbol) => {
    setQuery('');
    setResults([]);
    setDrafts((current) => [
      ...current,
      {
        key: `${instrument.symbol}-${Date.now()}`,
        symbol: instrument.symbol,
        timeframe: defaultTimeframe,
        direction: 'both',
        destinations: configuredKinds(alerts.destinations),
      },
    ]);
  };

  const editDraft = (key: string, patch: Partial<Draft>) =>
    setDrafts((current) => current.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)));

  const dirty = Object.keys(edits).length > 0 || drafts.length > 0;

  const save = async () => {
    setSaving(true);
    try {
      // Edits whose alert was deleted meanwhile are dropped.
      const live = Object.fromEntries(
        Object.entries(edits).filter(([id]) => alerts.alerts.some((alert) => alert.id === id)),
      );
      if (!(await alerts.saveAlerts(live))) return;
      setEdits({});
      const remaining: Draft[] = [];
      for (const draft of drafts) {
        const ok = await alerts.createAlert({
          symbol: draft.symbol,
          timeframe: draft.timeframe,
          direction: draft.direction,
          destinations: draft.destinations,
        });
        if (!ok) remaining.push(draft);
      }
      setDrafts(remaining);
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    setEdits({});
    setDrafts([]);
  };

  return (
    <View style={styles.wrap}>
      <Field
        label="Add instrument"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="Type a symbol, e.g. ETH"
      />
      {searching ? <ActivityIndicator color={theme.accent} /> : null}
      {searchError ? <AppText style={styles.error}>{searchError}</AppText> : null}
      {results.map((instrument) => (
        <Pressable
          key={instrument.symbol}
          onPress={() => addInstrument(instrument)}
          style={({ pressed }) => [styles.result, pressed && styles.resultPressed]}
          accessibilityRole="button"
        >
          <AppText weight="semibold">{instrument.base}/{instrument.quote}</AppText>
          <Plus size={18} color={theme.accent} strokeWidth={2} />
        </Pressable>
      ))}

      {drafts.map((draft) => (
        <View key={draft.key} style={[styles.card, styles.draft]}>
          <View style={styles.cardHead}>
            <AppText weight="bold" style={styles.pair}>{formatPair(draft.symbol)}</AppText>
            <AppText style={styles.badge}>New · not saved</AppText>
            <Pressable
              onPress={() => setDrafts((current) => current.filter((item) => item.key !== draft.key))}
              hitSlop={13}
              accessibilityRole="button"
              accessibilityLabel="Remove new alert"
            >
              <X size={18} color={theme.muted} strokeWidth={2} />
            </Pressable>
          </View>
          <TimeframeChips value={draft.timeframe} onChange={(timeframe) => editDraft(draft.key, { timeframe })} />
          <DirectionChips value={draft.direction} onChange={(direction) => editDraft(draft.key, { direction })} />
          <DestinationChips
            value={draft.destinations}
            status={alerts.destinations}
            onChange={(destinations) => editDraft(draft.key, { destinations })}
          />
        </View>
      ))}

      {groups.length === 0 && drafts.length === 0 ? (
        <EmptyLine text="No alerts yet. Create one on This chart, or add an instrument above." />
      ) : null}

      {groups.map(([symbol, rows]) => (
        <View key={symbol} style={styles.group}>
          <SectionLabel>{formatPair(symbol)}</SectionLabel>
          {rows.map((alert) => {
            const value = valueOf(alert);
            const changed = Boolean(edits[alert.id]);
            return (
              <View key={alert.id} style={[styles.card, changed && styles.changed]}>
                <View style={styles.cardHead}>
                  <AppText style={[styles.meta, value.enabled && alert.lastTriggeredAt ? styles.fired : null]}>
                    {changed ? 'Edited · not saved' : alertStatus(alert)}
                  </AppText>
                  <Switch
                    value={value.enabled}
                    onValueChange={(enabled) => edit(alert, { enabled })}
                    trackColor={{ false: theme.surface3, true: theme.accentDim }}
                    thumbColor={value.enabled ? theme.accent : theme.muted}
                    ios_backgroundColor={theme.surface3}
                    accessibilityLabel="Alert on"
                  />
                  <Pressable
                    onPress={() => {
                      setEdits(({ [alert.id]: _removed, ...rest }) => rest);
                      void alerts.deleteAlert(alert.id);
                    }}
                    hitSlop={13}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${formatPair(symbol)} ${alert.timeframe} alert`}
                  >
                    <Trash2 size={18} color={theme.danger} strokeWidth={2} />
                  </Pressable>
                </View>
                <TimeframeChips value={value.timeframe} onChange={(timeframe) => edit(alert, { timeframe })} />
                <DirectionChips value={value.direction} onChange={(direction) => edit(alert, { direction })} />
                <DestinationChips
                  value={value.destinations}
                  status={alerts.destinations}
                  onChange={(destinations) => edit(alert, { destinations })}
                />
              </View>
            );
          })}
        </View>
      ))}

      {dirty ? (
        <View style={styles.actions}>
          <Button label="Discard" variant="secondary" onPress={discard} style={styles.action} disabled={saving} />
          <Button label="Save" onPress={() => void save()} loading={saving} style={styles.action} />
        </View>
      ) : null}

      <SectionLabel>Recent alerts</SectionLabel>
      {alerts.events.length === 0 ? <EmptyLine text="Alerts that fire will be listed here." /> : null}
      {alerts.events.slice(0, 20).map((event) => {
        const buy = event.side === 'buy';
        // Events saved before the Phone destination existed call it 'push'.
        const delivered = Object.entries(event.delivery)
          .map(([kind, outcome]) => `${DESTINATION_LABEL[kind as DestinationKind] ?? 'Phone'} ${outcome}`)
          .join(' · ');
        return (
          <View key={event.id} style={styles.event}>
            <View style={[styles.side, { backgroundColor: buy ? theme.accentSoft : theme.dangerSoft }]}>
              <AppText weight="bold" style={{ color: buy ? theme.accent : theme.danger, fontSize: 11 }}>
                {buy ? 'BUY' : 'SELL'}
              </AppText>
            </View>
            <View style={styles.eventText}>
              <AppText weight="semibold" style={styles.eventTitle}>
                {formatPair(event.symbol)} · {event.timeframe} · {formatPrice(event.price)}
              </AppText>
              <AppText style={styles.meta}>
                {formatTriggeredAt(event.firedAt)}
                {delivered ? ` · ${delivered}` : ''}
              </AppText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  error: { color: theme.danger, fontSize: 12 },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.small,
    backgroundColor: theme.tile,
  },
  resultPressed: { backgroundColor: theme.surface2 },
  group: { gap: 8 },
  card: {
    gap: 10,
    padding: 12,
    borderRadius: radius.row,
    backgroundColor: theme.tile,
    borderWidth: 1,
    borderColor: theme.border,
  },
  draft: { borderColor: theme.accentLine },
  changed: { borderColor: theme.accentLine },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pair: { flex: 1, fontSize: 15 },
  badge: { color: theme.accent, fontSize: 12 },
  meta: { flex: 1, color: theme.faint, fontSize: 12 },
  fired: { color: theme.accent },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1 },
  event: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  side: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  eventText: { flex: 1, gap: 2 },
  eventTitle: { fontSize: 13 },
});
