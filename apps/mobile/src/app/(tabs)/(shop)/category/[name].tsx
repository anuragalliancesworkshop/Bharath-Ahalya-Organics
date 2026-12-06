// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// One category's products, with prices (the only place prices show), Add/stepper and ⓘ info.

import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CART_BAR_SPACE, CartBar } from '@/components/cart-bar';
import { BackBar, Empty, Notice, ProductThumb, Screen, Stepper } from '@/components/ui';
import { money, perUnit } from '@/lib/format';
import { ALL_CATEGORY, type Product } from '@/lib/types';
import { useSettings } from '@/lib/useSettings';
import { useCart } from '@/providers/cart';
import { useShop } from '@/providers/shop';
import { colors, fonts, radius } from '@/theme';

export default function CategoryScreen() {
  const { name = ALL_CATEGORY } = useLocalSearchParams<{ name: string }>();
  const shop = useShop();
  const cart = useCart();
  const { settings } = useSettings();
  const [info, setInfo] = useState<Product | null>(null);

  const all = name === ALL_CATEGORY;
  const category = shop.categories.find((c) => c.name === name);
  const products = useMemo(() => (all ? shop.products : shop.products.filter((p) => p.category === name)), [shop.products, all, name]);

  return (
    <Screen>
      <BackBar title={all ? '🧺 All produce' : `${category?.emoji ?? '🌱'} ${name}`} label="Back to categories" />

      <FlatList
        data={products}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={[st.list, { paddingBottom: cart.count ? CART_BAR_SPACE : 32 }]}
        refreshControl={<RefreshControl refreshing={shop.refreshing} onRefresh={shop.refresh} tintColor={colors.forest700} />}
        ListHeaderComponent={
          shop.error || shop.dropped.length ? (
            <View style={{ gap: 10 }}>
              {shop.error ? <Notice text={shop.error} /> : null}
              {shop.dropped.length ? (
                <Notice tone="info" text={`Removed from your cart (now out of stock): ${shop.dropped.join(', ')}`} />
              ) : null}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          shop.loading ? (
            <ActivityIndicator style={{ marginTop: 48 }} color={colors.forest700} />
          ) : (
            <Empty icon="leaf-outline" title="Nothing here yet" text="Bharath hasn’t listed anything in this category. Pull down to refresh." />
          )
        }
        renderItem={({ item }) => <ProductRow product={item} onInfo={() => setInfo(item)} />}
      />

      <CartBar />
      <ProductInfo product={info} harvestPlace={settings.harvest_place} onClose={() => setInfo(null)} />
    </Screen>
  );
}

function ProductRow({ product, onInfo }: { product: Product; onInfo: () => void }) {
  const cart = useCart();
  const qty = cart.qtyOf(product.id);
  const out = !product.available;

  return (
    <View style={[st.row, out && { opacity: 0.55 }]}>
      <Pressable onPress={onInfo} accessibilityLabel={`About ${product.name}`}>
        <ProductThumb emoji={product.emoji} photo={product.photo_url} size={64} />
      </Pressable>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={st.nameRow}>
          <Text style={st.name} numberOfLines={2}>
            {product.name}
          </Text>
          <Pressable onPress={onInfo} hitSlop={10} accessibilityRole="button" accessibilityLabel={`About ${product.name}`}>
            <Ionicons name="information-circle-outline" size={20} color={colors.forest600} />
          </Pressable>
        </View>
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

/** The ⓘ sheet: the farm's description of a product. */
function ProductInfo({ product, harvestPlace, onClose }: { product: Product | null; harvestPlace: string | null; onClose: () => void }) {
  return (
    <Modal visible={!!product} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={st.backdrop} onPress={onClose} accessibilityLabel="Close">
        {product ? (
          <Pressable style={st.sheet} onPress={() => {}}>
            <View style={st.sheetHead}>
              <ProductThumb emoji={product.emoji} photo={product.photo_url} size={72} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={st.sheetName}>{product.name}</Text>
                {product.note ? <Text style={st.note}>{product.note}</Text> : null}
                <Text style={st.price}>
                  {money(product.price)} <Text style={st.per}>{perUnit(product.unit)}</Text>
                </Text>
              </View>
              <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
                <Ionicons name="close" size={24} color={colors.forest800} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 10 }}>
              {harvestPlace ? (
                <View style={st.placeRow}>
                  <Ionicons name="location-outline" size={16} color={colors.forest700} />
                  <Text style={st.place}>Grown and harvested at {harvestPlace}</Text>
                </View>
              ) : null}
              <Text style={st.desc}>
                {product.description?.trim() || 'Naturally grown on our farm. Ask Bharath on WhatsApp if you’d like to know more.'}
              </Text>
            </ScrollView>
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}

const st = StyleSheet.create({
  list: { gap: 10, paddingHorizontal: 20, paddingTop: 4, maxWidth: 760, width: '100%', alignSelf: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    backgroundColor: colors.cream50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.cream200,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, fontFamily: fonts.displayBold, fontSize: 17, color: colors.forest900 },
  note: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft },
  price: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest800, marginTop: 2 },
  per: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
  outPill: { backgroundColor: colors.cream200, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  outText: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.soil500 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,36,22,0.45)', justifyContent: 'center', padding: 20 },
  sheet: { backgroundColor: colors.cream50, borderRadius: radius.lg, padding: 20, gap: 14, width: '100%', maxWidth: 520, alignSelf: 'center' },
  sheetHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  sheetName: { fontFamily: fonts.display, fontSize: 22, color: colors.forest900 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.sage100, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  place: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800 },
  desc: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink },
});
