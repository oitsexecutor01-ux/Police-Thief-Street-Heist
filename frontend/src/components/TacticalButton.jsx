import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold shadow-lg shadow-emerald-500/20 border border-emerald-400/50',
  secondary:
    'bg-blue-600 hover:bg-blue-500 text-white font-semibold shadow-lg shadow-blue-600/20 border border-blue-400/40',
  outline:
    'bg-slate-900/70 hover:bg-slate-800 text-slate-100 border border-slate-700 hover:border-emerald-500/50',
  ghost:
    'bg-transparent hover:bg-slate-800/70 text-slate-300 hover:text-white border border-transparent',
  danger:
    'bg-red-600/90 hover:bg-red-500 text-white font-semibold border border-red-400/40',
};

const SIZES = {
  sm: 'px-3.5 py-2 text-xs',
  md: 'px-5 py-2.5 text-sm',
  lg: 'px-7 py-3.5 text-base',
};

const TacticalButton = ({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) => {
  const variantClass = VARIANTS[variant] || VARIANTS.primary;
  const sizeClass = SIZES[size] || SIZES.md;

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg uppercase tracking-wider transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] ${variantClass} ${sizeClass} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
};

export default TacticalButton;
