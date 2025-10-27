import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext"; // Impor hook useAuth
import LoadingSpinner from "./LoadingSpinner"; // Bisa gunakan spinner Anda

const PrivateRoute = ({ children }) => {
  const { currentUser, loadingAuth } = useAuth(); // Dapatkan user & status loading
  const location = useLocation();

  if (loadingAuth) {
    // Jika status auth masih loading, tampilkan spinner
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoadingSpinner label="Memeriksa otentikasi..." />
      </div>
    );
  }

  if (!currentUser) {
    // Jika tidak ada user yang login, arahkan ke halaman login
    // Simpan lokasi saat ini agar bisa kembali setelah login
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Jika user sudah login, tampilkan children (halaman yang diminta)
  return children;
};

export default PrivateRoute;
