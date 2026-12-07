// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Farm → Orders, while harvesting (Bharath's request, 2026-12-07): short of something, Bharath taps
// − and that much is kept for a later delivery, in the same order. + brings it back. The customer
// sees "Coming today" and "Coming later" on their order straight away.

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { money, qtyLabel } from '@/lib/format';
import { doneQty, laterQty, nowQty, restQty } from '@/lib/partial';
import { UNIT_STEP, type Order, type OrderItem } from '@/lib/types';
import { colors, fonts, themed } from '@/theme';

export function HarvestEditor({
  order,
  busy,
  onKeep,
  onActual,
}: {
  order: Order;
  busy: boolean;
  onKeep: (index: number, later: number) => void;
  onActual?: (index: number, actual: number | null) => void;
}) {
  const kept = order.items.filter((it) => laterQty(it) > 0);
  const delivered = order.items.filter((it) => doneQty(it) > 0);
  const today = order.items.reduce((sum, it) => sum + nowQty(it) * it.price, 0);
  return (
    <View style={{ gap: 10 }}>
      <Text style={st.hint}>Short of something? Tap − to keep it for a later delivery. It stays in this order.</Text>
      {order.items.map((it, i) => {
        if (restQty(it) <= 0) return null; // all of it went in an earlier delivery
        const now = nowQty(it);
        const later = laterQty(it);
        const step = UNIT_STEP[it.unit] ?? 1;
        return (
          <View key={i} style={st.row} testID="harvest-row">
            <View style={{ flex: 1 }}>
              <Text style={[st.name, now <= 0 && { color: colors.inkSoft }]}>
                {it.emoji ?? '🌱'} {it.name}
              </Text>
              <Text style={st.sub}>
                {doneQty(it) > 0 ? `${qtyLabel(restQty(it), it.unit)} still to deliver` : `Ordered ${qtyLabel(it.qty, it.unit)}`}
                {later > 0 ? ` · ${qtyLabel(later, it.unit)} later` : ''}
              </Text>
              {onActual && (it.unit === 'kg' || it.unit === 'g') ? (
                <ActualWeightInput item={it} index={i} busy={busy} onActual={onActual} />
              ) : null}
            </View>
            <View style={[st.stepper, busy && { opacity: 0.55 }]}>
              <Pressable
                onPress={() => onKeep(i, later + step)}
                disabled={busy || now <= 0}
                hitSlop={6}
                style={[st.btn, now <= 0 && { opacity: 0.35 }]}
                accessibilityRole="button"
                accessibilityLabel={`Less ${it.name} today`}>
                <Ionicons name="remove" size={18} color={colors.forest800} />
              </Pressable>
              <Text style={st.qty}>{now > 0 ? qtyLabel(now, it.unit) : 'None'}</Text>
              <Pressable
                onPress={() => onKeep(i, later - step)}
                disabled={busy || later <= 0}
                hitSlop={6}
                style={[st.btn, later <= 0 && { opacity: 0.35 }]}
                accessibilityRole="button"
                accessibilityLabel={`More ${it.name} today`}>
                <Ionicons name="add" size={18} color={colors.forest800} />
              </Pressable>
            </View>
          </View>
        );
      })}
      {kept.length ? (
        <View style={st.later} testID="harvest-later">
          <Text style={st.laterTitle}>Coming later</Text>
          {kept.map((it, i) => (
            <View key={i} style={st.laterRow}>
              <Text style={st.laterName}>
                {it.emoji ?? '🌱'} {it.name}
              </Text>
              <Text style={st.laterQty}>{qtyLabel(laterQty(it), it.unit)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {delivered.length ? (
        <Text style={st.sub}>
          Delivered already: {delivered.map((it) => `${it.name} ${qtyLabel(doneQty(it), it.unit)}`).join(', ')}
        </Text>
      ) : null}
      <Text style={st.sub}>This delivery ≈ {money(today)} at listed prices</Text>
    </View>
  );
}

function ActualWeightInput({
  item,
  index,
  busy,
  onActual,
}: {
  item: OrderItem;
  index: number;
  busy: boolean;
  onActual: (index: number, actual: number | null) => void;
}) {
  const savedText = item.actual != null ? String(item.actual) : '';
  const [text, setText] = useState(savedText);
  const dirty = text.trim() !== '' && text.trim() !== savedText;

  function commit() {
    const v = text.trim();
    if (!v) { onActual(index, null); return; }
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) onActual(index, n);
    else setText(savedText);
  }

  return (
    <View style={st.actualRow}>
      <Text style={st.actualLabel}>Actual {item.unit}:</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        onBlur={commit}
        onSubmitEditing={commit}
        keyboardType="decimal-pad"
        style={[st.actualInput, dirty && { borderColor: colors.forest700 }]}
        editable={!busy}
        placeholder={String(item.qty)}
        accessibilityLabel={`Actual ${item.unit} for ${item.name}`}
      />
      {dirty ? (
        <Pressable
          onPress={commit}
          disabled={busy}
          style={st.saveActual}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Save actual weight">
          <Ionicons name="checkmark" size={16} color={colors.cream50} />
        </Pressable>
      ) : item.actual != null ? (
        <Ionicons name="checkmark-circle" size={18} color={colors.forest700} />
      ) : null}
    </View>
  );
}

const st = themed(() => ({
  hint: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  sub: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft, marginTop: 2 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1.5,
    borderColor: colors.forest800,
    borderRadius: 999,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  btn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  qty: { minWidth: 64, textAlign: 'center', fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest900 },
  later: { gap: 4, padding: 12, borderRadius: 12, backgroundColor: colors.cream100 },
  laterTitle: { fontFamily: fonts.bodyBold, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', color: colors.soil500 },
  laterRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  laterName: { flex: 1, fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  laterQty: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest800 },
  actualRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  actualLabel: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
  actualInput: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.cream300,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    minWidth: 72,
    backgroundColor: colors.cream50,
  },
  saveActual: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.forest700 },
}));
