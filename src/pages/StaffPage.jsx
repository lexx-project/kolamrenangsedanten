import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom"; // Impor useNavigate
import { signOut } from "firebase/auth"; // Impor signOut
import { auth } from "../firebase"; // Impor auth
import MenuManagement from "../components/MenuManagement.jsx";
import OrderManagement from "../components/OrderManagement.jsx";
import PromoManagement from "../components/PromoManagement.jsx";

const menuSections = [
  {
    key: "orders",
    label: "Antrian Pesanan",
    description: "Pantau dan ubah status pesanan pelanggan.",
  },
  {
    key: "menu",
    label: "Kelola Menu",
    description: "Tambah atau sesuaikan daftar hidangan & minuman.",
  },
  {
    key: "promos",
    label: "Voucher & Promo",
    description: "Atur kode promo dan diskon pelanggan.",
  },
];

const StaffPage = () => {
  const [activeTab, setActiveTab] = useState("orders");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate(); // Hook untuk navigasi

  const handleLogout = async () => {
    try {
      await signOut(auth);
      // Logout berhasil, Firebase listener di AuthContext akan menangani
      // perubahan state currentUser. Redirect tidak diperlukan secara eksplisit
      // karena PrivateRoute akan otomatis redirect ke /login.
      // Namun, bisa ditambahkan jika ingin lebih eksplisit:
      // navigate('/login');
    } catch (error) {
      console.error("Gagal logout:", error);
      // Ganti alert() dengan UI notifikasi yang lebih baik jika memungkinkan
      alert("Gagal keluar. Silakan coba lagi.");
    }
  };

  const content = useMemo(() => {
    if (activeTab === "menu") return <MenuManagement />;
    if (activeTab === "promos") return <PromoManagement />;
    return <OrderManagement />;
  }, [activeTab]);

  const renderSidebarNav = (variant = "desktop") => (
    <nav className="space-y-2">
      {menuSections.map((item) => {
        const isActive = activeTab === item.key;
        const activeStyles =
          variant === "mobile"
            ? "bg-blue-500 text-white shadow-lg shadow-blue-200"
            : "bg-blue-500 text-white shadow-lg shadow-blue-200";
        const inactiveStyles =
          variant === "mobile"
            ? "text-slate-600 hover:bg-blue-50"
            : "text-slate-600 hover:bg-blue-50";

        return (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              setActiveTab(item.key);
              if (variant === "mobile") {
                setSidebarOpen(false);
              }
            }}
            className={`w-full rounded-2xl px-4 py-3 text-left transition ${
              isActive ? activeStyles : `bg-white ${inactiveStyles}`
            }`}
          >
            <p className="text-sm font-semibold">{item.label}</p>
            <p
              className={`text-xs ${
                isActive ? "text-blue-100" : "text-slate-400"
              }`}
            >
              {item.description}
            </p>
          </button>
        );
      })}
    </nav>
  );

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-700 pb-16 pt-6 lg:pt-12">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4">
        <header className="flex items-center justify-between rounded-3xl border border-white/10 bg-white/10 px-5 py-4 text-white backdrop-blur">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-blue-100">
              Staff Menu
            </p>
            <h1 className="mt-1 text-2xl font-semibold">
              Panel Operasional Kafe
            </h1>
          </div>
          {/* Tombol Logout di header untuk layar besar */}
          <button
            type="button"
            onClick={handleLogout}
            className="hidden rounded-xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 lg:inline-block"
          >
            Keluar
          </button>
          {/* Tombol burger untuk mobile */}
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-white transition hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 lg:hidden"
            aria-label="Buka navigasi"
          >
            <span className="space-y-1.5">
              <span className="block h-0.5 w-6 bg-current" />
              <span className="block h-0.5 w-6 bg-current" />
              <span className="block h-0.5 w-6 bg-current" />
            </span>
          </button>
        </header>

        <section className="space-y-4 text-sm text-slate-200">
          <p>
            Kelola operasional harian kafe dari dashboard ini. Gunakan panel
            navigasi untuk berpindah antara pesanan, menu, dan promo.
          </p>
        </section>

        <div className="relative flex flex-col gap-8 rounded-3xl bg-white shadow-2xl shadow-slate-900/30 lg:flex-row">
          {/* Sidebar Desktop */}
          <aside className="hidden w-72 flex-col justify-between border-r border-slate-200 bg-slate-50 p-6 lg:flex">
            {renderSidebarNav()}
            {/* Tombol Logout di sidebar desktop */}
            <button
              type="button"
              onClick={handleLogout}
              className="mt-6 w-full rounded-xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
            >
              Keluar
            </button>
          </aside>

          {/* Konten Utama */}
          <section className="flex-1 space-y-6 p-6 lg:p-10">{content}</section>
        </div>

        {/* Sidebar Mobile */}
        {sidebarOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            {/* Overlay */}
            <div
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => setSidebarOpen(false)}
              aria-hidden="true"
            />
            {/* Konten Sidebar */}
            <div className="relative ml-auto flex h-full w-72 flex-col bg-white p-6 shadow-2xl">
              <div className="mb-4 flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-700">
                  Navigasi Staff
                </p>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                  aria-label="Tutup navigasi"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className="h-4 w-4"
                  >
                    <path
                      fillRule="evenodd"
                      d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>
              </div>
              {renderSidebarNav("mobile")}
              {/* Tombol Logout di sidebar mobile */}
              <button
                type="button"
                onClick={handleLogout}
                className="mt-auto w-full rounded-xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
              >
                Keluar
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
};

export default StaffPage;
