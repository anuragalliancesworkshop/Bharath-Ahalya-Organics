// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// A QR code, drawn as a plain grid of squares: no <canvas> and no SVG library, so it's the same on
// the app and on the web. `qrcode`'s own matrix (QRCode.create) is pure arithmetic — dark/light cells,
// nothing drawn until this component lays them out. Always black on white, whatever the app's theme:
// a scanner needs that contrast, not the app's colours.

import QRCode from 'qrcode/lib/browser';
import { View } from 'react-native';

export function QrCode({ value, size = 180 }: { value: string; size?: number }) {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: 'M' });
  const cells = modules.size;
  const cell = size / cells;
  return (
    <View style={{ width: size, height: size, backgroundColor: '#fff' }}>
      {Array.from({ length: cells }, (_, row) => (
        <View key={row} style={{ flexDirection: 'row' }}>
          {Array.from({ length: cells }, (_, col) => (
            <View key={col} style={{ width: cell, height: cell, backgroundColor: modules.get(row, col) ? '#000' : '#fff' }} />
          ))}
        </View>
      ))}
    </View>
  );
}
