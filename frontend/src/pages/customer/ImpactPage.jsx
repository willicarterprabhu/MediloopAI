import { useState, useEffect } from 'react';
import AppShell from '../../components/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  getImpact,
  advanceTakeBackRequest,
  submitTakeBack,
  IS_MOCK,
} from '../../api/index';
import { formatDate } from '../../utils/formatters';
import {
  Leaf,
  Award,
  CheckCircle2,
  Clock,
  Scale,
  Package,
  Sparkles,
  Lock,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';

export default function ImpactPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [impactData, setImpactData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [testing10, setTesting10] = useState(false);

  async function loadImpact() {
    setLoading(true);
    try {
      const data = await getImpact();
      setImpactData(data);
    } catch (err) {
      addToast(err.message || 'Error loading MediEarth impact data.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadImpact();
  }, [user]);

  // Demo helper: For Karthik S (or any customer), register and confirm a 10th event to trigger the Environmental Champion popup!
  async function handleTriggerMilestone10() {
    setTesting10(true);
    try {
      // Create request
      const req = await submitTakeBack({
        type: 'IDENTIFIED',
        medicineName: 'Paracetamol 500mg',
        quantity: '1 strip',
        collectionPointId: 'cp-01',
        method: 'DROP_OFF',
        idempotencyKey: 'dev-milestone-10-' + Date.now(),
      });
      // Move directly through to FINAL_HANDLING_CONFIRMED
      for (let i = 0; i < 5; i++) {
        await advanceTakeBackRequest(req.id, '1 strip', '0.20');
      }
      addToast('Simulated take-back completed! Milestone reached.', 'success');
      // Reload impact & trigger modal
      window.location.reload();
    } catch (err) {
      addToast(err.message || 'Error triggering demo milestone.', 'error');
    } finally {
      setTesting10(false);
    }
  }

  const verifiedCount = impactData?.verifiedContributions || 0;
  const progressTo10 = Math.min(verifiedCount, 10);
  const progressPercent = Math.min((progressTo10 / 10) * 100, 100);

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto pb-12 space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-4">
          <div>
            <h1 className="page-title mb-1">MediEarth Environmental Impact</h1>
            <p className="text-sm text-muted">
              Verified safe medicine disposal metrics and community environmental milestones.
            </p>
          </div>

          <button
            type="button"
            onClick={loadImpact}
            className="btn btn-secondary self-start sm:self-auto text-xs py-1.5 px-3 flex items-center gap-1.5"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh Impact</span>
          </button>
        </div>

        {/* Verification Rule Notice */}
        <div className="card border-l-4 border-primary bg-primary-light p-3.5 flex items-start gap-2.5">
          <ShieldCheck size={18} className="text-primary shrink-0 mt-0.5" />
          <p className="text-xs text-primary font-medium leading-relaxed">
            <strong>Strict Environmental Audit Standard:</strong> Impact numbers are calculated <u>strictly</u> from partner-confirmed handovers and certified neutralization events. Unconfirmed returns or submissions do not count.
          </p>
        </div>

        {/* SECTION 1: IMPACT SUMMARY CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Card 1: Verified Collection Events */}
          <div className="card flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-success-bg text-success-text flex items-center justify-center shrink-0">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <p className="text-2xl font-bold text-text">
                {loading ? '…' : verifiedCount}
              </p>
              <p className="text-xs text-muted">Verified Collection Events</p>
            </div>
          </div>

          {/* Card 2: Packages / Items Returned */}
          <div className="card flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-primary-light text-primary flex items-center justify-center shrink-0">
              <Package size={24} />
            </div>
            <div>
              <p className="text-2xl font-bold text-text">
                {loading ? '…' : impactData?.packagesReturned ?? 0}
              </p>
              <p className="text-xs text-muted">Packages Safely Neutralized</p>
            </div>
          </div>

          {/* Card 3: Total Weight */}
          <div className="card flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Scale size={24} />
            </div>
            <div>
              <p className="text-2xl font-bold text-text">
                {loading
                  ? '…'
                  : impactData?.totalWeightKg != null
                  ? `${impactData.totalWeightKg.toFixed(2)} kg`
                  : 'Not measured'}
              </p>
              <p className="text-xs text-muted">Total Recorded Weight</p>
            </div>
          </div>
        </div>

        {/* SECTION 2: PROGRESS BAR TOWARD 10 */}
        <div className="card space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-text">10-Contribution Milestone Progress</h2>
              <p className="text-xs text-muted">
                Reach 10 partner-confirmed collection events to earn the Environmental Champion distinction.
              </p>
            </div>
            <span className="text-sm font-bold text-primary bg-primary-light px-3 py-1 rounded-full">
              {progressTo10} / 10
            </span>
          </div>

          {/* Progress track */}
          <div className="w-full bg-cream rounded-full h-3.5 border border-border overflow-hidden p-0.5">
            <div
              className="bg-primary h-full rounded-full transition-all duration-700 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="flex justify-between text-[11px] text-muted">
            <span>0 Returns</span>
            <span>5 Returns (Regular Returner)</span>
            <span>10 Returns (Champion)</span>
          </div>
        </div>

        {/* SECTION 3: BADGES */}
        <div className="card space-y-4">
          <div className="border-b border-border pb-2 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-text">Earned Badges & Distinctions</h2>
              <p className="text-xs text-muted">Environmental awards verified by partner disposal manifests.</p>
            </div>
            <span className="badge-simulated text-xs">Verified Badges</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {impactData?.badges?.map(badge => {
              const isUnlocked = badge.unlocked;

              return (
                <div
                  key={badge.id}
                  className={`p-4 rounded-2xl border text-center space-y-3 transition-all ${
                    isUnlocked
                      ? 'border-primary/40 bg-primary-light/30 shadow-xs'
                      : 'border-border bg-gray-50/60 opacity-60'
                  }`}
                >
                  <div
                    className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center shadow-xs ${
                      isUnlocked
                        ? 'bg-primary text-white'
                        : 'bg-cream border border-border text-muted'
                    }`}
                  >
                    {isUnlocked ? <Award size={28} /> : <Lock size={22} />}
                  </div>

                  <div>
                    <h3 className="font-bold text-sm text-text">{badge.name}</h3>
                    <p className="text-xs text-muted mt-1 leading-snug">
                      {isUnlocked
                        ? badge.description
                        : `Unlock with ${badge.threshold} verified collection${badge.threshold > 1 ? 's' : ''}.`}
                    </p>
                  </div>

                  <div>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-block ${
                        isUnlocked
                          ? 'bg-success-bg text-success-text'
                          : 'bg-cream text-muted border border-border'
                      }`}
                    >
                      {isUnlocked ? 'Unlocked ✓' : 'Locked'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Dev helper for Milestone 10 (especially for Karthik S who starts with 9!) */}
          {IS_MOCK && verifiedCount >= 9 && verifiedCount < 10 && (
            <div className="p-3 bg-amber-50 rounded-xl border border-amber-300 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-amber-900 font-medium flex items-center gap-1.5">
                <Sparkles size={14} className="text-amber-600" />
                <span>You have 9 verified contributions! Test unlocking milestone 10:</span>
              </span>
              <button
                type="button"
                onClick={handleTriggerMilestone10}
                disabled={testing10}
                className="btn btn-primary text-xs py-1 px-3 self-start sm:self-auto"
              >
                {testing10 ? 'Unlocking...' : 'Unlock Milestone 10 Now'}
              </button>
            </div>
          )}
        </div>

        {/* SECTION 4: CONTRIBUTION HISTORY */}
        <div className="card space-y-4">
          <div className="border-b border-border pb-2 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-text">Contribution History</h2>
              <p className="text-xs text-muted">
                Chronological ledger of returned medicine batches and verified environmental receipts.
              </p>
            </div>
            <span className="text-xs text-muted">
              {impactData?.history?.length ?? 0} total requests
            </span>
          </div>

          {(!impactData?.history || impactData.history.length === 0) ? (
            <div className="text-center py-8 text-xs text-muted">
              No take-back requests recorded yet. Return unwanted medicines to see your history here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border text-muted font-semibold bg-cream/50">
                    <th className="py-2.5 px-3">Reference</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Quantity</th>
                    <th className="py-2.5 px-3">Weight</th>
                    <th className="py-2.5 px-3 text-right">Verification Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {impactData.history.map(item => (
                    <tr key={item.id} className="hover:bg-cream/20">
                      <td className="py-2.5 px-3 font-mono font-bold text-text">
                        {item.referenceNumber || item.id}
                      </td>
                      <td className="py-2.5 px-3 text-muted">
                        {formatDate(item.date)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          item.type === 'IDENTIFIED' ? 'bg-primary-light text-primary' : 'bg-cream text-muted border'
                        }`}>
                          {item.type}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-text font-medium">
                        {item.quantity}
                      </td>
                      <td className="py-2.5 px-3 text-muted">
                        {item.weightKg != null ? `${item.weightKg} kg` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {item.isConfirmed ? (
                          <span className="badge-success text-[10px] py-0.5 px-2 font-bold">
                            Confirmed ✓
                          </span>
                        ) : (
                          <span className="badge-warn text-[10px] py-0.5 px-2">
                            Pending
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
