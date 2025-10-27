const currencyFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
});

const fallbackImage =
  'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80';

const MenuItemCard = ({
  item,
  quantity = 0,
  onAdd,
  onIncrement,
  onDecrement,
  disabled = false,
}) => {
  const { name, description, price, category, available = true, imageUrl } = item;
  const coverImage = imageUrl || fallbackImage;
  const isUnavailable = available === false;
  const isActionDisabled = disabled || isUnavailable;

  const showQuantityControls = quantity > 0;

  return (
    <article
      className={`flex h-full flex-col rounded-[28px] border border-blue-50 bg-white p-4 shadow-[0_22px_40px_-28px_rgba(30,64,175,0.6)] transition hover:-translate-y-1 hover:shadow-[0_40px_60px_-35px_rgba(37,99,235,0.55)] sm:p-6 ${
        isUnavailable ? 'opacity-60' : ''
      }`}
    >
      <div className="flex gap-4">
        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-3xl bg-gradient-to-br from-blue-100 via-blue-50 to-white sm:h-28 sm:w-28">
          <img
            src={coverImage}
            alt={name}
            className="h-full w-full object-cover"
            loading="lazy"
            onError={(event) => {
              event.currentTarget.src = fallbackImage;
            }}
          />
          {isUnavailable ? (
            <span className="absolute inset-0 flex items-center justify-center bg-slate-900/60 text-[10px] font-semibold uppercase tracking-[0.35em] text-white">
              Stok Habis
            </span>
          ) : null}
        </div>
        <div className="flex flex-1 flex-col">
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.35em] text-blue-500">
            <span>{category || 'Menu'}</span>
          </div>
          <h3 className="mt-3 text-xl font-semibold text-slate-900 sm:text-2xl">{name}</h3>
          {description ? (
            <p className="mt-2 text-sm leading-relaxed text-slate-500">{description}</p>
          ) : null}
          <p className="mt-3 text-lg font-semibold text-blue-600 sm:text-xl">
            {currencyFormatter.format(price ?? 0)}
          </p>
        </div>
      </div>

      {showQuantityControls ? (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onDecrement?.(item)}
              disabled={isActionDisabled || quantity === 0}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-lg font-semibold text-blue-400 transition hover:bg-blue-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            >
              −
            </button>
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-base font-semibold text-slate-900 shadow-inner shadow-slate-200">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => onIncrement?.(item)}
              disabled={isActionDisabled}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-blue-500 text-lg font-semibold text-white transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              +
            </button>
          </div>
          <button
            type="button"
            disabled={isActionDisabled}
            onClick={() => onIncrement?.(item)}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-blue-500 px-5 py-2 text-sm font-semibold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            Tambah
            <span className="text-base leading-none">🛒</span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={isActionDisabled}
          onClick={() => onAdd?.(item)}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-blue-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          Tambah ke Keranjang
          <span className="text-base leading-none">🛒</span>
        </button>
      )}
    </article>
  );
};

export default MenuItemCard;
