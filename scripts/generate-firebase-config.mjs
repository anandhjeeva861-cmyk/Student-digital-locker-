import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(root, '.env');
const localEnvPath = resolve(root, '.env.local');
const outputPath = resolve(root, 'assets/js/firebase-config.generated.js');

function parseEnv(contents) {
  return Object.fromEntries(
    contents
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => {
        const index = line.indexOf('=');
        if (index === -1) return [line, ''];
        const key = line.slice(0, index).trim();
        let value = line.slice(index + 1).trim();
        if (value.endsWith(',')) value = value.slice(0, -1).trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }
        if (value.endsWith(',')) value = value.slice(0, -1).trim();
        return [key, value];
      })
  );
}

const baseEnv = existsSync(envPath) ? parseEnv(readFileSync(envPath, 'utf8')) : {};
const localEnv = existsSync(localEnvPath) ? parseEnv(readFileSync(localEnvPath, 'utf8')) : {};

function isTemplateValue(value) {
  if (typeof value !== 'string') return true;
  const normalized = value.trim().toLowerCase();
  return !normalized || normalized.startsWith('your-') || normalized.startsWith('your_');
}

const pick = (name) => {
  const keys = [`VITE_${name}`, `REACT_APP_${name}`];
  for (const key of keys) {
    if (localEnv[key] && !isTemplateValue(localEnv[key])) return localEnv[key];
  }
  for (const key of keys) {
    if (baseEnv[key]) return baseEnv[key];
  }
  return '';
};

const config = {
  apiKey: pick('FIREBASE_API_KEY'),
  authDomain: pick('FIREBASE_AUTH_DOMAIN'),
  projectId: pick('FIREBASE_PROJECT_ID'),
  storageBucket: pick('FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: pick('FIREBASE_MESSAGING_SENDER_ID'),
  appId: pick('FIREBASE_APP_ID'),
  measurementId: pick('FIREBASE_MEASUREMENT_ID'),
  appCheckSiteKey: pick('FIREBASE_APP_CHECK_SITE_KEY'),
};

writeFileSync(
  outputPath,
  `window.FIREBASE_CONFIG = ${JSON.stringify(config, null, 2)};\n`,
  'utf8'
);

const missing = ['apiKey', 'authDomain', 'projectId', 'appId'].filter((key) => !config[key]);
if (missing.length) {
  console.warn(
    `[firebase-config] Missing Firebase values in .env: ${missing.join(', ')}. ` +
      'The app will run locally, but Firebase features need real credentials.'
  );
} else {
  console.log('[firebase-config] Generated assets/js/firebase-config.generated.js');
}
