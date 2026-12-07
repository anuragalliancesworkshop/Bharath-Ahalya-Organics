// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// A bill / receipt sheet for a customer's order. Shows a breakdown of what was ordered, what was
// delivered and what's still coming, with the price of each part. Shown by tapping "Bill" on an
// order card (Bharath's request, 2026-12-07).

import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { Logo } from '@/components/ui';
import { feeLabel } from '@/lib/delivery';
import { money, qtyLabel, shortDate } from '@/lib/format';
import { actualQty, orderParts } from '@/lib/partial';
import type { Order, OrderItem } from '@/lib/types';
import { colors, fonts, themed } from '@/theme';

export function BillSheet({ order, onClose }: { order: Order; onClose: () => void }) {
  const fee = Number(order.delivery_fee ?? 0);
  const parts = orderParts(order);
  // Grand total uses the actual weighed amount for each item (falls back to ordered qty).
  const grandTotal = order.items.reduce((sum, it) => sum + actualQty(it) * Number(it.price), 0) + fee;

  // `useActual`: for a plain (non-partial) bill, the line total uses the actual weight.
  // For partial sections the actual can't be split proportionally, so use the section qty.
  const itemRow = (item: OrderItem, qty: number, i: number, useActual = false) => {
    const lineQty = useActual ? actualQty(item) : qty;
    const hasActual = useActual && item.actual != null && actualQty(item) !== Number(item.qty);
    return (
      <View key={i} style={st.itemRow}>
        <Text style={st.itemEmoji}>{item.emoji ?? '🌱'}</Text>
        <View style={{ flex: 1 }}>
          <Text style={st.itemName}>{item.name}</Text>
          {hasActual ? (
            <Text style={st.actualNote}>Actual: {qtyLabel(lineQty, item.unit)}</Text>
          ) : null}
        </View>
        <Text style={st.itemQty}>{qtyLabel(hasActual ? Number(item.qty) : qty, item.unit)}</Text>
        <Text style={st.itemPrice}>{money(lineQty * Number(item.price))}</Text>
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
                const sub = p.lines.reduce((sum, l) => sum + l.qty * Number(l.item.price), 0);
                const missed = p.key === 'missed';
                return (
                  <View key={p.key} style={st.section}>
                    <View style={st.sectionHead}>
                      <Text style={[st.sectionTitle, missed && { color: colors.tomato500 }]}>{p.title}</Text>
                      <Text style={[st.sectionSub, missed && { color: colors.tomato500 }]}>{money(sub)}</Text>
                    </View>
                    {p.lines.map((l, i) => itemRow(l.item, l.qty, i))}
                  </View>
                );
              })
            ) : (
              <View style={st.section}>
                {order.items.map((it, i) => itemRow(it, it.qty, i, true))}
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
              <Text style={st.grandValue}>{money(grandTotal)}</Text>
            </View>
          </View>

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
  grandValue: { fontFamily: fonts.displayBold, fontSize: 17, color: colors.forest900 },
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
