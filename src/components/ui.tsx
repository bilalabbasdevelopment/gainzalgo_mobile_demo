import { Check, ChevronRight, X, type LucideIcon } from 'lucide-react-native';
import { ReactNode, useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TextInputProps,
  TextProps,
  View,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { font, radius, theme } from '../constants/theme';

export type { LucideIcon };

type Weight = keyof typeof font;

export function AppText({ weight = 'regular', style, ...rest }: TextProps & { weight?: Weight }) {
  // Scales with the system text size, capped so dense chart rows do not break apart.
  return <Text maxFontSizeMultiplier={1.5} {...rest} style={[styles.text, { fontFamily: font[weight] }, style]} />;
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

/** Site button: 44pt, 12pt corners; primary is #53f445 with black 14/600 text. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  icon: Icon,
  style,
  compact,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: LucideIcon;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  const inactive = disabled || loading;
  const ink =
    variant === 'primary' ? theme.accentInk : variant === 'danger' ? theme.danger : variant === 'ghost' ? theme.accent : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(inactive) }}
      disabled={inactive}
      onPress={onPress}
      hitSlop={compact ? 4 : 0}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        styles[variant],
        pressed && !inactive && styles.pressed,
        inactive && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={ink} size="small" />
      ) : (
        <>
          {Icon ? <Icon size={18} color={ink} strokeWidth={2} /> : null}
          <AppText weight="semibold" style={[styles.buttonText, { color: ink }]}>
            {label}
          </AppText>
        </>
      )}
    </Pressable>
  );
}

/** Square toolbar button, like the site's 44pt "Chart options" button. */
export function ToolbarButton({
  icon: Icon,
  label,
  onPress,
  active,
  rounded = radius.row,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  active?: boolean;
  rounded?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: Boolean(active) }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.toolbarButton,
        { borderRadius: rounded },
        active && styles.toolbarButtonOn,
        pressed && styles.pressed,
      ]}
    >
      <Icon size={20} color={active ? theme.accent : theme.text} strokeWidth={2} />
    </Pressable>
  );
}

/** 44pt tile with 16pt corners, as in the site's timeframe grid. Selected: green tint and text. */
export function Tile({
  label,
  selected,
  onPress,
  disabled,
  style,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, selected && styles.tileOn, pressed && styles.pressed, disabled && styles.disabled, style]}
    >
      <AppText weight="medium" style={[styles.tileText, selected && styles.tileTextOn]} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** A grid of tiles, four per row like the site's timeframe picker. */
export function TileGrid({ children, columns = 4 }: { children: ReactNode; columns?: number }) {
  return (
    <View style={styles.grid}>
      {Array.isArray(children)
        ? children.map((child, index) => (
            <View key={index} style={{ width: `${100 / columns}%`, padding: 3 }}>
              {child}
            </View>
          ))
        : children}
    </View>
  );
}

/** Sheet row: 44pt, 16pt corners, 20pt outline icon, 14/500 label. */
export function Row({
  label,
  icon: Icon,
  onPress,
  selected,
  hint,
  chevron,
  destructive,
}: {
  label: string;
  icon?: LucideIcon;
  onPress: () => void;
  selected?: boolean;
  hint?: string;
  chevron?: boolean;
  destructive?: boolean;
}) {
  const ink = selected ? theme.accent : destructive ? theme.danger : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, selected && styles.tileOn, pressed && styles.pressed]}
    >
      {Icon ? <Icon size={20} color={ink} strokeWidth={2} /> : null}
      <View style={styles.rowText}>
        <AppText weight="medium" style={[styles.rowLabel, { color: ink }]} numberOfLines={1}>
          {label}
        </AppText>
        {hint ? (
          <AppText style={styles.rowHint} numberOfLines={1}>
            {hint}
          </AppText>
        ) : null}
      </View>
      {selected ? <Check size={18} color={theme.accent} strokeWidth={2} /> : null}
      {chevron ? <ChevronRight size={18} color={theme.faint} strokeWidth={2} /> : null}
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label?: string }) {
  const { label, style, ...rest } = props;
  return (
    <View style={styles.fieldWrap}>
      {label ? <SectionLabel>{label}</SectionLabel> : null}
      <TextInput
        maxFontSizeMultiplier={1.5}
        placeholderTextColor={theme.faint}
        selectionColor={theme.accent}
        {...rest}
        style={[styles.field, { fontFamily: font.regular }, style]}
      />
    </View>
  );
}

export function ToggleRow({
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={[styles.toggleRow, disabled && styles.disabled]}>
      <View style={styles.rowText}>
        <AppText weight="medium" style={styles.rowLabel}>{label}</AppText>
        {hint ? <AppText style={styles.rowHint}>{hint}</AppText> : null}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ false: theme.surface3, true: theme.accentDim }}
        thumbColor={value ? theme.accent : theme.muted}
        ios_backgroundColor={theme.surface3}
      />
    </View>
  );
}

