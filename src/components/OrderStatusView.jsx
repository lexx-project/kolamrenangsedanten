import { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import LoadingSpinner from './LoadingSpinner.jsx';

const ORDER_STORAGE_KEY = 'poolCafeActiveOrderId';

const steps = [
  {
    label: 'Menunggu Konfirmasi',
    description: 'Pesanan diterima, staf outlet akan segera mengonfirmasi.',
    nextHint: 'Lanjut ke dapur setelah disetujui.',
  },
  {
    label: 'Dimasak',
    description: 'Tim dapur sedang menyiapkan pesanan Anda.',
    nextHint: 'Tunggu notifikasi berikutnya.',
  },
  {
    label: 'Siap Diambil',
    description: 'Pesanan siap di outlet. Silakan datang dan sebutkan nama pemesan.',
    nextHint: 'Bawa bukti pembayaran jika menggunakan QRIS.',
  },
  {
    label: 'Selesai',
    description: 'Pesanan selesai. Selamat menikmati!',
    nextHint: '',
  },
  {
    label: 'Dibatalkan',
    description: 'Pesanan dibatalkan karena menu tidak tersedia.',
    nextHint: '',
  },
];

const statusStyles = {
  'Menunggu Konfirmasi': {
    container: 'border-amber-200 bg-amber-50/80 text-amber-700',
    pulse: 'bg-amber-400',
    label: 'text-amber-400',
    title: 'text-amber-800',
    realtime: 'text-amber-500',
    body: 'text-amber-800',
    hint: 'text-amber-600',
  },
  Dimasak: {
    container: 'border-blue-200 bg-blue-50/80 text-blue-700',
    pulse: 'bg-blue-400',
    label: 'text-blue-400',
    title: 'text-blue-800',
    realtime: 'text-blue-500',
    body: 'text-blue-800',
    hint: 'text-blue-600',
  },
  'Siap Diambil': {
    container: 'border-emerald-200 bg-emerald-50/80 text-emerald-700',
    pulse: 'bg-emerald-400',
    label: 'text-emerald-400',
    title: 'text-emerald-800',
    realtime: 'text-emerald-500',
    body: 'text-emerald-800',
    hint: 'text-emerald-600',
  },
  Selesai: {
    container: 'border-slate-200 bg-slate-50/80 text-slate-600',
    pulse: 'bg-slate-400',
    label: 'text-slate-400',
    title: 'text-slate-700',
    realtime: 'text-slate-500',
    body: 'text-slate-700',
    hint: 'text-slate-500',
  },
  Dibatalkan: {
    container: 'border-rose-200 bg-rose-50/80 text-rose-700',
    pulse: 'bg-rose-400',
    label: 'text-rose-400',
    title: 'text-rose-800',
    realtime: 'text-rose-500',
    body: 'text-rose-800',
    hint: 'text-rose-600',
  },
};

const currencyFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
});

