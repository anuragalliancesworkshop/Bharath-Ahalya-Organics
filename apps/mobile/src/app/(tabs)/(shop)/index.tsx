// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Shop home: a tile per category (plus "All"). Tap one to see its products and prices.

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { CART_BAR_SPACE, CartBar } from '@/components/cart-bar';
import { Empty, Loading, Notice, Screen } from '@/components/ui';
import { ALL_CATEGORY as ALL } from '@/lib/types';
import { useCart } from '@/providers/cart';
import { useShop } from '@/providers/shop';
import { colors, fonts, radius } from '@/theme';

type Tile = { name: string; emoji: string; count: number } | { name: null };

export default function ShopHome() {
  const shop = useShop();
  const cart = useCart();
  const { width } = useWindowDimensions();
  const cols = width >= 720 ? 3 : 2;

  // Pick up the farm's latest changes whenever the tab comes back into view.
  const { reload } = shop;
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const tiles = useMemo(() => {
    const count = (name: string) => shop.products.filter((p) => p.category === name).length;
    const list: Tile[] = shop.products.length ? [{ name: ALL, emoji: '🧺', count: shop.products.length }] : [];
    for (const c of shop.categories) {
      const n = count(c.name);
      if (n > 0) list.push({ name: c.name, emoji: c.emoji ?? '🌱', count: n });
    }
    while (list.length % cols) list.push({ name: null }); // keep the last row's tiles the same size
    return list;
  }, [shop.products, shop.categories, cols]);

  return (
    <Screen>
      <FlatList
        key={cols}
        // Wait for products and categories both, so tiles don't pop in one by one.
        data={shop.loading ? [] : tiles}
        numColumns={cols}
        keyExtractor={(t, i) => t.name ?? `blank-${i}`}
        contentContainerStyle={[st.list, { paddingBottom: cart.count ? CART_BAR_SPACE : 32 }]}
        columnWrapperStyle={{ gap: 12 }}
        refreshControl={<RefreshControl refreshing={shop.refreshing} onRefresh={shop.refresh} tintColor={colors.forest700} />}
        ListHeaderComponent={
          shop.error || shop.dropped.length ? (
            <View style={{ gap: 10, marginBottom: 4 }}>
              {shop.error ? <Notice text={shop.error} /> : null}
              {shop.dropped.length ? (
                <Notice tone="info" text={`Removed from your cart (now out of stock): ${shop.dropped.join(', ')}`} />
              ) : null}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          shop.loading ? (
            <Loading label="Fetching today’s harvest…" />
          ) : (
            <Empty icon="leaf-outline" title="Nothing here yet" text="Bharath hasn’t listed anything yet. Pull down to refresh." />
          )
        }
        renderItem={({ item }) =>
          item.name === null ? (
            <View style={{ flex: 1 }} />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${item.count} ${item.count === 1 ? 'item' : 'items'}`}
              onPress={() => router.push({ pathname: '/category/[name]', params: { name: item.name } })}
              style={({ pressed }) => [st.tile, item.name === ALL && st.tileAll, pressed && { transform: [{ scale: 0.97 }] }]}>
              <View style={[st.emojiWrap, item.name === ALL && { backgroundColor: colors.forest700 }]}>
                <Text style={st.emoji}>{item.emoji}</Text>
              </View>
              <Text style={[st.name, item.name === ALL && { color: colors.cream50 }]} numberOfLines={2}>
                {item.name}
              </Text>
              <Text style={[st.count, item.name === ALL && { color: colors.sage300 }]}>
                {item.count === 1 ? '1 item' : `${item.count} items`}
              </Text>
            </Pressable>
          )
        }
      />
      <CartBar />
    </Screen>
  );
}

const st = StyleSheet.create({
  list: { gap: 12, paddingHorizontal: 20, paddingTop: 20, maxWidth: 760, width: '100%', alignSelf: 'center' },
  tile: {
    flex: 1,
    minHeight: 150,
    padding: 16,
    gap: 4,
    justifyContent: 'flex-end',
    backgroundColor: colors.cream50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.cream200,
  },
  tileAll: { backgroundColor: colors.forest800, borderColor: colors.forest800 },
  emojiWrap: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.sage100, alignItems: 'center', justifyContent: 'center', marginBottom: 'auto' },
  emoji: { fontSize: 32 },
  name: { fontFamily: fonts.displayBold, fontSize: 19, color: colors.forest900, marginTop: 12 },
  count: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.inkSoft },
});
