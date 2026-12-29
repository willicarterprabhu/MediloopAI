/**
 * MediLoop AI — Real REST API Client
 *
 * Connects directly to:
 * - Spring Boot Java backend on port 8080 (via Vite proxy /api)
 * - FastAPI Python OCR service on port 8002 (via Vite proxy /ocr-api)
 *
 * Persists customer accounts, orders, inventory, and audit trail in MySQL.
 */

import {
  getCurrentUser,
  saveCurrentUser,
  clearCurrentUser,
  savePrescription,
  getPrescriptions,
  getMedicines,
} from './store';
import { resolvePrescribedQuantity } from '../utils/pricingEngine.js';

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '')
  .trim()
  .replace(/\/+$/, '');
const API_BASE = RAW_API_BASE
  ? (RAW_API_BASE.endsWith('/api') ? RAW_API_BASE : `${RAW_API_BASE}/api`)
  : '/api';

const RAW_OCR_BASE = (import.meta.env.VITE_OCR_BASE_URL || '').trim().replace(/\/+$/, '');
const OCR_BASE_URL = RAW_OCR_BASE || '/ocr-api';

function getStoredToken() {
  // Strictly tab-isolated via sessionStorage — never falls back to shared localStorage
  // so an Admin session in another tab can never be reused by a Customer tab (or vice versa).
  try {
    return sessionStorage.getItem('ml_token');
  } catch {
    return null;
  }
}

function saveStoredToken(token) {
  if (!token) return;
  try {
    sessionStorage.setItem('ml_token', token);
  } catch {
    // Silently fail
  }
}

function clearStoredToken() {
  try {
    sessionStorage.removeItem('ml_token');
  } catch {
    // Silently fail
  }
}

function getAuthHeaders() {
  const token = getStoredToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

// ─────────────────────────────────────────────────────────────────────────────
// Authentication & Profiles
// ─────────────────────────────────────────────────────────────────────────────

export async function login({ email, password, portal }) {
  const endpoint = portal === 'ADMIN' ? `${API_BASE}/auth/admin/login` : `${API_BASE}/auth/customer/login`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Invalid credentials. Please try again.');
  }

  const data = await response.json();
  if (data.token) {
    saveStoredToken(data.token);
  }
  saveCurrentUser(data.user);
  return data.user;
}