const OrderStatusView = ({ orderId: incomingOrderId, onClear, onBackToMenu }) => {
  const [orderId, setOrderId] = useState(() => {
    if (incomingOrderId) return incomingOrderId;
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(ORDER_STORAGE_KEY);
  });
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(Boolean(orderId));
  const [error, setError] = useState('');
  const [responding, setResponding] = useState(false);
  const [responseError, setResponseError] = useState('');
  const [confirmingComplete, setConfirmingComplete] = useState(false);
  const [completeError, setCompleteError] = useState('');
  const [showSwapOptions, setShowSwapOptions] = useState(false);
  const [menuOptions, setMenuOptions] = useState([]);
  const [menuLoading, setMenuLoading] = useState(true);

  useEffect(() => {
    if (!incomingOrderId) return;
    setOrderId(incomingOrderId);
    if (typeof window !== 'undefined') {
      localStorage.setItem(ORDER_STORAGE_KEY, incomingOrderId);
    }
  }, [incomingOrderId]);

  useEffect(() => {
    if (!orderId) {
      setOrder(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    const orderRef = doc(db, 'orders', orderId);
    const unsubscribe = onSnapshot(
      orderRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          setError('Pesanan tidak ditemukan. Mungkin telah dihapus atau ID tidak valid.');
          setOrder(null);
        } else {
          setOrder({
            id: snapshot.id,
            ...snapshot.data(),
          });
        }
        setLoading(false);
      },
      (err) => {
        console.error('Gagal memantau status pesanan:', err);
        setError('Tidak dapat memuat status pesanan.');
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [orderId]);

  useEffect(() => {
    const menuRef = collection(db, 'menu');
    const unsubscribe = onSnapshot(
      menuRef,
      (snapshot) => {
        const menus = snapshot.docs
          .map((docSnapshot) => ({
            id: docSnapshot.id,
            ...docSnapshot.data(),
          }))
          .filter((menu) => menu.available !== false);
        setMenuOptions(menus);
        setMenuLoading(false);
      },
      (err) => {
        console.error('Gagal memuat menu pengganti:', err);
        setMenuOptions([]);
        setMenuLoading(false);
      },
    );

    return () => unsubscribe();
  }, []);

  const activeStepIndex = useMemo(() => {
    if (!order?.status) return -1;
    return steps.findIndex((step) => step.label === order.status);
  }, [order]);

  const currentStyle = order?.status ? statusStyles[order.status] ?? statusStyles.Dimasak : statusStyles.Dimasak;

  useEffect(() => {
    if (order?.issueStatus !== 'notified') {
      setShowSwapOptions(false);
    }
  }, [order?.issueStatus]);

  useEffect(() => {
    if (order?.status !== 'Siap Diambil') {
      setCompleteError('');
      setConfirmingComplete(false);
    }
  }, [order?.status]);

  const formatTimestamp = (timestamp) => {
    if (!timestamp?.toDate) return '-';
    return timestamp.toDate().toLocaleString('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  };

  const handleClearHistory = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(ORDER_STORAGE_KEY);
    }
    setOrderId(null);
    setOrder(null);
    onClear?.();
  };

  const handleConfirmComplete = async () => {
    if (!orderId) return;
    setConfirmingComplete(true);
    setCompleteError('');

    try {
      const orderRef = doc(db, 'orders', orderId);
      await updateDoc(orderRef, {
        status: 'Selesai',
        updatedAt: serverTimestamp(),
        completedAt: serverTimestamp(),
      });
    } catch (err) {
      console.error('Gagal menandai pesanan selesai:', err);
      setCompleteError('Tidak dapat mengonfirmasi pesanan selesai. Coba lagi.');
    } finally {
      setConfirmingComplete(false);
    }
  };

  const canClearHistory = order?.status === 'Selesai' || order?.status === 'Dibatalkan';
  const canConfirmComplete = order?.status === 'Siap Diambil';

  const handleRefund = async () => {
    if (!orderId || !order?.issueItemId) return;
    setResponding(true);
    setResponseError('');

    try {
      const orderRef = doc(db, 'orders', orderId);
      const quantity = order.issueItemQuantity ?? 1;
      const oldAmount = (order.issueItemPrice ?? 0) * quantity;
      const issueIndex =
        typeof order.issueItemIndex === 'number'
          ? order.issueItemIndex
          : (order.items ?? []).findIndex((item) => item.id === order.issueItemId);
      const items = (order.items ?? []).filter((_, idx) => idx !== issueIndex);
      const previousSubtotal = order.subtotal ?? order.total ?? 0;
      const newSubtotal = Math.max(0, previousSubtotal - oldAmount);
      const discount = order.discountAmount ?? 0;
      const finalTotal = Math.max(0, newSubtotal - discount);

      const updates = {
        items,
        subtotal: newSubtotal,
        total: finalTotal,
        finalTotal,
        issueResponse: 'refund',
        issueStatus: 'resolved',
        issueResponseAt: serverTimestamp(),
        refundAmount: oldAmount,
        issueItemIndex: null,
      };

      if (items.length === 0) {
        updates.status = 'Dibatalkan';
        updates.cancelledAt = serverTimestamp();
        updates.cancelReason = `Pesanan dibatalkan karena semua menu yang dipilih telah habis.`;
        updates.issueMessage = updates.cancelReason;
      } else {
        updates.issueMessage = `Menu ${order.issueItemName || 'yang dipilih'} dibatalkan. Pengembalian tunai ${currencyFormatter.format(
          oldAmount,
        )} akan diproses.`;
      }

      await updateDoc(orderRef, updates);
    } catch (err) {
      console.error('Gagal memproses pengembalian tunai:', err);
      setResponseError('Tidak dapat memproses pilihan Anda. Coba lagi.');
    } finally {
      setResponding(false);
    }
  };

  const handleSwapSelection = async (menuItem) => {
    if (!orderId || !order?.issueItemId || !menuItem) return;
    setResponding(true);
    setResponseError('');

    try {
      const orderRef = doc(db, 'orders', orderId);
      const quantity = order.issueItemQuantity ?? 1;
      const oldAmount = (order.issueItemPrice ?? 0) * quantity;
      const newAmount = (menuItem.price ?? 0) * quantity;

      const issueIndex =
        typeof order.issueItemIndex === 'number'
          ? order.issueItemIndex
          : (order.items ?? []).findIndex((item) => item.id === order.issueItemId);

      const updatedItems = (order.items ?? []).map((item, idx) =>
        idx === issueIndex
          ? {
              id: menuItem.id,
              name: menuItem.name,
              price: menuItem.price,
              quantity,
              category: menuItem.category,
              imageUrl: menuItem.imageUrl,
            }
          : item,
      );

      const previousSubtotal = order.subtotal ?? order.total ?? 0;
      const newSubtotal = Math.max(0, previousSubtotal - oldAmount + newAmount);
      const discount = order.discountAmount ?? 0;
      const finalTotal = Math.max(0, newSubtotal - discount);

      await updateDoc(orderRef, {
        items: updatedItems,
        subtotal: newSubtotal,
        total: finalTotal,
        finalTotal,
        issueResponse: 'swap',
        issueStatus: 'resolved',
        issueSwapItemId: menuItem.id,
        issueSwapItemName: menuItem.name,
        issueResponseAt: serverTimestamp(),
        issueMessage: `Menu ${order.issueItemName || 'awal'} diganti dengan ${menuItem.name}.`,
        issueItemId: menuItem.id,
        issueItemName: menuItem.name,
        issueItemPrice: menuItem.price ?? 0,
        issueItemQuantity: quantity,
        issueItemIndex: null,
      });

      setShowSwapOptions(false);
    } catch (err) {
      console.error('Gagal mengganti menu:', err);
      setResponseError('Tidak dapat mengganti menu. Coba lagi.');
    } finally {
      setResponding(false);
    }
  };

  if (!orderId) {
    return (
      <div className="fade-in rounded-3xl border border-slate-200 bg-white/80 p-8 text-center shadow-lg shadow-blue-50">
        <h2 className="text-xl font-semibold text-slate-900">Belum ada pesanan aktif</h2>
        <p className="mt-2 text-sm text-slate-500">
          Anda belum melakukan pemesanan atau riwayat pesanan telah dibersihkan. Pilih menu favorit Anda dan nikmati
          layanan cepat kami.
        </p>
        <button
          type="button"
          onClick={onBackToMenu}
          className="mt-6 inline-flex items-center justify-center rounded-2xl bg-blue-500 px-5 py-3 text-sm font-semibold text-white shadow transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          Lihat Menu
        </button>
      </div>
    );
  }

  if (loading) {
    return <LoadingSpinner label="Memantau status pesanan..." />;
  }

  return (
    <div className="fade-in rounded-3xl border border-slate-200 bg-white/85 p-8 shadow-xl shadow-blue-50">
      <header className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-blue-500">ID Pesanan · {orderId}</p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-900">
            {order?.customerName ? `Halo, ${order.customerName}!` : 'Status Pesanan Anda'}
          </h2>
          <p className="text-sm text-slate-500">
            Pemantauan berlangsung real-time. Halaman ini akan memperbarui status secara otomatis.
          </p>
        </div>
        <div className="rounded-2xl bg-blue-500/10 px-4 py-2 text-sm font-semibold text-blue-600">
          Terakhir diperbarui: {formatTimestamp(order?.updatedAt ?? order?.createdAt)}
        </div>
      </header>

      {error ? (
        <p className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">{error}</p>
      ) : null}

      <section className="mt-8">
        <div className={`rounded-3xl border p-6 shadow ${currentStyle.container}`}>
          {order?.issueStatus === 'notified' && !order.issueResponse ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="relative flex h-3 w-3">
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 bg-amber-400`}
                  />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-amber-500" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-500">Konfirmasi</p>
                  <h3 className="mt-1 text-xl font-semibold text-amber-800">Menu sedang tidak tersedia</h3>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-amber-700">{order.issueMessage}</p>
              {responseError ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-600">
                  {responseError}
                </p>
              ) : null}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  disabled={responding}
                  onClick={() => setShowSwapOptions(true)}
                  className="inline-flex flex-1 items-center justify-center rounded-xl bg-blue-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  Pilih Menu Pengganti
                </button>
                <button
                  type="button"
                  disabled={responding}
                  onClick={handleRefund}
                  className="inline-flex flex-1 items-center justify-center rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-700 transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-not-allowed disabled:text-slate-400"
                >
                  Minta Refund Tunai
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="relative flex h-3 w-3">
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${currentStyle.pulse}`}
                  />
                  <span className={`relative inline-flex h-3 w-3 rounded-full ${currentStyle.pulse}`} />
                </span>
                <div>
                  <p className={`text-xs font-semibold uppercase tracking-[0.3em] ${currentStyle.label}`}>
                    Status Saat Ini
                  </p>
                  <h3 className={`mt-1 text-xl font-semibold ${currentStyle.title}`}>
                    {order?.status ?? 'Status belum tersedia'}
                  </h3>
                </div>
              </div>
              <p className={`text-sm leading-relaxed ${currentStyle.body}`}>
                {steps[activeStepIndex]?.description ?? 'Menunggu pembaruan status dari outlet.'}
              </p>
              {steps[activeStepIndex]?.nextHint ? (
                <p className={`text-sm ${currentStyle.hint}`}>
                  <span className="font-semibold">Selanjutnya:</span> {steps[activeStepIndex].nextHint}
                </p>
              ) : null}
            </div>
          )}
        </div>
      </section>

      {order?.issueMessage ? (
        <section className="mt-8 space-y-3 rounded-3xl border border-amber-200 bg-amber-50 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-amber-500">Perhatian Staf</p>
              <p className="mt-2 text-sm leading-relaxed text-amber-700">{order.issueMessage}</p>
            </div>
            <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-amber-600">
              Menu tidak tersedia
            </span>
          </div>

          {order.issueStatus === 'notified' && !order.issueResponse ? (
            <p className="text-xs font-semibold text-amber-600">Menunggu pilihan pelanggan...</p>
          ) : order.issueResponse ? (
            <p className="text-xs font-semibold text-emerald-600">
              {order.issueResponse === 'swap'
                ? `Menu diganti. Total baru ${currencyFormatter.format(order.finalTotal ?? order.total ?? 0)}.`
                : `Pengembalian tunai ${currencyFormatter.format(
                    (order.issueItemPrice ?? 0) * (order.issueItemQuantity ?? 1),
                  )} diproses.`}
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-100 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">Metode Pembayaran</p>
          <p className="mt-2 text-sm font-semibold text-slate-900">
            {order?.paymentMethod === 'qris' ? 'QRIS (scan di kasir)' : 'Tunai'}
          </p>
          {order?.paymentMethod === 'cash' ? (
            <p className="mt-1 text-sm text-slate-500">
              Bayar sebesar{' '}
              <span className="font-semibold text-slate-900">
                {currencyFormatter.format(order?.finalTotal ?? order?.total ?? 0)}
              </span>{' '}
              langsung di outlet saat mengambil pesanan.
            </p>
          ) : (
            <p className="mt-1 text-sm text-slate-500">
              Tunjukkan bukti pembayaran QRIS kepada staf outlet saat mengambil pesanan.
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-slate-100 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">Voucher / Promo</p>
          {order?.voucherCode ? (
            <>
              <p className="mt-2 text-sm font-semibold text-blue-600">{order.voucherCode}</p>
              {order?.discountAmount ? (
                <p className="text-sm text-emerald-600">
                  Penghematan {currencyFormatter.format(order.discountAmount)}
                </p>
              ) : null}
            </>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Tidak ada voucher digunakan untuk pesanan ini.</p>
          )}
        </div>
      </section>

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-slate-500">
          Total pesanan:{' '}
          <span className="font-semibold text-slate-900">
            {currencyFormatter.format(order?.finalTotal ?? order?.total ?? 0)}
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {completeError ? (
            <span className="w-full text-xs font-semibold text-rose-500">{completeError}</span>
          ) : null}
          {canConfirmComplete ? (
            <button
              type="button"
              disabled={confirmingComplete}
              onClick={handleConfirmComplete}
              className="inline-flex items-center justify-center rounded-2xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-emerald-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {confirmingComplete ? 'Memproses...' : 'Pesanan Selesai'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onBackToMenu}
            className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-200"
          >
            Pesan Lagi
          </button>
          {canClearHistory ? (
            <button
              type="button"
              onClick={handleClearHistory}
              className="inline-flex items-center justify-center rounded-2xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              Hapus Riwayat
            </button>
          ) : null}
        </div>
      </footer>

      {showSwapOptions ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 px-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl">
            <header className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.35em] text-blue-500">Menu Pengganti</p>
                <p className="text-sm text-slate-500">Pilih menu baru untuk menggantikan stok yang habis.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowSwapOptions(false)}
                className="rounded-full border border-slate-200 p-2 text-slate-400 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
              >
                ✕
              </button>
            </header>
            {menuLoading ? (
              <LoadingSpinner label="Memuat menu..." />
            ) : menuOptions.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada menu tersedia untuk menggantikan.</p>
            ) : (
              <ul className="max-h-72 space-y-2 overflow-y-auto">
                {menuOptions.map((menuItem) => (
                  <li key={menuItem.id}>
                    <button
                      type="button"
                      disabled={responding}
                      onClick={() => handleSwapSelection(menuItem)}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-semibold text-slate-600 transition hover:bg-blue-50 hover:text-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 disabled:cursor-not-allowed disabled:text-slate-400"
                    >
                      <span className="block text-base font-semibold text-slate-900">{menuItem.name}</span>
                      <span className="text-xs text-slate-400">
                        {currencyFormatter.format(menuItem.price ?? 0)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default OrderStatusView;
