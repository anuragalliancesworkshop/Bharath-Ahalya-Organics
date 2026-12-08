// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { BillSheet } from '@/components/bill-sheet';
import { Card, StatusPill } from '@/components/ui';
import { deliveryLine, feeLabel } from '@/lib/delivery';
import { money, shortDate } from '@/lib/format';
import { orderParts, type OrderPart } from '@/lib/partial';
import { billSum, chosenAmount, itemAmount, lineLabel, partAmount, produceAmount, settledAmount, total, type Range } from '@/lib/pricing';
import type { Order, OrderItem } from '@/lib/types';
import { colors, fonts, themed } from '@/theme';

/**
 * An order: items with quantities and how it's delivered. Customers see no produce prices (only in
 * the Bill); admins (showPrices) also see each line's price — never a range (owner's rule,
 * 2026-12-08: no one, not even Bharath, sees "may vary"): the real amount once it's weighed, else
 * what was chosen (lib/pricing.ts → settledAmount).
 * Once an item is weighed, its line shows the weight it came to, with "You chose 500 g" under it
 * (Bharath's request, 2026-12-08).
 * Once part of it is kept for later, the items show in parts: delivered, today, later (lib/partial.ts).
 * `editor` (the Farm tab, while harvesting) takes the items' place.
 */
export function OrderCard({
  order,
  showPrices,
  editor,
  children,
}: {
  order: Order;
  showPrices?: boolean;
  editor?: ReactNode;
  children?: ReactNode;
}) {
  const [showBill, setShowBill] = useState(false);
  const fee = Number(order.delivery_fee ?? 0);
  const parts = orderParts(order);
  const produce = produceAmount(order);
  const sum = billSum(order, produce);
  // One number, never a range: the real amount where it's weighed, else what was chosen.
  const produceSettled = sum.chosen + sum.weighing - sum.missed;
  // `amount` null: no price on the line (not delivered: not charged).
  // Once weighed, the line shows the weight it came to, with what the customer chose under it.
  const line = (it: OrderItem, qty: number, part: OrderPart['key'], amount: Range | null, key: number) => {
    const label = lineLabel(part, it, qty);
    return (
      <View key={key} style={st.itemRow}>
        <View style={{ flex: 1 }}>
          <Text style={st.item}>
            {it.emoji ?? '🌱'} {it.name}
          </Text>
          {label.note ? <Text style={st.actualNote}>{label.note}</Text> : null}
        </View>
        <Text style={st.qty}>{label.qty}</Text>
        {showPrices ? <Text style={st.itemPrice}>{amount ? money(settledAmount(amount, chosenAmount(it, qty))) : ''}</Text> : null}
      </View>
    );
  };
  return (
    <Card style={{ gap: 10 }}>
      {showBill ? <BillSheet order={order} onClose={() => setShowBill(false)} /> : null}
      <View style={st.head}>
        <View style={st.headLeft}>
          <View style={st.idRow}>
            <Text style={st.id}>Order #{order.id}</Text>
            <Pressable style={st.billPill} onPress={() => setShowBill(true)} accessibilityRole="button" accessibilityLabel={`Bill for order ${order.id}`}>
              <Text style={st.billPillTxt}>Bill</Text>
            </Pressable>
          </View>
          <Text style={st.date}>{shortDate(order.created_at)}</Text>
        </View>
        <StatusPill status={order.status} />
      </View>
      {editor ??
        (parts ? (
          <View style={{ gap: 12 }}>
            {parts.map((p) => {
              const missed = p.key === 'missed';
              const amounts = p.lines.map((l) => partAmount(p.key, l.item, l.qty));
              const partChosen = p.lines.reduce((s, l) => s + chosenAmount(l.item, l.qty), 0);
              return (
                <View key={p.key} style={{ gap: 4 }} testID={`order-part-${p.key}`}>
                  <View style={st.partHead}>
                    <Text style={[st.partTitle, missed && { color: colors.tomato500 }]}>{p.title}</Text>
                    {showPrices ? <Text style={st.itemPrice}>{missed ? 'Not charged' : money(settledAmount(total(amounts), partChosen))}</Text> : null}
                  </View>
                  {p.lines.map((l, i) => line(l.item, l.qty, p.key, missed ? null : amounts[i], i))}
                  {p.note && !showPrices ? <Text style={st.partNote}>{p.note}</Text> : null}
                </View>
              );
            })}
          </View>
        ) : (
          <View style={{ gap: 4 }}>
            {order.items.map((it, i) =>
              line(it, it.qty, it.done !== undefined ? 'done' : 'now', itemAmount(it, order.status === 'cancelled' ? 'placed' : order.status), i),
            )}
          </View>
        ))}
      <View style={st.foot}>
        <View style={st.delivery}>
          <Ionicons name={order.delivery_date ? 'calendar-outline' : 'bicycle-outline'} size={16} color={colors.forest700} />
          <Text style={st.deliveryText}>{deliveryLine(order)}</Text>
          <Text style={st.fee}>{feeLabel(fee)}</Text>
        </View>
        {showPrices && order.status !== 'cancelled' ? (
          <Text style={st.estimate}>
            Produce {money(produceSettled)}
            {fee ? ` + ${money(fee)} delivery` : ''}
          </Text>
        ) : null}
      </View>
      {children}
    </Card>
  );
}

const st = themed(() => ({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  headLeft: { flex: 1 },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  id: { fontFamily: fonts.displayBold, fontSize: 17, color: colors.forest900 },
  date: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft, marginTop: 2 },
  billPill: { borderWidth: 1, borderColor: colors.forest700, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 2 },
  billPillTxt: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.forest700 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  item: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  actualNote: { fontFamily: fonts.body, fontSize: 11, color: colors.forest700, marginTop: 1 },
  qty: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest800 },
  itemPrice: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, minWidth: 64, textAlign: 'right' },
  partHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
  partTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', color: colors.forest700 },
  partNote: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
  foot: { gap: 6, borderTopWidth: 1, borderTopColor: colors.cream200, paddingTop: 10 },
  delivery: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  deliveryText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.forest900 },
  fee: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest800 },
  estimate: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
}));
