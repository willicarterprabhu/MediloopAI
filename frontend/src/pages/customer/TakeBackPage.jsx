import { useState, useEffect, useRef } from 'react';
import AppShell from '../../components/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  getCollectionPointsList,
  submitTakeBack,
  getTakeBackList,
  advanceTakeBackRequest,
  IS_MOCK,
} from '../../api/index';
import { formatDate, formatDateTime } from '../../utils/formatters';
import { validateFileType, validateFileSize } from '../../utils/validators';
import {
  isMobileDevice,
  requestCurrentLocation,
  sortCollectionPointsByDistance,
  formatDistanceLabel,
} from '../../utils/geoLocation';
import {
  Recycle,
  Shield,
  HelpCircle,
  Camera,
  Upload,
  CheckCircle2,
  Calendar,
  Clock,
  MapPin,
  Navigation,
  Loader2,
  Truck,
  ArrowRight,
  ArrowLeft,
  AlertTriangle,
  Sparkles,
  Info,
  Check,
  Building2,
  PackageCheck,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';

const STEP_CHIPS = ['Register', 'Identify', 'Collection method', 'Schedule', 'Track'];

const PACKAGING_CONDITIONS = [
  'Original strip/box (intact)',
  'Partially used / opened',
  'Damaged strip / loose tablets',
  'No packaging / loose',
];

const TIME_SLOTS = [
  { id: '10-12', label: '10:00 AM - 12:00 PM', available: true },
  { id: '12-14', label: '12:00 PM - 02:00 PM', available: false, note: 'Slot Full' },
  { id: '14-16', label: '02:00 PM - 04:00 PM', available: true },
  { id: '16-18', label: '04:00 PM - 06:00 PM', available: true },
];

const TIMELINE_STEPS = [
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'SCHEDULED', label: 'Scheduled' },
  { key: 'COLLECTED', label: 'Collected' },
  { key: 'HANDED_OVER', label: 'Handed over' },
  { key: 'FINAL_HANDLING_CONFIRMED', label: 'Final handling confirmed' },
];

