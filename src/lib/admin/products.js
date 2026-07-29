import {
  getFirestore, collection, doc, getDocs, getDoc, setDoc, deleteDoc,
} from 'firebase/firestore';
import { firebaseApp } from '../firebase.js';

/**
 * Firestore access for the admin panel. Deliberately DOM-free: the panel's view
 * layer lives in app.js. The public site reads the same collection at build
 * time through src/lib/products.js.
 */

const COLLECTION = 'products';

const db = getFirestore(firebaseApp());

/** Newest first. Products written before createdAt existed sort last. */
export async function listProducts() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ sku: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export async function skuExists(sku) {
  const existing = await getDoc(doc(db, COLLECTION, sku));
  return existing.exists();
}

/** createdAt is carried over when editing so the sort order stays stable. */
export async function saveProduct(sku, data, images, createdAt) {
  const now = Date.now();
  await setDoc(doc(db, COLLECTION, sku), {
    ...data,
    images,
    createdAt: createdAt ?? now,
    updatedAt: now,
  });
}

export async function deleteProduct(sku) {
  await deleteDoc(doc(db, COLLECTION, sku));
}
