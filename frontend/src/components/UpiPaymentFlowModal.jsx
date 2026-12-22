import React, { useState } from 'react';
import {
  Smartphone,
  QrCode,
  Copy,
  Check,
  AlertCircle,
  ExternalLink,
  Shield,
  X,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { generateQrSvg } from '../utils/qrCode';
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
  const [showQrFallback, setShowQrFallback] = useState(false);

  // Platform detection: detect Android vs Desktop/Other
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

  const merchantUpiId = initData?.recipientUpiId || 'mediloop@upi';
  const merchantName = initData?.recipientName || 'MediLoop AI';
  const parsedAmount = Number(initData?.amount);
  const hasValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  // Exact backend-confirmed amount — never recalculated or defaulted to 0
  const amount = hasValidAmount ? parsedAmount.toFixed(2) : '';
  const transactionId = initData?.transactionReference || '';
  const orderRef = initData?.orderReference || '';
  const orderDescription = `Order ${orderRef}`;

  // Standard UPI payment URI format specified by NPCI & user requirements:
  // upi://pay?pa=MERCHANT_UPI_ID&pn=MERCHANT_NAME&am=AMOUNT&tr=TRANSACTION_ID&tn=ORDER_DESCRIPTION&cu=INR
  const standardUpiUri = hasValidAmount
    ? `upi://pay?pa=${encodeURIComponent(merchantUpiId)}&pn=${encodeURIComponent(merchantName)}&am=${amount}&tr=${encodeURIComponent(transactionId)}&tn=${encodeURIComponent(orderDescription)}&cu=INR`
    : '';

  // Invokes Android's native application chooser via standard UPI deep link
  function handleLaunchNativeChooser(triggerNavigation = false) {
    setLaunchFailed(false);
    setHasLaunched(true);

    if (triggerNavigation) {
      try {
        window.location.assign(standardUpiUri);
      } catch {
        window.location.href = standardUpiUri;
      }
    }

    // Track window blur to detect if Android OS or external app successfully took focus
    const handleBlur = () => {
      window.removeEventListener('blur', handleBlur);
      clearTimeout(timer);
    };
    window.addEventListener('blur', handleBlur, { once: true });

    // Graceful detection if no app is installed or browser blocked intent resolution
    const timer = setTimeout(() => {
      window.removeEventListener('blur', handleBlur);
      if (!document.hidden) {
        setLaunchFailed(true);
      }
    }, 2500);
  }

  function handleCopy() {
    if (navigator.clipboard) {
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
        upiApplication: isAndroid ? 'Android Native Intent' : 'Desktop UPI QR',
        payerUpiId: null,
        amount: Number(amount),
        status: 'SUCCESS', // Submitted client evidence; backend routes to PAYMENT_REQUIRES_VERIFICATION
        rawData: `Customer submitted payment evidence for ${transactionId} (UTR: ${userUtr || 'none'})`,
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

  const qrSvg = hasValidAmount ? generateQrSvg(standardUpiUri, 220) : null;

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
              <h3 className="font-bold text-text text-base">Direct UPI Payment</h3>
              <p className="text-[11px] text-muted">
                Order Reference: <span className="font-mono font-medium text-text">{orderRef}</span>
              </p>
            </div>
          </div>
          <button
            onClick={handleUserCancel}
            className="p-1 rounded-lg text-muted hover:text-text hover:bg-neutral-100 transition-colors"
            title="Cancel Payment"
          >
            <X size={18} />
          </button>
        </div>

        {/* Amount & Merchant Beneficiary Card */}
        <div className="p-5 bg-primary-light/50 border-b border-primary/20 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-primary uppercase tracking-wider">Total Payable Amount</p>
            <p className="text-2xl font-black text-primary">{formatCurrency(amount)}</p>
            <p className="text-[10px] text-muted font-mono mt-0.5">Ref: {transactionId}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-muted">Merchant Beneficiary</p>
            <p className="text-xs font-bold text-text">{merchantName}</p>
            <p className="text-[10px] font-mono text-muted">{merchantUpiId}</p>
          </div>
        </div>

        {/* Main Body */}
        <div className="p-6 space-y-5">
          {/* 1. Android Mobile Flow (Native Intent Chooser) */}
          {isAndroid && !showQrFallback ? (
            <div className="space-y-4">
              <div className="p-4 bg-cream rounded-xl border border-border text-center space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                  <Smartphone size={14} />
                  <span>Android Native Intent Resolver</span>
                </div>

                <p className="text-xs text-text font-semibold">
                  Pay securely using any UPI app on this device
                </p>
                <p className="text-[11px] text-muted leading-relaxed">
                  Tapping the button below launches Android&apos;s native application chooser (<strong>&quot;Open with&quot;</strong>). Select your preferred UPI app (Google Pay, PhonePe, Paytm, BHIM, etc.) to review and authorize the payment.
                </p>

                {/* Android Native Deep Link Action Button */}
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

              {/* Waiting for Return / Instruction Box */}
              {hasLaunched && (
                <div className="p-3.5 bg-blue-50/80 rounded-xl border border-blue-200 text-xs text-blue-900 space-y-1.5 animate-fadeIn">
                  <div className="flex items-center gap-1.5 font-bold text-blue-950">
                    <Clock size={15} className="text-blue-700 shrink-0" />
                    <span>Awaiting Payment Authorization</span>
                  </div>
                  <p className="text-[11px] text-blue-800 leading-relaxed">
                    Once you complete or authorize the transaction inside your chosen UPI application, return here and tap <strong>&quot;I Have Completed Payment&quot;</strong> below.
                  </p>
                </div>
              )}

              {/* Graceful Fallback if No Compatible App Installed or Launch Blocked */}
              {launchFailed && (
                <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-2 animate-fadeIn">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertCircle size={15} className="text-amber-700 shrink-0" />
                    <span>UPI App Chooser Didn&apos;t Open?</span>
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    If this device has no compatible UPI applications installed, or if your browser blocked intent resolution, you can scan the QR code using another phone or copy the UPI link.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleLaunchNativeChooser(true)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold text-[11px] hover:bg-amber-100 transition-colors"
                    >
                      Retry App Chooser
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowQrFallback(true)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold text-[11px] hover:bg-amber-100 transition-colors"
                    >
                      Show QR Code Instead
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* 2. Desktop Browser & Unsupported Device Fallback */
            <div className="space-y-4">
              <div className="p-3.5 bg-neutral-50 rounded-xl border border-neutral-200 text-center space-y-1">
                <p className="text-xs font-bold text-text flex items-center justify-center gap-1.5">
                  <QrCode size={16} className="text-primary" />
                  <span>Scan QR Code with any UPI App</span>
                </p>
                <p className="text-[11px] text-muted">
                  {isAndroid
                    ? 'Scan using another UPI-enabled smartphone.'
                    : 'Android native app chooser is available on Android mobile devices. On desktop, please scan this QR code using any UPI app on your phone.'}
                </p>
              </div>

              {/* High-Resolution SVG QR Code */}
              <div className="flex justify-center py-1">
                <div className="p-3 bg-white rounded-2xl border-2 border-border shadow-sm inline-block">
                  {qrSvg ? (
                    <div
                      className="w-48 h-48 sm:w-52 sm:h-52"
                      dangerouslySetInnerHTML={{ __html: qrSvg }}
                    />
                  ) : (
                    <div className="w-48 h-48 flex items-center justify-center text-xs text-muted">
                      Generating QR code…
                    </div>
                  )}
                </div>
              </div>

              {/* Copy UPI Link Option */}
              <div className="flex items-center gap-2">
                <div className="flex-1 px-3 py-2 bg-cream rounded-xl border border-border text-[11px] font-mono text-muted truncate select-all">
                  {standardUpiUri}
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="btn btn-secondary text-xs px-3 py-2 shrink-0 flex items-center gap-1.5"
                  title="Copy payment link"
                >
                  {copied ? <Check size={14} className="text-primary" /> : <Copy size={14} />}
                  <span>{copied ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>

              {isAndroid && (
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => setShowQrFallback(false)}
                    className="text-xs font-semibold text-primary hover:underline flex items-center justify-center gap-1 mx-auto"
                  >
                    <Smartphone size={13} />
                    <span>Back to Android native chooser</span>
                  </button>
                </div>
              )}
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
              className="w-full px-3 py-2 text-xs border border-border rounded-xl bg-white focus:outline-none focus:ring-1 focus:ring-primary font-mono"
            />
            <p className="text-[10px] text-muted">
              Entering your bank UTR accelerates manual reconciliation by our administrative desk.
            </p>
          </div>

          {/* Security Notice: Never ask for UPI PIN */}
          <div className="flex items-start gap-2 p-3 bg-neutral-50 rounded-xl border border-neutral-200 text-[11px] text-neutral-600">
            <Shield size={15} className="text-primary shrink-0 mt-0.5" />
            <span>
              <strong>Security Guarantee:</strong> MediLoop AI never requests or stores your 4- or 6-digit secret UPI PIN. You authorize transactions exclusively inside your authentic UPI application.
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
            disabled={isSubmitting}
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
