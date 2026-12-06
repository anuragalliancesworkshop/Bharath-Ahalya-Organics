// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, StatusPill } from '@/components/ui';
import { deliveryLine, feeLabel } from '@/lib/delivery';
import { money, qtyLabel, shortDate } from '@/lib/format';
import type { Order } from '@/lib/types';
import { colors, fonts } from '@/theme';

/**
 * An order: items with quantities and how it's delivered. Customers see no produce prices;
 * admins (showPrices) also see each line at the price of the moment and the estimate.
 */
export function OrderCard({ order, showPrices, children }: { order: Order; showPrices?: boolean; children?: ReactNode }) {
  const fee = Number(order.delivery_fee ?? 0);
  return (
    <Card style={{ gap: 10 }}>
      <View style={st.head}>
        <View>
          <Text style={st.id}>Order #{order.id}</Text>
          <Text style={st.date}>{shortDate(order.created_at)}</Text>
        </View>
        <StatusPill status={order.status} />
      </View>
      <View style={{ gap: 4 }}>
        {order.items.map((it, i) => (
          <View key={i} style={st.itemRow}>
            <Text style={st.item}>
              {it.emoji ?? '🌱'} {it.name}
            </Text>
            <Text style={st.qty}>{qtyLabel(it.qty, it.unit)}</Text>
            {showPrices ? <Text style={st.itemPrice}>{money(it.qty * it.price)}</Text> : null}
          </View>
        ))}
      </View>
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

const st = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  id: { fontFamily: fonts.displayBold, fontSize: 17, color: colors.forest900 },
  date: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft, marginTop: 2 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  item: { flex: 1, fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  qty: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest800 },
  itemPrice: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, minWidth: 64, textAlign: 'right' },
  foot: { gap: 6, borderTopWidth: 1, borderTopColor: colors.cream200, paddingTop: 10 },
  delivery: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  deliveryText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.forest900 },
  fee: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest800 },
  estimate: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
});
