// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Farm → Products → Add a product / tap a product. Admins only (the database enforces it too).
// /edit-product adds a new one; /edit-product?id=3 edits product 3.

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { BackBar, Button, Chip, Empty, Field, Loading, Notice, Screen } from '@/components/ui';
import { friendlyError, perUnit, qtyLabel } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { PRODUCT_FIELDS, UNITS, type Product, type Unit } from '@/lib/types';
import { toProduct, useCategories } from '@/lib/useProducts';
import { useAuth } from '@/providers/auth';
import { colors, fonts } from '@/theme';

type Form = {
  name: string;
  category: string;
  unit: Unit;
  price: string;
  step: string;
  emoji: string;
  note: string;
  description: string;
  available: boolean;
};

const blank: Form = { name: '', category: '', unit: 'kg', price: '', step: '0.5', emoji: '', note: '', description: '', available: true };

/** A sensible "+" step for each unit (half a kilo, 250 g, one bunch…). */
const defaultStep: Record<Unit, string> = { kg: '0.5', g: '250', bunch: '1', dozen: '1', piece: '1', litre: '0.5', pack: '1' };

const toForm = (p: Product): Form => ({
  name: p.name,
  category: p.category,
  unit: p.unit,
  price: String(p.price),
  step: String(p.step),
  emoji: p.emoji ?? '',
  note: p.note ?? '',
  description: p.description ?? '',
  available: p.available,
});

