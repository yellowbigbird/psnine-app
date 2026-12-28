const { getDefaultConfig } = require('expo/metro-config');
const { createPsnineProxy } = require('./server/psnineProxy.cjs');
const { createAuth } = require('./server/auth.cjs');

const config = getDefaultConfig(__dirname);
const enhanceMiddleware = config.server.enhanceMiddleware;

config.server.enhanceMiddleware = (middleware, metroServer) => {
  const enhanced = enhanceMiddleware ? enhanceMiddleware(middleware, metroServer) : middleware;
  const auth = createAuth();
  const proxy = createPsnineProxy(auth);
  return (req, res, next) => auth.middleware(req, res, () => proxy(req, res, () => enhanced(req, res, next)));
};

module.exports = config;
