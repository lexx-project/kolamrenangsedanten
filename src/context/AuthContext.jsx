import React, { createContext, useState, useEffect, useContext } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase"; // Impor auth dari firebase.js

// Buat Context
const AuthContext = createContext();

// Buat Hook untuk menggunakan context
export const useAuth = () => {
  return useContext(AuthContext);
};

// Buat Provider
export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true); // State loading untuk status auth

  useEffect(() => {
    // Listener ini akan berjalan saat status login berubah (login/logout)
    // dan saat pertama kali halaman dimuat
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user); // Set user yang sedang login (atau null jika logout)
      setLoading(false); // Selesai loading status auth awal
    });

    // Cleanup listener saat komponen di-unmount
    return unsubscribe;
  }, []); // Hanya jalankan sekali saat mounting

  // Nilai yang akan disediakan oleh context
  const value = {
    currentUser,
    loadingAuth: loading, // Ganti nama biar tidak bentrok
  };

  // Jangan render children sampai status auth selesai dicek
  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
