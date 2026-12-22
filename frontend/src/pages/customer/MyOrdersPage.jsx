import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../../components/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  getOrderList,
  deleteOrderFromHistory,
  getPaymentReceipt,
  getPaymentStatus,
} from '../../api/index';
import PaymentReceiptModal from '../../components/PaymentReceiptModal';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import {
  Check,
  Clock,
  ShoppingBag,
  Truck,
  MapPin,
  CreditCard,
  AlertCircle,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  Receipt,
  Eye,
  X,
  Package,
  History,
  Trash2,
} from 'lucide-react';

const TRACKER_STEPS = [
  { key: 'PLACED', label: 'Placed' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'DISPATCHED', label: 'Dispatched' },
  { key: 'DELIVERED', label: 'Delivered' },
];

const COMPLETED_STATUSES = new Set(['DELIVERED', 'COMPLETED', 'CANCELLED']);

function getOrderTimestamp(order) {
  return order.createdAt || order.placedAt || null;
}

function getOrderStatusLabel(status) {
  const s = (status || '').toUpperCase();
  switch (s) {
    case 'PAYMENT_PENDING':
      return 'Payment Pending';
    case 'PLACED':
    case 'ORDERED':
      return 'Order Placed';
    case 'AWAITING_PHARMACIST_VERIFICATION':
    case 'PRESCRIPTION_VERIFICATION':
      return 'Awaiting Verification';
    case 'CONFIRMED':
      return 'Confirmed';
    case 'PREPARING':
      return 'Preparing';
    case 'DISPATCHED':
    case 'SHIPPED':
      return 'Dispatched';
    case 'OUT_FOR_DELIVERY':
      return 'Out for Delivery';
    case 'DELIVERED':
    case 'COMPLETED':
      return 'Delivered';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return status || 'Processing';
  }
}

function getOrderStatusBadgeClass(status) {
  const s = (status || '').toUpperCase();
  if (s === 'DELIVERED' || s === 'COMPLETED') {
    return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
  }
  if (s === 'CANCELLED') {
    return 'bg-rose-100 text-rose-800 border border-rose-200';
  }
  if (s === 'CONFIRMED' || s === 'DISPATCHED' || s === 'SHIPPED' || s === 'OUT_FOR_DELIVERY' || s === 'PREPARING') {
    return 'bg-blue-100 text-blue-800 border border-blue-200';
  }
  if (s === 'PAYMENT_PENDING') {
    return 'bg-amber-100 text-amber-800 border border-amber-200';
  }
  return 'bg-primary-light text-primary border border-primary/20';
}

function getPaymentLabel(order) {
  const isCod = (order.paymentMethod || '').toUpperCase() === 'COD';
  const ps = (order.paymentStatus || '').toUpperCase();

  if (isCod) {
    if (ps === 'PAYMENT_SUCCESS') {
      return { text: 'COD Payment Collected', className: 'bg-emerald-100 text-emerald-800 border border-emerald-200', short: 'Collected' };
    }
    return { text: 'Pay on Delivery', className: 'bg-blue-100 text-blue-800 border border-blue-200', short: 'Pay on Delivery' };
  }

  if (ps === 'PAYMENT_SUCCESS') {
    return { text: 'Payment Verified', className: 'bg-emerald-100 text-emerald-800 border border-emerald-200', short: 'Verified' };
  }
  if (ps === 'PAYMENT_REQUIRES_VERIFICATION') {
    return { text: 'Payment Verification Pending', className: 'bg-amber-100 text-amber-800 border border-amber-200', short: 'Verification Pending' };
  }
  if (ps === 'PAYMENT_FAILED') {
    return { text: 'Payment Failed', className: 'bg-rose-100 text-rose-800 border border-rose-200', short: 'Failed' };
  }
  if (ps === 'PAYMENT_CANCELLED') {
    return { text: 'Payment Cancelled', className: 'bg-neutral-100 text-neutral-700 border border-neutral-300', short: 'Cancelled' };
  }
  if ((order.status || '').toUpperCase() === 'PAYMENT_PENDING' || ps === 'PAYMENT_PENDING') {
    return { text: 'Payment Verification Pending', className: 'bg-amber-100 text-amber-800 border border-amber-200', short: 'Verification Pending' };
  }
  return { text: 'Payment Verified', className: 'bg-emerald-100 text-emerald-800 border border-emerald-200', short: 'Verified' };
}

