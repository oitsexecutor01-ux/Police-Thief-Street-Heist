const ACCENTS = {
  none: 'border-slate-800',
  green: 'border-emerald-500/30 tactical-glow-green',
  blue: 'border-blue-500/30 tactical-glow-blue',
};

const TacticalCard = ({
  children,
  accent = 'none',
  className = '',
  ...props
}) => {
  const accentClass = ACCENTS[accent] || ACCENTS.none;

  return (
    <div
      className={`rounded-xl bg-[#0e141f]/90 backdrop-blur-md border ${accentClass} transition-all duration-200 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export default TacticalCard;