export async function register({ name, email, password, phone }) {
  const response = await fetch(`${API_BASE}/auth/customer/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password, phone }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Registration failed. Please try again.');
  }

  const data = await response.json();
  if (data.token) {
    saveStoredToken(data.token);
  }
  saveCurrentUser(data.user);
  return data.user;
}

export async function getMe() {
  const token = getStoredToken();
  if (!token) return null;

  try {
    const response = await fetch(`${API_BASE}/auth/me`, {
      headers: getAuthHeaders(),
    });
    if (!response.ok) {
      clearStoredToken();
      clearCurrentUser();
      return null;
    }
    const user = await response.json();
    // Pin the verified token to this tab's sessionStorage
    sessionStorage.setItem('ml_token', token);
    saveCurrentUser(user);
    return user;
  } catch {
    return getCurrentUser();
  }
}

export async function logout() {
  try {
    await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
  } catch (err) {
    console.warn('Logout request failed:', err);
  }
  clearStoredToken();
  clearCurrentUser();
}

export async function forgotPassword(email) {
  // Safe notification acknowledgement
  return { message: `If an account exists for ${email}, password reset instructions have been sent.` };
}

export async function switchDemoRole(userId) {
  // Deprecated in live persistent mode
  return getCurrentUser();
}

// ─────────────────────────────────────────────────────────────────────────────
// Customer Orders & Inventory
// ─────────────────────────────────────────────────────────────────────────────

export async function placeOrder(orderPayload) {
  // Format items array for the Java backend DTO — preserve all pricing metadata
  // so backend PricingEngine computes the exact same total as checkout
  const formattedItems = (orderPayload.items || []).map(item => ({
    name: item.name,
    strength: item.strength || '',
    quantity: item.quantity || 1,
    prescribedUnits: item.prescribedUnits != null ? item.prescribedUnits : null,
    packUnits: item.packUnits != null ? item.packUnits : null,
    packSize: item.packSize || null,
    priceBasis: item.priceBasis || 'PACK',
    frequency: item.frequency || null,
    duration: item.duration || null,
    price: (item.price != null && item.price > 0)
      ? item.price
      : (item.selectedOffer ? item.selectedOffer.price : (item.cataloguePrice != null ? item.cataloguePrice : 0.0)),
    provider: item.pharmacyProvider || item.provider || (item.selectedOffer ? item.selectedOffer.provider : 'MediLoop Verified Catalogue'),
    selectedOffer: item.selectedOffer,
  }));

  const formattedOtcItems = (orderPayload.otcItems || []).map(o => ({
    id: o.id || null,
    name: o.name,
    price: Number(o.price || 0),
    quantity: o.quantity && o.quantity > 0 ? o.quantity : 1,
  }));

  const addrObj = orderPayload.address || {};
  const areaPart = typeof addrObj === 'object' && addrObj.area ? addrObj.area.trim() : '';
  const streetStr = typeof addrObj === 'object'
    ? `${(addrObj.street || '').trim()}${areaPart ? `, ${areaPart}` : ''}`
    : String(addrObj);
  const cityStr = typeof addrObj === 'object' && addrObj.city ? addrObj.city : 'Chennai';
  const pincodeStr = typeof addrObj === 'object' && addrObj.pincode ? addrObj.pincode.trim() : '600001';

  const payload = {
    prescriptionId: orderPayload.prescriptionId,
    items: formattedItems,
    otcItems: formattedOtcItems,
    address: streetStr || 'Doorstep Delivery',
    city: cityStr,
    pincode: pincodeStr,
    paymentMethod: orderPayload.paymentMethod || 'COD',
    selectedProvider: formattedItems[0]?.provider || 'Tata 1mg',
    idempotencyKey: orderPayload.idempotencyKey,
    totalAmount: orderPayload.totalAmount,
  };

  const response = await fetch(`${API_BASE}/orders`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('401 Unauthorized — session expired. Please log in again.');
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to place order.');
  }

  const result = await response.json();
  if (orderPayload.address && typeof orderPayload.address === 'object') {
    result.address = orderPayload.address;
  }
  return result;
}

export async function getOrderList() {
  const response = await fetch(`${API_BASE}/orders/my-orders`, {
    headers: getAuthHeaders(),
    cache: 'no-store',
  });

  if (response.status === 401) {
    const errBody = await response.json().catch(() => ({}));
    const err = new Error(errBody.message || 'Session expired or invalid. Please sign in again.');
    err.status = 401;
    throw err;
  }

  if (response.status === 403) {
    const errBody = await response.json().catch(() => ({}));
    const err = new Error(errBody.message || 'Access denied: You do not have permission to view these orders.');
    err.status = 403;
    throw err;
  }

  if (!response.ok) {
    throw new Error('Failed to load orders from server.');
  }

  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

export async function getOrderById(id) {
  const response = await fetch(`${API_BASE}/orders/${id}`, {
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    throw new Error('Order not found.');
  }

  return await response.json();
}

export async function deleteOrderFromHistory(orderId) {
  const response = await fetch(`${API_BASE}/orders/${orderId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    const err = new Error('Session expired or invalid. Please sign in again.');
    err.status = 401;
    throw err;
  }

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(errBody.message || 'Failed to remove order from history.');
  }

  return await response.json();
}

export async function getMedicinesCatalogue() {
  try {
    const response = await fetch(`${API_BASE}/admin/inventory`, {
      headers: getAuthHeaders(),
    });
    if (response.ok) {
      return await response.json();
    }
  } catch (ignored) { }
  return getMedicines();
}

