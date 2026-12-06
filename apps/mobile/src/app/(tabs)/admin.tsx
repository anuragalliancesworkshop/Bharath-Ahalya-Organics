// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// The Farm tab, for admin accounts only. An admin must first set a password of their own
// (the database switches admin powers on only then). Sections: Orders, Products, Categories, Settings.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { feeLabel } from '@/lib/delivery';
import { actionLabel, displayPhone, friendlyError, nextStatus, perUnit } from '@/lib/format';
import { tenDigitPhone } from '@/lib/phoneAuth';
import { supabase } from '@/lib/supabase';
import { ALL_CATEGORY, type AppSettings, type Category, type DeliveryZone, type Order, type OrderStatus, type Product } from '@/lib/types';
import { useCategories, useProducts, useZones } from '@/lib/useProducts';
import { useSettings } from '@/lib/useSettings';
import { normaliseWhatsApp } from '@/lib/whatsapp';
import { useAuth } from '@/providers/auth';
import { colors, fonts, radius } from '@/theme';

type Tab = 'orders' | 'products' | 'categories' | 'settings';
const TABS: { key: Tab; label: string }[] = [
  { key: 'orders', label: 'Orders' },
  { key: 'products', label: 'Products' },
  { key: 'categories', label: 'Categories' },
  { key: 'settings', label: 'Settings' },
];

type Msg = { tone: 'success' | 'error'; text: string } | null;

/** "12", "12.5" → number; anything else (or below 0) → null. */
function amount(input: string): number | null {
  const n = Number(input.trim());
  return input.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null;
}