/** Uppercase 12/600 section label in #9ca3af, as in the site's sheets. */
/** Uppercase section label; `sub` is the smaller group label (MINUTES, HOURS…) under a section. */
export function SectionLabel({ children, style, sub }: { children: ReactNode; style?: StyleProp<ViewStyle>; sub?: boolean }) {
  return (
    <View style={style}>
      <AppText weight={sub ? 'medium' : 'semibold'} style={[styles.sectionLabel, sub && styles.subLabel]}>
        {typeof children === 'string' ? children.toUpperCase() : children}
      </AppText>
    </View>
  );
}

export function Notice({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  return (
    <Pressable onPress={onDismiss} style={styles.notice} accessibilityRole="button" accessibilityHint="Dismisses the message">
      <AppText style={styles.noticeText}>{text}</AppText>
      <X size={14} color={theme.faint} strokeWidth={2} />
    </Pressable>
  );
}

/**
 * Bottom sheet matching the site's phone drawer (.gz-pop-panel): #0a0a0a panel,
 * green hairline border, 22pt top corners, 100×8 grabber, centered 16/600 title,
 * blurred-dark backdrop and a 0.24s rise.
 */
export function Sheet({
  visible,
  title,
  onClose,
  children,
  fullHeight,
  showClose,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  fullHeight?: boolean;
  showClose?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  // Like the site's drawer, the sheet stops below the top bar so the symbol and indicator stay in view.
  const maxHeight = screenHeight - insets.top - 76;
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: 240, useNativeDriver: true }).start();
  }, [visible, progress]);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalRoot}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheet,
            { maxHeight },
            fullHeight && { height: maxHeight },
            { paddingBottom: Math.max(18, insets.bottom) },
            {
              opacity: progress,
              transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }],
            },
          ]}
        >
          <View style={styles.grabber} />
          <AppText weight="semibold" style={styles.sheetTitle} numberOfLines={2} accessibilityRole="header">
            {title}
          </AppText>
          {showClose ? (
            <View style={styles.closeRow}>
              <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
                <X size={20} color={theme.faint} strokeWidth={2} />
              </Pressable>
            </View>
          ) : null}
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  text: { color: theme.text },
  button: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.small,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonCompact: { minHeight: 40, paddingHorizontal: 12 },
  primary: { backgroundColor: theme.accent },
  secondary: { backgroundColor: theme.tile, borderColor: theme.border },
  ghost: { backgroundColor: 'transparent' },
  danger: { backgroundColor: theme.dangerSoft },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.45 },
  buttonText: { fontSize: 14 },
  toolbarButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.tile,
    borderWidth: 1,
    borderColor: theme.border,
  },
  toolbarButtonOn: { borderColor: theme.pillBorder },
  grid: { flexDirection: 'row', flexWrap: 'wrap', margin: -3 },
  tile: {
    minHeight: 44,
    paddingHorizontal: 8,
    borderRadius: radius.row,
    backgroundColor: theme.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileOn: { backgroundColor: theme.accentSoft },
  tileText: { fontSize: 14, color: theme.text },
  tileTextOn: { color: theme.accent },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.row,
    backgroundColor: theme.tile,
  },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { fontSize: 14 },
  rowHint: { color: theme.faint, fontSize: 12 },
  fieldWrap: { gap: 8 },
  field: {
    minHeight: 44,
    color: theme.text,
    backgroundColor: theme.tile,
    borderRadius: radius.row,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  sectionLabel: { color: theme.muted, fontSize: 12, letterSpacing: 0.3 },
  subLabel: { fontSize: 11, letterSpacing: 0.4 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radius.row,
    backgroundColor: theme.floating,
    borderWidth: 1,
    borderColor: theme.sheetBorder,
  },
  noticeText: { flex: 1, fontSize: 13 },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: theme.backdrop },
  sheet: {
    backgroundColor: theme.sheet,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: theme.sheetBorder,
    shadowColor: theme.accent,
    shadowOpacity: 0.34,
    shadowRadius: 34,
    shadowOffset: { width: 0, height: -6 },
    elevation: 24,
  },
  grabber: { alignSelf: 'center', width: 100, height: 8, borderRadius: 4, backgroundColor: theme.grabber, marginTop: 16 },
  sheetTitle: {
    color: theme.textStrong,
    fontSize: 16,
    letterSpacing: -0.4,
    textAlign: 'center',
    paddingHorizontal: 24,
    marginTop: 24,
    marginBottom: 14,
  },
  closeRow: { alignItems: 'flex-end', paddingHorizontal: 18, marginTop: -4, marginBottom: 4 },
});
