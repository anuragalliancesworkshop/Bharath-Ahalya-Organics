// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// The Shop tab: category tiles (index), then a category's products (category/[name]).

import { Stack } from 'expo-router';

import { ShopProvider } from '@/providers/shop';
import { useColors } from '@/theme';

// Opening /category/… directly (on the web) still puts the tiles underneath, so Back works.
export const unstable_settings = { initialRouteName: 'index' };

export default function ShopLayout() {
  const colors = useColors(); // light or dark
  return (
    <ShopProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.cream100 } }} />
    </ShopProvider>
  );
}
