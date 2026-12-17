import { Bell } from 'lucide-react';

const TYPE_STYLES = {
  capture: 'border-red-500/40 bg-red-950/40 text-red-200',
  warning: 'border-amber-500/40 bg-amber-950/40 text-amber-200',
  boundary: 'border-amber-500/40 bg-amber-950/40 text-amber-200',
  escape: 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200',
  disconnect: 'border-slate-600 bg-slate-900/70 text-slate-300',
  info: 'border-blue-500/30 bg-blue-950/30 text-blue-200',
};

const NotificationFeed = ({ notifications = [] }) => {
  if (notifications.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
        <Bell className="h-3.5 w-3.5 text-emerald-400" />
        Live Events
      </div>
      <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
        {notifications.slice(0, 6).map((item, idx) => (
          <div
            key={`${item.timestamp || idx}-${idx}`}
            className={`rounded-lg border px-3 py-2 text-xs ${
              TYPE_STYLES[item.type] || TYPE_STYLES.info
            }`}
          >
            {item.message}
          </div>
        ))}
      </div>
    </div>
  );
};

export default NotificationFeed;
