'use strict';

const fs = require('node:fs');
const path = require('node:path');

function expectedOrigin(env) {
  if (env.NODE_ENV === 'test') return 'http://127.0.0.1:5001';
  if (!env.RAILWAY_PUBLIC_DOMAIN) return null;
  try { return new URL('https://' + env.RAILWAY_PUBLIC_DOMAIN.trim()).origin; }
  catch { return null; }
}

function publicPath(req) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return null;
  let decoded;
  try { decoded = decodeURIComponent(req.path); } catch { return null; }
  // Never turn API requests, the original root health response, hidden
  // files or source maps into static frontend responses.
  if (decoded === '/' || /^\/api(?:\/|$)/i.test(decoded) ||
      decoded.split('/').some(segment => segment.startsWith('.')) ||
      /\.(?:map|bak|pem|key|pfx|p12|env)$/i.test(decoded) ||
      decoded.includes('\\')) return null;
  return decoded;
}

function isEducationPage(req) {
  const p = publicPath(req);
  return !!p && /^\/education(?:\/|$)/i.test(p) &&
    !path.posix.extname(p) && !!req.accepts('html');
}

function mountEducationFrontend(app, options = {}) {
  const env = options.env || process.env;
  const logger = options.logger || console;
  const dir = options.dir || path.join(__dirname, 'education-fallback-dist');
  const index = path.join(dir, 'index.html');
  if (env.SSR_EDUCATION_FRONTEND_ENABLED === 'false') return false;
  const expected = expectedOrigin(env);
  try {
    const marker = JSON.parse(fs.readFileSync(path.join(dir, '.ssr-education-fallback.json'), 'utf8'));
    if (!expected || marker.version !== 1 || marker.origin !== expected ||
        !fs.statSync(index).isFile()) {
      throw new Error('missing or mismatched frontend build');
    }
  } catch {
    logger.warn('SSR EDUCATION FRONTEND NOT ENABLED: no matching fallback build. Existing API routes remain available.');
    return false;
  }

  const express = options.express || require('express');
  const servePublicFiles = express.static(dir, {
    index: false,
    redirect: false,
    dotfiles: 'deny',
    fallthrough: true,
    maxAge: 0,
    setHeaders(res, file) {
      if (file === index) res.setHeader('Cache-Control', 'no-store');
    }
  });

  app.use((req, res, next) => {
    if (!publicPath(req)) return next();
    return servePublicFiles(req, res, next);
  });

  // BrowserRouter fallback for education pages only. Unknown APIs,
  // non-HTML requests and missing JS/CSS assets keep their 404 behavior.
  app.use((req, res, next) => {
    if (!isEducationPage(req)) return next();
    res.set('Cache-Control', 'no-store');
    return res.sendFile(index, error => {
      if (error) next(error);
    });
  });

  logger.log('SSR EDUCATION FRONTEND READY: /education/login');
  return true;
}

module.exports = mountEducationFrontend;
module.exports.publicPath = publicPath;
module.exports.isEducationPage = isEducationPage;
module.exports.expectedOrigin = expectedOrigin;
