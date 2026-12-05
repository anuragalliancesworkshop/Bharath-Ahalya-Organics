// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { OrderCard } from '@/components/order-card';
import { Button, Card, Chip, Empty, Field, Header, Notice, ProductThumb, Screen } from '@/components/ui';
import { actionLabel, displayPhone, friendlyError, nextStatus, perUnit } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { Order, OrderStatus, Product } from '@/lib/types';
import { useProducts } from '@/lib/useProducts';
import { useSettings } from '@/lib/useSettings';
import { normaliseWhatsApp } from '@/lib/whatsapp';
import { useAuth } from '@/providers/auth';
import { colors, fonts, radius } from '@/theme';

type Tab = 'orders' | 'products' | 'settings';

export default function Admin() {
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState<Tab>('orders');

  if (!isAdmin) {
    return (
      <Screen>
        <Empty icon="lock-closed-outline" title="Farm only" text="This section is only for Bharath." />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header subtitle="Bharath’s corner" title="Farm" />
      <View style={st.tabs}>
        <Chip label="Orders" active={tab === 'orders'} onPress={() => setTab('orders')} />
        <Chip label="Products" active={tab === 'products'} onPress={() => setTab('products')} />
        <Chip label="Settings" active={tab === 'settings'} onPress={() => setTab('settings')} />
      </View>
      {tab === 'orders' ? <OrdersAdmin /> : tab === 'products' ? <ProductsAdmin /> : <SettingsAdmin />}
    </Screen>
  );
}

/* ── Orders ───────────────────────────────────────────── */

function OrdersAdmin() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    let q = supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(100);
    if (!showAll) q = q.not('status', 'in', '(delivered,cancelled)');
    const { data, error } = await q;
    if (error) setError(friendlyError(error.message));
    else {
      setError(null);
      setOrders((data ?? []) as Order[]);
    }
  }, [showAll]);

  useFocusEffect(
    useCallback(() => {
      load().finally(() => setLoading(false));
    }, [load]),
  );

  // Live updates: new orders appear without refreshing.
  useEffect(() => {
    const channel = supabase
      .channel('farm-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        load();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  async function setStatus(order: Order, status: OrderStatus) {
    setBusyId(order.id);
    const { error } = await supabase.from('orders').update({ status }).eq('id', order.id);
    setBusyId(null);
    if (error) return setError(friendlyError(error.message));
    await load();
  }

  return (
    <FlatList
      data={orders}
      keyExtractor={(o) => String(o.id)}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 12, flexGrow: 1 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
          tintColor={colors.forest700}
        />
      }
      ListHeaderComponent={
        <View style={{ gap: 10 }}>
          <View style={st.filterRow}>
            <Text style={st.muted}>{showAll ? 'All orders' : 'Open orders (not delivered or cancelled)'}</Text>
            <Pressable onPress={() => setShowAll((v) => !v)} hitSlop={8}>
              <Text style={st.link}>{showAll ? 'Show open' : 'Show all'}</Text>
            </Pressable>
          </View>
          {error ? <Notice text={error} /> : null}
        </View>
      }
      ListEmptyComponent={
        loading ? (
          <ActivityIndicator style={{ marginTop: 48 }} color={colors.forest700} />
        ) : (
          <Empty icon="sunny-outline" title="All caught up" text="No open orders right now. Pull down to refresh." />
        )
      }
      renderItem={({ item }) => {
        const next = nextStatus(item.status);
        const closed = item.status === 'delivered' || item.status === 'cancelled';
        return (
          <OrderCard order={item}>
            <View style={st.customer}>
              <Text style={st.custName}>{item.delivery_name ?? 'Customer'}</Text>
              {item.address ? <Text style={st.muted}>{item.address}</Text> : null}
              {item.note ? <Text style={st.note}>“{item.note}”</Text> : null}
              {item.phone ? (
                <Pressable style={st.call} onPress={() => Linking.openURL(`tel:${item.phone}`)}>
                  <Ionicons name="call" size={15} color={colors.forest800} />
                  <Text style={st.callText}>{item.phone}</Text>
                </Pressable>
              ) : null}
            </View>
            {!closed ? (
              <View style={st.actions}>
                {next ? (
                  <Button
                    title={actionLabel(next)}
                    variant={item.status === 'placed' ? 'sun' : 'primary'}
                    icon={item.status === 'placed' ? 'checkmark-circle' : undefined}
                    onPress={() => setStatus(item, next)}
                    loading={busyId === item.id}
                    style={{ flex: 1, minHeight: 44 }}
                  />
                ) : null}
                <Button
                  title="Cancel"
                  variant="danger"
                  onPress={() => setStatus(item, 'cancelled')}
                  disabled={busyId === item.id}
                  style={{ minHeight: 44 }}
                />
              </View>
            ) : null}
          </OrderCard>
        );
      }}
    />
  );
}

