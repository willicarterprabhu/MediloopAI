/**
 * localStorage persistence layer for mock data.
 * All direct localStorage access is isolated here.
 * Components NEVER touch localStorage.
 */

import { SEED_USERS, SEED_MEDICINES, SEED_COLLECTION_POINTS } from '../utils/seedData';

const KEYS = {
  USERS: 'ml_users',
  CURRENT_USER: 'ml_current_user',
  PRESCRIPTIONS: 'ml_prescriptions',
  ORDERS: 'ml_orders',
  MEDICATION_SCHEDULES: 'ml_schedules',
  DOSE_LOGS: 'ml_dose_logs',
  TAKEBACK: 'ml_takeback',
  NOTIFICATIONS: 'ml_notifications',
  AUDIT_LOG: 'ml_audit_log',
  HOUSEHOLD_MEDICINES: 'ml_household_medicines',
  DEMO_CLOCK: 'ml_demo_clock',
  PENDING_IMPACT: 'ml_pending_impact',
};

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Silently fail (quota exceeded, private mode, etc.)
  }
}

export function initStore() {
  // Only seed if not already seeded
  if (!localStorage.getItem(KEYS.USERS)) {
    save(KEYS.USERS, SEED_USERS);
  }
  if (!localStorage.getItem(KEYS.PRESCRIPTIONS)) save(KEYS.PRESCRIPTIONS, []);
  if (!localStorage.getItem(KEYS.ORDERS)) save(KEYS.ORDERS, []);
  if (!localStorage.getItem(KEYS.MEDICATION_SCHEDULES)) save(KEYS.MEDICATION_SCHEDULES, []);
  if (!localStorage.getItem(KEYS.DOSE_LOGS)) save(KEYS.DOSE_LOGS, []);
  if (!localStorage.getItem(KEYS.TAKEBACK)) save(KEYS.TAKEBACK, []);
  if (!localStorage.getItem(KEYS.NOTIFICATIONS)) save(KEYS.NOTIFICATIONS, []);
  if (!localStorage.getItem(KEYS.AUDIT_LOG)) save(KEYS.AUDIT_LOG, []);
  if (!localStorage.getItem(KEYS.HOUSEHOLD_MEDICINES)) save(KEYS.HOUSEHOLD_MEDICINES, []);
}

export function resetStore() {
  Object.values(KEYS).forEach(k => localStorage.removeItem(k));
  initStore();
}

// ------ Users (tab-isolated via sessionStorage so Customer & Admin tabs never collide) ------
export function getUsers() { return load(KEYS.USERS, SEED_USERS); }
export function saveUsers(users) { save(KEYS.USERS, users); }
export function getCurrentUser() {
  try {
    const raw = sessionStorage.getItem(KEYS.CURRENT_USER);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
export function saveCurrentUser(user) {
  try {
    sessionStorage.setItem(KEYS.CURRENT_USER, JSON.stringify(user));
  } catch {
    // Silently fail (private mode / quota)
  }
}
export function clearCurrentUser() {
  try {
    sessionStorage.removeItem(KEYS.CURRENT_USER);
  } catch {
    // Silently fail
  }
}
export function getMedicines() { return SEED_MEDICINES; }
export function getCollectionPoints() { return SEED_COLLECTION_POINTS; }

// ------ Prescriptions ------
export function getPrescriptions() { return load(KEYS.PRESCRIPTIONS, []); }
export function savePrescription(rx) {
  const list = getPrescriptions();
  const idx = list.findIndex(r => r.id === rx.id);
  if (idx >= 0) list[idx] = rx; else list.push(rx);
  save(KEYS.PRESCRIPTIONS, list);
  return rx;
}

// ------ Orders ------
export function getOrders() { return load(KEYS.ORDERS, []); }
export function saveOrder(order) {
  const list = getOrders();
  const idx = list.findIndex(o => o.id === order.id);
  if (idx >= 0) list[idx] = order; else list.push(order);
  save(KEYS.ORDERS, list);
  return order;
}

// ------ Medication Schedules ------
export function getSchedules() { return load(KEYS.MEDICATION_SCHEDULES, []); }
export function saveSchedules(list) { save(KEYS.MEDICATION_SCHEDULES, list); }
export function addSchedule(schedule) {
  const list = getSchedules();
  list.push(schedule);
  save(KEYS.MEDICATION_SCHEDULES, list);
}

// ------ Dose Logs ------
export function getDoseLogs() { return load(KEYS.DOSE_LOGS, []); }
export function addDoseLog(log) {
  const list = getDoseLogs();
  list.push(log);
  save(KEYS.DOSE_LOGS, list);
}

// ------ Notifications ------
export function getNotifications() { return load(KEYS.NOTIFICATIONS, []); }
export function saveNotifications(list) { save(KEYS.NOTIFICATIONS, list); }
export function addNotification(n) {
  const list = getNotifications();
  list.push(n);
  save(KEYS.NOTIFICATIONS, list);
}

// ------ Take-back ------
export function getTakeBacks() { return load(KEYS.TAKEBACK, []); }
export function saveTakeBack(tb) {
  const list = getTakeBacks();
  const idx = list.findIndex(t => t.id === tb.id);
  if (idx >= 0) list[idx] = tb; else list.push(tb);
  save(KEYS.TAKEBACK, list);
  return tb;
}

// ------ Audit Log ------
export function getAuditLog() { return load(KEYS.AUDIT_LOG, []); }
export function appendAudit(entry) {
  const list = getAuditLog();
  list.unshift(entry);
  save(KEYS.AUDIT_LOG, list);
}

// ------ Household Medicines ------
export function getHouseholdMedicines() { return load(KEYS.HOUSEHOLD_MEDICINES, []); }
export function saveHouseholdMedicines(list) { save(KEYS.HOUSEHOLD_MEDICINES, list); }
export function addHouseholdMedicine(item) {
  const list = getHouseholdMedicines();
  list.push(item);
  save(KEYS.HOUSEHOLD_MEDICINES, list);
}

// ------ Demo clock ------
export function getDemoClock() { return load(KEYS.DEMO_CLOCK, null); }
export function saveDemoClock(date) { save(KEYS.DEMO_CLOCK, date instanceof Date ? date.toISOString() : date); }
export function clearDemoClock() { localStorage.removeItem(KEYS.DEMO_CLOCK); }

// ------ Pending Impact Popups ------
export function getPendingImpactPopups() { return load(KEYS.PENDING_IMPACT, {}); }
export function savePendingImpactPopup(userId, message) {
  const map = getPendingImpactPopups();
  map[userId] = message;
  save(KEYS.PENDING_IMPACT, map);
}
export function getPendingImpactPopup(userId) {
  const map = getPendingImpactPopups();
  return map[userId] || null;
}
export function clearPendingImpactPopup(userId) {
  const map = getPendingImpactPopups();
  delete map[userId];
  save(KEYS.PENDING_IMPACT, map);
}

