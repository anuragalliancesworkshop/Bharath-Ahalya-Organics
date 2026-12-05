// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Field, Notice, Screen } from '@/components/ui';
import { friendlyError, money, qtyLabel } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { OrderItem, Product } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useCart } from '@/providers/cart';
import { colors, fonts } from '@/theme';

export default function Checkout() {
  const { session, profile, refreshProfile } = useAuth();
  const cart = useCart();

  const [name, setName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [area, setArea] = useState(profile?.area ?? '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function placeOrder() {
    setError(null);
    const digits = phone.replace(/\D/g, '').slice(-10);
    if (!name.trim()) return setError('Please enter the name for delivery.');
    if (digits.length < 10) return setError('Please enter a 10-digit mobile number.');
    if (address.trim().length < 6) return setError('Please enter your full delivery address.');
    if (!session) return setError('Please sign in again.');

    setBusy(true);

    // Re-check prices and stock right before ordering.
    const { data: fresh, error: freshErr } = await supabase
      .from('products')
      .select('id, name, category, unit, price, step, available, emoji, photo_url, note, sort_order')
      .in('id', cart.lines.map((l) => l.product.id));
    if (freshErr) {
      setBusy(false);
      return setError(friendlyError(freshErr.message));
    }
    const freshProducts = ((fresh ?? []) as Product[]).map((p) => ({ ...p, price: Number(p.price), step: Number(p.step) }));
    const gone = cart.sync(freshProducts);
    if (gone.length) {
      setBusy(false);
      return setError(`Sorry, these just went out of stock and were removed: ${gone.join(', ')}. Please review your cart.`);
    }

    // Build the order from the fresh prices (cart state updates on the next render).
    const byId = new Map(freshProducts.map((p) => [p.id, p]));
    const items: OrderItem[] = cart.lines.map(({ product, qty }) => {
      const p = byId.get(product.id) ?? product;
      return { product_id: p.id, name: p.name, emoji: p.emoji, unit: p.unit, qty, price: Number(p.price) };
    });
    const total = Math.round(items.reduce((sum, i) => sum + i.qty * i.price, 0) * 100) / 100;
    const fullAddress = [address.trim(), area.trim()].filter(Boolean).join(', ');

    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .insert({
        user_id: session.user.id,
        items,
        total_estimate: total,
        delivery_name: name.trim(),
        phone: digits,
        address: fullAddress,
        note: note.trim() || null,
      })
      .select('id')
      .single();

    if (orderErr || !order) {
      setBusy(false);
      return setError(friendlyError(orderErr?.message));
    }

    // Remember delivery details for next time.
    await supabase
      .from('profiles')
      .update({ full_name: name.trim(), phone: digits, address: address.trim(), area: area.trim() || null })
      .eq('id', session.user.id);
    await refreshProfile();

    cart.clear();
    setBusy(false);
    router.replace({ pathname: '/orders', params: { placed: String(order.id) } });
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={st.bar}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={st.back} accessibilityLabel="Back to cart">
          <Ionicons name="arrow-back" size={22} color={colors.forest800} />
        </Pressable>
        <Text style={st.barTitle}>Checkout</Text>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled">
          <Card style={{ gap: 8 }}>
            <Text style={st.section}>Your order</Text>
            {cart.lines.map(({ product, qty }) => (
              <View key={product.id} style={st.itemRow}>
                <Text style={st.itemName}>
                  {product.emoji ?? '🌱'} {product.name} <Text style={st.itemQty}>× {qtyLabel(qty, product.unit)}</Text>
                </Text>
                <Text style={st.itemPrice}>{money(qty * product.price)}</Text>
              </View>
            ))}
            <View style={[st.itemRow, st.totalRow]}>
              <Text style={st.totalLabel}>Estimated total</Text>
              <Text style={st.totalValue}>{money(cart.total)}</Text>
            </View>
          </Card>

          <Text style={[st.section, { marginTop: 8 }]}>Delivery details</Text>
          <Field label="Name" value={name} onChangeText={setName} placeholder="Who should we deliver to?" autoComplete="name" />
          <Field label="Mobile number" value={phone} onChangeText={setPhone} placeholder="10-digit number" keyboardType="phone-pad" maxLength={14} />
          <Field label="Address" value={address} onChangeText={setAddress} placeholder="House no., street, landmark" multiline autoComplete="street-address" />
          <Field label="Area / locality" value={area} onChangeText={setArea} placeholder="e.g. Jayanagar" />
          <Field label="Note for Bharath (optional)" value={note} onChangeText={setNote} placeholder="Delivery time, ripeness preference…" multiline />

          <Notice tone="info" text="Pay on delivery. Bharath confirms the final amount after weighing your order." />
          {error ? <Notice text={error} /> : null}

          <Button
            title={`Place order · ${money(cart.total)}`}
            variant="sun"
            icon="checkmark-circle"
            onPress={placeOrder}
            loading={busy}
            disabled={cart.count === 0}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const st = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 10 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.cream50, alignItems: 'center', justifyContent: 'center' },
  barTitle: { fontFamily: fonts.display, fontSize: 24, color: colors.forest900 },
  wrap: { padding: 20, gap: 14, paddingBottom: 40, maxWidth: 560, width: '100%', alignSelf: 'center' },
  section: { fontFamily: fonts.displayBold, fontSize: 18, color: colors.forest900 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  itemName: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
  itemQty: { fontFamily: fonts.body, color: colors.inkSoft },
  itemPrice: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.forest800 },
  totalRow: { borderTopWidth: 1, borderTopColor: colors.cream200, paddingTop: 10, marginTop: 4 },
  totalLabel: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.forest900 },
  totalValue: { fontFamily: fonts.display, fontSize: 22, color: colors.forest900 },
});
