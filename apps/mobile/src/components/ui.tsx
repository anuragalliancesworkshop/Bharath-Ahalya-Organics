// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { qtyLabel, statusInfo } from '@/lib/format';
import type { OrderStatus, Unit } from '@/lib/types';
import { colors, fonts, radius, statusColors, themed } from '@/theme';

/* ── Layout ───────────────────────────────────────────── */

export function Screen({
  children,
  edges = ['top'],
  style,
}: {
  children: ReactNode;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <SafeAreaView edges={edges} style={[{ flex: 1, backgroundColor: colors.cream100 }, style]}>
      {children}
    </SafeAreaView>
  );
}

export function Header({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={s.header}>
      <View style={{ flex: 1 }}>
        {subtitle ? <Text style={s.eyebrow}>{subtitle}</Text> : null}
        <Text style={s.h1}>{title}</Text>
      </View>
      {right}
    </View>
  );
}

/** Back arrow + title, for screens opened on top of the tabs. With nothing to go back to (a web link), goes to `fallback`. */
export function BackBar({
  title,
  fallback = '/',
  label = 'Back',
  maxWidth,
}: {
  title: string;
  fallback?: Href;
  label?: string;
  /** Match a wider page below (default 760). */
  maxWidth?: number;
}) {
  return (
    <View style={[s.backBar, maxWidth ? { maxWidth } : null]}>
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
        hitSlop={10}
        style={s.backBtn}
        accessibilityRole="button"
        accessibilityLabel={label}>
        <Ionicons name="arrow-back" size={22} color={colors.forest800} />
      </Pressable>
      <Text style={s.backTitle} numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}

export function Logo({ size = 44 }: { size?: number }) {
  return (
    <Image
      source={require('@/assets/images/logo.png')}
      style={{ width: size, height: size, borderRadius: size / 2 }}
      contentFit="cover"
      accessibilityLabel="Ahalya Organics"
    />
  );
}

/* ── Text ─────────────────────────────────────────────── */

export function T({ style, ...rest }: ComponentProps<typeof Text>) {
  return <Text style={[s.body, style]} {...rest} />;
}

/* ── Buttons ──────────────────────────────────────────── */

type Variant = 'primary' | 'sun' | 'ghost' | 'danger';

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon,
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: ComponentProps<typeof Ionicons>['name'];
  style?: StyleProp<ViewStyle>;
}) {
  const v = buttonVariants()[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: v.bg, borderColor: v.border, opacity: off ? 0.55 : 1 },
        pressed && !off && { transform: [{ scale: 0.97 }] },
        style,
      ]}>
      {/* While waiting: a spinner in place of the icon, and the label stays, so it's clear what's happening. */}
      {loading ? <ActivityIndicator color={v.fg} /> : icon ? <Ionicons name={icon} size={18} color={v.fg} /> : null}
      <Text style={[s.btnText, { color: v.fg }]}>{title}</Text>
    </Pressable>
  );
}

/** In the current colours (light or dark), so made when drawn */
const buttonVariants = (): Record<Variant, { bg: string; fg: string; border: string }> => ({
  primary: { bg: colors.forest800, fg: colors.cream50, border: colors.forest800 },
  sun: { bg: colors.turmeric500, fg: colors.forest950, border: colors.turmeric500 },
  ghost: { bg: 'transparent', fg: colors.forest800, border: colors.forest800 },
  danger: { bg: 'transparent', fg: colors.tomato500, border: colors.tomato500 },
});

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[s.chip, active && { backgroundColor: colors.forest800 }]}>
      <Text style={[s.chipText, active && { color: colors.cream50 }]}>{label}</Text>
    </Pressable>
  );
}

/** Press, hold, then drag to reorder a row (`lib/dragReorder.ts`). `active`: lifted, mid-drag. */
export function DragHandle({ panHandlers, active, label }: { panHandlers: Record<string, unknown>; active: boolean; label: string }) {
  return (
    <View
      {...panHandlers}
      hitSlop={8}
      accessibilityLabel={`Drag to reorder ${label}`}
      style={[s.dragHandle, active && { backgroundColor: colors.sage100 }]}>
      <Ionicons name="reorder-three" size={20} color={colors.forest700} />
    </View>
  );
}

/* ── Forms ────────────────────────────────────────────── */

export function Field({ label, hint, ...input }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.placeholder} style={[s.input, input.multiline && { minHeight: 84, textAlignVertical: 'top' }]} {...input} />
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Notice({ text, tone = 'error' }: { text: string; tone?: 'error' | 'success' | 'info' }) {
  const palette = {
    error: { bg: colors.errorBg, fg: colors.errorFg, icon: 'alert-circle' as const },
    success: { bg: colors.sage100, fg: colors.forest800, icon: 'checkmark-circle' as const },
    info: { bg: colors.infoBg, fg: colors.soil500, icon: 'information-circle' as const },
  }[tone];
  return (
    <View style={[s.notice, { backgroundColor: palette.bg }]}>
      <Ionicons name={palette.icon} size={18} color={palette.fg} />
      <Text style={[s.noticeText, { color: palette.fg }]}>{text}</Text>
    </View>
  );
}

/* ── Shop bits ────────────────────────────────────────── */

