// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Quantities only: prices show on the shop's product lists, nowhere else.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Empty, Header, ProductThumb, Screen, Stepper } from '@/components/ui';
import { qtyLabel } from '@/lib/format';
import { useCart } from '@/providers/cart';
import { colors, fonts, radius } from '@/theme';

export default function Cart() {
  const cart = useCart();

  return (
    <Screen>
      <Header subtitle="Your basket" title="Cart" />
      <FlatList
        data={cart.lines}
        keyExtractor={(l) => String(l.product.id)}
        contentContainerStyle={st.list}
        ListEmptyComponent={
          <Empty
            icon="basket-outline"
            title="Your cart is empty"
            text="Add some fresh produce from the shop and it’ll show up here."
            action={<Button title="Go to shop" onPress={() => router.navigate('/')} style={{ marginTop: 8 }} />}
          />
        }
        renderItem={({ item: { product, qty } }) => (
          <View style={st.row}>
            <ProductThumb emoji={product.emoji} photo={product.photo_url} size={52} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={st.name}>{product.name}</Text>
              <Text style={st.qty}>{qtyLabel(qty, product.unit)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 8 }}>
              <Stepper qty={qty} unit={product.unit} onAdd={() => cart.add(product)} onRemove={() => cart.remove(product)} />
              <Pressable onPress={() => cart.drop(product.id)} hitSlop={8} accessibilityLabel={`Remove ${product.name}`}>
                <Text style={st.remove}>Remove</Text>
              </Pressable>
            </View>
          </View>
        )}
        ListFooterComponent={
          cart.count > 0 ? (
            <View style={st.summary}>
              <View style={st.payNote}>
                <Ionicons name="scale-outline" size={18} color={colors.soil500} />
                <Text style={st.payText}>
                  Bharath weighs your order at harvest and tells you the final amount. No online payment: you pay on delivery.
                </Text>
              </View>
              <Button title="Checkout" variant="sun" icon="arrow-forward" onPress={() => router.push('/checkout')} />
            </View>
          ) : undefined
        }
      />
    </Screen>
  );
}

const st = StyleSheet.create({
  list: { paddingHorizontal: 20, paddingBottom: 24, gap: 10, flexGrow: 1, maxWidth: 760, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, backgroundColor: colors.cream50, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cream200 },
  name: { fontFamily: fonts.displayBold, fontSize: 16, color: colors.forest900 },
  qty: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest700 },
  remove: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.tomato500 },
  summary: { marginTop: 8, gap: 14, padding: 16, backgroundColor: colors.sage100, borderRadius: radius.md },
  payNote: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  payText: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, lineHeight: 18 },
});
