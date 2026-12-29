import React, { useState } from 'react';
import {
  Building2,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  X,
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';

export default function NetBankingSandboxModal({
  paymentData = {}, // { orderId, transactionReference, amount, upiApplication (bankName) }
  onComplete, // called with { transactionReference, outcome, gatewayTxnId, amount }
  onCancel,
  isVerifying,
}) {
  const [selectedOutcome, setSelectedOutcome] = useState('SUCCESS');

  const bankName = paymentData?.upiApplication || 'Selected Bank';
  const amount = Number(paymentData?.amount || 0).toFixed(2);
  const txnRef = paymentData?.transactionReference || '';
  const orderId = paymentData?.orderId || '';

  function handleSandboxSubmit() {
    if (selectedOutcome === 'CANCELLED') {
      onCancel?.({
        transactionReference: txnRef,
        outcome: 'CANCELLED',
        amount: Number(amount),
      });
      return;
    }

    const gatewayTxnId =
      selectedOutcome === 'SUCCESS'
        ? `SBX-NB-${Date.now().toString().slice(-8)}`
        : null;

    onComplete?.({
      transactionReference: txnRef,
      outcome: selectedOutcome,
      gatewayTxnId,
      amount: Number(amount),
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto animate-fadeIn">
      <div className="bg-card w-full max-w-lg rounded-2xl border border-border shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-cream/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Building2 size={19} />
            </div>
            <div>
              <h3 className="font-bold text-text text-base">Net Banking Gateway Sandbox</h3>
              <p className="text-[11px] text-muted">
                Order: <span className="font-mono font-medium text-text">{orderId}</span> • Ref:{' '}
                <span className="font-mono font-medium text-text">{txnRef}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onCancel?.({ transactionReference: txnRef, outcome: 'CANCELLED', amount: Number(amount) })}
            disabled={isVerifying}
            className="p-1 rounded-lg text-muted hover:text-text hover:bg-primary-light transition-colors"
            title="Cancel Transaction"
          >
            <X size={18} />
          </button>
        </div>

        {/* Amount & Bank Banner */}
        <div className="p-5 bg-primary-light/50 border-b border-primary/20 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-primary uppercase tracking-wider">Payable Amount</p>
            <p className="text-2xl font-black text-primary">{formatCurrency(amount)}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-muted">Banking Institution</p>
            <p className="text-xs font-bold text-text">{bankName}</p>
            <span className="inline-block mt-0.5 text-[10px] px-2 py-0.5 rounded-full bg-amber-950/70 text-amber-300 border border-amber-700/60 font-semibold">
              SANDBOX MODE
            </span>
          </div>
        </div>

        {/* Sandbox Simulation Controls */}
        <div className="p-6 space-y-4">
          <div className="p-3.5 bg-blue-950/60 rounded-xl border border-blue-700/60 text-xs text-blue-200 flex items-start gap-2.5">
            <ShieldCheck size={17} className="text-blue-400 shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed">
              <strong>Official Sandbox Environment:</strong> MediLoop AI never collects or stores real banking User IDs, passwords, or OTPs. Select a sandbox outcome below to simulate the bank&apos;s response and return to MediLoop AI for server-side verification.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-text">Simulate Bank Authentication Outcome:</p>
            <div className="space-y-2 text-xs">
              {[
                { id: 'SUCCESS', label: 'Approve Payment (Simulated Bank Success)', icon: CheckCircle2, color: 'text-emerald-400' },
                { id: 'FAILED', label: 'Failed Authentication', icon: XCircle, color: 'text-rose-400' },
                { id: 'INVALID_OTP', label: 'Incorrect OTP', icon: AlertTriangle, color: 'text-amber-400' },
                { id: 'TIMEOUT', label: 'Transaction Timeout', icon: Clock, color: 'text-amber-400' },
                { id: 'CANCELLED', label: 'Cancel Transaction', icon: XCircle, color: 'text-muted' },
              ].map((opt) => {
                const Icon = opt.icon;
                return (
                  <label
                    key={opt.id}
                    className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                      selectedOutcome === opt.id
                        ? 'border-primary bg-primary-light/60 ring-1 ring-primary'
                        : 'border-border bg-[#0D0B06] hover:border-primary/40'
                    }`}
                  >
                    <input
                      type="radio"
                      name="nb-sandbox-outcome"
                      value={opt.id}
                      checked={selectedOutcome === opt.id}
                      onChange={() => setSelectedOutcome(opt.id)}
                      className="accent-primary"
                    />
                    <Icon size={16} className={opt.color} />
                    <span className="font-semibold text-text">{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-cream/70 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onCancel?.({ transactionReference: txnRef, outcome: 'CANCELLED', amount: Number(amount) })}
            disabled={isVerifying}
            className="btn btn-secondary text-xs w-full sm:w-auto"
          >
            Cancel & Return
          </button>

          <button
            type="button"
            onClick={handleSandboxSubmit}
            disabled={isVerifying}
            className="btn btn-primary text-xs sm:text-sm py-2 px-6 flex items-center justify-center gap-2 w-full sm:w-auto shadow-sm"
          >
            {isVerifying ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Verifying with backend…</span>
              </>
            ) : (
              <span>Complete Sandbox Transaction</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