export function Stepper({
  qty,
  unit,
  onAdd,
  onRemove,
  disabled,
}: {
  qty: number;
  unit: Unit;
  onAdd: () => void;
  onRemove: () => void;
  disabled?: boolean;
}) {
  if (qty <= 0) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add to cart"
        disabled={disabled}
        onPress={onAdd}
        style={({ pressed }) => [s.addBtn, disabled && { opacity: 0.4 }, pressed && { transform: [{ scale: 0.95 }] }]}>
        <Ionicons name="add" size={18} color={colors.cream50} />
        <Text style={s.addText}>Add</Text>
      </Pressable>
    );
  }
  return (
    // The whole end of the pill is the button, not just the small circle: browsers ignore hitSlop,
    // so on a phone a finger landing just beside a 30 px circle did nothing (owner's report, 2026-12-08).
    <View style={s.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel="Less" onPress={onRemove} hitSlop={4} style={s.stepHit}>
        <View style={s.stepBtn}>
          <Ionicons name="remove" size={18} color={colors.forest800} />
        </View>
      </Pressable>
      <Text style={s.stepQty}>{qtyLabel(qty, unit)}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="More" onPress={onAdd} hitSlop={4} style={s.stepHit}>
        <View style={s.stepBtn}>
          <Ionicons name="add" size={18} color={colors.forest800} />
        </View>
      </Pressable>
    </View>
  );
}

export function ProductThumb({ emoji, photo, size = 56 }: { emoji: string | null; photo: string | null; size?: number }) {
  return (
    <View style={[s.thumb, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: photo ? colors.cream50 : colors.sage100 }]}>
      {photo ? (
        <Image source={{ uri: photo }} style={{ width: size, height: size }} contentFit="contain" cachePolicy="disk" transition={150} />
      ) : (
        <Text style={{ fontSize: size * 0.55 }}>{emoji ?? '🌱'}</Text>
      )}
    </View>
  );
}

export function StatusPill({ status }: { status: OrderStatus }) {
  // A status from a newer database than this app version still shows, plainly, instead of crashing.
  const tint = statusColors[status] ?? statusColors.placed;
  return (
    <View style={[s.pill, { backgroundColor: tint.bg }]}>
      <Text style={[s.pillText, { color: tint.fg }]}>{statusInfo[status]?.label ?? status.replace(/_/g, ' ')}</Text>
    </View>
  );
}

export function Empty({ icon, title, text, action }: { icon: ComponentProps<typeof Ionicons>['name']; title: string; text: string; action?: ReactNode }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}>
        <Ionicons name={icon} size={34} color={colors.forest700} />
      </View>
      <Text style={s.h2}>{title}</Text>
      <Text style={[s.body, { textAlign: 'center', color: colors.inkSoft }]}>{text}</Text>
      {action}
    </View>
  );
}

/**
 * A spinner, with optional text, for anything waiting on the server. Requests are quick from
 * Mumbai, but mobile data can be slow: never leave a screen blank or a tap silent.
 */
export function Loading({ label, inline, style }: { label?: string; inline?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      style={[inline ? s.loadingInline : s.loading, style]}
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? 'Loading'}>
      <ActivityIndicator color={colors.forest700} size={inline ? 'small' : 'large'} />
      {label ? <Text style={s.loadingText}>{label}</Text> : null}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

/* ── Styles ───────────────────────────────────────────── */

export const s = themed(() => ({
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 },
  backBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 10, maxWidth: 760, width: '100%', alignSelf: 'center' },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.cream50, alignItems: 'center', justifyContent: 'center' },
  backTitle: { flex: 1, fontFamily: fonts.display, fontSize: 24, color: colors.forest900 },
  eyebrow: { fontFamily: fonts.bodyBold, fontSize: 12, letterSpacing: 1.6, textTransform: 'uppercase', color: colors.forest600, marginBottom: 2 },
  h1: { fontFamily: fonts.display, fontSize: 30, color: colors.forest900, letterSpacing: -0.6 },
  h2: { fontFamily: fonts.displayBold, fontSize: 21, color: colors.forest900 },
  body: { fontFamily: fonts.body, fontSize: 15, color: colors.ink, lineHeight: 21 },
  btn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 52, paddingHorizontal: 22, borderRadius: radius.pill, borderWidth: 2 },
  btnText: { fontFamily: fonts.bodyBold, fontSize: 16, letterSpacing: 0.3 },
  chip: { paddingHorizontal: 16, height: 38, justifyContent: 'center', borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.forest800 },
  chipText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800 },
  dragHandle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream100 },
  label: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800 },
  hint: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
  input: { fontFamily: fonts.body, fontSize: 16, color: colors.ink, backgroundColor: colors.cream50, borderWidth: 1.5, borderColor: colors.cream300, borderRadius: radius.sm, paddingHorizontal: 14, paddingVertical: 12 },
  notice: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 12, borderRadius: radius.sm },
  noticeText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 19 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.forest800, paddingHorizontal: 14, height: 38, borderRadius: radius.pill },
  addText: { fontFamily: fonts.bodyBold, color: colors.cream50, fontSize: 14 },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.sage100, borderRadius: radius.pill, height: 38 },
  // 40 × 46: wider than the circle and a little taller than the pill (the negative margin keeps the pill 38 high).
  stepHit: { width: 40, height: 46, marginVertical: -4, alignItems: 'center', justifyContent: 'center' },
  stepBtn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream50 },
  // 52 + two 40 px ends: the pill is as wide as before the bigger buttons (132 px).
  stepQty: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest900, minWidth: 52, textAlign: 'center' },
  thumb: { backgroundColor: colors.sage100, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  pillText: { fontFamily: fonts.bodyBold, fontSize: 12 },
  empty: { alignItems: 'center', gap: 10, paddingHorizontal: 32, paddingVertical: 56 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.sage100, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  loading: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 48 },
  loadingInline: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  loadingText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.inkSoft },
  card: { backgroundColor: colors.cream50, borderRadius: radius.md, padding: 16, borderWidth: 1, borderColor: colors.cream200 },
}));
