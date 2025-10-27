import { addDoc, collection, doc, getDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { db } from '../firebase';

const ORDER_STORAGE_KEY = 'poolCafeActiveOrderId';
const CHECKOUT_DRAFT_KEY = 'poolCafeCheckoutDraft';
const TERMINAL_ORDER_STATUSES = new Set(['Selesai', 'Dibatalkan']);
const ACTIVE_ORDER_LOCK_MESSAGE =
  'Pesanan Anda masih diproses. Selesaikan atau batalkan terlebih dahulu sebelum membuat pesanan baru.';

const currencyFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
});

const CheckoutPage = () => {
  const navigate = useNavigate();
  const { state } = useLocation();

  let draftData = null;
  if (typeof window !== 'undefined' && !state?.cartItems) {
    const stored = sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
    if (stored) {
      try {
        draftData = JSON.parse(stored);
      } catch (err) {
        console.warn('Gagal membaca draft checkout:', err);
      }
    }
  }

  const cartItems = state?.cartItems ?? draftData?.cartItems ?? [];
  const initialCustomer = state?.customer ?? draftData?.customer ?? { name: '', notes: '' };

  const [customerName, setCustomerName] = useState(initialCustomer.name ?? '');
  const [customerNotes, setCustomerNotes] = useState(initialCustomer.notes ?? '');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [voucherCode, setVoucherCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [voucherError, setVoucherError] = useState('');
  const [promos, setPromos] = useState([]);
  const [loadingPromos, setLoadingPromos] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [formError, setFormError] = useState('');
  const [checkingExistingOrder, setCheckingExistingOrder] = useState(true);
  const [hasActiveOrderLock, setHasActiveOrderLock] = useState(false);

  useEffect(() => {
    if (!cartItems.length) {
      navigate('/', { replace: true });
    }
  }, [cartItems.length, navigate]);

  useEffect(() => {
    let isMounted = true;

    const verifyExistingOrder = async () => {
      if (typeof window === 'undefined') {
        if (isMounted) {
          setCheckingExistingOrder(false);
        }
        return;
      }

      const storedOrderId = localStorage.getItem(ORDER_STORAGE_KEY);
      if (!storedOrderId) {
        if (isMounted) {
          setHasActiveOrderLock(false);
          setCheckingExistingOrder(false);
        }
        return;
      }

      try {
        const orderRef = doc(db, 'orders', storedOrderId);
        const orderSnapshot = await getDoc(orderRef);
        if (!isMounted) return;

        if (!orderSnapshot.exists()) {
          localStorage.removeItem(ORDER_STORAGE_KEY);
          setHasActiveOrderLock(false);
        } else {
          const status = orderSnapshot.data()?.status ?? '';
          if (!status || !TERMINAL_ORDER_STATUSES.has(status)) {
            setHasActiveOrderLock(true);
            navigate('/', {
              replace: true,
              state: { orderLocked: true },
            });
          } else {
            setHasActiveOrderLock(false);
          }
        }
      } catch (error) {
        console.error('Gagal memeriksa pesanan aktif:', error);
      } finally {
        if (isMounted) {
          setCheckingExistingOrder(false);
        }
      }
    };

    verifyExistingOrder();

    return () => {
      isMounted = false;
    };
  }, [navigate]);

  useEffect(() => {
    const promoRef = collection(db, 'promos');
    const unsubscribe = onSnapshot(
      promoRef,
      (snapshot) => {
        const nextPromos = snapshot.docs.map((promoDoc) => ({
          id: promoDoc.id,
          ...promoDoc.data(),
        }));
        setPromos(nextPromos);
        setLoadingPromos(false);
      },
      (err) => {
        console.error('Gagal memuat promo:', err);
        setLoadingPromos(false);
      },
    );

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!cartItems.length) {
      sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
      return;
    }
    sessionStorage.setItem(
      CHECKOUT_DRAFT_KEY,
      JSON.stringify({
        cartItems,
        customer: {
          name: customerName,
          notes: customerNotes,
        },
      }),
    );
  }, [cartItems, customerName, customerNotes]);

  const subtotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + (item.price ?? 0) * item.quantity, 0),
    [cartItems],
  );

  const discountAmount = useMemo(() => {
    if (!appliedPromo) return 0;

    if (appliedPromo.discountType === 'percentage') {
      const percentageCut = Math.round((appliedPromo.discountValue / 100) * subtotal);
      return Math.min(subtotal, percentageCut);
    }

    return Math.min(subtotal, appliedPromo.discountValue ?? 0);
  }, [appliedPromo, subtotal]);

  const finalTotal = Math.max(0, subtotal - discountAmount);

  const handleApplyVoucher = () => {
    if (!voucherCode.trim()) {
      setVoucherError('Masukkan kode voucher terlebih dahulu.');
      setAppliedPromo(null);
      return;
    }

    const formattedCode = voucherCode.trim().toUpperCase();
    const promo = promos.find(
      (entry) => entry.code?.toUpperCase() === formattedCode && entry.isActive !== false,
    );

    if (!promo) {
      setVoucherError('Kode voucher tidak ditemukan atau tidak aktif.');
      setAppliedPromo(null);
      return;
    }

    setAppliedPromo(promo);
    setVoucherError('');
  };

  const handleRemoveVoucher = () => {
    setAppliedPromo(null);
    setVoucherCode('');
    setVoucherError('');
  };

  const handleSubmitOrder = async () => {
    setFormError('');
    setSubmitError('');

    if (checkingExistingOrder) {
      setSubmitError('Sedang memeriksa pesanan aktif. Mohon tunggu sebentar.');
      return;
    }

    if (hasActiveOrderLock) {
      setSubmitError(ACTIVE_ORDER_LOCK_MESSAGE);
      navigate('/', { replace: true, state: { orderLocked: true } });
      return;
    }

    if (!customerName.trim()) {
      setFormError('Mohon isi nama pemesan sebelum melanjutkan.');
      return;
    }

    setIsSubmitting(true);

    try {
      if (typeof window !== 'undefined') {
        const storedOrderId = localStorage.getItem(ORDER_STORAGE_KEY);
        if (storedOrderId) {
          try {
            const existingOrderRef = doc(db, 'orders', storedOrderId);
            const existingOrderSnapshot = await getDoc(existingOrderRef);
            if (existingOrderSnapshot.exists()) {
              const status = existingOrderSnapshot.data()?.status ?? '';
              if (!status || !TERMINAL_ORDER_STATUSES.has(status)) {
                setHasActiveOrderLock(true);
                setSubmitError(ACTIVE_ORDER_LOCK_MESSAGE);
                navigate('/', {
                  replace: true,
                  state: { orderLocked: true },
                });
                return;
              }
            } else {
              localStorage.removeItem(ORDER_STORAGE_KEY);
            }
          } catch (error) {
            console.error('Gagal memastikan status pesanan aktif:', error);
          }
        }
      }

      const payload = {
        customerName: customerName.trim(),
        notes: customerNotes.trim(),
        items: cartItems.map((item) => ({
          id: item.id,
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          category: item.category,
          imageUrl: item.imageUrl,
        })),
        status: 'Menunggu Konfirmasi',
        subtotal,
        discountAmount,
        finalTotal,
        total: finalTotal,
        voucherCode: appliedPromo?.code ?? '',
        promoId: appliedPromo?.id ?? '',
        paymentMethod,
        paymentStatus:
          paymentMethod === 'cash' ? 'Menunggu pembayaran tunai' : 'Menunggu verifikasi QRIS',
        paymentReference: paymentMethod === 'qris' ? 'QRIS-DUMMY-001' : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const ordersRef = collection(db, 'orders');
      const docRef = await addDoc(ordersRef, payload);

      localStorage.setItem(ORDER_STORAGE_KEY, docRef.id);
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
      }

      navigate('/', { replace: true });
    } catch (err) {
      console.error('Gagal menyimpan pesanan:', err);
      setSubmitError('Terjadi kesalahan saat mengirim pesanan. Silakan coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!cartItems.length) {
    return null;
  }

  if (hasActiveOrderLock) {
    return null;
  }

  if (checkingExistingOrder) {
    return (
      <main className="bg-gradient-to-b from-white to-slate-100">
        <div className="mx-auto flex w-full max-w-full flex-col items-center justify-center px-4 pb-20 pt-24 sm:px-6 md:max-w-3xl md:px-8 lg:max-w-5xl">
          <LoadingSpinner label="Memeriksa pesanan aktif..." />
        </div>
      </main>
    );
  }

  return (
    <main className="bg-gradient-to-b from-white to-slate-100">
      <div className="mx-auto flex w-full max-w-full flex-col gap-10 px-4 pb-20 pt-12 sm:px-6 md:max-w-3xl md:px-8 lg:max-w-5xl">
        <header className="space-y-3 text-center md:text-left">
          <button
            type="button"
            onClick={() => navigate('/', { state: { reopenCart: true } })}
            className="inline-flex items-center gap-2 text-sm font-medium text-blue-600 transition hover:text-blue-700"
          >
            ← Kembali ke menu
          </button>
          <h1 className="text-3xl font-semibold text-slate-900">Konfirmasi & Pembayaran</h1>
        </header>

        <div className="flex w-full flex-col gap-6 md:grid md:grid-cols-[1.35fr,1fr]">
          <section className="space-y-5 rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-lg shadow-blue-50">
            <div className="space-y-4">
              <label className="block text-sm font-semibold text-slate-700">
                Nama Pemesan
                <input
                  type="text"
                  value={customerName}
                  onChange={(event) => {
                    setCustomerName(event.target.value);
                    if (formError) {
                      setFormError('');
                    }
                  }}
                  placeholder="Contoh: Rani"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="block text-sm font-semibold text-slate-700">
                Catatan untuk Barista (opsional)
                <textarea
                  rows={3}
                  value={customerNotes}
                  onChange={(event) => setCustomerNotes(event.target.value)}
                  placeholder="Contoh: Sedikit es, akan diambil sekitar 10 menit lagi."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </label>
            </div>

            <div className="space-y-3">
              <h2 className="text-lg font-semibold text-slate-900">Ringkasan Menu</h2>
              <ul className="space-y-2 rounded-2xl border border-slate-100 bg-white p-4 text-slate-600">
                {cartItems.map((item) => (
                  <li key={item.id} className="flex items-center justify-between text-sm">
                    <div>
                      <p className="font-semibold text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-400">
                        {item.quantity} × {currencyFormatter.format(item.price ?? 0)}
                      </p>
                    </div>
                    <span className="font-semibold text-slate-900">
                      {currencyFormatter.format((item.price ?? 0) * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <aside className="flex flex-col gap-5 rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-lg shadow-blue-50">
            <section>
              <h2 className="text-lg font-semibold text-slate-900">Metode Pembayaran</h2>
              <div className="mt-3 space-y-3">
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-base text-slate-600 transition hover:border-blue-200">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="cash"
                    checked={paymentMethod === 'cash'}
                    onChange={(event) => setPaymentMethod(event.target.value)}
                    className="mt-1 h-4 w-4 text-blue-500 focus:ring-blue-400"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Tunai (Cash)</p>
                    <p>Bayar langsung di outlet ketika mengambil pesanan. Siapkan uang pas bila memungkinkan.</p>
                  </div>
                </label>
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-base text-slate-600 transition hover:border-blue-200">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="qris"
                    checked={paymentMethod === 'qris'}
                    onChange={(event) => setPaymentMethod(event.target.value)}
                    className="mt-1 h-4 w-4 text-blue-500 focus:ring-blue-400"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">QRIS (Dummy)</p>
                    <p>Lakukan pembayaran melalui QRIS dummy berikut lalu tunjukkan bukti transaksi kepada staf outlet.</p>
                    <div className="mt-3 rounded-2xl border border-dashed border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-600">
                      QRIS-DUMMY-001 · 1234567890
                    </div>
                  </div>
                </label>
              </div>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-slate-900">Voucher / Promo</h2>
              {loadingPromos ? (
                <LoadingSpinner label="Memuat voucher..." />
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={voucherCode}
                      onChange={(event) => setVoucherCode(event.target.value)}
                      placeholder="Masukkan kode voucher"
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-base uppercase tracking-[0.2em] text-slate-900 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                    <button
                      type="button"
                      onClick={appliedPromo ? handleRemoveVoucher : handleApplyVoucher}
                      className={`flex-shrink-0 rounded-xl px-4 py-2 text-sm font-semibold shadow transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 w-full sm:w-auto ${
                        appliedPromo
                          ? 'border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 focus-visible:ring-rose-200'
                          : 'bg-blue-500 text-white hover:bg-blue-600'
                      } ${appliedPromo ? '' : ''}`}
                    >
          {appliedPromo ? 'Batalkan' : 'Terapkan'}
        </button>
      </div>
                  {voucherError ? <p className="text-xs text-rose-500">{voucherError}</p> : null}
                  {appliedPromo ? (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                      <p className="font-semibold">{appliedPromo.code}</p>
                      <p>
                        Diskon{' '}
                        {appliedPromo.discountType === 'percentage'
                          ? `${appliedPromo.discountValue}%`
                          : currencyFormatter.format(appliedPromo.discountValue)}
                      </p>
                    </div>
                  ) : null}
                </div>
              )}
            </section>

            <section className="space-y-2 rounded-2xl border border-slate-100 bg-white p-4">
              <div className="flex items-center justify-between text-sm text-slate-600">
                <span>Subtotal</span>
                <span className="font-semibold text-slate-900">{currencyFormatter.format(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-sm text-slate-600">
                <span>Diskon</span>
                <span className="font-semibold text-emerald-600">
                  -{currencyFormatter.format(discountAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between text-base font-semibold text-slate-900">
                <span>Total Dibayar</span>
                <span>{currencyFormatter.format(finalTotal)}</span>
              </div>
              {paymentMethod === 'cash' ? (
                <p className="text-xs text-slate-500">
                  Bayar langsung di outlet saat pengambilan pesanan.
                </p>
              ) : (
                <p className="text-xs text-slate-500">
                  Setelah pembayaran QRIS selesai, tunjukkan bukti transaksi kepada staf outlet.
                </p>
              )}
            </section>

            {formError ? (
              <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">{formError}</p>
            ) : null}

            {submitError ? (
              <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">
                {submitError}
              </p>
            ) : null}

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSubmitOrder}
              className="inline-flex w-full items-center justify-center rounded-2xl bg-blue-500 px-5 py-3 text-base font-semibold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
            >
              {isSubmitting ? 'Mengirim Pesanan...' : 'Kirim Pesanan ke Dapur'}
            </button>
          </aside>
        </div>
      </div>
    </main>
  );
};

export default CheckoutPage;
