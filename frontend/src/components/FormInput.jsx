const FormInput = ({
  id,
  label,
  icon: Icon,
  error,
  className = '',
  ...props
}) => {
  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
        >
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        )}
        <input
          id={id}
          className={`w-full rounded-lg bg-[#090d14] border ${
            error
              ? 'border-red-500/70 focus:border-red-400'
              : 'border-slate-800 focus:border-emerald-500/70'
          } ${
            Icon ? 'pl-10 pr-4' : 'px-4'
          } py-2.5 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition-colors ${className}`}
          {...props}
        />
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
};

export default FormInput;
