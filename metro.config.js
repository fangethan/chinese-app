// The dictionaries ship as files (assets), not as code: an update then sends them only when they change.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('dict');
module.exports = config;
