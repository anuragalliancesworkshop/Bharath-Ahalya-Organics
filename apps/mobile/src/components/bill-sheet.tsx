// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// A bill / receipt sheet for a customer's order, shown by tapping "Bill" on an order card (Bharath's
// request, 2026-12-07). In order (his request, 2026-12-08):
//   - You chose: the order as the customer chose it, with what that costs;
//   - Actual, after weighing: each item as it came out (the weight Bharath typed, with what was
//     chosen under it, its price and its + / −). Shown once something is weighed. A split order
//     shows its deliveries here instead (delivered, today, later, not delivered);
//   - the sum: you chose, + / − for the weighing, − what wasn't delivered, delivery, total.
// Until Bharath weighs the produce at harvest, the total is a range ("₹71 – ₹92"), with a note that
// he'll update the bill. See lib/pricing.ts.

import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { Logo } from '@/components/ui';
import { feeLabel } from '@/lib/delivery';
import { money, qtyLabel, shortDate } from '@/lib/format';
import { orderParts, type OrderPart } from '@/lib/partial';
import {
  billSum,
  chosenAmount,
  chosenIsRough,
  isExact,
  isWeighed,
  itemAmount,
  itemPieceNote,
  lineLabel,
  lineWeight,
  NONE,
  partAmount,
  plus,
  produceAmount,
  rangeLabel,
  signedMoney,
  total,
  weighDiff,
  type Range,
} from '@/lib/pricing';
import type { Order, OrderItem } from '@/lib/types';
import { colors, fonts, themed } from '@/theme';

/** + is more to pay, − less. */
const diffColor = (n: number) => (n > 0 ? colors.soil500 : colors.forest700);