// ─────────────────────────────────────────────────────────────────────────────
// Administrator APIs
// ─────────────────────────────────────────────────────────────────────────────

export async function getAdminStats() {
  const response = await fetch(`${API_BASE}/admin/stats`, {
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to fetch admin stats.');
  }

  return await response.json();
}

export async function getAdminOrders(status = '', search = '') {
  const params = new URLSearchParams();
  if (status && status !== 'ALL') params.append('status', status);
  if (search) params.append('search', search);

  const response = await fetch(`${API_BASE}/admin/orders?${params.toString()}`, {
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    throw new Error('Failed to fetch orders.');
  }

  return await response.json();
}

export async function advanceOrderStatus(orderId, status) {
  const response = await fetch(`${API_BASE}/admin/orders/${orderId}/status`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    throw new Error('Failed to update order status.');
  }

  return await response.json();
}

export async function getAdminOrdersInventory() {
  const [ordersRes, inventoryRes] = await Promise.all([
    fetch(`${API_BASE}/admin/orders`, { headers: getAuthHeaders() }),
    fetch(`${API_BASE}/admin/inventory`, { headers: getAuthHeaders() }),
  ]);

  const orders = ordersRes.ok ? await ordersRes.json() : [];
  const householdMedicines = inventoryRes.ok ? await inventoryRes.json() : [];

  return { orders, householdMedicines };
}

export async function getAdminInventory() {
  const response = await fetch(`${API_BASE}/admin/inventory`, {
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    throw new Error('Failed to fetch inventory.');
  }

  return await response.json();
}

export async function updateMedicineStock(medicineId, payload) {
  const response = await fetch(`${API_BASE}/admin/inventory/${medicineId}/stock`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error('Failed to update medicine stock.');
  }

  return await response.json();
}

export async function getAdminUsers() {
  const response = await fetch(`${API_BASE}/admin/users`, {
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    throw new Error('Failed to fetch registered customers.');
  }

  return await response.json();
}

export async function updateUserStatus(userId, status) {
  const response = await fetch(`${API_BASE}/admin/users/${userId}/status`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    throw new Error('Failed to update user status.');
  }

  return await response.json();
}

export async function getAdminAuditLog({ role = '', action = '', search = '' } = {}) {
  const params = new URLSearchParams();
  if (role && role !== 'ALL') params.append('role', role);
  if (action && action !== 'ALL') params.append('action', action);
  if (search) params.append('search', search);

  const response = await fetch(`${API_BASE}/admin/audit-log?${params.toString()}`, {
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    throw new Error('Failed to fetch audit log.');
  }

  return await response.json();
}

export async function getAdminReportsCsv() {
  const stats = await getAdminStats();
  const csv = [
    'Metric,Count',
    `Total Registered Customers,${stats.totalUsers}`,
    `Total Orders Placed,${stats.totalOrders}`,
    `Orders Placed Today,${stats.ordersToday}`,
    `Orders Awaiting Processing,${stats.ordersAwaitingProcessing}`,
    `Confirmed Orders,${stats.confirmedOrders}`,
    `Dispatched Orders,${stats.dispatchedOrders}`,
    `Delivered Orders,${stats.deliveredOrders}`,
    `Cancelled Orders,${stats.cancelledOrders}`,
    `Total Medicines in Catalogue,${stats.totalMedicines}`,
    `Low-Stock Medicine Alerts,${stats.lowStockMedicines}`,
  ].join('\n');
  return csv;
}

export async function getAdminFlaggedEvents() {
  return [];
}

// ─────────────────────────────────────────────────────────────────────────────
// Prescription OCR & Pharmacy Comparison
// ─────────────────────────────────────────────────────────────────────────────

export async function uploadPrescription(arg) {
  const file = arg?.file || arg;

  if (!(file instanceof File)) {
    throw new Error('Please select a valid prescription file.');
  }

  const allowedExtensions = /\.(jpg|jpeg|png|pdf)$/i;
  const allowedMimeTypes = ['image/jpeg', 'image/png', 'application/pdf'];

  if (!allowedMimeTypes.includes(file.type) && !allowedExtensions.test(file.name)) {
    throw new Error('Unsupported file. Please upload a JPG, PNG, or PDF.');
  }

  if (file.size === 0) {
    throw new Error('The selected file is empty.');
  }

  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Prescription files must be 5 MB or smaller.');
  }

  const formData = new FormData();
  formData.append('file', file, file.name);

  let response;
  try {
    response = await fetch(`${OCR_BASE_URL}/ocr`, {
      method: 'POST',
      body: formData,
    });
  } catch {
    throw new Error('Cannot connect to the OCR service. Ensure FastAPI is running on port 8002 and restart Vite.');
  }

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = typeof result.detail === 'string' ? result.detail : 'Prescription OCR failed. Please try again.';
    throw new Error(detail);
  }

  const medicines = getMedicines();
  const cleanStr = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const items = (result.items || []).map((item, idx) => {
    const rawOcrName = (item.name || '').trim();
    const itemNorm = cleanStr(rawOcrName);
    const itemStrengthNorm = cleanStr(item.strength);
    const isPlainAmox = (itemNorm.includes('amoxi') || itemNorm.includes('amoxy')) &&
      !itemNorm.includes('clav') && !itemNorm.includes('potassium');

    // Strict matching: never match plain Amoxicillin with Clavulanate, require exact ingredient & strength
    const matched = medicines.find(m => {
      const mNorm = cleanStr(m.name);
      const mStrengthNorm = cleanStr(m.strength);

      // Exclude combination when plain amoxicillin is prescribed
      if (isPlainAmox && (mNorm.includes('clav') || mNorm.includes('potassium') || mNorm.includes('cv'))) {
        return false;
      }
      if (!isPlainAmox && (itemNorm.includes('clav') || itemNorm.includes('cv')) && !mNorm.includes('clav') && !mNorm.includes('cv')) {
        return false;
      }

      // Check strength compatibility if both specify strength
      if (itemStrengthNorm && mStrengthNorm && itemStrengthNorm !== mStrengthNorm) {
        return false;
      }

      return mNorm === itemNorm || mNorm.includes(itemNorm) || itemNorm.includes(mNorm);
    });

    const isMatched = !!matched;
    const price = matched ? matched.price : (item.cataloguePrice != null ? item.cataloguePrice : null);
    const catId = matched ? matched.id : null;

    const rawFrequency = item.frequency || '';
    const rawDuration = item.duration || '';
    const rawQuantity = item.quantity != null ? parseInt(item.quantity, 10) : null;

    const qtyResolution = resolvePrescribedQuantity({
      quantity: rawQuantity,
      frequency: rawFrequency,
      duration: rawDuration,
    });

    const isAmbiguousQty = qtyResolution.isAmbiguous;
    const finalPrescribedUnits = qtyResolution.prescribedUnits;
    const requiresReview = item.requiresReview || !isMatched || isAmbiguousQty || (matched && matched.requiresAdminReview);
    const reviewReason = isAmbiguousQty
      ? (qtyResolution.reviewReason || 'Prescription quantity and dosage instructions are missing or ambiguous — pharmacist verification required')
      : (!isMatched ? 'No equivalent single-ingredient catalogue match - pharmacist verification required' : (item.reviewReason || ''));

    return {
      id: item.id || `item-${idx + 1}`,
      name: rawOcrName || (matched ? matched.name : 'Unknown Medicine'), // Preserve exact OCR extracted identity
      extractedOcrName: rawOcrName,
      strength: item.strength || (matched ? matched.strength : ''),
      dosageForm: item.dosageForm || (matched ? matched.dosageForm : 'Tablet'),
      frequency: rawFrequency,
      duration: rawDuration,
      quantity: finalPrescribedUnits || rawQuantity || null,
      prescribedUnits: finalPrescribedUnits,
      isAmbiguousQuantity: isAmbiguousQty,
      confidence: item.confidence || 90,
      matched: isMatched,
      requiresReview: requiresReview,
      reviewReason: reviewReason,
      rawText: item.rawText || '',
      instructions: item.instructions || '',
      catalogueId: catId,
      catalogueName: matched ? matched.name : null,
      cataloguePrice: price,
      mrp: matched ? (matched.mrp || matched.price) : null,
      priceSource: matched ? matched.priceSource : 'Unverified',
      packSize: matched ? matched.packSize : null,
      nppaCeilingPrice: matched ? matched.nppaCeilingPrice : null,
      nppaNotificationNumber: matched ? matched.nppaNotificationNumber : null,
      nppaEffectiveDate: matched ? matched.nppaEffectiveDate : null,
      nppaSourceUrl: matched ? matched.nppaSourceUrl : null,
      rxOnly: matched ? matched.rxOnly : (item.rxOnly ?? true),
      // Default price after OCR: Use verified catalogue price as default when valid, compliant catalogue price exists and quantity is unambiguous
      selectedPriceOption: (isMatched && price != null && price > 0 && !isAmbiguousQty && finalPrescribedUnits > 0) ? 'CATALOGUE' : null,
      selectedOffer: null,
      pharmacyProvider: null,
    };
  });

  const user = getCurrentUser();
  const rx = {
    id: `rx-${Date.now()}`,
    userId: user ? user.id : 'guest',
    doctor: result.doctor || 'Dr. Medical Officer',
    date: result.date || new Date().toISOString().split('T')[0],
    items,
    status: 'EXTRACTED',
    uploadedAt: new Date().toISOString(),
    fileName: file.name,
    ocrProvider: result.provider || 'FastAPI AI OCR',
  };

  savePrescription(rx);
  return rx;
}

export async function getPrescriptionList() {
  const user = getCurrentUser();
  return getPrescriptions().filter(rx => !user || rx.userId === user.id);
}

export async function getPrescriptionById(id) {
  const rx = getPrescriptions().find(r => r.id === id);
  if (!rx) throw new Error('Prescription not found');
  return rx;
}

export async function updatePrescriptionItems(id, items) {
  const rx = getPrescriptions().find(r => r.id === id);
  if (!rx) throw new Error('Not found');
  const medicines = getMedicines();
  const normalize = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const updatedItems = items.map(it => {
    const med = medicines.find(m => normalize(m.name) === normalize(it.name));
    return {
      ...it,
      catalogueId: med ? med.id : null,
      cataloguePrice: med ? med.price : null,
      matched: !!med,
    };
  });
  const updated = { ...rx, items: updatedItems };
  savePrescription(updated);
  return updated;
}

export async function confirmPrescription(id) {
  const rx = getPrescriptions().find(r => r.id === id);
  if (!rx) throw new Error('Prescription not found');
  const updated = { ...rx, status: 'UNDER_REVIEW', confirmedAt: new Date().toISOString() };
  savePrescription(updated);
  return updated;
}

export async function compareMedicines({ medicines = [], city = 'Chennai' } = {}) {
  const payload = {
    medicines: medicines.map(m => ({
      name: m.name,
      strength: m.strength || '',
      dosageForm: m.dosageForm || 'tablet',
      quantity: m.quantity || 1,
    })),
    city: city || 'Chennai',
  };

  try {
    const response = await fetch(`${API_BASE}/pharmacy/compare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Comparison service returned status ${response.status}`);
    }

    return await response.json();
  } catch (err) {
    console.error('Error fetching live comparison from Java backend:', err);
    throw new Error('Could not connect to the pharmacy comparison backend service.');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// UPI Direct Payments & Receipts
// ─────────────────────────────────────────────────────────────────────────────

export async function initiateUpiPayment(orderId, upiApplication = 'OTHER') {
  const response = await fetch(`${API_BASE}/payments/initiate`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ orderId, upiApplication }),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('401 Unauthorized — session expired.');
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to initiate UPI payment.');
  }

  return await response.json();
}

export async function sendPaymentCallback(callbackData) {
  const response = await fetch(`${API_BASE}/payments/callback`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(callbackData),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('401 Unauthorized — session expired.');
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to submit payment callback.');
  }

  return await response.json();
}

export async function getPaymentStatus(orderId) {
  const response = await fetch(`${API_BASE}/payments/status/${orderId}`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('401 Unauthorized — session expired.');
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to retrieve payment status.');
  }

  return await response.json();
}

export async function getPaymentByTxnRef(txnRef) {
  const response = await fetch(`${API_BASE}/payments/by-ref/${txnRef}`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('401 Unauthorized — session expired.');
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to retrieve payment by reference.');
  }

  return await response.json();
}

export async function getPaymentReceipt(orderId) {
  const response = await fetch(`${API_BASE}/payments/receipt/${orderId}`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('401 Unauthorized — session expired.');
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to retrieve receipt.');
  }

  return await response.json();
}

export async function getAllPaymentsAdmin() {
  const response = await fetch(`${API_BASE}/payments/admin/all`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('401 Unauthorized — session expired.');
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to fetch admin payments.');
  }

  return await response.json();
}

export async function adminReconcilePayment(paymentId, reconcileData) {
  const response = await fetch(`${API_BASE}/payments/admin/${paymentId}/reconcile`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(reconcileData),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('401 Unauthorized — session expired.');
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to reconcile payment.');
  }

  return await response.json();
}

export async function collectCodPayment(orderId, payload = {}) {
  const response = await fetch(`${API_BASE}/payments/admin/cod/${orderId}/collect`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('401 Unauthorized — session expired.');
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to record COD payment collection.');
  }

  return await response.json();
}

export async function initiateNetBankingPayment(orderId, bankName) {
  const response = await fetch(`${API_BASE}/payments/netbanking/initiate`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ orderId, bankName }),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('401 Unauthorized — session expired.');
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to initiate Net Banking payment.');
  }

  return await response.json();
}

