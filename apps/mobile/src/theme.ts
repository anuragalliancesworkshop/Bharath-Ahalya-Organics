// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Colours, fonts and sizes, and the light / dark switch (Account → the sun / moon button at the top,
// owner's request, 2026-12-06). Light is the default; the choice is remembered on the device.
//
// How switching works: `colors` is one object whose values are swapped for the other palette, and
// the app is drawn again from the root (_layout.tsx keys it on the mode). Style sheets are made with
// `themed(() => ({ … }))` instead of StyleSheet.create, so they're made again in the new colours.
// Screens and components can keep reading `colors.x` and `st.x` as before. Code that isn't drawn
// again (the navigators' layouts) reads `useColors()` instead.

import * as SystemUI from 'expo-system-ui';
import { useSyncExternalStore } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { storage } from '@/lib/storage';
import type { OrderStatus } from '@/lib/types';

/** Brand colours mirror packages/brand/tokens.css (the landing site's palette). */
const light = {
  forest950: '#0f2416',
  forest900: '#15321e',
  forest800: '#1c4427',
  forest700: '#275a34',
  forest600: '#356b40',
  sage500: '#7fa66a',
  sage400: '#9dbb88',
  sage300: '#bcd2a8',
  sage100: '#e4edd8',
  cream50: '#fcf8ef',
  cream100: '#f6eedd',
  cream200: '#ede0c4',
  cream300: '#dfcda6',
  soil500: '#8a5a2b',
  turmeric500: '#d99a2b',
  turmeric300: '#f0c46a',
  tomato500: '#c8553d',
  ink: '#17281b',
  inkSoft: '#4a5c4e',
  white: '#ffffff',
  // Not in the brand tokens
  placeholder: '#8f9a8f',
  tabInactive: '#8a978c',
  backdrop: 'rgba(15,36,22,0.45)',
  errorBg: '#f8e1da',
  errorFg: '#8c3424',
  infoBg: '#f6e7c4',
};

export type Palette = typeof light;

/**
 * Dark: deep forest green, not grey or black. Every colour has a mirror, so each pairing of text
 * and background keeps its contrast: the dark greens used for headings, labels and the main
 * buttons turn pale, and the creams used for pages and cards turn deep green (cards a little
 * lighter than the page, as in light). So a main button is pale green with dark text, and a
 * card's heading is cream on dark green. forest950 and turmeric stay as they are: they go
 * together (the yellow buttons, the cart bar), dark text on yellow, in both.
 */
const dark: Palette = {
  forest950: '#0f2416',
  forest900: '#f1ead8',
  forest800: '#cfe2bd',
  forest700: '#a8cc92',
  forest600: '#93bb7d',
  sage500: '#5f8f4c',
  sage400: '#4c7440',
  sage300: '#2f5a36',
  sage100: '#22392a',
  cream50: '#172a1e',
  cream100: '#0e1b13',
  cream200: '#28402f',
  cream300: '#3a5543',
  soil500: '#e2ad78',
  turmeric500: '#d99a2b',
  turmeric300: '#f0c46a',
  tomato500: '#f08a72',
  ink: '#ebe5d4',
  inkSoft: '#a9b4a3',
  white: '#112118',
  placeholder: '#6f7f72',
  tabInactive: '#7d8b80',
  backdrop: 'rgba(0,0,0,0.6)',
  errorBg: '#3d211b',
  errorFg: '#f5ab98',
  infoBg: '#3a2f18',
};

type StatusColors = Record<OrderStatus, { bg: string; fg: string }>;

/** Each order status's pill */
const lightStatus: StatusColors = {
  placed: { bg: '#f0e4c8', fg: '#5e3d1f' },
  confirmed: { bg: '#e4edd8', fg: '#275a34' },
  harvesting: { bg: '#d6e6c6', fg: '#1c4427' },
  out_for_delivery: { bg: '#f6dca0', fg: '#5e3d1f' },
  partly_delivered: { bg: '#b9d4a6', fg: '#173b22' },
  delivered: { bg: '#275a34', fg: '#fcf8ef' },
  cancelled: { bg: '#f1d5cd', fg: '#8c3424' },
};

