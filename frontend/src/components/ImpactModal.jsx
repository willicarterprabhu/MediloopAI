import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  getPendingImpactNotification,
  dismissPendingImpactNotification,
} from '../api/index';
import { Award, Leaf, X, Sparkles, CheckCircle2 } from 'lucide-react';

export default function ImpactModal() {
  const { user } = useAuth();
  const [modalData, setModalData] = useState(null);

  useEffect(() => {
    if (!user || user.role !== 'CUSTOMER') {
      setModalData(null);
      return;
    }
    const pending = getPendingImpactNotification();
    if (pending) {
      setModalData(pending);
    }
  }, [user]);

  function handleDismiss() {
    dismissPendingImpactNotification();
    setModalData(null);
  }

  if (!modalData) return null;

  const isMilestone10 = modalData.count === 10;
  const isFirst = modalData.count === 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="impact-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in"
    >
      <div className="bg-card rounded-3xl border border-primary/30 max-w-md w-full p-6 shadow-2xl space-y-5 text-center relative overflow-hidden animate-in zoom-in-95">
        {/* Soft background highlight badge */}
        <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-primary via-emerald-400 to-primary" />

        <button
          type="button"
          onClick={handleDismiss}
          className="absolute top-4 right-4 p-1.5 rounded-full text-muted hover:text-text hover:bg-cream transition-colors"
          aria-label="Close dialog"
        >
          <X size={18} />
        </button>

        {/* Icon */}
        <div className="w-16 h-16 rounded-2xl bg-primary-light text-primary flex items-center justify-center mx-auto shadow-sm">
          {isMilestone10 ? (
            <Award size={36} className="text-amber-600 animate-pulse" />
          ) : (
            <Leaf size={36} className="text-primary" />
          )}
        </div>

        {/* Header */}
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-bg text-success-text text-xs font-semibold mb-1">
            <Sparkles size={13} />
            <span>
              {isMilestone10
                ? 'Milestone 10 Reached!'
                : isFirst
                ? 'First Return Verified!'
                : 'Contribution Confirmed'}
            </span>
          </div>

          <h2 id="impact-modal-title" className="text-xl font-bold text-text">
            {isMilestone10
              ? 'Environmental Champion Unlocked! 🏆'
              : 'Thank You for Returning Unwanted Medicines'}
          </h2>
        </div>

        {/* Message body */}
        <div className="p-4 bg-cream rounded-2xl border border-border text-sm text-text leading-relaxed">
          <p>{modalData.message?.message || modalData.message}</p>
        </div>

        <p className="text-xs text-muted">
          Your collection request {modalData.referenceNumber ? `(${modalData.referenceNumber})` : ''} has been safely processed by authorized environmental partners in Chennai.
        </p>

        {/* Action button */}
        <div className="pt-2">
          <button
            type="button"
            onClick={handleDismiss}
            className="btn btn-primary w-full justify-center flex items-center gap-2 py-2.5 font-semibold"
          >
            <CheckCircle2 size={16} />
            <span>Continue</span>
          </button>
        </div>
      </div>
    </div>
  );
}
