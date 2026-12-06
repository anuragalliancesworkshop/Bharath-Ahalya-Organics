// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// One category's products, with prices (the only place prices show), Add/stepper and ⓘ info.

import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';

import { CART_BAR_SPACE, CartBar } from '@/components/cart-bar';
import { ProductCellView, ProductInfo, SHOP_MAX_WIDTH, toCells, useProductColumns } from '@/components/product-list';
import { BackBar, Empty, Loading, Notice, Screen } from '@/components/ui';
import { ALL_CATEGORY, type Product } from '@/lib/types';
import { useSettings } from '@/lib/useSettings';
import { useCart } from '@/providers/cart';
import { useShop } from '@/providers/shop';
import { colors, themed } from '@/theme';

export default function CategoryScreen() {
  const { name = ALL_CATEGORY } = useLocalSearchParams<{ name: string }>();
  const shop = useShop();
  const cart = useCart();
  const { settings } = useSettings();
  const cols = useProductColumns();
  const [info, setInfo] = useState<Product | null>(null);

  const all = name === ALL_CATEGORY;
  const category = shop.categories.find((c) => c.name === name);
  const cells = useMemo(
    () => toCells(all ? shop.products : shop.products.filter((p) => p.category === name), cols),
    [shop.products, all, name, cols],
  );

  return (
    <Screen>
      <BackBar
        title={all ? '🧺 All produce' : `${category?.emoji ?? '🌱'} ${name}`}
        label="Back to categories"
        maxWidth={SHOP_MAX_WIDTH}
      />

      <FlatList
        key={cols}
        data={cells}
        numColumns={cols}
        keyExtractor={(c) => String(c.id)}
        contentContainerStyle={[st.list, { paddingBottom: cart.count ? CART_BAR_SPACE : 32 }]}
        columnWrapperStyle={cols > 1 ? { gap: 10 } : undefined}
        refreshControl={<RefreshControl refreshing={shop.refreshing} onRefresh={shop.refresh} tintColor={colors.forest700} />}
        ListHeaderComponent={
          shop.error || shop.dropped.length ? (
            <View style={{ gap: 10 }}>
              {shop.error ? <Notice text={shop.error} /> : null}
              {shop.dropped.length ? (
                <Notice tone="info" text={`Removed from your cart (no longer available): ${shop.dropped.join(', ')}`} />
              ) : null}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          shop.loading ? (
            <Loading label="Fetching today’s harvest…" />
          ) : (
            <Empty icon="leaf-outline" title="Nothing here yet" text="Bharath hasn’t listed anything in this category. Pull down to refresh." />
          )
        }
        renderItem={({ item }) => <ProductCellView cell={item} cols={cols} onInfo={setInfo} />}
      />

      <CartBar />
      <ProductInfo product={info} harvestPlace={settings.harvest_place} mapUrl={settings.harvest_map_url} onClose={() => setInfo(null)} />
    </Screen>
  );
}

const st = themed(() => ({
  list: { gap: 10, paddingHorizontal: 20, paddingTop: 4, maxWidth: SHOP_MAX_WIDTH, width: '100%', alignSelf: 'center' },
}));
