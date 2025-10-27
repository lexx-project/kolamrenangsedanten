import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../firebase';
import LoadingSpinner from './LoadingSpinner.jsx';
import { DEFAULT_MENU_CATEGORIES } from '../constants/menuCategories.js';

const initialFormState = {
  name: '',
  description: '',
  price: '',
  category: DEFAULT_MENU_CATEGORIES[0],
  imageUrl: '',
  imageFile: null,
  available: true,
};

const currencyFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
});

const MenuManagement = () => {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(initialFormState);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [availabilityUpdatingId, setAvailabilityUpdatingId] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [imagePreview, setImagePreview] = useState('');
  const filePreviewUrlRef = useRef('');

  useEffect(() => {
    const menuRef = collection(db, 'menu');

    const unsubscribe = onSnapshot(
      menuRef,
      (snapshot) => {
        const nextItems = snapshot.docs.map((menuDoc) => ({
          id: menuDoc.id,
          ...menuDoc.data(),
        }));
        setItems(nextItems);
        setLoading(false);
      },
      (err) => {
        console.error('Gagal memuat menu:', err);
        setError('Tidak dapat memuat data menu. Coba beberapa saat lagi.');
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, []);

  useEffect(
    () => () => {
      if (filePreviewUrlRef.current) {
        URL.revokeObjectURL(filePreviewUrlRef.current);
        filePreviewUrlRef.current = '';
      }
    },
    [],
  );

  const sortedItems = useMemo(
    () =>
      [...items].sort((a, b) => {
        const nameA = a.name?.toLowerCase() ?? '';
        const nameB = b.name?.toLowerCase() ?? '';
        return nameA.localeCompare(nameB);
      }),
    [items],
  );

  const availableCategories = useMemo(() => {
    const categories = [];
    const seen = new Set();

    DEFAULT_MENU_CATEGORIES.forEach((category) => {
      const trimmed = category?.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) return;
      categories.push(trimmed);
      seen.add(key);
    });

    items.forEach((item) => {
      const trimmed = item.category?.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) return;
      categories.push(trimmed);
      seen.add(key);
    });

    return categories;
  }, [items]);

  const handleInputChange = (event) => {
    const { name, value, type, checked } = event.target;

    if (name === 'imageUrl') {
      if (filePreviewUrlRef.current) {
        URL.revokeObjectURL(filePreviewUrlRef.current);
        filePreviewUrlRef.current = '';
      }
      setImagePreview(value.trim());
      setForm((prev) => ({
        ...prev,
        imageFile: null,
        [name]: value,
      }));
      return;
    }

    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];

    if (filePreviewUrlRef.current) {
      URL.revokeObjectURL(filePreviewUrlRef.current);
      filePreviewUrlRef.current = '';
    }

    if (!file) {
      setForm((prev) => {
        const next = { ...prev, imageFile: null };
        setImagePreview(next.imageUrl.trim());
        return next;
      });
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    filePreviewUrlRef.current = previewUrl;
    setImagePreview(previewUrl);
    setForm((prev) => ({
      ...prev,
      imageFile: file,
    }));
  };

  const resetForm = () => {
    if (filePreviewUrlRef.current) {
      URL.revokeObjectURL(filePreviewUrlRef.current);
      filePreviewUrlRef.current = '';
    }
    setForm(initialFormState);
    setEditingId(null);
    setImagePreview('');
  };

  const handleOpenForm = () => {
    resetForm();
    setError('');
    setIsFormOpen(true);
  };

  const handleCloseForm = () => {
    resetForm();
    setIsSubmitting(false);
    setIsFormOpen(false);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const parsedPrice = Number(form.price);
    if (Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      setError('Harga harus berupa angka positif.');
      return;
    }

    if (!form.name.trim()) {
      setError('Nama menu tidak boleh kosong.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const normalizedCategory =
        form.category?.trim() || DEFAULT_MENU_CATEGORIES[0];
      let uploadedImageUrl = form.imageUrl.trim();

      if (form.imageFile) {
        const timestamp = Date.now();
        const safeName = form.imageFile.name.replace(/\s+/g, '-');
        const storageRef = ref(storage, `menu-images/${timestamp}-${safeName}`);
        await uploadBytes(storageRef, form.imageFile);
        uploadedImageUrl = await getDownloadURL(storageRef);
      }

      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        price: parsedPrice,
        category: normalizedCategory,
        imageUrl: uploadedImageUrl,
        available: form.available,
        updatedAt: serverTimestamp(),
      };

      if (editingId) {
        const menuDoc = doc(db, 'menu', editingId);
        await updateDoc(menuDoc, payload);
      } else {
        await addDoc(collection(db, 'menu'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }

      resetForm();
      setIsFormOpen(false);
    } catch (err) {
      console.error('Gagal menyimpan data menu:', err);
      setError('Terjadi kesalahan saat menyimpan menu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (menuItem) => {
    if (filePreviewUrlRef.current) {
      URL.revokeObjectURL(filePreviewUrlRef.current);
      filePreviewUrlRef.current = '';
    }

    setEditingId(menuItem.id);
    setForm({
      name: menuItem.name ?? '',
      description: menuItem.description ?? '',
      price: menuItem.price?.toString() ?? '',
      category: menuItem.category?.trim() || DEFAULT_MENU_CATEGORIES[0],
      imageUrl: menuItem.imageUrl ?? '',
      imageFile: null,
      available: menuItem.available ?? true,
    });
    setError('');
    setIsFormOpen(true);
    setImagePreview(menuItem.imageUrl ?? '');
  };

  const handleToggleAvailability = async (menuItem) => {
    if (!menuItem?.id) return;

    setAvailabilityUpdatingId(menuItem.id);
    setError('');

    try {
      const menuDoc = doc(db, 'menu', menuItem.id);
      await updateDoc(menuDoc, {
        available: !(menuItem.available ?? true),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.error('Gagal memperbarui ketersediaan menu:', err);
      setError('Tidak dapat memperbarui ketersediaan menu.');
    } finally {
      setAvailabilityUpdatingId('');
    }
  };

  const handleDelete = async (menuId) => {
    const confirmation = window.confirm('Hapus menu ini secara permanen?');
    if (!confirmation) return;

    try {
      setError('');
      await deleteDoc(doc(db, 'menu', menuId));
    } catch (err) {
      console.error('Gagal menghapus menu:', err);
      setError('Tidak dapat menghapus menu saat ini.');
    }
  };

  if (loading) {
    return <LoadingSpinner label="Memuat menu..." />;
  }

  return (
    <div className="fade-in space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">Daftar Menu</h2>
          <p className="text-sm text-slate-500">
            Kelola makanan dan minuman yang tersedia untuk pelanggan secara real-time.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenForm}
          className="inline-flex w-full items-center justify-center rounded-xl bg-blue-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:w-auto"
        >
          Tambah Menu
        </button>
      </header>

      {error ? (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">{error}</p>
      ) : null}

      {sortedItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          <p>Belum ada menu terdaftar. Yuk tambahkan menu favorit pelanggan.</p>
          <button
            type="button"
            onClick={handleOpenForm}
            className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-blue-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:w-auto"
          >
            Tambah Menu Pertama
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white/80 shadow-sm">
          <div className="grid grid-cols-1 gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.3em] text-slate-500 sm:grid-cols-[minmax(0,2.2fr),minmax(120px,auto),minmax(210px,auto),minmax(160px,auto)] sm:text-[11px]">
            <span>Menu</span>
            <span className="hidden sm:block">Harga</span>
            <span className="hidden sm:block">Status</span>
            <span className="hidden sm:block text-right">Aksi</span>
          </div>
          <ul>
            {sortedItems.map((menuItem) => {
              const isUpdatingAvailability = availabilityUpdatingId === menuItem.id;
              return (
                <li
                  key={menuItem.id}
                  className="grid grid-cols-1 gap-3 border-b border-slate-200 px-4 py-3 text-sm last:border-b-0 sm:grid-cols-[minmax(0,2.2fr),minmax(120px,auto),minmax(210px,auto),minmax(160px,auto)] sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{menuItem.name}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>{menuItem.category || 'Menu'}</span>
                      {menuItem.description ? (
                        <span className="hidden sm:inline text-slate-300">•</span>
                      ) : null}
                      {menuItem.description ? (
                        <span className="truncate text-slate-400">{menuItem.description}</span>
                      ) : null}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400 sm:hidden">Harga</p>
                    <p className="font-semibold text-slate-700">{currencyFormatter.format(menuItem.price ?? 0)}</p>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                    <span
                      className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap sm:shrink-0 ${
                        menuItem.available ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                      }`}
                    >
                      {menuItem.available ? 'Tersedia' : 'Stok habis'}
                    </span>
                    <button
                      type="button"
                      disabled={isUpdatingAvailability}
                      onClick={() => handleToggleAvailability(menuItem)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 disabled:cursor-progress disabled:text-slate-400 whitespace-nowrap sm:w-auto sm:shrink-0"
                    >
                      {isUpdatingAvailability
                        ? 'Menyimpan...'
                        : menuItem.available
                          ? 'Tandai Habis'
                          : 'Tandai Ready'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 sm:flex-nowrap sm:justify-end sm:gap-3 sm:text-right">
                    <button
                      type="button"
                      onClick={() => handleEdit(menuItem)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-blue-50 hover:text-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 whitespace-nowrap sm:w-auto sm:shrink-0"
                    >
                      Ubah
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(menuItem.id)}
                      className="w-full rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-200 whitespace-nowrap sm:w-auto sm:shrink-0"
                    >
                      Hapus
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {isFormOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6 sm:px-6">
          <div className="w-full max-w-xl max-h-[90vh] space-y-6 overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
            <header className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.35em] text-blue-500">
                  {editingId ? 'Perbarui Menu' : 'Tambah Menu Baru'}
                </p>
                <h3 className="text-xl font-semibold text-slate-900">
                  {editingId ? 'Edit informasi menu' : 'Buat menu baru'}
                </h3>
                <p className="text-sm text-slate-500">
                  {editingId
                    ? 'Perbarui detail menu, lalu simpan perubahan.'
                    : 'Isi data menu yang akan tampil di halaman pelanggan.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseForm}
                className="rounded-full border border-slate-200 p-2 text-slate-400 transition hover:bg-slate-100 hover:text-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
              >
                ✕
              </button>
            </header>

            <form onSubmit={handleSubmit} className="space-y-5 pt-2">
              <label className="block text-sm font-semibold text-slate-700">
                Nama Menu
                <input
                  type="text"
                  name="name"
                  value={form.name}
                  onChange={handleInputChange}
                  required
                  placeholder="Contoh: Iced Coffee Latte"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </label>

              <label className="block text-sm font-semibold text-slate-700">
                URL Foto Menu
                <input
                  type="url"
                  name="imageUrl"
                  value={form.imageUrl}
                  onChange={handleInputChange}
                  placeholder="https://example.com/iced-latte.jpg"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="block text-sm font-semibold text-slate-700">
                Unggah Foto (opsional)
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="mt-1 w-full rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 transition file:mr-4 file:rounded-lg file:border-0 file:bg-blue-500 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-100"
                />
                <p className="mt-1 text-xs text-slate-400">
                  Pilih gambar dari perangkat atau gunakan URL di atas.
                </p>
              </label>
              {imagePreview ? (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">
                    Pratinjau
                  </span>
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                    <img
                      src={imagePreview}
                      alt="Pratinjau menu"
                      className="h-40 w-full object-cover"
                    />
                  </div>
                </div>
              ) : null}

              <label className="block text-sm font-semibold text-slate-700">
                Harga (Rp)
                <input
                  type="number"
                  name="price"
                  value={form.price}
                  min="1000"
                  step="500"
                  onChange={handleInputChange}
                  required
                  placeholder="25000"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </label>

              <label className="block text-sm font-semibold text-slate-700">
                Kategori
                <input
                  type="text"
                  name="category"
                  value={form.category}
                  onChange={handleInputChange}
                  list="menu-category-options"
                  placeholder="Minuman, Snack, dll."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
                <datalist id="menu-category-options">
                  {availableCategories.map((category) => (
                    <option key={category} value={category} />
                  ))}
                </datalist>
                {availableCategories.length ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {availableCategories.map((category) => {
                      const isActive = form.category?.trim().toLowerCase() === category.toLowerCase();
                      return (
                        <button
                          key={category}
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              category,
                            }))
                          }
                          className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                            isActive
                              ? 'bg-blue-500 text-white shadow'
                              : 'bg-white text-slate-600 shadow-sm ring-1 ring-slate-200 hover:bg-blue-50'
                          }`}
                        >
                          {category}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </label>

              <label className="block text-sm font-semibold text-slate-700">
                Deskripsi
                <textarea
                  name="description"
                  rows={3}
                  value={form.description}
                  onChange={handleInputChange}
                  placeholder="Deskripsikan menu agar pelanggan mudah memilih."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </label>

              <label className="flex items-center gap-3 text-sm font-semibold text-slate-700">
                <input
                  type="checkbox"
                  name="available"
                  checked={form.available}
                  onChange={handleInputChange}
                  className="h-4 w-4 rounded border-slate-300 text-blue-500 focus:ring-blue-400"
                />
                Tersedia untuk dipesan
              </label>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end sm:gap-3">
                <button
                  type="button"
                  onClick={handleCloseForm}
                  className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-200"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center rounded-xl bg-blue-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:cursor-not-allowed disabled:bg-slate-200"
                >
                  {isSubmitting ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambahkan Menu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default MenuManagement;
