// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Farm → Orders, while harvesting (Bharath's request, 2026-12-07): short of something, Bharath taps
// − and that much is kept for a later delivery, in the same order. + brings it back. The customer
// sees "Coming today" and "Coming later" on their order straight away.
// Each item takes two lines (Bharath's request, 2026-12-08: on a phone the actual weight box and the
// − / + didn't line up): the name and − / + first, then what was ordered and the actual weight box.
// The − / + and the box are the same width, in one column on the right, so every item lines up.
// Every item but greens gets the box (owner's rule, 2026-12-08: all of it is sold by weight, papaya
// and wood apple too); greens never do (lib/pricing.ts). So does an older order's item sold by the
// kilo; one it has by the piece is priced each, with no box.

import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { money, num, qtyLabel } from '@/lib/format';
import { doneQty, laterQty, nowQty, restQty } from '@/lib/partial';
import { chosenAmount, farOff, isWeighed, nowAmount, parseWeight, settledAmount, weighUnit, weightLabel } from '@/lib/pricing';
import { UNIT_STEP, type Order, type OrderItem } from '@/lib/types';
import { colors, fonts, themed } from '@/theme';

/** The right-hand column: the − / + and the actual weight box are both this wide. */
const CONTROL_WIDTH = 152;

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
  // Items all of which went in an earlier delivery have nothing left to harvest.
  const rows = order.items.map((it, i) => ({ it, i })).filter(({ it }) => restQty(it) > 0);
  const kept = order.items.filter((it) => laterQty(it) > 0);
  const delivered = order.items.filter((it) => doneQty(it) > 0);
  // One number, never a range (owner's rule, 2026-12-08: no one, not even Bharath, sees "may vary").
  const todayAmount = order.items.reduce((s, it) => s + settledAmount(nowAmount(it), chosenAmount(it, nowQty(it))), 0);
  return (
    <View style={{ gap: 10 }}>
      <Text style={st.hint}>Short of something? Tap − to keep it for a later delivery. It stays in this order.</Text>
      <View>
        {rows.map(({ it, i }, k) => {
          const now = nowQty(it);
          const later = laterQty(it);
          const step = UNIT_STEP[it.unit] ?? 1;
          const weighed = now > 0 && isWeighed(it) && it.actual != null ? Number(it.actual) : null;
          const check = weighed !== null && farOff(it, weighed);
          return (
            <View key={i} style={[st.item, k > 0 && st.itemDivider]} testID="harvest-row">
              <View style={st.line}>
                <Text style={[st.name, now <= 0 && { color: colors.inkSoft }]}>
                  {it.emoji ?? '🌱'} {it.name}
                </Text>
                <View style={[st.stepper, busy && { opacity: 0.55 }]} testID="harvest-stepper">
                  <Pressable
                    onPress={() => onKeep(i, later + step)}
                    disabled={busy || now <= 0}
                    hitSlop={6}
                    style={[st.btn, now <= 0 && { opacity: 0.35 }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Less ${it.name} today`}>
                    <Ionicons name="remove" size={18} color={colors.forest800} />
                  </Pressable>
                  <Text style={st.qty} numberOfLines={1}>
                    {now > 0 ? qtyLabel(now, it.unit) : 'None'}
                  </Text>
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
              <View style={st.line}>
                <View style={{ flex: 1 }}>
                  <Text style={st.sub}>
                    {doneQty(it) > 0 ? `${qtyLabel(restQty(it), it.unit)} still to deliver` : `Ordered ${qtyLabel(it.qty, it.unit)}`}
                  </Text>
                  {later > 0 ? <Text style={st.laterNote}>{qtyLabel(later, it.unit)} for later</Text> : null}
                  {weighed !== null ? (
                    <Text style={[st.weighedNote, check && { color: colors.tomato500 }]} testID="harvest-weighed">
                      Weighed {weightLabel(weighed, weighUnit(it))}
                      {check ? ': please check' : ''}
                    </Text>
                  ) : null}
                </View>
                {onActual && isWeighed(it) && now > 0 ? (
                  // A fresh box once a weight is saved, showing it as saved (455 typed → 0.455 kg).
                  <ActualWeightInput key={String(it.actual ?? '')} item={it} index={i} now={now} busy={busy} onActual={onActual} />
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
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
      <Text style={st.sub} testID="harvest-today">This delivery: {money(todayAmount)}</Text>
    </View>
  );
}

/**
 * What this delivery weighed, in kg (grams for something sold by the gram): "0.455", "3.751", or
 * "455" / "3751" as grams (lib/pricing.ts → parseWeight). Saved on ✓, Enter or leaving the box;
 * emptied = not weighed.
 */
function ActualWeightInput({
  item,
  index,
  now,
  busy,
  onActual,
}: {
  item: OrderItem;
  index: number;
  /** what's going in this delivery, in the item's own unit */
  now: number;
  busy: boolean;
  onActual: (index: number, actual: number | null) => void;
}) {
  const unit = weighUnit(item);
  const saved = item.actual != null ? Number(item.actual) : null;
  const [text, setText] = useState(saved !== null ? String(saved) : '');
  const typed = text.trim() ? parseWeight(text, unit) : null;
  const dirty = text.trim() !== '' && typed !== saved;
  // The hint: what's going today, as chosen (0.5), in the box's unit (the item's own: kg or g).
  const hint = num(now);

  // Enter and leaving the box both fire: save once. Free again when the save is over (to try again if it failed).
  const sending = useRef(false);
  useEffect(() => {
    if (!busy) sending.current = false;
  }, [busy]);

  function commit() {
    if (text.trim() && typed === null) return setText(saved !== null ? String(saved) : ''); // not a weight
    const value = text.trim() ? typed : null;
    if (value === saved || sending.current) return;
    sending.current = true;
    onActual(index, value);
  }

  return (
    <View style={[st.actualBox, dirty && { borderColor: colors.forest700 }]} testID="harvest-actual">
      <Text style={st.actualLabel}>Actual</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        onBlur={commit}
        onSubmitEditing={commit}
        keyboardType="decimal-pad"
        // Empty: the hint (what's going today) is pale and not bold, so it never looks like a saved weight.
        style={[st.actualInput, !text && { fontFamily: fonts.body }]}
        editable={!busy}
        placeholder={hint}
        placeholderTextColor={colors.placeholder}
        accessibilityLabel={`Actual ${unit} for ${item.name}`}
      />
      <Text style={st.actualUnit}>{unit}</Text>
      {/* Always the same space, so the box looks the same with or without the tick */}
      <View style={st.actualMark}>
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
        ) : saved !== null ? (
          <Ionicons name="checkmark-circle" size={20} color={colors.forest700} />
        ) : null}
      </View>
    </View>
  );
}

const st = themed(() => ({
  hint: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft },
  item: { gap: 6, paddingVertical: 10 },
  itemDivider: { borderTopWidth: 1, borderTopColor: colors.cream200 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  sub: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
  laterNote: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.soil500, marginTop: 1 },
  weighedNote: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.forest700, marginTop: 1 },
  stepper: {
    width: CONTROL_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.forest800,
    borderRadius: 999,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  btn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  qty: { flex: 1, textAlign: 'center', fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest900 },
  later: { gap: 4, padding: 12, borderRadius: 12, backgroundColor: colors.cream100 },
  laterTitle: { fontFamily: fonts.bodyBold, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', color: colors.soil500 },
  laterRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  laterName: { flex: 1, fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  laterQty: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest800 },
  actualBox: {
    width: CONTROL_WIDTH,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1.5,
    borderColor: colors.cream300,
    borderRadius: 999,
    paddingLeft: 12,
    paddingRight: 4,
    backgroundColor: colors.cream50,
  },
  actualLabel: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
  actualInput: {
    flex: 1,
    minWidth: 0,
    textAlign: 'right',
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.ink,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  actualUnit: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.inkSoft },
  actualMark: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  saveActual: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.forest700 },
}));
