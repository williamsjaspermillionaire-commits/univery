const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const sharedSourceRoot = path.resolve(projectRoot, "..", "src");
const config = getDefaultConfig(projectRoot);

config.watchFolders = [sharedSourceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(projectRoot, "..", "node_modules"),
];

module.exports = config;
