import { StyleSheet } from 'react-native';
import {
  ALERT_DIRECTIONS,
  ALERT_TIMEFRAMES,
  DESTINATION_KINDS,
  DESTINATION_LABEL,
  DIRECTION_LABEL,
  timeframeLabel,
} from '../../../shared/alerts';
import { theme } from '../../constants/theme';
import type { AlertDirection, AlertRule, AlertTimeframe, DestinationKind, DestinationStatus } from '../../types/alerts';
import { formatTriggeredAt } from '../../utils/date';
import { AppText, Tile, TileGrid } from '../ui';

export function isConfigured(status: DestinationStatus | null, kind: DestinationKind): boolean {
  if (kind === 'phone') return true;
  if (!status) return false;
  if (kind === 'email') return status.emailConfirmed && Boolean(status.email);
  if (kind === 'discord') return Boolean(status.discord);
  return Boolean(status.webhook);
}

export function configuredKinds(status: DestinationStatus | null): DestinationKind[] {
  return DESTINATION_KINDS.filter((kind) => isConfigured(status, kind));
}

export function TimeframeChips({
  value,
  onChange,
}: {
  value: AlertTimeframe;
  onChange: (next: AlertTimeframe) => void;
}) {
  return (
    <TileGrid>
      {ALERT_TIMEFRAMES.map((timeframe) => (
        <Tile key={timeframe} label={timeframeLabel(timeframe)} selected={value === timeframe} onPress={() => onChange(timeframe)} />
      ))}
    </TileGrid>
  );
}

export function DirectionChips({
  value,
  onChange,
}: {
  value: AlertDirection;
  onChange: (next: AlertDirection) => void;
}) {
  return (
    <TileGrid columns={3}>
      {ALERT_DIRECTIONS.map((direction) => (
        <Tile key={direction} label={DIRECTION_LABEL[direction]} selected={value === direction} onPress={() => onChange(direction)} />
      ))}
    </TileGrid>
  );
}

export function DestinationChips({
  value,
  status,
  onChange,
}: {
  value: DestinationKind[];
  status: DestinationStatus | null;
  onChange: (next: DestinationKind[]) => void;
}) {
  return (
    <TileGrid columns={4}>
      {DESTINATION_KINDS.map((kind) => {
        const on = value.includes(kind);
        const ready = isConfigured(status, kind);
        return (
          <Tile
            key={kind}
            label={DESTINATION_LABEL[kind]}
            selected={on}
            disabled={!ready && !on}
            onPress={() => onChange(on ? value.filter((item) => item !== kind) : [...value, kind])}
          />
        );
      })}
    </TileGrid>
  );
}

export function alertStatus(alert: AlertRule): string {
  if (!alert.enabled) return 'Paused';
  if (alert.lastTriggeredAt) return `Last fired ${formatTriggeredAt(alert.lastTriggeredAt)}`;
  return 'Watching';
}

export function destinationsText(alert: AlertRule, status: DestinationStatus | null): string {
  return alert.destinations
    .map((kind) => (isConfigured(status, kind) ? DESTINATION_LABEL[kind] : `${DESTINATION_LABEL[kind]} (not set up)`))
    .join(' · ');
}

export function EmptyLine({ text }: { text: string }) {
  return <AppText style={styles.empty}>{text}</AppText>;
}

const styles = StyleSheet.create({
  empty: { color: theme.faint, fontSize: 13 },
});
