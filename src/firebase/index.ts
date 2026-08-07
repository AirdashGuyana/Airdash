'use client';

import { firebaseConfig } from '@/firebase/config';
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore'

// IMPORTANT: DO NOT MODIFY THIS FUNCTION DIRECTLY EXCEPT FOR LOCAL OVERRIDES
export function initializeFirebase() {
  if (!getApps().length) {
    let firebaseApp;

    // Check if user set a custom config in local storage
    let customConfig = null;
    if (typeof window !== 'undefined') {
      try {
        const stored = window.localStorage.getItem('custom_firebase_config');
        if (stored) {
          customConfig = JSON.parse(stored);
        }
      } catch (e) {
        console.error('Failed to parse custom firebase config', e);
      }
    }

    if (customConfig) {
      try {
        firebaseApp = initializeApp(customConfig);
        return getSdks(firebaseApp);
      } catch (e) {
        console.error('Initialization with custom firebase config failed, falling back', e);
      }
    }

    // Important! initializeApp() is called without any arguments because Firebase App Hosting
    // integrates with the initializeApp() function to provide the environment variables needed to
    // populate the FirebaseOptions in production. It is critical that we attempt to call initializeApp()
    // without arguments.
    try {
      // Attempt to initialize via Firebase App Hosting environment variables
      firebaseApp = initializeApp();
    } catch (e) {
      // Only warn in production because it's normal to use the firebaseConfig to initialize
      // during development
      if (process.env.NODE_ENV === "production") {
        console.warn('Automatic initialization failed. Falling back to firebase config object.', e);
      }
      firebaseApp = initializeApp(firebaseConfig);
    }

    return getSdks(firebaseApp);
  }

  // If already initialized, return the SDKs with the already initialized App
  return getSdks(getApp());
}

export function getSdks(firebaseApp: FirebaseApp) {
  const auth = getAuth(firebaseApp);
  const db = getFirestore(firebaseApp);

  return {
    firebaseApp,
    auth,
    firestore: db,
  };
}

export * from './provider';
export * from './client-provider';
export * from './firestore/use-collection';
export * from './firestore/use-doc';
export * from './non-blocking-updates';
export * from './non-blocking-login';
export * from './errors';
export * from './error-emitter';
