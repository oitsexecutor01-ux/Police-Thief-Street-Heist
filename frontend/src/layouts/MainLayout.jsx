import { Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar';

const MainLayout = () => {
  return (
    <div className="relative flex min-h-screen flex-col bg-[#07090d] text-slate-100 tactical-grid">
      {/* Ambient tactical glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="absolute -right-32 top-1/3 h-96 w-96 rounded-full bg-blue-600/10 blur-3xl" />
      </div>

      <Navbar />

      <main className="relative z-10 flex-1">
        <Outlet />
      </main>

      <footer className="relative z-10 border-t border-slate-800/70 bg-[#07090d]/80 py-5 text-center text-xs text-slate-500">
        <p>
          THIEF VS POLICE &middot; Real-World GPS Multiplayer Foundation (Step 1)
        </p>
      </footer>
    </div>
  );
};

export default MainLayout;
