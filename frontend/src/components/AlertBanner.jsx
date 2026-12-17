import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';

const STYLES = {
  error: {
    container: 'bg-red-950/50 border-red-500/40 text-red-200',
    icon: AlertTriangle,
    iconClass: 'text-red-400',
  },
  success: {
    container: 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200',
    icon: CheckCircle2,
    iconClass: 'text-emerald-400',
  },
  info: {
    container: 'bg-blue-950/50 border-blue-500/40 text-blue-200',
    icon: Info,
    iconClass: 'text-blue-400',
  },
};

const AlertBanner = ({ type = 'error', message, className = '' }) => {
  if (!message) return null;

  const config = STYLES[type] || STYLES.error;
  const Icon = config.icon;

  return (
    <div
      role="alert"
      className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${config.container} ${className}`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${config.iconClass}`} />
      <span>{message}</span>
    </div>
  );
};

export default AlertBanner;
