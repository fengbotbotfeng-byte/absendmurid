// firebase.js — konfigurasi dan inisialisasi Firebase
// PENTING: apiKey di klien Firebase memang publik (bukan rahasia).
// Keamanan sebenarnya ada di Firestore Security Rules + Firebase Auth.
// Jangan pernah menaruh service account key / admin SDK di kode klien.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, signInWithEmailAndPassword, signOut, sendPasswordResetEmail,
  setPersistence, browserLocalPersistence, browserSessionPersistence,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDm6weWPTdPkFN864pGFSiMCSGQ9soSnU0",
  authDomain: "absen-de5a0.firebaseapp.com",
  projectId: "absen-de5a0",
  storageBucket: "absen-de5a0.firebasestorage.app",
  messagingSenderId: "164294577969",
  appId: "1:164294577969:web:fe982c2348497d9bd8aa10",
  measurementId: "G-Y3L48VLDK4"
};

const app  = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db   = getFirestore(app);

export {
  app, auth, db,
  signInWithEmailAndPassword, signOut, sendPasswordResetEmail,
  setPersistence, browserLocalPersistence, browserSessionPersistence,
  onAuthStateChanged,
  doc, getDoc, setDoc, serverTimestamp
};