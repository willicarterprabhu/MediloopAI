/**
 * Mock API — implements the same interface as restApi.js.
 * All functions return Promises to mirror real HTTP calls.
 * Persistence via store.js (localStorage, try/catch).
 */

import { nanoid } from 'nanoid';
import {
  getUsers, saveUsers, getCurrentUser, saveCurrentUser, clearCurrentUser,
  getMedicines, getCollectionPoints,
  getPrescriptions, savePrescription,
  getOrders, saveOrder,
  getSchedules, saveSchedules, addSchedule,
  getDoseLogs, addDoseLog,
  getTakeBacks, saveTakeBack,
  getNotifications, saveNotifications,
  appendAudit, getAuditLog,
  getHouseholdMedicines, addHouseholdMedicine, saveHouseholdMedicines,
  getDemoClock, saveDemoClock,
  getPendingImpactPopup, clearPendingImpactPopup, savePendingImpactPopup,
} from './store';
import { CANNED_PRESCRIPTIONS, IMPACT_MESSAGES } from '../utils/seedData';
import { parseDoseTimes } from '../utils/doseTimes';
import { resolvePrescribedQuantity } from '../utils/pricingEngine';

const delay = (ms = 400) => new Promise(r => setTimeout(r, ms));

function newId(prefix = 'id') {
  return `${prefix}-${nanoid(8)}`;
}

function audit(who, role, action, target) {
  appendAudit({
    id: newId('aud'),
    who,
    role,
    action,
    target,
    timestamp: new Date().toISOString(),
    ip: '127.0.0.1',
  });
}

// ---- Auth ----

export async function login({ email, password }) {
  await delay(600);
  const users = getUsers();
  const user = users.find(u => u.email === email && u.password === password);
  if (!user) throw new Error('Invalid email or password.');
  const { password: _, ...safeUser } = user;
  saveCurrentUser(safeUser);
  audit(user.name, user.role, 'LOGIN', user.id);
  return safeUser;
}

export async function register({ name, email, password, phone }) {
  await delay(600);
  const users = getUsers();
  if (users.find(u => u.email === email)) throw new Error('Email already registered.');
  const newUser = {
    id: newId('u'),
    name,
    email,
    password,
    phone,
    role: 'CUSTOMER', // NEVER allow role field from client
    verifiedContributions: 0,
  };
  users.push(newUser);
  saveUsers(users);
  const { password: _, ...safeUser } = newUser;
  saveCurrentUser(safeUser);
  audit(name, 'CUSTOMER', 'REGISTER', newUser.id);
  return safeUser;
}

export async function logout() {
  await delay(200);
  clearCurrentUser();
}

export async function forgotPassword({ email }) {
  await delay(800);
  // Always returns generic success (security: don't reveal whether email exists)
  return { message: 'If this email is registered, you will receive a reset link shortly.' };
}

export async function getMe() {
  await delay(100);
  const user = getCurrentUser();
  if (!user) throw new Error('Not authenticated');
  // Freshen from store (in case verifiedContributions changed)
  const users = getUsers();
  const fresh = users.find(u => u.id === user.id);
  if (fresh) {
    const { password: _, ...safeUser } = fresh;
    saveCurrentUser(safeUser);
    return safeUser;
  }
  return user;
}

export async function switchDemoRole(userId) {
  await delay(100);
  const users = getUsers();
  const user = users.find(u => u.id === userId);
  if (!user) throw new Error('User not found');
  const { password: _, ...safeUser } = user;
  saveCurrentUser(safeUser);
  return safeUser;
}

// ---- Medicines / Catalogue ----

export async function getMedicinesCatalogue({ search = '', rxOnly } = {}) {
  await delay(200);
  let list = getMedicines();
  if (search) list = list.filter(m => m.name.toLowerCase().includes(search.toLowerCase()));
  if (rxOnly != null) list = list.filter(m => m.rxOnly === rxOnly);
  return list;
}

// ---- Prescriptions ----

let _cannedIdx = 0;

