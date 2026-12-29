import React, { useRef } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  X,
  Download,
  Printer,
  ShieldCheck,
  Smartphone,
  Building,
  Receipt,
  FileCheck,
  Sparkles,
} from 'lucide-react';
import { formatCurrency, formatDateTime } from '../utils/formatters';

export default function PaymentReceiptModal({ receipt, onClose }) {
  const receiptPrintRef = useRef(null);

  if (!receipt) return null;

  const isCod = (receipt.paymentMethod || '').toUpperCase() === 'COD'
    || receipt.receiptType === 'COD_ACKNOWLEDGEMENT'
    || receipt.receiptType === 'COD_RECEIPT';
  const isVerified = receipt.verified || receipt.paymentStatus === 'PAYMENT_SUCCESS';
  const isFailed = receipt.paymentStatus === 'PAYMENT_FAILED';
  const isCancelled = receipt.paymentStatus === 'PAYMENT_CANCELLED';

  function handlePrint() {
    window.print();
  }

  function handleDownload() {
    // Generate an offline-friendly HTML receipt document and download it
    const printContent = receiptPrintRef.current ? receiptPrintRef.current.innerHTML : '';
    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Receipt-${receipt.orderId}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 20px; color: #1e293b; background: #faf7f0; }
    .receipt-box { max-width: 550px; margin: 0 auto; background: #fff; padding: 30px; border-radius: 16px; border: 1px solid #e2e8f0; }
    .header { text-align: center; border-bottom: 2px dashed #cbd5e1; padding-bottom: 20px; margin-bottom: 20px; }
    .logo { font-size: 24px; font-weight: bold; color: #3f7d58; }
    .amount { font-size: 32px; font-weight: 800; color: #1e293b; margin: 10px 0; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: bold; }
    .badge-success { background: #dcfce7; color: #15803d; }
    .badge-pending { background: #fef3c7; color: #b45309; }
    .row { display: flex; justify-content: space-between; font-size: 13px; margin: 8px 0; }
    .label { color: #64748b; }
    .val { font-weight: 600; text-align: right; }
    .divider { border-top: 1px solid #e2e8f0; margin: 16px 0; }
    .items-table { width: 100%; border-collapse: collapse; font-size: 12px; margin: 12px 0; }
    .items-table th, .items-table td { text-align: left; padding: 6px; border-bottom: 1px solid #f1f5f9; }
    .items-table th { color: #64748b; font-size: 11px; text-transform: uppercase; }
    .footer { text-align: center; font-size: 11px; color: #94a3b8; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px; }
  </style>
</head>
<body>
  <div class="receipt-box">
    ${printContent}
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MediLoop-${isVerified ? 'Receipt' : 'Acknowledgement'}-${receipt.orderId}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm overflow-y-auto print:p-0 print:bg-white print:static">
      <div className="bg-card w-full max-w-lg rounded-2xl border border-border shadow-2xl overflow-hidden my-6 print:shadow-none print:border-none print:w-full print:max-w-none">
        {/* Modal Top Bar (hidden on print) */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-cream/70 print:hidden">
          <div className="flex items-center gap-2">
            <Receipt size={18} className="text-primary" />
            <span className="text-sm font-bold text-text">
              {isCod
                ? (isVerified ? 'Cash on Delivery Receipt' : 'Order Acknowledgement (COD)')
                : (isVerified ? 'Digital Payment Receipt' : 'Payment Acknowledgement')}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-muted hover:text-text hover:bg-primary-light transition-colors"
            aria-label="Close receipt"
          >
            <X size={18} />
          </button>
        </div>

        {/* Printable Receipt Content */}
        <div ref={receiptPrintRef} className="p-6 space-y-6 print:p-8 bg-card print:bg-white">
          {/* Header Branding */}
          <div className="text-center space-y-2 border-b border-dashed border-border pb-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-light text-primary text-xs font-bold uppercase tracking-wider">
              <Sparkles size={14} />
              <span>MediLoop AI Healthcare</span>
            </div>
            <h2 className="text-xl font-bold text-text">
              {isCod
                ? (isVerified ? 'Cash on Delivery Payment Receipt' : 'Cash on Delivery Order Acknowledgement')
                : (isVerified ? 'UPI Payment Receipt' : 'UPI Payment Acknowledgement')}
            </h2>
            <p className="text-[11px] text-muted">
              Prescription Order Reference: <span className="font-mono font-semibold text-text">{receipt.orderId}</span>
            </p>

            {/* Status Indicator */}
            <div className="pt-2">
              {isCod ? (
                isVerified ? (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/60 text-emerald-300 border border-emerald-700/60 text-xs font-semibold">
                    <CheckCircle2 size={15} className="text-emerald-400" />
                    <span>Cash Payment Collected & Confirmed</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-950/60 text-blue-300 border border-blue-700/60 text-xs font-semibold">
                    <Clock size={15} className="text-blue-400" />
                    <span>Pay on Delivery</span>
                  </div>
                )
              ) : isVerified ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/60 text-emerald-300 border border-emerald-700/60 text-xs font-semibold">
                  <CheckCircle2 size={15} className="text-emerald-400" />
                  <span>Payment Verified & Confirmed</span>
                </div>
              ) : isFailed ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-950/60 text-red-300 border border-red-700/60 text-xs font-semibold">
                  <AlertTriangle size={15} className="text-red-400" />
                  <span>Payment Failed</span>
                </div>
              ) : isCancelled ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1F1D17] text-[#D6CCB2] border border-[#5A4719] text-xs font-semibold">
                  <AlertTriangle size={15} />
                  <span>Payment Cancelled</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-950/60 text-amber-300 border border-amber-700/60 text-xs font-semibold">
                  <Clock size={15} className="text-amber-400" />
                  <span>Verification Pending (Awaiting Bank Reconciliation)</span>
                </div>
              )}
            </div>

            {/* Big Amount */}
            <div className="pt-2">
              <span className="text-3xl font-extrabold text-primary tracking-tight">
                {formatCurrency(receipt.amount || receipt.totalAmount || 0)}
              </span>
              <p className="text-[11px] text-muted mt-0.5">
                {isCod && !isVerified ? 'Payable on delivery in Indian Rupees (INR)' : 'Amount in Indian Rupees (INR)'}
              </p>
            </div>
          </div>

          {/* Method-Specific Notice */}
          {isCod && !isVerified && (
            <div className="p-3.5 bg-blue-50/80 rounded-xl border border-blue-200 text-xs text-blue-900 space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <ShieldCheck size={16} className="text-blue-700" />
                <span>Cash on Delivery Notice</span>
              </div>
              <p className="text-[11px] leading-relaxed opacity-90">
                Your order has been placed with Cash on Delivery. You can pay the delivery partner when your order arrives. Your order will be processed after the required pharmacist verification.
              </p>
            </div>
          )}

          {!isCod && !isVerified && (
            <div className="p-3.5 bg-amber-50/80 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <ShieldCheck size={16} className="text-amber-700" />
                <span>Authoritative Verification Notice:</span>
              </div>
              <p className="text-[11px] leading-relaxed opacity-90">
                This document serves as an official transaction acknowledgement. MediLoop AI reconciles direct UPI Intent payments against bank records before confirming prescription fulfillment. Official tax receipt becomes downloadable once verified.
              </p>
            </div>
          )}

          {/* Transaction Metadata Grid */}
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between items-center py-1 border-b border-border/50">
              <span className="text-muted">{isCod ? 'Order / COD Reference:' : 'Transaction Reference:'}</span>
              <span className="font-mono font-bold text-text select-all">{receipt.transactionReference || 'N/A'}</span>
            </div>

            {!isCod && receipt.upiTransactionId && (
              <div className="flex justify-between items-center py-1 border-b border-border/50">
                <span className="text-muted">UPI UTR / Txn ID:</span>
                <span className="font-mono font-bold text-emerald-800 select-all">{receipt.upiTransactionId}</span>
              </div>
            )}

            <div className="flex justify-between items-center py-1 border-b border-border/50">
              <span className="text-muted">{isCod && !isVerified ? 'Order Date & Time:' : 'Payment Date & Time:'}</span>
              <span className="font-medium text-text">{formatDateTime(receipt.paymentDateTime)}</span>
            </div>

            <div className="flex justify-between items-center py-1 border-b border-border/50">
              <span className="text-muted">{isCod ? 'Payment Method:' : 'Payment Method & App:'}</span>
              <span className="font-semibold text-text">
                {isCod
                  ? `Cash on Delivery (${isVerified ? 'Collected' : 'Pay on Delivery'})`
                  : `${receipt.paymentMethod || 'UPI'} • ${receipt.upiApplication || 'UPI App'}`}
              </span>
            </div>

            {!isCod && receipt.payerUpiId && (
              <div className="flex justify-between items-center py-1 border-b border-border/50">
                <span className="text-muted">Payer VPA / Account:</span>
                <span className="font-mono font-medium text-text">{receipt.payerUpiId}</span>
              </div>
            )}

            {!isCod && receipt.recipientName && (
              <div className="flex justify-between items-center py-1 border-b border-border/50">
                <span className="text-muted">Beneficiary Name:</span>
                <span className="font-semibold text-text">{receipt.recipientName}</span>
              </div>
            )}

            {!isCod && receipt.recipientUpiId && (
              <div className="flex justify-between items-center py-1 border-b border-border/50">
                <span className="text-muted">Beneficiary UPI ID:</span>
                <span className="font-mono font-medium text-text">{receipt.recipientUpiId}</span>
              </div>
            )}

            {receipt.verificationSource && (
              <div className="flex justify-between items-center py-1 border-b border-border/50">
                <span className="text-muted">Verification Source:</span>
                <span className="font-semibold text-primary">{receipt.verificationSource}</span>
              </div>
            )}

            {receipt.customerName && (
              <div className="flex justify-between items-center py-1 border-b border-border/50">
                <span className="text-muted">Customer:</span>
                <span className="font-medium text-text">{receipt.customerName}</span>
              </div>
            )}

            {receipt.deliveryAddress && (
              <div className="flex justify-between items-start py-1 border-b border-border/50">
                <span className="text-muted shrink-0 pr-4">Delivery Address:</span>
                <span className="font-medium text-text text-right text-[11px] leading-tight">{receipt.deliveryAddress}</span>
              </div>
            )}
          </div>

          {/* Ordered Medicines Breakdown */}
          {receipt.items && receipt.items.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-border">
              <h4 className="text-[11px] font-bold text-muted uppercase tracking-wider">
                Prescription Items Summary
              </h4>
              <div className="bg-cream/40 rounded-xl p-3 border border-border/80 space-y-2">
                {receipt.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-center text-xs">
                    <div>
                      <p className="font-semibold text-text">{item.medicineName}</p>
                      <p className="text-[10px] text-muted">
                        {item.strength} • {item.quantity} pack(s) • {item.provider || 'MediLoop'}
                      </p>
                    </div>
                    <span className="font-bold text-text">{formatCurrency(item.finalPrice || (item.price * item.quantity))}</span>
                  </div>
                ))}

                <div className="pt-2 border-t border-border/60 text-xs space-y-1">
                  {receipt.subtotal != null && (
                    <div className="flex justify-between text-muted text-[11px]">
                      <span>Subtotal:</span>
                      <span>{formatCurrency(receipt.subtotal)}</span>
                    </div>
                  )}
                  {receipt.deliveryFee != null && (
                    <div className="flex justify-between text-muted text-[11px]">
                      <span>Verified Doorstep Delivery Fee:</span>
                      <span>{formatCurrency(receipt.deliveryFee)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-text text-xs pt-1 border-t border-border/40">
                    <span>Total Paid / Payable:</span>
                    <span className="text-primary">{formatCurrency(receipt.totalAmount || receipt.amount)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Receipt Footer */}
          <div className="text-center pt-3 border-t border-border text-[10px] text-muted space-y-1">
            <p>MediLoop AI Healthcare Technologies • Chennai, Tamil Nadu, India</p>
            <p className="text-[9px] opacity-75">
              {isCod
                ? 'Cash on Delivery • Payment collected by authorized delivery personnel upon delivery'
                : 'Secure Direct UPI Intent Settlement • Compliant with RBI & NPCI Digital Guidelines'}
            </p>
          </div>
        </div>

        {/* Modal Actions (hidden on print) */}
        <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 px-6 py-4 bg-cream/70 border-t border-border print:hidden">
          <button
            type="button"
            onClick={handlePrint}
            className="btn btn-secondary text-xs flex items-center gap-1.5 w-full sm:w-auto justify-center"
          >
            <Printer size={15} />
            <span>Print Receipt</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="btn btn-primary text-xs flex items-center gap-1.5 w-full sm:w-auto justify-center"
          >
            <Download size={15} />
            <span>{isVerified ? 'Download Receipt' : 'Download Acknowledgement'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary text-xs w-full sm:w-auto justify-center"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
