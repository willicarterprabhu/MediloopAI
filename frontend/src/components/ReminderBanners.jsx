import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  getNotificationsList,
  logDose,
  checkDueReminders,
  IS_MOCK,
} from '../api/index';
import { formatTime } from '../utils/formatters';
import { Bell, CheckCircle2, XCircle, Clock } from 'lucide-react';

export default function ReminderBanners() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [notifications, setNotifications] = useState([]);

  // Fetch / check notifications
  async function refreshNotifications() {
    if (!user || user.role !== 'CUSTOMER') {
      setNotifications([]);
      return;
    }
    try {
      if (IS_MOCK) {
        checkDueReminders();
      }
      const list = await getNotificationsList();
      setNotifications(list || []);
    } catch {
      // Ignore background poll errors
    }
  }

  // Effect: When user changes or on mount, clear and reload notifications
  useEffect(() => {
    setNotifications([]);
    refreshNotifications();

    if (IS_MOCK && user?.role === 'CUSTOMER') {
      const interval = setInterval(refreshNotifications, 5000);
      return () => clearInterval(interval);
    }
  }, [user?.id, user?.role]);

  // Handle Dose Actions: Taken, Skipped, Delayed
  async function handleDoseAction(notif, action) {
    try {
      await logDose(notif.scheduleId, action);
      setNotifications(prev => prev.filter(n => n.id !== notif.id));
      const actionLabels = {
        TAKEN: 'Dose marked as Taken. Great job!',
        SKIPPED: 'Dose recorded as Skipped.',
        DELAYED: 'Dose delayed. Remember to take it soon.',
      };
      addToast(actionLabels[action] || `Dose marked as ${action}.`, 'success');
    } catch (err) {
      addToast(err.message || 'Failed to update dose log.', 'error');
    }
  }

  if (!user || user.role !== 'CUSTOMER' || notifications.length === 0) {
    return null;
  }

  return (
    <aside
      aria-label="Medication Reminders"
      aria-live="polite"
      className="fixed top-16 right-4 z-50 flex flex-col gap-3 max-w-sm w-full pointer-events-none"
    >
      {notifications.map(notif => {
        const timeDisplay = formatTime(notif.dueAt);
        return (
          <div
            key={notif.id}
            role="alert"
            className="pointer-events-auto bg-white rounded-2xl border-l-4 border-primary border-border border shadow-lg p-4 space-y-2.5 transition-all transform animate-in slide-in-from-top-2"
          >
            {/* Header: MediTime · {time} with Simulated Tag */}
            <div className="flex items-center justify-between text-xs text-muted">
              <div className="flex items-center gap-1.5 font-medium text-text">
                <Bell size={14} className="text-primary animate-bounce" />
                <span>MediTime · {timeDisplay}</span>
              </div>
              <span className="badge bg-primary/10 text-primary py-0.5 px-1.5 text-[10px] font-semibold">Reminder</span>
            </div>

            {/* Bold Message & Medicine info */}
            <div>
              <p className="font-bold text-text text-sm leading-tight">Time for your medicine</p>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-primary font-bold text-sm">{notif.medicineName}</span>
                <span className="text-xs text-muted bg-cream px-2 py-0.5 rounded-full border border-border">
                  {notif.slotLabel}
                </span>
              </div>
            </div>

            {/* Dose Action Buttons */}
            <div className="flex items-center gap-2 pt-1 border-t border-border/60">
              <button
                type="button"
                onClick={() => handleDoseAction(notif, 'TAKEN')}
                className="btn btn-primary py-1.5 px-3 text-xs flex-1 justify-center flex items-center gap-1 font-semibold"
              >
                <CheckCircle2 size={13} />
                <span>Taken</span>
              </button>

              <button
                type="button"
                onClick={() => handleDoseAction(notif, 'SKIPPED')}
                className="btn btn-secondary py-1.5 px-2.5 text-xs text-muted hover:text-text flex items-center gap-1"
              >
                <XCircle size={13} />
                <span>Skipped</span>
              </button>

              <button
                type="button"
                onClick={() => handleDoseAction(notif, 'DELAYED')}
                className="btn btn-secondary py-1.5 px-2.5 text-xs text-muted hover:text-text flex items-center gap-1"
              >
                <Clock size={13} />
                <span>Delayed</span>
              </button>
            </div>
          </div>
        );
      })}
    </aside>
  );
}