export default function Admin() {
  const { isAdminAccount, isAdmin } = useAuth();
  const [tab, setTab] = useState<Tab>('orders');

  if (!isAdminAccount) {
    return (
      <Screen>
        <Empty icon="lock-closed-outline" title="Farm only" text="This section is only for the farm’s admins." />
      </Screen>
    );
  }

  if (!isAdmin) {
    return (
      <Screen>
        <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled">
          <Header subtitle="Farm admin" title="Set your password" />
          <Card style={{ gap: 14, marginHorizontal: 20 }}>
            <PasswordForm
              intro="You’re a farm admin. Before you can manage orders and products, set a password. From now on you’ll sign in with your mobile number and this password."
              button="Set password and continue"
            />
          </Card>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <Header subtitle="Bharath’s corner" title="Farm" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={st.tabs}>
        {TABS.map((t) => (
          <Chip key={t.key} label={t.label} active={tab === t.key} onPress={() => setTab(t.key)} />
        ))}
      </ScrollView>
      {tab === 'orders' ? (
        <OrdersAdmin />
      ) : tab === 'products' ? (
        <ProductsAdmin />
      ) : tab === 'categories' ? (
        <CategoriesAdmin />
      ) : (
        <SettingsAdmin />
      )}
    </Screen>
  );
}

/* ── Password (first-time gate and Settings) ─────────── */

function PasswordForm({ intro, button }: { intro: string; button: string }) {
  const { refreshProfile } = useAuth();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  async function save() {
    setMsg(null);
    if (pw.length < 8) return setMsg({ tone: 'error', text: 'Use at least 8 characters.' });
    if (pw !== pw2) return setMsg({ tone: 'error', text: 'The two passwords don’t match.' });
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) {
      setBusy(false);
      return setMsg({ tone: 'error', text: friendlyError(error.message) });
    }
    await refreshProfile(); // the database has now marked the password as set
    setBusy(false);
    setPw('');
    setPw2('');
    setMsg({ tone: 'success', text: 'Password saved. Sign in with your mobile number and this password from now on.' });
  }

  return (
    <>
      <Text style={st.muted}>{intro}</Text>
      <Field label="New password" value={pw} onChangeText={setPw} secureTextEntry autoComplete="new-password" textContentType="newPassword" placeholder="At least 8 characters" />
      <Field label="Type it again" value={pw2} onChangeText={setPw2} secureTextEntry autoComplete="new-password" textContentType="newPassword" onSubmitEditing={save} />
      {msg ? <Notice tone={msg.tone} text={msg.text} /> : null}
      <Button title={button} onPress={save} loading={busy} />
    </>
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
      contentContainerStyle={st.list}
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
          <OrderCard order={item} showPrices>
            <View style={st.customer}>
              <Text style={st.custName}>{item.delivery_name ?? 'Customer'}</Text>
              {item.address ? <Text style={st.muted}>{item.address}</Text> : null}
              {item.note ? <Text style={st.note}>“{item.note}”</Text> : null}
              {item.phone ? (
                <Pressable style={st.call} onPress={() => Linking.openURL(`tel:${item.phone}`)}>
                  <Ionicons name="call" size={15} color={colors.forest800} />
                  <Text style={st.callText}>{displayPhone(item.phone)}</Text>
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

  // Back from the product editor: show its changes.
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  async function update(p: Product, patch: Partial<Product>) {
    setSaveError(null);
    const { error } = await supabase.from('products').update(patch).eq('id', p.id);
    if (error) setSaveError(friendlyError(error.message));
    await reload();
  }

  return (
    <FlatList
      data={products}
      // The price is in the key so a row starts fresh after its price is saved.
      keyExtractor={(p) => `${p.id}:${p.price}`}
      contentContainerStyle={st.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.forest700} />}
      ListHeaderComponent={
        <View style={{ gap: 10 }}>
          <Button title="Add a product" icon="add-circle-outline" onPress={() => router.push('/edit-product')} />
          <Text style={st.muted}>
            Change a price or switch stock here; customers see it straight away. Tap a product to edit its name, category,
            description and more.
          </Text>
          {error || saveError ? <Notice text={(error ?? saveError)!} /> : null}
        </View>
      }
      ListEmptyComponent={loading ? <ActivityIndicator style={{ marginTop: 48 }} color={colors.forest700} /> : undefined}
      renderItem={({ item }) => <ProductAdminRow product={item} onUpdate={update} />}
    />
  );
}

function ProductAdminRow({ product, onUpdate }: { product: Product; onUpdate: (p: Product, patch: Partial<Product>) => void }) {
  const [price, setPrice] = useState(String(product.price));
  // Submit and blur both fire when you press Enter; save once.
  const saved = useRef(product.price);

  function commitPrice() {
    const n = amount(price);
    if (n === null) return setPrice(String(product.price));
    if (n === saved.current) return;
    saved.current = n;
    onUpdate(product, { price: n });
  }

  const edit = () => router.push({ pathname: '/edit-product', params: { id: String(product.id) } });

  return (
    <View style={st.prodRow}>
      <Pressable onPress={edit} style={st.prodMain} accessibilityRole="button" accessibilityLabel={`Edit ${product.name}`}>
        <ProductThumb emoji={product.emoji} photo={product.photo_url} size={44} />
        <View style={{ flex: 1 }}>
          <Text style={st.prodName}>
            {product.name} <Ionicons name="create-outline" size={14} color={colors.forest600} />
          </Text>
          <Text style={st.muted}>{product.category}</Text>
        </View>
      </Pressable>
      <View style={{ gap: 4, alignItems: 'flex-end' }}>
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
        </View>
        <Text style={st.muted}>{perUnit(product.unit)}</Text>
      </View>
      <View style={{ alignItems: 'center' }}>
        <Switch
          value={product.available}
          onValueChange={(v) => onUpdate(product, { available: v })}
          trackColor={{ true: colors.sage500, false: colors.cream300 }}
          thumbColor={product.available ? colors.forest800 : colors.cream50}
          accessibilityLabel={`${product.name} in stock`}
        />
        <Text style={[st.stock, { color: product.available ? colors.forest700 : colors.soil500 }]}>
          {product.available ? 'In stock' : 'Out'}
        </Text>
      </View>
    </View>
  );
}

/* ── Categories ───────────────────────────────────────── */

function CategoriesAdmin() {
  const { categories, loading, refreshing, error, refresh, reload } = useCategories();
  const { products, reload: reloadProducts } = useProducts();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('');
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  useFocusEffect(
    useCallback(() => {
      reload();
      reloadProducts();
    }, [reload, reloadProducts]),
  );

  /** Problem with a category name, or null if it's fine. */
  function nameProblem(value: string, id: number | null) {
    if (!value) return 'Enter a name.';
    if (value.toLowerCase() === ALL_CATEGORY.toLowerCase()) return '“All” is the shop’s first tile. Choose another name.';
    if (categories.some((c) => c.id !== id && c.name.toLowerCase() === value.toLowerCase())) return 'There’s already a category with that name.';
    return null;
  }

  async function add() {
    setMsg(null);
    const value = name.trim();
    const problem = nameProblem(value, null);
    if (problem) return setMsg({ tone: 'error', text: problem });
    setAdding(true);
    const last = categories.reduce((max, c) => Math.max(max, c.sort_order), 0);
    const { error } = await supabase.from('categories').insert({ name: value, emoji: emoji.trim() || null, sort_order: last + 10 });
    setAdding(false);
    if (error) return setMsg({ tone: 'error', text: friendlyError(error.message) });
    setName('');
    setEmoji('');
    await reload();
    setMsg({ tone: 'success', text: `Added ${value}. Its tile shows in the shop once it has a product.` });
  }

  async function move(index: number, dir: -1 | 1) {
    const order = [...categories];
    const j = index + dir;
    if (j < 0 || j >= order.length) return;
    [order[index], order[j]] = [order[j], order[index]];
    setMsg(null);
    for (const [i, c] of order.entries()) {
      const sort = (i + 1) * 10;
      if (c.sort_order === sort) continue;
      const { error } = await supabase.from('categories').update({ sort_order: sort }).eq('id', c.id);
      if (error) {
        setMsg({ tone: 'error', text: friendlyError(error.message) });
        break;
      }
    }
    await reload();
  }

  async function save(c: Category, patch: { name: string; emoji: string | null }) {
    const { error } = await supabase.from('categories').update(patch).eq('id', c.id);
    if (error) return friendlyError(error.message);
    await Promise.all([reload(), reloadProducts()]); // renaming also renames it on its products
    return null;
  }

  async function remove(c: Category) {
    const { error } = await supabase.from('categories').delete().eq('id', c.id);
    if (error) return friendlyError(error.message);
    await reload();
    return null;
  }

  return (
    <ScrollView
      contentContainerStyle={st.list}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.forest700} />}>
      <Text style={st.muted}>
        These are the tiles on the shop’s home screen, in this order (after “All”). A category with no products is hidden from
        customers.
      </Text>
      {error ? <Notice text={error} /> : null}
      {loading ? <ActivityIndicator style={{ marginTop: 24 }} color={colors.forest700} /> : null}

      {categories.map((c, i) => (
        <CategoryRow
          key={`${c.id}:${c.name}:${c.emoji}`}
          category={c}
          count={products.filter((p) => p.category === c.name).length}
          first={i === 0}
          last={i === categories.length - 1}
          onMove={(dir) => move(i, dir)}
          nameProblem={(value) => nameProblem(value, c.id)}
          onSave={(patch) => save(c, patch)}
          onDelete={() => remove(c)}
        />
      ))}

      <Card style={{ gap: 12 }}>
        <Text style={st.cardTitle}>Add a category</Text>
        <View style={st.inline}>
          <View style={{ width: 86 }}>
            <Field label="Emoji" value={emoji} onChangeText={setEmoji} placeholder="🥭" maxLength={8} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Millets" onSubmitEditing={add} />
          </View>
        </View>
        {msg ? <Notice tone={msg.tone} text={msg.text} /> : null}
        <Button title="Add category" icon="add" onPress={add} loading={adding} />
      </Card>
    </ScrollView>
  );
}

