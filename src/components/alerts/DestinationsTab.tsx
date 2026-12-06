import { Link, Mail, MessageCircle, Smartphone, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { radius, theme } from '../../constants/theme';
import type { AlertsController } from '../../hooks/useAlerts';
import { AppText, Button, Field, SectionLabel } from '../ui';

function Card({
  icon: Icon,
  title,
  state,
  ok,
  children,
}: {
  icon: LucideIcon;
  title: string;
  state: string;
  ok: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Icon size={18} color={theme.text} strokeWidth={2} />
        <SectionLabel>{title}</SectionLabel>
        <View style={[styles.pill, ok && styles.pillOk]}>
          <View style={[styles.dot, { backgroundColor: ok ? theme.accent : theme.faint }]} />
          <AppText weight="medium" style={[styles.pillText, ok && styles.pillTextOk]} numberOfLines={1}>
            {state}
          </AppText>
        </View>
      </View>
      {children}
    </View>
  );
}

export function DestinationsTab({ alerts }: { alerts: AlertsController }) {
  const [email, setEmail] = useState('');
  const [discord, setDiscord] = useState('');
  const [webhook, setWebhook] = useState('');
  const status = alerts.destinations;
  const disabled = alerts.busy || !alerts.configured;

  return (
    <View style={styles.wrap}>
      <AppText style={styles.copy}>
        Alerts run on the alert server, so they keep firing when this app is closed. Choose where each alert is sent
        under Send to.
      </AppText>
      <View style={styles.server}>
        <View
          style={[
            styles.dot,
            { backgroundColor: alerts.serverOnline ? theme.accent : alerts.serverOnline === false ? theme.danger : theme.faint },
          ]}
        />
        <AppText style={styles.serverText}>
          {!alerts.configured
            ? 'No alert server is configured for this build (EXPO_PUBLIC_API_BASE_URL).'
            : alerts.serverOnline == null
              ? 'Connecting to the alert server…'
              : alerts.serverOnline
                ? 'Alert server connected'
                : 'Alert server unreachable'}
        </AppText>
        <Button label="Refresh" variant="ghost" compact onPress={() => void alerts.refresh()} disabled={!alerts.configured} />
      </View>

      <Card
        icon={Mail}
        title="Email"
        ok={Boolean(status?.emailConfirmed)}
        state={status?.emailConfirmed ? 'Confirmed' : 'Not set up'}
      >
        {status?.emailConfirmed && status.email ? (
          <View style={styles.savedRow}>
            <AppText style={styles.saved} numberOfLines={1}>{status.email}</AppText>
            <Button label="Remove" variant="danger" compact onPress={() => void alerts.removeEmail()} disabled={disabled} />
          </View>
        ) : null}
        <Field
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          placeholder="you@email.com"
          accessibilityLabel={status?.emailConfirmed ? 'Change alert email' : 'Alert email'}
        />
        <Button
          label="Send confirmation link"
          variant="secondary"
          onPress={() => void alerts.sendEmailConfirmation(email.trim())}
          disabled={disabled || email.trim().length === 0}
        />
        <AppText style={styles.hint}>Open the link in the email, then tap Refresh above.</AppText>
      </Card>

      <Card icon={MessageCircle} title="Discord" ok={Boolean(status?.discord)} state={status?.discord ? 'Connected' : 'Not set up'}>
        {status?.discord ? (
          <View style={styles.savedRow}>
            <AppText style={styles.saved} numberOfLines={1}>{status.discord}</AppText>
            <Button label="Remove" variant="danger" compact onPress={() => void alerts.removeDiscord()} disabled={disabled} />
          </View>
        ) : (
          <>
            <Field
              value={discord}
              onChangeText={setDiscord}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="https://discord.com/api/webhooks/…"
              accessibilityLabel="Discord webhook URL"
            />
            <Button
              label="Add Discord"
              onPress={async () => {
                if (await alerts.saveDiscord(discord)) setDiscord('');
              }}
              disabled={disabled || discord.trim().length === 0}
              loading={alerts.busy}
            />
            <AppText style={styles.hint}>Server settings → Integrations → Webhooks → New Webhook → Copy URL.</AppText>
          </>
        )}
      </Card>

      <Card icon={Link} title="Webhook" ok={Boolean(status?.webhook)} state={status?.webhook ? 'Connected' : 'Not set up'}>
        {status?.webhook ? (
          <View style={styles.savedRow}>
            <AppText style={styles.saved} numberOfLines={1}>{status.webhook}</AppText>
            <Button label="Remove" variant="danger" compact onPress={() => void alerts.removeWebhook()} disabled={disabled} />
          </View>
        ) : (
          <>
            <Field
              value={webhook}
              onChangeText={setWebhook}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              placeholder="https://example.com/hooks/gainzalgo"
              accessibilityLabel="Webhook URL"
            />
            <Button
              label="Add webhook"
              onPress={async () => {
                if (await alerts.saveWebhook(webhook)) setWebhook('');
              }}
              disabled={disabled || webhook.trim().length === 0}
              loading={alerts.busy}
            />
            <AppText style={styles.hint}>
              Receives a JSON POST: type, symbol, timeframe, signal (BUY/SELL), price, candleTime, firedAt.
            </AppText>
          </>
        )}
      </Card>

      <View style={styles.server}>
        <Smartphone size={16} color={status?.push ? theme.accent : theme.faint} strokeWidth={2} />
        <AppText style={styles.serverText}>
          {status?.push
            ? 'Phone: push notifications are on, so alerts sent to Phone arrive even when the app is closed.'
            : 'Phone: alerts sent to Phone show as a notification while the app is open. With the installed app and notifications allowed, they arrive as push even when it is closed.'}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  copy: { color: theme.muted, fontSize: 13, lineHeight: 19 },
  server: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  serverText: { flex: 1, color: theme.muted, fontSize: 12 },
  card: {
    gap: 10,
    padding: 14,
    borderRadius: radius.row,
    backgroundColor: theme.tile,
    borderWidth: 1,
    borderColor: theme.border,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: theme.surface2,
  },
  pillOk: { backgroundColor: theme.accentSoft },
  pillText: { color: theme.faint, fontSize: 11 },
  pillTextOk: { color: theme.accent },
  dot: { width: 6, height: 6, borderRadius: 3 },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  saved: { flex: 1, fontSize: 14 },
  hint: { color: theme.faint, fontSize: 12 },
});
