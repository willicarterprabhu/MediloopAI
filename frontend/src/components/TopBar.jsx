import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { useToast } from '../context/ToastContext';
import { t } from '../utils/i18n';
import {
  IS_MOCK,
  getDemoClockTime,
  jumpToNextReminder,
} from '../api/index';
import { formatTime } from '../utils/formatters';
import { LogOut, Globe, Clock, FastForward, User } from 'lucide-react';

export default function TopBar({ onMenuToggle }) {
  const { user, logout } = useAuth();
  const { lang, toggle } = useLang();
  const { addToast } = useToast();
  const [clockTime, setClockTime] = useState(() => getDemoClockTime());
  const [jumping, setJumping] = useState(false);

  useEffect(() => {
    if (IS_MOCK && user?.role === 'CUSTOMER') {
      const interval = setInterval(() => {
        setClockTime(getDemoClockTime());
      }, 3000);
      return () => clearInterval(interval);
    }
  }, [user?.id, user?.role]);

  async function handleLogout() {
    await logout();
    window.location.href = '/login';
  }

  async function handleNextReminder() {
    setJumping(true);
    try {
      const jumped = await jumpToNextReminder();
      if (jumped) {
        setClockTime(getDemoClockTime());
        addToast('Clock jumped to next dose time. Reminder fired!', 'success');
      } else {
        addToast('No upcoming reminders. Place an order first.', 'info');
      }
    } catch (err) {
      addToast(err.message || 'Error checking reminders.', 'error');
    } finally {
      setJumping(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 bg-card border-b border-border shadow-sm flex items-center justify-between px-4 h-14 gap-3">
      {/* Logo / brand */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          className="md:hidden p-2 rounded-lg hover:bg-primary-light"
          onClick={onMenuToggle}
          aria-label="Toggle menu"
        >
          <span className="block w-5 h-0.5 bg-primary mb-1"></span>
          <span className="block w-5 h-0.5 bg-primary mb-1"></span>
          <span className="block w-5 h-0.5 bg-primary"></span>
        </button>
        <span className="font-bold text-primary text-lg tracking-tight">MediLoop AI</span>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 ml-auto">
        {/* Next reminder helper (Customer role only when mock clock active) */}
        {IS_MOCK && user?.role === 'CUSTOMER' && (
          <div className="flex items-center gap-1.5 bg-cream px-2.5 py-1 rounded-xl border border-border">
            <Clock size={14} className="text-primary shrink-0" />
            <span className="text-xs font-semibold text-text whitespace-nowrap">
              {formatTime(clockTime)}
            </span>
            <button
              type="button"
              onClick={handleNextReminder}
              disabled={jumping}
              className="ml-1 inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:text-emerald-800 bg-white px-2 py-0.5 rounded-lg border border-border shadow-xs hover:border-primary transition-all disabled:opacity-50"
              title="Jump clock to next scheduled dose"
            >
              <FastForward size={12} />
              <span className="hidden sm:inline">Next reminder</span>
            </button>
          </div>
        )}

        {/* Language toggle */}
        <button
          onClick={toggle}
          className="flex items-center gap-1 text-xs font-medium text-muted hover:text-primary transition-colors px-2 py-1 rounded-lg hover:bg-primary-light"
          aria-label="Toggle language"
          title={t(lang, 'language')}
        >
          <Globe size={14} />
          <span>{lang === 'en' ? 'EN' : 'த'}</span>
        </button>

        {/* Real Authenticated User Identity */}
        {user && (
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-surface-alt/70 border border-border/70">
            <div className="w-6 h-6 rounded-lg bg-primary-light flex items-center justify-center shrink-0">
              <User size={14} className="text-primary" />
            </div>
            <span className="text-xs sm:text-sm font-semibold text-text truncate max-w-[150px]">
              {user.name || (user.role === 'ADMIN' ? 'Administrator' : 'Customer')}
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full font-mono font-bold bg-primary/10 text-primary uppercase hidden sm:inline-block">
              {user.role}
            </span>
          </div>
        )}

        {/* Logout */}
        {user && (
          <button
            onClick={handleLogout}
            className="flex items-center gap-1 text-sm text-muted hover:text-primary transition-colors p-2 rounded-lg hover:bg-primary-light"
            aria-label={t(lang, 'logout')}
            title={t(lang, 'logout')}
          >
            <LogOut size={16} />
          </button>
        )}
      </div>
    </header>
  );
}