export function BillSheet({ order, onClose }: { order: Order; onClose: () => void }) {
  const fee = Number(order.delivery_fee ?? 0);
  const cancelled = order.status === 'cancelled';
  const parts = orderParts(order);
  const produce = produceAmount(order);
  // Everything the customer pays: not what didn't come when the order was closed; nothing if cancelled.
  const grand = cancelled ? NONE : plus(produce, { min: fee, max: fee });
  const unweighed = !cancelled && !isExact(grand);
  const sum = billSum(order, produce);
  const about = (rough: boolean) => (rough ? '≈ ' : '');

  // As the customer chose it. A piece priced by the kilo is priced at the middle of its weight.
  const chosenRow = (it: OrderItem, i: number) => {
    const note = itemPieceNote(it);
    return (
      <View key={i} style={st.itemRow}>
        <Text style={st.itemEmoji}>{it.emoji ?? '🌱'}</Text>
        <View style={{ flex: 1 }}>
          <Text style={st.itemName}>{it.name}</Text>
          {note ? <Text style={st.actualNote}>{note}</Text> : null}
        </View>
        <Text style={st.itemQty}>{qtyLabel(it.qty, it.unit)}</Text>
        <View style={st.priceCol}>
          <Text style={st.itemPrice} testID="bill-chosen-price">
            {about(chosenIsRough(it))}
            {money(chosenAmount(it))}
          </Text>
        </View>
      </View>
    );
  };

  // As it came out: once weighed, the weight with what was chosen under it, its price and + / −.
  // `amount` null: shown without a price (not delivered: not charged).
  const actualRow = (it: OrderItem, qty: number, key: OrderPart['key'], amount: Range | null, i: number) => {
    const label = lineLabel(key, it, qty);
    const weighed = lineWeight(key, it) !== null;
    const waiting = key === 'now' && isWeighed(it) && !weighed;
    const note = waiting ? ['Not weighed yet', label.note].filter(Boolean).join(' · ') : label.note;
    const diff = amount ? weighDiff(key, it) : 0;
    return (
      <View key={i} style={st.itemRow}>
        <Text style={st.itemEmoji}>{it.emoji ?? '🌱'}</Text>
        <View style={{ flex: 1 }}>
          <Text style={st.itemName}>{it.name}</Text>
          {note ? <Text style={st.actualNote}>{note}</Text> : null}
        </View>
        <Text style={[st.itemQty, weighed && st.weighedQty]}>{label.qty}</Text>
        <View style={st.priceCol}>
          <Text style={st.itemPrice} testID="bill-line-price">
            {amount ? rangeLabel(amount) : ''}
          </Text>
          {diff ? (
            <Text style={[st.diff, { color: diffColor(diff) }]} testID="bill-line-diff">
              {signedMoney(diff)}
            </Text>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={st.root}>
        <Pressable style={st.dimmer} onPress={onClose} />
        <View style={st.sheet}>
          {/* The whole bill scrolls, so a long order or a small phone never hides the total */}
          <ScrollView style={st.scroll} contentContainerStyle={st.scrollContent}>
            {/* Farm header */}
            <View style={st.farmHead}>
              <Logo size={36} />
              <View>
                <Text style={st.farmName}>Ahalya Organics</Text>
                <Text style={st.tagline}>Farm to Family</Text>
              </View>
            </View>

            <View style={st.div} />

            {/* Order meta */}
            <View style={st.meta}>
              <Text style={st.orderRef}>Bill · Order #{order.id}</Text>
              <Text style={st.metaLine}>{shortDate(order.created_at)}</Text>
              <Text style={st.metaLine}>
                {order.delivery_zone ?? '—'} · {feeLabel(fee)}
              </Text>
            </View>

            <View style={st.div} />

            <View style={st.sections}>
              {/* What the customer chose */}
              <View style={st.section} testID="bill-chosen">
                <View style={st.sectionHead}>
                  <Text style={st.sectionTitle}>You chose</Text>
                  <Text style={st.sectionSub}>
                    {about(sum.rough)}
                    {money(sum.chosen)}
                  </Text>
                </View>
                {order.items.map(chosenRow)}
              </View>

              {/* As it came out: a split order's deliveries, or once something is weighed, every item */}
              {parts
                ? parts.map((p) => {
                    const missed = p.key === 'missed';
                    const amounts = p.lines.map((l) => partAmount(p.key, l.item, l.qty));
                    return (
                      <View key={p.key} style={st.section} testID={`bill-part-${p.key}`}>
                        <View style={st.sectionHead}>
                          <Text style={[st.sectionTitle, missed && { color: colors.tomato500 }]}>{p.title}</Text>
                          <Text style={[st.sectionSub, missed && { color: colors.tomato500 }]}>
                            {missed ? 'Not charged' : rangeLabel(total(amounts))}
                          </Text>
                        </View>
                        {p.lines.map((l, i) => actualRow(l.item, l.qty, p.key, missed ? null : amounts[i], i))}
                      </View>
                    );
                  })
                : !cancelled && sum.weighed ? (
                    <View style={st.section} testID="bill-actual">
                      <View style={st.sectionHead}>
                        <Text style={st.sectionTitle}>Actual, after weighing</Text>
                        <Text style={st.sectionSub}>{rangeLabel(produce)}</Text>
                      </View>
                      {order.items.map((it, i) =>
                        // Over several deliveries, everything arrived: each item is all "done".
                        actualRow(it, it.qty, it.done !== undefined ? 'done' : 'now', itemAmount(it, order.status), i),
                      )}
                    </View>
                  ) : null}
            </View>

            <View style={st.div} />

            {/* The sum: you chose, + / − for the weighing, − what wasn't delivered, delivery, total */}
            <View style={st.totals}>
              {!cancelled ? (
                <View style={st.sumRow}>
                  <Text style={st.sumLabel}>You chose</Text>
                  <Text style={st.sumValue} testID="bill-sum-chosen">
                    {about(sum.rough)}
                    {money(sum.chosen)}
                  </Text>
                </View>
              ) : null}
              {!cancelled && sum.weighing ? (
                <View style={st.sumRow}>
                  <Text style={st.sumLabel}>{isExact(produce) ? 'Weighing' : 'Weighed so far'}</Text>
                  <Text style={[st.sumValue, st.sumDiff, { color: diffColor(sum.weighing) }]} testID="bill-sum-weighing">
                    {signedMoney(sum.weighing)}
                  </Text>
                </View>
              ) : null}
              {!cancelled && sum.missed ? (
                <View style={st.sumRow}>
                  <Text style={st.sumLabel}>Not delivered</Text>
                  <Text style={[st.sumValue, st.sumDiff, { color: diffColor(-sum.missed) }]} testID="bill-sum-missed">
                    {signedMoney(-sum.missed)}
                  </Text>
                </View>
              ) : null}
              <View style={st.sumRow}>
                <Text style={st.sumLabel}>Delivery</Text>
                <Text style={st.sumValue}>{feeLabel(fee)}</Text>
              </View>
              <View style={st.grandRow}>
                <Text style={st.grandLabel}>TOTAL</Text>
                <Text style={st.grandValue} testID="bill-total">
                  {cancelled ? money(0) : rangeLabel(grand)}
                </Text>
              </View>
            </View>

            {/* Until it's all weighed (Bharath's words, 2026-12-08) */}
            {unweighed ? (
              <View style={st.weighNote} testID="bill-weigh-note">
                <Ionicons name="scale-outline" size={18} color={colors.forest800} />
                <Text style={st.weighText}>
                  Your amount may vary from {money(grand.min)} to {money(grand.max)}. Bharath will weigh your produce at harvest and
                  update this bill as per the weight.
                </Text>
              </View>
            ) : null}

            <Text style={st.payNote}>{cancelled ? 'Order cancelled · Nothing to pay' : 'Pay on delivery · Thank you 🌿'}</Text>
          </ScrollView>

          <View style={st.div} />

          <Pressable style={st.closeBtn} onPress={onClose} accessibilityRole="button">
            <Text style={st.closeTxt}>Close</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const st = themed(() => ({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  dimmer: {
    flex: 1,
    backgroundColor: colors.backdrop,
  },
  sheet: {
    backgroundColor: colors.cream50,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '88%' as const,
    overflow: 'hidden' as const,
  },
  scroll: { flexShrink: 1 },
  scrollContent: { paddingBottom: 4 },
  farmHead: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
  },
  farmName: { fontFamily: fonts.displayBold, fontSize: 18, color: colors.forest900 },
  tagline: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft, marginTop: 1 },
  div: { height: 1, backgroundColor: colors.cream200, marginHorizontal: 20 },
  meta: { paddingHorizontal: 20, paddingVertical: 12, gap: 3 },
  orderRef: { fontFamily: fonts.displayBold, fontSize: 16, color: colors.forest800 },
  metaLine: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft },
  sections: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 16 },
  section: { gap: 8 },
  sectionHead: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    alignItems: 'baseline' as const,
    gap: 10,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.cream200,
  },
  sectionTitle: {
    flexShrink: 1,
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: 'uppercase' as const,
    color: colors.forest700,
  },
  sectionSub: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800 },
  itemRow: { flexDirection: 'row' as const, alignItems: 'flex-start' as const, gap: 8 },
  itemEmoji: { width: 22, fontSize: 16, textAlign: 'center' as const, marginTop: 1 },
  itemName: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  actualNote: { fontFamily: fonts.body, fontSize: 11, color: colors.forest700, marginTop: 1 },
  itemQty: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.inkSoft },
  /** the weight it came to */
  weighedQty: { fontFamily: fonts.bodyBold, color: colors.forest800 },
  priceCol: { minWidth: 60, alignItems: 'flex-end' as const },
  itemPrice: { fontFamily: fonts.body, fontSize: 14, color: colors.ink, textAlign: 'right' as const },
  diff: { fontFamily: fonts.bodyBold, fontSize: 12, marginTop: 1 },
  totals: { paddingHorizontal: 20, paddingVertical: 12, gap: 6 },
  sumRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, gap: 10 },
  sumLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft },
  sumValue: { fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft },
  sumDiff: { fontFamily: fonts.bodyBold },
  grandRow: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.cream200,
  },
  grandLabel: { fontFamily: fonts.displayBold, fontSize: 17, color: colors.forest900 },
  grandValue: { flexShrink: 1, textAlign: 'right' as const, fontFamily: fonts.displayBold, fontSize: 17, color: colors.forest900 },
  weighNote: {
    flexDirection: 'row' as const,
    alignItems: 'flex-start' as const,
    gap: 8,
    marginHorizontal: 20,
    marginBottom: 2,
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.sage100,
  },
  weighText: { flex: 1, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.forest900 },
  payNote: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft, textAlign: 'center' as const, paddingVertical: 10 },
  closeBtn: {
    marginHorizontal: 20,
    marginTop: 12,
    marginBottom: 20,
    paddingVertical: 13,
    alignItems: 'center' as const,
    backgroundColor: colors.cream100,
    borderRadius: 10,
  },
  closeTxt: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest800 },
}));
