// ─── Firebase Core Configuration ──────────────────────────────────────────
// Initialize Firebase app with project credentials.
// Replace the placeholder config object below with your actual Firebase
// project credentials from: https://console.firebase.google.com/
//
// REQUIRED Firestore Rules (paste in Firebase console):
// rules_version = '2';
// service cloud.firestore {
//   match /databases/{database}/documents {
//     match /users/{uid} {
//       allow read: if request.auth != null;
//       allow write: if request.auth.uid == uid;
//     }
//     match /reports/{reportId} {
//       allow read: if request.auth != null;
//       allow create: if request.auth != null;
//       allow update, delete: if request.auth.uid == resource.data.reporterId
//         || get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin';
//     }
//     match /matches/{matchId} {
//       allow read, write: if request.auth != null;
//     }
//     match /chats/{chatId} {
//       allow read, write: if request.auth != null
//         && request.auth.uid in resource.data.participantIds;
//       match /messages/{messageId} {
//         allow read, write: if request.auth != null;
//       }
//     }
//   }
// }

import { initializeApp, FirebaseApp } from 'firebase/app';
import { getAuth, Auth } from 'firebase/auth';
import {
  getFirestore,
  Firestore,
  enableIndexedDbPersistence,
  initializeFirestore,
  CACHE_SIZE_UNLIMITED,
} from 'firebase/firestore';
import { getStorage, FirebaseStorage } from 'firebase/storage';

// ── Replace with your Firebase project config ──
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'YOUR_API_KEY',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'YOUR_PROJECT.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'YOUR_PROJECT_ID',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'YOUR_PROJECT.appspot.com',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || 'YOUR_SENDER_ID',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || 'YOUR_APP_ID',
};

export const isMockMode = !import.meta.env.VITE_FIREBASE_API_KEY ||
  import.meta.env.VITE_FIREBASE_API_KEY === 'YOUR_FIREBASE_API_KEY' ||
  import.meta.env.VITE_FIREBASE_API_KEY === 'YOUR_API_KEY';

// Initialize Firebase App
const app: FirebaseApp = initializeApp(firebaseConfig);

// Initialize Firestore with offline persistence settings
const db: Firestore = initializeFirestore(app, {
  cacheSizeBytes: CACHE_SIZE_UNLIMITED,
});

// Enable offline persistence (IndexedDB) for free offline support
if (!isMockMode) {
  enableIndexedDbPersistence(db).catch((err) => {
    if (err.code === 'failed-precondition') {
      console.warn('[Firestore] Multiple tabs open — offline only in one tab at a time.');
    } else if (err.code === 'unimplemented') {
      console.warn('[Firestore] Browser does not support IndexedDB persistence.');
    }
  });
}

const auth: Auth = getAuth(app);
const storage: FirebaseStorage = getStorage(app);

export { app, db, auth, storage };