export default function EditProduct() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { profile, isAdmin } = useAuth();
  const { categories, loading: categoriesLoading } = useCategories();
  const editing = !!id;

  const [form, setForm] = useState<Form>(blank);
  const [loading, setLoading] = useState(editing);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // For a new product: where it goes in the list (the end). Looked up while the form is being
  // filled in, so saving takes one trip to the server instead of two.
  const nextSort = useRef<PromiseLike<number> | null>(null);

  useEffect(() => {
    if (!id) {
      nextSort.current = supabase
        .from('products')
        .select('sort_order')
        .order('sort_order', { ascending: false })
        .limit(1)
        .maybeSingle()
        .then(({ data }) => (data?.sort_order ?? 0) + 10);
      return;
    }
    supabase
      .from('products')
      .select(PRODUCT_FIELDS)
      .eq('id', Number(id))
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setError(friendlyError(error.message));
        else if (!data) setNotFound(true);
        else setForm(toForm(toProduct(data as Product)));
        setLoading(false);
      });
  }, [id]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  // A new product goes in the first category until one is picked.
  const category = form.category || categories[0]?.name || '';
  const close = () => (router.canGoBack() ? router.back() : router.replace('/admin'));

  async function save() {
    setError(null);
    const name = form.name.trim();
    const price = Number(form.price);
    const step = Number(form.step);
    if (!name) return setError('Enter the product’s name.');
    if (!category) return setError('Choose a category. Add one in Farm → Categories first if there are none.');
    if (!form.price.trim() || !Number.isFinite(price) || price < 0) return setError('Enter the price in ₹, e.g. 40 or 42.50.');
    if (!Number.isFinite(step) || step <= 0) return setError('Enter how much one “+” adds, e.g. 0.5.');

    const row = {
      name,
      category,
      unit: form.unit,
      price,
      step,
      emoji: form.emoji.trim() || null,
      note: form.note.trim() || null,
      description: form.description.trim() || null,
      available: form.available,
    };

    setSaving(true);
    setConfirmDelete(false);
    const result = editing
      ? await supabase.from('products').update(row).eq('id', Number(id))
      : // New products go at the end of the list.
        await supabase.from('products').insert({ ...row, sort_order: await (nextSort.current ?? Promise.resolve(10)) });
    if (result.error) {
      setSaving(false);
      return setError(friendlyError(result.error.message));
    }
    close(); // the spinner stays until the screen closes
  }

  async function remove() {
    if (!confirmDelete) return setConfirmDelete(true);
    setSaving(true);
    const { error } = await supabase.from('products').delete().eq('id', Number(id));
    if (error) {
      setSaving(false);
      setConfirmDelete(false);
      return setError(friendlyError(error.message));
    }
    close();
  }

  if (!profile) {
    return (
      <Screen>
        <Loading label="Loading…" />
      </Screen>
    );
  }

  if (!isAdmin) {
    return (
      <Screen>
        <Empty icon="lock-closed-outline" title="Farm only" text="Only the farm’s admins can edit products." />
      </Screen>
    );
  }

  const step = Number(form.step);

  return (
    <Screen edges={['top', 'bottom']}>
      <BackBar title={editing ? 'Edit product' : 'Add a product'} fallback="/admin" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        {loading ? (
          <Loading label="Loading product…" />
        ) : notFound ? (
          <Empty icon="leaf-outline" title="Not found" text="This product may have been deleted." />
        ) : (
          <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled">
            <View style={st.inline}>
              <View style={{ width: 86 }}>
                <Field label="Emoji" value={form.emoji} onChangeText={(v) => set('emoji', v)} placeholder="🥕" maxLength={8} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Name" value={form.name} onChangeText={(v) => set('name', v)} placeholder="e.g. Tomato" />
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={st.label}>Category</Text>
              {categoriesLoading ? (
                <Loading inline label="Loading categories…" />
              ) : (
                <View style={st.chips}>
                  {categories.map((c) => (
                    <Chip key={c.id} label={`${c.emoji ?? ''} ${c.name}`.trim()} active={c.name === category} onPress={() => set('category', c.name)} />
                  ))}
                </View>
              )}
            </View>

            <View style={{ gap: 8 }}>
              <Text style={st.label}>Sold by</Text>
              <View style={st.chips}>
                {UNITS.map((u) => (
                  <Chip
                    key={u}
                    label={u}
                    active={u === form.unit}
                    onPress={() => setForm((f) => ({ ...f, unit: u, step: editing ? f.step : defaultStep[u] }))}
                  />
                ))}
              </View>
            </View>

            <View style={st.inline}>
              <View style={{ flex: 1 }}>
                <Field label={`Price (₹ ${perUnit(form.unit)})`} value={form.price} onChangeText={(v) => set('price', v)} keyboardType="decimal-pad" placeholder="e.g. 40" />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label="Each “+” adds"
                  value={form.step}
                  onChangeText={(v) => set('step', v)}
                  keyboardType="decimal-pad"
                  hint={Number.isFinite(step) && step > 0 ? qtyLabel(step, form.unit) : undefined}
                />
              </View>
            </View>

            <Field label="Short note (under the name)" value={form.note} onChangeText={(v) => set('note', v)} placeholder="e.g. Naturally ripened" maxLength={60} />
            <Field
              label="Description (behind the ⓘ button)"
              value={form.description}
              onChangeText={(v) => set('description', v)}
              placeholder="When it was harvested, how it’s grown (no chemicals?), how to store or cook it…"
              multiline
            />

            <View style={st.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={st.label}>In stock</Text>
                <Text style={st.muted}>When off, customers see “Out of stock” and can’t add it.</Text>
              </View>
              <Switch
                value={form.available}
                onValueChange={(v) => set('available', v)}
                trackColor={{ true: colors.sage500, false: colors.cream300 }}
                thumbColor={form.available ? colors.forest800 : colors.cream50}
              />
            </View>

            {error ? <Notice text={error} /> : null}
            {confirmDelete ? <Notice text={`Tap Delete again to remove ${form.name || 'this product'} for good. Past orders keep it.`} /> : null}
            <Button
              title={saving && !confirmDelete ? (editing ? 'Saving…' : 'Adding…') : editing ? 'Save changes' : 'Add product'}
              variant="sun"
              icon="checkmark-circle"
              onPress={save}
              loading={saving && !confirmDelete}
              disabled={saving || categoriesLoading}
            />
            {editing ? (
              <Button
                title={saving && confirmDelete ? 'Deleting…' : 'Delete product'}
                variant="danger"
                icon="trash-outline"
                onPress={remove}
                loading={saving && confirmDelete}
                disabled={saving}
              />
            ) : null}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const st = StyleSheet.create({
  wrap: { padding: 20, gap: 16, paddingBottom: 40, maxWidth: 560, width: '100%', alignSelf: 'center' },
  inline: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  label: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.forest800 },
  muted: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