export async function verifyNetBankingPayment(payload) {
  const response = await fetch(`${API_BASE}/payments/netbanking/verify`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('401 Unauthorized — session expired.');
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to verify Net Banking payment.');
  }

  return await response.json();
}

// Aliases for compatibility
export const getAdminPayments = getAllPaymentsAdmin;
export const reconcilePayment = adminReconcilePayment;

// ─────────────────────────────────────────────────────────────────────────────
// Other Client Features (Take-Back, Reminders, Impact)
// ─────────────────────────────────────────────────────────────────────────────

export const getPharmacistPrescriptions = () => Promise.resolve([]);
export const prescriptionDecision = () => Promise.resolve({});
export const getPharmacistOrders = () => Promise.resolve([]);
export const getNotificationsList = () => Promise.resolve([]);
export const logDose = () => Promise.resolve({});
export const checkDueReminders = () => { };
export const submitTakeBack = () => Promise.resolve({});
export const getTakeBackList = () => Promise.resolve([]);
export const getCollectionPointsList = () => Promise.resolve([]);
export const advanceTakeBack = () => Promise.resolve({});
export const advanceTakeBackRequest = () => Promise.resolve({});
export const jumpToNextReminder = () => Promise.resolve(false);
export const getDemoClockTime = () => new Date();
export const setDemoClockTime = () => { };
export const getPendingImpactNotification = () => null;
export const dismissPendingImpactNotification = () => { };
export const getImpact = () => Promise.resolve({
  verifiedContributions: 0,
  packagesReturned: 0,
  totalWeightKg: 0,
  badges: [],
  progressTo10: 0,
  history: [],
});
