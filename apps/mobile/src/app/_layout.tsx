// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// TextEncoder/TextDecoder's *type* exists in React Native's ambient declarations, but Hermes (the
// Android JS engine) has no runtime implementation of it — only a web browser does. The `qrcode`
// package (Account's payment QR) calls `new TextEncoder()` while encoding; without this polyfill,
// loaded here before anything else can reach that code, the Account screen crashes the whole app
// on a real device the moment it builds a QR code, while still working fine on the web build.
import 'fast-text-encoding';

import { DMSans_400Regular, DMSans_500Medium, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { Fraunces_700Bold, Fraunces_700Bold_Italic, Fraunces_800ExtraBold } from '@expo-google-fonts/fraunces';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { Loading } from '@/components/ui';
import { AuthProvider, useAuth } from '@/providers/auth';
import { CartProvider } from '@/providers/cart';
import { useColors, useThemeMode } from '@/theme';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { loading, session } = useAuth();
  const colors = useColors();
  const [fontsLoaded] = useFonts({
    Fraunces_700Bold,
    Fraunces_700Bold_Italic,
    Fraunces_800ExtraBold,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
  });

  const ready = fontsLoaded && !loading;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  // The phone app shows its splash screen meanwhile; the website would just be blank.
  if (!ready) return Platform.OS === 'web' ? <Loading style={{ flex: 1, backgroundColor: colors.cream100 }} /> : null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.cream100 } }}>
      {/* Signed in: the shop. redirectTo is explicit: without it Expo Router picks the first
          unguarded route file, which is the public privacy page, not sign-in. */}
      <Stack.Protected guard={!!session} redirectTo="/sign-in">
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="checkout" />
        <Stack.Screen name="edit-product" />
      </Stack.Protected>

      {/* Signed out: one screen to sign in or create an account by mobile number */}
      <Stack.Protected guard={!session} redirectTo="/">
        <Stack.Screen name="sign-in" />
      </Stack.Protected>

      {/* Anyone, signed in or not (Google Play links to these on the web) */}
      <Stack.Screen name="privacy" />
      <Stack.Screen name="delete-account" />
    </Stack>
  );
}

export default function RootLayout() {
  // Light or dark (Account → the sun / moon button). On a switch the screens are drawn again from
  // scratch in the new colours (theme.ts explains why); sign-in and the cart are kept, above.
  const mode = useThemeMode();
  return (
    <AuthProvider>
      <CartProvider>
        <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
        <RootNavigator key={mode} />
      </CartProvider>
    </AuthProvider>
  );
}