/* ── Products ─────────────────────────────────────────── */

function ProductsAdmin() {
  const { products, loading, refreshing, error, refresh, reload } = useProducts();
  const [saveError, setSaveError] = useState<string | null>(null);

  async function update(p: Product, patch: Partial<Product>) {
    setSaveError(null);
    const { error } = await supabase.from('products').update(patch).eq('id', p.id);
    if (error) setSaveError(friendlyError(error.message));
    await reload();
  }

  return (
    <FlatList
      data={products}
      keyExtractor={(p) => String(p.id)}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 10, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.forest700} />}
      ListHeaderComponent={
        <View style={{ gap: 10 }}>
          <Text style={st.muted}>
            Switch items in or out of stock and edit prices. Customers see changes right away. To add new products or photos, use the
            Supabase Table Editor for now.
          </Text>
          {error || saveError ? <Notice text={(error ?? saveError)!} /> : null}
        </View>
      }
      ListEmptyComponent={loading ? <ActivityIndicator style={{ marginTop: 48 }} color={colors.forest700} /> : undefined}
      renderItem={({ item }) => <ProductAdminRow product={item} onUpdate={update} />}
    />
  );
}

/* ── Settings ─────────────────────────────────────────── */

type ContactForm = { whatsapp: string; phone: string; email: string; location: string; instagram: string };

function SettingsAdmin() {
  const { settings, reload } = useSettings();
  const [form, setForm] = useState<ContactForm>({ whatsapp: '', phone: '', email: '', location: '', instagram: '' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setForm({
      whatsapp: settings.whatsapp_number ?? '',
      phone: settings.contact_phone ?? '',
      email: settings.contact_email ?? '',
      location: settings.location ?? '',
      instagram: settings.instagram ?? '',
    });
  }, [settings]);

  const set = (key: keyof ContactForm) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function save() {
    setMsg(null);
    const whatsapp = normaliseWhatsApp(form.whatsapp);
    if (!whatsapp) return setMsg({ tone: 'error', text: 'Enter the WhatsApp number: 10 digits, or with the country code.' });
    if (form.phone.replace(/\D/g, '').length < 10) return setMsg({ tone: 'error', text: 'Enter the phone number (10 digits).' });
    const email = form.email.trim();
    if (email && !/^\S+@\S+\.\S+$/.test(email)) return setMsg({ tone: 'error', text: 'That email address doesn’t look right.' });
    // Accept "@handle", "handle" or a full instagram.com link; store just the handle.
    const instagram = form.instagram
      .trim()
      .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
      .replace(/^@/, '')
      .replace(/[/?].*$/, '');

    setSaving(true);
    const { error } = await supabase
      .from('app_settings')
      .update({
        whatsapp_number: whatsapp,
        contact_phone: displayPhone(form.phone),
        contact_email: email || null,
        location: form.location.trim() || null,
        instagram: instagram || null,
      })
      .eq('id', 1);
    setSaving(false);
    if (error) return setMsg({ tone: 'error', text: friendlyError(error.message) });
    await reload();
    setMsg({ tone: 'success', text: 'Saved. The app uses these straight away; the website shows them after its next deploy.' });
  }

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32, gap: 14 }} keyboardShouldPersistTaps="handled">
      <Card style={{ gap: 14 }}>
        <Text style={st.settingsTitle}>Contact details</Text>
        <Text style={st.muted}>
          Shown to customers on the website and in the app (privacy page, account deletion). Once you accept an order, the
          customer also gets a “Chat with Bharath on WhatsApp” button for the WhatsApp number, with their order typed out.
        </Text>
        <Field label="WhatsApp number" value={form.whatsapp} onChangeText={set('whatsapp')} placeholder="e.g. 98765 43210" keyboardType="phone-pad" maxLength={16} />
        <Field label="Phone number (for calls)" value={form.phone} onChangeText={set('phone')} placeholder="e.g. 98765 43210" keyboardType="phone-pad" maxLength={18} />
        <Field label="Email" value={form.email} onChangeText={set('email')} placeholder="e.g. farm@gmail.com" keyboardType="email-address" autoCapitalize="none" />
        <Field label="Location" value={form.location} onChangeText={set('location')} placeholder="e.g. Channapatna, Karnataka" />
        <Field label="Instagram" value={form.instagram} onChangeText={set('instagram')} placeholder="e.g. @ahalyaorganics" autoCapitalize="none" />
        {msg ? <Notice tone={msg.tone} text={msg.text} /> : null}
        <Button title="Save" onPress={save} loading={saving} />
      </Card>
    </ScrollView>
  );
}