function CategoryRow({
  category,
  count,
  first,
  last,
  onMove,
  nameProblem,
  onSave,
  onDelete,
}: {
  category: Category;
  count: number;
  first: boolean;
  last: boolean;
  onMove: (dir: -1 | 1) => void;
  nameProblem: (value: string) => string | null;
  onSave: (patch: { name: string; emoji: string | null }) => Promise<string | null>;
  onDelete: () => Promise<string | null>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const [emoji, setEmoji] = useState(category.emoji ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    const value = name.trim();
    const problem = nameProblem(value);
    if (problem) return setError(problem);
    setBusy(true);
    const err = await onSave({ name: value, emoji: emoji.trim() || null });
    setBusy(false);
    if (err) setError(err); // on success the row is re-created with the new values
  }

  async function remove() {
    if (!confirmDelete) return setConfirmDelete(true);
    setBusy(true);
    const err = await onDelete();
    setBusy(false);
    if (err) {
      setConfirmDelete(false);
      setError(err);
    }
  }

  return (
    <View style={st.catRow}>
      <View style={st.catHead}>
        <Text style={st.catEmoji}>{category.emoji ?? '🌱'}</Text>
        <View style={{ flex: 1 }}>
          <Text style={st.prodName}>{category.name}</Text>
          <Text style={st.muted}>{count === 1 ? '1 product' : `${count} products`}</Text>
        </View>
        <Pressable onPress={() => onMove(-1)} disabled={first} hitSlop={6} style={[st.iconBtn, first && { opacity: 0.3 }]} accessibilityLabel={`Move ${category.name} up`}>
          <Ionicons name="arrow-up" size={18} color={colors.forest800} />
        </Pressable>
        <Pressable onPress={() => onMove(1)} disabled={last} hitSlop={6} style={[st.iconBtn, last && { opacity: 0.3 }]} accessibilityLabel={`Move ${category.name} down`}>
          <Ionicons name="arrow-down" size={18} color={colors.forest800} />
        </Pressable>
        <Pressable onPress={() => setEditing((v) => !v)} hitSlop={6} style={st.iconBtn} accessibilityLabel={`Edit ${category.name}`}>
          <Ionicons name={editing ? 'close' : 'create-outline'} size={18} color={colors.forest800} />
        </Pressable>
      </View>
      {editing ? (
        <View style={{ gap: 12 }}>
          <View style={st.inline}>
            <View style={{ width: 86 }}>
              <Field label="Emoji" value={emoji} onChangeText={setEmoji} maxLength={8} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Name" value={name} onChangeText={setName} onSubmitEditing={save} />
            </View>
          </View>
          {error ? <Notice text={error} /> : null}
          {confirmDelete ? <Notice text={`Tap Delete again to remove ${category.name}.`} /> : null}
          <View style={st.actions}>
            <Button title="Save" onPress={save} loading={busy && !confirmDelete} style={{ flex: 1, minHeight: 44 }} />
            {count === 0 ? (
              <Button title="Delete" variant="danger" onPress={remove} disabled={busy} style={{ minHeight: 44 }} />
            ) : null}
          </View>
          {count > 0 ? <Text style={st.muted}>To delete this category, first move its products to another one or delete them.</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/* ── Settings ─────────────────────────────────────────── */

function SettingsAdmin() {
  const { settings, loaded, reload } = useSettings();

  return (
    <ScrollView contentContainerStyle={st.list} keyboardShouldPersistTaps="handled">
      {loaded ? <ContactCard settings={settings} onSaved={reload} /> : <ActivityIndicator style={{ marginTop: 24 }} color={colors.forest700} />}
      {loaded ? <DeliveryCard scheduledFee={settings.scheduled_delivery_fee} onSaved={reload} /> : null}
      <AdminsCard />
      <Card style={{ gap: 14 }}>
        <Text style={st.cardTitle}>My password</Text>
        <PasswordForm intro="Change the password you sign in with." button="Change password" />
      </Card>
    </ScrollView>
  );
}

type ContactForm = { whatsapp: string; phone: string; email: string; location: string; instagram: string; harvest: string };

function ContactCard({ settings, onSaved }: { settings: AppSettings; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState<ContactForm>(() => ({
    whatsapp: settings.whatsapp_number ?? '',
    phone: settings.contact_phone ?? '',
    email: settings.contact_email ?? '',
    location: settings.location ?? '',
    instagram: settings.instagram ?? '',
    harvest: settings.harvest_place ?? '',
  }));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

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
        harvest_place: form.harvest.trim() || null,
      })
      .eq('id', 1);
    setSaving(false);
    if (error) return setMsg({ tone: 'error', text: friendlyError(error.message) });
    await onSaved();
    setMsg({ tone: 'success', text: 'Saved. The app uses these straight away; the website shows them after its next deploy.' });
  }

  return (
    <Card style={{ gap: 14 }}>
      <Text style={st.cardTitle}>Contact details</Text>
      <Text style={st.muted}>
        Shown to customers on the website and in the app (privacy page, account deletion). Once you accept an order, the
        customer also gets a “Chat with Bharath on WhatsApp” button for the WhatsApp number, with their order typed out.
      </Text>
      <Field label="WhatsApp number" value={form.whatsapp} onChangeText={set('whatsapp')} placeholder="e.g. 98765 43210" keyboardType="phone-pad" maxLength={16} />
      <Field label="Phone number (for calls)" value={form.phone} onChangeText={set('phone')} placeholder="e.g. 98765 43210" keyboardType="phone-pad" maxLength={18} />
      <Field label="Email" value={form.email} onChangeText={set('email')} placeholder="e.g. farm@gmail.com" keyboardType="email-address" autoCapitalize="none" />
      <Field label="Location" value={form.location} onChangeText={set('location')} placeholder="e.g. Channapatna, Karnataka" />
      <Field label="Instagram" value={form.instagram} onChangeText={set('instagram')} placeholder="e.g. @ahalyaorganics" autoCapitalize="none" />
      <Field
        label="Harvest place"
        value={form.harvest}
        onChangeText={set('harvest')}
        placeholder="e.g. Sogalapalya"
        hint="Shown in each product’s ⓘ info: “Grown and harvested at …”"
      />
      {msg ? <Notice tone={msg.tone} text={msg.text} /> : null}
      <Button title="Save" onPress={save} loading={saving} />
    </Card>
  );
}

function DeliveryCard({ scheduledFee, onSaved }: { scheduledFee: number; onSaved: () => Promise<void> }) {
  const { zones, loading, reload } = useZones();
  const [saved, setSaved] = useState(false);

  if (loading) return <ActivityIndicator color={colors.forest700} />;
  return (
    <DeliveryForm
      // Re-created after each save, so new areas pick up their ids.
      key={JSON.stringify([zones, scheduledFee])}
      zones={zones}
      scheduledFee={scheduledFee}
      saved={saved}
      onSaved={async () => {
        await Promise.all([reload(), onSaved()]);
        setSaved(true);
      }}
    />
  );
}

type ZoneRow = { key: string; id: number | null; name: string; fee: string };

function DeliveryForm({
  zones,
  scheduledFee,
  saved,
  onSaved,
}: {
  zones: DeliveryZone[];
  scheduledFee: number;
  saved: boolean;
  onSaved: () => Promise<void>;
}) {
  const [rows, setRows] = useState<ZoneRow[]>(() => zones.map((z) => ({ key: `z${z.id}`, id: z.id, name: z.name, fee: String(z.fee) })));
  const [scheduled, setScheduled] = useState(String(scheduledFee));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const edit = (key: string, patch: Partial<ZoneRow>) => {
    setTouched(true);
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  async function save() {
    setError(null);
    const clean = rows.map((r) => ({ ...r, name: r.name.trim(), feeN: amount(r.fee) }));
    if (!clean.length) return setError('Keep at least one delivery area.');
    if (clean.some((r) => !r.name)) return setError('Every area needs a name.');
    if (clean.some((r) => r.feeN === null)) return setError('Each fee must be 0 (free) or more.');
    const names = clean.map((r) => r.name.toLowerCase());
    if (new Set(names).size !== names.length) return setError('Two areas have the same name.');
    const schedN = amount(scheduled);
    if (schedN === null) return setError('Enter the fee for a chosen date & time (0 or more).');

    setSaving(true);
    try {
      // One step at a time: removals first, so a re-added name doesn't clash.
      const keep = new Set(clean.map((r) => r.id));
      for (const z of zones) {
        if (keep.has(z.id)) continue;
        const { error } = await supabase.from('delivery_zones').delete().eq('id', z.id);
        if (error) throw error;
      }
      for (const [i, r] of clean.entries()) {
        const row = { name: r.name, fee: r.feeN, sort_order: (i + 1) * 10 };
        const { error } =
          r.id !== null ? await supabase.from('delivery_zones').update(row).eq('id', r.id) : await supabase.from('delivery_zones').insert(row);
        if (error) throw error;
      }
      const { error } = await supabase.from('app_settings').update({ scheduled_delivery_fee: schedN }).eq('id', 1);
      if (error) throw error;
    } catch (e) {
      setSaving(false);
      return setError(friendlyError((e as { message?: string })?.message));
    }
    setSaving(false);
    await onSaved();
  }

  return (
    <Card style={{ gap: 14 }}>
      <Text style={st.cardTitle}>Delivery</Text>
      <Text style={st.muted}>
        Customers pick their area at checkout. Its fee applies to the usual delivery; 0 means free. Areas you remove disappear
        from checkout; past orders keep theirs.
      </Text>
      {rows.map((r) => (
        <View key={r.key} style={[st.inline, { alignItems: 'center' }]}>
          <TextInput
            value={r.name}
            onChangeText={(v) => edit(r.key, { name: v })}
            placeholder="Area name"
            placeholderTextColor="#8f9a8f"
            style={[st.input, { flex: 1 }]}
            accessibilityLabel="Area name"
          />
          <Text style={st.rupee}>₹</Text>
          <TextInput
            value={r.fee}
            onChangeText={(v) => edit(r.key, { fee: v })}
            keyboardType="decimal-pad"
            style={[st.input, { width: 76 }]}
            accessibilityLabel={`Fee for ${r.name || 'this area'}`}
          />
          <Pressable
            onPress={() => {
              setTouched(true);
              setRows((rs) => rs.filter((x) => x.key !== r.key));
            }}
            hitSlop={8}
            style={st.iconBtn}
            accessibilityLabel={`Remove ${r.name || 'this area'}`}>
            <Ionicons name="trash-outline" size={18} color={colors.tomato500} />
          </Pressable>
        </View>
      ))}
      <Pressable
        onPress={() => {
          setTouched(true);
          setRows((rs) => [...rs, { key: `new${rs.length}-${Date.now()}`, id: null, name: '', fee: '0' }]);
        }}
        style={st.addLink}
        accessibilityRole="button">
        <Ionicons name="add-circle-outline" size={18} color={colors.forest700} />
        <Text style={st.link}>Add an area</Text>
      </Pressable>
      <Field
        label="Fee when the customer picks the date & time (₹)"
        value={scheduled}
        onChangeText={(v) => {
          setTouched(true);
          setScheduled(v);
        }}
        keyboardType="decimal-pad"
        hint={`Same in every area. Now: ${feeLabel(scheduledFee)}.`}
      />
      {error ? <Notice text={error} /> : null}
      {saved && !touched && !error ? <Notice tone="success" text="Saved. Checkout uses the new fees straight away." /> : null}
      <Button title="Save delivery fees" onPress={save} loading={saving} />
    </Card>
  );
}

type AdminRow = { id: string; full_name: string; phone: string | null; password_set: boolean };

function AdminsCard() {
  const { profile } = useAuth();
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, phone, password_set')
      .eq('is_admin', true)
      .order('created_at');
    if (error) setMsg({ tone: 'error', text: friendlyError(error.message) });
    else setAdmins((data ?? []) as AdminRow[]);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function add() {
    setMsg(null);
    const ten = tenDigitPhone(phone);
    if (!ten) return setMsg({ tone: 'error', text: 'Enter their 10-digit mobile number.' });
    setBusy(true);
    const { error } = await supabase.rpc('set_admin', { p_phone: ten, p_make: true });
    setBusy(false);
    if (error) return setMsg({ tone: 'error', text: friendlyError(error.message) });
    setPhone('');
    await load();
    setMsg({ tone: 'success', text: `${displayPhone(ten)} is now an admin. Next time they open the app, the Farm tab asks them to set a password.` });
  }

  async function remove(a: AdminRow) {
    if (confirm !== a.id) return setConfirm(a.id);
    setConfirm(null);
    setMsg(null);
    setBusy(true);
    const { error } = await supabase.rpc('set_admin', { p_phone: a.phone, p_make: false });
    setBusy(false);
    if (error) return setMsg({ tone: 'error', text: friendlyError(error.message) });
    await load();
    setMsg({ tone: 'success', text: `Removed. ${a.full_name || displayPhone(a.phone ?? '')} now signs in with their number alone, as a customer.` });
  }

  return (
    <Card style={{ gap: 12 }}>
      <Text style={st.cardTitle}>Admins</Text>
      <Text style={st.muted}>
        Admins see every order and can change products, prices, categories and these settings. They sign in with their mobile
        number and their own password.
      </Text>
      {admins.map((a) => {
        const me = a.id === profile?.id;
        return (
          <View key={a.id} style={st.adminRow}>
            <View style={{ flex: 1 }}>
              <Text style={st.prodName}>
                {a.full_name || 'No name'}
                {me ? ' (you)' : ''}
              </Text>
              <Text style={st.muted}>
                {a.phone ? displayPhone(a.phone) : ''} · {a.password_set ? 'Active' : 'Hasn’t set a password yet'}
              </Text>
            </View>
            {!me ? (
              <Pressable onPress={() => remove(a)} disabled={busy} hitSlop={8} accessibilityRole="button">
                <Text style={st.removeText}>{confirm === a.id ? 'Tap again to remove' : 'Remove'}</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
      <Field
        label="Add an admin"
        value={phone}
        onChangeText={setPhone}
        placeholder="Their mobile number"
        keyboardType="phone-pad"
        maxLength={16}
        hint="They must have signed up in the app with this number first."
      />
      {msg ? <Notice tone={msg.tone} text={msg.text} /> : null}
      <Button title="Make admin" variant="ghost" icon="person-add-outline" onPress={add} loading={busy} />
      <Text style={st.muted}>
        Someone forgot their password? Remove them and add them again. They then sign in with their number alone and set a new
        one.
      </Text>
    </Card>
  );
}

const st = StyleSheet.create({
  page: { paddingBottom: 32, maxWidth: 560, width: '100%', alignSelf: 'center' },
  tabs: { gap: 8, paddingHorizontal: 20, paddingBottom: 14 },
  list: { paddingHorizontal: 20, paddingBottom: 32, gap: 12, flexGrow: 1, maxWidth: 760, width: '100%', alignSelf: 'center' },
  filterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  muted: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, lineHeight: 18 },
  link: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest700 },
  customer: { gap: 4, backgroundColor: colors.cream100, borderRadius: radius.sm, padding: 12 },
  custName: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest900 },
  note: { fontFamily: fonts.body, fontStyle: 'italic', fontSize: 13, color: colors.soil500 },
  call: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 4, backgroundColor: colors.sage100, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  callText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800 },
  actions: { flexDirection: 'row', gap: 10 },
  prodRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: colors.cream50, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cream200 },
  prodMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  prodName: { fontFamily: fonts.displayBold, fontSize: 15, color: colors.forest900 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rupee: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest800 },
  priceInput: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest800, width: 72, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.cream300, backgroundColor: colors.white },
  stock: { fontFamily: fonts.bodyBold, fontSize: 11, marginTop: 2 },
  cardTitle: { fontFamily: fonts.displayBold, fontSize: 18, color: colors.forest900 },
  catRow: { gap: 12, padding: 12, backgroundColor: colors.cream50, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cream200 },
  catHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catEmoji: { fontSize: 26, width: 36, textAlign: 'center' },
  iconBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sage100 },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { fontFamily: fonts.body, fontSize: 15, color: colors.ink, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.cream300, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 10 },
  addLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  adminRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.cream200 },
  removeText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.tomato500 },
});
