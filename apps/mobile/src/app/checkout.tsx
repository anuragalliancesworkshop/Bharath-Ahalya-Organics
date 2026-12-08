// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Quantities only (no produce prices here). The customer must pick a delivery area and when: the
// usual delivery or their own date and time. Each area has a fee for each, set by the farm (see
// lib/delivery.ts); the area tiles show the fee for the "When" picked. Nothing is preselected.
// The database rebuilds the order and the fee itself; nothing money-related is trusted from here.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { BackBar, Button, Card, Chip, Field, Loading, Notice, Screen } from '@/components/ui';
import { deliveryDays, deliveryFee, feeLabel, slotsFor } from '@/lib/delivery';
import { friendlyError, money, qtyLabel } from '@/lib/format';
import { cleanPincode, PIN_START } from '@/lib/location';
import { tenDigitPhone } from '@/lib/phoneAuth';
import { supabase } from '@/lib/supabase';
import { PRODUCT_FIELDS, type DeliveryZone, type Product } from '@/lib/types';
import { toProduct, useZones } from '@/lib/useProducts';
import { useAuth } from '@/providers/auth';
import { useCart } from '@/providers/cart';
import { colors, fonts, radius, themed } from '@/theme';

type When = 'usual' | 'scheduled';

export default function Checkout() {
  const { session, profile, refreshProfile } = useAuth();
  const cart = useCart();
  const { zones, loading: zonesLoading, error: zonesError } = useZones();
  const ready = !zonesLoading;

  const [name, setName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [area, setArea] = useState(profile?.area ?? '');
  const [pincode, setPincode] = useState(profile?.pincode || PIN_START);
  // The pin code box shows once the database has its column (schema.sql, 2026-12-06).
  const hasPin = profile?.pincode !== undefined;
  const [note, setNote] = useState('');
  // Both must be picked by the customer every time (owner's request): no defaults.
  const [zone, setZone] = useState<string | null>(null);
  const [when, setWhen] = useState<When | null>(null);
  const [days] = useState(() => deliveryDays(7));
  const [day, setDay] = useState(days[0]?.iso ?? '');
  const [slot, setSlot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const picked = zones.find((z) => z.name === zone);
  const chosenTime = when === 'scheduled';
  // ₹0 until an area is picked; it updates as soon as one is.
  const fee = picked ? deliveryFee(picked, chosenTime) : 0;
  const daySlots = slotsFor(day);
  // Area tiles all the same size: up to three to a row (two rows of two for four areas).
  const perRow = zones.length === 4 ? 2 : Math.min(3, Math.max(1, zones.length));

  async function placeOrder() {
    setError(null);
    const digits = tenDigitPhone(phone);
    if (!zone) return setError('Please choose your delivery area.');
    if (!when) return setError('Please choose when you’d like it: the usual delivery, or a date & time.');
    if (when === 'scheduled' && (!day || !slot)) return setError('Please choose a delivery day and time.');
    if (!name.trim()) return setError('Please enter the name for delivery.');
    if (!digits) return setError('Please enter a 10-digit mobile number.');
    if (address.trim().length < 6) return setError('Please enter your full delivery address.');
    // Mandatory (owner's rule, 2026-12-06): the farm needs it to plan the delivery.
    const pin = cleanPincode(pincode);
    if (hasPin && !pin) return setError('Please enter the 6-digit pin code for delivery. It starts with 56.');
    if (!session) return setError('Please sign in again.');

    setBusy(true);
    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .insert({
        user_id: session.user.id,
        // The database fills in names, units and prices from the product list. The unit is the one the
        // cart shows: if the product is sold another way now ("2 pieces" vs kg), the order is refused,
        // and the re-sync below takes it out of the cart with a note.
        items: cart.lines.map(({ product, qty }) => ({ product_id: product.id, name: product.name, qty, unit: product.unit })),
        delivery_name: name.trim(),
        phone: digits,
        address: [address.trim(), area.trim()].filter(Boolean).join(', '),
        note: note.trim() || null,
        delivery_zone: zone,
        delivery_date: when === 'scheduled' ? day : null,
        delivery_slot: when === 'scheduled' ? slot : null,
        ...(hasPin ? { pincode: pin } : {}),
      })
      .select('id')
      .single();

    if (orderErr || !order) {
      setBusy(false);
      setError(friendlyError(orderErr?.message));
      // Something may have gone out of stock: bring the cart up to date.
      const { data } = await supabase.from('products').select(PRODUCT_FIELDS).in('id', cart.lines.map((l) => l.product.id));
      if (data) cart.sync((data as Product[]).map(toProduct));
      return;
    }

    // Remember delivery details for next time (the mobile number is the login, so it isn't changed).
    // In the background: the order is saved, so don't keep the customer waiting on this.
    supabase
      .from('profiles')
      .update({ full_name: name.trim(), address: address.trim(), area: area.trim() || null, ...(hasPin ? { pincode: pin } : {}) })
      .eq('id', session.user.id)
      .then(() => refreshProfile());

    cart.clear();
    setBusy(false);
    router.replace({ pathname: '/orders', params: { placed: String(order.id) } });
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <BackBar title="Checkout" fallback="/cart" label="Back to cart" />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled">
          <Card style={{ gap: 8 }}>
            <Text style={st.section}>Your order</Text>
            {cart.lines.map(({ product, qty }) => (
              <View key={product.id} style={st.itemRow}>
                <Text style={st.itemName}>
                  {product.emoji ?? '🌱'} {product.name}
                </Text>
                <Text style={st.itemQty}>{qtyLabel(qty, product.unit)}</Text>
              </View>
            ))}
          </Card>

          <Text style={st.section}>Delivery area</Text>
          {zonesError ? <Notice text={zonesError} /> : null}
          {zonesLoading ? (
            <Loading inline label="Loading delivery areas…" />
          ) : (
            <View style={st.zoneGrid} accessibilityRole="radiogroup">
              {rowsOf(zones, perRow).map((row, i) => (
                <View key={i} style={st.zoneRow}>
                  {row.map((z, j) =>
                    z ? (
                      <ZoneTile key={z.id} zone={z} fee={deliveryFee(z, chosenTime)} active={z.name === zone} onPress={() => setZone(z.name)} />
                    ) : (
                      <View key={`blank${j}`} style={st.zoneBlank} />
                    ),
                  )}
                </View>
              ))}
            </View>
          )}

          <Text style={st.section}>When</Text>
          <Option
            active={when === 'usual'}
            onPress={() => setWhen('usual')}
            title="Usual delivery"
            text="Bharath delivers on his regular round and lets you know when."
            fee={picked ? feeLabel(picked.fee) : ''}
          />
          <Option
            active={when === 'scheduled'}
            onPress={() => setWhen('scheduled')}
            title="Choose a date & time"
            text="Pick the day and a two-hour slot."
            fee={picked ? feeLabel(picked.scheduled_fee) : ''}
          />
          {when === 'scheduled' ? (
            <View style={{ gap: 10 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {days.map((d) => (
                  <Chip
                    key={d.iso}
                    label={d.label}
                    active={d.iso === day}
                    onPress={() => {
                      setDay(d.iso);
                      setSlot(null);
                    }}
                  />
                ))}
              </ScrollView>
              <View style={st.chips}>
                {daySlots.map((s) => (
                  <Chip key={s.label} label={s.label} active={s.label === slot} onPress={() => setSlot(s.label)} />
                ))}
              </View>
            </View>
          ) : null}

          <Text style={[st.section, { marginTop: 8 }]}>Delivery details</Text>
          <Field label="Name" value={name} onChangeText={setName} placeholder="Who should we deliver to?" autoComplete="name" />
          <Field label="Mobile number" value={phone} onChangeText={setPhone} placeholder="10-digit number" keyboardType="phone-pad" maxLength={16} />
          <Field label="Address" value={address} onChangeText={setAddress} placeholder="House no., street, landmark" multiline autoComplete="street-address" />
          <Field label="Area / locality" value={area} onChangeText={setArea} placeholder="e.g. Jayanagar" />
          {hasPin ? (
            <Field
              label="Pin code"
              value={pincode}
              onChangeText={setPincode}
              placeholder="6 digits, e.g. 562160"
              keyboardType="number-pad"
              autoComplete="postal-code"
              textContentType="postalCode"
              maxLength={8}
            />
          ) : null}
          <Field label="Note for Bharath (optional)" value={note} onChangeText={setNote} placeholder="Ripeness preference, gate code…" multiline />

          <Card style={st.feeCard}>
            <View style={st.feeRow}>
              <Text style={st.feeLabel}>Delivery fee</Text>
              <Text style={st.feeValue}>{ready ? money(fee) : '…'}</Text>
            </View>
            <Text style={st.muted}>
              Pay on delivery. Bharath weighs your order at harvest and tells you the final amount
              {fee ? ', plus the delivery fee' : ''}.
            </Text>
          </Card>
          {error ? <Notice text={error} /> : null}

          <Button
            title={busy ? 'Placing order…' : 'Place order'}
            variant="sun"
            icon="checkmark-circle"
            onPress={placeOrder}
            loading={busy}
            disabled={cart.count === 0 || !ready}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

/** Rows of `size`, the last one padded with blanks so every tile keeps the same width. */
function rowsOf<T>(items: T[], size: number): (T | null)[][] {
  const rows: (T | null)[][] = [];
  for (let i = 0; i < items.length; i += size) {
    const row: (T | null)[] = items.slice(i, i + size);
    while (row.length < size) row.push(null);
    rows.push(row);
  }
  return rows;
}

/** A delivery area: name over its fee (for the "When" picked), every tile the same size. */
function ZoneTile({ zone, fee, active, onPress }: { zone: DeliveryZone; fee: number; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: active }}
      onPress={onPress}
      style={[st.zone, active && st.picked]}>
      <Text style={st.zoneName} numberOfLines={2}>
        {zone.name}
      </Text>
      <Text style={st.zoneFee}>{feeLabel(fee)}</Text>
    </Pressable>
  );
}

function Option({ active, onPress, title, text, fee }: { active: boolean; onPress: () => void; title: string; text: string; fee: string }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: active }}
      onPress={onPress}
      style={[st.option, active && st.picked]}>
      <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={22} color={colors.forest700} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={st.optionTitle}>{title}</Text>
        <Text style={st.muted}>{text}</Text>
      </View>
      <Text style={st.optionFee}>{fee}</Text>
    </Pressable>
  );
}

const st = themed(() => ({
  wrap: { padding: 20, gap: 14, paddingBottom: 40, maxWidth: 560, width: '100%', alignSelf: 'center' },
  section: { fontFamily: fonts.displayBold, fontSize: 18, color: colors.forest900 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  itemName: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  itemQty: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest800 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  zoneGrid: { gap: 8 },
  zoneRow: { flexDirection: 'row', gap: 8 },
  zone: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.cream300,
    backgroundColor: colors.cream50,
  },
  zoneBlank: { flex: 1, minWidth: 0 },
  zoneName: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest900, textAlign: 'center' },
  zoneFee: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest700 },
  picked: { borderColor: colors.forest700, backgroundColor: colors.sage100 },
  option:{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.cream300, backgroundColor: colors.cream50 },
  optionTitle: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest900 },
  optionFee: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest800 },
  muted: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, lineHeight: 18 },
  feeCard: { gap: 6, backgroundColor: colors.sage100, borderColor: colors.sage100 },
  feeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  feeLabel: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest900 },
  feeValue: { fontFamily: fonts.display, fontSize: 22, color: colors.forest900 },
}));
