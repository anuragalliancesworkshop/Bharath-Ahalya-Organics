// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Card, StatusPill } from '@/components/ui';
import { deliveryLine, feeLabel } from '@/lib/delivery';
import { money, qtyLabel, shortDate } from '@/lib/format';
import { orderParts } from '@/lib/partial';
import type { Order, OrderItem } from '@/lib/types';
import { colors, fonts, themed } from '@/theme';

/**
 * An order: items with quantities and how it's delivered. Customers see no produce prices;
 * admins (showPrices) also see each line at the price of the moment and the estimate.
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
  const fee = Number(order.delivery_fee ?? 0);
  const parts = orderParts(order);
  const line = (it: OrderItem, qty: number, key: number) => (
    <View key={key} style={st.itemRow}>
      <Text style={st.item}>
        {it.emoji ?? '🌱'} {it.name}
      </Text>
      <Text style={st.qty}>{qtyLabel(qty, it.unit)}</Text>
      {showPrices ? <Text style={st.itemPrice}>{money(qty * it.price)}</Text> : null}
    </View>
  );
  return (
    <Card style={{ gap: 10 }}>
      <View style={st.head}>
        <View>
          <Text style={st.id}>Order #{order.id}</Text>
          <Text style={st.date}>{shortDate(order.created_at)}</Text>
        </View>
        <StatusPill status={order.status} />
      </View>
      {editor ??
        (parts ? (
          <View style={{ gap: 12 }}>
            {parts.map((p) => (
              <View key={p.key} style={{ gap: 4 }} testID={`order-part-${p.key}`}>
                <View style={st.partHead}>
                  <Text style={[st.partTitle, p.key === 'missed' && { color: colors.tomato500 }]}>{p.title}</Text>
                  {showPrices ? (
                    <Text style={st.itemPrice}>≈ {money(p.lines.reduce((sum, l) => sum + l.qty * l.item.price, 0))}</Text>
                  ) : null}
                </View>
                {p.lines.map((l, i) => line(l.item, l.qty, i))}
                {p.note && !showPrices ? <Text style={st.partNote}>{p.note}</Text> : null}
              </View>
            ))}
          </View>
        ) : (
          <View style={{ gap: 4 }}>{order.items.map((it, i) => line(it, it.qty, i))}</View>
        ))}
      <View style={st.foot}>
        <View style={st.delivery}>
          <Ionicons name={order.delivery_date ? 'calendar-outline' : 'bicycle-outline'} size={16} color={colors.forest700} />
          <Text style={st.deliveryText}>{deliveryLine(order)}</Text>
          <Text style={st.fee}>{feeLabel(fee)}</Text>
        </View>
        {showPrices ? (
          <Text style={st.estimate}>
            Produce ≈ {money(Number(order.total_estimate))} at listed prices{fee ? ` + ${money(fee)} delivery` : ''}
          </Text>
        ) : null}
      </View>
      {children}
    </Card>
  );
}

const st = themed(() => ({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  id: { fontFamily: fonts.displayBold, fontSize: 17, color: colors.forest900 },
  date: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft, marginTop: 2 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  item: { flex: 1, fontFamily: fonts.body, fontSize: 14, color: colors.ink },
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
