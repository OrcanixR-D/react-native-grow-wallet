// The example runs the library straight from ../src, the way an app would
// use the installed package, without a build step.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const root = path.resolve(__dirname, '..');
const appModules = path.join(__dirname, 'node_modules');
// The library's dev copies of its peers (in ../node_modules, for type
// checks) must never be bundled: one React, from this app.
const peers = ['react', 'react-native', 'react-native-svg', 'react-native-webview'];
const escape = (s) => s.replace(/[/\\^$.*+?()[\]{}|]/g, '\\$&');

const config = getDefaultConfig(__dirname);
config.watchFolders = [root];
config.resolver.nodeModulesPaths = [appModules];
config.resolver.blockList = [
  ...[].concat(config.resolver.blockList ?? []),
  ...peers.map((p) => new RegExp(`^${escape(path.join(root, 'node_modules', p))}[/\\\\].*$`)),
];
config.resolver.extraNodeModules = Object.fromEntries(peers.map((p) => [p, path.join(appModules, p)]));
const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) =>
  name === 'react-native-grow-wallet'
    ? { type: 'sourceFile', filePath: path.join(root, 'src', 'index.ts') }
    : (resolveRequest ?? context.resolveRequest)(context, name, platform);

module.exports = config;
