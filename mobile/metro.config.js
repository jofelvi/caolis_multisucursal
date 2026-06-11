// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Excluir 'module' de resolverMainFields para evitar que Metro use el build
// de ES modules (dist/es/) de paquetes como react-i18next, que usan imports
// con extensión .js que Metro no puede resolver correctamente.
config.resolver.resolverMainFields = ['react-native', 'browser', 'main'];

module.exports = config;
