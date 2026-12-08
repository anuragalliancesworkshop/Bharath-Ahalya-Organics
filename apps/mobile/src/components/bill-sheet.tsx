// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// A bill / receipt sheet for a customer's order. Shows a breakdown of what was ordered, what was
// delivered and what's still coming, with the price of each part. Shown by tapping "Bill" on an
// order card (Bharath's request, 2026-12-07).
// Until Bharath weighs the produce at harvest, weighed lines and the total are a range ("₹71 – ₹92"),
// with a note that he'll update the bill (his request, 2026-12-08). See lib/pricing.ts.

import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { Logo } from '@/components/ui';
import { feeLabel } from '@/lib/delivery';
import { money, qtyLabel, shortDate } from '@/lib/format';
import { orderParts, type OrderPart } from '@/lib/partial';
import { isExact, itemAmount, partAmount, plus, produceAmount, rangeLabel, total, weightNote, type Range } from '@/lib/pricing';
import type { Order, OrderItem } from '@/lib/types';
import { colors, fonts, themed } from '@/theme';

export function BillSheet({ order, onClose }: { order: Order; onClose: () => void }) {
  const fee = Number(order.delivery_fee ?? 0);
  const cancelled = order.status === 'cancelled';
  const parts = orderParts(order);
  // Everything the customer pays: not what didn't come when the order was closed; nothing if cancelled.
  const grand = cancelled ? { min: 0, max: 0 } : plus(produceAmount(order), { min: fee, max: fee });
  const unweighed = !cancelled && !isExact(grand);

  // `amount` null: shown without a price (not delivered: not charged).
  const itemRow = (item: OrderItem, qty: number, key: OrderPart['key'], amount: Range | null, i: number) => {
    const note = weightNote(key, item);
    return (
      <View key={i} style={st.itemRow}>
        <Text style={st.itemEmoji}>{item.emoji ?? '🌱'}</Text>
        <View style={{ flex: 1 }}>
          <Text style={st.itemName}>{item.name}</Text>
          {note ? <Text style={st.actualNote}>{note}</Text> : null}
        </View>
        <Text style={st.itemQty}>{qtyLabel(qty, item.unit)}</Text>
        <Text style={st.itemPrice} testID="bill-line-price">
          {amount ? rangeLabel(amount) : ''}
        </Text>
      </View>
    );
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={st.root}>
        <Pressable style={st.dimmer} onPress={onClose} />
        <View style={st.sheet}>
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

          {/* Items — scrollable so a long order doesn't overflow */}
          <ScrollView style={st.scroll} contentContainerStyle={st.scrollContent}>
            {parts ? (
              parts.map((p) => {
                const missed = p.key === 'missed';
                const amounts = p.lines.map((l) => partAmount(p.key, l.item, l.qty));
                return (
                  <View key={p.key} style={st.section}>
                    <View style={st.sectionHead}>
                      <Text style={[st.sectionTitle, missed && { color: colors.tomato500 }]}>{p.title}</Text>
                      <Text style={[st.sectionSub, missed && { color: colors.tomato500 }]}>
                        {missed ? 'Not charged' : rangeLabel(total(amounts))}
                      </Text>
                    </View>
                    {p.lines.map((l, i) => itemRow(l.item, l.qty, p.key, missed ? null : amounts[i], i))}
                  </View>
                );
              })
            ) : (
              <View style={st.section}>
                {order.items.map((it, i) =>
                  // Over several deliveries, everything arrived: each item is all "done".
                  itemRow(it, it.qty, it.done !== undefined ? 'done' : 'now', itemAmount(it, cancelled ? 'placed' : order.status), i),
                )}
              </View>
            )}
          </ScrollView>

          <View style={st.div} />

          {/* Totals */}
          <View style={st.totals}>
            <View style={st.feeRow}>
              <Text style={st.feeLabel}>Delivery</Text>
              <Text style={st.feeValue}>{feeLabel(fee)}</Text>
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

          <Text style={st.payNote}>
            {order.status === 'cancelled' ? 'Order cancelled · Nothing to pay' : 'Pay on delivery · Thank you 🌿'}
          </Text>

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
  scroll: { flexShrink: 1 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, gap: 16 },
  section: { gap: 8 },
  sectionHead: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    alignItems: 'baseline' as const,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.cream200,
  },
  sectionTitle: {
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
  itemPrice: { fontFamily: fonts.body, fontSize: 14, color: colors.ink, minWidth: 60, textAlign: 'right' as const },
  totals: { paddingHorizontal: 20, paddingVertical: 12, gap: 6 },
  feeRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const },
  feeLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft },
  feeValue: { fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft },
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
    marginBottom: 20,
    paddingVertical: 13,
    alignItems: 'center' as const,
    backgroundColor: colors.cream100,
    borderRadius: 10,
  },
  closeTxt: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest800 },
}));
