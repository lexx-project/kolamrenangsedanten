const currencyFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
});

const CartView = ({ items, checkoutError, onUpdateQuantity, onRemove, onCheckout, isProcessing }) => {
  const total = items.reduce((sum, item) => sum + (item.price ?? 0) * item.quantity, 0);
  const disableCheckout = items.length === 0 || isProcessing;

  return (
    <aside className="fade-in flex flex-col gap-6 rounded-3xl border border-slate-200 bg-white/60 p-6 shadow-lg shadow-blue-50 backdrop-blur">
      <header>
        <h2 className="text-xl font-semibold text-slate-900">Keranjang Pesanan</h2>
      </header>

      <section className="space-y-4">
        {items.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-4 text-sm text-slate-500">
            Keranjang masih kosong. Pilih menu favorit Anda dari daftar.
          </p>
        ) : (
          <ul className="space-y-4">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
              >
                <div>
                  <p className="text-base font-semibold text-slate-900">{item.name}</p>
                  <p className="mt-1 text-sm text-slate-500">{currencyFormatter.format(item.price ?? 0)} / porsi</p>
                </div>
                <div className="flex flex-col items-end gap-3">
                  <div className="flex items-center rounded-full border border-slate-200 bg-slate-50">
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(item.id, item.quantity - 1)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-l-full text-lg font-semibold text-slate-500 hover:bg-slate-100"
                    >
                      −
                    </button>
                    <span className="px-3 text-sm font-semibold text-slate-900">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-r-full text-lg font-semibold text-slate-500 hover:bg-slate-100"
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemove(item.id)}
                    className="text-xs font-medium text-slate-400 underline-offset-4 hover:text-rose-500 hover:underline"
                  >
                    Hapus
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="space-y-4">
        <div className="flex items-center justify-between rounded-2xl bg-slate-900 px-4 py-4 text-white shadow-md">
          <span className="text-sm uppercase tracking-[0.3em] text-blue-200">Total</span>
          <p className="text-2xl font-semibold">{currencyFormatter.format(total)}</p>
        </div>
        {checkoutError ? (
          <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">{checkoutError}</p>
        ) : null}
        <button
          type="button"
          disabled={disableCheckout}
          onClick={onCheckout}
          className="inline-flex w-full items-center justify-center rounded-2xl bg-blue-500 px-5 py-3 text-base font-semibold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
        >
          {isProcessing ? 'Menyiapkan Ringkasan...' : 'Lanjutkan ke Pembayaran'}
        </button>
      </footer>
    </aside>
  );
};

export default CartView;
