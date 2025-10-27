import { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import LoadingSpinner from './LoadingSpinner.jsx';

const statusFlow = ['Menunggu Konfirmasi', 'Dimasak', 'Siap Diambil'];

const nextStatusMap = {
  'Menunggu Konfirmasi': 'Dimasak',
  Dimasak: 'Siap Diambil',
};

const previousStatusMap = {
  Dimasak: 'Menunggu Konfirmasi',
  'Siap Diambil': 'Dimasak',
};

const actionLabelMap = {
  'Menunggu Konfirmasi': 'Konfirmasi',
  Dimasak: 'Siap diambil',
};

const currencyFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
});

const OrderManagement = () => {
  const [orders, setOrders] = useState([]);
  const [updatingId, setUpdatingId] = useState('');
  const [issueUpdatingId, setIssueUpdatingId] = useState('');
  const [pendingIssueOrderId, setPendingIssueOrderId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [deleteDialog, setDeleteDialog] = useState(null);
  const [deletingId, setDeletingId] = useState('');

  useEffect(() => {
    const ordersRef = collection(db, 'orders');
    const ordersQuery = query(ordersRef, orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(
      ordersQuery,
      (snapshot) => {
        const nextOrders = snapshot.docs.map((orderDoc) => ({
          id: orderDoc.id,
          ...orderDoc.data(),
        }));
        setOrders(nextOrders);
        setLoading(false);
      },
      (err) => {
        console.error('Gagal memuat pesanan:', err);
        setError('Tidak dapat memuat data pesanan.');
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, []);

  const activeOrders = useMemo(
    () => orders.filter((order) => order.status !== 'Selesai' && order.status !== 'Dibatalkan'),
    [orders],
  );

  const keyword = searchTerm.trim().toLowerCase();
  const filteredOrders = useMemo(() => {
    if (!keyword) return activeOrders;
    return activeOrders.filter((order) =>
      order.customerName?.toLowerCase().includes(keyword) || order.id.toLowerCase().includes(keyword),
    );
  }, [activeOrders, keyword]);

  const handleStatusChange = async (orderId, nextStatus) => {
    setUpdatingId(orderId);
    setError('');

    try {
      const orderRef = doc(db, 'orders', orderId);
      await updateDoc(orderRef, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.error('Gagal memperbarui status pesanan:', err);
      setError('Tidak dapat memperbarui status pesanan.');
    } finally {
      setUpdatingId('');
    }
  };

  const handleIssueItem = async (order, item, index) => {
    if (!order?.id || !item?.id) return;

    setIssueUpdatingId(order.id);
    setError('');

    try {
      const orderRef = doc(db, 'orders', order.id);
      const message = `Menu ${item.name} habis. Pilih menu lain atau kami kembalikan ${currencyFormatter.format(
        (item.price ?? 0) * (item.quantity ?? 1),
      )} tunai.`;

      await updateDoc(orderRef, {
        issueStatus: 'notified',
        issueMessage: message,
        issueResponse: '',
        issueItemId: item.id,
        issueItemName: item.name,
        issueItemPrice: item.price ?? 0,
        issueItemQuantity: item.quantity ?? 1,
        issueItemIndex: typeof index === 'number' ? index : null,
        issueCreatedAt: serverTimestamp(),
        issueResponseAt: null,
      });
      setPendingIssueOrderId('');
    } catch (err) {
      console.error('Gagal menandai stok habis:', err);
      setError('Tidak dapat menandai menu sebagai stok habis.');
    } finally {
      setIssueUpdatingId('');
    }
  };

  const handleClearIssue = async (orderId) => {
    setIssueUpdatingId(orderId);
    setError('');

    try {
      const orderRef = doc(db, 'orders', orderId);
      await updateDoc(orderRef, {
        issueMessage: '',
        issueStatus: '',
        issueResponse: '',
        issueItemId: '',
        issueItemName: '',
        issueItemPrice: 0,
        issueItemQuantity: 0,
        issueItemIndex: null,
        issueCreatedAt: null,
        issueResponseAt: null,
      });
      setPendingIssueOrderId('');
    } catch (err) {
      console.error('Gagal membersihkan isu stok:', err);
      setError('Tidak dapat menghapus catatan stok.');
    } finally {
      setIssueUpdatingId('');
    }
  };

  const handleDeleteOrder = async (orderId) => {
    setDeletingId(orderId);
    setError('');

    try {
      const orderRef = doc(db, 'orders', orderId);
      await deleteDoc(orderRef);
    } catch (err) {
      console.error('Gagal menghapus pesanan:', err);
      setError('Tidak dapat menghapus pesanan.');
    } finally {
      setDeletingId('');
      setDeleteDialog(null);
    }
  };

  const openConfirm = (order, targetStatus, direction) => {
    if (!targetStatus) return;
    setConfirmDialog({
      orderId: order.id,
      customerName: order.customerName || 'Tanpa Nama',
      currentStatus: order.status,
      targetStatus,
      direction,
    });
  };

  const closeConfirm = () => setConfirmDialog(null);
  const closeDelete = () => setDeleteDialog(null);

  if (loading) {
    return <LoadingSpinner label="Memuat pesanan..." />;
  }

  return (
    <div className="fade-in space-y-6">
      <header>
        <h2 className="text-xl font-semibold text-slate-900">Antrian Pesanan</h2>
        <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Update status dan total pembayaran</p>
      </header>

      {error ? (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">{error}</p>
      ) : null}

      {filteredOrders.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 bg-white/70 p-6 text-sm text-slate-500">
          Tidak ada pesanan yang cocok. Pesanan baru akan muncul otomatis di sini.
        </p>
      ) : (
        <>
          <div className="flex items-center justify-end">
            <div className="flex w-full max-w-xs items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="h-4 w-4 text-slate-400"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Cari pelanggan / ID"
                className="w-full bg-transparent text-xs text-slate-600 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
          </div>

          <ul className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {filteredOrders.map((order, index) => {
              const resolvedIssue = Boolean(order.issueResponse);
              const nextStatus = nextStatusMap[order.status];
              const previousStatus = previousStatusMap[order.status];

              const stockLabel = resolvedIssue
                ? 'Pesanan dikonfirmasi'
                : order.issueStatus === 'notified'
                  ? 'Menunggu pelanggan'
                  : 'Stok aman';

              const stockClass = resolvedIssue
                ? 'text-emerald-600'
                : order.issueStatus === 'notified'
                  ? 'text-amber-500'
                  : 'text-slate-300';

              return (
                <li
                  key={order.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-sm transition hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <span className="mt-0.5 text-[10px] font-semibold text-slate-400">#{index + 1}</span>
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-semibold text-slate-900">
                          {order.customerName || 'Tanpa Nama'}
                        </p>
                        <p className="truncate text-[9px] uppercase tracking-[0.3em] text-slate-400">{order.id}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-slate-900">
                        {currencyFormatter.format(order.finalTotal ?? order.total ?? 0)}
                      </p>
                      <p className={`text-[9px] font-semibold uppercase tracking-[0.3em] ${stockClass}`}>
                        {stockLabel}
                      </p>
                    </div>
                  </div>

                  <ul className="mt-2 space-y-1 text-[11px] text-slate-600">
                    {order.items?.map((item) => (
                      <li key={`${order.id}-${item.id}`} className="flex justify-between gap-2">
                        <span className="truncate">
                          {item.quantity}× {item.name}
                        </span>
                        <span className="text-slate-400">
                          {currencyFormatter.format((item.price ?? 0) * (item.quantity ?? 1))}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-3 flex items-center gap-2">
                    {nextStatus ? (
                      <button
                        type="button"
                        disabled={updatingId === order.id}
                        onClick={() => openConfirm(order, nextStatus, 'forward')}
                        className="flex-1 rounded-lg bg-blue-500 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-white transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 disabled:cursor-progress"
                      >
                        {actionLabelMap[order.status] ?? 'Lanjut'}
                      </button>
                    ) : (
                      <span className="flex-1 text-center text-[11px] font-semibold uppercase tracking-[0.25em] text-emerald-600">
                        {order.status}
                      </span>
                    )}

                    <button
                      type="button"
                      disabled={issueUpdatingId === order.id}
                      onClick={() =>
                        setPendingIssueOrderId((prev) => (prev === order.id ? '' : order.id))
                      }
                      className="rounded-lg border border-amber-300 px-2 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-600 transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-progress"
                    >
                      Stok
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={deletingId === order.id}
                    onClick={() => setDeleteDialog(order)}
                    className="mt-2 w-full rounded-lg border border-rose-200 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-500 transition hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-200 disabled:cursor-progress"
                  >
                    {deletingId === order.id ? 'Menghapus...' : 'Hapus Pesanan'}
                  </button>

                  {previousStatus ? (
                    <button
                      type="button"
                      disabled={updatingId === order.id}
                      onClick={() => openConfirm(order, previousStatus, 'backward')}
                      className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 disabled:cursor-progress"
                    >
                      Kembalikan ke {previousStatus}
                    </button>
                  ) : null}

                  {pendingIssueOrderId === order.id ? (
                    <div className="mt-2 space-y-1 rounded-lg border border-amber-100 bg-amber-50 p-2 text-[11px] text-amber-700">
                      {order.items?.map((item, idx) => (
                        <button
                          key={`${item.id}-${idx}`}
                          type="button"
                          disabled={issueUpdatingId === order.id}
                          onClick={() => handleIssueItem(order, item, idx)}
                          className="flex w-full items-center justify-between rounded bg-white px-2 py-1 text-[10px] font-semibold text-amber-600 transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:cursor-progress"
                        >
                          <span className="truncate">{item.name}</span>
                          <span className="text-amber-500">
                            {currencyFormatter.format((item.price ?? 0) * (item.quantity ?? 1))}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {resolvedIssue ? (
                    <p className="mt-2 truncate text-[10px] font-semibold text-emerald-600">
                      {order.issueResponse === 'swap'
                        ? `Pengganti: ${order.issueSwapItemName || 'menu baru'}.`
                        : 'Refund tunai diproses.'}
                    </p>
                  ) : null}

                  {order.issueMessage && resolvedIssue && pendingIssueOrderId !== order.id ? (
                    <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[10px] text-amber-600">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold truncate">Catatan stok</p>
                        <button
                          type="button"
                          disabled={issueUpdatingId === order.id}
                          onClick={() => handleClearIssue(order.id)}
                          className="rounded border border-amber-200 px-2 py-1 text-[9px] font-semibold text-amber-600 transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:cursor-progress"
                        >
                          Bersihkan
                        </button>
                      </div>
                      <p className="truncate text-amber-700">{order.issueMessage}</p>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {confirmDialog ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4">
          <div className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 shadow-2xl">
            <header className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-blue-500">Konfirmasi</p>
              <h3 className="text-lg font-semibold text-slate-900">Perbarui status pesanan?</h3>
              <p className="text-xs text-slate-500">
                {confirmDialog.customerName} · {confirmDialog.orderId}
              </p>
            </header>
            <p className="text-sm text-slate-600">
              {confirmDialog.direction === 'forward'
                ? `Ubah status dari ${confirmDialog.currentStatus} menjadi ${confirmDialog.targetStatus}?`
                : `Kembalikan status dari ${confirmDialog.currentStatus} ke ${confirmDialog.targetStatus}?`}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={closeConfirm}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  handleStatusChange(confirmDialog.orderId, confirmDialog.targetStatus);
                  closeConfirm();
                }}
                className="flex-1 rounded-xl bg-blue-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
              >
                Ya, lanjutkan
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {deleteDialog ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4">
          <div className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 shadow-2xl">
            <header className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-rose-500">Hapus Pesanan</p>
              <h3 className="text-lg font-semibold text-slate-900">Yakin hapus pesanan ini?</h3>
              <p className="text-xs text-slate-500">
                {deleteDialog.customerName || 'Tanpa Nama'} · {deleteDialog.id}
              </p>
            </header>
            <p className="text-sm text-slate-600">
              Pesanan akan dihapus permanen dari daftar. Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={closeDelete}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleDeleteOrder(deleteDialog.id)}
                disabled={deletingId === deleteDialog.id}
                className="flex-1 rounded-xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 disabled:cursor-progress"
              >
                {deletingId === deleteDialog.id ? 'Menghapus...' : 'Ya, hapus'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default OrderManagement;
