// Which changes give the app a new runtime version (design §7n): only real native changes, so updates over
// Tailscale keep reaching the installed app when tooling changes. Expo's default ('balanced') skips, plus
// all npm scripts and .gitignore.
const { SourceSkips } = require('expo/fingerprint');

/** @type {import('expo/fingerprint').Config} */
module.exports = {
  sourceSkips:
    SourceSkips.PackageJsonAndroidAndIosScriptsIfNotContainRun
    | SourceSkips.ExpoConfigVersions
    | SourceSkips.ExpoConfigRuntimeVersionIfString
    | SourceSkips.EasJson
    | SourceSkips.Easignore
    | SourceSkips.AutolinkingConfigPaths
    | SourceSkips.PackageJsonScriptsAll
    | SourceSkips.GitIgnore,
};
