// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, StatusPill } from '@/components/ui';
import { money, qtyLabel, shortDate } from '@/lib/format';
import type { Order } from '@/lib/types';
import { colors, fonts } from '@/theme';

export function OrderCard({ order, children }: { order: Order; children?: ReactNode }) {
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
              {it.emoji ?? '🌱'} {it.name} <Text style={st.qty}>× {qtyLabel(it.qty, it.unit)}</Text>
            </Text>
            <Text style={st.itemPrice}>{money(it.qty * it.price)}</Text>
          </View>
        ))}
      </View>
      <View style={st.foot}>
        <Text style={st.totalLabel}>Estimated total</Text>
        <Text style={st.total}>{money(Number(order.total_estimate))}</Text>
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
  qty: { color: colors.inkSoft },
  itemPrice: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.forest800 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', borderTopWidth: 1, borderTopColor: colors.cream200, paddingTop: 10 },
  totalLabel: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest900 },
  total: { fontFamily: fonts.display, fontSize: 20, color: colors.forest900 },
});
