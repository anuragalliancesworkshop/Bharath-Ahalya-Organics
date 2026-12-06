// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useCart } from '@/providers/cart';
import { colors, fonts, radius } from '@/theme';

/** Floating "N items · View cart" bar at the bottom of the shop. No prices (they're on the product lists only). */
export function CartBar() {
  const { count } = useCart();
  if (count === 0) return null;
  return (
    <View style={st.dock} pointerEvents="box-none">
      <Pressable style={st.bar} onPress={() => router.navigate('/cart')} accessibilityRole="button">
        <View style={st.count}>
          <Text style={st.countText}>{count}</Text>
        </View>
        <Text style={st.text}>{count === 1 ? '1 item in your cart' : `${count} items in your cart`}</Text>
        <Text style={st.cta}>View cart</Text>
        <Ionicons name="arrow-forward" size={18} color={colors.forest950} />
      </Pressable>
    </View>
  );
}

/** Bottom padding for a list that the cart bar floats over. */
export const CART_BAR_SPACE = 110;

const st = StyleSheet.create({
  dock: { position: 'absolute', left: 16, right: 16, bottom: 16, alignItems: 'center' },
  bar: {
    width: '100%',
    maxWidth: 560,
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
  count: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.forest900, alignItems: 'center', justifyContent: 'center' },
  countText: { fontFamily: fonts.bodyBold, color: colors.cream50, fontSize: 13 },
  text: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest950 },
  cta: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest950 },
});
