// Release builds crashed on launch: R8 (code shrinking, on by default in this Expo SDK)
// removed classes that androidx WorkManager/Room (used by Google ads and ML Kit) load by name.
// Turn shrinking off for release builds; the app is a little bigger but starts reliably.
const { withGradleProperties } = require('expo/config-plugins');

module.exports = function withReleaseBuildFix(config) {
  return withGradleProperties(config, cfg => {
    const set = (key, value) => {
      cfg.modResults = cfg.modResults.filter(p => !(p.type === 'property' && p.key === key));
      cfg.modResults.push({ type: 'property', key, value });
    };
    set('android.enableMinifyInReleaseBuilds', 'false');
    set('android.enableShrinkResourcesInReleaseBuilds', 'false');
    return cfg;
  });
};
