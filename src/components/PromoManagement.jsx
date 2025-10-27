import { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import LoadingSpinner from './LoadingSpinner.jsx';

const initialFormState = {
  code: '',
  description: '',
  discountType: 'percentage',
  discountValue: '',
  isActive: true,
};

const PromoManagement = () => {
  const [promos, setPromos] = useState([]);
  const [form, setForm] = useState(initialFormState);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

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
        setLoading(false);
      },
      (err) => {
        console.error('Gagal memuat promo:', err);
        setError('Tidak dapat memuat data promo saat ini.');
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, []);

  const sortedPromos = useMemo(
    () =>
      [...promos].sort((a, b) => {
        const codeA = a.code?.toUpperCase() ?? '';
        const codeB = b.code?.toUpperCase() ?? '';
        return codeA.localeCompare(codeB);
      }),
    [promos],
  );

  const handleInputChange = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const resetForm = () => {
    setForm(initialFormState);
    setEditingId(null);
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.code.trim()) {
      setError('Kode voucher wajib diisi.');
      return;
    }

    const formattedCode = form.code.trim().toUpperCase();
    const parsedValue = Number(form.discountValue);

    if (Number.isNaN(parsedValue) || parsedValue <= 0) {
      setError('Nilai diskon harus berupa angka dan lebih besar dari nol.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const payload = {
        code: formattedCode,
        description: form.description.trim(),
        discountType: form.discountType,
        discountValue: parsedValue,
        isActive: form.isActive,
        updatedAt: serverTimestamp(),
      };

      if (editingId) {
        await updateDoc(doc(db, 'promos', editingId), payload);
      } else {
        await addDoc(collection(db, 'promos'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }

      resetForm();
    } catch (err) {
      console.error('Gagal menyimpan promo:', err);
      setError('Terjadi kesalahan saat menyimpan data promo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (promo) => {
    setEditingId(promo.id);
    setForm({
      code: promo.code ?? '',
      description: promo.description ?? '',
      discountType: promo.discountType ?? 'percentage',
      discountValue: promo.discountValue?.toString() ?? '',
      isActive: promo.isActive ?? true,
    });
  };

  const handleDelete = async (promoId) => {
    const confirmation = window.confirm('Hapus kode promo ini?');
    if (!confirmation) return;

    try {
      await deleteDoc(doc(db, 'promos', promoId));
    } catch (err) {
      console.error('Gagal menghapus promo:', err);
      setError('Tidak dapat menghapus promo saat ini.');
    }
  };

  if (loading) {
    return <LoadingSpinner label="Memuat promo ..." />;
  }

  return (
    <div className="fade-in grid gap-10 lg:grid-cols-[1.2fr,1fr]">
      <section className="space-y-6">
        <header>
          <h2 className="text-2xl font-semibold text-slate-900">Daftar Voucher & Promo</h2>
          <p className="text-sm text-slate-500">
            Atur kode promo untuk pelanggan. Voucher aktif dapat digunakan pada halaman pembayaran.
          </p>
        </header>

        {error ? (
          <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">{error}</p>
        ) : null}

        {sortedPromos.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-sm text-slate-500">
            Belum ada promo tersedia. Tambahkan promo baru melalui formulir di samping.
          </p>
        ) : (
          <ul className="space-y-4">
            {sortedPromos.map((promo) => (
              <li
                key={promo.id}
                className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white/80 p-6 shadow-sm transition hover:shadow-md md:flex-row md:items-center md:justify-between"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-semibold tracking-[0.35em] text-blue-600">{promo.code}</span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
                        promo.isActive ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {promo.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-500">{promo.description || 'Tidak ada deskripsi'}</p>
                  <p className="text-sm font-semibold text-slate-900">
                    Diskon:{' '}
                    {promo.discountType === 'percentage'
                      ? `${promo.discountValue}%`
                      : `Rp ${Number(promo.discountValue ?? 0).toLocaleString('id-ID')}`}
                  </p>
                </div>
                <div className="flex items-center gap-3 self-end md:self-center">
                  <button
                    type="button"
                    onClick={() => handleEdit(promo)}
                    className="rounded-xl border border-transparent bg-blue-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                  >
                    Ubah
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(promo.id)}
                    className="rounded-xl border border-transparent bg-rose-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                  >
                    Hapus
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white/80 p-6 shadow-lg shadow-blue-50">
        <header className="mb-6">
          <h2 className="text-xl font-semibold text-slate-900">
            {editingId ? 'Perbarui Promo' : 'Tambah Promo Baru'}
          </h2>
          <p className="text-sm text-slate-500">
            {editingId ? 'Perbarui data promo yang dipilih.' : 'Masukkan detail voucher untuk pelanggan.'}
          </p>
        </header>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm font-medium text-slate-600">
            Kode Voucher
            <input
              type="text"
              name="code"
              value={form.code}
              onChange={handleInputChange}
              required
              placeholder="MISAL: KOLAM10"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm uppercase tracking-[0.3em] text-slate-900 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </label>

          <label className="block text-sm font-medium text-slate-600">
            Deskripsi Promo
            <textarea
              name="description"
              rows={3}
              value={form.description}
              onChange={handleInputChange}
              placeholder="Contoh: Diskon 10% untuk semua menu signature."
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-600">
              Jenis Diskon
              <select
                name="discountType"
                value={form.discountType}
                onChange={handleInputChange}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
              >
                <option value="percentage">Persentase (%)</option>
                <option value="nominal">Nominal (Rp)</option>
              </select>
            </label>

            <label className="block text-sm font-medium text-slate-600">
              Nilai Diskon
              <input
                type="number"
                name="discountValue"
                value={form.discountValue}
                onChange={handleInputChange}
                required
                min="1"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </label>
          </div>

          <label className="flex items-center gap-3 text-sm font-medium text-slate-600">
            <input
              type="checkbox"
              name="isActive"
              checked={form.isActive}
              onChange={handleInputChange}
              className="h-4 w-4 rounded border-slate-300 text-blue-500 focus:ring-blue-400"
            />
            Promo aktif
          </label>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex flex-1 items-center justify-center rounded-xl bg-blue-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:cursor-not-allowed disabled:bg-slate-200"
            >
              {isSubmitting ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambahkan Promo'}
            </button>
            {editingId ? (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-200"
              >
                Batal
              </button>
            ) : null}
          </div>
        </form>
      </section>
    </div>
  );
};

export default PromoManagement;