function ProductAdminRow({ product, onUpdate }: { product: Product; onUpdate: (p: Product, patch: Partial<Product>) => void }) {
  const [price, setPrice] = useState(String(product.price));

  function commitPrice() {
    const n = Number(price);
    if (!Number.isFinite(n) || n < 0) return setPrice(String(product.price));
    if (n !== product.price) onUpdate(product, { price: n });
  }

  return (
    <View style={st.prodRow}>
      <ProductThumb emoji={product.emoji} photo={product.photo_url} size={44} />
      <View style={{ flex: 1 }}>
        <Text style={st.prodName}>{product.name}</Text>
        <View style={st.priceRow}>
          <Text style={st.rupee}>₹</Text>
          <TextInput
            value={price}
            onChangeText={setPrice}
            onBlur={commitPrice}
            onSubmitEditing={commitPrice}
            keyboardType="decimal-pad"
            style={st.priceInput}
            accessibilityLabel={`Price of ${product.name}`}
          />
          <Text style={st.muted}>{perUnit(product.unit)}</Text>
        </View>
      </View>
      <View style={{ alignItems: 'center' }}>
        <Switch
          value={product.available}
          onValueChange={(v) => onUpdate(product, { available: v })}
          trackColor={{ true: colors.sage500, false: colors.cream300 }}
          thumbColor={product.available ? colors.forest800 : colors.cream50}
        />
        <Text style={[st.stock, { color: product.available ? colors.forest700 : colors.soil500 }]}>
          {product.available ? 'In stock' : 'Out'}
        </Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingBottom: 14 },
  filterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  muted: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, lineHeight: 18 },
  link: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest700 },
  customer: { gap: 4, backgroundColor: colors.cream100, borderRadius: radius.sm, padding: 12 },
  custName: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest900 },
  note: { fontFamily: fonts.body, fontStyle: 'italic', fontSize: 13, color: colors.soil500 },
  call: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 4, backgroundColor: colors.sage100, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  callText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800 },
  actions: { flexDirection: 'row', gap: 10 },
  prodRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, backgroundColor: colors.cream50, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cream200 },
  prodName: { fontFamily: fonts.displayBold, fontSize: 15, color: colors.forest900 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  rupee: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest800 },
  priceInput: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest800, minWidth: 64, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.cream300, backgroundColor: colors.white },
  stock: { fontFamily: fonts.bodyBold, fontSize: 11, marginTop: 2 },
  settingsTitle: { fontFamily: fonts.displayBold, fontSize: 18, color: colors.forest900 },
});
