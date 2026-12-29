import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../../components/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useSessionExpired } from '../../context/SessionExpiredContext';
import {
  uploadPrescription,
  updatePrescriptionItems,
  confirmPrescription,
  placeOrder,
  compareMedicines,
  initiateUpiPayment,
  sendPaymentCallback,
  getPaymentStatus,
  getPaymentReceipt,
  initiateNetBankingPayment,
  verifyNetBankingPayment,
} from '../../api/index';
import UpiPaymentFlowModal from '../../components/UpiPaymentFlowModal';
import NetBankingSandboxModal from '../../components/NetBankingSandboxModal';
import PaymentReceiptModal from '../../components/PaymentReceiptModal';
import { OTC_ADDONS } from '../../utils/seedData';
import { formatCurrency } from '../../utils/formatters';
import {
  parsePackUnits,
  parseDosageSchedule,
  resolvePrescribedQuantity,
  calculateItemPricing,
  calculateMedicineRowPricing,
  verifyNppaReference,
  calculateOrderTotals,
  roundCurrency,
} from '../../utils/pricingEngine';
import {
  validateFileType,
  validateFileSize,
  validatePhone,
  validatePincode,
  isServiceablePincode,
  validateArea,
  validateUpiId,
  validateCardNumber,
  validateExpiry,
  validateCvv,
} from '../../utils/validators';
import {
  Upload,
  FileText,
  Lock,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Smartphone,
  Building2,
  Truck,
  ArrowRight,
  ArrowLeft,
  XCircle,
  Clock,
  Shield,
  HelpCircle,
  Scale,
  ExternalLink,
  RefreshCw,
  Check,
} from 'lucide-react';

const BANKS = [
  'State Bank of India',
  'HDFC Bank',
  'ICICI Bank',
  'Axis Bank',
  'Indian Bank',
  'Punjab National Bank',
  'Kotak Mahindra Bank',
];

const STEPS = ['Scan', 'Medicines', 'Address', 'Payment', 'Confirmed'];

