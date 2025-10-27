import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../firebase"; // Impor auth
import { useAuth } from "../context/AuthContext"; // Impor hook useAuth

const LoginPage = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false); // State untuk toggle show password
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { currentUser } = useAuth(); // Dapatkan info user saat ini

  // Jika sudah login, redirect ke staff page
  if (currentUser) {
    navigate("/staff", { replace: true });
    return null; // Return null agar tidak merender form
  }

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await signInWithEmailAndPassword(auth, email, password);
      // Login berhasil, Firebase listener di AuthContext akan menangani
      // perubahan state currentUser, dan ProtectedRoute akan mengizinkan akses
      navigate("/staff"); // Arahkan ke panel staff
    } catch (err) {
      console.error("Login Gagal:", err);
      // Berikan pesan error yang lebih user-friendly
      if (
        err.code === "auth/invalid-credential" ||
        err.code === "auth/invalid-email" ||
        err.code === "auth/wrong-password"
      ) {
        setError("Email atau kata sandi salah.");
      } else {
        setError("Terjadi kesalahan saat mencoba masuk.");
      }
      setLoading(false);
    }
    // Tidak perlu setLoading(false) di sini jika sukses, karena akan redirect
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-100 to-blue-50 px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl shadow-blue-100">
        <h1 className="mb-6 text-center text-3xl font-semibold text-slate-800">
          Login Staf
        </h1>
        <form onSubmit={handleLogin} className="space-y-5">
          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-600">
              {error}
            </p>
          )}
          <div>
            <label
              htmlFor="email"
              className="mb-1 block text-sm font-medium text-slate-600"
            >
              Email
            </label>
            <input
              type="email"
              id="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="example@mail.com"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-base text-slate-900 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div>
            <label
              htmlFor="password"
              className="mb-1 block text-sm font-medium text-slate-600"
            >
              Kata Sandi
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"} // Toggle type berdasarkan state
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 pr-12 text-base text-slate-900 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)} // Toggle state
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 focus:outline-none"
                aria-label={
                  showPassword
                    ? "Sembunyikan kata sandi"
                    : "Tampilkan kata sandi"
                }
              >
                {showPassword ? (
                  // Ikon mata tertutup
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={1.5}
                    stroke="currentColor"
                    className="h-5 w-5"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3.981 8.75C4.454 10.824 5.85 12.5 7.75 12.5c1.9 0 3.296-1.676 3.769-3.75M10.5 12.5c0 1.9-1.396 3.296-3.75 3.769M12 17.25c-2.485 0-4.5-1.995-4.5-4.475 0-2.48 2.015-4.5 4.5-4.5s4.5 2.02 4.5 4.5c0 2.48-2.015 4.475-4.5 4.475ZM12 17.25c-2.485 0-4.5-1.995-4.5-4.475 0-2.48 2.015-4.5 4.5-4.5s4.5 2.02 4.5 4.5c0 2.48-2.015 4.475-4.5 4.475Z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 17.25c-2.485 0-4.5-1.995-4.5-4.475 0-2.48 2.015-4.5 4.5-4.5s4.5 2.02 4.5 4.5c0 2.48-2.015 4.475-4.5 4.475Z"
                    />
                  </svg>
                ) : (
                  // Ikon mata terbuka
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={1.5}
                    stroke="currentColor"
                    className="h-5 w-5"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.969 7.114a1.012 1.012 0 010 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.969-7.114z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                )}
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-blue-500 px-5 py-3 text-base font-semibold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {loading ? "Memproses..." : "Masuk"}
          </button>
        </form>
      </div>
    </div>
  );
};

export default LoginPage;