const darkStatus: StatusColors = {
  placed: { bg: '#3a2f18', fg: '#f0cf96' },
  confirmed: { bg: '#22392a', fg: '#b9d8a3' },
  harvesting: { bg: '#2c4a33', fg: '#d3e6c2' },
  out_for_delivery: { bg: '#4a3a12', fg: '#f6dca0' },
  partly_delivered: { bg: '#4b6b3c', fg: '#eef5e4' },
  delivered: { bg: '#a8cc92', fg: '#0f2416' },
  cancelled: { bg: '#3d211b', fg: '#f5ab98' },
};

export type ThemeMode = 'light' | 'dark';

const palettes: Record<ThemeMode, Palette> = { light, dark };
const statusPalettes: Record<ThemeMode, StatusColors> = { light: lightStatus, dark: darkStatus };
const KEY = 'ahalya-theme';

function savedMode(): ThemeMode {
  try {
    return storage.getItem(KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

let mode: ThemeMode = savedMode();

/** The colours in use (swapped in place when the theme changes) */
export const colors: Palette = { ...palettes[mode] };
export const statusColors: StatusColors = { ...statusPalettes[mode] };

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const themeMode = () => mode;

/** The current mode; the component draws again when it changes. */
export function useThemeMode(): ThemeMode {
  return useSyncExternalStore(subscribe, themeMode, themeMode);
}

/** The current colours, for code that isn't drawn again on a switch (the navigators' layouts). */
export function useColors(): Palette {
  return palettes[useThemeMode()];
}

export function setThemeMode(next: ThemeMode) {
  if (next === mode) return;
  mode = next;
  try {
    storage.setItem(KEY, next);
  } catch {
    // storage unavailable (private browsing): the choice just isn't remembered
  }
  Object.assign(colors, palettes[next]);
  Object.assign(statusColors, statusPalettes[next]);
  paintBackground();
  listeners.forEach((l) => l());
}

/**
 * StyleSheet.create, made again in the current colours after a switch. Write
 * `const st = themed(() => ({ … }))` where you'd write `const st = StyleSheet.create({ … })`.
 */
type Styles = Parameters<typeof StyleSheet.create>[0];
export function themed<S extends Styles>(make: () => S & Styles): Readonly<S> {
  let sheet: Readonly<S> | null = null;
  let madeFor: ThemeMode | null = null;
  return new Proxy({} as Readonly<S>, {
    get(_, key) {
      if (!sheet || madeFor !== mode) {
        sheet = StyleSheet.create(make());
        madeFor = mode;
      }
      return sheet[key as keyof S];
    },
  });
}

/**
 * What's behind the app: the web page (and how browsers treat it), or the phone app's window.
 * On the web the page says which it is: "only light" keeps browsers from darkening the light app
 * on their own (Chrome's automatic dark mode, for one); "dark" tells them it's already dark.
 */
function paintBackground() {
  if (Platform.OS === 'web') {
    if (typeof document === 'undefined') return;
    const scheme = mode === 'dark' ? 'dark' : 'only light';
    document.documentElement.style.colorScheme = scheme;
    document.documentElement.style.backgroundColor = colors.cream100;
    document.body.style.backgroundColor = colors.cream100;
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', scheme);
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', colors.cream100);
  } else {
    SystemUI.setBackgroundColorAsync(colors.cream100).catch(() => {});
  }
}
paintBackground();

export const fonts = {
  display: 'Fraunces_800ExtraBold',
  displayBold: 'Fraunces_700Bold',
  displayItalic: 'Fraunces_700Bold_Italic',
  body: 'DMSans_400Regular',
  bodyMedium: 'DMSans_500Medium',
  bodyBold: 'DMSans_700Bold',
};

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 };

export const space = (n: number) => n * 4;
