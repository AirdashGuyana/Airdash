
// This file is specifically for server-side Firebase initialization.
// It should only be imported in Server Components or API routes.

import { firebaseConfig } from '@/firebase/config';
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

// A separate initialization function for the server.
export function initializeFirebase() {
  if (!getApps().length) {
    // On the server, we always initialize with the config object.
    const firebaseApp = initializeApp(firebaseConfig);
    return getSdks(firebaseApp);
  } else {
    return getSdks(getApp());
  }
}

// Helper to get SDKs
function getSdks(firebaseApp: FirebaseApp) {
  const firestore = getFirestore(firebaseApp);
  // NOTE: Auth is not typically used on the server in this manner.
  // Server-side auth is usually handled via session cookies or ID tokens.
  return {
    firebaseApp,
    firestore,
  };
}
