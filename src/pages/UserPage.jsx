import { useEffect, useMemo, useReducer, useState } from "react";
import { collection, doc, onSnapshot } from "firebase/firestore";
import { useLocation, useNavigate } from "react-router-dom";
import LoadingSpinner from "../components/LoadingSpinner.jsx";
import MenuItemCard from "../components/MenuItemCard.jsx";
import OrderStatusView from "../components/OrderStatusView.jsx";
import { DEFAULT_MENU_CATEGORIES } from "../constants/menuCategories.js";
import { db } from "../firebase";

const ORDER_STORAGE_KEY = "poolCafeActiveOrderId";
const CHECKOUT_DRAFT_KEY = "poolCafeCheckoutDraft";
const TERMINAL_ORDER_STATUSES = new Set(["Selesai", "Dibatalkan"]);
const ACTIVE_ORDER_LOCK_MESSAGE =
  "Pesanan Anda masih diproses. Selesaikan atau batalkan terlebih dahulu sebelum membuat pesanan baru.";

const cartReducer = (state, action) => {
  switch (action.type) {
    case "ADD_ITEM": {
      const existingIndex = state.items.findIndex(
        (item) => item.id === action.payload.id
      );
      if (existingIndex !== -1) {
        const updatedItems = state.items.map((item, index) =>
          index === existingIndex
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
        return { items: updatedItems };
      }
      return { items: [...state.items, { ...action.payload, quantity: 1 }] };
    }
    case "UPDATE_QUANTITY": {
      const updatedItems = state.items
        .map((item) =>
          item.id === action.payload.id
            ? { ...item, quantity: Math.max(1, action.payload.quantity) }
            : item
        )
        .filter((item) => item.quantity > 0);
      return { items: updatedItems };
    }
    case "REMOVE_ITEM": {
      return {
        items: state.items.filter((item) => item.id !== action.payload.id),
      };
    }
    case "RESET":
      return { items: [] };
    default:
      return state;
  }
};

const currencyFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
});

