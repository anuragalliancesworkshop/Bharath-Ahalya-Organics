// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// A product with its price and Add / stepper (the only places prices show), and the ⓘ sheet.
// Used by the shop home (everything) and each category's page.

import Ionicons from '@expo/vector-icons/Ionicons';
import { Linking, Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { ProductThumb, Stepper } from '@/components/ui';
import { money, shopPrice } from '@/lib/format';
import { minNote } from '@/lib/quantity';
import type { Product } from '@/lib/types';
import { useCart } from '@/providers/cart';
import { colors, fonts, radius, themed } from '@/theme';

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

export function ProductCellView({ cell, cols, onInfo }: { cell: ProductCell; cols: number; onInfo: (p: Product) => void }) {
  const row = 'blank' in cell ? null : <ProductRow product={cell} onInfo={() => onInfo(cell)} />;
  // Side by side: each product (or blank) in an identical bare cell, so both columns are the same width.
  return cols > 1 ? <View style={st.cell}>{row}</View> : row;
}

/**
 * Name (with ⓘ right after it) gets the full width; price and the Add button / stepper share the line
 * below. So a long name never gets squeezed by the button on a narrow phone.
 */
export function ProductRow({ product, onInfo }: { product: Product; onInfo: () => void }) {
  const cart = useCart();
  const qty = cart.qtyOf(product.id);
  const out = !product.available;

  return (
    <View style={[st.row, out && { opacity: 0.55 }]} testID="product-row">
      <Pressable onPress={onInfo} accessibilityLabel={`About ${product.name}`}>
        <ProductThumb emoji={product.emoji} photo={product.photo_url} size={60} />
      </Pressable>
      <View style={st.body}>
        <Text style={st.name} numberOfLines={2} onPress={onInfo} accessibilityRole="button" accessibilityLabel={`About ${product.name}`}>
          {product.name}
          {'  '}
          <Ionicons name="information-circle-outline" size={17} color={colors.forest600} />
        </Text>
        {product.note ? (
          <Text style={st.note} numberOfLines={1}>
            {product.note}
          </Text>
        ) : null}
        <View style={st.buyRow}>
          <Price product={product} withNote={false} />
          {out ? (
            <View style={st.outPill}>
              <Text style={st.outText}>Out of stock</Text>
            </View>
          ) : (
            <Stepper qty={qty} unit={product.unit} onAdd={() => cart.add(product)} onRemove={() => cart.remove(product)} />
          )}
        </View>
        {/* Under the whole row, so it stays on one line beside a narrow phone's Add button */}
        {minNote(product) ? (
          <Text style={st.per} testID="min-note">
            {minNote(product)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/**
 * "₹8.50 per 250 g", "₹19 per bunch": weighed produce (kg, g) shows what 250 g costs — the + adds
 * 250 g at a time — not the full per-kg price (Bharath's rule, 2026-12-08). With a minimum (Papaya,
 * owner's rule 2026-12-08: the first Add is 1 kg), a line of its own says so: "Minimum 1 kg" (`withNote`).
 */
function Price({ product, withNote = true }: { product: Product; withNote?: boolean }) {
  const note = withNote ? minNote(product) : null;
  const { amount, per } = shopPrice(product);
  return (
    <View style={st.priceBox}>
      <Text style={st.price}>
        {money(amount)} <Text style={st.per}>{per}</Text>
      </Text>
      {note ? <Text style={st.per}>{note}</Text> : null}
    </View>
  );
}

/** The ⓘ sheet: where it's grown, and the farm's three points about the product. */
export function ProductInfo({
  product,
  harvestPlace,
  mapUrl,
  onClose,
}: {
  product: Product | null;
  harvestPlace: string | null;
  /** a Google Maps link to the harvest place: the place opens it */
  mapUrl?: string | null;
  onClose: () => void;
}) {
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
                <Price product={product} />
              </View>
              <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
                <Ionicons name="close" size={24} color={colors.forest800} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 10 }}>
              {harvestPlace ? (
                <Pressable
                  style={st.placeRow}
                  disabled={!mapUrl}
                  onPress={() => mapUrl && Linking.openURL(mapUrl)}
                  accessibilityRole={mapUrl ? 'link' : undefined}
                  accessibilityLabel={mapUrl ? `Grown and harvested at ${harvestPlace}. Open in Google Maps` : undefined}>
                  <Ionicons name="location-outline" size={16} color={colors.forest700} />
                  <Text style={st.place}>Grown and harvested at {harvestPlace}</Text>
                  {mapUrl ? <Ionicons name="open-outline" size={14} color={colors.forest700} /> : null}
                </Pressable>
              ) : null}
              {/* Always three bullet points, never a paragraph (owner's rule, 2026-12-06) */}
              <View style={st.points} accessibilityRole="list">
                {product.points.map((point, i) => (
                  <View key={i} style={st.point} testID="info-point">
                    <View style={st.bullet}>
                      <Ionicons name="leaf" size={11} color={colors.cream50} />
                    </View>
                    <Text style={st.pointText}>{point}</Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}

const st = themed(() => ({
  cell: { flex: 1, minWidth: 0 },
  row: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    backgroundColor: colors.cream50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.cream200,
  },
  body: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.displayBold, fontSize: 17, lineHeight: 22, color: colors.forest900 },
  note: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft },
  buyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6 },
  priceBox: { flexShrink: 1, gap: 1 },
  price: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest800 },
  per: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
  outPill: { backgroundColor: colors.cream200, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  outText: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.soil500 },
  backdrop: { flex: 1, backgroundColor: colors.backdrop, justifyContent: 'center', padding: 20 },
  sheet: { backgroundColor: colors.cream50, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.cream200, padding: 20, gap: 14, width: '100%', maxWidth: 520, alignSelf: 'center' },
  sheetHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  sheetName: { fontFamily: fonts.display, fontSize: 22, color: colors.forest900 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.sage100, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  place: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800 },
  points: { gap: 10 },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  bullet: { width: 20, height: 20, borderRadius: 10, marginTop: 1, backgroundColor: colors.forest700, alignItems: 'center', justifyContent: 'center' },
  pointText: { flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink },
}));
