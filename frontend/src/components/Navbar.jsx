import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Crosshair,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import TacticalButton from './TacticalButton';

const Navbar = () => {
  const { isAuthenticated, user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  const navLinks = isAuthenticated
    ? [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/rooms/create', label: 'Create Room', icon: PlusCircle },
        { to: '/rooms/join', label: 'Join Room', icon: Users },
        { to: '/rules', label: 'Rules', icon: BookOpen },
      ]
    : [
        { to: '/', label: 'Home', icon: Crosshair },
        { to: '/rules', label: 'Rules', icon: BookOpen },
        { to: '/login', label: 'Login', icon: Shield },
      ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#07090d]/85 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          to={isAuthenticated ? '/dashboard' : '/'}
          className="flex items-center gap-2.5 group"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-blue-600 p-0.5 shadow-md shadow-emerald-500/20">
            <div className="flex h-full w-full items-center justify-center rounded-[6px] bg-[#07090d]">
              <Crosshair className="h-5 w-5 text-emerald-400 transition-transform duration-300 group-hover:rotate-90" />
            </div>
          </div>
          <div className="leading-none">
            <span className="font-display text-lg font-bold tracking-wider text-white">
              THIEF <span className="text-emerald-400">VS</span>{' '}
              <span className="text-blue-400">POLICE</span>
            </span>
            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-slate-400">
              GPS Tactical Ops
            </p>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-2 md:flex">
          {navLinks.map(({ to, label, icon: Icon }) => {
            const active = location.pathname === to;
            return (
              <Link
                key={to}
                to={to}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold uppercase tracking-wider transition-colors ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </Link>
            );
          })}

          {isAuthenticated ? (
            <div className="ml-2 flex items-center gap-3 border-l border-slate-800 pl-4">
              <div className="text-right">
                <p className="text-xs font-semibold text-slate-200">
                  {user?.username}
                </p>
                <p className="text-[10px] uppercase tracking-wider text-emerald-400">
                  Online
                </p>
              </div>
              <TacticalButton
                variant="outline"
                size="sm"
                onClick={handleLogout}
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </TacticalButton>
            </div>
          ) : (
            <Link to="/register" className="ml-2">
              <TacticalButton size="sm">Play Now</TacticalButton>
            </Link>
          )}
        </nav>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation"
          className="inline-flex items-center justify-center rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:text-white md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="border-t border-slate-800 bg-[#0b0f17] px-4 py-4 md:hidden">
          <div className="flex flex-col gap-2">
            {navLinks.map(({ to, label, icon: Icon }) => {
              const active = location.pathname === to;
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-semibold uppercase tracking-wider ${
                    active
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-300 hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </Link>
              );
            })}

            {isAuthenticated ? (
              <TacticalButton
                variant="outline"
                size="md"
                onClick={handleLogout}
                className="mt-2 w-full"
              >
                <LogOut className="h-4 w-4" />
                Logout ({user?.username})
              </TacticalButton>
            ) : (
              <Link
                to="/register"
                onClick={() => setMobileOpen(false)}
                className="mt-2"
              >
                <TacticalButton className="w-full">Play Now</TacticalButton>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
