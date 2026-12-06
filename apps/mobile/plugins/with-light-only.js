// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// The app is always light, even on a phone set to dark mode (owner's request, 2026-12-06).
// app.json's "userInterfaceStyle": "light" (applied by expo-system-ui) covers the phone's dark
// mode setting. Some phones also darken apps on their own ("dark mode for all apps"); this turns
// that off for the app's theme. Android ignores the setting below version 10, which has no such feature.

const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins');

module.exports = function withLightOnly(config) {
  return withAndroidStyles(config, (cfg) => {
    cfg.modResults = AndroidConfig.Styles.assignStylesValue(cfg.modResults, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: 'android:forceDarkAllowed',
      value: 'false',
    });
    return cfg;
  });
};
