import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
// Impor getAuth
import { getAuth } from "firebase/auth";

// TODO: Ganti nilai konfigurasi berikut dengan kredensial proyek Firebase Anda sendiri.
const firebaseConfig = {
  apiKey: "AIzaSyCqaLwzfe6KYq2TSXxDGesWjia4wkD-VhI", // Anda sudah mengisi ini
  authDomain: "kolamrenangsedanten-22ec4.firebaseapp.com", // Anda sudah mengisi ini
  projectId: "kolamrenangsedanten-22ec4", // Anda sudah mengisi ini
  storageBucket: "kolamrenangsedanten-22ec4.firebasestorage.app", // Anda sudah mengisi ini
  messagingSenderId: "978375290519", // Anda sudah mengisi ini
  appId: "1:978375290519:web:e5549b4772e4d52302c3d2", // Anda sudah mengisi ini
  measurementId: "G-86131H549K", // Anda sudah mengisi ini
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const storage = getStorage(app);
// Ekspor instance auth
export const auth = getAuth(app);
