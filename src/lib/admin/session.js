import {
  getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged,
} from 'firebase/auth';
import { firebaseApp } from '../firebase.js';

const auth = getAuth(firebaseApp());

/** Runs handler(user) now and on every sign-in / sign-out. */
export const onSession = (handler) => onAuthStateChanged(auth, handler);

export const signIn = (email, password) =>
  signInWithEmailAndPassword(auth, email, password);

export const signOutNow = () => signOut(auth);

/** Bearer token for /api/publish, which re-checks the email server-side. */
export const idToken = () => auth.currentUser.getIdToken();