export default function OrderMedicinesPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const { triggerSessionExpiry } = useSessionExpired();
  const navigate = useNavigate();

  // Step state (0: Scan, 1: Medicines, 2: Address, 3: Payment, 4: Confirmed)
  const [currentStep, setCurrentStep] = useState(0);

  // 1. Scan State
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const fileInputRef = useRef(null);

  // 2. Prescription & Medicines State
  const [prescription, setPrescription] = useState(null);
  const [prescriptionItems, setPrescriptionItems] = useState([]);
  const [selectedOtc, setSelectedOtc] = useState([]);
  const [showAutomatedChecks, setShowAutomatedChecks] = useState(false);
  const [isUpdatingItems, setIsUpdatingItems] = useState(false);
  const [comparisons, setComparisons] = useState(null);
  const [isComparing, setIsComparing] = useState(false);
  const [comparisonSummary, setComparisonSummary] = useState('');

  // 3. Address State
  const [address, setAddress] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    street: '',
    area: '',
    pincode: '',
  });
  const [addressErrors, setAddressErrors] = useState({});

  // 4. Payment State
  const [paymentMethod, setPaymentMethod] = useState('UPI'); // 'UPI', 'CARD', 'NETBANKING', 'COD'
  const [activeUpiPayment, setActiveUpiPayment] = useState(null);
  const [showUpiFlowModal, setShowUpiFlowModal] = useState(false);
  const [activeNetBankingPayment, setActiveNetBankingPayment] = useState(null);
  const [showNetBankingModal, setShowNetBankingModal] = useState(false);
  const [isVerifyingNetBanking, setIsVerifyingNetBanking] = useState(false);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [receiptData, setReceiptData] = useState(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [isCheckingPaymentStatus, setIsCheckingPaymentStatus] = useState(false);
  const [upiId, setUpiId] = useState('');
  const [cardData, setCardData] = useState({
    number: '',
    expiry: '',
    cvv: '',
  });
  const [selectedBank, setSelectedBank] = useState(BANKS[0]);
  const [paymentErrors, setPaymentErrors] = useState({});
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => 'ml-order-' + Math.random().toString(36).substring(2, 11));

  // 5. Confirmed State
  const [confirmedOrder, setConfirmedOrder] = useState(null);

  // ── Restore pending cart from sessionStorage (after re-login from session expiry) ──
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('ml_pending_cart');
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || !Array.isArray(saved.items)) return;
      // Restore state from the saved snapshot
      if (saved.prescriptionItems) setPrescriptionItems(saved.prescriptionItems);
      if (saved.selectedOtc) setSelectedOtc(saved.selectedOtc);
      if (saved.prescription) setPrescription(saved.prescription);
      if (saved.address) setAddress(saved.address);
      if (saved.step != null) setCurrentStep(Math.min(saved.step, 3)); // max out at Payment step
      // Consume the snapshot so it's not restored again
      sessionStorage.removeItem('ml_pending_cart');
      addToast('Your cart has been restored. Please review and confirm your order.', 'info');
    } catch {
      // Silent — don't block the page if sessionStorage is unavailable
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reset entire flow
  function handleCancelFlow() {
    setCurrentStep(0);
    setSelectedFile(null);
    setFileError('');
    setIsScanning(false);
    setPrescription(null);
    setPrescriptionItems([]);
    setSelectedOtc([]);
    setShowAutomatedChecks(false);
    setComparisons(null);
    setIsComparing(false);
    setComparisonSummary('');
    setAddress({
      name: user?.name || '',
      phone: user?.phone || '',
      street: '',
      area: '',
      pincode: '',
    });
    setAddressErrors({});
    setPaymentMethod('UPI');
    setUpiId('');
    setCardData({ number: '', expiry: '', cvv: '' });
    setPaymentErrors({});
    setIsPlacingOrder(false);
    setConfirmedOrder(null);
    setIdempotencyKey('ml-order-' + Math.random().toString(36).substring(2, 11));
    if (fileInputRef.current) fileInputRef.current.value = '';
    addToast('Order flow reset.', 'info');
  }

  // File selection & validation
  function handleFileSelect(e) {
    const file = e.target.files?.[0];
    setFileError('');
    if (!file) return;

    if (!validateFileType(file)) {
      setFileError('Invalid file format. Please upload JPG, PNG, or PDF only.');
      setSelectedFile(null);
      return;
    }

    if (!validateFileSize(file, 5)) {
      setFileError('File size exceeds 5 MB. Please upload a smaller file.');
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  }

  // Trigger simulated 2-second scan
  async function handleStartScan() {
    if (!selectedFile) {
      setFileError('Please select a prescription file first.');
      return;
    }

    setIsScanning(true);
    setFileError('');
    try {
      const rx = await uploadPrescription(selectedFile);
      setPrescription(rx);
      setPrescriptionItems(rx.items || []);
      setCurrentStep(1); // Advance to Medicines step
      const count = rx.items?.length || 0;
      addToast(
        count > 0
          ? `AI Prescription OCR completed: ${count} medicine candidate(s) detected. Please review carefully.`
          : 'Prescription transcription completed. Review raw OCR text above for pharmacist verification.',
        'success'
      );
    } catch (err) {
      if (isAuthError(err)) {
        triggerSessionExpiry(buildCartSnapshot());
        return;
      }
      setFileError(err.message || 'Error scanning prescription. Please try again.');
    } finally {
      setIsScanning(false);
    }
  }

  // Edit frequency in-place
  function handleFrequencyChange(itemId, newFreq) {
    setPrescriptionItems(prev =>
      prev.map(it => (it.id === itemId ? { ...it, frequency: newFreq } : it))
    );
  }

  // Toggle OTC add-on
  function toggleOtc(addon) {
    setSelectedOtc(prev => {
      const exists = prev.some(o => o.id === addon.id);
      if (exists) {
        return prev.filter(o => o.id !== addon.id);
      } else {
        return [...prev, addon];
      }
    });
  }

  // Universal pricing engine order totals calculation:
  // Evaluates every medicine, quantity, dosage schedule, pharmacy offer, and catalogue price consistently
  const orderCalculation = calculateOrderTotals(prescriptionItems, selectedOtc, 30);
  const activePayableItems = orderCalculation.calculatedItems;
  const prescriptionSubtotal = orderCalculation.prescriptionSubtotal;
  const otcSubtotal = orderCalculation.otcSubtotal;
  const subtotal = orderCalculation.subtotal;
  const deliveryCharge = orderCalculation.deliveryCharge;
  const orderTotal = orderCalculation.orderTotal;

  // Checkout gating:
  // 1. Every prescription item must have an explicit selection with valid price > 0 and unambiguous quantity
  // 2. Block checkout when required pricing evidence or quantity information is missing
  const allPrescriptionItemsHaveSelection = prescriptionItems.length > 0 &&
    prescriptionItems.every(it => {
      const qtyRes = resolvePrescribedQuantity(it);
      if (qtyRes.isAmbiguous || !qtyRes.prescribedUnits || qtyRes.prescribedUnits <= 0) return false;
      if (it.selectedPriceOption === 'PHARMACY') {
        return it.selectedOffer && it.selectedOffer.available && (it.selectedOffer.price || 0) > 0;
      }
      if (it.selectedPriceOption === 'CATALOGUE') {
        return it.matched && (it.cataloguePrice || 0) > 0;
      }
      return false;
    });

  const isOrderable = (allPrescriptionItemsHaveSelection || (prescriptionItems.length === 0 && selectedOtc.length > 0)) && subtotal > 0;

  // Live multi-pharmacy price comparison
  // RULE 2: Clicking "Compare Live Prices" or "Refresh Prices" must ONLY retrieve and display offers.
  // NO offer should be selected automatically, even when it is the cheapest.
  async function handleComparePrices() {
    if (!prescriptionItems || prescriptionItems.length === 0) {
      addToast('No medicines available to compare.', 'error');
      return;
    }
    setIsComparing(true);
    try {
      const resp = await compareMedicines({
        medicines: prescriptionItems.map(it => ({
          name: it.extractedOcrName || it.name,
          strength: it.strength || '',
          dosageForm: it.dosageForm || '',
          quantity: it.quantity || 1,
          cataloguePrice: it.cataloguePrice,
        })),
        city: address.area || 'Chennai',
      });
      setComparisons(resp.comparisons || []);
      setComparisonSummary(resp.summary || '');

      // Retain existing selections if still valid; DO NOT automatically select any offer!
      setPrescriptionItems(prev => prev.map(item => {
        if (item.selectedPriceOption === 'PHARMACY' && item.selectedOffer) {
          const comp = (resp.comparisons || []).find(c =>
            c.medicineName?.toLowerCase() === (item.extractedOcrName || item.name)?.toLowerCase()
          );
          const currentOfferStillAvailable = comp?.offers?.find(o =>
            o.provider === item.selectedOffer.provider && o.available
          );
          if (!currentOfferStillAvailable) {
            addToast(`Previous ${item.selectedOffer.provider} offer for ${item.name} is no longer available. Please select an option.`, 'warning');
            return {
              ...item,
              selectedPriceOption: null,
              selectedOffer: null,
              pharmacyProvider: null,
            };
          } else if (currentOfferStillAvailable.price !== item.selectedOffer.price) {
            addToast(`Price updated for ${item.selectedOffer.provider} on ${item.name}: ${formatCurrency(currentOfferStillAvailable.price)}`, 'info');
            return {
              ...item,
              selectedOffer: currentOfferStillAvailable,
              pharmacyProvider: currentOfferStillAvailable.provider,
            };
          }
        }
        return item;
      }));

      addToast('Multi-pharmacy price comparison completed! Please choose your preferred price option.', 'success');
    } catch (err) {
      if (isAuthError(err)) {
        triggerSessionExpiry(buildCartSnapshot());
        return;
      }
      addToast(err.message || 'Error running price comparison.', 'error');
    } finally {
      setIsComparing(false);
    }
  }

  // Toggle or select an external pharmacy offer
  function handleSelectOffer(itemIdentifier, offer) {
    if (!offer || !offer.available) return;
    setPrescriptionItems(prev =>
      prev.map(it => {
        const matchesMed = (it.id === itemIdentifier) ||
          (it.name?.toLowerCase() === String(itemIdentifier)?.toLowerCase()) ||
          (it.extractedOcrName?.toLowerCase() === String(itemIdentifier)?.toLowerCase());
        if (matchesMed) {
          // If clicking already selected offer, deselect it (Rule 3 & 5):
          // Clicking the currently selected pharmacy offer again deselects it and returns to verified catalogue choice if available.
          if (it.selectedPriceOption === 'PHARMACY' && it.selectedOffer?.provider === offer.provider) {
            const hasValidCatalogue = it.matched && it.cataloguePrice != null && it.cataloguePrice > 0;
            if (hasValidCatalogue) {
              addToast(`Deselected ${offer.provider} offer. Restored MediLoop verified catalogue choice for ${it.name}.`, 'info');
              return {
                ...it,
                selectedPriceOption: 'CATALOGUE',
                selectedOffer: null,
                pharmacyProvider: null,
              };
            } else {
              addToast(`Deselected ${offer.provider} offer for ${it.name}. Please select a price option to continue.`, 'info');
              return {
                ...it,
                selectedPriceOption: null,
                selectedOffer: null,
                pharmacyProvider: null,
              };
            }
          }
          // Otherwise, select this pharmacy offer (replaces catalogue or other pharmacy offer cleanly)
          return {
            ...it,
            selectedPriceOption: 'PHARMACY',
            selectedOffer: offer,
            pharmacyProvider: offer.provider,
          };
        }
        return it;
      })
    );
    addToast(`Selected ${offer.provider} offer (${formatCurrency(offer.price)})`, 'success');
  }

  // Select verified MediLoop catalogue option (replaces external offer)
  function handleSelectCatalogue(medicineName) {
    setPrescriptionItems(prev =>
      prev.map(it => {
        const matchesMed = (it.name?.toLowerCase() === medicineName?.toLowerCase()) ||
          (it.extractedOcrName?.toLowerCase() === medicineName?.toLowerCase());
        if (matchesMed) {
          return {
            ...it,
            selectedPriceOption: 'CATALOGUE',
            selectedOffer: null,
            pharmacyProvider: null,
          };
        }
        return it;
      })
    );
    addToast(`Selected MediLoop Catalogue for ${medicineName}`, 'success');
  }

  // Proceed from Medicines to Address
  async function handleProceedToAddress() {
    if (!isOrderable) {
      addToast('No orderable medicines matched. Please check prescriptions or add OTC items.', 'error');
      return;
    }

    setIsUpdatingItems(true);
    try {
      // Persist any edited frequencies
      await updatePrescriptionItems(prescription.id, prescriptionItems);
      // Mark as UNDER_REVIEW as required by safety rule
      const confirmedRx = await confirmPrescription(prescription.id);
      setPrescription(confirmedRx);
      setCurrentStep(2); // Advance to Address step
    } catch (err) {
      addToast(err.message || 'Could not save prescription items.', 'error');
    } finally {
      setIsUpdatingItems(false);
    }
  }

  // Address validation
  function validateAddressForm() {
    const errs = {};
    if (!address.name || address.name.trim().length === 0) {
      errs.name = 'Full name is required';
    }
    if (!validatePhone(address.phone)) {
      errs.phone = 'Phone number must be exactly 10 digits';
    }
    if (!address.street || address.street.trim().length === 0) {
      errs.street = 'Street address is required';
    }

    // ── Delivery Area / Locality Validation (text input) ──
    const areaCheck = validateArea(address.area);
    if (!areaCheck.valid) {
      errs.area = areaCheck.error;
    }

    // ── Pincode format and Chennai service area validation ──
    const pinStr = (address.pincode || '').trim();
    if (!validatePincode(pinStr)) {
      errs.pincode = 'Pincode must be exactly 6 digits';
    } else if (!isServiceablePincode(pinStr)) {
      errs.pincode = 'Delivery is currently available only in the Chennai region (pincodes starting with 600)';
    }

    setAddressErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function handleAddressContinue() {
    if (validateAddressForm()) {
      setCurrentStep(3); // Advance to Payment step
    }
  }

  // Payment validation
  function validatePaymentForm() {
    const errs = {};
    if (paymentMethod === 'UPI') {
      // In the direct UPI intent flow, the application selection conversational popup is used.
      // No manual UPI ID is required as proof of payment.
    } else if (paymentMethod === 'CARD') {
      if (!validateCardNumber(cardData.number)) {
        errs.cardNumber = 'Card number must be exactly 16 digits';
      }
      if (!validateExpiry(cardData.expiry)) {
        errs.expiry = 'Valid future expiry required (MM/YY)';
      }
      if (!validateCvv(cardData.cvv)) {
        errs.cvv = 'CVV must be 3 or 4 digits';
      }
    } else if (paymentMethod === 'NETBANKING') {
      if (!selectedBank) {
        errs.bank = 'Please select your bank';
      }
    }
    // COD requires no extra input, just confirmation
    setPaymentErrors(errs);
    return Object.keys(errs).length === 0;
  }

  // ── Helper: build a cart snapshot for preservation on session expiry ──
  function buildCartSnapshot() {
    return {
      prescription,
      prescriptionItems,
      selectedOtc,
      address,
      step: currentStep,
      items: prescriptionItems, // top-level alias for the context consumer
    };
  }

  // ── Detect whether an error is a session/auth expiry ──
  function isAuthError(err) {
    const msg = (err?.message || '').toLowerCase();
    return (
      msg.includes('401') ||
      msg.includes('403') ||
      msg.includes('unauthorized') ||
      msg.includes('forbidden') ||
      msg.includes('token') ||
      msg.includes('session') ||
      msg.includes('expired') ||
      msg.includes('jwt')
    );
  }

  // Place Order execution
  async function handlePlaceOrder() {
    if (isPlacingOrder) return; // Prevent double clicks
    if (!validatePaymentForm()) return;

    setIsPlacingOrder(true);
    try {
      let activeOrder = confirmedOrder;

      // 1. Create order if not yet created
      if (!activeOrder || !activeOrder.id) {
        const orderPayload = {
          prescriptionId: prescription?.id,
          items: activePayableItems.map(i => {
            const pricing = i.pricing || calculateItemPricing({
              prescribedUnits: i.prescribedUnits || 10,
              verifiedPrice: i.unitPrice || (i.selectedOffer ? i.selectedOffer.price : i.cataloguePrice) || 0,
              packSize: i.packSize || (i.selectedOffer ? i.selectedOffer.packSize : '10 Tablets'),
              priceBasis: i.priceBasis || (i.selectedOffer ? i.selectedOffer.priceBasis : 'PACK'),
            });

            return {
              name: i.extractedOcrName || i.name,
              catalogueId: i.catalogueId,
              strength: i.strength,
              frequency: i.frequency,
              duration: i.duration,
              rxOnly: i.rxOnly,
              packSize: pricing.unitsPerPack ? (i.packSize || `Pack of ${pricing.unitsPerPack}`) : i.packSize,
              quantity: pricing.requiredPacks, // Exact pack quantity ordered
              prescribedUnits: pricing.prescribedUnits,
              packUnits: pricing.unitsPerPack,
              price: pricing.verifiedUnitPrice, // Actual verified price per pack
              priceBasis: pricing.priceBasis,
              finalPrice: pricing.finalPrice,
              selectedOffer: i.selectedOffer || null,
              pharmacyProvider: i.provider || (i.selectedOffer ? i.selectedOffer.provider : 'MediLoop Catalogue'),
              provider: i.provider || (i.selectedOffer ? i.selectedOffer.provider : 'MediLoop Catalogue'),
            };
          }),
          otcItems: selectedOtc.map(o => ({
            id: o.id,
            name: o.name,
            price: o.price,
            quantity: 1,
          })),
          address: {
            name: (address.name || '').trim(),
            phone: (address.phone || '').trim(),
            street: (address.street || '').trim(),
            area: (address.area || '').trim(),
            pincode: (address.pincode || '').trim(),
          },
          paymentMethod: paymentMethod,
          idempotencyKey,
          totalAmount: orderTotal,
        };

        activeOrder = await placeOrder(orderPayload);
        setConfirmedOrder(activeOrder);
      }

      // 2. UPI Flow vs Other Methods
      if (paymentMethod === 'UPI') {
        const upiInit = await initiateUpiPayment(activeOrder.id, 'UPI Intent');
        setActiveUpiPayment(upiInit);
        setShowUpiFlowModal(true);
      } else if (paymentMethod === 'NETBANKING') {
        const nbInit = await initiateNetBankingPayment(activeOrder.id, selectedBank);
        const nbAmount = Number(nbInit?.amount);
        const persistedOrderTotal = Number(activeOrder?.totalAmount ?? activeOrder?.total);

        if (!Number.isFinite(nbAmount) || nbAmount <= 0) {
          addToast('Invalid Net Banking payment amount returned by server.', 'error');
          return;
        }
        if (Number.isFinite(persistedOrderTotal) && Math.abs(nbAmount - persistedOrderTotal) > 0.009) {
          addToast(
            `Payment amount mismatch detected (order: ${formatCurrency(persistedOrderTotal)}, payment: ${formatCurrency(nbAmount)}). Payment initiation stopped.`,
            'error'
          );
          return;
        }

        setActiveNetBankingPayment(nbInit);
        setShowNetBankingModal(true);
      } else {
        // COD / Card: advance to confirmation
        setCurrentStep(4);
        addToast('Order placed successfully!', 'success');
      }
    } catch (err) {
      if (isAuthError(err)) {
        triggerSessionExpiry(buildCartSnapshot());
        return;
      }
      addToast(err.message || 'Payment or order failed. Please retry.', 'error');
    } finally {
      setIsPlacingOrder(false);
    }
  }

  // Handle return or completion from UPI application
  async function handleUpiCallback(callbackData) {
    setIsSubmittingPayment(true);
    try {
      const statusDto = await sendPaymentCallback(callbackData);
      setShowUpiFlowModal(false);

      setConfirmedOrder(prev => ({
        ...(prev || {}),
        id: callbackData.orderId,
        status: statusDto.paymentStatus === 'PAYMENT_SUCCESS' ? 'CONFIRMED' : 'PAYMENT_PENDING',
        paymentStatus: statusDto.paymentStatus,
        transactionReference: statusDto.transactionReference,
        upiTransactionId: statusDto.upiTransactionId,
        upiApplication: statusDto.upiApplication,
        paymentMethod: 'UPI',
        total: statusDto.amount || orderTotal,
      }));

      setCurrentStep(4); // Advance to post-payment Acknowledgement step
      addToast(
        'Your payment response has been received. We are verifying the transaction before confirming your order.',
        'info'
      );
    } catch (err) {
      addToast(err.message || 'Failed to submit payment verification.', 'error');
    } finally {
      setIsSubmittingPayment(false);
    }
  }

  // Handle UPI cancellation
  async function handleUpiCancel(cancelData) {
    try {
      await sendPaymentCallback(cancelData);
    } catch (ignored) { }
    setShowUpiFlowModal(false);
    addToast('UPI payment cancelled. You can select another application or retry.', 'info');
  }

  // Handle Net Banking sandbox completion / return
  async function handleNetBankingVerify(payload) {
    setIsVerifyingNetBanking(true);
    try {
      const statusDto = await verifyNetBankingPayment(payload);
      setShowNetBankingModal(false);

      if (statusDto.paymentStatus === 'PAYMENT_SUCCESS') {
        setConfirmedOrder(prev => ({
          ...(prev || {}),
          id: statusDto.orderId || prev?.id,
          status: 'CONFIRMED',
          paymentStatus: 'PAYMENT_SUCCESS',
          transactionReference: statusDto.transactionReference,
          upiTransactionId: statusDto.upiTransactionId,
          paymentMethod: 'NETBANKING',
          total: statusDto.amount ?? prev?.totalAmount ?? prev?.total,
        }));
        setCurrentStep(4);
        addToast('Net Banking payment verified and order confirmed!', 'success');
      } else if (statusDto.paymentStatus === 'PAYMENT_CANCELLED') {
        addToast('Net Banking transaction cancelled. Your order remains pending payment.', 'info');
      } else if (statusDto.paymentStatus === 'PAYMENT_FAILED') {
        addToast(statusDto.failureReason || 'Net Banking payment failed. Please retry.', 'error');
      } else {
        addToast('Net Banking payment requires verification. Order remains pending.', 'warning');
      }
    } catch (err) {
      addToast(err.message || 'Failed to verify Net Banking payment.', 'error');
    } finally {
      setIsVerifyingNetBanking(false);
    }
  }

  // Poll or check status for pending verification
  async function handleCheckPaymentStatus() {
    if (!confirmedOrder?.id) return;
    setIsCheckingPaymentStatus(true);
    try {
      const statusDto = await getPaymentStatus(confirmedOrder.id);
      if (statusDto.paymentStatus === 'PAYMENT_SUCCESS') {
        setConfirmedOrder(prev => ({
          ...prev,
          status: 'CONFIRMED',
          paymentStatus: 'PAYMENT_SUCCESS',
          upiTransactionId: statusDto.upiTransactionId,
          verifiedAt: statusDto.verifiedAt,
        }));
        addToast('Payment verified successfully! Your order is now confirmed.', 'success');
      } else {
        addToast(
          `Payment status: ${statusDto.paymentStatus.replace('_', ' ')}. Still awaiting admin verification.`,
          'info'
        );
      }
    } catch (err) {
      addToast(err.message || 'Could not refresh payment status.', 'error');
    } finally {
      setIsCheckingPaymentStatus(false);
    }
  }

  // View digital receipt or acknowledgement
  async function handleViewReceipt() {
    if (!confirmedOrder?.id) return;
    try {
      const r = await getPaymentReceipt(confirmedOrder.id);
      setReceiptData(r);
      setShowReceiptModal(true);
    } catch (err) {
      addToast(err.message || 'Failed to load receipt details.', 'error');
    }
  }

  // Payment button label
  function getPaymentButtonText() {
    if (paymentMethod === 'UPI') {
      return `Proceed to Pay ${formatCurrency(orderTotal)}`;
    }
    if (paymentMethod === 'NETBANKING') {
      return `Go to bank ${formatCurrency(orderTotal)}`;
    }
    if (paymentMethod === 'COD') {
      return `Confirm order ${formatCurrency(orderTotal)}`;
    }
    return `Pay ${formatCurrency(orderTotal)}`;
  }

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto pb-12">
        {/* Page Title & Breadcrumb */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="page-title mb-1">Order Medicines</h1>
          </div>
          {currentStep > 0 && currentStep < 4 && (
            <button
              onClick={handleCancelFlow}
              className="btn btn-secondary text-sm py-1.5 px-3 self-start sm:self-auto text-warn-text border-warn-border hover:bg-warn-bg"
            >
              Cancel Order
            </button>
          )}
        </div>

        {/* Step Chips Flow Indicator */}
        <div className="bg-card rounded-2xl border border-border p-3 sm:p-4 mb-8 shadow-sm">
          <div className="flex items-center justify-between overflow-x-auto gap-2 no-scrollbar">
            {STEPS.map((stepName, index) => {
              const isPassed = index < currentStep;
              const isCurrent = index === currentStep;
              return (
                <div key={stepName} className="flex items-center gap-2 shrink-0">
                  <div
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-all ${isCurrent
                      ? 'bg-primary text-white shadow-sm'
                      : isPassed
                        ? 'bg-primary-light text-primary border border-primary/20'
                        : 'bg-cream text-muted border border-border'
                      }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${isCurrent
                        ? 'bg-white text-primary'
                        : isPassed
                          ? 'bg-primary text-white'
                          : 'bg-muted/20 text-muted'
                        }`}
                    >
                      {isPassed ? '✓' : index + 1}
                    </span>
                    <span>{stepName}</span>
                  </div>
                  {index < STEPS.length - 1 && (
                    <div
                      className={`w-6 sm:w-10 h-0.5 ${index < currentStep ? 'bg-primary' : 'bg-border'
                        }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* STEP 1: SCAN */}
        {currentStep === 0 && (
          <div className="space-y-6">
            <div className="card space-y-5">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <Upload className="text-primary" size={22} />
                  <h2 className="text-lg font-bold text-text">Upload Doctor's Prescription</h2>
                </div>
              </div>

              <p className="text-sm text-muted">
                Please upload a clear photograph or scanned copy of your prescription.
              </p>

              {/* Upload Box */}
              <div
                onClick={() => !isScanning && fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${selectedFile
                  ? 'border-primary bg-primary-light/40'
                  : 'border-border hover:border-primary/60 hover:bg-cream/60'
                  }`}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileSelect}
                  accept=".jpg,.jpeg,.png,.pdf"
                  className="hidden"
                  id="prescription-file-input"
                />

                <div className="flex flex-col items-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-primary-light flex items-center justify-center text-primary shadow-sm">
                    {selectedFile ? <FileText size={28} /> : <Upload size={28} />}
                  </div>

                  {selectedFile ? (
                    <div>
                      <p className="font-semibold text-text text-base">{selectedFile.name}</p>
                      <p className="text-xs text-muted mt-1">
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • Ready to scan
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className="font-semibold text-text text-base">
                        Click or drag prescription here to upload
                      </p>
                      <p className="text-xs text-muted mt-1">
                        Supports JPG, PNG, and PDF up to 5 MB
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Error Alert */}
              {fileError && (
                <div className="card border-l-4 border-red-500 bg-red-50 text-red-700 py-3 px-4 text-sm flex items-start gap-2">
                  <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                  <span>{fileError}</span>
                </div>
              )}

              {/* Action Button */}
              <div className="pt-2 flex justify-end">
                <button
                  onClick={handleStartScan}
                  disabled={!selectedFile || isScanning}
                  className="btn btn-primary flex items-center gap-2 w-full sm:w-auto justify-center"
                >
                  {isScanning ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Scanning & transcribing prescription...</span>
                    </>
                  ) : (
                    <>
                      <span>Scan & Extract Medicines</span>
                      <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: MEDICINES */}
        {currentStep === 1 && prescription && (
          <div className="space-y-6">
            {/* Prescription Header Info */}
            <div className="card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-l-4 border-primary">
              <div>
                <h3 className="font-bold text-text text-base">
                  Prescription: {prescription.doctor}
                </h3>
              </div>
            </div>
            {/* Actual OCR Transcription */}
            {prescription.text && (
              <div className="card space-y-3">
                <div>
                  <h3 className="font-bold text-text">
                    Actual OCR Transcription
                  </h3>
                  <p className="text-sm text-muted">
                    Model: {prescription.model || 'Unknown'} ·
                    Requires pharmacist review
                  </p>
                </div>

                <pre className="whitespace-pre-wrap break-words rounded-xl border border-border bg-cream/40 p-4 text-sm text-text">
                  {prescription.text}
                </pre>

                <p className="text-xs text-muted">
                  This is an unverified transcription, not a validated
                  medicine list or confirmation of prescription authenticity.
                  Check all names, strengths and instructions with a pharmacist.
                </p>
              </div>
            )}
            {/* Extracted Medicines Table */}
            <div className="card overflow-hidden p-0">
              <div className="p-4 border-b border-border bg-cream/40 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-text text-base">Extracted Medicines</h3>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-cream/60 text-muted font-medium text-xs uppercase tracking-wider">
                      <th className="py-3 px-4">Medicine Name</th>
                      <th className="py-3 px-4">Frequency (Dose)</th>
                      <th className="py-3 px-4">Duration & Quantity</th>
                      <th className="py-3 px-4">Confidence</th>
                      <th className="py-3 px-4 text-right">Price & Options (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {prescriptionItems.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 px-4 text-center text-muted">
                          <div className="flex flex-col items-center justify-center gap-2">
                            <AlertTriangle className="text-amber-500" size={24} />
                            <p className="font-medium text-text text-sm">0 medicine items detected</p>
                            <p className="text-xs text-muted max-w-md">
                              No structured medicinal products were identified from the transcription. The raw prescription text is preserved above for manual pharmacist review.
                            </p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      prescriptionItems.map(item => {
                        const isLowConfidence = item.confidence < 80;
                        const isMissingFrequency = !item.frequency || item.frequency.trim() === '';
                        const hasNoCatalogueMatch = !item.matched || item.cataloguePrice == null;

                        return (
                          <tr key={item.id} className="hover:bg-cream/30 transition-colors">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-text">{item.name}</span>
                                {item.dosageForm && (
                                  <span className="text-[11px] text-muted font-normal italic">
                                    ({item.dosageForm})
                                  </span>
                                )}

                              </div>
                              <span className="text-xs text-muted block">{item.strength || 'Standard strength'}</span>

                            </td>

                            <td className="py-3 px-4 min-w-[200px]">
                              <div className="space-y-1">
                                <input
                                  type="text"
                                  value={item.frequency || ''}
                                  onChange={e => handleFrequencyChange(item.id, e.target.value)}
                                  placeholder="e.g. 1-0-1, twice a day, stat"
                                  className={`w-full text-xs px-2.5 py-1.5 border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary ${isMissingFrequency ? 'border-amber-400 bg-amber-50/50' : 'border-border bg-white'
                                    }`}
                                />
                                {item.instructions && (
                                  <p className="text-[11px] text-muted">
                                    Instr: {item.instructions}
                                  </p>
                                )}
                                {isMissingFrequency && (
                                  <p className="text-[11px] text-amber-700 font-medium flex items-center gap-1">
                                    <AlertTriangle size={12} /> Needs clarification
                                  </p>
                                )}
                              </div>
                            </td>

                            <td className="py-3 px-4 text-text whitespace-nowrap text-xs">
                              <div>{item.duration || 'As directed'}</div>
                              {(() => {
                                const rowPricing = calculateMedicineRowPricing(item);
                                if (!rowPricing) return null;
                                const {
                                  prescribedUnits,
                                  cataloguePackSize,
                                  catalogueUnitsPerPack,
                                  catalogueRequiredPacks,
                                  catalogueSuppliedUnits,
                                  isPharmacySelected,
                                  selectedProvider,
                                  selectedOfferPackSize,
                                  selectedOfferRequiredPacks,
                                  selectedOfferSuppliedUnits,
                                } = rowPricing;

                                const unitLabel = item.dosageForm ? item.dosageForm.toLowerCase() : 'unit';

                                return (
                                  <div className="mt-1 space-y-1">
                                    <div className="text-[11px] font-medium text-text">
                                      {prescribedUnits ? `Prescribed: ${prescribedUnits} ${unitLabel}s` : 'Prescribed: Quantity unverified'}
                                    </div>
                                    {prescribedUnits ? (
                                      <div className="text-[10px] text-primary font-semibold bg-primary-light/60 px-1.5 py-0.5 rounded inline-block">
                                        <div className="text-[10px] text-muted">
                                          Catalogue Pack: {cataloguePackSize || `Strip of ${catalogueUnitsPerPack}`}
                                        </div>
                                        Catalogue Supply: {catalogueRequiredPacks} {catalogueRequiredPacks > 1 ? 'packs' : 'pack'} ({catalogueSuppliedUnits} supplied)
                                      </div>
                                    ) : (
                                      <div className="text-[10px] text-amber-800 font-medium bg-amber-50 px-1.5 py-0.5 rounded inline-block border border-amber-200">
                                        ⚠️ Ambiguous OCR schedule
                                      </div>
                                    )}
                                    {isPharmacySelected && (
                                      <div className="text-[10px] text-emerald-800 font-medium bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 block">
                                        {selectedProvider} Pack: {selectedOfferPackSize} ({selectedOfferRequiredPacks} {selectedOfferRequiredPacks > 1 ? 'packs' : 'pack'} → {selectedOfferSuppliedUnits} supplied)
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}
                            </td>

                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex flex-col gap-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-medium text-xs text-text">{item.confidence}%</span>
                                  {hasNoCatalogueMatch ? (
                                    <span className="badge-warn text-[10px] py-0.5 px-1.5">
                                      Unmatched
                                    </span>
                                  ) : item.requiresReview || isLowConfidence || isMissingFrequency ? (
                                    <span className="badge-warn text-[10px] py-0.5 px-1.5">
                                      Verified
                                    </span>
                                  ) : (
                                    <span className="badge-green text-[10px] py-0.5 px-1.5">
                                      Catalogue match
                                    </span>
                                  )}
                                </div>
                                {item.reviewReason && (
                                  <span className="text-[10px] text-muted max-w-[170px] leading-tight block">
                                    {item.reviewReason}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3 px-4 text-right whitespace-nowrap font-medium min-w-[260px]">
                              {(() => {
                                const rowPricing = calculateMedicineRowPricing(item);
                                if (!rowPricing) return null;

                                const {
                                  cataloguePricePerPack,
                                  cataloguePackSize,
                                  catalogueCalculatedTotal,
                                  catalogueRequiredPacks,
                                  isCatalogueVerified,
                                  nppaVerification,
                                  isPharmacySelected,
                                  selectedProvider,
                                  selectedOfferPricePerPack,
                                  selectedOfferPackSize,
                                  selectedOfferCalculatedTotal,
                                  selectedOfferRequiredPacks,
                                  activePriceOption,
                                } = rowPricing;

                                return (
                                  <div className="flex flex-col items-end gap-1.5">
                                    {/* 1. MediLoop Catalogue Price Block (Always visible, never overwritten) */}
                                    <div
                                      className={`p-2 rounded-lg border text-right transition-all w-full max-w-[260px] ${activePriceOption === 'CATALOGUE'
                                        ? 'bg-primary-light/40 border-primary/40 shadow-xs'
                                        : 'bg-cream/40 border-border/80'
                                        }`}
                                    >
                                      <div className="flex items-center justify-between gap-1.5">
                                        {activePriceOption === 'PHARMACY' && isCatalogueVerified && (
                                          <button
                                            type="button"
                                            onClick={() => handleSelectCatalogue(item.name)}
                                            className="text-[9px] font-semibold text-primary hover:underline hover:text-primary-dark"
                                            title="Switch back to MediLoop Catalogue"
                                          >
                                            Restore
                                          </button>
                                        )}
                                      </div>

                                      {isCatalogueVerified ? (
                                        <div className="mt-1">
                                          <div className="text-sm font-bold text-text">
                                            {formatCurrency(catalogueCalculatedTotal)}
                                          </div>
                                          <div className="text-[10px] text-muted">
                                            {formatCurrency(cataloguePricePerPack)} / pack ({cataloguePackSize})
                                            {catalogueRequiredPacks > 1 && ` × ${catalogueRequiredPacks} packs`}
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="mt-1 text-[10px] text-amber-700 font-medium">
                                          Catalogue price requires verification
                                        </div>
                                      )}
                                    </div>

                                    {/* 2. Selected External Pharmacy Offer Block (Visible only when external pharmacy offer is selected) */}
                                    {isPharmacySelected && selectedOfferCalculatedTotal != null && (
                                      <div className="p-2 rounded-lg border border-emerald-300 bg-emerald-50 text-right w-full max-w-[260px] shadow-xs animate-fadeIn">
                                        <div className="flex items-center justify-between gap-1.5">
                                          <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">
                                            {selectedProvider} Offer
                                          </span>
                                          <span className="text-[9px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.2 rounded border border-emerald-300">
                                            Active Selection
                                          </span>
                                        </div>
                                        <div className="mt-1">
                                          <div className="text-sm font-bold text-emerald-900">
                                            {formatCurrency(selectedOfferCalculatedTotal)}
                                          </div>
                                          <div className="text-[10px] text-emerald-700">
                                            {formatCurrency(selectedOfferPricePerPack)} / pack ({selectedOfferPackSize})
                                            {selectedOfferRequiredPacks > 1 && ` × ${selectedOfferRequiredPacks} packs`}
                                          </div>
                                        </div>
                                      </div>
                                    )}

                                    {/* 3. Regulatory NPPA Ceiling Reference */}
                                    <div className="text-right text-[10px] pr-0.5">
                                      {nppaVerification.isVerified ? (
                                        <span
                                          className="text-blue-700 font-medium block"
                                          title={`NPPA Ceiling: ₹${nppaVerification.ceilingPrice}/${nppaVerification.unit}${nppaVerification.notification ? ' under ' + nppaVerification.notification : ''}`}
                                        >
                                          NPPA Ceiling Ref: ₹{nppaVerification.ceilingPrice}/{nppaVerification.unit}
                                        </span>
                                      ) : (
                                        <span className="text-muted/80 italic block">
                                          NPPA reference requires verification
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })()}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Multi-Pharmacy Real Price Comparison Card */}
            <div className="card space-y-4 border border-border bg-white shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-primary-light text-primary flex items-center justify-center">
                    <Scale size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-text text-base">Multi-Pharmacy Real Price Comparison</h4>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleComparePrices}
                  disabled={isComparing || prescriptionItems.length === 0}
                  className="btn btn-secondary text-xs py-2 px-3.5 inline-flex items-center gap-2 self-start sm:self-auto shadow-sm hover:border-primary/50"
                >
                  <RefreshCw size={14} className={isComparing ? 'animate-spin text-primary' : 'text-primary'} />
                  <span>{isComparing ? 'Searching Pharmacies...' : (comparisons ? 'Refresh Prices' : 'Compare Live Prices')}</span>
                </button>
              </div>

              {/* Status and info */}
              {!comparisons && !isComparing && (
                <div className="p-4 rounded-xl bg-cream/40 border border-dashed border-border text-center space-y-2">
                  <p className="text-xs text-text font-medium">
                    Compare medicine prices across pharmacies to find the best deal.
                  </p>
                </div>
              )}

              {isComparing && (
                <div className="p-8 text-center space-y-3">
                  <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs font-semibold text-text">Querying partner pharmacies across Chennai...</p>
                  <p className="text-[11px] text-muted">Searching Tata 1mg, Netmeds, and checking availability</p>
                </div>
              )}

              {comparisons && !isComparing && (
                <div className="space-y-4">
                  {comparisonSummary && (
                    <div className={`p-3 rounded-lg text-xs font-medium flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 ${comparisons.some(c => c.offers?.some(o => o.available))
                      ? 'bg-primary-light/60 text-primary border border-primary/20'
                      : 'bg-amber-50 text-amber-900 border border-amber-200'
                      }`}>
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold">{comparisonSummary}</span>
                        {!comparisons.some(c => c.offers?.some(o => o.available)) && (
                          <span className="text-[11px] text-amber-800">
                            • Live prices are currently unavailable for this medicine. Your order will proceed using verified MediLoop catalogue rates.
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-muted whitespace-nowrap">City: {address.area || 'Chennai'}</span>
                    </div>
                  )}

                  {comparisons.map((comp, idx) => {
                    const currentItem = prescriptionItems.find(it =>
                      it.name?.toLowerCase() === comp.medicineName?.toLowerCase() ||
                      it.extractedOcrName?.toLowerCase() === comp.medicineName?.toLowerCase()
                    );
                    const selectedProvider = currentItem?.pharmacyProvider || currentItem?.selectedOffer?.provider;

                    return (
                      <div key={idx} className="p-4 rounded-xl border border-border bg-cream/20 space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="text-sm font-bold text-text">{comp.medicineName}</span>
                            <span className="text-xs text-muted ml-2">({comp.requestedStrength || 'Prescribed dose'})</span>
                          </div>
                          {selectedProvider && (
                            <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                              Active Offer: {selectedProvider}
                            </span>
                          )}
                        </div>

                        {/* 3 Partner Pharmacy Cards */}
                        <div className="space-y-2">


                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            {/* Partner Pharmacy Cards */}
                            {comp.offers.map((offer, oIdx) => {
                              const isSelected = currentItem?.selectedPriceOption === 'PHARMACY' && currentItem?.selectedOffer?.provider === offer.provider;
                              const isPharmEasy = offer.provider === 'PharmEasy';
                              const currentPrescribedUnits = resolvePrescribedQuantity(currentItem).prescribedUnits || 10;
                              const offerPricing = offer.available ? calculateItemPricing({
                                prescribedUnits: currentPrescribedUnits,
                                verifiedPrice: offer.price,
                                packSize: offer.packSize || currentItem?.packSize || '10 Tablets',
                                priceBasis: offer.priceBasis || 'PACK',
                              }) : null;

                              return (
                                <div
                                  key={oIdx}
                                  className={`rounded-xl p-3 border text-xs flex flex-col justify-between transition-all ${!offer.available
                                    ? 'bg-cream/40 border-border opacity-70'
                                    : isSelected
                                      ? 'bg-white border-2 border-primary shadow-md ring-1 ring-primary/20'
                                      : 'bg-white border-border hover:border-primary/40'
                                    }`}
                                >
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="font-bold text-text text-xs">{offer.provider}</span>
                                      {offer.available ? (
                                        <span className="badge-green text-[10px] py-0 px-1.5 font-medium">
                                          Live Offer
                                        </span>
                                      ) : (
                                        <span className="text-[10px] text-muted font-medium bg-cream py-0 px-1.5 rounded">
                                          Not available
                                        </span>
                                      )}
                                    </div>

                                    {offer.available ? (
                                      <>
                                        <p className="font-semibold text-text line-clamp-1" title={offer.productName}>
                                          {offer.productName}
                                        </p>
                                        <p className="text-[11px] text-muted">{offer.brand || 'Verified Pharmacy'}</p>
                                        <div className="pt-1 flex items-baseline gap-1.5 flex-wrap">
                                          <span className="text-sm font-bold text-primary">
                                            {formatCurrency(offerPricing ? offerPricing.finalPrice : offer.price)}
                                          </span>
                                          {offerPricing && offerPricing.requiredPacks > 1 && (
                                            <span className="text-[10px] text-muted font-medium">
                                              ({formatCurrency(offer.price)}/pack × {offerPricing.requiredPacks})
                                            </span>
                                          )}
                                          {offer.mrp && offer.mrp > offer.price && (
                                            <span className="text-[11px] text-muted line-through">
                                              {formatCurrency(offerPricing ? roundCurrency(offer.mrp * offerPricing.requiredPacks) : offer.mrp)}
                                            </span>
                                          )}
                                          {offer.discountPercent > 0 && (
                                            <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1 rounded">
                                              {offer.discountPercent}% OFF
                                            </span>
                                          )}
                                        </div>
                                        <p className="text-[10px] text-muted">
                                          {offer.packSize || 'Standard pack'}
                                          {offerPricing && (
                                            <span className="ml-1 text-primary font-medium">
                                              • Supplies {offerPricing.suppliedUnits} units ({offerPricing.requiredPacks} {offerPricing.requiredPacks > 1 ? 'packs' : 'pack'})
                                            </span>
                                          )}
                                        </p>
                                        <div className="flex items-center justify-between text-[10px] text-muted">
                                          <span className="flex items-center gap-1">
                                            <Clock size={11} className="text-muted" />
                                            <span>{offer.deliveryEta || 'Delivery in 24 hrs'}</span>
                                          </span>
                                          {offer.stockStatusLabel && (
                                            <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded">
                                              {offer.stockStatusLabel}
                                            </span>
                                          )}
                                        </div>

                                      </>
                                    ) : (
                                      <div className="py-3 text-center space-y-1">
                                        <p className="text-[11px] text-muted leading-tight">
                                          {offer.reason || 'No verified current offer'}
                                        </p>
                                        {isPharmEasy && (
                                          <p className="text-[10px] text-muted leading-normal">
                                            No authorized public API or partner connector available for PharmEasy
                                          </p>
                                        )}
                                      </div>
                                    )}
                                  </div>

                                  <div className="pt-2 mt-2 border-t border-border/60 flex items-center justify-between">
                                    {offer.available ? (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleSelectOffer(currentItem?.id || comp.medicineName, { ...offer, pricing: offerPricing })}
                                          className={`w-full py-1.5 px-2 rounded-lg font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors ${isSelected
                                            ? 'bg-primary text-white shadow-xs'
                                            : 'bg-primary-light text-primary hover:bg-primary hover:text-white'
                                            }`}
                                        >
                                          {isSelected ? (
                                            <>
                                              <Check size={13} />
                                              <span>Selected</span>
                                            </>
                                          ) : (
                                            <span>Select Offer</span>
                                          )}
                                        </button>
                                        {offer.productUrl && (
                                          <a
                                            href={offer.productUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="p-1.5 text-muted hover:text-primary ml-1"
                                            title="View on pharmacy website"
                                          >
                                            <ExternalLink size={13} />
                                          </a>
                                        )}
                                      </>
                                    ) : (
                                      <span className="text-[10px] text-muted italic w-full text-center">
                                        Offer unavailable
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Over-The-Counter (OTC) Add-ons */}
            <div className="card space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-text text-sm">Optional Over-The-Counter Add-ons</h4>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {OTC_ADDONS.map(addon => {
                  const isAdded = selectedOtc.some(o => o.id === addon.id);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      onClick={() => toggleOtc(addon)}
                      className={`p-3 rounded-xl border text-left flex items-center justify-between transition-all ${isAdded
                        ? 'border-primary bg-primary-light shadow-sm'
                        : 'border-border bg-white hover:border-primary/50'
                        }`}
                    >
                      <div>
                        <p className="font-semibold text-xs text-text">{addon.name}</p>
                        <p className="text-xs text-primary font-bold">{formatCurrency(addon.price)}</p>
                      </div>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${isAdded ? 'bg-primary text-white' : 'bg-cream text-muted border border-border'
                          }`}
                      >
                        {isAdded ? 'Added ✓' : '+ Add'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Simplified & Compact Order Subtotal Card */}
            <div className="card space-y-4 bg-cream/30 border border-border">
              {/* Section heading */}
              <div className="border-b border-border pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <h3 className="font-bold text-text text-base">
                  Medicine Price
                </h3>
                {!allPrescriptionItemsHaveSelection && prescriptionItems.length > 0 && (
                  <span className="text-xs text-amber-700 font-medium">
                    ⚠️ Please choose a price option for all medicines
                  </span>
                )}
              </div>

              {/* Compact Subtotal Breakdown */}
              <div className="bg-white rounded-xl border border-border p-4 space-y-2.5 shadow-xs">
                <div className="flex justify-between items-center text-sm text-muted">
                  <span>Prescription medicines subtotal</span>
                  <span className="font-semibold text-text">{formatCurrency(prescriptionSubtotal)}</span>
                </div>

                {selectedOtc.length > 0 && (
                  <div className="flex justify-between items-center text-sm text-muted">
                    <span>+ OTC add-ons ({selectedOtc.length} item{selectedOtc.length > 1 ? 's' : ''})</span>
                    <span className="font-semibold text-text">{formatCurrency(otcSubtotal)}</span>
                  </div>
                )}

                {deliveryCharge > 0 && subtotal > 0 && (
                  <div className="flex justify-between items-center text-sm text-muted">
                    <span>+ Delivery fee</span>
                    <span className="font-semibold text-text">{formatCurrency(deliveryCharge)}</span>
                  </div>
                )}

                {/* A thin horizontal divider */}
                <hr className="border-border my-2" />

                {/* Final Payable Total — bold label on the left and prominent green amount on the right */}
                <div className="flex justify-between items-baseline pt-1">
                  <span className="text-base font-bold text-text">Final Payable Amount</span>
                  <div className="text-right">
                    <span className="text-2xl font-extrabold text-primary">
                      {formatCurrency(orderTotal)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons: Cancel and Proceed */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCancelFlow}
                  className="btn btn-secondary w-full sm:w-auto"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleProceedToAddress}
                  disabled={!isOrderable || isUpdatingItems}
                  className="btn btn-primary flex items-center gap-2 w-full sm:w-auto justify-center shadow-sm"
                >
                  {isUpdatingItems ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving prescription...</span>
                    </>
                  ) : (
                    <>
                      <span>Proceed to order</span>
                      <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: ADDRESS */}
        {currentStep === 2 && (
          <div className="card space-y-6">
            <div className="border-b border-border pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-text">Delivery Address</h2>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Full Name */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-text" htmlFor="address-name">
                  Recipient Name
                </label>
                <input
                  id="address-name"
                  type="text"
                  value={address.name}
                  onChange={e => setAddress({ ...address, name: e.target.value })}
                  placeholder="e.g. Priya Raman"
                  className={`w-full px-3 py-2 text-sm border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary ${addressErrors.name ? 'border-red-500 bg-red-50/30' : 'border-border'
                    }`}
                />
                {addressErrors.name && (
                  <p className="text-xs text-red-600">{addressErrors.name}</p>
                )}
              </div>

              {/* Phone (10 digits) */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-text" htmlFor="address-phone">
                  Mobile Phone
                </label>
                <input
                  id="address-phone"
                  type="tel"
                  maxLength={10}
                  value={address.phone}
                  onChange={e => setAddress({ ...address, phone: e.target.value.replace(/\D/g, '') })}
                  placeholder="enter number"
                  className={`w-full px-3 py-2 text-sm border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary ${addressErrors.phone ? 'border-red-500 bg-red-50/30' : 'border-border'
                    }`}
                />
                {addressErrors.phone && (
                  <p className="text-xs text-red-600">{addressErrors.phone}</p>
                )}
              </div>

              {/* Street Address */}
              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-semibold text-text" htmlFor="address-street">
                  Street Address & Flat / House No
                </label>
                <input
                  id="address-street"
                  type="text"
                  value={address.street}
                  onChange={e => setAddress({ ...address, street: e.target.value })}
                  placeholder="Enter the Address"
                  className={`w-full px-3 py-2 text-sm border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary ${addressErrors.street ? 'border-red-500 bg-red-50/30' : 'border-border'
                    }`}
                />
                {addressErrors.street && (
                  <p className="text-xs text-red-600">{addressErrors.street}</p>
                )}
              </div>

              {/* Area */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-text" htmlFor="address-area">
                  Current Location
                </label>
                <input
                  id="address-area"
                  type="text"
                  maxLength={100}
                  value={address.area}
                  onChange={e => setAddress({ ...address, area: e.target.value })}
                  className={`w-full px-3 py-2 text-sm border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary ${addressErrors.area ? 'border-red-500 bg-red-50/30' : 'border-border bg-white'
                    }`}
                />
                {addressErrors.area && (
                  <p className="text-xs text-red-600">{addressErrors.area}</p>
                )}
              </div>

              {/* Pincode (6 digits) */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-text" htmlFor="address-pincode">
                  Pincode
                </label>
                <input
                  id="address-pincode"
                  type="text"
                  maxLength={6}
                  value={address.pincode}
                  onChange={e => setAddress({ ...address, pincode: e.target.value.replace(/\D/g, '') })}
                  placeholder="Pincode"
                  className={`w-full px-3 py-2 text-sm border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary ${addressErrors.pincode ? 'border-red-500 bg-red-50/30' : 'border-border'
                    }`}
                />
                {addressErrors.pincode && (
                  <p className="text-xs text-red-600">{addressErrors.pincode}</p>
                )}
              </div>
            </div>

            {/* Navigation buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-border">
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="btn btn-secondary flex items-center gap-1.5"
              >
                <ArrowLeft size={16} /> Back to Medicines
              </button>

              <button
                type="button"
                onClick={handleAddressContinue}
                className="btn btn-primary flex items-center gap-2"
              >
                <span>Continue to Payment</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: PAYMENT */}
        {currentStep === 3 && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Payment Method Forms (2 cols) */}
              <div className="md:col-span-2 space-y-4">
                <div className="card space-y-4">
                  <div className="border-b border-border pb-3 flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-text">Choose Payment Method</h2>
                    </div>
                  </div>

                  {/* Payment Radio Cards */}
                  <div className="grid grid-cols-2 gap-3">
                    {/* UPI */}
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('UPI')}
                      className={`p-3.5 rounded-xl border text-left flex flex-col gap-2 transition-all ${paymentMethod === 'UPI'
                        ? 'border-primary bg-primary-light shadow-sm ring-1 ring-primary'
                        : 'border-border bg-white hover:border-primary/40'
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <Smartphone size={20} className="text-primary" />
                        <span className="text-[11px] font-semibold text-primary">Instant</span>
                      </div>
                      <div>
                        <p className="font-bold text-sm text-text">UPI</p>
                        <p className="text-[11px] text-muted">GPay, PhonePe, Paytm</p>
                      </div>
                    </button>

                    {/* Card */}
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('CARD')}
                      className={`p-3.5 rounded-xl border text-left flex flex-col gap-2 transition-all ${paymentMethod === 'CARD'
                        ? 'border-primary bg-primary-light shadow-sm ring-1 ring-primary'
                        : 'border-border bg-white hover:border-primary/40'
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <CreditCard size={20} className="text-primary" />
                        <span className="text-[11px] font-semibold text-muted">All cards</span>
                      </div>
                      <div>
                        <p className="font-bold text-sm text-text">Debit / Credit Card</p>
                        <p className="text-[11px] text-muted">Visa, Mastercard, RuPay</p>
                      </div>
                    </button>

                    {/* Net Banking */}
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('NETBANKING')}
                      className={`p-3.5 rounded-xl border text-left flex flex-col gap-2 transition-all ${paymentMethod === 'NETBANKING'
                        ? 'border-primary bg-primary-light shadow-sm ring-1 ring-primary'
                        : 'border-border bg-white hover:border-primary/40'
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <Building2 size={20} className="text-primary" />
                        <span className="text-[11px] font-semibold text-muted">Direct</span>
                      </div>
                      <div>
                        <p className="font-bold text-sm text-text">Net Banking</p>
                        <p className="text-[11px] text-muted">All major Indian banks</p>
                      </div>
                    </button>

                    {/* Cash on Delivery */}
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('COD')}
                      className={`p-3.5 rounded-xl border text-left flex flex-col gap-2 transition-all ${paymentMethod === 'COD'
                        ? 'border-primary bg-primary-light shadow-sm ring-1 ring-primary'
                        : 'border-border bg-white hover:border-primary/40'
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <Truck size={20} className="text-primary" />
                        <span className="text-[11px] font-semibold text-muted">Doorstep</span>
                      </div>
                      <div>
                        <p className="font-bold text-sm text-text">Cash on Delivery</p>
                        <p className="text-[11px] text-muted">Pay upon delivery</p>
                      </div>
                    </button>
                  </div>

                  {/* Method-Specific Form Fields */}
                  <div className="pt-3 border-t border-border">
                    {paymentMethod === 'UPI' && (
                      <div className="space-y-3 animate-fadeIn">
                        <p className="text-xs font-semibold text-text">
                          Choose UPI Payment Option
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {/* Option A: Pay Using UPI App */}
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => {}}
                            onKeyDown={() => {}}
                            className="p-4 rounded-xl border border-primary bg-primary-light/70 ring-1 ring-primary text-left space-y-2 transition-all"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <Smartphone size={18} className="text-primary" />
                                <span className="font-bold text-sm text-text">Pay Using UPI App</span>
                              </div>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary text-white">
                                Selected
                              </span>
                            </div>
                            <p className="text-[11px] text-text font-medium">
                              Google Pay, PhonePe, Paytm, BHIM &amp; other compatible installed UPI apps
                            </p>
                            <p className="text-[11px] text-muted leading-relaxed">
                              Uses Android&apos;s native UPI Intent chooser so your device lists compatible installed UPI applications.
                            </p>
                          </div>

                          {/* Option B: UPI Scan (UI Placeholder Only — Coming Soon) */}
                          <div
                            aria-disabled="true"
                            className="p-4 rounded-xl border border-dashed border-border bg-neutral-50/80 text-left space-y-2 opacity-75 cursor-not-allowed select-none"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <QrCode size={18} className="text-muted" />
                                <span className="font-bold text-sm text-text">UPI Scan</span>
                              </div>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                Coming Soon
                              </span>
                            </div>
                            <p className="text-[11px] text-muted leading-relaxed">
                              QR code scanning is coming soon. Please use <strong>Pay Using UPI App</strong> to complete your payment.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-cream/70 border border-border text-[11px] text-muted">
                          <Shield size={14} className="text-primary shrink-0 mt-0.5" />
                          <span>
                            Order remains in <strong>Payment Pending Verification</strong> until the backend verifies the actual received amount against your order total.
                          </span>
                        </div>
                      </div>
                    )}

                    {paymentMethod === 'CARD' && (
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <label className="block text-xs font-semibold text-text" htmlFor="card-number-input">
                            Card Number (16 digits) *
                          </label>
                          <input
                            id="card-number-input"
                            type="text"
                            maxLength={16}
                            value={cardData.number}
                            onChange={e => setCardData({ ...cardData, number: e.target.value.replace(/\D/g, '') })}
                            placeholder="4111 2222 3333 4444"
                            className={`w-full px-3 py-2 text-sm border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary ${paymentErrors.cardNumber ? 'border-red-500 bg-red-50/30' : 'border-border'
                              }`}
                          />
                          {paymentErrors.cardNumber && (
                            <p className="text-xs text-red-600">{paymentErrors.cardNumber}</p>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="block text-xs font-semibold text-text" htmlFor="card-expiry-input">
                              Expiry Date (MM/YY) *
                            </label>
                            <input
                              id="card-expiry-input"
                              type="text"
                              maxLength={5}
                              value={cardData.expiry}
                              onChange={e => {
                                let val = e.target.value;
                                if (val.length === 2 && !val.includes('/') && cardData.expiry.length === 1) {
                                  val = val + '/';
                                }
                                setCardData({ ...cardData, expiry: val });
                              }}
                              placeholder="12/28"
                              className={`w-full px-3 py-2 text-sm border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary ${paymentErrors.expiry ? 'border-red-500 bg-red-50/30' : 'border-border'
                                }`}
                            />
                            {paymentErrors.expiry && (
                              <p className="text-xs text-red-600">{paymentErrors.expiry}</p>
                            )}
                          </div>

                          <div className="space-y-1">
                            <label className="block text-xs font-semibold text-text" htmlFor="card-cvv-input">
                              CVV (3 digits) *
                            </label>
                            <input
                              id="card-cvv-input"
                              type="password"
                              maxLength={4}
                              value={cardData.cvv}
                              onChange={e => setCardData({ ...cardData, cvv: e.target.value.replace(/\D/g, '') })}
                              placeholder="123"
                              className={`w-full px-3 py-2 text-sm border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary ${paymentErrors.cvv ? 'border-red-500 bg-red-50/30' : 'border-border'
                                }`}
                            />
                            {paymentErrors.cvv && (
                              <p className="text-xs text-red-600">{paymentErrors.cvv}</p>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {paymentMethod === 'NETBANKING' && (
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-text" htmlFor="netbanking-select">
                          Select Banking Institution *
                        </label>
                        <select
                          id="netbanking-select"
                          value={selectedBank}
                          onChange={e => setSelectedBank(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-1 focus:ring-primary bg-white"
                        >
                          {BANKS.map(b => (
                            <option key={b} value={b}>{b}</option>
                          ))}
                        </select>
                      </div>
                    )}

                  </div>

                  {/* Payment Button with 1.5s connecting state */}
                  <div className="pt-4 flex items-center justify-between border-t border-border">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(2)}
                      disabled={isPlacingOrder}
                      className="btn btn-secondary text-sm flex items-center gap-1"
                    >
                      <ArrowLeft size={16} /> Edit Address
                    </button>

                    <button
                      type="button"
                      onClick={handlePlaceOrder}
                      disabled={isPlacingOrder}
                      className="btn btn-primary flex items-center gap-2 justify-center min-w-[180px]"
                    >
                      {isPlacingOrder ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Connecting…</span>
                        </>
                      ) : (
                        <span>{getPaymentButtonText()}</span>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Order Summary & Delivery Details (1 col) */}
              <div className="space-y-4">
                <div className="card space-y-4">
                  <h3 className="font-bold text-text text-base border-b border-border pb-2">
                    Order Summary
                  </h3>

                  {/* Items list */}
                  <div className="space-y-2 text-xs">
                    {activePayableItems.map(item => {
                      const isPharmacy = item.selectedPriceOption === 'PHARMACY';
                      const pricing = item.pricing || calculateItemPricing({
                        prescribedUnits: item.prescribedUnits || 10,
                        verifiedPrice: item.unitPrice || (item.selectedOffer ? item.selectedOffer.price : item.cataloguePrice) || 0,
                        packSize: item.packSize || (item.selectedOffer ? item.selectedOffer.packSize : '10 Tablets'),
                        priceBasis: item.priceBasis || (item.selectedOffer ? item.selectedOffer.priceBasis : 'PACK'),
                      });
                      const lineTotal = pricing.finalPrice;
                      const packsNeeded = pricing.requiredPacks;
                      const activePrice = pricing.verifiedUnitPrice;
                      const activeMrp = isPharmacy
                        ? (item.selectedOffer?.mrp ? roundCurrency(item.selectedOffer.mrp * packsNeeded) : null)
                        : (item.mrp ? roundCurrency(item.mrp * packsNeeded) : null);

                      return (
                        <div key={item.id} className="flex justify-between items-start">
                          <div className="text-text font-medium pr-2">
                            {item.extractedOcrName || item.name}
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[11px] text-muted">{item.strength}</span>
                              {isPharmacy ? (
                                <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                                  Live Offer: {item.selectedOffer.provider}
                                </span>
                              ) : (
                                <span className="text-[10px] text-primary font-medium bg-primary-light/60 px-1.5 py-0.2 rounded">
                                  MediLoop Catalogue
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-muted mt-0.5">
                              {packsNeeded} {packsNeeded > 1 ? 'packs' : 'pack'} ({pricing.suppliedUnits} units for {pricing.prescribedUnits} prescribed)
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="font-bold text-text whitespace-nowrap block">
                              {formatCurrency(lineTotal)}
                            </span>
                            {packsNeeded > 1 && (
                              <span className="text-[9px] text-muted block">
                                {formatCurrency(activePrice)} × {packsNeeded}
                              </span>
                            )}
                            {activeMrp && activeMrp > lineTotal && (
                              <span className="text-[9px] text-muted line-through block">
                                MRP {formatCurrency(activeMrp)}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {selectedOtc.map(item => (
                      <div key={item.id} className="flex justify-between items-start text-primary">
                        <div className="font-medium pr-2">
                          {item.name}
                          <span className="text-[11px] text-muted block">OTC Add-on</span>
                        </div>
                        <span className="font-bold whitespace-nowrap">
                          {formatCurrency(item.price)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-border pt-3 space-y-1.5 text-xs">
                    <div className="flex justify-between text-muted">
                      <span>Subtotal</span>
                      <span className="font-medium text-text">{formatCurrency(subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-muted">
                      <span>Delivery Charge</span>
                      <span className="font-medium text-text">{formatCurrency(deliveryCharge)}</span>
                    </div>
                    <div className="flex justify-between text-base font-bold text-text border-t border-border pt-2 mt-2">
                      <span>Total Amount</span>
                      <span className="text-primary">{formatCurrency(orderTotal)}</span>
                    </div>
                  </div>

                  {/* Delivery Details Card */}
                  <div className="p-3 bg-cream rounded-xl border border-border text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-text">Deliver to:</span>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(2)}
                        className="text-primary hover:underline font-medium text-[11px]"
                      >
                        Change address
                      </button>
                    </div>
                    <p className="text-text font-medium">{address.name} ({address.phone})</p>
                    <p className="text-muted leading-relaxed">
                      {address.street}, {address.area}, Chennai - {address.pincode}
                    </p>
                    <div className="pt-2 border-t border-border/80 text-[11px] text-primary flex items-center gap-1.5 font-medium">
                      <Clock size={13} className="shrink-0" />
                      <span>Estimated delivery: 2-3 hours after pharmacist verification</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 5: POST-PAYMENT / CONFIRMATION */}
        {currentStep === 4 && confirmedOrder && (
          confirmedOrder.paymentMethod === 'UPI' && confirmedOrder.status !== 'CONFIRMED' ? (
            /* UPI PENDING VERIFICATION STATE (Requirements 1, 5, 9) */
            <div className="card text-center space-y-6 max-w-2xl mx-auto py-8 animate-fadeIn">
              <div className="w-16 h-16 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center mx-auto shadow-sm ring-8 ring-amber-500/10">
                <Clock size={36} className="text-amber-600" />
              </div>

              <div>
                <span className="badge bg-amber-100 text-amber-800 border border-amber-200 mb-2">
                  Payment Verification Pending
                </span>
                <h2 className="text-2xl font-bold text-text">Payment Response Received</h2>
                {/* Specific required message from Requirement 9 */}
                <div className="p-3.5 mt-3 bg-amber-50 rounded-xl border border-amber-200 text-xs sm:text-sm font-medium text-amber-900 leading-relaxed max-w-lg mx-auto">
                  "Your payment response has been received. We are verifying the transaction before confirming your order."
                </div>
              </div>

              {/* Transaction details grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left p-4 bg-cream rounded-2xl border border-border text-xs">
                <div>
                  <p className="text-muted">Order Reference:</p>
                  <p className="text-sm font-mono font-bold text-text">{confirmedOrder.id}</p>
                </div>
                <div>
                  <p className="text-muted">Transaction Reference:</p>
                  <p className="text-sm font-mono font-bold text-primary select-all">
                    {confirmedOrder.transactionReference || 'N/A'}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Total Payable / Paid:</p>
                  <p className="text-base font-bold text-primary">
                    {formatCurrency(confirmedOrder.total || confirmedOrder.totalAmount)}
                  </p>
                </div>
                <div>
                  <p className="text-muted">Payment Method & App:</p>
                  <p className="text-sm font-semibold text-text">
                    UPI • {confirmedOrder.upiApplication || 'UPI App'}
                  </p>
                </div>
                {confirmedOrder.upiTransactionId && (
                  <div className="sm:col-span-2 border-t border-border/80 pt-2">
                    <p className="text-muted">Submitted UTR / Transaction ID:</p>
                    <p className="text-xs font-mono font-bold text-emerald-800 select-all">
                      {confirmedOrder.upiTransactionId}
                    </p>
                  </div>
                )}
                {activeUpiPayment?.recipientUpiId && (
                  <div className="sm:col-span-2 border-t border-border/80 pt-2 text-[11px] text-muted">
                    <p>
                      Beneficiary: <strong>{activeUpiPayment.recipientName || 'Merchant'}</strong> ({activeUpiPayment.recipientUpiId})
                    </p>
                  </div>
                )}
              </div>

              {/* Explanatory security callout */}
              <div className="p-3 bg-primary-light/60 rounded-xl border border-primary/20 text-xs text-primary text-left flex items-start gap-2.5">
                <Shield size={18} className="shrink-0 mt-0.5" />
                <span>
                  <strong>Authoritative Verification:</strong> Because MediLoop AI processes direct UPI Intent payments without a third-party gateway, our reconciliation desk verifies all bank credits manually or against authoritative banking feeds before prescription dispensing begins.
                </span>
              </div>

              {/* Actions */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleViewReceipt}
                  className="btn btn-secondary text-xs flex items-center gap-1.5 w-full sm:w-auto justify-center"
                >
                  <FileText size={15} />
                  <span>View Payment Acknowledgement</span>
                </button>

                <button
                  type="button"
                  onClick={handleCheckPaymentStatus}
                  disabled={isCheckingPaymentStatus}
                  className="btn btn-secondary text-xs flex items-center gap-1.5 w-full sm:w-auto justify-center"
                >
                  {isCheckingPaymentStatus ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                      <span>Checking…</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw size={15} />
                      <span>Check Verification Status</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/customer/orders')}
                  className="btn btn-primary text-xs flex items-center gap-1.5 w-full sm:w-auto justify-center px-6"
                >
                  <span>Go to My Orders</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          ) : (
            /* CONFIRMED STATE (COD or Verified UPI) */
            <div className="card text-center space-y-6 max-w-2xl mx-auto py-8 animate-fadeIn">
              <div className="w-16 h-16 rounded-full bg-success-bg text-success-text flex items-center justify-center mx-auto shadow-sm ring-8 ring-emerald-500/10">
                <CheckCircle2 size={36} />
              </div>

              <div>
                <span className="badge badge-success mb-2">Order Confirmed</span>
                <h2 className="text-2xl font-bold text-text">Thank You for Your Order!</h2>
                <p className="text-sm text-muted mt-1">
                  Order reference: <strong className="text-text font-mono">{confirmedOrder.id}</strong>
                </p>
              </div>

              {/* Order details grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left p-4 bg-cream rounded-2xl border border-border text-xs">
                <div>
                  <p className="text-muted">Total Paid / Payable:</p>
                  <p className="text-base font-bold text-primary">{formatCurrency(confirmedOrder.total || confirmedOrder.totalAmount)}</p>
                </div>
                <div>
                  <p className="text-muted">Payment Method:</p>
                  <p className="text-sm font-semibold text-text">
                    {confirmedOrder.paymentMethod === 'COD' ? 'Cash on Delivery (pay on delivery)' : confirmedOrder.paymentMethod}
                  </p>
                </div>
                <div className="sm:col-span-2 border-t border-border/80 pt-2">
                  <p className="text-muted">Delivery Address:</p>
                  <p className="text-text font-medium">
                    {typeof confirmedOrder.address === 'object' && confirmedOrder.address !== null
                      ? `${confirmedOrder.address.street}, ${confirmedOrder.address.area}, Chennai - ${confirmedOrder.address.pincode}`
                      : `${confirmedOrder.address || ''}${confirmedOrder.city ? `, ${confirmedOrder.city}` : ''} - ${confirmedOrder.pincode || ''}`}
                  </p>
                </div>
                {confirmedOrder.items?.some(i => i.pharmacyProvider) && (
                  <div className="sm:col-span-2 border-t border-border/80 pt-2">
                    <p className="text-muted">Pharmacy Sourcing:</p>
                    <p className="text-text font-medium flex items-center gap-2">
                      <span className="badge-green text-[11px] py-0.5 px-2">
                        {Array.from(new Set(confirmedOrder.items.map(i => i.pharmacyProvider).filter(Boolean))).join(', ')}
                      </span>
                      <span className="text-[11px] text-muted">Price comparison verified</span>
                    </p>
                  </div>
                )}
              </div>

              {/* Safety & Reminder Notes */}
              <div className="space-y-3 text-left">
                <div className="p-3 bg-primary-light rounded-xl border border-primary/20 text-xs text-primary flex items-start gap-2.5">
                  <Shield size={18} className="shrink-0 mt-0.5" />
                  <span>
                    <strong>Pharmacist Verification Pending:</strong> In accordance with healthcare safety regulations, your prescription is now under review by our licensed pharmacist. Order dispatch begins immediately upon verification.
                  </span>
                </div>

                <div className="p-3 bg-blue-50 rounded-xl border border-blue-200 text-xs text-blue-800 flex items-start gap-2.5">
                  <Clock size={18} className="shrink-0 mt-0.5" />
                  <span>
                    <strong>Automated Medication Reminders:</strong> Reminders for your prescribed schedule will arrive on your phone at scheduled dose times as soon as delivery is fulfilled.
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleViewReceipt}
                  className="btn btn-secondary text-xs flex items-center gap-1.5 w-full sm:w-auto justify-center"
                >
                  <FileText size={15} />
                  <span>Download / Print Receipt</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/customer/orders')}
                  className="btn btn-primary w-full sm:w-auto inline-flex items-center gap-2 justify-center px-8"
                >
                  <span>Track my order</span>
                  <ArrowRight size={18} />
                </button>
              </div>
            </div>
          )
        )}
      </div>

      {/* UPI Intent & Desktop QR Payment Flow Modal */}
      {showUpiFlowModal && activeUpiPayment && (
        <UpiPaymentFlowModal
          initData={activeUpiPayment}
          onComplete={handleUpiCallback}
          onCancel={handleUpiCancel}
          isSubmitting={isSubmittingPayment}
        />
      )}

      {/* Net Banking Gateway Sandbox Modal */}
      {showNetBankingModal && activeNetBankingPayment && (
        <NetBankingSandboxModal
          paymentData={activeNetBankingPayment}
          onComplete={handleNetBankingVerify}
          onCancel={handleNetBankingVerify}
          isVerifying={isVerifyingNetBanking}
        />
      )}

      {/* Digital UPI Payment Receipt & Acknowledgement Modal */}
      {showReceiptModal && receiptData && (
        <PaymentReceiptModal
          receipt={receiptData}
          onClose={() => setShowReceiptModal(false)}
        />
      )}
    </AppShell>
  );
}