function getStepIndex(status) {
  const s = (status || '').toUpperCase();
  switch (s) {
    case 'PLACED':
    case 'ORDERED':
    case 'PAYMENT_PENDING':
    case 'AWAITING_PHARMACIST_VERIFICATION':
    case 'PRESCRIPTION_VERIFICATION':
      return 0;
    case 'CONFIRMED':
    case 'PREPARING':
      return 1;
    case 'DISPATCHED':
    case 'SHIPPED':
    case 'OUT_FOR_DELIVERY':
      return 2;
    case 'DELIVERED':
    case 'COMPLETED':
      return 3;
    default:
      return 0;
  }
}

function getStatusDescription(order) {
  const s = (order.status || '').toUpperCase();
  const isCod = (order.paymentMethod || '').toUpperCase() === 'COD';
  if (s === 'PAYMENT_PENDING') {
    return 'Your order is saved and awaiting UPI payment verification before dispatch.';
  }
  if (s === 'PLACED' || s === 'ORDERED') {
    return isCod
      ? 'Order placed with Cash on Delivery. Your order will be processed after the required pharmacist verification.'
      : 'Order received and saved. Awaiting pharmacy verification.';
  }
  if (s === 'CONFIRMED' || s === 'PREPARING') {
    return `Order confirmed with ${order.selectedProvider || 'MediLoop Pharmacy'}. Your medicines are being prepared.`;
  }
  if (s === 'DISPATCHED' || s === 'SHIPPED' || s === 'OUT_FOR_DELIVERY') {
    return 'Your package has been dispatched and is on the way to your delivery address.';
  }
  if (s === 'DELIVERED' || s === 'COMPLETED') {
    return 'Delivered safely to your delivery address.';
  }
  if (s === 'CANCELLED') {
    return 'This order has been cancelled.';
  }
  return 'Order is being processed.';
}

