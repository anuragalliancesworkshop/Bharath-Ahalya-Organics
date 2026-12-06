// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Shop home: a tile per category (plus "All"), then everything on sale with prices.
// On a phone "All" is one big tile across the full width and the categories go two to a row below
// it (owner's request, 2026-12-06: five tiles don't pair up evenly); on a laptop all the tiles share
// one row across the full width, and the products below go two to a row. Tap a tile to see just
// that category.

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, useWindowDimensions, View } from 'react-native';

import { CART_BAR_SPACE, CartBar } from '@/components/cart-bar';
import { ProductCellView, ProductInfo, SHOP_MAX_WIDTH, toCells, useProductColumns } from '@/components/product-list';
import { Empty, Loading, Notice, Screen } from '@/components/ui';
import { ALL_CATEGORY as ALL, type Product } from '@/lib/types';
import { useSettings } from '@/lib/useSettings';
import { useCart } from '@/providers/cart';
import { useShop } from '@/providers/shop';
import { colors, fonts, radius, themed } from '@/theme';

type Tile = { name: string; emoji: string; count: number } | { name: null };

export default function ShopHome() {
  const shop = useShop();
  const cart = useCart();
  const { settings } = useSettings();
  const { width } = useWindowDimensions();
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

  // Laptop: every tile in one row (up to 6 a row). Phone: "All" alone across the full width, then
  // the categories two a row.
  const wide = width >= 720;
  const tileCols = wide ? Math.min(Math.max(tiles.length, 1), 6) : 2;
  const tileRows = useMemo(() => {
    const first = !wide && tiles[0]?.name === ALL ? [[tiles[0]]] : [];
    const padded: Tile[] = tiles.slice(first.length);
    while (padded.length % tileCols) padded.push({ name: null }); // keep the last row's tiles the same size
    const rows: Tile[][] = [...first];
    for (let i = 0; i < padded.length; i += tileCols) rows.push(padded.slice(i, i + tileCols));
    return rows;
  }, [tiles, tileCols, wide]);
  // The big "All" tile shows the categories' emojis in its spare space.
  const peek = useMemo(() => tiles.flatMap((t) => (t.name && t.name !== ALL ? [t.emoji] : [])), [tiles]);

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
              <Notice tone="info" text={`Removed from your cart (no longer available): ${shop.dropped.join(', ')}`} />
            ) : null}
            {!shop.loading && tiles.length ? (
              <>
                {tileRows.map((row, r) => (
                  <View key={r} style={st.tileRow}>
                    {/* Every tile and blank sits in an identical bare cell, so all columns are exactly the same width. */}
                    {row.map((t, i) => (
                      <View key={t.name ?? `blank-${i}`} style={st.tileCell}>
                        {t.name === null ? null : <CategoryTile tile={t} peek={row.length === 1 && !wide ? peek : undefined} />}
                      </View>
                    ))}
                  </View>
                ))}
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

/** A category tile. `peek`: the big, full-width "All" tile on a phone, with the categories' emojis on its right. */
function CategoryTile({ tile, peek }: { tile: { name: string; emoji: string; count: number }; peek?: string[] }) {
  const all = tile.name === ALL;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${tile.name}, ${tile.count} ${tile.count === 1 ? 'item' : 'items'}`}
      onPress={() => router.push({ pathname: '/category/[name]', params: { name: tile.name } })}
      style={({ pressed }) => [st.tile, all && st.tileAll, pressed && { transform: [{ scale: 0.97 }] }]}>
      {peek?.length ? (
        <View style={st.peek} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {peek.slice(0, 5).map((e, i) => (
            <View key={i} style={[st.peekDot, i > 0 && { marginLeft: -12 }]}>
              <Text style={st.peekEmoji}>{e}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={[st.emojiWrap, all && { backgroundColor: colors.forest700 }]}>
        <Text style={st.emoji}>{tile.emoji}</Text>
      </View>
      <Text style={[st.name, all && { color: colors.cream50 }]} numberOfLines={2}>
        {tile.name}
      </Text>
      <Text style={[st.count, all && { color: colors.sage300 }]}>{tile.count === 1 ? '1 item' : `${tile.count} items`}</Text>
    </Pressable>
  );
}

const st = themed(() => ({
  list: { gap: 10, paddingHorizontal: 20, paddingTop: 20, maxWidth: SHOP_MAX_WIDTH, width: '100%', alignSelf: 'center' },
  tileRow: { flexDirection: 'row', gap: 12 },
  tileCell: { flex: 1, minWidth: 0 },
  tile: {
    flexGrow: 1,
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
  peek: { position: 'absolute', top: 16, right: 16, flexDirection: 'row' },
  peekDot: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.forest700, borderWidth: 3, borderColor: colors.forest800, alignItems: 'center', justifyContent: 'center' },
  peekEmoji: { fontSize: 22 },
  name: { fontFamily: fonts.displayBold, fontSize: 19, color: colors.forest900, marginTop: 12 },
  count: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.inkSoft },
  section: { fontFamily: fonts.displayBold, fontSize: 18, color: colors.forest900, marginTop: 10 },
}));
