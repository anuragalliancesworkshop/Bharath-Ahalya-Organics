// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// The Farm tab, for admin accounts only. An admin must first set a password of their own
// (the database switches admin powers on only then). Sections: Orders, Products, Categories, Users
// (components/farm-users.tsx), Settings.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';

import { UsersAdmin } from '@/components/farm-users';
import { HarvestEditor } from '@/components/harvest-editor';
import { OrderCard } from '@/components/order-card';
import { Button, Card, Chip, DragHandle, Empty, Field, Header, Loading, Notice, ProductThumb, Screen } from '@/components/ui';
import { useDragReorder } from '@/lib/dragReorder';
import { actionLabel, displayPhone, friendlyError, KIND_LABEL, nextStatus, num, perUnit, prevStatus, qtyLabel, statusInfo } from '@/lib/format';
import { nowQty, withActual, withLater } from '@/lib/partial';
import { DEFAULT_MARGIN, isWeighed } from '@/lib/pricing';
import { minNote } from '@/lib/quantity';
import { tenDigitPhone } from '@/lib/phoneAuth';
import { liveTopic, supabase } from '@/lib/supabase';
import {
  ALL_CATEGORY,
  PRODUCT_FIELDS,
  type AppSettings,
  type Category,
  type DeliveryZone,
  type Order,
  type OrderStatus,
  type Product,
  type Unit,
} from '@/lib/types';
import { useCategories, useProducts, useZones } from '@/lib/useProducts';
import { useSettings } from '@/lib/useSettings';
import { normaliseWhatsApp, openCustomerUpdate } from '@/lib/whatsapp';
import { useAuth } from '@/providers/auth';
import { colors, fonts, radius, themed } from '@/theme';

type Tab = 'orders' | 'delivery' | 'products' | 'categories' | 'users' | 'settings';
const TABS: { key: Tab; label: string }[] = [
  { key: 'orders', label: 'Orders' },
  { key: 'delivery', label: 'Delivery' },
  { key: 'products', label: 'Products' },
  { key: 'categories', label: 'Categories' },
  { key: 'users', label: 'Users' },
  { key: 'settings', label: 'Settings' },
];

type Msg = { tone: 'success' | 'error'; text: string } | null;

/** "12", "12.5" → number; anything else (or below 0) → null. */
function amount(input: string): number | null {
  const n = Number(input.trim());
  return input.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null;
}

