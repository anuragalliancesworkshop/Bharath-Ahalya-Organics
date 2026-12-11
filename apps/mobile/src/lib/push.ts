// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Registers this phone for push notifications (Bharath's request, 2026-12-11: a notification for
// every order-status change, and a daily harvest/delivery summary for admins). Free: Expo's push
// service and Android's own FCM need no account or billing of ours. Only works in a real build
// (EAS), not the web app or Expo Go, which don't have a native push channel to register.

import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase } from './supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/** Asks for permission (if not already decided), gets this phone's Expo push token, and saves it
 *  against the signed-in user. Safe to call every time the app opens: it's a no-op once already
 *  granted and saved, and quietly does nothing on web / a non-physical device / Expo Go.
 *
 *  Never lets a push-registration problem crash or block the app (owner's report, 2026-12-11: the
 *  app closed the moment an admin signed in, on the first build to include this — almost certainly
 *  `getExpoPushTokenAsync` failing because this project has no Firebase/FCM credentials registered
 *  yet, which Android push needs; that's set up separately, later). Everything below is wrapped. */
export async function registerForPushNotifications(userId: string): Promise<void> {
  try {
    if (Platform.OS === 'web' || !Device.isDevice) return;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Ahalya Organics',
        importance: Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 200, 100, 200],
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      status = (await Notifications.requestPermissionsAsync()).status;
    }
    if (status !== 'granted') return;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) return;

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    if (!token) return;

    // One row per token (unique on `token`): re-registering the same phone just touches its row;
    // a customer who signs out and a different person signs in on the same phone moves the row to them.
    await supabase.from('push_tokens').upsert({ user_id: userId, token }, { onConflict: 'token' });
  } catch (e) {
    console.warn('Push notification registration failed (the app carries on without it):', e);
  }
}
