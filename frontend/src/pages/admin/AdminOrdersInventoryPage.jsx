import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AppShell from '../../components/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  getAdminOrders,
  advanceOrderStatus,
  getAdminInventory,
  updateMedicineStock,
  getAllPaymentsAdmin,
  adminReconcilePayment,
  collectCodPayment,
  getPaymentReceipt,
} from '../../api/index';
import PaymentReceiptModal from '../../components/PaymentReceiptModal';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import {
  ShoppingBag,
  Package,
  Search,
  Filter,
  RefreshCw,
  Eye,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Truck,
  XCircle,
  Plus,
  ArrowUpDown,
  Building,
  Calendar,
  User,
  MapPin,
  CreditCard,
  Layers,
  ChevronDown,
  X,
  Receipt,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';

function StatusBadge({ status }) {
  const s = (status || '').toUpperCase();
  switch (s) {
    case 'DELIVERED':
      return <span className="badge badge-success">Delivered</span>;
    case 'DISPATCHED':
      return <span className="badge bg-blue-100 text-blue-800">Dispatched</span>;
    case 'CONFIRMED':
      return <span className="badge bg-indigo-100 text-indigo-800">Confirmed</span>;
    case 'PLACED':
      return <span className="badge bg-amber-100 text-amber-800">Placed (Pending)</span>;
    case 'PAYMENT_PENDING':
      return <span className="badge bg-yellow-100 text-yellow-800 border border-yellow-200">Payment Pending</span>;
    case 'CANCELLED':
      return <span className="badge bg-rose-100 text-rose-800">Cancelled</span>;
    default:
      return <span className="badge badge-neutral">{status}</span>;
  }
}

function PaymentStatusBadge({ status }) {
  const s = (status || '').toUpperCase();
  switch (s) {
    case 'PAYMENT_SUCCESS':
      return <span className="badge bg-emerald-100 text-emerald-800 border border-emerald-200">Verified / Collected</span>;
    case 'PAYMENT_DUE_ON_DELIVERY':
      return <span className="badge bg-blue-100 text-blue-800 border border-blue-200">Pay on Delivery</span>;
    case 'PAYMENT_REQUIRES_VERIFICATION':
      return <span className="badge bg-amber-100 text-amber-800 border border-amber-200">Needs Verification</span>;
    case 'PAYMENT_PENDING':
      return <span className="badge bg-yellow-100 text-yellow-800 border border-yellow-200">Pending</span>;
    case 'PAYMENT_FAILED':
      return <span className="badge bg-rose-100 text-rose-800 border border-rose-200">Failed</span>;
    case 'PAYMENT_CANCELLED':
      return <span className="badge bg-neutral-100 text-neutral-700 border border-neutral-300">Cancelled</span>;
    default:
      return <span className="badge badge-neutral">{status}</span>;
  }
}

export default function AdminOrdersInventoryPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState(() => searchParams.get('tab') || 'orders'); // 'orders' | 'payments' | 'inventory'

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && ['orders', 'payments', 'inventory'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  // Orders State
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [statusUpdatingId, setStatusUpdatingId] = useState(null);

  // Payments State (Requirement 8)
  const [payments, setPayments] = useState([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('ALL');
  const [paymentSearchQuery, setPaymentSearchQuery] = useState('');
  const [selectedPaymentForReconcile, setSelectedPaymentForReconcile] = useState(null);
  const [reconcileForm, setReconcileForm] = useState({
    newStatus: 'PAYMENT_SUCCESS',
    upiTransactionId: '',
    reason: '',
  });
  const [isReconciling, setIsReconciling] = useState(false);
  const [receiptData, setReceiptData] = useState(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [loadingReceiptId, setLoadingReceiptId] = useState(null);

  // Inventory State
  const [inventory, setInventory] = useState([]);
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [inventorySearchQuery, setInventorySearchQuery] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState(null);
  const [newStockValue, setNewStockValue] = useState('');
  const [stockUpdating, setStockUpdating] = useState(false);

  // Fetch Orders
  async function loadOrders() {
    setOrdersLoading(true);
    try {
      const data = await getAdminOrders(orderStatusFilter, orderSearchQuery);
      setOrders(data);
    } catch (err) {
      addToast(err.message || 'Failed to load customer orders', 'error');
    } finally {
      setOrdersLoading(false);
    }
  }

  // Fetch Payments (Requirement 8)
  async function loadPayments() {
    setPaymentsLoading(true);
    try {
      const data = await getAllPaymentsAdmin();
      setPayments(data);
    } catch (err) {
      addToast(err.message || 'Failed to load UPI payments', 'error');
    } finally {
      setPaymentsLoading(false);
    }
  }

  // Fetch Inventory
  async function loadInventory() {
    setInventoryLoading(true);
    try {
      const data = await getAdminInventory();
      setInventory(data);
    } catch (err) {
      addToast(err.message || 'Failed to load inventory', 'error');
    } finally {
      setInventoryLoading(false);
    }
  }

  useEffect(() => {
    if (activeTab === 'orders') {
      loadOrders();
    } else if (activeTab === 'payments') {
      loadPayments();
    } else {
      loadInventory();
    }
  }, [activeTab, orderStatusFilter]);

  async function handleSearchOrders(e) {
    e.preventDefault();
    await loadOrders();
  }

  async function handleStatusChange(orderId, newStatus) {
    setStatusUpdatingId(orderId);
    try {
      await advanceOrderStatus(orderId, newStatus);
      addToast(`Order ${orderId} updated to ${newStatus}`, 'success');
      await loadOrders();
    } catch (err) {
      addToast(err.message || 'Failed to update order status', 'error');
    } finally {
      setStatusUpdatingId(null);
    }
  }

  function openReconcileModal(p) {
    setSelectedPaymentForReconcile(p);
    setReconcileForm({
      newStatus: p.paymentStatus === 'PAYMENT_SUCCESS' ? 'PAYMENT_SUCCESS' : 'PAYMENT_SUCCESS',
      upiTransactionId: p.upiTransactionId || '',
      reason: '',
    });
  }

  async function handleConfirmReconcile(e) {
    e.preventDefault();
    if (!selectedPaymentForReconcile) return;
    setIsReconciling(true);
    try {
      await adminReconcilePayment(selectedPaymentForReconcile.paymentId, {
        newStatus: reconcileForm.newStatus,
        upiTransactionId: reconcileForm.upiTransactionId.trim() || null,
        reason: reconcileForm.reason.trim() || 'Manual admin reconciliation against bank credit evidence',
      });
      addToast(
        `Payment ${selectedPaymentForReconcile.transactionReference} reconciled to ${reconcileForm.newStatus}`,
        'success'
      );
      setSelectedPaymentForReconcile(null);
      await loadPayments();
      await loadOrders();
    } catch (err) {
      addToast(err.message || 'Failed to reconcile payment', 'error');
    } finally {
      setIsReconciling(false);
    }
  }

  async function handleCollectCod(payment) {
    setIsReconciling(true);
    try {
      await collectCodPayment(payment.orderId, {
        collectedAmount: payment.amount,
        notes: `COD payment collected and confirmed by ${user?.name || 'Admin'}.`,
      });
      addToast(`COD payment collected for order ${payment.orderId}.`, 'success');
      await loadPayments();
      await loadOrders();
    } catch (err) {
      addToast(err.message || 'Failed to record COD collection.', 'error');
    } finally {
      setIsReconciling(false);
    }
  }

  async function handleViewReceipt(orderId) {
    setLoadingReceiptId(orderId);
    try {
      const r = await getPaymentReceipt(orderId);
      setReceiptData(r);
      setShowReceiptModal(true);
    } catch (err) {
      addToast(err.message || 'Failed to load receipt details.', 'error');
    } finally {
      setLoadingReceiptId(null);
    }
  }

  async function handleSaveStock(e) {
    e.preventDefault();
    const qty = parseInt(newStockValue, 10);
    if (isNaN(qty) || qty < 0) {
      addToast('Please enter a valid non-negative quantity.', 'error');
      return;
    }

    setStockUpdating(true);
    try {
      await updateMedicineStock(editingMedicine.id, { stock: qty });
      addToast(`Updated stock for ${editingMedicine.name} to ${qty}`, 'success');
      setEditingMedicine(null);
      await loadInventory();
    } catch (err) {
      addToast(err.message || 'Failed to update stock in database', 'error');
    } finally {
      setStockUpdating(false);
    }
  }

  // Filter inventory client-side based on search and lowStockOnly
  const filteredInventory = inventory.filter((item) => {
    const matchesSearch =
      (item.name && item.name.toLowerCase().includes(inventorySearchQuery.toLowerCase())) ||
      (item.dosageForm && item.dosageForm.toLowerCase().includes(inventorySearchQuery.toLowerCase()));
    const isLow = (item.stock || 0) <= (item.reorderThreshold || 50);
    return lowStockOnly ? matchesSearch && isLow : matchesSearch;
  });

  // Filter payments client-side based on status and search query (Requirement 8)
  const filteredPayments = payments.filter((p) => {
    const matchesStatus = paymentStatusFilter === 'ALL' || p.paymentStatus === paymentStatusFilter;
    const q = paymentSearchQuery.trim().toLowerCase();
    if (!q) return matchesStatus;
    const matchesSearch =
      (p.orderId && p.orderId.toLowerCase().includes(q)) ||
      (p.transactionReference && p.transactionReference.toLowerCase().includes(q)) ||
      (p.upiTransactionId && p.upiTransactionId.toLowerCase().includes(q)) ||
      (p.customerName && p.customerName.toLowerCase().includes(q)) ||
      (p.customerEmail && p.customerEmail.toLowerCase().includes(q)) ||
      (p.payerUpiId && p.payerUpiId.toLowerCase().includes(q)) ||
      (p.upiApplication && p.upiApplication.toLowerCase().includes(q));
    return matchesStatus && matchesSearch;
  });

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto pb-16 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-border/80 pb-5">
          <div>
            <h1 className="page-title mt-1 mb-0.5 text-2xl md:text-3xl font-extrabold tracking-tight">
              Orders & Inventory
            </h1>
          </div>
        </div>

        {/* Tab Selector */}
        <div className="flex border-b border-border/80 gap-6">
          <button
            onClick={() => setActiveTab('orders')}
            className={`pb-3 font-semibold text-sm flex items-center gap-2 border-b-2 transition-all ${
              activeTab === 'orders'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-text'
            }`}
          >
            <ShoppingBag size={18} />
            <span>Customer Orders ({orders.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('payments')}
            className={`pb-3 font-semibold text-sm flex items-center gap-2 border-b-2 transition-all ${
              activeTab === 'payments'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-text'
            }`}
          >
            <CreditCard size={18} />
            <span>UPI Payments & Reconciliation ({payments.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('inventory')}
            className={`pb-3 font-semibold text-sm flex items-center gap-2 border-b-2 transition-all ${
              activeTab === 'inventory'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-text'
            }`}
          >
            <Package size={18} />
            <span>Medicine Inventory ({inventory.length})</span>
          </button>
        </div>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 1: ORDERS MANAGEMENT */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            {/* Filter and Search Bar */}
            <div className="card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-border/80">
              {/* Status Filters */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
                {['ALL', 'PLACED', 'PAYMENT_PENDING', 'CONFIRMED', 'DISPATCHED', 'DELIVERED', 'CANCELLED'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setOrderStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                      orderStatusFilter === st
                        ? 'bg-primary text-white shadow-sm'
                        : 'bg-surface-alt text-muted hover:text-text'
                    }`}
                  >
                    {st === 'ALL' ? 'All Orders' : st.replace('_', ' ')}
                  </button>
                ))}
              </div>

              {/* Search Box */}
              <form onSubmit={handleSearchOrders} className="flex items-center gap-2">
                <div className="relative">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    type="text"
                    value={orderSearchQuery}
                    onChange={(e) => setOrderSearchQuery(e.target.value)}
                    placeholder="Search by ID, Customer, Email…"
                    className="input pl-9 text-xs py-1.5 w-64"
                  />
                </div>
                <button type="submit" className="btn btn-secondary text-xs py-1.5 px-3">
                  Search
                </button>
              </form>
            </div>

            {/* Orders Table */}
            <div className="card p-0 overflow-hidden border border-border/80 shadow-sm">
              {ordersLoading ? (
                <div className="py-16 text-center">
                  <RefreshCw size={28} className="animate-spin text-primary mx-auto mb-2" />
                  <p className="text-xs text-muted">Retrieving customer orders from database…</p>
                </div>
              ) : orders.length === 0 ? (
                <div className="py-16 text-center">
                  <ShoppingBag size={40} className="mx-auto text-muted/40 mb-3" />
                  <h3 className="text-sm font-bold text-text">No matching customer orders found</h3>
                  <p className="text-xs text-muted mt-1">
                    Orders placed during customer checkout appear immediately in this table.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border/70 bg-surface-alt/70 text-muted uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-4">Order ID</th>
                        <th className="py-3 px-4">Customer Details</th>
                        <th className="py-3 px-4">Timestamp</th>
                        <th className="py-3 px-4">Delivery City</th>
                        <th className="py-3 px-4">Items Count</th>
                        <th className="py-3 px-4 text-right">Order Total</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-right">Order Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50 font-medium">
                      {orders.map((ord) => {
                        const isPlaced = ord.status === 'PLACED';

                        return (
                          <tr key={ord.id} className="hover:bg-surface-alt/50 transition-colors">
                            <td className="py-3 px-4 font-mono font-bold text-primary">
                              {ord.id}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-text">{ord.customerName || 'Customer'}</p>
                              <p className="text-[10px] text-muted">{ord.customerEmail || '—'}</p>
                            </td>
                            <td className="py-3 px-4 text-muted whitespace-nowrap">
                              {ord.createdAt ? formatDateTime(ord.createdAt) : 'Just now'}
                            </td>
                            <td className="py-3 px-4 text-text">
                              <span>{ord.city || 'Doorstep'}</span>
                              <span className="text-[10px] text-muted block">{ord.pincode}</span>
                            </td>
                            <td className="py-3 px-4 text-muted">
                              <span className="inline-flex items-center gap-1">
                                <Package size={13} className="text-primary" />
                                {ord.items ? ord.items.length : 1} items
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-text">
                              {formatCurrency(ord.totalAmount || 0)}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <StatusBadge status={ord.status} />
                              {ord.hiddenByCustomer && (
                                <span className="block mt-1 text-[10px] text-muted font-medium">
                                  Hidden by customer
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => setSelectedOrder(ord)}
                                  className="btn btn-secondary text-[11px] py-1 px-2.5 flex items-center gap-1 font-semibold"
                                  title="View Items and Customer Delivery Details"
                                >
                                  <Eye size={13} />
                                  <span>Details</span>
                                </button>

                                {isPlaced && (
                                  <>
                                    <button
                                      onClick={() => handleStatusChange(ord.id, 'CONFIRMED')}
                                      disabled={statusUpdatingId === ord.id}
                                      className="btn btn-primary text-[11px] py-1 px-2 font-semibold"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      onClick={() => handleStatusChange(ord.id, 'CANCELLED')}
                                      disabled={statusUpdatingId === ord.id}
                                      className="btn btn-secondary text-[11px] py-1 px-2 text-rose-600 hover:bg-rose-50 font-semibold"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 2: UPI PAYMENTS & RECONCILIATION (Requirement 8) */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'payments' && (
          <div className="space-y-4">
            {/* Filter and Search Bar */}
            <div className="card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-border/80">
              {/* Payment Status Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
                {[
                  { key: 'ALL', label: 'All Payments' },
                  { key: 'PAYMENT_DUE_ON_DELIVERY', label: 'Pay on Delivery (COD)' },
                  { key: 'PAYMENT_REQUIRES_VERIFICATION', label: 'Needs Verification' },
                  { key: 'PAYMENT_PENDING', label: 'Pending' },
                  { key: 'PAYMENT_SUCCESS', label: 'Verified / Collected' },
                  { key: 'PAYMENT_FAILED', label: 'Failed' },
                  { key: 'PAYMENT_CANCELLED', label: 'Cancelled' },
                ].map((st) => (
                  <button
                    key={st.key}
                    onClick={() => setPaymentStatusFilter(st.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                      paymentStatusFilter === st.key
                        ? 'bg-primary text-white shadow-sm'
                        : 'bg-surface-alt text-muted hover:text-text'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {/* Payment Search Box */}
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    type="text"
                    value={paymentSearchQuery}
                    onChange={(e) => setPaymentSearchQuery(e.target.value)}
                    placeholder="Search by Order, Txn Ref, UTR, Customer…"
                    className="input pl-9 text-xs py-1.5 w-64"
                  />
                </div>
                <button
                  type="button"
                  onClick={loadPayments}
                  className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1"
                  title="Refresh Payments"
                >
                  <RefreshCw size={13} className={paymentsLoading ? 'animate-spin' : ''} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* Payments Table */}
            <div className="card p-0 overflow-hidden border border-border/80 shadow-sm">
              {paymentsLoading ? (
                <div className="py-16 text-center">
                  <RefreshCw size={28} className="animate-spin text-primary mx-auto mb-2" />
                  <p className="text-xs text-muted">Loading payments from MySQL database…</p>
                </div>
              ) : filteredPayments.length === 0 ? (
                <div className="py-16 text-center">
                  <CreditCard size={40} className="mx-auto text-muted/40 mb-3" />
                  <h3 className="text-sm font-bold text-text">No UPI payments found</h3>
                  <p className="text-xs text-muted mt-1">
                    Payments initiated via Google Pay, PhonePe, Paytm, or universal UPI intent appear here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border/70 bg-surface-alt/70 text-muted uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-4">Order Ref</th>
                        <th className="py-3 px-4">Payment Ref</th>
                        <th className="py-3 px-4">Customer Details</th>
                        <th className="py-3 px-4">Method & App</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4 text-center">Payment Status</th>
                        <th className="py-3 px-4">UPI UTR / Txn ID</th>
                        <th className="py-3 px-4">Initiated Time</th>
                        <th className="py-3 px-4">Verification Source</th>
                        <th className="py-3 px-4 text-right">Reconciliation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50 font-medium">
                      {filteredPayments.map((p) => {
                        const isCodPayment = (p.paymentMethod || '').toUpperCase() === 'COD';
                        const needsReconciliation =
                          !isCodPayment &&
                          (p.paymentStatus === 'PAYMENT_REQUIRES_VERIFICATION' ||
                           p.paymentStatus === 'PAYMENT_PENDING');
                        const needsCodCollection =
                          isCodPayment && p.paymentStatus === 'PAYMENT_DUE_ON_DELIVERY';

                        return (
                          <tr key={p.paymentId || p.transactionReference} className="hover:bg-surface-alt/50 transition-colors">
                            <td className="py-3 px-4 font-mono font-bold text-text">
                              {p.orderId}
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-primary select-all">
                              {p.transactionReference}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-text">{p.customerName || 'Customer'}</p>
                              <p className="text-[10px] text-muted">{p.customerEmail || '—'}</p>
                              {!isCodPayment && p.payerUpiId && (
                                <p className="text-[10px] font-mono text-muted">VPA: {p.payerUpiId}</p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-text">
                              {isCodPayment ? (
                                <div className="flex items-center gap-1.5 font-semibold">
                                  <Truck size={13} className="text-blue-600" />
                                  <span>Cash on Delivery</span>
                                </div>
                              ) : (
                                <>
                                  <div className="flex items-center gap-1.5 font-semibold">
                                    <Smartphone size={13} className="text-primary" />
                                    <span>{p.upiApplication || 'UPI Intent'}</span>
                                  </div>
                                  <span className="text-[10px] text-muted block">{p.paymentMethod || 'UPI'}</span>
                                </>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-text">
                              {formatCurrency(p.amount || 0)}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <PaymentStatusBadge status={p.paymentStatus} />
                              {p.failureReason && (
                                <p className="text-[9px] text-red-600 font-semibold mt-0.5 line-clamp-1 max-w-[150px] mx-auto" title={p.failureReason}>
                                  {p.failureReason}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono text-text">
                              {p.upiTransactionId ? (
                                <span className="font-bold text-emerald-800 select-all">{p.upiTransactionId}</span>
                              ) : (
                                <span className="text-muted italic text-[11px]">—</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-muted whitespace-nowrap">
                              {p.initiatedAt ? formatDateTime(p.initiatedAt) : 'Recently'}
                            </td>
                            <td className="py-3 px-4 text-[11px]">
                              {p.verificationSource ? (
                                <span className="font-semibold text-primary">{p.verificationSource}</span>
                              ) : p.verifiedAt ? (
                                <span className="text-emerald-700 font-medium">Verified</span>
                              ) : (
                                <span className="text-amber-700 font-medium">Pending Review</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {isCodPayment ? (
                                  needsCodCollection ? (
                                    <button
                                      type="button"
                                      onClick={() => handleCollectCod(p)}
                                      disabled={isReconciling}
                                      className="btn btn-primary text-[11px] py-1 px-2.5 font-semibold flex items-center gap-1 shadow-xs"
                                      title="Record Cash on Delivery payment collection"
                                    >
                                      <CheckCircle2 size={13} />
                                      <span>Collect COD</span>
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-emerald-700 font-semibold px-2">Collected</span>
                                  )
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openReconcileModal(p)}
                                    className={`btn text-[11px] py-1 px-2.5 font-semibold flex items-center gap-1 ${
                                      needsReconciliation
                                        ? 'btn-primary shadow-xs'
                                        : 'btn-secondary'
                                    }`}
                                    title="Reconcile transaction status and UTR"
                                  >
                                    <ShieldCheck size={13} />
                                    <span>Reconcile</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleViewReceipt(p.orderId)}
                                  disabled={loadingReceiptId === p.orderId}
                                  className="btn btn-secondary text-[11px] py-1 px-2 flex items-center gap-1 text-primary border-primary/30"
                                  title="View Digital Receipt / Acknowledgement"
                                >
                                  <Receipt size={13} />
                                  <span>Receipt</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 3: INVENTORY MANAGEMENT */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'inventory' && (
          <div className="space-y-4">
            {/* Inventory Controls */}
            <div className="card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-border/80">
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-text cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={lowStockOnly}
                    onChange={(e) => setLowStockOnly(e.target.checked)}
                    className="rounded text-primary focus:ring-primary w-4 h-4"
                  />
                  <span>Show Low-Stock Items Only (≤ 50)</span>
                </label>
                <span className="text-xs text-muted">|</span>
                <span className="text-xs text-muted">
                  Showing <b>{filteredInventory.length}</b> of <b>{inventory.length}</b> catalogue medicines
                </span>
              </div>

              {/* Search Box */}
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  type="text"
                  value={inventorySearchQuery}
                  onChange={(e) => setInventorySearchQuery(e.target.value)}
                  placeholder="Search catalogue by name or form…"
                  className="input pl-9 text-xs py-1.5 w-64"
                />
              </div>
            </div>

            {/* Inventory Table */}
            <div className="card p-0 overflow-hidden border border-border/80 shadow-sm">
              {inventoryLoading ? (
                <div className="py-16 text-center">
                  <RefreshCw size={28} className="animate-spin text-primary mx-auto mb-2" />
                  <p className="text-xs text-muted">Loading inventory from MySQL…</p>
                </div>
              ) : filteredInventory.length === 0 ? (
                <div className="py-16 text-center">
                  <Package size={40} className="mx-auto text-muted/40 mb-3" />
                  <h3 className="text-sm font-bold text-text">No medicines match current inventory filter</h3>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border/70 bg-surface-alt/70 text-muted uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-4">Medicine Name</th>
                        <th className="py-3 px-4">Dosage Form</th>
                        <th className="py-3 px-4 text-right">Unit Price</th>
                        <th className="py-3 px-4 text-center">Reorder Threshold</th>
                        <th className="py-3 px-4 text-center">Current Stock</th>
                        <th className="py-3 px-4 text-center">Stock Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50 font-medium">
                      {filteredInventory.map((item) => {
                        const stock = item.stock || 0;
                        const threshold = item.reorderThreshold || 50;
                        const isLow = stock <= threshold;

                        return (
                          <tr key={item.id} className="hover:bg-surface-alt/50 transition-colors">
                            <td className="py-3 px-4">
                              <p className="font-bold text-text">{item.name}</p>
                              <span className="text-[10px] font-mono text-muted">ID: {item.id}</span>
                            </td>
                            <td className="py-3 px-4 text-muted">
                              {item.dosageForm || 'Tablets / Oral'}
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-text">
                              {formatCurrency(item.price || 45.0)}
                            </td>
                            <td className="py-3 px-4 text-center text-muted font-mono">
                              {threshold} units
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-bold text-sm">
                              <span className={isLow ? 'text-rose-600 font-extrabold' : 'text-text'}>
                                {stock}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center">
                              {isLow ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                                  <AlertTriangle size={12} />
                                  Low Stock
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                  <CheckCircle2 size={12} />
                                  Optimal
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                onClick={() => {
                                  setEditingMedicine(item);
                                  setNewStockValue(String(stock));
                                }}
                                className="btn btn-secondary text-[11px] py-1 px-3 font-semibold text-primary hover:bg-primary-light"
                              >
                                Edit Stock
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* MODAL: ORDER DETAILS */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {selectedOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
            <div className="bg-surface rounded-2xl max-w-2xl w-full border border-border shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
              {/* Modal Header */}
              <div className="flex items-center justify-between p-5 border-b border-border bg-surface-alt">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-text">Order Breakdown</h3>
                    <span className="font-mono text-xs font-bold text-primary">#{selectedOrder.id}</span>
                  </div>
                  <p className="text-xs text-muted mt-0.5">
                    Placed at {selectedOrder.createdAt ? formatDateTime(selectedOrder.createdAt) : 'Recently'}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedOrder(null)}
                  className="p-1.5 rounded-lg text-muted hover:text-text hover:bg-surface transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-6 overflow-y-auto">
                {/* Customer & Delivery Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-surface-alt/70 border border-border/60 text-xs">
                  <div>
                    <span className="text-muted block text-[11px] uppercase font-semibold">Customer Information</span>
                    <p className="font-bold text-text mt-1 text-sm">{selectedOrder.customerName || 'Customer'}</p>
                    <p className="text-muted">{selectedOrder.customerEmail || '—'}</p>
                    <p className="text-muted text-[11px] mt-1 font-mono">User ID: {selectedOrder.userId}</p>
                  </div>
                  <div>
                    <span className="text-muted block text-[11px] uppercase font-semibold">Delivery Address</span>
                    <p className="font-semibold text-text mt-1">
                      {typeof selectedOrder.address === 'object' && selectedOrder.address !== null
                        ? `${selectedOrder.address.street || ''}${selectedOrder.address.area ? `, ${selectedOrder.address.area}` : ''}`
                        : (selectedOrder.address || '—')}
                    </p>
                    <p className="text-muted">
                      {typeof selectedOrder.address === 'object' && selectedOrder.address !== null
                        ? `Chennai - ${selectedOrder.address.pincode || selectedOrder.pincode || ''}`
                        : `${selectedOrder.city || 'Chennai'}, ${selectedOrder.pincode || ''}`}
                    </p>
                    <p className="text-primary font-semibold mt-1">Payment: {selectedOrder.paymentMethod || 'COD'}</p>
                  </div>
                </div>

                {/* Items List */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted mb-2">Prescribed Items in Order</h4>
                  <div className="border border-border/80 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-border bg-surface-alt text-muted text-[11px]">
                          <th className="py-2.5 px-3">Medicine & Strength</th>
                          <th className="py-2.5 px-3">Provider</th>
                          <th className="py-2.5 px-3 text-center">Packs</th>
                          <th className="py-2.5 px-3 text-right">Unit Price</th>
                          <th className="py-2.5 px-3 text-right">Line Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {selectedOrder.items && selectedOrder.items.length > 0 ? (
                          selectedOrder.items.map((item, i) => (
                            <tr key={i} className="hover:bg-surface-alt/30">
                              <td className="py-2.5 px-3">
                                <p className="font-semibold text-text">{item.medicineName || item.name}</p>
                                <span className="text-[10px] text-muted">{item.strength || 'Standard'}</span>
                              </td>
                              <td className="py-2.5 px-3 text-muted">
                                <span className="badge-surface text-[10px] py-0.5 px-2">
                                  {item.provider || 'Tata 1mg'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono font-bold">
                                {item.quantity || 1}
                              </td>
                              <td className="py-2.5 px-3 text-right font-medium text-text">
                                {formatCurrency(item.price || 0)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-primary">
                                {formatCurrency((item.price || 0) * (item.quantity || 1))}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={5} className="py-4 text-center text-muted">
                              No items recorded for this order.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Summary Row */}
                <div className="flex justify-between items-center p-3 rounded-xl bg-surface-alt border border-border text-xs font-semibold">
                  <span className="text-muted">Total Payable to MediLoop</span>
                  <span className="text-base font-extrabold text-primary">
                    {formatCurrency(selectedOrder.totalAmount || 0)}
                  </span>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-4 border-t border-border bg-surface-alt flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted">Current status:</span>
                  <StatusBadge status={selectedOrder.status} />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleViewReceipt(selectedOrder.id)}
                    className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
                  >
                    <Receipt size={14} />
                    <span>Receipt / Acknowledgement</span>
                  </button>
                  <button
                    onClick={() => setSelectedOrder(null)}
                    className="btn btn-secondary text-xs py-1.5 px-4 font-semibold"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* MODAL: RECONCILE PAYMENT (Requirement 8) */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {selectedPaymentForReconcile && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
            <div className="bg-surface rounded-2xl max-w-lg w-full border border-border shadow-2xl overflow-hidden flex flex-col bg-white">
              <div className="flex items-center justify-between p-5 border-b border-border bg-surface-alt">
                <div>
                  <h3 className="text-base font-bold text-text">Reconcile UPI Payment</h3>
                  <p className="text-xs font-mono text-primary font-bold mt-0.5">
                    {selectedPaymentForReconcile.transactionReference}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedPaymentForReconcile(null)}
                  className="p-1.5 rounded-lg text-muted hover:text-text hover:bg-surface transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleConfirmReconcile} className="p-6 space-y-4">
                <div className="p-3 bg-surface-alt rounded-xl border border-border text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-muted">Associated Order:</span>
                    <span className="font-mono font-bold text-text">{selectedPaymentForReconcile.orderId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Customer:</span>
                    <span className="font-semibold text-text">{selectedPaymentForReconcile.customerName || 'Customer'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Payable Amount:</span>
                    <span className="font-bold text-primary">{formatCurrency(selectedPaymentForReconcile.amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">UPI Application:</span>
                    <span className="font-medium text-text">{selectedPaymentForReconcile.upiApplication || 'UPI App'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Current Status:</span>
                    <PaymentStatusBadge status={selectedPaymentForReconcile.paymentStatus} />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-text">
                    Reconciled Status *
                  </label>
                  <select
                    value={reconcileForm.newStatus}
                    onChange={(e) => setReconcileForm({ ...reconcileForm, newStatus: e.target.value })}
                    className="input w-full text-xs font-semibold"
                    required
                  >
                    <option value="PAYMENT_SUCCESS">PAYMENT_SUCCESS — Credit Verified (Confirms Order)</option>
                    <option value="PAYMENT_FAILED">PAYMENT_FAILED — Payment Failed / Rejected</option>
                    <option value="PAYMENT_CANCELLED">PAYMENT_CANCELLED — Payment Cancelled by Customer</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-text">
                    Bank UTR / UPI Transaction ID
                  </label>
                  <input
                    type="text"
                    value={reconcileForm.upiTransactionId}
                    onChange={(e) => setReconcileForm({ ...reconcileForm, upiTransactionId: e.target.value })}
                    placeholder="e.g. 421100987654 (12-digit bank reference)"
                    className="input w-full text-xs font-mono"
                  />
                  <span className="text-[10px] text-muted block">
                    Verified bank reference number from corporate credit statement.
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-text">
                    Audit Log Reason / Verification Notes *
                  </label>
                  <textarea
                    rows={2}
                    value={reconcileForm.reason}
                    onChange={(e) => setReconcileForm({ ...reconcileForm, reason: e.target.value })}
                    placeholder="e.g. Verified credit of INR 194.00 in HDFC Current Account on 13-Nov-2026 statement."
                    className="input w-full text-xs"
                    required
                  />
                  <span className="text-[10px] text-muted block">
                    Recorded in permanent audit trail with admin name and timestamp.
                  </span>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setSelectedPaymentForReconcile(null)}
                    className="btn btn-secondary text-xs py-2 px-4"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isReconciling}
                    className="btn btn-primary text-xs py-2 px-4 font-semibold flex items-center gap-1.5"
                  >
                    {isReconciling ? (
                      <>
                        <RefreshCw size={14} className="animate-spin" />
                        <span>Reconciling…</span>
                      </>
                    ) : (
                      <span>Save Reconciliation</span>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* MODAL: EDIT STOCK */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {editingMedicine && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
            <div className="bg-surface rounded-2xl max-w-sm w-full border border-border shadow-2xl overflow-hidden bg-white">
              <div className="flex items-center justify-between p-4 border-b border-border bg-surface-alt">
                <h3 className="font-bold text-sm text-text">Adjust Stock Quantity</h3>
                <button
                  onClick={() => setEditingMedicine(null)}
                  className="p-1 rounded-lg text-muted hover:text-text hover:bg-surface transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleSaveStock} className="p-5 space-y-4">
                <div>
                  <p className="text-xs font-bold text-text">{editingMedicine.name}</p>
                  <p className="text-[11px] text-muted">{editingMedicine.dosageForm || 'Oral'}</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text mb-1">
                    Units on Hand (Stock)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={newStockValue}
                    onChange={(e) => setNewStockValue(e.target.value)}
                    required
                    className="input w-full font-mono text-base font-bold"
                  />
                  <span className="text-[11px] text-muted mt-1 block">
                    Reorder threshold is {editingMedicine.reorderThreshold || 50} units.
                  </span>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setNewStockValue((prev) => String((parseInt(prev, 10) || 0) + 50))
                    }
                    className="btn btn-secondary text-xs py-1 px-2.5 flex-1"
                  >
                    +50 Units
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNewStockValue((prev) => String((parseInt(prev, 10) || 0) + 100))
                    }
                    className="btn btn-secondary text-xs py-1 px-2.5 flex-1"
                  >
                    +100 Units
                  </button>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setEditingMedicine(null)}
                    className="btn btn-secondary text-xs py-2 px-4"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={stockUpdating}
                    className="btn btn-primary text-xs py-2 px-4 font-semibold"
                  >
                    {stockUpdating ? 'Saving to MySQL…' : 'Save Stock'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Digital UPI Payment Receipt & Acknowledgement Modal */}
        {showReceiptModal && receiptData && (
          <PaymentReceiptModal
            receipt={receiptData}
            onClose={() => setShowReceiptModal(false)}
          />
        )}
      </div>
    </AppShell>
  );
}