export default function Admin() {
  const { profile, isAdminAccount, isAdmin } = useAuth();
  const [tab, setTab] = useState<Tab>('orders');

  if (!profile) {
    return (
      <Screen>
        <Loading label="Loading…" />
      </Screen>
    );
  }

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
      {/* Same centred column as the sections below, so heading, buttons and cards line up on a laptop. */}
      <View style={st.top}>
        <Header subtitle="Bharath’s corner" title="Farm" />
        {/* Never let the section buttons shrink: on the web a long section below would squeeze them and overlap them. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.tabBar} contentContainerStyle={st.tabs}>
          {TABS.map((t) => (
            <Chip key={t.key} label={t.label} active={tab === t.key} onPress={() => setTab(t.key)} />
          ))}
        </ScrollView>
      </View>
      {tab === 'orders' ? (
        <OrdersAdmin />
      ) : tab === 'delivery' ? (
        <DeliveryAdmin />
      ) : tab === 'products' ? (
        <ProductsAdmin />
      ) : tab === 'categories' ? (
        <CategoriesAdmin />
      ) : tab === 'users' ? (
        <UsersSection />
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
    if (busy) return;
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
      <Button title={busy ? 'Saving password…' : button} onPress={save} loading={busy} />
    </>
  );
}

/* ── Orders ───────────────────────────────────────────── */

type OrderFilter = 'open' | 'all' | Extract<OrderStatus, 'placed' | 'confirmed' | 'harvesting' | 'out_for_delivery' | 'delivered'>;

const ORDER_FILTERS: { key: OrderFilter; label: string }[] = [
  { key: 'open', label: 'Open' },
  { key: 'placed', label: 'Pending' },
  { key: 'confirmed', label: 'Accepted' },
  { key: 'harvesting', label: 'Harvesting' },
  { key: 'out_for_delivery', label: 'Out for delivery' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'all', label: 'All' },
];

const FILTER_DESC: Record<OrderFilter, string> = {
  open: 'Open orders (not delivered or cancelled)',
  placed: 'Pending to accept',
  confirmed: 'Accepted orders',
  harvesting: 'Currently harvesting',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered orders',
  all: 'All orders',
};

function OrdersAdmin() {
  const scrollArea = useScrollArea();
  const { settings } = useSettings();
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<OrderFilter>('open');
  const [showFilters, setShowFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [fetching, setFetching] = useState(false);
  // Closing a partly delivered order without the rest takes two taps.
  const [confirmClose, setConfirmClose] = useState<number | null>(null);

  // Delivered orders stay on the OPEN list, for every admin, until any admin taps "Completed"
  // (orders.completed_at): so there's time to notify the customer first, and so one admin's phone
  // marking it complete is seen by every other admin's phone too (owner's report, 2026-12-08: it
  // used to be kept per-phone, so a second admin never saw it was delivered at all).
  const load = useCallback(async () => {
    setFetching(true);
    let q = supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(100);
    if (filter === 'open') q = q.neq('status', 'cancelled').or('status.neq.delivered,completed_at.is.null');
    else if (filter !== 'all') q = q.eq('status', filter);
    const { data, error } = await q;
    setFetching(false);
    if (error) setError(friendlyError(error.message));
    else {
      setError(null);
      setOrders((data ?? []) as Order[]);
    }
  }, [filter]);

  useFocusEffect(
    useCallback(() => {
      load().finally(() => setLoading(false));
    }, [load]),
  );

  // Live updates: new orders appear without refreshing.
  useEffect(() => {
    const channel = supabase
      .channel(liveTopic('farm-orders'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        load();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  // One request: the saved order comes back and replaces the old one in the list.
  async function save(order: Order, patch: Partial<Order>) {
    setBusyId(order.id);
    setError(null);
    const { data, error } = await supabase.from('orders').update(patch).eq('id', order.id).select('*').single();
    setBusyId(null);
    if (error) return setError(friendlyError(error.message));
    const saved = data as Order;
    // Cancelled leaves the open list at once; so does a delivered order once it's completed
    // (completed_at set) — on every admin's phone, via the realtime reload, not just this one.
    const gone = filter === 'open' && (saved.status === 'cancelled' || (saved.status === 'delivered' && !!saved.completed_at));
    setOrders((os) => (gone ? os.filter((o) => o.id !== saved.id) : os.map((o) => (o.id === saved.id ? saved : o))));
  }
  const setStatus = (order: Order, status: OrderStatus) => {
    setConfirmClose(null);
    return save(order, { status });
  };
  const complete = (order: Order) => save(order, { completed_at: new Date().toISOString() });
  // Partial delivery: keep `later` of one item back for another day (the database checks it).
  const keepForLater = (order: Order, index: number, later: number) => save(order, { items: withLater(order.items, index, later) });
  // Actual weight: Bharath types the real weighed amount while harvesting.
  const setActual = (order: Order, index: number, actual: number | null) => save(order, { items: withActual(order.items, index, actual) });

  return (
    <FlatList
      data={orders}
      keyExtractor={(o) => String(o.id)}
      style={scrollArea}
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
            <Text style={[st.muted, { flex: 1 }]}>{FILTER_DESC[filter]}</Text>
            {fetching && !loading && !refreshing ? <ActivityIndicator size="small" color={colors.forest700} /> : null}
            <Pressable onPress={() => setShowFilters((v) => !v)} hitSlop={8} disabled={fetching}>
              <Text style={st.link}>Filters</Text>
            </Pressable>
          </View>
          {showFilters ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={st.chips}>
                {ORDER_FILTERS.map((f) => (
                  <Chip key={f.key} label={f.label} active={filter === f.key} onPress={() => setFilter(f.key)} />
                ))}
              </View>
            </ScrollView>
          ) : null}
          {error ? <Notice text={error} /> : null}
        </View>
      }
      ListEmptyComponent={
        loading || fetching ? (
          <Loading label="Loading orders…" />
        ) : (
          <Empty
            icon="sunny-outline"
            title="All caught up"
            text={filter === 'open' ? 'No open orders right now. Pull down to refresh.' : 'No orders here. Pull down to refresh.'}
          />
        )
      }
      renderItem={({ item }) => {
        const next = nextStatus(item.status);
        const prev = prevStatus(item.status);
        const closed = item.status === 'delivered' || item.status === 'cancelled';
        const partly = item.status === 'partly_delivered';
        const nextTitle = partly ? 'Harvest the rest' : next ? actionLabel(next) : '';
        return (
          <OrderCard
            order={item}
            showPrices
            editor={
              item.status === 'harvesting' ? (
                <HarvestEditor
                  order={item}
                  busy={busyId === item.id}
                  onKeep={(i, later) => keepForLater(item, i, later)}
                  onActual={(i, actual) => setActual(item, i, actual)}
                />
              ) : undefined
            }>
            <View style={st.customer}>
              <Text style={st.custName}>{item.delivery_name ?? 'Customer'}</Text>
              {item.address || item.pincode ? (
                <Text style={st.muted}>{[item.address, item.pincode ? `PIN ${item.pincode}` : null].filter(Boolean).join(' · ')}</Text>
              ) : null}
              {item.note ? <Text style={st.note}>"{item.note}"</Text> : null}
              <View style={st.contactRow}>
                {item.phone ? (
                  <Pressable style={st.call} onPress={() => Linking.openURL(`tel:${item.phone}`)}>
                    <Ionicons name="call" size={15} color={colors.forest800} />
                    <Text style={st.callText}>{displayPhone(item.phone)}</Text>
                  </Pressable>
                ) : null}
                {/* The customer's own Google Maps link (Account), copied onto the order */}
                {item.location_url ? (
                  <Pressable
                    style={st.call}
                    onPress={() => Linking.openURL(item.location_url!)}
                    accessibilityRole="link"
                    accessibilityLabel={`${item.delivery_name ?? 'Customer'}'s home in Google Maps`}>
                    <Ionicons name="location" size={15} color={colors.forest800} />
                    <Text style={st.callText}>Map</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
            {partly && confirmClose === item.id ? (
              <Notice tone="info" text={'Close without the rest? What\'s still to come will show as not delivered. Tap "Yes, close".'} />
            ) : null}
            {(!closed || prev) ? (
              <View style={{ gap: 8 }}>
                {!closed ? (
                  <View style={st.actions}>
                    {next ? (
                      <Button
                        title={nextTitle}
                        variant={item.status === 'placed' ? 'sun' : 'primary'}
                        icon={item.status === 'placed' ? 'checkmark-circle' : undefined}
                        onPress={() => setStatus(item, next)}
                        loading={busyId === item.id}
                        style={{ flex: 1, minHeight: 44 }}
                      />
                    ) : null}
                    {/* WhatsApp: notify the customer about this status change */}
                    {next && item.phone ? (
                      <Pressable
                        style={st.waBtn}
                        onPress={() => openCustomerUpdate(item, item.status, settings.upi_id)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="Notify customer on WhatsApp">
                        <Ionicons name="logo-whatsapp" size={22} color={colors.forest800} />
                      </Pressable>
                    ) : null}
                    {partly ? (
                      // Part of it reached the customer, so it isn't cancelled: it's closed without the rest.
                      <Button
                        title={confirmClose === item.id ? 'Yes, close' : 'Close'}
                        variant="danger"
                        onPress={() => (confirmClose === item.id ? setStatus(item, 'delivered') : setConfirmClose(item.id))}
                        disabled={busyId === item.id}
                        style={{ minHeight: 44 }}
                      />
                    ) : (
                      <Button
                        title="Cancel"
                        variant="danger"
                        onPress={() => setStatus(item, 'cancelled')}
                        disabled={busyId === item.id}
                        style={{ minHeight: 44 }}
                      />
                    )}
                  </View>
                ) : null}
                {/* Delivered: tell the customer on WhatsApp, then "Completed" takes it off the open list */}
                {item.status === 'delivered' ? (
                  <View style={st.actions}>
                    {filter === 'open' ? (
                      <Button
                        title="Completed"
                        icon="checkmark-done"
                        onPress={() => complete(item)}
                        loading={busyId === item.id}
                        disabled={busyId === item.id}
                        style={{ flex: 1, minHeight: 44 }}
                      />
                    ) : null}
                    {item.phone ? (
                      <Pressable
                        style={st.waBtn}
                        onPress={() => openCustomerUpdate(item, item.status, settings.upi_id)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="Notify customer on WhatsApp">
                        <Ionicons name="logo-whatsapp" size={22} color={colors.forest800} />
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
                {/* Undo: move back to the previous state if Bharath tapped the wrong button */}
                {prev ? (
                  <Pressable
                    style={st.revertRow}
                    onPress={() => setStatus(item, prev)}
                    disabled={busyId === item.id}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Undo – move back to ${statusInfo[prev].label}`}>
                    <Ionicons name="arrow-undo-outline" size={14} color={colors.inkSoft} />
                    <Text style={[st.revertText, busyId === item.id && { opacity: 0.4 }]}>
                      Undo – back to "{statusInfo[prev].label}"
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </OrderCard>
        );
      }}
    />
  );
}

/* ── Delivery ─────────────────────────────────────────── */

function DeliveryAdmin() {
  const scrollArea = useScrollArea();
  const { zones } = useZones();
  const { settings } = useSettings();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zone, setZone] = useState<string | null>(null);

  // Harvesting orders too, so the Summary can show either (owner's request, 2026-12-08): the zone
  // list and its chips are still out-for-delivery only (`delivering` below).
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('orders').select('*').in('status', ['harvesting', 'out_for_delivery']).order('created_at', { ascending: true });
    if (error) setError(friendlyError(error.message));
    else { setError(null); setOrders((data ?? []) as Order[]); }
  }, []);

  useFocusEffect(useCallback(() => { load().finally(() => setLoading(false)); }, [load]));

  useEffect(() => {
    const channel = supabase
      .channel(liveTopic('farm-delivery'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, load)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load]);

  const sortedZones = [...zones].sort((a, b) => a.sort_order - b.sort_order);
  const isSummary = zone === '__summary__';
  const delivering = orders.filter((o) => o.status === 'out_for_delivery');
  const filtered = isSummary ? [] : (zone ? delivering.filter((o) => o.delivery_zone === zone) : delivering);

  return (
    <FlatList
      data={filtered}
      keyExtractor={(o) => String(o.id)}
      style={scrollArea}
      contentContainerStyle={st.list}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }}
          tintColor={colors.forest700}
        />
      }
      ListHeaderComponent={
        <View style={{ gap: 10 }}>
          <Text style={st.muted}>
            {loading ? '' : delivering.length === 0 ? 'No out-for-delivery orders.' : `${delivering.length} order${delivering.length !== 1 ? 's' : ''} out for delivery`}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={st.chips}>
              <Chip label="All" active={!zone} onPress={() => setZone(null)} />
              {sortedZones
                .filter((z) => delivering.some((o) => o.delivery_zone === z.name))
                .map((z) => {
                  const count = delivering.filter((o) => o.delivery_zone === z.name).length;
                  return <Chip key={z.id} label={`${z.name} (${count})`} active={zone === z.name} onPress={() => setZone(z.name)} />;
                })}
              <Chip label="Summary" active={isSummary} onPress={() => setZone(isSummary ? null : '__summary__')} />
            </View>
          </ScrollView>
          {isSummary ? <DeliverySummary orders={orders} /> : null}
          {error ? <Notice text={error} /> : null}
        </View>
      }
      ListEmptyComponent={
        isSummary ? undefined : loading ? <Loading label="Loading…" /> : <Empty icon="bicycle-outline" title="No deliveries" text="No orders out for delivery right now." />
      }
      renderItem={({ item }) => (
        <OrderCard order={item} showPrices>
          <View style={st.customer}>
            <Text style={st.custName}>{item.delivery_name ?? 'Customer'}</Text>
            {item.address || item.pincode ? (
              <Text style={st.muted}>{[item.address, item.pincode ? `PIN ${item.pincode}` : null].filter(Boolean).join(' · ')}</Text>
            ) : null}
            {item.note ? <Text style={st.note}>"{item.note}"</Text> : null}
            <View style={st.contactRow}>
              {item.phone ? (
                <Pressable style={st.call} onPress={() => Linking.openURL(`tel:${item.phone}`)}>
                  <Ionicons name="call" size={15} color={colors.forest800} />
                  <Text style={st.callText}>{displayPhone(item.phone)}</Text>
                </Pressable>
              ) : null}
              {item.phone ? (
                <Pressable style={st.call} onPress={() => openCustomerUpdate(item, item.status, settings.upi_id)} accessibilityRole="button" accessibilityLabel="Notify customer on WhatsApp">
                  <Ionicons name="logo-whatsapp" size={15} color={colors.forest800} />
                  <Text style={st.callText}>WhatsApp</Text>
                </Pressable>
              ) : null}
              {item.location_url ? (
                <Pressable style={st.call} onPress={() => Linking.openURL(item.location_url!)} accessibilityRole="link" accessibilityLabel={`${item.delivery_name ?? 'Customer'}'s home in Google Maps`}>
                  <Ionicons name="location" size={15} color={colors.forest800} />
                  <Text style={st.callText}>Map</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </OrderCard>
      )}
    />
  );
}

/* ── Delivery summary ─────────────────────────────────── */

// Harvesting (default) or out for delivery (owner's request, 2026-12-08): what's left to harvest,
// or what's going out, combined across every order in that stage. `orders` holds both.
const SUMMARY_FILTERS: { key: 'harvesting' | 'out_for_delivery'; label: string }[] = [
  { key: 'harvesting', label: 'Harvesting' },
  { key: 'out_for_delivery', label: 'Out for delivery' },
];

function DeliverySummary({ orders }: { orders: Order[] }) {
  const [status, setStatus] = useState<'harvesting' | 'out_for_delivery'>('harvesting');
  const [showFilter, setShowFilter] = useState(false);
  const scoped = orders.filter((o) => o.status === status);

  type TotalRow = { name: string; unit: Unit; emoji: string | null; total: number };
  const totals = new Map<string, TotalRow>();
  for (const order of scoped) {
    for (const it of order.items) {
      // What's going in this delivery: its weight once typed, for produce sold by weight.
      const now = nowQty(it);
      if (now <= 0) continue;
      const qty = it.actual != null && isWeighed(it) ? Number(it.actual) : now;
      const key = `${it.name}__${it.unit}`;
      const existing = totals.get(key);
      if (existing) existing.total += qty;
      else totals.set(key, { name: it.name, unit: it.unit, emoji: it.emoji ?? null, total: qty });
    }
  }
  const rows = [...totals.values()].sort((a, b) => a.name.localeCompare(b.name));
  const title = status === 'harvesting' ? 'to harvest' : 'out for delivery';

  return (
    <View style={st.summaryCard}>
      <View style={st.filterRow}>
        <Text style={[st.summaryTitle, { flex: 1, marginBottom: 0 }]}>
          {scoped.length} order{scoped.length !== 1 ? 's' : ''} {title}
        </Text>
        <Pressable onPress={() => setShowFilter((v) => !v)} hitSlop={8}>
          <Text style={st.link}>Filter</Text>
        </Pressable>
      </View>
      {showFilter ? (
        <View style={st.chips}>
          {SUMMARY_FILTERS.map((f) => (
            <Chip key={f.key} label={f.label} active={status === f.key} onPress={() => setStatus(f.key)} />
          ))}
        </View>
      ) : null}
      {rows.map((row, i) => (
        <View key={i} style={st.summaryRow}>
          <Text style={st.summaryName}>{row.emoji ?? '🌱'} {row.name}</Text>
          <Text style={st.summaryQty}>{qtyLabel(row.total, row.unit)}</Text>
        </View>
      ))}
      {rows.length === 0 ? <Text style={st.muted}>No items to summarise.</Text> : null}
    </View>
  );
}

/* ── Products ─────────────────────────────────────────── */

function ProductsAdmin() {
  const scrollArea = useScrollArea();
  const { products, loading, refreshing, error, refresh, reload, replace } = useProducts();
  const [saveError, setSaveError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [moving, setMoving] = useState(false);
  const firstFocus = useRef(true);

  // Back from the product editor: show its changes (the first load is already under way).
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      setSyncing(true);
      reload().finally(() => setSyncing(false));
    }, [reload]),
  );

  /** Saves a change in one request (the saved row comes back). Resolves false if it failed. */
  async function update(p: Product, patch: Partial<Product>) {
    setSaveError(null);
    const { data, error } = await supabase.from('products').update(patch).eq('id', p.id).select(PRODUCT_FIELDS).single();
    if (error) {
      setSaveError(friendlyError(error.message));
      return false;
    }
    replace(data as Product);
    return true;
  }

  // One flat, freely reorderable list, with no tie to category at all (owner's rule, 2026-12-11: the
  // shop's category tiles "should not be linked to the product making up and down" — a green can sit
  // above a vegetable in "Everything we have" if that's wanted). Each category page still shows only
  // its own products, in whatever order they land in here (both read the same `products.sort_order`).
  // Two ways to reorder: the arrows (still there, fine for a few items), and press-and-hold-then-drag
  // on the handle (owner's rule, same day: with "hundreds of products" the arrows alone don't scale).
  async function saveOrder(ordered: Product[]) {
    setMoving(true);
    const results = await Promise.all(
      ordered
        .map((p, i) => ({ p, sort: (i + 1) * 10 }))
        .filter(({ p, sort }) => p.sort_order !== sort)
        .map(({ p, sort }) => supabase.from('products').update({ sort_order: sort }).eq('id', p.id)),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) setSaveError(friendlyError(failed.error.message));
    await reload();
    setMoving(false);
  }

  function move(index: number, dir: -1 | 1) {
    const order = [...products];
    const j = index + dir;
    if (j < 0 || j >= order.length) return;
    [order[index], order[j]] = [order[j], order[index]];
    saveOrder(order);
  }

  const drag = useDragReorder(products, (p) => p.id, saveOrder);

  return (
    <FlatList
      data={drag.order}
      // Price, stock and shown are in the key, so a row starts fresh once a change is saved.
      keyExtractor={(p) => `${p.id}:${p.price}:${p.available}:${p.shown}`}
      style={scrollArea}
      scrollEnabled={!drag.dragging}
      contentContainerStyle={st.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.forest700} />}
      ListHeaderComponent={
        <View style={{ gap: 10 }}>
          <Button title="Add a product" icon="add-circle-outline" onPress={() => router.push('/edit-product')} />
          <Text style={st.muted}>
            Change a price, switch stock, or hide something out of season; customers see it straight away. The arrows move a
            product up or down in this list, or press and hold the ⠿ handle and drag it where it should go — the order in
            "Everything we have" and within its own category, with no tie to the category tiles above. Tap a product to edit
            its name, category, its three ⓘ points and more.
          </Text>
          {syncing && !refreshing ? <Loading inline label="Updating the list…" /> : null}
          {moving ? <Loading inline label="Saving the new order…" /> : null}
          {error || saveError ? <Notice text={(error ?? saveError)!} /> : null}
        </View>
      }
      ListEmptyComponent={loading ? <Loading label="Loading products…" /> : undefined}
      renderItem={({ item, index }) => {
        const d = drag.handlers(item);
        return (
          <Animated.View style={d.isActive ? { transform: [{ translateY: d.translateY }], zIndex: 10, elevation: 6 } : undefined}>
            <ProductAdminRow
              product={item}
              onUpdate={update}
              first={index === 0 || drag.dragging}
              last={index === drag.order.length - 1 || drag.dragging}
              onMove={(dir) => move(index, dir)}
              dragHandlers={d.panHandlers}
              dragActive={d.isActive}
              onMeasure={index === 0 ? drag.measureRowHeight : undefined}
            />
          </Animated.View>
        );
      }}
    />
  );
}

function ProductAdminRow({
  product,
  onUpdate,
  first,
  last,
  onMove,
  dragHandlers,
  dragActive,
  onMeasure,
}: {
  product: Product;
  onUpdate: (p: Product, patch: Partial<Product>) => Promise<boolean>;
  first: boolean;
  last: boolean;
  onMove: (dir: -1 | 1) => void;
  dragHandlers: Record<string, unknown>;
  dragActive: boolean;
  onMeasure?: (height: number) => void;
}) {
  const [price, setPrice] = useState(String(product.price));
  // The switches move at once; the server catches up (it's slow from India).
  const [available, setAvailable] = useState(product.available);
  const [shown, setShown] = useState(product.shown);
  const [busy, setBusy] = useState(false);
  // Submit and blur both fire when you press Enter; save once.
  const saved = useRef(product.price);

  async function save(patch: Partial<Product>, undo: () => void) {
    setBusy(true);
    const ok = await onUpdate(product, patch);
    setBusy(false); // on success the row is re-created with the saved values
    if (!ok) undo();
  }

  function commitPrice() {
    const n = amount(price);
    if (n === null) return setPrice(String(product.price));
    if (n === saved.current) return;
    saved.current = n;
    save({ price: n }, () => {
      saved.current = product.price;
      setPrice(String(product.price));
    });
  }

  function toggle(v: boolean) {
    setAvailable(v);
    save({ available: v }, () => setAvailable(product.available));
  }

  function toggleShown(v: boolean) {
    setShown(v);
    save({ shown: v }, () => setShown(product.shown));
  }

  const edit = () => router.push({ pathname: '/edit-product', params: { id: String(product.id) } });

  // Three lines, so nothing is squeezed on a narrow phone: photo and name (tap to edit) on top, then
  // price and stock switch across the full width, then whether it's shown in the shop.
  return (
    <View
      style={[st.prodRow, !shown && st.prodHidden, dragActive && st.rowLifted]}
      onLayout={onMeasure ? (e) => onMeasure(e.nativeEvent.layout.height) : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={edit} style={[st.prodMain, { flex: 1 }]} accessibilityRole="button" accessibilityLabel={`Edit ${product.name}`}>
          <ProductThumb emoji={product.emoji} photo={product.photo_url} size={44} />
          <View style={st.prodBody}>
            <Text style={st.prodName}>
              {product.name}
              {'  '}
              <Ionicons name="create-outline" size={15} color={colors.forest600} />
            </Text>
            <Text style={st.muted}>
              {product.category}
              {product.kind ? `  ·  ${KIND_LABEL[product.kind]}` : null}
              {minNote(product) ? `  ·  ${minNote(product)}` : null}
              {shown ? null : <Text style={st.hiddenTag}>{'  ·  '}Hidden from the shop</Text>}
            </Text>
          </View>
        </Pressable>
        <Pressable onPress={() => onMove(-1)} disabled={first} hitSlop={6} style={[st.iconBtn, first && { opacity: 0.3 }]} accessibilityLabel={`Move ${product.name} up`}>
          <Ionicons name="arrow-up" size={18} color={colors.forest800} />
        </Pressable>
        <Pressable onPress={() => onMove(1)} disabled={last} hitSlop={6} style={[st.iconBtn, last && { opacity: 0.3 }]} accessibilityLabel={`Move ${product.name} down`}>
          <Ionicons name="arrow-down" size={18} color={colors.forest800} />
        </Pressable>
        <DragHandle panHandlers={dragHandlers} active={dragActive} label={product.name} />
      </View>
      <View style={st.prodControls}>
        <View style={st.priceRow}>
          <Text style={st.rupee}>₹</Text>
          <TextInput
            value={price}
            onChangeText={setPrice}
            onBlur={commitPrice}
            onSubmitEditing={commitPrice}
            keyboardType="decimal-pad"
            style={st.priceInput}
            editable={!busy}
            accessibilityLabel={`Price of ${product.name}`}
          />
          <Text style={st.muted}>{perUnit(product.unit)}</Text>
        </View>
        <View style={st.stockRow}>
          {busy ? (
            <View style={st.savingRow}>
              <ActivityIndicator size="small" color={colors.forest700} />
              <Text style={st.stock}>Saving…</Text>
            </View>
          ) : (
            <Text style={[st.stock, { color: available ? colors.forest700 : colors.soil500 }]}>{available ? 'In stock' : 'Out'}</Text>
          )}
          <Switch
            value={available}
            onValueChange={toggle}
            disabled={busy}
            trackColor={{ true: colors.sage500, false: colors.cream300 }}
            thumbColor={available ? colors.forest800 : colors.cream50}
            accessibilityLabel={`${product.name} in stock`}
          />
        </View>
      </View>
      {/* Off: hidden from customers and the website (out of season), until it's switched on again */}
      <View style={st.shownRow}>
        <Ionicons name={shown ? 'eye-outline' : 'eye-off-outline'} size={16} color={shown ? colors.forest700 : colors.soil500} />
        <Text style={[st.stock, st.shownLabel, { color: shown ? colors.forest700 : colors.soil500 }]}>
          {shown ? 'Shown in the shop' : 'Hidden from the shop'}
        </Text>
        <Switch
          value={shown}
          onValueChange={toggleShown}
          disabled={busy}
          trackColor={{ true: colors.sage500, false: colors.cream300 }}
          thumbColor={shown ? colors.forest800 : colors.cream50}
          accessibilityLabel={`${product.name} shown in the shop`}
        />
      </View>
    </View>
  );
}

/* ── Categories ───────────────────────────────────────── */

function CategoriesAdmin() {
  const scrollArea = useScrollArea();
  const { categories, loading, refreshing, error, refresh, reload } = useCategories();
  const { products, loading: productsLoading, reload: reloadProducts } = useProducts();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('');
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState(false);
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
    if (value.toLowerCase() === ALL_CATEGORY.toLowerCase()) return '"All" is the shop’s first tile. Choose another name.';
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
    if (error) {
      setAdding(false);
      return setMsg({ tone: 'error', text: friendlyError(error.message) });
    }
    await reload(); // keep the button spinning until the new category is in the list
    setAdding(false);
    setName('');
    setEmoji('');
    setMsg({ tone: 'success', text: `Added ${value}. Its tile shows in the shop once it has a product.` });
  }

  // All changed positions at once (one wait, not one per category).
  async function saveOrder(order: Category[]) {
    setMsg(null);
    setMoving(true);
    const results = await Promise.all(
      order
        .map((c, i) => ({ c, sort: (i + 1) * 10 }))
        .filter(({ c, sort }) => c.sort_order !== sort)
        .map(({ c, sort }) => supabase.from('categories').update({ sort_order: sort }).eq('id', c.id)),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) setMsg({ tone: 'error', text: friendlyError(failed.error.message) });
    await reload();
    setMoving(false);
  }

  function move(index: number, dir: -1 | 1) {
    const order = [...categories];
    const j = index + dir;
    if (j < 0 || j >= order.length) return;
    [order[index], order[j]] = [order[j], order[index]];
    saveOrder(order);
  }

  const drag = useDragReorder(categories, (c) => c.id, saveOrder);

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
      style={scrollArea}
      contentContainerStyle={st.list}
      keyboardShouldPersistTaps="handled"
      scrollEnabled={!drag.dragging}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.forest700} />}>
      <Text style={st.muted}>
        These are the tiles on the shop’s home screen, in this order (after "All"). Drag the ⠿ handle, or use the arrows, to
        reorder them. A category with no products is hidden from customers.
      </Text>
      {error ? <Notice text={error} /> : null}
      {loading ? <Loading label="Loading categories…" /> : null}
      {moving ? <Loading inline label="Saving the new order…" /> : null}

      {drag.order.map((c, i) => {
        const d = drag.handlers(c);
        return (
          <Animated.View key={`${c.id}:${c.name}:${c.emoji}`} style={d.isActive ? { transform: [{ translateY: d.translateY }], zIndex: 10, elevation: 6 } : undefined}>
            <CategoryRow
              category={c}
              count={productsLoading ? null : products.filter((p) => p.category === c.name).length}
              first={i === 0 || drag.dragging}
              last={i === drag.order.length - 1 || drag.dragging}
              onMove={(dir) => move(i, dir)}
              nameProblem={(value) => nameProblem(value, c.id)}
              onSave={(patch) => save(c, patch)}
              onDelete={() => remove(c)}
              dragHandlers={d.panHandlers}
              dragActive={d.isActive}
              onMeasure={i === 0 ? drag.measureRowHeight : undefined}
            />
          </Animated.View>
        );
      })}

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
        <Button title={adding ? 'Adding…' : 'Add category'} icon="add" onPress={add} loading={adding} />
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
  dragHandlers,
  dragActive,
  onMeasure,
}: {
  category: Category;
  /** null while the products are still loading */
  count: number | null;
  first: boolean;
  last: boolean;
  onMove: (dir: -1 | 1) => void;
  nameProblem: (value: string) => string | null;
  onSave: (patch: { name: string; emoji: string | null }) => Promise<string | null>;
  onDelete: () => Promise<string | null>;
  dragHandlers: Record<string, unknown>;
  dragActive: boolean;
  onMeasure?: (height: number) => void;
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
    <View style={[st.catRow, dragActive && st.rowLifted]} onLayout={onMeasure ? (e) => onMeasure(e.nativeEvent.layout.height) : undefined}>
      <View style={st.catHead}>
        <Text style={st.catEmoji}>{category.emoji ?? '🌱'}</Text>
        <View style={{ flex: 1 }}>
          <Text style={st.prodName}>{category.name}</Text>
          <Text style={st.muted}>{count === null ? 'Counting products…' : count === 1 ? '1 product' : `${count} products`}</Text>
        </View>
        <Pressable onPress={() => onMove(-1)} disabled={first} hitSlop={6} style={[st.iconBtn, first && { opacity: 0.3 }]} accessibilityLabel={`Move ${category.name} up`}>
          <Ionicons name="arrow-up" size={18} color={colors.forest800} />
        </Pressable>
        <Pressable onPress={() => onMove(1)} disabled={last} hitSlop={6} style={[st.iconBtn, last && { opacity: 0.3 }]} accessibilityLabel={`Move ${category.name} down`}>
          <Ionicons name="arrow-down" size={18} color={colors.forest800} />
        </Pressable>
        <DragHandle panHandlers={dragHandlers} active={dragActive} label={category.name} />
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
            <Button
              title={busy && !confirmDelete ? 'Saving…' : 'Save'}
              onPress={save}
              loading={busy && !confirmDelete}
              disabled={busy}
              style={{ flex: 1, minHeight: 44 }}
            />
            {count === 0 ? (
              <Button
                title={busy && confirmDelete ? 'Deleting…' : 'Delete'}
                variant="danger"
                onPress={remove}
                loading={busy && confirmDelete}
                disabled={busy}
                style={{ minHeight: 44 }}
              />
            ) : null}
          </View>
          {count !== null && count > 0 ? (
            <Text style={st.muted}>To delete this category, first move its products to another one or delete them.</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/* ── Users (components/farm-users.tsx) ────────────────── */

function UsersSection() {
  return <UsersAdmin scrollStyle={useScrollArea()} />;
}

/* ── Settings ─────────────────────────────────────────── */

function SettingsAdmin() {
  const scrollArea = useScrollArea();
  const { settings, loaded, reload } = useSettings();

  return (
    <ScrollView style={scrollArea} contentContainerStyle={st.list} keyboardShouldPersistTaps="handled">
      {loaded ? <ContactCard settings={settings} onSaved={reload} /> : <Loading label="Loading settings…" />}
      {loaded ? <DeliveryCard /> : null}
      {/* Once the database has the setting (2026-12-08) */}
      {loaded && settings.weigh_margin !== undefined ? <WeighCard margin={settings.weigh_margin} onSaved={reload} /> : null}
      <AdminsCard />
      <Card style={{ gap: 14 }}>
        <Text style={st.cardTitle}>My password</Text>
        <PasswordForm intro="Change the password you sign in with." button="Change password" />
      </Card>
    </ScrollView>
  );
}

type ContactForm = { whatsapp: string; phone: string; email: string; location: string; instagram: string; youtube: string; harvest: string; map: string };

/** "@handle", "handle" or a youtube.com/@handle link → "handle"; any other youtube.com link is kept whole. */
function youtubeValue(input: string): string {
  const v = input.trim();
  const handle = v.match(/^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/@([^/?#]+)/i);
  if (handle) return handle[1];
  if (/^(https?:\/\/)?(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(v)) return v.startsWith('http') ? v : `https://${v}`;
  return v.replace(/^@/, '');
}

function ContactCard({ settings, onSaved }: { settings: AppSettings; onSaved: () => Promise<void> }) {
  // The YouTube field shows once the database has its column (schema.sql, 2026-12-06).
  const hasYoutube = settings.youtube !== undefined;
  // Likewise the harvest place's map link (2026-12-06).
  const hasMap = settings.harvest_map_url !== undefined;
  const [form, setForm] = useState<ContactForm>(() => ({
    whatsapp: settings.whatsapp_number ?? '',
    phone: settings.contact_phone ?? '',
    email: settings.contact_email ?? '',
    location: settings.location ?? '',
    instagram: settings.instagram ?? '',
    youtube: settings.youtube ?? '',
    harvest: settings.harvest_place ?? '',
    map: settings.harvest_map_url ?? '',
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
    // A web link; "maps.app.goo.gl/…" as copied without its https:// is fine too.
    const map = form.map.trim().replace(/^http:\/\//i, 'https://');
    const mapUrl = !map || /^https:\/\//i.test(map) ? map : `https://${map}`;
    if (mapUrl && !/^https:\/\/[^\s/]+\.[^\s]+$/i.test(mapUrl)) {
      return setMsg({ tone: 'error', text: 'That map link doesn’t look right: paste the link Google Maps gives you (Share → Copy link).' });
    }

    setSaving(true);
    const { error } = await supabase
      .from('app_settings')
      .update({
        whatsapp_number: whatsapp,
        contact_phone: displayPhone(form.phone),
        contact_email: email || null,
        location: form.location.trim() || null,
        instagram: instagram || null,
        ...(hasYoutube ? { youtube: youtubeValue(form.youtube) || null } : {}),
        harvest_place: form.harvest.trim() || null,
        ...(hasMap ? { harvest_map_url: mapUrl || null } : {}),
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
        customer also gets a "Chat with Bharath" button (it opens WhatsApp) for the WhatsApp number, with their order typed out.
      </Text>
      <Field label="WhatsApp number" value={form.whatsapp} onChangeText={set('whatsapp')} placeholder="e.g. 98765 43210" keyboardType="phone-pad" maxLength={16} />
      <Field label="Phone number (for calls)" value={form.phone} onChangeText={set('phone')} placeholder="e.g. 98765 43210" keyboardType="phone-pad" maxLength={18} />
      <Field label="Email" value={form.email} onChangeText={set('email')} placeholder="e.g. farm@gmail.com" keyboardType="email-address" autoCapitalize="none" />
      <Field label="Location" value={form.location} onChangeText={set('location')} placeholder="e.g. Channapatna, Karnataka" />
      <Field label="Instagram" value={form.instagram} onChangeText={set('instagram')} placeholder="e.g. @ahalyaorganics" autoCapitalize="none" />
      {hasYoutube ? (
        <Field
          label="YouTube"
          value={form.youtube}
          onChangeText={set('youtube')}
          placeholder="e.g. @ahalyaorganics"
          autoCapitalize="none"
          hint="The channel’s @handle or its link. Shown on the website."
        />
      ) : null}
      <Field
        label="Harvest place"
        value={form.harvest}
        onChangeText={set('harvest')}
        placeholder="e.g. Sogalapalya"
        hint={`Shown in each product’s ⓘ info: "Grown and harvested at …"`}
      />
      {hasMap ? (
        <Field
          label="Harvest place on Google Maps"
          value={form.map}
          onChangeText={set('map')}
          placeholder="e.g. https://maps.app.goo.gl/…"
          autoCapitalize="none"
          keyboardType="url"
          hint="In Google Maps: Share → Copy link. Customers open it from the ⓘ info; the website links to it too."
        />
      ) : null}
      {msg ? <Notice tone={msg.tone} text={msg.text} /> : null}
      <Button title={saving ? 'Saving…' : 'Save'} onPress={save} loading={saving} />
    </Card>
  );
}

/**
 * How much produce sold by the kilo may weigh more or less than ordered, until it's weighed at harvest
 * (owner's choice, 2026-12-08: ±10 % for everything). The bill shows it as a range. Each order keeps
 * the value it was placed with.
 */
function WeighCard({ margin, onSaved }: { margin: number; onSaved: () => Promise<void> }) {
  const [value, setValue] = useState(String(margin ?? DEFAULT_MARGIN));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const n = Number(value.trim());
  const valid = value.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= 50;
  // An example the farmer knows: 500 g of bananas.
  const example = valid ? `500 g of bananas shows as ${num(500 * (1 - n / 100))}–${num(500 * (1 + n / 100))} g` : null;

  async function save() {
    setMsg(null);
    if (!valid) return setMsg({ tone: 'error', text: 'Enter a whole number from 0 to 50.' });
    setSaving(true);
    const { error } = await supabase.from('app_settings').update({ weigh_margin: n }).eq('id', 1);
    setSaving(false);
    if (error) return setMsg({ tone: 'error', text: friendlyError(error.message) });
    await onSaved();
    setMsg({ tone: 'success', text: 'Saved. New orders use it; orders already placed keep theirs.' });
  }

  return (
    <Card style={{ gap: 14 }}>
      <Text style={st.cardTitle}>Weighing</Text>
      <Text style={st.muted}>
        Until you weigh it at harvest (the Actual box in Orders), the bill shows everything but greens as a range. Greens are
        never weighed.
      </Text>
      <Field
        label="Weight may vary by (± %)"
        value={value}
        onChangeText={(v) => setValue(v.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        maxLength={2}
        placeholder="e.g. 10"
        hint={example ? `${example} until it’s weighed.` : '0 to 50.'}
      />
      {msg ? <Notice tone={msg.tone} text={msg.text} /> : null}
      <Button title={saving ? 'Saving…' : 'Save'} onPress={save} loading={saving} />
    </Card>
  );
}

function DeliveryCard() {
  const { zones, loading, reload } = useZones();
  const [saved, setSaved] = useState(false);

  if (loading) {
    return (
      <Card>
        <Loading inline label="Loading delivery areas…" />
      </Card>
    );
  }
  return (
    <DeliveryForm
      // Re-created after each save, so new areas pick up their ids.
      key={JSON.stringify(zones)}
      zones={zones}
      saved={saved}
      onSaved={async () => {
        await reload();
        setSaved(true);
      }}
    />
  );
}

/** One area being edited: its fee for the usual delivery and for a date & time the customer picks. */
type ZoneRow = { key: string; id: number | null; name: string; fee: string; scheduled: string };

function DeliveryForm({ zones, saved, onSaved }: { zones: DeliveryZone[]; saved: boolean; onSaved: () => Promise<void> }) {
  const [rows, setRows] = useState<ZoneRow[]>(() =>
    zones.map((z) => ({ key: `z${z.id}`, id: z.id, name: z.name, fee: String(z.fee), scheduled: String(z.scheduled_fee) })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const edit = (key: string, patch: Partial<ZoneRow>) => {
    setTouched(true);
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  async function save() {
    setError(null);
    const clean = rows.map((r) => ({ ...r, name: r.name.trim(), feeN: amount(r.fee), schedN: amount(r.scheduled) }));
    if (!clean.length) return setError('Keep at least one delivery area.');
    if (clean.some((r) => !r.name)) return setError('Every area needs a name.');
    if (clean.some((r) => r.feeN === null || r.schedN === null)) return setError('Each fee must be 0 (free) or more.');
    const names = clean.map((r) => r.name.toLowerCase());
    if (new Set(names).size !== names.length) return setError('Two areas have the same name.');

    setSaving(true);
    try {
      // Three rounds, each sent all at once (every request takes a moment):
      // removals first, so a re-added name doesn't clash; then changes; then new areas.
      const check = (results: { error: unknown }[]) => {
        const failed = results.find((r) => r.error);
        if (failed) throw failed.error;
      };
      const keep = new Set(clean.map((r) => r.id));
      const removed = zones.filter((z) => !keep.has(z.id));
      if (removed.length) {
        check([await supabase.from('delivery_zones').delete().in('id', removed.map((z) => z.id))]);
      }
      const rows = clean.map((r, i) => ({
        id: r.id,
        row: { name: r.name, fee: r.feeN, scheduled_fee: r.schedN, sort_order: (i + 1) * 10 },
      }));
      check(
        await Promise.all(
          rows.filter((r) => r.id !== null).map((r) => supabase.from('delivery_zones').update(r.row).eq('id', r.id as number)),
        ),
      );
      const added = rows.filter((r) => r.id === null).map((r) => r.row);
      if (added.length) check([await supabase.from('delivery_zones').insert(added)]);
    } catch (e) {
      setSaving(false);
      return setError(friendlyError((e as { message?: string })?.message));
    }
    // Keep the spinner until the fresh list is back (the form is then re-created from it).
    await onSaved();
    setSaving(false);
  }

  return (
    <Card style={{ gap: 14 }}>
      <Text style={st.cardTitle}>Delivery</Text>
      <Text style={st.muted}>
        Customers pick their area at checkout, then the usual delivery or a date & time of their own. Each area has a fee for
        both; 0 means free. Areas you remove disappear from checkout; past orders keep theirs.
      </Text>
      {rows.map((r) => (
        <View key={r.key} style={st.catRow}>
          <View style={st.catHead}>
            <TextInput
              value={r.name}
              onChangeText={(v) => edit(r.key, { name: v })}
              placeholder="Area name"
              placeholderTextColor="#8f9a8f"
              style={[st.input, { flex: 1 }]}
              accessibilityLabel="Area name"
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
          <View style={st.zoneFees}>
            {(
              [
                ['fee', 'Usual delivery'],
                ['scheduled', 'Chosen date & time'],
              ] as const
            ).map(([field, label]) => (
              <View key={field} style={st.zoneFee}>
                <Text style={st.zoneFeeLabel}>{label}</Text>
                <View style={st.priceRow}>
                  <Text style={st.rupee}>₹</Text>
                  <TextInput
                    value={r[field]}
                    onChangeText={(v) => edit(r.key, field === 'fee' ? { fee: v } : { scheduled: v })}
                    keyboardType="decimal-pad"
                    style={st.priceInput}
                    accessibilityLabel={`${label} fee for ${r.name || 'this area'}`}
                  />
                </View>
              </View>
            ))}
          </View>
        </View>
      ))}
      <Pressable
        onPress={() => {
          setTouched(true);
          setRows((rs) => [...rs, { key: `new${rs.length}-${Date.now()}`, id: null, name: '', fee: '0', scheduled: '0' }]);
        }}
        style={st.addLink}
        accessibilityRole="button">
        <Ionicons name="add-circle-outline" size={18} color={colors.forest700} />
        <Text style={st.link}>Add an area</Text>
      </Pressable>
      {error ? <Notice text={error} /> : null}
      {saved && !touched && !error ? <Notice tone="success" text="Saved. Checkout uses the new fees straight away." /> : null}
      <Button title={saving ? 'Saving…' : 'Save delivery fees'} onPress={save} loading={saving} />
    </Card>
  );
}

type AdminRow = { id: string; full_name: string; phone: string | null; password_set: boolean };

function AdminsCard() {
  const { profile } = useAuth();
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [phone, setPhone] = useState('');
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const busy = adding || removing !== null;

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
      load().finally(() => setLoaded(true));
    }, [load]),
  );

  async function add() {
    setMsg(null);
    const ten = tenDigitPhone(phone);
    if (!ten) return setMsg({ tone: 'error', text: 'Enter their 10-digit mobile number.' });
    setAdding(true);
    const { error } = await supabase.rpc('set_admin', { p_phone: ten, p_make: true });
    if (error) {
      setAdding(false);
      return setMsg({ tone: 'error', text: friendlyError(error.message) });
    }
    setPhone('');
    await load(); // keep the spinner until the new admin shows in the list
    setAdding(false);
    setMsg({ tone: 'success', text: `${displayPhone(ten)} is now an admin. Next time they open the app, the Farm tab asks them to set a password.` });
  }

  async function remove(a: AdminRow) {
    if (confirm !== a.id) return setConfirm(a.id);
    setConfirm(null);
    setMsg(null);
    setRemoving(a.id);
    const { error } = await supabase.rpc('set_admin', { p_phone: a.phone, p_make: false });
    if (error) {
      setRemoving(null);
      return setMsg({ tone: 'error', text: friendlyError(error.message) });
    }
    await load();
    setRemoving(null);
    setMsg({ tone: 'success', text: `Removed. ${a.full_name || displayPhone(a.phone ?? '')} now signs in with their number alone, as a customer.` });
  }

  return (
    <Card style={{ gap: 12 }}>
      <Text style={st.cardTitle}>Admins</Text>
      <Text style={st.muted}>
        Admins see every order and can change products, prices, categories and these settings. They sign in with their mobile
        number and their own password.
      </Text>
      {!loaded ? <Loading inline label="Loading admins…" /> : null}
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
            {me ? null : removing === a.id ? (
              <View style={st.savingRow}>
                <ActivityIndicator size="small" color={colors.tomato500} />
                <Text style={st.removeText}>Removing…</Text>
              </View>
            ) : (
              <Pressable onPress={() => remove(a)} disabled={busy} hitSlop={8} accessibilityRole="button">
                <Text style={[st.removeText, busy && { opacity: 0.5 }]}>{confirm === a.id ? 'Tap again to remove' : 'Remove'}</Text>
              </Pressable>
            )}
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
      <Button
        title={adding ? 'Adding…' : 'Make admin'}
        variant="ghost"
        icon="person-add-outline"
        onPress={add}
        loading={adding}
        disabled={busy}
      />
      <Text style={st.muted}>
        Someone forgot their password? Remove them and add them again. They then sign in with their number alone and set a new
        one.
      </Text>
    </Card>
  );
}

// On a laptop the section lists scroll inside the page, and a desktop scrollbar (about 15 px) would
// shift their centred column off the heading's. Reserving its space on both sides keeps them lined up.
// Only when the window is wide enough for that (the column is 760 px at most); phones and phone
// browsers draw scrollbars over the content anyway.
const BOTH_GUTTERS = { scrollbarGutter: 'stable both-edges' } as unknown as ViewStyle;
function useScrollArea(): ViewStyle | undefined {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= 800 ? BOTH_GUTTERS : undefined;
}

const st = themed(() => ({
  page: { paddingBottom: 32, maxWidth: 560, width: '100%', alignSelf: 'center' },
  top: { flexShrink: 0, maxWidth: 760, width: '100%', alignSelf: 'center' },
  tabBar: { flexGrow: 0, flexShrink: 0 },
  tabs: { gap: 8, paddingHorizontal: 20, paddingBottom: 14 },
  list: { paddingHorizontal: 20, paddingBottom: 32, gap: 12, flexGrow: 1, maxWidth: 760, width: '100%', alignSelf: 'center' },
  filterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 4 },
  muted: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, lineHeight: 18 },
  link: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest700 },
  customer: { gap: 4, backgroundColor: colors.cream100, borderRadius: radius.sm, padding: 12 },
  custName: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest900 },
  note: { fontFamily: fonts.body, fontStyle: 'italic', fontSize: 13, color: colors.soil500 },
  call: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.sage100, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  contactRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  callText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800 },
  actions: { flexDirection: 'row', gap: 10 },
  waBtn: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.forest800 },
  revertRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 2 },
  revertText: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
  catLabel: { fontFamily: fonts.bodyBold, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', color: colors.forest600, marginTop: 6 },
  rowLifted: { borderColor: colors.forest700, shadowColor: colors.forest900, shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  prodRow: { gap: 10, padding: 12, backgroundColor: colors.cream50, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cream200 },
  prodMain: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prodBody: { flex: 1, minWidth: 0, gap: 2 },
  prodControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  stockRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shownRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.cream200 },
  shownLabel: { flex: 1 },
  prodHidden: { borderStyle: 'dashed', borderColor: colors.cream300 },
  hiddenTag: { fontFamily: fonts.bodyBold, color: colors.soil500 },
  prodName: { fontFamily: fonts.displayBold, fontSize: 15, color: colors.forest900 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rupee: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest800 },
  priceInput: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest800, width: 72, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.cream300, backgroundColor: colors.white },
  stock: { fontFamily: fonts.bodyBold, fontSize: 12 },
  cardTitle: { fontFamily: fonts.displayBold, fontSize: 18, color: colors.forest900 },
  catRow: { gap: 12, padding: 12, backgroundColor: colors.cream50, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cream200 },
  catHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catEmoji: { fontSize: 26, width: 36, textAlign: 'center' },
  iconBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sage100 },
  zoneFees: { flexDirection: 'row', flexWrap: 'wrap', gap: 18 },
  zoneFee: { gap: 4 },
  zoneFeeLabel: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.inkSoft },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { fontFamily: fonts.body, fontSize: 15, color: colors.ink, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.cream300, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 10 },
  addLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  adminRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.cream200 },
  removeText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.tomato500 },
  savingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  summaryCard: { gap: 8 },
  summaryTitle: { fontFamily: fonts.displayBold, fontSize: 16, color: colors.forest900, marginBottom: 4 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.cream200 },
  summaryName: { fontFamily: fonts.body, fontSize: 15, color: colors.ink, flex: 1 },
  summaryQty: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest800 },
}));
