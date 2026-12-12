// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// A branded "pay me" QR (Bharath's request, 2026-12-08 evening: "be creative… I don't want plain
// QR"). It's still a real, scannable QR — the exact matrix `qrcode`'s own create() returns — dressed
// up three ways, each kept away from the parts a scanner actually reads:
//   - error correction raised to 'H' (it can rebuild ~30 % of the symbol on its own), which is what
//     lets a logo sit in the middle without breaking the code;
//   - dark modules are the farm's deep green, not black, drawn as soft rounded squares, not hard
//     ones — the true dark/light pattern is untouched, only how each cell is painted;
//   - the Ahalya Organics badge covers only the centre, inside the margin error correction recovers.
// Two small flourishes, both OUTSIDE the grid itself, so neither ever risks a scan: the whole code
// gently scales and fades in whenever it first appears or "New code" is tapped, and a slow, quiet
// glow pulses around its frame. The grid is never redrawn or moved once it's up.

import { Image } from 'expo-image';
import QRCode from 'qrcode/lib/browser';
import { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';

const DARK = '#15321e'; // theme.ts → forest900: dark enough for any scanner, whatever the app's own theme
const LIGHT = '#ffffff';
const GLOW = '39, 90, 52'; // forest700, as an rgb() triple for the pulsing border

export function QrCode({ value, size = 200 }: { value: string; size?: number }) {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: 'H' });
  const cells = modules.size;
  const cell = size / cells;

  // The badge sits over the centre modules only; 'H' error correction rebuilds them from the rest.
  const logoSpan = Math.max(5, Math.round(cells * 0.24));
  const logoStart = Math.floor((cells - logoSpan) / 2);
  const inLogo = (row: number, col: number) =>
    row >= logoStart && row < logoStart + logoSpan && col >= logoStart && col < logoStart + logoSpan;

  // Reveal (fresh each time `value` changes: a new UPI ID saved, or "New code"), and a slow pulse
  // around the frame — both live outside the grid, so the code itself never moves once drawn.
  const reveal = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    reveal.setValue(0);
    Animated.timing(reveal, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [value, reveal]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
        Animated.timing(pulse, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const glow = pulse.interpolate({ inputRange: [0, 1], outputRange: [`rgba(${GLOW}, 0.18)`, `rgba(${GLOW}, 0.55)`] });
  const padding = Math.max(10, size * 0.07);

  return (
    // Two nested Animated.Views, not one: `reveal` (opacity/scale) is native-driven and `pulse`
    // (border colour) can only ever be JS-driven, and React Native can't split one component's
    // style between the two drivers — doing that crashed the app the moment this card appeared
    // ("JS driven animation on animated node that has been moved to native…", 2026-12-12).
    <Animated.View style={{ opacity: reveal, transform: [{ scale: reveal.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }}>
      <Animated.View
        style={{
          padding,
          borderRadius: (size + padding * 2) * 0.12,
          backgroundColor: LIGHT,
          borderWidth: 2,
          borderColor: glow,
          shadowColor: DARK,
          shadowOpacity: 0.25,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 3 },
          elevation: 4,
        }}>
      <View style={{ width: size, height: size, backgroundColor: LIGHT }}>
        {Array.from({ length: cells }, (_, row) => (
          <View key={row} style={{ flexDirection: 'row' }}>
            {Array.from({ length: cells }, (_, col) => {
              if (inLogo(row, col) || !modules.get(row, col)) return <View key={col} style={{ width: cell, height: cell }} />;
              const dot = cell * 0.86;
              return (
                <View key={col} style={{ width: cell, height: cell, alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ width: dot, height: dot, borderRadius: dot * 0.35, backgroundColor: DARK }} />
                </View>
              );
            })}
          </View>
        ))}
        <View
          style={{
            position: 'absolute',
            top: logoStart * cell,
            left: logoStart * cell,
            width: logoSpan * cell,
            height: logoSpan * cell,
            borderRadius: logoSpan * cell * 0.22,
            backgroundColor: LIGHT,
            borderWidth: 2,
            borderColor: DARK,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Image
            source={require('@/assets/images/logo.png')}
            style={{ width: logoSpan * cell * 0.82, height: logoSpan * cell * 0.82, borderRadius: (logoSpan * cell * 0.82) / 2 }}
            contentFit="cover"
            accessibilityLabel="Ahalya Organics"
          />
        </View>
      </View>
      </Animated.View>
    </Animated.View>
  );
}
