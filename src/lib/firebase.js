import { initializeApp, getApp, getApps } from 'firebase/app';
import { FIREBASE_CONFIG } from '../config.js';

/**
 * Shared app instance. Used by the build (to read products) and by the admin
 * panel (auth, writes, uploads).
 *
 * Auth and Storage are deliberately NOT imported here: this module runs during
 * the build, and pulling them in would drag both SDKs into the server bundle for
 * no reason. The admin panel imports them directly and passes this app.
 */
export function firebaseApp() {
  return getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
}
