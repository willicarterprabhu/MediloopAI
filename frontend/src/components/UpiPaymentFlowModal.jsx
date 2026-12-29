import React, { useState } from 'react';
import {
  Smartphone,
  Copy,
  Check,
  AlertCircle,
  ExternalLink,
  Shield,
  X,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';

export default function UpiPaymentFlowModal({
  initData = {}, // { recipientUpiId, recipientName, amount, transactionReference, orderReference, currency }
  onComplete, // called with callback data when user completes or returns
  onCancel, // called when user cancels
  isSubmitting,
}) {
  const [copied, setCopied] = useState(false);
  const [userUtr, setUserUtr] = useState('');
  const [hasLaunched, setHasLaunched] = useState(false);
  const [launchFailed, setLaunchFailed] = useState(false);

  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

  const merchantUpiId = initData?.recipientUpiId || '';
  const merchantName = initData?.recipientName || '';
  const parsedAmount = Number(initData?.amount);
  const hasValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const hasValidMerchant = Boolean(merchantUpiId && merchantName);
  // Exact backend-confirmed amount — never recalculated or defaulted
  const amount = hasValidAmount ? parsedAmount.toFixed(2) : '';
  const transactionId = initData?.transactionReference || '';
  const orderRef = initData?.orderReference || '';
  const orderDescription = `Order ${orderRef}`;

  // Standard Android-compatible UPI payment URI
  const standardUpiUri = hasValidAmount && hasValidMerchant
    ? `upi://pay?pa=${encodeURIComponent(merchantUpiId)}&pn=${encodeURIComponent(merchantName)}&am=${amount}&tr=${encodeURIComponent(transactionId)}&tn=${encodeURIComponent(orderDescription)}&cu=INR`
    : '';

  // Invokes Android's native application chooser via standard UPI deep link
  function handleLaunchNativeChooser(triggerNavigation = false) {
    if (!standardUpiUri) {
      setLaunchFailed(true);
      return;
    }

    setLaunchFailed(false);
    setHasLaunched(true);

    if (triggerNavigation) {
      try {
        window.location.assign(standardUpiUri);
      } catch {
        window.location.href = standardUpiUri;
      }
    }

    // Track window blur to detect if Android OS or external UPI app took focus
    const handleBlur = () => {
      window.removeEventListener('blur', handleBlur);
      clearTimeout(timer);
    };
    window.addEventListener('blur', handleBlur, { once: true });

    // Graceful detection if no compatible UPI app is installed or browser blocked intent
    const timer = setTimeout(() => {
      window.removeEventListener('blur', handleBlur);
      if (!document.hidden) {
        setLaunchFailed(true);
      }
    }, 2500);
  }

  function handleCopy() {
    if (navigator.clipboard && standardUpiUri) {
      navigator.clipboard.writeText(standardUpiUri);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  function handleConfirmPaid() {
    if (typeof onComplete === 'function') {
      onComplete({
        orderId: orderRef,
        transactionReference: transactionId,
        upiTransactionId: userUtr.trim() || null,
        upiApplication: isAndroid ? 'Android Native Intent' : 'UPI Intent',
        payerUpiId: null,
        amount: Number(amount),
        status: 'SUCCESS', // Unverified client return; backend routes to PAYMENT_REQUIRES_VERIFICATION
        rawData: `Customer returned from UPI app for ${transactionId} (UTR: ${userUtr || 'none'})`,
      });
    }
  }

  function handleUserCancel() {
    if (typeof onCancel === 'function') {
      onCancel({
        orderId: orderRef,
        transactionReference: transactionId,
        status: 'CANCELLED',
        rawData: `Customer cancelled payment flow for ${transactionId}`,
      });
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto animate-fadeIn">
      <div className="bg-card w-full max-w-lg rounded-2xl border border-border shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-cream/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Smartphone size={19} />
            </div>
            <div>
              <h3 className="font-bold text-text text-base">Pay Using UPI App</h3>
              <p className="text-[11px] text-muted">
                Order Reference: <span className="font-mono font-medium text-text">{orderRef}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleUserCancel}
            className="p-1 rounded-lg text-muted hover:text-text hover:bg-primary-light transition-colors"
            title="Cancel Payment"
          >
            <X size={18} />
          </button>
        </div>

        {/* Amount & Merchant Beneficiary Card */}
        <div className="p-5 bg-primary-light/50 border-b border-primary/20 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-primary uppercase tracking-wider">Backend-Confirmed Amount</p>
            <p className="text-2xl font-black text-primary">{hasValidAmount ? formatCurrency(amount) : '—'}</p>
            <p className="text-[10px] text-muted font-mono mt-0.5">Ref: {transactionId}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-muted">Merchant Beneficiary</p>
            <p className="text-xs font-bold text-text">{merchantName || 'Unavailable'}</p>
            <p className="text-[10px] font-mono text-muted">{merchantUpiId || 'Not configured'}</p>
          </div>
        </div>

        {/* Main Body */}
        <div className="p-6 space-y-5">
          {!hasValidMerchant || !hasValidAmount ? (
            <div className="p-4 bg-rose-50 rounded-xl border border-rose-200 text-xs text-rose-900 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertCircle size={15} className="text-rose-700 shrink-0" />
                <span>Unable to Prepare UPI Intent</span>
              </div>
              <p className="text-[11px]">
                Merchant UPI configuration or verified order amount is missing from the backend response. Your order remains in pending state.
              </p>
            </div>
          ) : isAndroid ? (
            <div className="space-y-4">
              <div className="p-4 bg-cream rounded-xl border border-border text-center space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                  <Smartphone size={14} />
                  <span>Android Native UPI Intent</span>
                </div>

                <p className="text-xs text-text font-semibold">
                  Google Pay, PhonePe, Paytm, BHIM &amp; other installed UPI apps
                </p>
                <p className="text-[11px] text-muted leading-relaxed">
                  Tapping below launches Android&apos;s native application chooser so the operating system displays the compatible UPI applications installed on your device.
                </p>

                <div className="pt-2">
                  <a
                    href={standardUpiUri}
                    onClick={() => handleLaunchNativeChooser(false)}
                    className="btn btn-primary w-full py-3 flex items-center justify-center gap-2.5 text-sm font-bold shadow-md hover:shadow-lg transition-all"
                  >
                    <Smartphone size={18} />
                    <span>Pay by any UPI App</span>
                    <ExternalLink size={15} />
                  </a>
                </div>
              </div>

              {hasLaunched && (
                <div className="p-3.5 bg-blue-50/80 rounded-xl border border-blue-200 text-xs text-blue-900 space-y-1.5 animate-fadeIn">
                  <div className="flex items-center gap-1.5 font-bold text-blue-950">
                    <Clock size={15} className="text-blue-700 shrink-0" />
                    <span>Awaiting Payment Authorization</span>
                  </div>
                  <p className="text-[11px] text-blue-800 leading-relaxed">
                    After authorizing the payment inside your UPI app, return here and tap <strong>&quot;I Have Completed Payment&quot;</strong> so MediLoop AI can record and verify the transaction.
                  </p>
                </div>
              )}

              {launchFailed && (
                <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-2 animate-fadeIn">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertCircle size={15} className="text-amber-700 shrink-0" />
                    <span>No Compatible UPI Application Opened</span>
                  </div>
                  <p className="text-[11px] text-amber-300 leading-relaxed">
                    No compatible UPI application was found on this device, or the browser blocked the intent. Your order and payment remain safely in <strong>Pending</strong> state.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleLaunchNativeChooser(true)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0D0B06] border border-amber-700/60 text-amber-300 font-semibold text-[11px] hover:bg-amber-950/60 transition-colors"
                  >
                    Retry UPI App Chooser
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Non-Android / Desktop Browser Guidance */
            <div className="space-y-3">
              <div className="p-4 bg-amber-950/50 rounded-xl border border-amber-700/60 text-xs text-amber-200 space-y-2">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertCircle size={16} className="text-amber-400 shrink-0" />
                  <span>Android Device Required for Native UPI App Chooser</span>
                </div>
                <p className="text-[11px] text-amber-300 leading-relaxed">
                  A desktop browser cannot enumerate or launch installed Android UPI applications directly. Open this checkout on an Android mobile device to launch the native UPI app chooser, or copy the backend-generated UPI payment link below. Your order remains in <strong>Payment Pending</strong> state.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex-1 px-3 py-2 bg-cream rounded-xl border border-border text-[11px] font-mono text-muted truncate select-all">
                  {standardUpiUri}
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="btn btn-secondary text-xs px-3 py-2 shrink-0 flex items-center gap-1.5"
                  title="Copy UPI payment link"
                >
                  {copied ? <Check size={14} className="text-primary" /> : <Copy size={14} />}
                  <span>{copied ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Optional UTR / Reference Evidence Input */}
          <div className="p-3.5 bg-cream/70 rounded-xl border border-border space-y-2">
            <label className="block text-xs font-semibold text-text" htmlFor="utr-input">
              UPI Transaction ID / 12-digit UTR (Optional)
            </label>
            <input
              id="utr-input"
              type="text"
              maxLength={22}
              value={userUtr}
              onChange={e => setUserUtr(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
              placeholder="e.g. 421100987654 (from your UPI receipt)"
              className="w-full px-3 py-2 text-xs border border-[#6B5520] rounded-xl bg-[#0D0B06] text-[#F5D46B] placeholder-[#B5A77E] focus:outline-none focus:ring-1 focus:ring-primary font-mono"
            />
            <p className="text-[10px] text-muted">
              MediLoop AI verifies the received amount against the backend order total before confirming your order.
            </p>
          </div>

          {/* Security Notice */}
          <div className="flex items-start gap-2 p-3 bg-cream rounded-xl border border-border text-[11px] text-muted">
            <Shield size={15} className="text-primary shrink-0 mt-0.5" />
            <span>
              <strong>Security Guarantee:</strong> MediLoop AI never requests or stores your UPI PIN. You authorize transactions exclusively inside your chosen UPI application.
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-cream/70 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleUserCancel}
            disabled={isSubmitting}
            className="btn btn-secondary text-xs w-full sm:w-auto"
          >
            Cancel Payment
          </button>

          <button
            type="button"
            onClick={handleConfirmPaid}
            disabled={isSubmitting || !hasValidAmount || !hasValidMerchant}
            className="btn btn-primary text-xs sm:text-sm py-2 px-6 flex items-center justify-center gap-2 w-full sm:w-auto shadow-sm"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Recording response…</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={16} />
                <span>I Have Completed Payment</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
