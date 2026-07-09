// Import the functions you need from the SDKs you need
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-app.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-app-check.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-storage.js";

// This script now relies on `firebase-config.js` to be loaded first.
// It reads the configuration from the global `window` object.

function isPlaceholder(value) {
  if (typeof value !== 'string') return true;
  const v = value.trim();
  return !v || v.startsWith('YOUR_') || v.startsWith('your-');
}

// Build the config object from global variables.
const firebaseConfig = {
  apiKey: window.FIREBASE_API_KEY,
  authDomain: window.FIREBASE_AUTH_DOMAIN,
  projectId: window.FIREBASE_PROJECT_ID,
  storageBucket: window.FIREBASE_STORAGE_BUCKET,
  messagingSenderId: window.FIREBASE_MESSAGING_SENDER_ID,
  appId: window.FIREBASE_APP_ID,
  measurementId: window.FIREBASE_MEASUREMENT_ID,
};

let auth = null;
let db = null;
let storage = null;

const hasRequiredConfig = ![
  firebaseConfig.apiKey,
  firebaseConfig.authDomain,
  firebaseConfig.projectId,
  firebaseConfig.appId,
].some(isPlaceholder);


if (!hasRequiredConfig) {
  // Expose nulls so dependent modules can fail gracefully.
  console.warn('[firebase-init] Firebase config is missing or still using placeholders in `.env`.');
  window.firebaseInitError = new Error('Firebase configuration is not set. Please add real Firebase credentials to `.env` and restart `npm run dev`.');
} else {
  // Initialize Firebase
  const app = initializeApp(firebaseConfig);

  // Initialize App Check (optional)
  try {
    const siteKey = window.FIREBASE_APP_CHECK_SITE_KEY;
    if (!isPlaceholder(siteKey)) {
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(siteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } else {
      console.info('[firebase-init] App Check site key is not configured. Skipping App Check initialization.');
    }
  } catch (e) {
    console.warn('[firebase-init] App Check initialization failed. Continuing without App Check.', e);
  }

  // Get Firebase services
  auth = getAuth(app);
  db = getFirestore(app);
  storage = getStorage(app);
}

window.firebaseAuth = auth;
window.firebaseDb = db;
window.firebaseStorage = storage;
export { auth, db, storage };
