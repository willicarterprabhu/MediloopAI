import React from 'react';
import { Smartphone, Check, Sparkles, ArrowRight, Shield } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';

const UPI_APPS = [
  {
    id: 'GPAY',
    name: 'Google Pay',
    subtext: 'Tez / Google Wallet',
    bgColor: 'hover:border-blue-400 hover:bg-blue-50/40',
    activeColor: 'border-blue-600 bg-blue-50 ring-2 ring-blue-500/20 text-blue-900',
    iconColor: 'bg-blue-600 text-white',
    shortName: 'GPay',
  },
  {
    id: 'PHONEPE',
    name: 'PhonePe',
    subtext: 'BHIM PhonePe UPI',
    bgColor: 'hover:border-purple-400 hover:bg-purple-50/40',
    activeColor: 'border-purple-600 bg-purple-50 ring-2 ring-purple-500/20 text-purple-900',
    iconColor: 'bg-purple-700 text-white',
    shortName: 'PhonePe',
  },
  {
    id: 'PAYTM',
    name: 'Paytm',
    subtext: 'Paytm Payments Bank / UPI',
    bgColor: 'hover:border-sky-400 hover:bg-sky-50/40',
    activeColor: 'border-sky-600 bg-sky-50 ring-2 ring-sky-500/20 text-sky-900',
    iconColor: 'bg-sky-600 text-white',
    shortName: 'Paytm',
  },
  {
    id: 'OTHER',
    name: 'Other UPI Apps',
    subtext: 'BHIM, CRED, Bank UPI & QR',
    bgColor: 'hover:border-primary/50 hover:bg-primary-light/40',
    activeColor: 'border-primary bg-primary-light ring-2 ring-primary/20 text-primary',
    iconColor: 'bg-primary text-white',
    shortName: 'Other Apps',
  },
];

export default function UpiConversationalPopup({
  selectedApp,
  onSelectApp,
  onProceed,
  isInitiating,
  orderTotal,
}) {
  const currentApp = UPI_APPS.find(a => a.id === selectedApp) || UPI_APPS[0];

  return (
    <div className="mt-4 p-4 sm:p-5 rounded-2xl bg-cream border border-primary/25 shadow-sm space-y-4 transition-all animate-fadeIn">
      {/* Bot Chat Header */}
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-full bg-primary flex items-center justify-center text-white shrink-0 shadow-sm ring-4 ring-primary/10">
          <Sparkles size={18} />
        </div>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-primary uppercase tracking-wider">
              MediLoop AI Assistant
            </span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-primary-light text-primary font-medium">
              <Shield size={10} /> Direct UPI
            </span>
          </div>
          {/* Conversational Question */}
          <div className="p-3 bg-white rounded-2xl rounded-tl-sm border border-border/80 shadow-xs text-xs sm:text-sm text-text font-medium leading-relaxed">
            "Which UPI application would you prefer to use for your payment?"
          </div>
        </div>
      </div>

      {/* UPI App Selection Chips / Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
        {UPI_APPS.map(app => {
          const isSelected = selectedApp === app.id;
          return (
            <button
              key={app.id}
              type="button"
              onClick={() => onSelectApp(app.id)}
              className={`p-3 rounded-xl border text-left flex flex-col justify-between gap-2 transition-all ${
                isSelected
                  ? app.activeColor + ' shadow-sm'
                  : 'bg-white border-border ' + app.bgColor
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${app.iconColor}`}
                >
                  {app.shortName.substring(0, 2)}
                </div>
                {isSelected && (
                  <div className="w-4 h-4 rounded-full bg-primary text-white flex items-center justify-center">
                    <Check size={11} strokeWidth={3} />
                  </div>
                )}
              </div>

              <div>
                <p className="font-bold text-xs sm:text-sm text-text">{app.name}</p>
                <p className="text-[10px] text-muted line-clamp-1">{app.subtext}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Action Bar */}
      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-border/60">
        <div className="text-xs text-muted flex items-center gap-1.5">
          <span>Preferred UPI app:</span>
          <strong className="text-text font-semibold">{currentApp.name}</strong>
        </div>

        <button
          type="button"
          onClick={onProceed}
          disabled={isInitiating}
          className="btn btn-primary text-xs sm:text-sm py-2 px-5 flex items-center gap-2 justify-center shadow-sm"
        >
          {isInitiating ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Initiating UPI payment…</span>
            </>
          ) : (
            <>
              <span>Pay {formatCurrency(orderTotal)} via {currentApp.name}</span>
              <ArrowRight size={15} />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
