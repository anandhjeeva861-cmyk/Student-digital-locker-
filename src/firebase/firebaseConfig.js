const readEnv = (key) => {
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    return import.meta.env[key] || '';
  }
  return '';
};

export const firebaseConfig = {
  apiKey: readEnv('VITE_FIREBASE_API_KEY'),
  authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: readEnv('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: readEnv('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: readEnv('VITE_FIREBASE_APP_ID'),
  measurementId: readEnv('VITE_FIREBASE_MEASUREMENT_ID'),
};

export const appCheckSiteKey = readEnv('VITE_FIREBASE_APP_CHECK_SITE_KEY');

export function hasFirebaseConfig(config = firebaseConfig) {
  return Boolean(
    config.apiKey
      && config.authDomain
      && config.projectId
      && config.storageBucket
      && config.messagingSenderId
      && config.appId
  );
}
