// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';

import { OrderCard } from '@/components/order-card';
import { Button, Empty, Header, Loading, Notice, Screen } from '@/components/ui';
import { friendlyError } from '@/lib/format';
import { liveTopic, supabase } from '@/lib/supabase';
import type { Order } from '@/lib/types';
import { useSettings } from '@/lib/useSettings';
import { normaliseWhatsApp, openOrderChat } from '@/lib/whatsapp';
import { useAuth } from '@/providers/auth';
import { colors } from '@/theme';

export default function Orders() {
  const { session, profile } = useAuth();
  const { placed } = useLocalSearchParams<{ placed?: string }>();
  const { settings, reload: reloadSettings } = useSettings();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const userId = session?.user.id;

  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) setError(friendlyError(error.message));
    else {
      setError(null);
      setOrders((data ?? []) as Order[]);
    }
  }, [userId]);

  // Reload whenever the tab comes into view.
  useFocusEffect(
    useCallback(() => {
      load().finally(() => setLoading(false));
      reloadSettings();
    }, [load, reloadSettings]),
  );

  // Live updates: the moment Bharath accepts or updates an order, it changes here.
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(liveTopic(`my-orders-${userId}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `user_id=eq.${userId}` }, () => {
        load();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, load]);

  async function refresh() {
    setRefreshing(true);
    await Promise.all([load(), reloadSettings()]);
    setRefreshing(false);
  }

  const whatsapp = normaliseWhatsApp(settings.whatsapp_number);
  // Just came from checkout and the new order hasn't arrived from the server yet.
  const waitingForNew = !!placed && !orders.some((o) => String(o.id) === placed);

  return (
    <Screen>
      <Header subtitle="History" title="My orders" />
      <FlatList
        testID="my-orders-list"
        data={orders}
        keyExtractor={(o) => String(o.id)}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 12, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.forest700} />}
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
            {placed ? (
              <Notice
                tone="success"
                text={`Order #${placed} sent to Bharath! It’s awaiting his confirmation. This page updates by itself when he accepts it.`}
              />
            ) : null}
            {waitingForNew && orders.length > 0 ? <Loading inline label="Loading your new order…" /> : null}
            {error ? <Notice text={error} /> : null}
          </View>
        }
        ListEmptyComponent={
          loading || (waitingForNew && !error) ? (
            <Loading label="Loading your orders…" />
          ) : (
            <Empty
              icon="receipt-outline"
              title="No orders yet"
              text="When you place an order it’ll show up here with its status."
              action={<Button title="Start shopping" onPress={() => router.navigate('/')} style={{ marginTop: 8 }} />}
            />
          )
        }
        renderItem={({ item }) => (
          <OrderCard order={item}>
            {item.status === 'placed' ? (
              <Notice tone="info" text="Awaiting confirmation from Bharath. You’ll see it change here once he accepts." />
            ) : null}
            {item.status === 'cancelled' ? (
              <Notice text="This order was cancelled. Please contact Bharath if you have questions." />
            ) : null}
            {/* The app's own dark green, and the WhatsApp logo says where it goes (Bharath's request, 2026-12-07). */}
            {item.status !== 'placed' && whatsapp ? (
              <Button
                title="Chat with Bharath"
                icon="logo-whatsapp"
                onPress={() => openOrderChat(whatsapp, item, item.delivery_name ?? profile?.full_name)}
              />
            ) : null}
          </OrderCard>
        )}
      />
    </Screen>
  );
}