export default function TakeBackPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [activeTabStep, setActiveTabStep] = useState(0); // 0: Register, 1: Identify, 2: Collection, 3: Schedule, 4: Track
  const [collectionPoints, setCollectionPoints] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  // Form State
  const [medicineType, setMedicineType] = useState('UNIDENTIFIED'); // 'IDENTIFIED' | 'UNIDENTIFIED'
  const [identifiedForm, setIdentifiedForm] = useState({
    name: '',
    manufacturer: '',
    batch: '',
    expiryDate: '',
    quantity: '1 strip',
    condition: PACKAGING_CONDITIONS[0],
    notes: '',
  });
  const [unidentifiedForm, setUnidentifiedForm] = useState({
    quantity: 'approx. 10 loose capsules',
    notes: '',
  });
  const [photoFile, setPhotoFile] = useState(null);
  const [photoError, setPhotoError] = useState('');
  const photoInputRef = useRef(null);

  // Collection method
  const [selectedPointId, setSelectedPointId] = useState('');
  const [collectionMethod, setCollectionMethod] = useState('DROP_OFF'); // 'DROP_OFF' | 'PICKUP'
  const [isMobile, setIsMobile] = useState(() => isMobileDevice());
  const [userCoords, setUserCoords] = useState(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');

  // Schedule
  const [scheduleDate, setScheduleDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [scheduleSlot, setScheduleSlot] = useState(TIME_SLOTS[0].label);

  // Confirmation result
  const [submittedRequest, setSubmittedRequest] = useState(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => 'ml-tb-' + Math.random().toString(36).substring(2, 10));

  // Load points & user requests
  async function loadData() {
    try {
      const [pts, reqs] = await Promise.all([
        getCollectionPointsList(),
        getTakeBackList(),
      ]);
      setCollectionPoints(pts);
      setMyRequests(reqs);

      // Default point
      if (pts.length > 0 && !selectedPointId) {
        const defaultPt = pts.find(p => p.acceptsUnidentified) || pts[0];
        setSelectedPointId(defaultPt.id);
      }
    } catch (err) {
      addToast(err.message || 'Error loading take-back data', 'error');
    }
  }

  useEffect(() => {
    loadData();
  }, [user]);

  useEffect(() => {
    function handleResize() {
      setIsMobile(isMobileDevice());
    }
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  async function handleUseCurrentLocation() {
    if (locating) return;
    setLocating(true);
    setLocationError('');
    try {
      const coords = await requestCurrentLocation();
      setUserCoords(coords);
      const sorted = sortCollectionPointsByDistance(collectionPoints, coords);
      const nearestEligible = sorted.find(
        (pt) => Number.isFinite(pt.distanceKm) && (medicineType === 'IDENTIFIED' || pt.acceptsUnidentified)
      );
      if (nearestEligible) {
        setSelectedPointId(nearestEligible.id);
      }
    } catch (err) {
      setLocationError(err.message || 'Unable to retrieve your current location. Please select a collection point manually.');
    } finally {
      setLocating(false);
    }
  }

  // Handle Photo selection
  function handlePhotoSelect(e) {
    const file = e.target.files?.[0];
    setPhotoError('');
    if (!file) return;

    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setPhotoError('Please upload JPG or PNG images only.');
      setPhotoFile(null);
      return;
    }

    if (!validateFileSize(file, 5)) {
      setPhotoError('Photo size exceeds 5 MB limit.');
      setPhotoFile(null);
      return;
    }

    setPhotoFile(file);
    addToast('Photo attached for storage (identification is not run on photos).', 'info');
  }

  // Simulated "Scan packaging" button for Identified medicines
  function handleScanPackaging() {
    setIdentifiedForm({
      name: 'Amoxicillin & Potassium Clavulanate 625mg',
      manufacturer: 'Cipla Healthcare Ltd.',
      batch: 'BAT-CLAV982',
      expiryDate: '2025-08-31',
      quantity: '2 strips (12 tablets)',
      condition: 'Original strip/box (intact)',
      notes: 'Sample expired prescription medicine scanned.',
    });
    addToast('Sample packaging scanned and auto-filled (Simulated).', 'success');
  }

  // Handle Submission
  async function handleSubmitTakeBack() {
    if (submitting) return;

    if (!selectedPointId) {
      addToast('Please select a collection point.', 'error');
      return;
    }

    const pt = collectionPoints.find(p => p.id === selectedPointId);
    if (medicineType === 'UNIDENTIFIED' && pt && !pt.acceptsUnidentified) {
      addToast('Selected point only accepts identified medicines. Please choose another location.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        type: medicineType,
        medicineName: medicineType === 'IDENTIFIED' ? identifiedForm.name : null,
        expiryDate: medicineType === 'IDENTIFIED' ? identifiedForm.expiryDate : null,
        quantity: medicineType === 'IDENTIFIED' ? identifiedForm.quantity : unidentifiedForm.quantity,
        packagingCondition: medicineType === 'IDENTIFIED' ? identifiedForm.condition : null,
        notes: medicineType === 'IDENTIFIED' ? identifiedForm.notes : unidentifiedForm.notes,
        photoUrl: photoFile ? photoFile.name : null,
        collectionPointId: selectedPointId,
        method: collectionMethod,
        scheduleDate,
        scheduleSlot,
        idempotencyKey,
      };

      const result = await submitTakeBack(payload);
      setSubmittedRequest(result);
      setActiveTabStep(4); // Move to Track step
      addToast(`Collection request ${result.referenceNumber} created!`, 'success');
      // Refresh list
      loadData();
      // Reset idempotency key
      setIdempotencyKey('ml-tb-' + Math.random().toString(36).substring(2, 10));
    } catch (err) {
      addToast(err.message || 'Error submitting take-back request.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  // Mock testing helper: advance take-back status
  async function handleDemoAdvance(reqId) {
    setActionLoadingId(reqId);
    try {
      const result = await advanceTakeBackRequest(reqId, '1 package', '0.25');
      addToast(`Status advanced to ${result.takeBack.status}.`, 'success');
      loadData();
    } catch (err) {
      addToast(err.message || 'Cannot advance request.', 'error');
    } finally {
      setActionLoadingId(null);
    }
  }

  function getTimelineIndex(status) {
    const idx = TIMELINE_STEPS.findIndex(s => s.key === status);
    return idx >= 0 ? idx : 0;
  }

  const displayedCollectionPoints = userCoords
    ? sortCollectionPointsByDistance(collectionPoints, userCoords)
    : collectionPoints.map(pt => ({ ...pt, distanceKm: null }));
  const hasAnyCoordinates = displayedCollectionPoints.some(pt => Number.isFinite(pt.distanceKm));

  const selectedPoint = collectionPoints.find(p => p.id === selectedPointId);

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto pb-12 space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-4">
          <div>
            <h1 className="page-title mb-1">Medicine Take-Back</h1>
            <p className="text-sm text-muted">
              Safely return expired, unwanted, or unidentified household medicines for verified environmental disposal.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              onClick={() => setActiveTabStep(4)}
              className={`btn text-xs py-1.5 px-3 flex items-center gap-1.5 ${activeTabStep === 4 ? 'btn-primary' : 'btn-secondary'
                }`}
            >
              <PackageCheck size={14} />
              <span>Track My Requests ({myRequests.length})</span>
            </button>
          </div>
        </div>

        {/* Safety Disclaimer Banner */}

        {/* Step Chips Flow Indicator */}
        <div className="bg-card rounded-2xl border border-border p-3 sm:p-4 shadow-sm">
          <div className="flex items-center justify-between overflow-x-auto gap-2 no-scrollbar">
            {STEP_CHIPS.map((stepName, index) => {
              const isCurrent = activeTabStep === index;
              const isPassed = activeTabStep > index;

              return (
                <button
                  key={stepName}
                  type="button"
                  onClick={() => setActiveTabStep(index)}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-all shrink-0 ${isCurrent
                    ? 'bg-primary text-black shadow-sm'
                    : isPassed
                      ? 'bg-primary-light text-primary border border-primary/20'
                      : 'bg-cream text-muted border border-border'
                    }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${isCurrent
                      ? 'bg-black text-primary'
                      : isPassed
                        ? 'bg-primary text-black'
                        : 'bg-muted/20 text-muted'
                      }`}
                  >
                    {isPassed ? '✓' : index + 1}
                  </span>
                  <span>{stepName}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* STEP 0: REGISTER (Choose Identified vs Unidentified) */}
        {activeTabStep === 0 && (
          <div className="card space-y-6">
            <div className="border-b border-border pb-3">
              <h2 className="text-lg font-bold text-text">Select Waste Type</h2>
              <p className="text-xs text-muted">
                Choose whether you know the medicine name or have loose, unlabelled pharmaceutical waste.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Unidentified Card */}
              <div
                onClick={() => setMedicineType('UNIDENTIFIED')}
                className={`p-5 rounded-2xl border-2 cursor-pointer transition-all flex flex-col justify-between ${medicineType === 'UNIDENTIFIED'
                  ? 'border-primary bg-primary-light/40 shadow-sm ring-1 ring-primary'
                  : 'border-border bg-card hover:border-primary/40'
                  }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-primary-light flex items-center justify-center text-primary font-bold">
                      ?
                    </div>
                    <span className="badge-gray text-xs">Unidentified Waste</span>
                  </div>

                  <div>
                    <h3 className="font-bold text-base text-text">Unidentified Medicines</h3>
                    <p className="text-xs text-muted mt-1 leading-relaxed">
                      Loose capsules, torn strips, liquids with washed labels, or unknown tablets.
                    </p>
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-between text-xs font-bold text-primary">
                  <span>Selected {medicineType === 'UNIDENTIFIED' ? '✓' : ''}</span>
                  <ArrowRight size={16} />
                </div>
              </div>

              {/* Identified Card */}
              <div
                onClick={() => setMedicineType('IDENTIFIED')}
                className={`p-5 rounded-2xl border-2 cursor-pointer transition-all flex flex-col justify-between ${medicineType === 'IDENTIFIED'
                  ? 'border-primary bg-primary-light/40 shadow-sm ring-1 ring-primary'
                  : 'border-border bg-card hover:border-primary/40'
                  }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-primary-light flex items-center justify-center text-primary">
                      <Recycle size={20} />
                    </div>
                    <span className="badge-primary text-xs">Identified Box/Strip</span>
                  </div>

                  <div>
                    <h3 className="font-bold text-base text-text">Identified Packaging</h3>
                    <p className="text-xs text-muted mt-1 leading-relaxed">
                      Intact packaging, branded strips, or bottles with visible drug name and expiry details.
                    </p>
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-between text-xs font-bold text-primary">
                  <span>Selected {medicineType === 'IDENTIFIED' ? '✓' : ''}</span>
                  <ArrowRight size={16} />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setActiveTabStep(1)}
                className="btn btn-primary flex items-center gap-2"
              >
                <span>Continue to Identify</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 1: IDENTIFY (Fill Details) */}
        {activeTabStep === 1 && (
          <div className="card space-y-6">
            <div className="border-b border-border pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-text">
                  {medicineType === 'IDENTIFIED' ? 'Medicine Details' : 'Unidentified Medicine'}
                </h2>
                <p className="text-xs text-muted">
                  {medicineType === 'IDENTIFIED'
                    ? 'Provide product name, batch, expiry, and quantity.'
                    : 'Approximate quantity only. Never guess names.'}
                </p>
              </div>
              <span className={`text-xs px-2.5 py-1 rounded-full font-bold ${medicineType === 'IDENTIFIED' ? 'bg-primary-light text-primary' : 'bg-cream text-muted border'
                }`}>
                {medicineType}
              </span>
            </div>

            {/* IDENTIFIED FLOW */}
            {medicineType === 'IDENTIFIED' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between p-3 bg-cream rounded-xl border border-border">
                  <div className="flex items-center gap-2 text-xs">
                    <Sparkles size={16} className="text-primary" />
                    <span>Have packaging ready? Try auto-fill recognition.</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleScanPackaging}
                    className="btn btn-secondary py-1 px-2.5 text-xs flex items-center gap-1.5"
                  >
                    <Camera size={14} />
                    <span>Scan packaging</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1 sm:col-span-2">
                    <label className="block text-xs font-semibold text-text" htmlFor="id-med-name">
                      Medicine / Product Name
                    </label>
                    <input
                      id="id-med-name"
                      type="text"
                      value={identifiedForm.name}
                      onChange={e => setIdentifiedForm({ ...identifiedForm, name: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-text" htmlFor="id-med-qty">
                      Quantity
                    </label>
                    <input
                      id="id-med-qty"
                      type="text"
                      value={identifiedForm.quantity}
                      onChange={e => setIdentifiedForm({ ...identifiedForm, quantity: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-text" htmlFor="id-med-exp">
                      Expiry Date
                    </label>
                    <input
                      id="id-med-exp"
                      type="date"
                      value={identifiedForm.expiryDate}
                      onChange={e => setIdentifiedForm({ ...identifiedForm, expiryDate: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#6B5520] rounded-xl text-[#F5D46B] focus:outline-none focus:ring-1 focus:ring-primary bg-[#0D0B06]"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <label className="block text-xs font-semibold text-text" htmlFor="id-med-cond">
                      Packaging Condition
                    </label>
                    <select
                      id="id-med-cond"
                      value={identifiedForm.condition}
                      onChange={e => setIdentifiedForm({ ...identifiedForm, condition: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#6B5520] rounded-xl text-[#F5D46B] focus:outline-none focus:ring-1 focus:ring-primary bg-[#0D0B06]"
                    >
                      {PACKAGING_CONDITIONS.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* UNIDENTIFIED FLOW */}
            {medicineType === 'UNIDENTIFIED' && (
              <div className="space-y-4">

                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-text" htmlFor="unid-qty">
                      Approximate Quantity
                    </label>
                    <input
                      id="unid-qty"
                      type="text"
                      value={unidentifiedForm.quantity}
                      onChange={e => setUnidentifiedForm({ ...unidentifiedForm, quantity: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-text" htmlFor="unid-notes">
                      Anything you know (Optional)
                    </label>
                    <textarea
                      id="unid-notes"
                      rows={2}
                      value={unidentifiedForm.notes}
                      onChange={e => setUnidentifiedForm({ ...unidentifiedForm, notes: e.target.value })}
                      placeholder="e.g. Found in drawer, blue tablets, cough syrup bottle with damaged label"
                      className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Optional Photo Upload */}
            <div className="space-y-2 pt-2 border-t border-border">
              <label className="block text-xs font-semibold text-text">
                Medicines Images
              </label>

              <div
                onClick={() => photoInputRef.current?.click()}
                className="border-2 border-dashed border-border rounded-xl p-4 text-center cursor-pointer hover:border-primary/50 bg-cream/40 transition-colors"
              >
                <input
                  type="file"
                  ref={photoInputRef}
                  onChange={handlePhotoSelect}
                  accept="image/jpeg,image/png"
                  className="hidden"
                />
                <div className="flex items-center justify-center gap-2 text-xs text-muted">
                  <Camera size={16} className="text-primary" />
                  <span>{photoFile ? photoFile.name : 'Click to attach photo (JPG/PNG max 5 MB)'}</span>
                </div>
              </div>
              {photoError && <p className="text-xs text-red-600">{photoError}</p>}
            </div>

            {/* Navigation */}
            <div className="flex items-center justify-between pt-4 border-t border-border">
              <button
                type="button"
                onClick={() => setActiveTabStep(0)}
                className="btn btn-secondary flex items-center gap-1.5"
              >
                <ArrowLeft size={16} /> Back
              </button>

              <button
                type="button"
                onClick={() => setActiveTabStep(2)}
                className="btn btn-primary flex items-center gap-2"
              >
                <span>Continue to Collection</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: COLLECTION METHOD (Choose Chennai Point & Drop-off/Pickup) */}
        {activeTabStep === 2 && (
          <div className="card space-y-6">
            <div className="border-b border-border pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-text">Authorized Collection Points (Chennai)</h2>
                <p className="text-xs text-muted">
                  Select a certified drop-off depot or arrange doorstep pickup.
                </p>
              </div>
            </div>

            {/* Mobile-only Current Location Finder */}
            {isMobile && (
              <div className="p-4 rounded-2xl border border-primary/25 bg-primary-light/50 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-text flex items-center gap-1.5">
                      <Navigation size={15} className="text-primary shrink-0" />
                      <span>Find Nearest Authorized Depots</span>
                    </p>
                    <p className="text-xs text-muted">
                      Find authorized medicine collection points nearest to you.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    disabled={locating}
                    className="btn btn-primary text-xs py-2 px-4 flex items-center justify-center gap-2 shrink-0"
                  >
                    {locating ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>Retrieving location…</span>
                      </>
                    ) : (
                      <span>📍 Use My Current Location</span>
                    )}
                  </button>
                </div>

                {locationError && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                    <AlertTriangle size={15} className="text-amber-600 shrink-0 mt-0.5" />
                    <span>{locationError}</span>
                  </div>
                )}

                {userCoords && hasAnyCoordinates && (
                  <div className="flex items-center justify-between text-xs text-primary font-medium pt-1">
                    <span>✓ Sorted by nearest distance from your current location.</span>
                    <button
                      type="button"
                      onClick={() => setUserCoords(null)}
                      className="underline text-muted hover:text-text"
                    >
                      Reset order
                    </button>
                  </div>
                )}

                {userCoords && !hasAnyCoordinates && (
                  <div className="p-3 rounded-xl bg-cream border border-border text-xs text-muted flex items-start gap-2">
                    <Info size={15} className="text-primary shrink-0 mt-0.5" />
                    <span>
                      Your location was retrieved, but verified GPS coordinates are not yet configured for the authorized collection-point registry. Please select a collection point manually below.
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* List of 6 Collection Points */}
            <div className="space-y-3">
              {displayedCollectionPoints.map(point => {
                const isSelected = selectedPointId === point.id;
                const canAccept = medicineType === 'IDENTIFIED' || point.acceptsUnidentified;
                const distanceLabel = formatDistanceLabel(point.distanceKm);

                return (
                  <div
                    key={point.id}
                    onClick={() => canAccept && setSelectedPointId(point.id)}
                    className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${!canAccept
                      ? 'opacity-50 bg-[#0D0B06] border-border cursor-not-allowed'
                      : isSelected
                        ? 'border-primary bg-primary-light shadow-sm ring-1 ring-primary cursor-pointer'
                        : 'border-border bg-card hover:border-primary/40 cursor-pointer'
                      }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-text">{point.name}</span>
                        {distanceLabel && (
                          <span className="text-[11px] font-bold text-primary bg-primary-light px-2 py-0.5 rounded-full border border-primary/20">
                            📍 {distanceLabel}
                          </span>
                        )}
                        {point.acceptsUnidentified ? (
                          <span className="badge-success text-[10px] py-0 px-2">Accepts unidentified</span>
                        ) : (
                          <span className="badge-gray text-[10px] py-0 px-2">Identified only</span>
                        )}
                        {point.supportsPickup && (
                          <span className="badge-primary text-[10px] py-0 px-2">Pickup available</span>
                        )}
                      </div>

                      <p className="text-xs text-muted flex items-center gap-1">
                        <MapPin size={12} className="text-primary shrink-0" />
                        <span>{point.address}</span>
                      </p>

                      <p className="text-[11px] text-muted flex items-center gap-1">
                        <Clock size={12} className="shrink-0" />
                        <span>Operating Hours: {point.hours}</span>
                      </p>

                      {!canAccept && (
                        <p className="text-[11px] text-amber-700 font-medium">
                          Disabled: This location only accepts identified original packaging.
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        disabled={!canAccept}
                        onClick={() => setSelectedPointId(point.id)}
                        className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-all ${isSelected
                          ? 'bg-primary text-black'
                          : 'bg-cream text-text border border-border hover:bg-primary-light'
                          }`}
                      >
                        {isSelected ? 'Selected ✓' : 'Select'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Method Choice: Drop-off vs Pickup */}
            <div className="pt-4 border-t border-border space-y-3">
              <h3 className="font-bold text-sm text-text">Choose Handover Method</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCollectionMethod('DROP_OFF')}
                  className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all ${collectionMethod === 'DROP_OFF'
                    ? 'border-primary bg-primary-light ring-1 ring-primary'
                    : 'border-border bg-card hover:border-primary/40'
                    }`}
                >
                  <Building2 size={20} className="text-primary mt-0.5" />
                  <div>
                    <p className="font-bold text-sm text-text">Self Drop-Off</p>
                    <p className="text-xs text-muted">Drop off in the secure MediLoop collection bin at the depot.</p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={selectedPoint && !selectedPoint.supportsPickup}
                  onClick={() => setCollectionMethod('PICKUP')}
                  className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all ${selectedPoint && !selectedPoint.supportsPickup
                    ? 'opacity-40 cursor-not-allowed bg-[#0D0B06] border-border'
                    : collectionMethod === 'PICKUP'
                      ? 'border-primary bg-primary-light ring-1 ring-primary'
                      : 'border-border bg-card hover:border-primary/40'
                    }`}
                >
                  <Truck size={20} className="text-primary mt-0.5" />
                  <div>
                    <p className="font-bold text-sm text-text">Scheduled Courier Pickup</p>
                    <p className="text-xs text-muted">Authorized collection courier collects from your doorstep.</p>
                  </div>
                </button>
              </div>
            </div>

            {/* Navigation */}
            <div className="flex items-center justify-between pt-4 border-t border-border">
              <button
                type="button"
                onClick={() => setActiveTabStep(1)}
                className="btn btn-secondary flex items-center gap-1.5"
              >
                <ArrowLeft size={16} /> Back
              </button>

              <button
                type="button"
                onClick={() => setActiveTabStep(3)}
                className="btn btn-primary flex items-center gap-2"
              >
                <span>Continue to Schedule</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: SCHEDULE & SUBMIT */}
        {activeTabStep === 3 && (
          <div className="card space-y-6">
            <div className="border-b border-border pb-3">
              <h2 className="text-lg font-bold text-text">Schedule Handover Slot</h2>
              <p className="text-xs text-muted">
                Choose a convenient date (next 7 days) and time window for drop-off or pickup.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-text" htmlFor="tb-schedule-date">
                  Handover Date *
                </label>
                <input
                  id="tb-schedule-date"
                  type="date"
                  value={scheduleDate}
                  min={new Date().toISOString().slice(0, 10)}
                  max={new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)}
                  onChange={e => setScheduleDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary bg-white"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="block text-xs font-semibold text-text">
                  Time Slot *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {TIME_SLOTS.map(slot => {
                    const isSelected = scheduleSlot === slot.label;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => slot.available && setScheduleSlot(slot.label)}
                        className={`p-3 rounded-xl border text-left flex items-center justify-between text-xs transition-all ${!slot.available
                          ? 'opacity-40 bg-[#0D0B06] border-border cursor-not-allowed'
                          : isSelected
                            ? 'border-primary bg-primary-light font-bold text-primary ring-1 ring-primary'
                            : 'border-border bg-card text-text hover:border-primary/40'
                          }`}
                      >
                        <span>{slot.label}</span>
                        {slot.note ? (
                          <span className="badge-warn text-[10px]">{slot.note}</span>
                        ) : isSelected ? (
                          <span className="text-primary font-bold">Selected ✓</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Summary Review */}
            <div className="p-4 bg-cream rounded-2xl border border-border text-xs space-y-2">
              <h4 className="font-bold text-text uppercase tracking-wider text-[11px]">Request Summary</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-muted">
                <div>
                  <span>Waste Type:</span>{' '}
                  <strong className="text-text">{medicineType}</strong>
                </div>
                <div>
                  <span>Quantity:</span>{' '}
                  <strong className="text-text">
                    {medicineType === 'IDENTIFIED' ? identifiedForm.quantity : unidentifiedForm.quantity}
                  </strong>
                </div>
                <div>
                  <span>Depot:</span>{' '}
                  <strong className="text-text">{selectedPoint?.name}</strong>
                </div>
                <div>
                  <span>Method & Slot:</span>{' '}
                  <strong className="text-text">{collectionMethod} • {scheduleSlot}</strong>
                </div>
              </div>
            </div>

            {/* Navigation & Submit Button */}
            <div className="flex items-center justify-between pt-4 border-t border-border">
              <button
                type="button"
                onClick={() => setActiveTabStep(2)}
                disabled={submitting}
                className="btn btn-secondary flex items-center gap-1.5"
              >
                <ArrowLeft size={16} /> Back
              </button>

              <button
                type="button"
                onClick={handleSubmitTakeBack}
                disabled={submitting}
                className="btn btn-primary flex items-center gap-2 min-w-[200px] justify-center"
              >
                {submitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Submitting request...</span>
                  </>
                ) : (
                  <>
                    <span>Submit Take-Back Request</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: TRACK ("My Requests" & Confirmation) */}
        {activeTabStep === 4 && (
          <div className="space-y-6">
            {/* Confirmation Box (if just submitted) */}
            {submittedRequest && (
              <div className="card border-l-4 border-emerald-500 bg-emerald-50/50 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-base">
                    <CheckCircle2 size={20} className="text-emerald-600" />
                    <span>Take-Back Request Submitted!</span>
                  </div>
                  <span className="badge-success text-xs font-mono font-bold">
                    {submittedRequest.referenceNumber}
                  </span>
                </div>

                <p className="text-xs text-emerald-900 leading-relaxed">
                  Your reference number is <strong>{submittedRequest.referenceNumber}</strong>. Hand over your package at{' '}
                  <strong>{submittedRequest.collectionPointName}</strong> on <strong>{formatDate(submittedRequest.scheduleDate)}</strong> ({submittedRequest.scheduleSlot}).
                </p>

                <div className="p-3 bg-emerald-950/40 rounded-xl border border-emerald-700/60 text-xs text-emerald-200 space-y-1">
                  <p className="font-bold">Handover Instructions:</p>
                  <p className="text-[11px] leading-relaxed">
                    1. Place medicine strips or loose waste in a sealed paper bag or pouch.<br />
                    2. Write reference number <strong>{submittedRequest.referenceNumber}</strong> clearly on the bag.<br />
                    3. Hand over at depot reception or to the pickup partner.
                  </p>
                </div>
              </div>
            )}

            {/* Requests List */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-text">My Collection Requests</h3>
                  <p className="text-xs text-muted">
                    Track timeline status through all 6 verified handling stages.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadData}
                  className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1"
                >
                  <RefreshCw size={12} />
                  <span>Refresh</span>
                </button>
              </div>

              {myRequests.length === 0 ? (
                <div className="card text-center py-12 space-y-3">
                  <Recycle size={36} className="text-muted mx-auto" />
                  <p className="text-sm font-semibold text-text">No Take-Back Requests Yet</p>
                  <p className="text-xs text-muted max-w-sm mx-auto">
                    Return expired, unwanted, or unidentified medicines to earn verified MediEarth impact badges.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTabStep(0)}
                    className="btn btn-primary text-xs py-1.5 px-4 inline-flex items-center gap-1.5"
                  >
                    <span>Register a medicine</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              ) : (
                myRequests.map(req => {
                  const currentTimelineIdx = getTimelineIndex(req.status);
                  const isFinalConfirmed = req.status === 'FINAL_HANDLING_CONFIRMED';

                  return (
                    <div key={req.id} className="card p-5 space-y-5 border border-border shadow-sm">
                      {/* Card Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-border pb-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm text-primary">
                            {req.referenceNumber || req.id}
                          </span>
                          {req.type === 'IDENTIFIED' ? (
                            <span className="badge-primary text-xs">Identified</span>
                          ) : (
                            <span className="badge-gray text-xs">Unidentified Waste</span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 self-start sm:self-auto text-xs">
                          <span className="text-muted">{formatDateTime(req.submittedAt)}</span>
                          <span className={`px-2.5 py-0.5 rounded-full font-bold text-xs ${isFinalConfirmed
                            ? 'bg-success-bg text-success-text'
                            : 'bg-primary-light text-primary'
                            }`}>
                            {req.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>

                      {/* Request Details */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-cream/40 p-3 rounded-xl border border-border">
                        <div>
                          <span className="text-muted block">Content:</span>
                          <span className="font-bold text-text">
                            {req.type === 'IDENTIFIED' ? (req.medicineName || 'Identified medicine') : 'Unidentified medicine'}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted block">Quantity:</span>
                          <span className="font-bold text-text">{req.quantity}</span>
                        </div>
                        <div>
                          <span className="text-muted block">Depot & Slot:</span>
                          <span className="font-medium text-text">
                            {req.collectionPointName || 'Authorized Point'} ({req.scheduleSlot})
                          </span>
                        </div>
                      </div>

                      {/* Six-Step Timeline */}
                      <div className="py-3 px-1 sm:px-4">
                        <p className="text-[11px] font-bold text-muted uppercase tracking-wider mb-3">
                          6-Step Responsible Handling Pipeline
                        </p>
                        <div className="relative flex items-center justify-between">
                          <div className="absolute top-1/2 left-0 right-0 -translate-y-1/2 h-0.5 bg-border -z-0" />
                          <div
                            className="absolute top-1/2 left-0 -translate-y-1/2 h-0.5 bg-primary transition-all duration-500 -z-0"
                            style={{
                              width: `${(currentTimelineIdx / (TIMELINE_STEPS.length - 1)) * 100}%`,
                            }}
                          />

                          {TIMELINE_STEPS.map((step, idx) => {
                            const isCompleted = idx <= currentTimelineIdx;
                            const isCurrent = idx === currentTimelineIdx;

                            return (
                              <div key={step.key} className="flex flex-col items-center z-10">
                                <div
                                  className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold transition-all shadow-xs ${isCompleted
                                    ? 'bg-primary text-black ring-2 ring-black'
                                    : 'bg-card border border-border text-muted ring-2 ring-white'
                                    }`}
                                >
                                  {isCompleted ? <Check size={12} strokeWidth={3} /> : idx + 1}
                                </div>
                                <span
                                  className={`text-[10px] mt-1.5 text-center max-w-[65px] leading-tight ${isCurrent
                                    ? 'text-primary font-bold'
                                    : isCompleted
                                      ? 'text-text font-medium'
                                      : 'text-muted'
                                    }`}
                                >
                                  {step.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Final Status Note */}
                      <div className="text-xs text-muted">
                        {isFinalConfirmed ? (
                          <div className="p-2.5 bg-success-bg/50 rounded-xl text-success-text font-medium flex items-center gap-2">
                            <CheckCircle2 size={16} />
                            <span>
                              Final handling confirmed by environmental partner. Contribution added to your MediEarth profile!
                            </span>
                          </div>
                        ) : (
                          <p className="italic">
                            The final status is only reached when an authorized environmental partner confirms safe neutralization and disposal.
                          </p>
                        )}
                      </div>

                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
