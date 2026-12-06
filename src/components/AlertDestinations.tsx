import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { theme } from '../constants/theme';
import { DestinationConfig } from '../types/alerts';

interface Props {
  destinations: DestinationConfig;
  busy: boolean;
  serverOnline: boolean | null;
  onSendConfirmation: (email: string) => void;
  onRefreshStatus: () => void;
  onSaveWebhook: (url: string) => void;
  onClearWebhook: () => void;
}

export function AlertDestinations({
  destinations,
  busy,
  serverOnline,
  onSendConfirmation,
  onRefreshStatus,
  onSaveWebhook,
  onClearWebhook,
}: Props) {
  const [email, setEmail] = useState('');
  const [webhook, setWebhook] = useState(destinations.discordWebhookUrl);

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>Discord and webhook destinations</Text>
      <Text style={styles.copy}>
        Triggered price alerts are delivered by the local server. The app does not send mail or Discord requests itself.
      </Text>
      <Text style={[styles.server, { color: serverOnline ? theme.candleUp : theme.muted }]}>
        {serverOnline == null ? 'Checking alert server…' : serverOnline ? 'Alert server reachable' : 'Alert server unreachable'}
      </Text>

      <View style={styles.card}>
        <View style={styles.labelRow}>
          <Text style={styles.label}>Email</Text>
          <View style={[styles.dot, { backgroundColor: destinations.emailConfirmed ? theme.green : theme.faint }]} />
        </View>
        <Text style={styles.value}>{destinations.emailConfirmed ? destinations.email : 'Not confirmed'}</Text>
        <Text style={styles.label}>Change alert email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          placeholder="you@email.com"
          placeholderTextColor={theme.faint}
          style={styles.input}
        />
        <Pressable disabled={busy} onPress={() => onSendConfirmation(email)} style={styles.linkButton}>
          <Text style={styles.linkText}>Send confirmation link</Text>
        </Pressable>
        <Pressable disabled={busy} onPress={onRefreshStatus} style={styles.linkButton}>
          <Text style={styles.linkText}>Refresh confirmation status</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Type</Text>
        <View style={styles.type}>
          <Text style={styles.value}>Discord webhook</Text>
        </View>
        <Text style={styles.label}>Discord webhook URL</Text>
        <TextInput
          value={webhook}
          onChangeText={setWebhook}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="https://discord.com/api/webhooks/…"
          placeholderTextColor={theme.faint}
          style={styles.input}
        />
        <Pressable disabled={busy} onPress={() => onSaveWebhook(webhook)} style={styles.add}>
          {busy ? <ActivityIndicator color={theme.greenInk} /> : <Text style={styles.addText}>Add</Text>}
        </Pressable>
        {destinations.discordWebhookUrl ? (
          <View style={styles.savedRow}>
            <Text style={styles.saved} numberOfLines={1}>
              Webhook saved
            </Text>
            <Pressable onPress={onClearWebhook}>
              <Text style={styles.remove}>Remove</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={styles.empty}>No destinations yet. Discord alerts need one before they can send.</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  heading: { color: theme.text, fontSize: 14, fontWeight: '700' },
  copy: { color: theme.muted, fontSize: 12, lineHeight: 17 },
  server: { fontSize: 12, fontWeight: '600' },
  card: {
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: '#242a36',
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { color: theme.muted, fontSize: 12 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  value: { color: theme.text, fontSize: 14 },
  input: {
    color: theme.text,
    backgroundColor: theme.input,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
  },
  linkButton: { alignSelf: 'flex-start' },
  linkText: { color: theme.green, fontSize: 13, fontWeight: '600' },
  type: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    backgroundColor: theme.input,
  },
  add: {
    backgroundColor: theme.green,
    borderRadius: 8,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { color: theme.greenInk, fontWeight: '800' },
  savedRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  saved: { color: theme.text, flex: 1, marginRight: 8 },
  remove: { color: theme.danger, fontWeight: '700' },
  empty: { color: theme.faint, fontSize: 12 },
});