const UserPage = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [menuItems, setMenuItems] = useState([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState("");
  const [menuSearch, setMenuSearch] = useState("");
  const [checkoutState, setCheckoutState] = useState({
    processing: false,
    error: "",
  });
  const [activeCategory, setActiveCategory] = useState("Semua");
  const [activeTab, setActiveTab] = useState("menu");
  const [activeOrderId, setActiveOrderId] = useState(() => {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(ORDER_STORAGE_KEY);
  });
  const [activeOrder, setActiveOrder] = useState(null);
  const [activeOrderLoading, setActiveOrderLoading] = useState(false);
  const [activeOrderError, setActiveOrderError] = useState("");

  const [cart, dispatch] = useReducer(cartReducer, { items: [] }, (initial) => {
    if (typeof window === "undefined") return initial;
    const stored = sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
    if (!stored) return initial;
    try {
      const parsed = JSON.parse(stored);
      return { items: parsed.cartItems ?? [] };
    } catch (err) {
      console.warn("Gagal memuat keranjang draft:", err);
      return initial;
    }
  });

  useEffect(() => {
    const menuRef = collection(db, "menu");

    const unsubscribe = onSnapshot(
      menuRef,
      (snapshot) => {
        const nextMenu = snapshot.docs
          .map((docSnapshot) => ({
            id: docSnapshot.id,
            ...docSnapshot.data(),
          }))
          .sort((a, b) => {
            const availabilityA = a.available === false ? 0 : 1;
            const availabilityB = b.available === false ? 0 : 1;
            if (availabilityA !== availabilityB) {
              return availabilityB - availabilityA;
            }

            const nameA = a.name?.toLowerCase() ?? "";
            const nameB = b.name?.toLowerCase() ?? "";
            return nameA.localeCompare(nameB);
          });
        setMenuItems(nextMenu);
        setMenuLoading(false);
      },
      (err) => {
        console.error("Gagal memuat menu:", err);
        setMenuError("Tidak dapat memuat menu saat ini. Silakan coba lagi.");
        setMenuLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!activeOrderId) {
      setActiveOrder(null);
      setActiveOrderError("");
      setActiveOrderLoading(false);
      return undefined;
    }

    setActiveOrderLoading(true);
    setActiveOrderError("");

    const orderRef = doc(db, "orders", activeOrderId);
    const unsubscribe = onSnapshot(
      orderRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          setActiveOrder(null);
          setActiveOrderError(
            "Pesanan tidak ditemukan. Mungkin telah selesai atau dibersihkan oleh sistem."
          );
          if (typeof window !== "undefined") {
            localStorage.removeItem(ORDER_STORAGE_KEY);
          }
          setActiveOrderId(null);
        } else {
          setActiveOrder({
            id: snapshot.id,
            ...snapshot.data(),
          });
        }
        setActiveOrderLoading(false);
      },
      (err) => {
        console.error("Gagal memuat status pesanan aktif:", err);
        setActiveOrderError(
          "Tidak dapat memuat status pesanan aktif. Coba muat ulang halaman."
        );
        setActiveOrderLoading(false);
      }
    );

    return () => unsubscribe();
  }, [activeOrderId]);

  const hasActiveOrder = Boolean(activeOrderId);
  const activeOrderStatus = activeOrder?.status ?? "";
  const orderHasTerminalStatus =
    !!activeOrderStatus && TERMINAL_ORDER_STATUSES.has(activeOrderStatus);
  const isOrderLocked = Boolean(hasActiveOrder && !orderHasTerminalStatus);
  const activeOrderStatusLabel = activeOrderStatus || "Sedang diproses";

  useEffect(() => {
    if (activeOrderId && isOrderLocked) {
      setActiveTab("status");
    }
  }, [activeOrderId, isOrderLocked]);

  useEffect(() => {
    if (!isOrderLocked) {
      setCheckoutState((previous) =>
        previous.error === ACTIVE_ORDER_LOCK_MESSAGE
          ? { ...previous, error: "" }
          : previous
      );
    }
  }, [isOrderLocked]);

  useEffect(() => {
    if (!location.state) return;

    if (location.state.orderLocked) {
      setActiveTab("status");
      setCheckoutState({
        processing: false,
        error: ACTIVE_ORDER_LOCK_MESSAGE,
      });
      navigate("/", { replace: true });
      return;
    }

    if (location.state.reopenCart) {
      setActiveTab("menu");
      navigate("/", { replace: true });
    }
  }, [location.state, navigate]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (cart.items.length === 0) {
      sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
      return;
    }

    sessionStorage.setItem(
      CHECKOUT_DRAFT_KEY,
      JSON.stringify({
        cartItems: cart.items,
      })
    );
  }, [cart.items]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!activeOrderId) return;
    localStorage.setItem(ORDER_STORAGE_KEY, activeOrderId);
  }, [activeOrderId]);

  const goToActiveOrder = () => {
    if (activeOrderId) {
      setActiveTab("status");
      return;
    }
    setCheckoutState({
      processing: false,
      error: "Belum ada pesanan aktif saat ini.",
    });
  };

  const handleBlockedOrderAction = () => {
    setCheckoutState({
      processing: false,
      error: ACTIVE_ORDER_LOCK_MESSAGE,
    });
    setActiveTab("status");
  };

  const handleAddToCart = (menuItem) => {
    if (isOrderLocked) {
      handleBlockedOrderAction();
      return;
    }
    if (menuItem?.available === false) {
      return;
    }

    dispatch({
      type: "ADD_ITEM",
      payload: menuItem,
    });
  };

  const handleUpdateQuantity = (itemId, quantity) => {
    if (quantity <= 0) {
      dispatch({ type: "REMOVE_ITEM", payload: { id: itemId } });
      return;
    }

    dispatch({ type: "UPDATE_QUANTITY", payload: { id: itemId, quantity } });
  };

  const handleRemoveItem = (itemId) => {
    dispatch({ type: "REMOVE_ITEM", payload: { id: itemId } });
  };

  const cartQuantities = useMemo(() => {
    return cart.items.reduce((accumulator, current) => {
      accumulator[current.id] = current.quantity;
      return accumulator;
    }, {});
  }, [cart.items]);

  const handleIncrementItem = (menuItem) => {
    if (isOrderLocked) {
      handleBlockedOrderAction();
      return;
    }
    if (menuItem?.available === false) return;
    const currentQuantity = cartQuantities[menuItem.id] ?? 0;
    if (currentQuantity === 0) {
      handleAddToCart(menuItem);
    } else {
      handleUpdateQuantity(menuItem.id, currentQuantity + 1);
    }
  };

  const handleDecrementItem = (menuItem) => {
    const currentQuantity = cartQuantities[menuItem.id] ?? 0;
    if (currentQuantity <= 1) {
      if (currentQuantity > 0) {
        handleRemoveItem(menuItem.id);
      }
    } else {
      handleUpdateQuantity(menuItem.id, currentQuantity - 1);
    }
  };

  const handleProceedToPayment = () => {
    if (isOrderLocked) {
      handleBlockedOrderAction();
      return;
    }
    if (cart.items.length === 0) {
      setCheckoutState({
        processing: false,
        error: "Keranjang masih kosong. Pilih menu terlebih dahulu.",
      });
      return;
    }

    setCheckoutState({ processing: true, error: "" });

    navigate("/checkout", {
      state: {
        cartItems: cart.items,
      },
    });

    setCheckoutState({ processing: false, error: "" });
  };

  const handleResetOrder = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem(ORDER_STORAGE_KEY);
      sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
    }
    setActiveOrderId(null);
    setActiveOrder(null);
    setActiveOrderError("");
    setActiveOrderLoading(false);
    setActiveTab("menu");
  };

  const keyword = menuSearch.trim().toLowerCase();
  const availableCategories = useMemo(() => {
    const normalizedDefaults = [];
    const seen = new Set();

    DEFAULT_MENU_CATEGORIES.forEach((category) => {
      const trimmed = category?.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) return;
      normalizedDefaults.push(trimmed);
      seen.add(key);
    });

    menuItems.forEach((item) => {
      const trimmed = item.category?.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) return;
      normalizedDefaults.push(trimmed);
      seen.add(key);
    });

    return normalizedDefaults;
  }, [menuItems]);

  const filteredMenuItems = menuItems.filter((item) => {
    const matchesKeyword =
      !keyword ||
      item.name?.toLowerCase().includes(keyword) ||
      item.category?.toLowerCase().includes(keyword);
    const matchesCategory =
      activeCategory === "Semua" ||
      (item.category ?? "").toLowerCase() === activeCategory.toLowerCase();

    return matchesKeyword && matchesCategory;
  });

  const cartItemCount = cart.items.reduce(
    (sum, item) => sum + item.quantity,
    0
  );
  const cartTotal = cart.items.reduce(
    (sum, item) => sum + (item.price ?? 0) * item.quantity,
    0
  );

  if (activeTab === "status") {
    return (
      <main className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-white">
        <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 pb-24 pt-6 sm:pt-10">
          <header className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-500 text-lg font-semibold text-white shadow-lg shadow-blue-200">
                🏊
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.35em] text-blue-400">
                  Kolam Renang Sedanten
                </p>
                <h1 className="mt-1 text-xl font-semibold text-slate-900">
                  Status Pesanan
                </h1>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("menu")}
              className="inline-flex items-center justify-center rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
            >
              Kembali ke Menu
            </button>
          </header>

          <div className="mt-8 flex-1">
            <OrderStatusView
              orderId={activeOrderId}
              onClear={handleResetOrder}
              onBackToMenu={() => {
                setActiveTab("menu");
              }}
            />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f3f7ff]">
      <div className="mx-auto w-full max-w-5xl px-4 pb-40 pt-0 sm:px-6 sm:pt-4">
        <header className="relative -mx-4 -mt-4 space-y-6 bg-white px-4 pb-8 pt-6 sm:-mx-6 sm:-mt-4 sm:px-6 sm:pt-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 sm:gap-4">
              <h1 className="text-[22px] font-semibold text-slate-900 sm:text-2xl">
                Kolam Renang Sedanten{" "}
              </h1>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={goToActiveOrder}
                disabled={!hasActiveOrder}
                className={`inline-flex items-center justify-center rounded-full border px-4 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 ${
                  hasActiveOrder
                    ? "border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100"
                    : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                }`}
              >
                Pesanan Saya
              </button>
              <button
                type="button"
                onClick={handleProceedToPayment}
                aria-label="Buka keranjang"
                disabled={checkoutState.processing || isOrderLocked}
                className={`relative inline-flex h-12 w-12 items-center justify-center text-slate-600 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 disabled:cursor-not-allowed disabled:text-slate-400 sm:h-14 sm:w-14 ${
                  checkoutState.processing || isOrderLocked ? "" : "hover:text-blue-600"
                }`}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className="h-6 w-6"
                >
                  <path d="M3 3h2l.4 2M7 13h10l2-6H5.4" />
                  <circle cx="9" cy="19" r="1.1" />
                  <circle cx="17" cy="19" r="1.1" />
                </svg>
                {cartItemCount > 0 ? (
                  <span className="absolute -top-2 -right-3 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#2f80ff] px-1 text-[10px] font-semibold text-white">
                    {cartItemCount}
                  </span>
                ) : null}
              </button>
            </div>
          </div>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-5 flex items-center text-blue-400">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="h-5 w-5"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </span>
            <input
              type="search"
              value={menuSearch}
              onChange={(event) => setMenuSearch(event.target.value)}
              placeholder="Cari menu..."
              className="h-14 w-full rounded-[26px] border border-transparent bg-[#f5f7ff] pl-14 pr-4 text-base text-slate-700 placeholder:text-slate-400 shadow-[0_18px_35px_rgba(15,23,42,0.08)] transition focus:border-blue-200 focus:outline-none focus:ring-4 focus:ring-blue-100"
            />
          </div>
        </header>

        {(isOrderLocked || activeOrderLoading || activeOrderError) && (
          <div className="mt-6 space-y-4">
            {isOrderLocked ? (
              <div className="gap-3 rounded-3xl border border-blue-200 bg-blue-50 px-5 py-4 text-sm text-blue-700 sm:flex sm:items-center sm:justify-between">
                <div>
                  <p className="text-base font-semibold text-blue-900">
                    Pesanan sedang diproses
                  </p>
                  <p className="mt-1">
                    Pesanan Anda berstatus{" "}
                    <span className="font-semibold text-blue-800">
                      {activeOrderStatusLabel}
                    </span>
                    . Tunggu sampai selesai untuk membuat pesanan baru.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={goToActiveOrder}
                  className="mt-3 inline-flex items-center justify-center rounded-full bg-blue-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:mt-0"
                >
                  Lihat status pesanan
                </button>
              </div>
            ) : null}
            {activeOrderLoading && hasActiveOrder ? (
              <p className="rounded-3xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-600">
                Memuat status pesanan terbaru...
              </p>
            ) : null}
            {activeOrderError ? (
              <p className="rounded-3xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">
                {activeOrderError}
              </p>
            ) : null}
          </div>
        )}

        <section className="mt-8 space-y-6">
          <div className="-mx-4 overflow-x-auto pb-2 sm:-mx-6">
            <div className="flex min-w-max gap-3 px-4 sm:px-6">
              {["Semua", ...availableCategories].map((category) => {
                const isActive = activeCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setActiveCategory(category)}
                    className={`whitespace-nowrap rounded-full px-5 py-2 text-sm font-semibold transition ${
                      isActive
                        ? "bg-blue-500 text-white shadow-lg shadow-blue-200"
                        : "bg-white text-slate-600 shadow-sm shadow-blue-100 hover:bg-blue-50"
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-6">
            {menuLoading ? (
              <LoadingSpinner label="Memuat menu..." />
            ) : menuError ? (
              <p className="rounded-3xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">
                {menuError}
              </p>
            ) : menuItems.length === 0 ? (
              <p className="rounded-3xl border border-dashed border-slate-200 bg-white p-6 text-sm text-slate-500">
                Menu belum tersedia. Silakan kembali beberapa saat lagi.
              </p>
            ) : filteredMenuItems.length === 0 ? (
              <p className="rounded-3xl border border-dashed border-slate-200 bg-white p-6 text-sm text-slate-500">
                Menu dengan kata kunci atau kategori tersebut tidak ditemukan.
              </p>
            ) : (
              <div className="grid gap-5">
                {filteredMenuItems.map((item) => (
                  <MenuItemCard
                    key={item.id}
                    item={item}
                    quantity={cartQuantities[item.id] ?? 0}
                    onAdd={handleIncrementItem}
                    onIncrement={handleIncrementItem}
                    onDecrement={handleDecrementItem}
                    disabled={isOrderLocked}
                  />
                ))}
              </div>
            )}
          </div>

          {checkoutState.error ? (
            <p className="rounded-3xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">
              {checkoutState.error}
            </p>
          ) : null}
        </section>
      </div>

      {cartItemCount > 0 ? (
        <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
          <div className="flex w-full max-w-xl items-center justify-between gap-4 rounded-[30px] bg-blue-500 px-6 py-5 text-white shadow-[0_35px_55px_-25px_rgba(29,78,216,0.6)]">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.4em] text-blue-100">
                {cartItemCount} item
              </p>
              <p className="text-2xl font-semibold">
                {currencyFormatter.format(cartTotal)}
              </p>
            </div>
            <button
              type="button"
              onClick={handleProceedToPayment}
              disabled={checkoutState.processing || isOrderLocked}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-semibold text-blue-600 shadow transition hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:cursor-not-allowed disabled:bg-white/70 disabled:text-blue-400"
            >
              {checkoutState.processing ? "Memproses..." : "Lihat Keranjang"}
              <span className="text-lg leading-none">→</span>
            </button>
          </div>
        </div>
      ) : null}
    </main>
  );
};

export default UserPage;
