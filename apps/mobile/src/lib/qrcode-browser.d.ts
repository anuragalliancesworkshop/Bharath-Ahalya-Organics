// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// `qrcode`'s own types only cover its default entry point ("qrcode"), which pulls in Node-only code
// (fs, a server-side canvas) that doesn't exist on the phone. `components/qr-code.tsx` imports the
// package's browser-safe build directly instead (qrcode/lib/browser): same `create()`, so the same
// types apply.
declare module 'qrcode/lib/browser' {
  export * from 'qrcode';
}
