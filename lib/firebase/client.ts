import { getApp,getApps,initializeApp } from 'firebase/app';
import { getAuth,GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getDatabase } from 'firebase/database';
// Opt in only after the existing Google Web client accepts the new callback.
const brandedHost = 'www.vayrox.online';
const authDomain = typeof window !== 'undefined' && window.location.hostname === brandedHost && process.env.NEXT_PUBLIC_VAYROX_BRANDED_AUTH === 'true' && process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID === 'erprise-app' ? brandedHost : process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
const config={apiKey:process.env.NEXT_PUBLIC_FIREBASE_API_KEY,authDomain,projectId:process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,storageBucket:process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,messagingSenderId:process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,appId:process.env.NEXT_PUBLIC_FIREBASE_APP_ID,measurementId:process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,databaseURL:process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL};
export const firebaseConfigured=Boolean(config.apiKey&&config.projectId);
export const firebaseApp=firebaseConfigured?(getApps().length?getApp():initializeApp(config)):null;
export const auth=firebaseApp?getAuth(firebaseApp):null;
export const db=firebaseApp?getFirestore(firebaseApp):null;
export const realtimeDb=firebaseApp?getDatabase(firebaseApp):null;
export const googleProvider=new GoogleAuthProvider();
