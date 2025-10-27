const LoadingSpinner = ({ label = 'Memuat data...' }) => (
  <div className="flex items-center justify-center py-12">
    <div className="flex flex-col items-center gap-3 text-slate-500">
      <span className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-blue-500" />
      <p className="text-sm font-medium tracking-wide">{label}</p>
    </div>
  </div>
);

export default LoadingSpinner;