export async function uploadPrescription(arg) {
  await delay(2000); // Simulate 2-second OCR scan
  const file = arg?.file || arg;
  const canned = CANNED_PRESCRIPTIONS[_cannedIdx % 2];
  _cannedIdx++;
  const user = getCurrentUser();

  const medicines = getMedicines();
  const normalize = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const items = canned.items.map(it => {
    const med = medicines.find(m => normalize(m.name) === normalize(it.name));
    const qtyRes = resolvePrescribedQuantity(it);
    const finalPrescribedUnits = qtyRes.prescribedUnits;
    const isAmbiguous = qtyRes.isAmbiguous;
    const price = med ? med.price : null;

    return {
      ...it,
      name: it.name,
      extractedOcrName: it.name,
      strength: it.strength || (med ? med.strength : ''),
      dosageForm: it.dosageForm || (med ? med.dosageForm : 'Tablet'),
      prescribedUnits: finalPrescribedUnits,
      quantity: finalPrescribedUnits || it.quantity || null,
      isAmbiguousQuantity: isAmbiguous,
      catalogueId: med ? med.id : null,
      catalogueName: med ? med.name : null,
      cataloguePrice: price,
      mrp: med ? (med.mrp || med.price) : null,
      priceSource: med ? med.priceSource : 'Unverified',
      packSize: med ? (med.packSize || '10 Tablets') : '10 Tablets',
      nppaCeilingPrice: med ? med.nppaCeilingPrice : null,
      nppaNotificationNumber: med ? med.nppaNotificationNumber : null,
      nppaEffectiveDate: med ? med.nppaEffectiveDate : null,
      nppaSourceUrl: med ? med.nppaSourceUrl : null,
      matched: !!med,
      rxOnly: med ? med.rxOnly : !!it.rxOnly,
      requiresReview: it.requiresReview || isAmbiguous || !med,
      reviewReason: isAmbiguous ? qtyRes.reviewReason : (it.reviewReason || ''),
      selectedPriceOption: (med && price != null && price > 0 && !isAmbiguous && finalPrescribedUnits > 0) ? 'CATALOGUE' : null,
      selectedOffer: null,
      pharmacyProvider: null,
    };
  });

  const rx = {
    ...canned,
    items,
    id: newId('rx'),
    userId: user.id,
    status: 'EXTRACTED',
    uploadedAt: new Date().toISOString(),
    fileName: file?.name || 'prescription.jpg',
  };
  savePrescription(rx);
  audit(user.name, user.role, 'PRESCRIPTION_SCANNED', rx.id);
  return rx;
}

export async function getPrescriptionList() {
  await delay(200);
  const user = getCurrentUser();
  return getPrescriptions().filter(rx => rx.userId === user.id);
}

export async function getPrescriptionById(id) {
  await delay(200);
  const user = getCurrentUser();
  const rx = getPrescriptions().find(r => r.id === id);
  if (!rx) throw new Error('Prescription not found');
  if (rx.userId !== user.id && user.role === 'CUSTOMER') throw new Error('Access denied');
  return rx;
}

