/**
 * SessionExpiredContext
 *
 * Manages session-expiry state for customer sessions.
 * When a customer's JWT token is rejected (HTTP 401) during browsing,
 * cart operations, or checkout, any part of the app can call
 * `triggerSessionExpiry(cart?)` to:
 *
 *  - Preserve the current cart in sessionStorage under 'ml_pending_cart'
 *  - Show a full-screen modal prompting the customer to sign in again
 *  - Clear ONLY the customer token (never touches an admin session)
 *
 * After the customer signs in, `clearSessionExpiry()` dismisses the modal
 * and the pending cart is available in sessionStorage for the order page to restore.
 */

import { createContext, useContext, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, ShoppingBag, X } from 'lucide-react';
import { useAuth } from './AuthContext';

const PENDING_CART_KEY = 'ml_pending_cart';

const SessionExpiredContext = createContext(null);

export function SessionExpiredProvider({ children }) {
  const { user, clearLocalSession } = useAuth();
  const [visible, setVisible] = useState(false);
  const [hasPendingCart, setHasPendingCart] = useState(false);
  const [expiredPortal, setExpiredPortal] = useState('CUSTOMER');

  /**
   * Call this whenever an API call returns HTTP 401.
   * Clears ONLY this tab's sessionStorage session — never touches other browser tabs.
   */
  const triggerSessionExpiry = useCallback((cart = null, portal = null) => {
    const resolvedPortal = (portal || user?.role || 'CUSTOMER').toUpperCase() === 'ADMIN'
      ? 'ADMIN'
      : 'CUSTOMER';
    setExpiredPortal(resolvedPortal);

    // Preserve non-sensitive cart so customer can continue after re-login
    if (resolvedPortal === 'CUSTOMER' && cart && Array.isArray(cart) && cart.length > 0) {
      try {
        sessionStorage.setItem(PENDING_CART_KEY, JSON.stringify(cart));
        setHasPendingCart(true);
      } catch {
        setHasPendingCart(false);
      }
    }

    // Clear ONLY this tab's session (sessionStorage + React auth state)
    clearLocalSession();
    setVisible(true);
  }, [user?.role, clearLocalSession]);

  const clearSessionExpiry = useCallback(() => {
    setVisible(false);
  }, []);

  /** Read and consume the preserved cart (removes it from sessionStorage). */
  const consumePendingCart = useCallback(() => {
    try {
      const raw = sessionStorage.getItem(PENDING_CART_KEY);
      if (!raw) return null;
      sessionStorage.removeItem(PENDING_CART_KEY);
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }, []);

  /** Peek at the pending cart without consuming it. */
  const peekPendingCart = useCallback(() => {
    try {
      const raw = sessionStorage.getItem(PENDING_CART_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  return (
    <SessionExpiredContext.Provider
      value={{ triggerSessionExpiry, clearSessionExpiry, consumePendingCart, peekPendingCart, visible }}
    >
      {children}
      {visible && (
        <SessionExpiredModal
          onDismiss={clearSessionExpiry}
          hasPendingCart={hasPendingCart}
          portal={expiredPortal}
        />
      )}
    </SessionExpiredContext.Provider>
  );
}

export function useSessionExpired() {
  const ctx = useContext(SessionExpiredContext);
  if (!ctx) throw new Error('useSessionExpired must be inside SessionExpiredProvider');
  return ctx;
}

// ─────────────────────────────────────────────────────────────────────────────
// Session Expired Modal
// ─────────────────────────────────────────────────────────────────────────────

function SessionExpiredModal({ onDismiss, hasPendingCart, portal = 'CUSTOMER' }) {
  const navigate = useNavigate();
  const isAdmin = portal === 'ADMIN';

  function handleSignIn() {
    onDismiss();
    // Always route to the expired tab's own portal login page — never reuse another tab's session
    navigate(
      isAdmin ? '/login?portal=admin&session=expired' : '/login?portal=customer&session=expired',
      { replace: true }
    );
  }

  return (
    /* Backdrop */
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-expired-title"
      aria-describedby="session-expired-desc"
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)' }}
    >
      {/* Modal card */}
      <div
        className="relative w-full max-w-md rounded-2xl shadow-2xl overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, #fff 0%, #f0f9ff 100%)',
          border: '1.5px solid #bfdbfe',
        }}
      >
        {/* Top accent bar */}
        <div
          style={{
            height: '4px',
            background: 'linear-gradient(90deg, #6366f1 0%, #0ea5e9 50%, #10b981 100%)',
          }}
        />

        {/* Dismiss (×) — only closes modal, doesn't navigate */}
        <button
          onClick={onDismiss}
          aria-label="Dismiss session expired notification"
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors"
          style={{ background: 'none', border: 'none', cursor: 'pointer' }}
        >
          <X size={20} />
        </button>

        <div className="p-8">
          {/* Icon */}
          <div
            className="mx-auto mb-5 flex items-center justify-center rounded-2xl"
            style={{
              width: 64,
              height: 64,
              background: 'linear-gradient(135deg, #6366f1 0%, #0ea5e9 100%)',
              boxShadow: '0 8px 24px rgba(99,102,241,0.3)',
            }}
          >
            <LogIn size={30} color="#fff" strokeWidth={2.2} />
          </div>

          {/* Heading */}
          <h2
            id="session-expired-title"
            className="text-center font-extrabold text-gray-900 mb-2"
            style={{ fontSize: '1.25rem', lineHeight: '1.4' }}
          >
            Your session has expired
          </h2>

          {/* Description */}
          <p
            id="session-expired-desc"
            className="text-center text-gray-500 mb-1"
            style={{ fontSize: '0.9rem', lineHeight: '1.55' }}
          >
            Please log in again to purchase medicines.
          </p>

          {/* Cart preservation notice */}
          {hasPendingCart && (
            <div
              className="flex items-center gap-2 rounded-xl px-4 py-3 mt-4 mb-1"
              style={{ background: '#ecfdf5', border: '1px solid #a7f3d0' }}
            >
              <ShoppingBag size={16} color="#059669" strokeWidth={2} />
              <p style={{ fontSize: '0.8rem', color: '#065f46', fontWeight: 600, margin: 0 }}>
                Your cart has been saved. Sign in to continue your order.
              </p>
            </div>
          )}

          {/* CTA Button */}
          <button
            id="session-expired-login-btn"
            onClick={handleSignIn}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              width: '100%',
              marginTop: '24px',
              padding: '13px 0',
              borderRadius: '12px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '0.95rem',
              color: '#fff',
              background: 'linear-gradient(135deg, #6366f1 0%, #0ea5e9 100%)',
              boxShadow: '0 4px 16px rgba(99,102,241,0.35)',
              transition: 'opacity 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.opacity = '0.88')}
            onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
          >
            <LogIn size={18} strokeWidth={2.2} />
            Log in to continue
          </button>

          {/* Dismissal hint */}
          <p
            className="text-center mt-4"
            style={{ fontSize: '0.75rem', color: '#9ca3af' }}
          >
            Your account data and order history are safe in our database.
          </p>
        </div>
      </div>
    </div>
  );
}
