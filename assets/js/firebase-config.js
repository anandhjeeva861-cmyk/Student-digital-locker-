(function () {
  const config = window.FIREBASE_CONFIG || {};

  window.FIREBASE_API_KEY = config.apiKey || '';
  window.FIREBASE_AUTH_DOMAIN = config.authDomain || '';
  window.FIREBASE_PROJECT_ID = config.projectId || '';
  window.FIREBASE_STORAGE_BUCKET = config.storageBucket || '';
  window.FIREBASE_MESSAGING_SENDER_ID = config.messagingSenderId || '';
  window.FIREBASE_APP_ID = config.appId || '';
  window.FIREBASE_MEASUREMENT_ID = config.measurementId || '';
  window.FIREBASE_APP_CHECK_SITE_KEY = config.appCheckSiteKey || '';
})();
