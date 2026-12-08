import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAnalytics, isSupported } from 'firebase/analytics';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyDA6VpO-pxbPWp1TRAvhZQyDfZDv5mjYJs',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'openbiin.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'openbiin',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'openbiin.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '696499603272',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:696499603272:web:8249fc15d69fa026c5957d',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-JDZNPHDDX7',
};

const isConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
const app = isConfigured ? initializeApp(firebaseConfig) : null;

const recaptchaSiteKey =
  import.meta.env.VITE_RECAPTCHA_SITE_KEY || '6Lcnk5AtAAAAAOHHUjxa_y9f01ZV6nnDyQ_j7vw3';

if (app && recaptchaSiteKey) {
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(recaptchaSiteKey),
    isTokenAutoRefreshEnabled: true,
  });
}

export const db = app ? getFirestore(app) : null;
export let analytics = null;

if (app && firebaseConfig.measurementId) {
  isSupported().then((supported) => {
    if (supported) {
      analytics = getAnalytics(app);
    }
  });
}