export async function updatePrescriptionItems(id, items) {
  await delay(300);
  const rx = getPrescriptions().find(r => r.id === id);
  if (!rx) throw new Error('Not found');
  const medicines = getMedicines();
  const normalize = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const updatedItems = items.map(it => {
    const med = medicines.find(m => (it.catalogueId && m.id === it.catalogueId) || normalize(m.name) === normalize(it.name));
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
  await delay(400);
  const user = getCurrentUser();
  const rx = getPrescriptions().find(r => r.id === id);
  if (!rx) throw new Error('Not found');
  if (rx.userId !== user.id) throw new Error('Access denied');
  const updated = { ...rx, status: 'UNDER_REVIEW', confirmedAt: new Date().toISOString() };
  savePrescription(updated);
  audit(user.name, user.role, 'PRESCRIPTION_CONFIRMED', id);
  return updated;
}

// ---- Orders ----

const _idempotencyMap = {};

export async function placeOrder({ prescriptionId, items, otcItems = [], address, paymentMethod, idempotencyKey }) {
  await delay(800);
  const user = getCurrentUser();

  // Idempotency check
  if (idempotencyKey && _idempotencyMap[idempotencyKey]) {
    return _idempotencyMap[idempotencyKey];
  }

  // Server-side price recomputation (ignore client prices)
  const medicines = getMedicines();
  const normalize = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const pricedItems = (items || []).map(item => {
    const med = medicines.find(m => (item.catalogueId && m.id === item.catalogueId) || (normalize(m.name) === normalize(item.name)));
    const offerPrice = item.selectedOffer?.price;
    const finalPrice = (typeof offerPrice === 'number' && offerPrice > 0) ? offerPrice : (med ? med.price : 0);
    return {
      name: item.name,
      medicineId: med ? med.id : null,
      catalogueId: med ? med.id : null,
      price: finalPrice,
      matched: !!med || (typeof offerPrice === 'number' && offerPrice > 0),
      rxOnly: med ? med.rxOnly : !!item.rxOnly,
      strength: item.strength,
      frequency: item.frequency,
      duration: item.duration,
      pharmacyProvider: item.pharmacyProvider || (item.selectedOffer ? item.selectedOffer.provider : 'MediLoop Direct'),
      selectedOffer: item.selectedOffer || null,
    };
  });

  const pricedOtc = (otcItems || []).map(item => {
    const med = medicines.find(m => m.id === item.id || normalize(m.name) === normalize(item.name));
    return {
      name: item.name,
      medicineId: med ? med.id : item.id,
      catalogueId: med ? med.id : item.id,
      price: med ? med.price : 0,
      matched: !!med,
      rxOnly: false,
      isOtc: true,
    };
  });

  // Only charged for matched items; unmatched items are not charged
  const allItems = [...pricedItems, ...pricedOtc];
  const subtotal = allItems.reduce((sum, i) => sum + (i.price || 0), 0);
  const deliveryCharge = 30;
  const total = subtotal + deliveryCharge;

  const now = new Date();
  const createdAtMinutes = now.getHours() * 60 + now.getMinutes();

  const order = {
    id: newId('ord'),
    userId: user.id,
    userName: user.name,
    userPhone: user.phone,
    prescriptionId,
    items: allItems,
    address,
    paymentMethod,
    subtotal,
    deliveryCharge,
    total,
    status: paymentMethod === 'UPI' ? 'PAYMENT_PENDING' : 'ORDERED',
    rxStatus: 'UNDER_REVIEW',
    createdAtMinutes,
    placedAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  saveOrder(order);

  if (idempotencyKey) _idempotencyMap[idempotencyKey] = order;

  // Generate medication schedules from prescription items
  const rx = getPrescriptions().find(r => r.id === prescriptionId);
  const orderTime = new Date();
  if (rx && rx.items) {
    rx.items.forEach(rxItem => {
      if (!rxItem.frequency) return; // missing → no reminder
      const slots = parseDoseTimes(rxItem.frequency, orderTime);
      slots.forEach(slot => {
        addSchedule({
          id: newId('sch'),
          userId: user.id,
          orderId: order.id,
          medicineName: rxItem.name,
          frequency: rxItem.frequency,
          slotLabel: slot.label,
          dueAt: slot.time.toISOString(),
          status: 'PENDING',
          notified: false,
        });
      });
    });
  }

  audit(user.name, user.role, 'ORDER_PLACED', order.id);
  return order;
}

export async function getOrderList() {
  await delay(200);
  const user = getCurrentUser();
  const orders = getOrders();
  if (!user) return [];
  const list = user.role === 'CUSTOMER' ? orders.filter(o => o.userId === user.id) : orders;
  return [...list].sort((a, b) => new Date(b.placedAt || 0) - new Date(a.placedAt || 0));
}

export async function getOrderById(id) {
  await delay(200);
  const user = getCurrentUser();
  const order = getOrders().find(o => o.id === id);
  if (!order) throw new Error('Order not found');
  if (user.role === 'CUSTOMER' && order.userId !== user.id) throw new Error('Access denied');
  return order;
}

// ---- Pharmacist ----

export async function getPharmacistPrescriptions(status = 'UNDER_REVIEW') {
  await delay(200);
  return getPrescriptions().filter(rx => rx.status === status);
}

export async function prescriptionDecision(id, { decision, reason }) {
  await delay(500);
  const user = getCurrentUser();
  if (!reason || reason.trim() === '') throw new Error('Reason is required');
  const rx = getPrescriptions().find(r => r.id === id);
  if (!rx) throw new Error('Not found');

  const statusMap = { APPROVE: 'APPROVED', REJECT: 'REJECTED', CLARIFY: 'CLARIFICATION_REQUESTED' };
  const newStatus = statusMap[decision];
  if (!newStatus) throw new Error('Invalid decision');

  const updated = {
    ...rx,
    status: newStatus,
    reviewedBy: user.name,
    reviewReason: reason,
    reviewedAt: new Date().toISOString(),
  };
  savePrescription(updated);

  // Update linked orders' rxStatus
  const orders = getOrders();
  orders.filter(o => o.prescriptionId === id).forEach(o => {
    saveOrder({ ...o, rxStatus: newStatus, updatedAt: new Date().toISOString() });
  });

  audit(user.name, user.role, `PRESCRIPTION_${decision}`, id);
  return updated;
}

export async function getPharmacistOrders() {
  await delay(200);
  return getOrders();
}

export async function advanceOrderStatus(id) {
  await delay(500);
  const user = getCurrentUser();
  const order = getOrders().find(o => o.id === id);
  if (!order) throw new Error('Order not found');

  const flow = ['ORDERED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'];
  const idx = flow.indexOf(order.status);
  if (idx < 0 || idx >= flow.length - 1) throw new Error('Order is already at final status');

  // Block ORDERED → SHIPPED unless prescription is APPROVED
  if (order.status === 'ORDERED' && order.rxStatus !== 'APPROVED') {
    throw new Error('Cannot ship: prescription not yet approved');
  }

  const nextStatus = flow[idx + 1];
  const updated = { ...order, status: nextStatus, updatedAt: new Date().toISOString() };
  saveOrder(updated);

  // On DELIVERED: create household medicines
  if (nextStatus === 'DELIVERED') {
    order.items.forEach(item => {
      addHouseholdMedicine({
        id: newId('hm'),
        userId: order.userId,
        userName: order.userName,
        orderId: order.id,
        medicineName: item.name,
        batch: `BATCH-${Math.floor(Math.random() * 9000) + 1000}`,
        expiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000 * 2).toISOString().slice(0, 10),
        source: 'ORDER',
        status: 'ACTIVE',
        addedAt: new Date().toISOString(),
      });
    });
  }

  audit(user.name, user.role, `ORDER_ADVANCE_${nextStatus}`, id);
  return updated;
}

// ---- Notifications / Dose ----

export async function getNotificationsList() {
  await delay(100);
  const user = getCurrentUser();
  return getNotifications().filter(n => n.userId === user.id && !n.dismissed);
}

export async function logDose(scheduleId, action) {
  await delay(300);
  const user = getCurrentUser();
  const normalizedAction = (action || 'TAKEN').toUpperCase();
  addDoseLog({
    id: newId('dl'),
    userId: user.id,
    scheduleId,
    action: normalizedAction, // TAKEN | SKIPPED | DELAYED
    loggedAt: new Date().toISOString(),
  });

  // Mark notification dismissed
  const notifs = getNotifications();
  const updated = notifs.map(n =>
    n.scheduleId === scheduleId ? { ...n, dismissed: true } : n
  );
  saveNotifications(updated);

  audit(user.name, user.role, `DOSE_${normalizedAction}`, scheduleId);
  return { ok: true };
}

/**
 * Called periodically in mock mode to check due schedules.
 * Uses demo clock if set, else actual wall-clock time.
 */
export function checkDueReminders() {
  const user = getCurrentUser();
  if (!user || user.role !== 'CUSTOMER') return [];

  const clockRaw = getDemoClock();
  const now = clockRaw ? new Date(clockRaw) : new Date();

  const schedules = getSchedules().filter(s => s.userId === user.id && s.status === 'PENDING' && !s.notified);
  const notifs = getNotifications();
  let changed = false;

  schedules.forEach(s => {
    const due = new Date(s.dueAt);
    if (due <= now) {
      const alreadyExists = notifs.find(n => n.scheduleId === s.id);
      if (!alreadyExists) {
        const newN = {
          id: newId('notif'),
          userId: user.id,
          scheduleId: s.id,
          medicineName: s.medicineName,
          slotLabel: s.slotLabel,
          dueAt: s.dueAt,
          dismissed: false,
          createdAt: new Date().toISOString(),
        };
        notifs.push(newN);
        changed = true;
      }
      // Mark schedule notified
      const allSch = getSchedules();
      const idx = allSch.findIndex(sc => sc.id === s.id);
      if (idx >= 0) {
        allSch[idx] = { ...allSch[idx], notified: true };
        saveSchedules(allSch);
      }
    }
  });

  if (changed) {
    saveNotifications(notifs);
  }

  return getNotifications().filter(n => n.userId === user.id && !n.dismissed);
}

/**
 * Demo Clock Helper: Jumps demo clock to the next un-notified dose time
 * and immediately triggers the notification card.
 */
export async function jumpToNextReminder() {
  const user = getCurrentUser();
  if (!user || user.role !== 'CUSTOMER') {
    throw new Error('Please select a Customer role to test reminders.');
  }

  // Find un-notified schedules for this customer
  const schedules = getSchedules().filter(s => s.userId === user.id && !s.notified);
  if (schedules.length === 0) {
    return false; // No upcoming reminders
  }

  // Sort by dueAt ascending
  schedules.sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
  const nextSchedule = schedules[0];
  const targetDate = new Date(nextSchedule.dueAt);

  // Set demo clock
  saveDemoClock(targetDate);

  // Trigger notification check immediately
  checkDueReminders();
  return true;
}

export function getDemoClockTime() {
  const raw = getDemoClock();
  return raw ? new Date(raw) : new Date();
}

export function setDemoClockTime(date) {
  saveDemoClock(date);
  checkDueReminders();
}

// ---- Take-back ----

const _takeBackIdempotencyMap = {};

export async function submitTakeBack({
  type, // 'IDENTIFIED' | 'UNIDENTIFIED'
  medicineName,
  expiryDate,
  quantity,
  packagingCondition,
  notes,
  photoUrl,
  collectionPointId,
  method, // 'DROP_OFF' | 'PICKUP'
  scheduleDate,
  scheduleSlot,
  idempotencyKey,
}) {
  await delay(500);
  const user = getCurrentUser();

  if (idempotencyKey && _takeBackIdempotencyMap[idempotencyKey]) {
    return _takeBackIdempotencyMap[idempotencyKey];
  }

  const existingList = getTakeBacks();
  const nextSeq = existingList.length + 1;
  const referenceNumber = `MC-2026-${String(nextSeq).padStart(4, '0')}`;

  const collectionPoints = getCollectionPoints();
  const chosenPoint = collectionPoints.find(p => p.id === collectionPointId);

  const tb = {
    id: newId('tb'),
    referenceNumber,
    userId: user.id,
    userName: user.name,
    type, // 'IDENTIFIED' | 'UNIDENTIFIED'
    // UNIDENTIFIED: medicineName is NEVER stored or guessed
    medicineName: type === 'IDENTIFIED' ? medicineName : null,
    expiryDate: type === 'IDENTIFIED' ? expiryDate : null,
    quantity,
    packagingCondition: type === 'IDENTIFIED' ? packagingCondition : null,
    notes: notes || null,
    photoUrl: photoUrl || null,
    collectionPointId,
    collectionPointName: chosenPoint ? chosenPoint.name : 'Authorized Collection Point',
    method: method || 'DROP_OFF',
    scheduleDate: scheduleDate || new Date().toISOString().slice(0, 10),
    scheduleSlot: scheduleSlot || '10:00 - 12:00',
    status: 'SUBMITTED',
    timeline: [
      { status: 'SUBMITTED', at: new Date().toISOString(), label: 'Submitted' }
    ],
    submittedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  saveTakeBack(tb);
  if (idempotencyKey) _takeBackIdempotencyMap[idempotencyKey] = tb;

  audit(user.name, user.role, 'TAKEBACK_REGISTERED', tb.referenceNumber);
  audit(user.name, user.role, 'COLLECTION_SCHEDULED', tb.referenceNumber);
  return tb;
}

export async function getTakeBackList() {
  await delay(200);
  const user = getCurrentUser();
  const list = getTakeBacks();
  if (user && user.role === 'CUSTOMER') {
    return list.filter(t => t.userId === user.id).sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
  }
  return list.sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
}

export async function getCollectionPointsList() {
  await delay(200);
  return getCollectionPoints();
}

/**
 * Mock helper: Advances take-back through the 6 statuses:
 * SUBMITTED -> ACCEPTED -> SCHEDULED -> COLLECTED -> HANDED_OVER -> FINAL_HANDLING_CONFIRMED
 */
export async function advanceTakeBackRequest(id, recordedQuantity = null, weightKg = null) {
  await delay(400);
  const user = getCurrentUser();
  const flow = ['SUBMITTED', 'ACCEPTED', 'SCHEDULED', 'COLLECTED', 'HANDED_OVER', 'FINAL_HANDLING_CONFIRMED'];
  const tb = getTakeBacks().find(t => t.id === id || t.referenceNumber === id);
  if (!tb) throw new Error('Take-back request not found');

  const idx = flow.indexOf(tb.status);
  if (idx >= flow.length - 1) throw new Error('Request is already at final confirmation status');

  const nextStatus = flow[idx + 1];
  const newTimeline = [...(tb.timeline || []), { status: nextStatus, at: new Date().toISOString() }];

  const updated = {
    ...tb,
    status: nextStatus,
    timeline: newTimeline,
    recordedQuantity: recordedQuantity !== null ? recordedQuantity : tb.recordedQuantity,
    weightKg: weightKg !== null ? weightKg : tb.weightKg,
    updatedAt: new Date().toISOString(),
  };

  saveTakeBack(updated);
  audit(user.name, user.role, `TAKEBACK_ADVANCE_${nextStatus}`, tb.referenceNumber || tb.id);

  let impactMessage = null;

  // On FINAL_HANDLING_CONFIRMED: increment customer's verified count and queue popup
  if (nextStatus === 'FINAL_HANDLING_CONFIRMED') {
    const users = getUsers();
    const customerIdx = users.findIndex(u => u.id === tb.userId);
    if (customerIdx >= 0) {
      const prev = users[customerIdx].verifiedContributions || 0;
      const newCount = prev + 1;
      users[customerIdx].verifiedContributions = newCount;
      saveUsers(users);

      if (newCount === 1) {
        impactMessage = IMPACT_MESSAGES.FIRST;
      } else if (newCount === 10) {
        impactMessage = IMPACT_MESSAGES.MILESTONE_10;
      } else {
        impactMessage = IMPACT_MESSAGES.RETURNING;
      }

      // Persist pending popup for customer
      savePendingImpactPopup(tb.userId, {
        message: impactMessage,
        count: newCount,
        referenceNumber: tb.referenceNumber,
      });
    }
  }

  return { takeBack: updated, impactMessage };
}

// Alias for Part B / C compatibility
export const advanceTakeBack = advanceTakeBackRequest;

// ---- Impact ----

export async function getImpact() {
  await delay(200);
  const user = getCurrentUser();
  const freshUser = getUsers().find(u => u.id === user.id);
  const count = freshUser ? (freshUser.verifiedContributions || 0) : 0;

  const myRequests = getTakeBacks().filter(t => t.userId === user.id);
  const confirmedRequests = myRequests.filter(t => t.status === 'FINAL_HANDLING_CONFIRMED');

  // Sum weights only if recorded
  const measuredWeights = confirmedRequests.filter(t => t.weightKg != null);
  const totalWeightKg = measuredWeights.length > 0
    ? measuredWeights.reduce((sum, t) => sum + Number(t.weightKg || 0), 0)
    : null;

  const badges = [
    {
      id: 'first-step',
      name: 'First Step',
      threshold: 1,
      unlocked: count >= 1,
      description: 'Awarded on your first verified medicine return.',
    },
    {
      id: 'regular-returner',
      name: 'Regular Returner',
      threshold: 5,
      unlocked: count >= 5,
      description: 'Awarded on completing 5 verified collection contributions.',
    },
    {
      id: 'environmental-champion',
      name: 'Environmental Champion',
      threshold: 10,
      unlocked: count >= 10,
      description: 'Awarded on completing 10 verified collection contributions.',
    },
  ];

  return {
    verifiedContributions: count,
    packagesReturned: confirmedRequests.length,
    totalWeightKg,
    badges,
    progressTo10: Math.min(count, 10),
    history: myRequests.map(r => ({
      id: r.id,
      referenceNumber: r.referenceNumber,
      date: r.submittedAt,
      type: r.type,
      quantity: r.quantity,
      status: r.status,
      isConfirmed: r.status === 'FINAL_HANDLING_CONFIRMED',
      weightKg: r.weightKg,
    })),
  };
}

export function getPendingImpactNotification() {
  const user = getCurrentUser();
  if (!user) return null;
  return getPendingImpactPopup(user.id);
}

export function dismissPendingImpactNotification() {
  const user = getCurrentUser();
  if (!user) return;
  clearPendingImpactPopup(user.id);
}

// ---- Admin ----

export async function getAdminStats() {
  await delay(200);
  const user = getCurrentUser();
  audit(user.name, user.role, 'ADMIN_VIEW_STATS', 'dashboard');
  const users = getUsers();
  const prescriptions = getPrescriptions();
  const orders = getOrders();
  const takeBacks = getTakeBacks();
  return {
    totalUsers: users.filter(u => u.role === 'CUSTOMER').length,
    totalPrescriptions: prescriptions.length,
    approvedPrescriptions: prescriptions.filter(p => p.status === 'APPROVED').length,
    totalOrders: orders.length,
    totalCollectionRequests: takeBacks.length,
    verifiedCollections: takeBacks.filter(t => t.status === 'FINAL_HANDLING_CONFIRMED').length,
    flaggedEvents: prescriptions.filter(p =>
      p.items && p.items.some(i => !i.frequency || i.confidence < 80)
    ).length,
  };
}

export async function getAdminOrdersInventory() {
  await delay(200);
  const user = getCurrentUser();
  audit(user.name, user.role, 'ADMIN_VIEW_ORDERS_INVENTORY', 'orders-inventory');
  return {
    orders: getOrders(),
    householdMedicines: getHouseholdMedicines(),
  };
}

export async function getAdminUsers() {
  await delay(200);
  return getUsers().map(({ password: _, ...u }) => u);
}

export async function getAdminAuditLog({ who, role, action } = {}) {
  await delay(200);
  let logs = getAuditLog();
  if (who) logs = logs.filter(l => l.who?.toLowerCase().includes(who.toLowerCase()));
  if (role) logs = logs.filter(l => l.role === role);
  if (action) logs = logs.filter(l => l.action?.includes(action));
  return logs;
}

export async function getAdminFlaggedEvents() {
  await delay(200);
  const prescriptions = getPrescriptions();
  const flagged = [];
  prescriptions.forEach(rx => {
    if (rx.items) {
      rx.items.forEach(item => {
        if (!item.frequency || item.confidence < 80) {
          flagged.push({
            id: newId('flag'),
            type: !item.frequency ? 'MISSING_FREQUENCY' : 'LOW_CONFIDENCE',
            prescriptionId: rx.id,
            medicineName: item.name,
            doctor: rx.doctor,
            message: !item.frequency
              ? `Missing frequency for ${item.name} in prescription ${rx.id}`
              : `Low confidence (${item.confidence}%) for ${item.name}`,
          });
        }
      });
    }
  });
  return flagged;
}

export async function getAdminReportsCsv() {
  await delay(300);
  const user = getCurrentUser();
  audit(user.name, user.role, 'ADMIN_DOWNLOAD_REPORT', 'summary-csv');
  const stats = await getAdminStats();
  const csv = [
    'Metric,Count',
    `Total Customers,${stats.totalUsers}`,
    `Total Prescriptions,${stats.totalPrescriptions}`,
    `Approved Prescriptions,${stats.approvedPrescriptions}`,
    `Total Orders,${stats.totalOrders}`,
    `Collection Requests,${stats.totalCollectionRequests}`,
    `Verified Collections,${stats.verifiedCollections}`,
  ].join('\n');
  return csv;
}

export async function compareMedicines({ medicines = [], city = 'Chennai' } = {}) {
  await delay(400);
  const comparisons = medicines.map((med) => {
    const basePrice = med.cataloguePrice || 45;
    const tata1mgPrice = Math.round(basePrice * 0.88 * 10) / 10;
    const netmedsPrice = Math.round(basePrice * 0.92 * 10) / 10;

    const offers = [
      {
        provider: 'Tata 1mg',
        available: true,
        productName: `${med.name} ${med.strength || ''}`.trim(),
        brand: 'Tata 1mg Partner Network',
        packSize: 'Standard strip of 10',
        mrp: Math.round(basePrice * 1.15),
        price: tata1mgPrice,
        discountPercent: 12,
        inStock: true,
        deliveryEta: 'Tomorrow by 2:00 PM',
        productUrl: 'https://www.1mg.com',
        source: 'Tata 1mg Partner Network (Simulated)',
        isVerifiedLive: true,
        checkoutAvailable: true,
        checkoutUrl: 'https://www.1mg.com',
      },
      {
        provider: 'Netmeds',
        available: true,
        productName: `${med.name} ${med.strength || ''}`.trim(),
        brand: 'Netmeds Certified',
        packSize: 'Standard strip of 10',
        mrp: Math.round(basePrice * 1.12),
        price: netmedsPrice,
        discountPercent: 8,
        inStock: true,
        deliveryEta: 'In 2-3 business days',
        productUrl: 'https://www.netmeds.com',
        source: 'Netmeds Scraper (Simulated)',
        isVerifiedLive: true,
        checkoutAvailable: true,
        checkoutUrl: 'https://www.netmeds.com',
      },
      {
        provider: 'PharmEasy',
        available: false,
        reason: 'No authorized public API available for PharmEasy',
        source: 'PharmEasy',
        isVerifiedLive: false,
      },
    ];

    const bestOffer = offers.filter(o => o.available).sort((a, b) => a.price - b.price)[0] || null;

    return {
      medicineName: med.name,
      requestedStrength: med.strength || 'Standard',
      requestedQuantity: med.quantity || 1,
      offers,
      bestOffer,
    };
  });

  return {
    comparisons,
    timestamp: new Date().toISOString(),
    providersQueried: ['Tata 1mg', 'Netmeds', 'PharmEasy'],
    summary: `Compared ${comparisons.length} medicine(s) across 3 providers.`,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Mock UPI Payment Handlers
// ─────────────────────────────────────────────────────────────────────────────

const _payments = [];

export async function initiateUpiPayment(orderId, upiApplication = 'OTHER') {
  await delay(300);
  const orders = getOrders();
  const order = orders.find(o => o.id === orderId);
  const amount = order ? order.total : 194.0;
  const txnRef = 'ML-TXN-' + Math.random().toString(36).substring(2, 10).toUpperCase();

  const existing = _payments.find(p => p.orderId === orderId && p.paymentStatus === 'PAYMENT_PENDING');
  if (existing) {
    existing.upiApplication = upiApplication;
    return {
      recipientUpiId: existing.recipientUpiId,
      recipientName: existing.recipientName,
      amount: existing.amount,
      transactionReference: existing.transactionReference,
      orderReference: orderId,
      currency: 'INR',
    };
  }

  const payment = {
    paymentId: newId('pay'),
    orderId,
    transactionReference: txnRef,
    upiTransactionId: null,
    paymentStatus: 'PAYMENT_PENDING',
    paymentMethod: 'UPI',
    upiApplication,
    payerUpiId: null,
    recipientUpiId: 'mediloop@upi',
    recipientName: 'MediLoop AI',
    amount,
    currency: 'INR',
    initiatedAt: new Date().toISOString(),
    returnedAt: null,
    verifiedAt: null,
    verificationSource: null,
    failureReason: null,
  };
  _payments.push(payment);

  if (order) {
    order.status = 'PAYMENT_PENDING';
    saveOrder(order);
  }

  return {
    recipientUpiId: payment.recipientUpiId,
    recipientName: payment.recipientName,
    amount: payment.amount,
    transactionReference: payment.transactionReference,
    orderReference: orderId,
    currency: 'INR',
  };
}

export async function sendPaymentCallback(callbackData) {
  await delay(300);
  const payment = _payments.find(p => p.transactionReference === callbackData.transactionReference) ||
    _payments.find(p => p.orderId === callbackData.orderId);

  if (!payment) {
    throw new Error('Payment not found');
  }

  payment.returnedAt = new Date().toISOString();
  payment.payerUpiId = callbackData.payerUpiId || null;
  payment.upiApplication = callbackData.upiApplication || payment.upiApplication;
  if (callbackData.upiTransactionId) payment.upiTransactionId = callbackData.upiTransactionId;

  const cbStatus = (callbackData.status || '').toLowerCase();
  if (cbStatus.includes('cancel')) {
    payment.paymentStatus = 'PAYMENT_CANCELLED';
  } else if (cbStatus.includes('fail')) {
    payment.paymentStatus = 'PAYMENT_FAILED';
    payment.failureReason = callbackData.failureReason || 'Failed in UPI application';
  } else {
    payment.paymentStatus = 'PAYMENT_REQUIRES_VERIFICATION';
  }

  return { ...payment };
}

export async function getPaymentStatus(orderId) {
  await delay(200);
  const payment = _payments.filter(p => p.orderId === orderId).pop();
  if (!payment) throw new Error('Payment not found');
  return { ...payment };
}

export async function getPaymentReceipt(orderId) {
  await delay(200);
  const orders = getOrders();
  const order = orders.find(o => o.id === orderId);
  const payment = _payments.filter(p => p.orderId === orderId).pop();

  const isVerified = payment && payment.paymentStatus === 'PAYMENT_SUCCESS';
  return {
    verified: isVerified,
    receiptType: isVerified ? 'VERIFIED_RECEIPT' : 'PAYMENT_ACKNOWLEDGEMENT',
    receiptNumber: 'ML-RCP-' + (payment ? payment.transactionReference : orderId),
    orderId,
    transactionReference: payment ? payment.transactionReference : 'PENDING',
    upiTransactionId: payment ? payment.upiTransactionId : null,
    paymentStatus: payment ? payment.paymentStatus : (order ? order.status : 'PAYMENT_PENDING'),
    paymentMethod: 'UPI',
    upiApplication: payment ? payment.upiApplication : 'UPI Intent',
    payerUpiId: payment && payment.payerUpiId ? payment.payerUpiId.replace(/(.{2})(.*)(@.*)/, '$1***$3') : null,
    recipientUpiId: 'mediloop@upi',
    recipientName: 'MediLoop AI',
    amount: order ? order.total : (payment ? payment.amount : 0),
    currency: 'INR',
    paymentDateTime: payment ? (payment.verifiedAt || payment.initiatedAt) : new Date().toISOString(),
    paymentDescription: 'Prescription Medicine Order #' + orderId,
    verificationSource: payment ? payment.verificationSource : null,
    customerName: order ? order.userName : 'Customer',
    customerEmail: 'customer@mediloop.com',
    deliveryAddress: order ? (typeof order.address === 'object' ? `${order.address.street}, ${order.address.area}` : order.address) : 'Chennai',
    subtotal: order ? order.subtotal : 164,
    deliveryFee: order ? order.deliveryCharge : 30,
    totalAmount: order ? order.total : 194,
    items: order && order.items ? order.items.map(i => ({
      medicineName: i.name,
      strength: i.strength || 'Standard',
      quantity: i.quantity || 1,
      price: i.price || 0,
      finalPrice: i.price || 0,
      packSize: i.packSize || '10 Tablets',
      provider: i.provider || 'Tata 1mg',
    })) : [],
  };
}

export async function getAllPaymentsAdmin() {
  await delay(200);
  const orders = getOrders();
  return _payments.slice().reverse().map(p => {
    const ord = orders.find(o => o.id === p.orderId);
    return {
      ...p,
      customerName: ord ? ord.userName : 'Customer',
      customerEmail: 'customer@example.com',
    };
  });
}

export async function adminReconcilePayment(paymentId, { newStatus, upiTransactionId, reason }) {
  await delay(300);
  const payment = _payments.find(p => p.paymentId === paymentId);
  if (!payment) throw new Error('Payment not found');

  payment.paymentStatus = newStatus;
  payment.verifiedAt = new Date().toISOString();
  payment.verificationSource = 'ADMIN_MANUAL:Administrator';
  if (upiTransactionId) payment.upiTransactionId = upiTransactionId;
  if (reason) payment.failureReason = reason;

  const orders = getOrders();
  const order = orders.find(o => o.id === payment.orderId);
  if (order) {
    if (newStatus === 'PAYMENT_SUCCESS') {
      order.status = 'CONFIRMED';
    } else if (newStatus === 'PAYMENT_FAILED' || newStatus === 'PAYMENT_CANCELLED') {
      order.status = 'PAYMENT_PENDING';
    }
    saveOrder(order);
  }

  return { ...payment };
}

