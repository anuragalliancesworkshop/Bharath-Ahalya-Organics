// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chip, Empty, Logo, Notice, ProductThumb, Screen, Stepper } from '@/components/ui';
import { money, perUnit } from '@/lib/format';
import type { Product } from '@/lib/types';
import { useProducts } from '@/lib/useProducts';
import { useAuth } from '@/providers/auth';
import { useCart } from '@/providers/cart';
import { colors, fonts, radius } from '@/theme';

export default function Shop() {
  const { profile } = useAuth();
  const cart = useCart();
  const { products, loading, refreshing, error, refresh } = useProducts();
  const [category, setCategory] = useState('All');
  const [dropped, setDropped] = useState<string[]>([]);

  // Keep the cart's prices and stock in step with the latest list.
  useEffect(() => {
    if (products.length) {
      const gone = cart.sync(products);
      if (gone.length) setDropped(gone);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products]);

  const categories = useMemo(() => ['All', ...Array.from(new Set(products.map((p) => p.category)))], [products]);
  const visible = useMemo(
    () => (category === 'All' ? products : products.filter((p) => p.category === category)),
    [products, category],
  );

  const firstName = profile?.full_name?.split(' ')[0];

  return (
    <Screen>
      <FlatList
        data={visible}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={{ paddingBottom: cart.count ? 110 : 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.forest700} />}
        ListHeaderComponent={
          <View>
            <View style={st.top}>
              <Logo size={46} />
              <View style={{ flex: 1 }}>
                <Text style={st.hello}>{firstName ? `Hi ${firstName} 👋` : 'Hello 👋'}</Text>
                <Text style={st.title}>Fresh from the farm</Text>
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
              {categories.map((c) => (
                <Chip key={c} label={c} active={c === category} onPress={() => setCategory(c)} />
              ))}
            </ScrollView>

            <View style={{ paddingHorizontal: 20, gap: 10 }}>
              {error ? <Notice text={error} /> : null}
              {dropped.length ? (
                <Notice tone="info" text={`Removed from your cart (now out of stock): ${dropped.join(', ')}`} />
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={{ marginTop: 48 }} color={colors.forest700} />
          ) : (
            <Empty icon="leaf-outline" title="Nothing here yet" text="Bharath hasn’t listed anything in this category. Pull down to refresh." />
          )
        }
        renderItem={({ item }) => <ProductRow product={item} />}
      />

      {cart.count > 0 ? (
        <Pressable style={st.cartBar} onPress={() => router.navigate('/cart')} accessibilityRole="button">
          <View style={st.cartCount}>
            <Text style={st.cartCountText}>{cart.count}</Text>
          </View>
          <Text style={st.cartText}>
            {cart.count === 1 ? '1 item' : `${cart.count} items`} · {money(cart.total)}
          </Text>
          <Text style={st.cartCta}>View cart</Text>
          <Ionicons name="arrow-forward" size={18} color={colors.forest950} />
        </Pressable>
      ) : null}
    </Screen>
  );
}

function ProductRow({ product }: { product: Product }) {
  const cart = useCart();
  const qty = cart.qtyOf(product.id);
  const out = !product.available;

  return (
    <View style={[st.row, out && { opacity: 0.55 }]}>
      <ProductThumb emoji={product.emoji} photo={product.photo_url} size={64} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={st.name}>{product.name}</Text>
        {product.note ? (
          <Text style={st.note} numberOfLines={1}>
            {product.note}
          </Text>
        ) : null}
        <Text style={st.price}>
          {money(product.price)} <Text style={st.per}>{perUnit(product.unit)}</Text>
        </Text>
      </View>
      {out ? (
        <View style={st.outPill}>
          <Text style={st.outText}>Out of stock</Text>
        </View>
      ) : (
        <Stepper qty={qty} unit={product.unit} onAdd={() => cart.add(product)} onRemove={() => cart.remove(product)} />
      )}
    </View>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12 },
  hello: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.inkSoft },
  title: { fontFamily: fonts.display, fontSize: 26, color: colors.forest900, letterSpacing: -0.5 },
  chips: { gap: 8, paddingHorizontal: 20, paddingVertical: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    marginTop: 10,
    padding: 12,
    backgroundColor: colors.cream50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.cream200,
  },
  name: { fontFamily: fonts.displayBold, fontSize: 17, color: colors.forest900 },
  note: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft },
  price: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest800, marginTop: 2 },
  per: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
  outPill: { backgroundColor: colors.cream200, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  outText: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.soil500 },
  cartBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.turmeric500,
    borderRadius: radius.pill,
    paddingVertical: 12,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  cartCount: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.forest900, alignItems: 'center', justifyContent: 'center' },
  cartCountText: { fontFamily: fonts.bodyBold, color: colors.cream50, fontSize: 13 },
  cartText: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest950 },
  cartCta: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest950 },
});
