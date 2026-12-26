'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const MARKER = '.ssr-education-fallback.json';

function resolveOrigin(env) {
  const cloud = env.RAILWAY_PUBLIC_DOMAIN
    ? 'https://' + env.RAILWAY_PUBLIC_DOMAIN.trim()
    : '';
  const explicit = env.SSR_EDUCATION_FRONTEND_ORIGIN || '';
  if (!cloud && !explicit) {
    throw new Error('Set SSR_EDUCATION_FRONTEND_ORIGIN=http://127.0.0.1:5001 for local security testing. Railway uses RAILWAY_PUBLIC_DOMAIN.');
  }
  const u = new URL(cloud || explicit);
  if (u.username || u.password || u.pathname !== '/' || u.search || u.hash) {
    throw new Error('Frontend origin must be a bare HTTP(S) origin.');
  }
  if (cloud) {
    if (u.protocol !== 'https:' || !u.hostname || (explicit && new URL(explicit).origin !== u.origin)) {
      throw new Error('Railway frontend origin does not match the backend public domain.');
    }
  } else if (u.origin !== 'http://127.0.0.1:5001') {
    throw new Error('Local fallback builds are limited to the security-test backend at 127.0.0.1:5001.');
  }
  return u.origin;
}

function validateOutput(dir) {
  if (!fs.statSync(path.join(dir, 'index.html')).isFile()) {
    throw new Error('Vite did not produce index.html.');
  }
  let fileCount = 0;
  function walk(current) {
    for (const item of fs.readdirSync(current, { withFileTypes: true })) {
      if (item.isSymbolicLink() || item.name.startsWith('.') ||
          /\.(?:map|bak|pem|key|pfx|p12|env)$/i.test(item.name)) {
        throw new Error('Unexpected private, backup, source-map or linked file in frontend output: ' + item.name);
      }
      const full = path.join(current, item.name);
      if (item.isDirectory()) walk(full);
      else if (item.isFile()) fileCount++;
      else throw new Error('Unsupported frontend output entry.');
    }
  }
  walk(dir);
  return fileCount;
}

function main() {
  const origin = resolveOrigin(process.env);
  const backend = path.resolve(__dirname, '..');
  const frontend = path.join(backend, 'frontend');
  const out = path.join(backend, 'education-fallback-dist');
  const vite = path.join(frontend, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!fs.existsSync(vite)) throw new Error('Frontend Vite is not installed. Install the locked frontend dependencies first.');
  if (fs.existsSync(out)) {
    if (!fs.lstatSync(out).isDirectory() || fs.lstatSync(out).isSymbolicLink()) {
      throw new Error('Fallback output path is not a safe generated directory.');
    }
    if (fs.readdirSync(out).length && !fs.existsSync(path.join(out, MARKER))) {
      throw new Error('Fallback output directory contains unmarked files. Inspect and rename this generated directory before rebuilding.');
    }
  }

  // The existing Education API reads this public VITE_ variable. Vite
  // process env values override local frontend .env production values.
  const env = {
    ...process.env,
    VITE_EDUCATION_API_URL: origin,
    VITE_API_URL: origin
  };
  const build = spawnSync(process.execPath, [vite, 'build', '--outDir', out, '--emptyOutDir'], {
    cwd: frontend,
    env,
    stdio: 'inherit'
  });
  if (build.error) throw build.error;
  if (build.status !== 0) throw new Error('Frontend build failed. Keep the current backend deployment.');
  const count = validateOutput(out);
  fs.writeFileSync(path.join(out, MARKER), JSON.stringify({ version: 1, origin }) + '\n');
  console.log('SSR Education fallback built: ' + count + ' public files; origin ' + origin);
}

if (require.main === module) {
  try { main(); } catch (error) {
    console.error('EDUCATION FALLBACK BUILD FAILED:', error.message);
    process.exitCode = 1;
  }
}
module.exports = { resolveOrigin, validateOutput, MARKER };
