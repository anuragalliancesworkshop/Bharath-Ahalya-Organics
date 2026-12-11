// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/providers/auth';
import { useCart } from '@/providers/cart';
import { fonts, useColors } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const icon =
  (name: IconName, active: IconName) =>
  ({ color, focused, size }: { color: ColorValue; focused: boolean; size: number }) => (
    <Ionicons name={focused ? active : name} size={size - 2} color={color as string} />
  );

export default function TabsLayout() {
  const { isAdminAccount } = useAuth();
  const { count } = useCart();
  const colors = useColors(); // light or dark
  const insets = useSafeAreaInsets();

  // A fixed height overrides react-navigation's own safe-area handling, so it must add the
  // bottom inset back in itself: on 3-button nav (a tall system bar) that inset is much bigger
  // than on gesture nav (a thin pill), and without it the system bar covers the tab labels
  // (Bharath's report, 2026-12-10: fine for him on gesture nav, broken for a 3-button tester).
  const tabBarHeight = 58 + insets.bottom;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.forest800,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarStyle: { backgroundColor: colors.cream50, borderTopColor: colors.cream200, paddingBottom: Math.max(4, insets.bottom), height: tabBarHeight },
        tabBarLabelStyle: { fontFamily: fonts.bodyBold, fontSize: 11, marginBottom: 2 },
      }}>
      {/* Category tiles → a category's products (a stack inside this tab, see (shop)/_layout.tsx) */}
      <Tabs.Screen name="(shop)" options={{ title: 'Shop', tabBarIcon: icon('leaf-outline', 'leaf') }} />
      <Tabs.Screen
        name="cart"
        options={{
          title: 'Cart',
          tabBarIcon: icon('basket-outline', 'basket'),
          tabBarBadge: count > 0 ? count : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.turmeric500, color: colors.forest950, fontFamily: fonts.bodyBold },
        }}
      />
      <Tabs.Screen name="orders" options={{ title: 'Orders', tabBarIcon: icon('receipt-outline', 'receipt') }} />
      <Tabs.Screen
        name="admin"
        options={{ title: 'Farm', tabBarIcon: icon('storefront-outline', 'storefront'), href: isAdminAccount ? undefined : null }}
      />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}
