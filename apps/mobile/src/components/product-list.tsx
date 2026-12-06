// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// A product with its price and Add / stepper (the only places prices show), and the ⓘ sheet.
// Used by the shop home (everything) and each category's page.

import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ProductThumb, Stepper } from '@/components/ui';
import { money, perUnit } from '@/lib/format';
import type { Product } from '@/lib/types';
import { useCart } from '@/providers/cart';
import { colors, fonts, radius } from '@/theme';

/** How wide the shop gets on a laptop, and how many products per row. */
export const SHOP_MAX_WIDTH = 1200;
export function useProductColumns() {
  const { width } = useWindowDimensions();
  return width >= 900 ? 2 : 1;
}

/** Products laid out `cols` to a row; a short last row is padded so its items keep their width. */
export type ProductCell = Product | { id: string; blank: true };
export function toCells(products: Product[], cols: number): ProductCell[] {
  const cells: ProductCell[] = [...products];
  for (let i = 0; cells.length % cols; i++) cells.push({ id: `blank-${i}`, blank: true });
  return cells;
}

export function ProductCellView({ cell, onInfo }: { cell: ProductCell; onInfo: (p: Product) => void }) {
  if ('blank' in cell) return <View style={{ flex: 1 }} />;
  return <ProductRow product={cell} onInfo={() => onInfo(cell)} />;
}

export function ProductRow({ product, onInfo }: { product: Product; onInfo: () => void }) {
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
export function ProductInfo({ product, harvestPlace, onClose }: { product: Product | null; harvestPlace: string | null; onClose: () => void }) {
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
  row: {
    flex: 1,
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
