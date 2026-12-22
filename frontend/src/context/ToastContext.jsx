import { createContext, useContext, useState, useCallback } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = 'info', duration = 4000) => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, duration);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <ToastContainer toasts={toasts} onClose={removeToast} />
    </ToastContext.Provider>
  );
}

function ToastContainer({ toasts, onClose }) {
  if (!toasts.length) return null;
  return (
    <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map(t => (
        <div
          key={t.id}
          className={`pointer-events-auto bg-card border-l-4 shadow-lg rounded-card px-5 py-4 flex items-start gap-3
            ${t.type === 'success' ? 'border-primary' : ''}
            ${t.type === 'error' ? 'border-red-500' : ''}
            ${t.type === 'info' ? 'border-blue-400' : ''}
            ${t.type === 'warn' ? 'border-amber-400' : ''}
            ${!['success','error','info','warn'].includes(t.type) ? 'border-primary' : ''}
          `}
          role="alert"
        >
          <p className="flex-1 text-sm text-text">{t.message}</p>
          <button
            onClick={() => onClose(t.id)}
            className="text-muted hover:text-text text-lg leading-none"
            aria-label="Close notification"
          >×</button>
        </div>
      ))}
    </div>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be inside ToastProvider');
  return ctx;
}