export default function MyOrdersPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [receiptData, setReceiptData] = useState(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [loadingReceiptId, setLoadingReceiptId] = useState(null);
  const [checkingPaymentId, setCheckingPaymentId] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderToDelete, setOrderToDelete] = useState(null);
  const [isDeletingOrder, setIsDeletingOrder] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getOrderList();
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      const msg = err.message || 'Failed to load orders.';
      setError(msg);
      addToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    if (user?.id) {
      loadOrders();
    } else {
      setLoading(false);
    }
  }, [user?.id, loadOrders]);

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

  async function handleCheckPaymentStatus(orderId) {
    setCheckingPaymentId(orderId);
    try {
      const st = await getPaymentStatus(orderId);
      if (st.paymentStatus === 'PAYMENT_SUCCESS') {
        addToast('Payment has been verified! Order is confirmed.', 'success');
      } else {
        addToast(`Payment Status: ${(st.paymentStatus || '').replace(/_/g, ' ')}.`, 'info');
      }
      await loadOrders();
    } catch (err) {
      addToast(err.message || 'Could not fetch latest payment status.', 'error');
    } finally {
      setCheckingPaymentId(null);
    }
  }

  async function handleConfirmDeleteOrder() {
    if (!orderToDelete) return;
    setIsDeletingOrder(true);
    try {
      await deleteOrderFromHistory(orderToDelete.id);
      addToast(`Order ${orderToDelete.id} removed from your order history.`, 'success');
      setOrderToDelete(null);
      if (selectedOrder?.id === orderToDelete.id) {
        setSelectedOrder(null);
      }
      await loadOrders();
    } catch (err) {
      addToast(err.message || 'Failed to delete order from history.', 'error');
    } finally {
      setIsDeletingOrder(false);
    }
  }

  const activeOrders = orders.filter(
    (o) => !COMPLETED_STATUSES.has((o.status || '').toUpperCase())
  );
  const completedOrders = orders.filter((o) =>
    COMPLETED_STATUSES.has((o.status || '').toUpperCase())
  );

  function renderOrderCard(order) {
    const statusUpper = (order.status || '').toUpperCase();
    const isCod = (order.paymentMethod || '').toUpperCase() === 'COD';
    const isDelivered = statusUpper === 'DELIVERED' || statusUpper === 'COMPLETED';
    const isCancelled = statusUpper === 'CANCELLED';
    const isPaymentPending = !isCod && (statusUpper === 'PAYMENT_PENDING' || (order.paymentStatus || '').toUpperCase() === 'PAYMENT_PENDING' || (order.paymentStatus || '').toUpperCase() === 'PAYMENT_REQUIRES_VERIFICATION');
    const currentStepIdx = getStepIndex(order.status);
    const paymentInfo = getPaymentLabel(order);
    const timestamp = getOrderTimestamp(order);
    const orderTotal = order.totalAmount ?? order.total ?? 0;
    const isSettled = (order.paymentStatus || '').toUpperCase() === 'PAYMENT_SUCCESS';
    const isPaymentVerificationUnresolved =
      !isCod &&
      ((order.paymentStatus || '').toUpperCase() === 'PAYMENT_REQUIRES_VERIFICATION' ||
        ((order.paymentStatus || '').toUpperCase() === 'PAYMENT_PENDING' && !isCancelled));
    const canDeleteOrder = (isDelivered || isCancelled) && !isPaymentVerificationUnresolved;
    const deleteTooltip = canDeleteOrder
      ? 'Remove this order from your order history'
      : isPaymentVerificationUnresolved
        ? 'Orders with unresolved payment verification cannot be deleted.'
        : 'Active orders (Placed, Confirmed, Dispatched, Out for Delivery) cannot be deleted.';

    return (
      <div key={order.id} className="card p-5 sm:p-6 space-y-5 border border-border shadow-sm">
        {/* Card Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-bold text-text">
                {getOrderStatusLabel(order.status)}
              </h3>
              <span className={`badge text-[11px] py-0.5 px-2.5 font-semibold ${getOrderStatusBadgeClass(order.status)}`}>
                {getOrderStatusLabel(order.status)}
              </span>
            </div>
            <p className="text-xs text-muted mt-0.5">
              Order ID: <strong className="text-text font-mono">{order.id}</strong> • Placed on {formatDateTime(timestamp)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <span className={`badge text-xs py-1 px-2.5 flex items-center gap-1 font-semibold ${paymentInfo.className}`}>
              {isCod ? <Truck size={12} /> : isSettled ? <Check size={12} /> : <Clock size={12} />}
              {paymentInfo.text}
            </span>
            <span className="text-sm font-bold text-primary">
              {formatCurrency(orderTotal)}
            </span>
          </div>
        </div>

        {/* Status Banner */}
        <div
          className={`p-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-start gap-2.5 ${
            isCancelled
              ? 'bg-rose-50 text-rose-800 border border-rose-200'
              : isDelivered
              ? 'bg-success-bg text-success-text border border-emerald-200'
              : isPaymentPending
              ? 'bg-amber-50 text-amber-900 border border-amber-200'
              : 'bg-primary-light text-primary border border-primary/20'
          }`}
        >
          {isCancelled ? (
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
          ) : isDelivered ? (
            <Check size={18} className="shrink-0 mt-0.5" />
          ) : isPaymentPending ? (
            <Clock size={18} className="shrink-0 mt-0.5" />
          ) : (
            <Truck size={18} className="shrink-0 mt-0.5" />
          )}
          <p>{getStatusDescription(order)}</p>
        </div>

        {/* Tracker (Active & Delivered orders only) */}
        {!isCancelled && (
          <div className="py-2 px-2 sm:px-6">
            <div className="relative flex items-center justify-between">
              <div className="absolute top-1/2 left-0 right-0 -translate-y-1/2 h-1 bg-border -z-0" />
              <div
                className="absolute top-1/2 left-0 -translate-y-1/2 h-1 bg-primary transition-all duration-500 -z-0"
                style={{
                  width: `${(currentStepIdx / (TRACKER_STEPS.length - 1)) * 100}%`,
                }}
              />
              {TRACKER_STEPS.map((step, idx) => {
                const isCompleted = idx <= currentStepIdx;
                const isCurrent = idx === currentStepIdx;
                return (
                  <div key={step.key} className="flex flex-col items-center z-10">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-sm ${
                        isCompleted
                          ? 'bg-primary text-white ring-4 ring-white'
                          : 'bg-card border-2 border-border text-muted ring-4 ring-white'
                      }`}
                    >
                      {isCompleted ? <Check size={14} strokeWidth={3} /> : idx + 1}
                    </div>
                    <span
                      className={`text-[11px] font-semibold mt-2 text-center whitespace-nowrap ${
                        isCurrent ? 'text-primary' : isCompleted ? 'text-text' : 'text-muted'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Compact Summary Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border text-xs">
          <div className="space-y-2 bg-cream/40 p-4 rounded-xl border border-border">
            <h4 className="font-bold text-text uppercase tracking-wider text-[11px]">
              Ordered Items ({order.items?.length || 0})
            </h4>
            <div className="divide-y divide-border/60">
              {order.items?.map((item, i) => {
                const medName = item.medicineName || item.name;
                const qty = item.quantity || 1;
                const unitPrice = item.price || 0;
                const isWholeOrder = (item.priceBasis || '').toUpperCase() === 'WHOLE_ORDER';
                const linePrice = isWholeOrder ? unitPrice : unitPrice * qty;

                return (
                  <div key={i} className="py-1.5 flex justify-between items-center">
                    <div>
                      <span className="font-semibold text-text">{medName}</span>
                      {item.strength && <span className="text-muted"> • {item.strength}</span>}
                      <p className="text-[11px] text-muted">
                        Qty: {qty} {item.packSize ? `(${item.packSize})` : ''}
                      </p>
                    </div>
                    <span className="font-bold text-text">{formatCurrency(linePrice)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 bg-cream/40 p-4 rounded-xl border border-border">
            <div>
              <h4 className="font-bold text-text uppercase tracking-wider text-[11px] mb-1 flex items-center gap-1">
                <MapPin size={13} className="text-primary" /> Delivery Address
              </h4>
              <p className="font-medium text-text">{order.customerName || user?.name || 'Customer'}</p>
              <p className="text-muted leading-relaxed">
                {typeof order.address === 'object' && order.address !== null
                  ? `${order.address.street}${order.address.area ? `, ${order.address.area}` : ''}, Chennai - ${order.address.pincode}`
                  : `${order.address || 'Doorstep Delivery'}${order.city ? `, ${order.city}` : ''} - ${order.pincode || ''}`}
              </p>
            </div>
            <div className="border-t border-border/80 pt-2 flex justify-between">
              <span className="text-muted flex items-center gap-1">
                <CreditCard size={13} className="text-primary" /> Payment Method
              </span>
              <span className="font-semibold text-text">
                {isCod ? 'Cash on Delivery' : order.paymentMethod || 'UPI'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted flex items-center gap-1">
                <ShieldCheck size={13} className="text-primary" /> Payment Status
              </span>
              <span className="font-semibold text-text">{paymentInfo.short}</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedOrder(order)}
              className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
            >
              <Eye size={14} />
              <span>Order Details</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
            {isPaymentPending && (
              <button
                type="button"
                onClick={() => handleCheckPaymentStatus(order.id)}
                disabled={checkingPaymentId === order.id}
                className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1"
              >
                <RefreshCw size={13} className={checkingPaymentId === order.id ? 'animate-spin' : ''} />
                <span>Check Status</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleViewReceipt(order.id)}
              disabled={loadingReceiptId === order.id}
              className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1 text-primary border-primary/30 hover:bg-primary-light"
            >
              <Receipt size={14} />
              <span>{isSettled ? 'View Receipt' : 'View Acknowledgement'}</span>
            </button>

            <button
              type="button"
              onClick={() => canDeleteOrder && setOrderToDelete(order)}
              disabled={!canDeleteOrder}
              aria-label={`Delete order ${order.id}`}
              data-testid={`delete-order-${order.id}`}
              title={deleteTooltip}
              className={`btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5 transition-colors ${
                canDeleteOrder
                  ? 'text-rose-600 border-rose-200 hover:bg-rose-50'
                  : 'text-muted border-border bg-neutral-50 opacity-55 cursor-not-allowed'
              }`}
            >
              <Trash2 size={14} />
              <span>Delete</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto pb-12 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-4">
          <div>
            <h1 className="page-title mb-1">My Orders</h1>
            <p className="text-sm text-muted">
              Live order tracking and full order history synced directly from the database.
            </p>
          </div>

          <button
            onClick={loadOrders}
            disabled={loading}
            className="btn btn-secondary self-start sm:self-auto text-xs py-1.5 px-3 flex items-center gap-1.5"
            title="Refresh Orders"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="card text-center py-12 space-y-3">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm text-muted">Loading your orders from the database…</p>
          </div>
        )}

        {/* Error State (never masquerades as empty orders) */}
        {!loading && error && (
          <div className="card border border-rose-200 bg-rose-50/70 p-6 text-center space-y-3">
            <AlertCircle size={32} className="mx-auto text-rose-600" />
            <div>
              <h2 className="text-base font-bold text-rose-900">Unable to load your orders</h2>
              <p className="text-xs text-rose-700 mt-1">{error}</p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button onClick={loadOrders} className="btn btn-primary text-xs py-1.5 px-4">
                Retry
              </button>
              <Link to="/login" className="btn btn-secondary text-xs py-1.5 px-4">
                Sign In Again
              </Link>
            </div>
          </div>
        )}

        {/* Empty State (only when DB genuinely returned 0 orders) */}
        {!loading && !error && orders.length === 0 && (
          <div className="card text-center py-16 space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-primary-light text-primary flex items-center justify-center mx-auto">
              <ShoppingBag size={32} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-text">No Orders Yet</h2>
              <p className="text-sm text-muted mt-1 max-w-sm mx-auto">
                You haven&apos;t placed any medicine orders yet. Upload a prescription to get started.
              </p>
            </div>
            <div className="pt-2">
              <Link to="/customer/order" className="btn btn-primary inline-flex items-center gap-2">
                <span>Order Medicines</span>
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        )}

        {/* Orders Sections */}
        {!loading && !error && orders.length > 0 && (
          <div className="space-y-8">
            {/* A. Active / Live Orders */}
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <Package size={18} className="text-primary" />
                <h2 className="text-lg font-bold text-text">
                  Active / Live Orders ({activeOrders.length})
                </h2>
              </div>

              {activeOrders.length === 0 ? (
                <div className="card p-5 text-sm text-muted">
                  No active orders right now. Completed orders are listed below.
                </div>
              ) : (
                <div className="space-y-5">{activeOrders.map(renderOrderCard)}</div>
              )}
            </section>

            {/* B. Previous / Completed Orders */}
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <History size={18} className="text-primary" />
                <h2 className="text-lg font-bold text-text">
                  Previous / Completed Orders ({completedOrders.length})
                </h2>
              </div>

              {completedOrders.length === 0 ? (
                <div className="card p-5 text-sm text-muted">
                  No completed or cancelled orders yet.
                </div>
              ) : (
                <div className="space-y-5">{completedOrders.map(renderOrderCard)}</div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Order Details Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm overflow-y-auto">
          <div className="bg-card w-full max-w-lg rounded-2xl border border-border shadow-2xl overflow-hidden my-6">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-cream/70">
              <div>
                <h3 className="font-bold text-text text-base">Order Details</h3>
                <p className="text-[11px] text-muted font-mono">{selectedOrder.id}</p>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="p-1 rounded-lg text-muted hover:text-text hover:bg-neutral-100"
                aria-label="Close order details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3.5 bg-cream/50 rounded-xl border border-border">
                <div>
                  <span className="text-muted block">Order Date</span>
                  <span className="font-semibold text-text">
                    {formatDateTime(getOrderTimestamp(selectedOrder))}
                  </span>
                </div>
                <div>
                  <span className="text-muted block">Order Status</span>
                  <span className="font-semibold text-primary">
                    {getOrderStatusLabel(selectedOrder.status)}
                  </span>
                </div>
                <div>
                  <span className="text-muted block">Payment Method</span>
                  <span className="font-semibold text-text">
                    {(selectedOrder.paymentMethod || '').toUpperCase() === 'COD'
                      ? 'Cash on Delivery'
                      : selectedOrder.paymentMethod || 'UPI'}
                  </span>
                </div>
                <div>
                  <span className="text-muted block">Payment Status</span>
                  <span className="font-semibold text-text">
                    {getPaymentLabel(selectedOrder).text}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="font-bold text-text uppercase tracking-wider text-[11px]">
                  Medicines & Quantities
                </h4>
                <div className="divide-y divide-border/60 rounded-xl border border-border p-3 bg-white">
                  {selectedOrder.items?.map((item, idx) => {
                    const qty = item.quantity || 1;
                    const price = item.price || 0;
                    const isWhole = (item.priceBasis || '').toUpperCase() === 'WHOLE_ORDER';
                    const line = isWhole ? price : price * qty;
                    return (
                      <div key={idx} className="py-2 flex justify-between items-center">
                        <div>
                          <p className="font-semibold text-text">{item.medicineName || item.name}</p>
                          <p className="text-[11px] text-muted">
                            {item.strength || 'Standard'} • Qty: {qty}
                            {item.prescribedUnits ? ` (${item.prescribedUnits} units prescribed)` : ''}
                          </p>
                        </div>
                        <span className="font-bold text-text">{formatCurrency(line)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-between items-center text-sm font-bold border-t border-border pt-3">
                <span>Final Amount</span>
                <span className="text-primary">
                  {formatCurrency(selectedOrder.totalAmount ?? selectedOrder.total ?? 0)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-border bg-cream/70">
              <button
                type="button"
                onClick={() => handleViewReceipt(selectedOrder.id)}
                className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5 text-primary"
              >
                <Receipt size={14} />
                <span>
                  {(selectedOrder.paymentStatus || '').toUpperCase() === 'PAYMENT_SUCCESS'
                    ? 'Download Receipt'
                    : 'View Acknowledgement'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="btn btn-primary text-xs py-1.5 px-4"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showReceiptModal && receiptData && (
        <PaymentReceiptModal
          receipt={receiptData}
          onClose={() => setShowReceiptModal(false)}
        />
      )}

      {/* Individual Order Deletion Confirmation Dialog */}
      {orderToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-card w-full max-w-md rounded-2xl border border-border shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-cream/70">
              <div className="flex items-center gap-2 text-rose-700">
                <Trash2 size={18} />
                <h3 className="font-bold text-base">Remove Order</h3>
              </div>
              <button
                type="button"
                onClick={() => setOrderToDelete(null)}
                disabled={isDeletingOrder}
                className="p-1 rounded-lg text-muted hover:text-text hover:bg-neutral-100"
                aria-label="Close confirmation"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <p className="text-text font-medium">
                Are you sure you want to remove this order from your order history?
              </p>
              <p className="text-xs text-muted font-mono">
                Order ID: {orderToDelete.id}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-border bg-cream/70">
              <button
                type="button"
                onClick={() => setOrderToDelete(null)}
                disabled={isDeletingOrder}
                className="btn btn-secondary text-xs py-1.5 px-4"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteOrder}
                disabled={isDeletingOrder}
                className="btn bg-rose-600 hover:bg-rose-700 text-white text-xs py-1.5 px-4 font-semibold"
              >
                {isDeletingOrder ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
