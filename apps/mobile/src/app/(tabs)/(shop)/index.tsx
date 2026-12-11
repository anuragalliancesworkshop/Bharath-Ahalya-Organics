// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Shop home: a tile per category (plus "All"), then everything on sale with prices.
// The tiles are one slide-by, horizontally scrolling row — All, then each category, same as the Farm
// tab's own Orders / Delivery / Products / Categories switcher, and the same colours as the tiles had
// before (owner's rule, 2026-12-11: the old grid "doesn't look good"; "do it like slide wise how it
// is [the Farm tab], and keep the same colors"). That also fixes the earlier "way too small" request
// (2026-12-11): the row takes one short line, so a couple of products are on screen below it too.

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { CART_BAR_SPACE, CartBar } from '@/components/cart-bar';
import { ProductCellView, ProductInfo, SHOP_MAX_WIDTH, toCells, useProductColumns } from '@/components/product-list';
import { Empty, Loading, Notice, Screen } from '@/components/ui';
import { ALL_CATEGORY as ALL, type Product } from '@/lib/types';
import { useSettings } from '@/lib/useSettings';
import { useCart } from '@/providers/cart';
import { useShop } from '@/providers/shop';
import { colors, fonts, radius, themed } from '@/theme';

type Tile = { name: string; emoji: string; count: number };

export default function ShopHome() {
  const shop = useShop();
  const cart = useCart();
  const { settings } = useSettings();
  const cols = useProductColumns();
  const [info, setInfo] = useState<Product | null>(null);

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
    return list;
  }, [shop.products, shop.categories]);

  const cells = useMemo(() => toCells(shop.products, cols), [shop.products, cols]);

  return (
    <Screen>
      <FlatList
        key={cols}
        // Wait for products and categories both, so nothing pops in piece by piece.
        data={shop.loading ? [] : cells}
        numColumns={cols}
        keyExtractor={(c) => String(c.id)}
        contentContainerStyle={[st.list, { paddingBottom: cart.count ? CART_BAR_SPACE : 32 }]}
        columnWrapperStyle={cols > 1 ? { gap: 10 } : undefined}
        refreshControl={<RefreshControl refreshing={shop.refreshing} onRefresh={shop.refresh} tintColor={colors.forest700} />}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            {shop.error ? <Notice text={shop.error} /> : null}
            {shop.dropped.length ? (
              <Notice tone="info" text={`Removed from your cart: ${shop.dropped.join(', ')}`} />
            ) : null}
            {!shop.loading && tiles.length ? (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.tileBar} contentContainerStyle={st.tileRow}>
                  {tiles.map((t) => (
                    <CategoryTile key={t.name} tile={t} />
                  ))}
                </ScrollView>
                <Text style={st.section}>Everything we have</Text>
              </>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          shop.loading ? (
            <Loading label="Fetching today’s harvest…" />
          ) : (
            <Empty icon="leaf-outline" title="Nothing here yet" text="Bharath hasn’t listed anything yet. Pull down to refresh." />
          )
        }
        renderItem={({ item }) => <ProductCellView cell={item} cols={cols} onInfo={setInfo} />}
      />
      <CartBar />
      <ProductInfo product={info} harvestPlace={settings.harvest_place} mapUrl={settings.harvest_map_url} onClose={() => setInfo(null)} />
    </Screen>
  );
}

/** A category tile, in the horizontally scrolling row — same colours the grid tiles had: cream with a
 *  sage emoji badge, "All" picked out in the farm's dark green. */
function CategoryTile({ tile }: { tile: { name: string; emoji: string; count: number } }) {
  const all = tile.name === ALL;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${tile.name}, ${tile.count} ${tile.count === 1 ? 'item' : 'items'}`}
      onPress={() => router.push({ pathname: '/category/[name]', params: { name: tile.name } })}
      style={({ pressed }) => [st.tile, all && st.tileAll, pressed && { transform: [{ scale: 0.97 }] }]}>
      <View style={[st.emojiWrap, all && { backgroundColor: colors.forest700 }]}>
        <Text style={st.emoji}>{tile.emoji}</Text>
      </View>
      <Text style={[st.name, all && { color: colors.cream50 }]} numberOfLines={1}>
        {tile.name}
      </Text>
      <Text style={[st.count, all && { color: colors.sage300 }]}>{tile.count}</Text>
    </Pressable>
  );
}

const st = themed(() => ({
  list: { gap: 8, paddingHorizontal: 20, paddingTop: 20, maxWidth: SHOP_MAX_WIDTH, width: '100%', alignSelf: 'center' },
  tileBar: { flexGrow: 0 },
  tileRow: { flexDirection: 'row', gap: 10, paddingRight: 4 },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: colors.cream50,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.cream200,
  },
  tileAll: { backgroundColor: colors.forest800, borderColor: colors.forest800 },
  emojiWrap: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.sage100, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 16 },
  name: { fontFamily: fonts.displayBold, fontSize: 14, color: colors.forest900 },
  count: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.inkSoft },
  section: { fontFamily: fonts.displayBold, fontSize: 18, color: colors.forest900, marginTop: 8 },
}));
