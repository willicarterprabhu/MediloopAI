/**
 * API index — the single import point for all API calls.
 * Connects authentication, orders, admin portal, and OCR to real backend services
 * while keeping safe mock utilities for offline development where needed.
 */

import * as _mock from './mockApi';
import * as _rest from './restApi';

export const IS_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

// Core persistent endpoints ALWAYS use real backend (MySQL + Spring Boot + FastAPI)
export const login                  = (...args) => _rest.login(...args);
export const register               = (...args) => _rest.register(...args);
export const logout                 = (...args) => _rest.logout(...args);
export const forgotPassword         = (...args) => _rest.forgotPassword(...args);
export const getMe                  = (...args) => _rest.getMe(...args);
export const placeOrder             = (...args) => _rest.placeOrder(...args);
export const getOrderList           = (...args) => _rest.getOrderList(...args);
export const getOrderById           = (...args) => _rest.getOrderById(...args);
export const deleteOrderFromHistory = (...args) => _rest.deleteOrderFromHistory(...args);
export const getAdminStats          = (...args) => _rest.getAdminStats(...args);
export const getAdminOrders          = (...args) => _rest.getAdminOrders(...args);
export const getAdminInventory       = (...args) => _rest.getAdminInventory(...args);
export const updateMedicineStock     = (...args) => _rest.updateMedicineStock(...args);
export const updateUserStatus        = (...args) => _rest.updateUserStatus(...args);
export const getAdminOrdersInventory= (...args) => _rest.getAdminOrdersInventory(...args);
export const getAdminUsers          = (...args) => _rest.getAdminUsers(...args);
export const getAdminAuditLog       = (...args) => _rest.getAdminAuditLog(...args);
export const advanceOrderStatus     = (...args) => _rest.advanceOrderStatus(...args);
export const getAdminReportsCsv     = (...args) => _rest.getAdminReportsCsv(...args);
export const getAdminFlaggedEvents  = (...args) => _rest.getAdminFlaggedEvents(...args);
export const uploadPrescription     = (...args) => _rest.uploadPrescription(...args);
export const compareMedicines       = (...args) => _rest.compareMedicines(...args);
export const getMedicinesCatalogue  = (...args) => _rest.getMedicinesCatalogue(...args);

// Prescriptions & local helper workflows
export const getPrescriptionList    = (...args) => _rest.getPrescriptionList(...args);
export const getPrescriptionById    = (...args) => _rest.getPrescriptionById(...args);
export const updatePrescriptionItems= (...args) => _rest.updatePrescriptionItems(...args);
export const confirmPrescription    = (...args) => _rest.confirmPrescription(...args);

// UPI Payment & Receipt workflows
export const initiateUpiPayment     = (...args) => _rest.initiateUpiPayment(...args);
export const sendPaymentCallback    = (...args) => _rest.sendPaymentCallback(...args);
export const getPaymentStatus       = (...args) => _rest.getPaymentStatus(...args);
export const getPaymentByTxnRef     = (...args) => _rest.getPaymentByTxnRef(...args);
export const getPaymentReceipt      = (...args) => _rest.getPaymentReceipt(...args);
export const getAllPaymentsAdmin    = (...args) => _rest.getAllPaymentsAdmin(...args);
export const adminReconcilePayment  = (...args) => _rest.adminReconcilePayment(...args);
export const collectCodPayment      = (...args) => _rest.collectCodPayment(...args);
export const initiateNetBankingPayment = (...args) => _rest.initiateNetBankingPayment(...args);
export const verifyNetBankingPayment = (...args) => _rest.verifyNetBankingPayment(...args);
export const getAdminPayments       = (...args) => _rest.getAllPaymentsAdmin(...args);
export const reconcilePayment       = (...args) => _rest.adminReconcilePayment(...args);

// Auxiliary workflows with mock fallback when unconfigured
export const switchDemoRole         = (...args) => _mock.switchDemoRole(...args);
export const getPharmacistPrescriptions = (...args) => _mock.getPharmacistPrescriptions(...args);
export const prescriptionDecision   = (...args) => _mock.prescriptionDecision(...args);
export const getPharmacistOrders    = (...args) => _mock.getPharmacistOrders(...args);
export const getNotificationsList   = (...args) => _mock.getNotificationsList(...args);
export const logDose                = (...args) => _mock.logDose(...args);
export const checkDueReminders      = (...args) => _mock.checkDueReminders(...args);
export const submitTakeBack         = (...args) => _mock.submitTakeBack(...args);
export const getTakeBackList        = (...args) => _mock.getTakeBackList(...args);
export const getCollectionPointsList= (...args) => _mock.getCollectionPointsList(...args);
export const advanceTakeBack        = (...args) => _mock.advanceTakeBack(...args);
export const advanceTakeBackRequest = (...args) => _mock.advanceTakeBackRequest(...args);
export const jumpToNextReminder     = (...args) => _mock.jumpToNextReminder(...args);
export const getDemoClockTime       = (...args) => _mock.getDemoClockTime(...args);
export const setDemoClockTime       = (...args) => _mock.setDemoClockTime(...args);
export const getPendingImpactNotification = (...args) => _mock.getPendingImpactNotification(...args);
export const dismissPendingImpactNotification = (...args) => _mock.dismissPendingImpactNotification(...args);
export const getImpact              = (...args) => _mock.getImpact(...args);
