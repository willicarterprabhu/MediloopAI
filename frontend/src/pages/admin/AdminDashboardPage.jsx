import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../../components/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  getAdminStats,
  advanceOrderStatus,
  getAdminReportsCsv,
} from '../../api/index';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import {
  Users,
  ShoppingBag,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileText,
  ArrowRight,
  RefreshCw,
  Download,
  Shield,
  Truck,
  Package,
  Activity,
  AlertCircle,
  Database,
  ArrowUpRight,
  CreditCard,
} from 'lucide-react';

function StatCard({ icon: Icon, label, value, subtext, color = 'primary' }) {
  const colorMap = {
    primary: {
      bg: 'bg-primary-light',
      icon: 'text-primary',
      badge: 'bg-primary/10 text-primary',
    },
    amber: {
      bg: 'bg-amber-950/60',
      icon: 'text-amber-400',
      badge: 'bg-amber-950/70 text-amber-300',
    },
    green: {
      bg: 'bg-emerald-950/60',
      icon: 'text-emerald-400',
      badge: 'bg-emerald-950/70 text-emerald-300',
    },
    blue: {
      bg: 'bg-blue-950/60',
      icon: 'text-blue-400',
      badge: 'bg-blue-950/70 text-blue-300',
    },
    rose: {
      bg: 'bg-rose-950/60',
      icon: 'text-rose-400',
      badge: 'bg-rose-950/70 text-rose-300',
    },
  };

  const c = colorMap[color] || colorMap.primary;

  return (
    <div className="card border border-border/80 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</span>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${c.bg}`}>
          <Icon size={20} className={c.icon} />
        </div>
      </div>
      <div className="flex items-baseline justify-between">
        <p className="text-3xl font-extrabold text-text tracking-tight">{value ?? '0'}</p>
        {subtext && <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${c.badge}`}>{subtext}</span>}
      </div>
    </div>
  );
}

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
    case 'CANCELLED':
      return <span className="badge bg-rose-100 text-rose-800">Cancelled</span>;
    default:
      return <span className="badge badge-neutral">{status}</span>;
  }
}

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  async function loadDashboard() {
    try {
      setError(null);
      const data = await getAdminStats();
      setStats(data);
    } catch (err) {
      setError(err.message || 'Failed to load administrator statistics.');
      addToast(err.message || 'Error connecting to database', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function handleRefresh() {
    setRefreshing(true);
    await loadDashboard();
  }

  async function handleAdvanceOrder(orderId, currentStatus) {
    let nextStatus = 'CONFIRMED';
    if (currentStatus === 'PLACED') nextStatus = 'CONFIRMED';
    else if (currentStatus === 'CONFIRMED') nextStatus = 'DISPATCHED';
    else if (currentStatus === 'DISPATCHED') nextStatus = 'DELIVERED';
    else return;

    setActionLoadingId(orderId);
    try {
      await advanceOrderStatus(orderId, nextStatus);
      addToast(`Order ${orderId} transitioned to ${nextStatus}`, 'success');
      await loadDashboard();
    } catch (err) {
      addToast(err.message || 'Failed to advance order status', 'error');
    } finally {
      setActionLoadingId(null);
    }
  }

  function handleExportCsv() {
    try {
      const csvContent = getAdminReportsCsv();
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `mediloop_admin_report_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      addToast('Administrator report downloaded as CSV.', 'success');
    } catch (err) {
      addToast('Failed to export CSV report.', 'error');
    }
  }

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto pb-12 space-y-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-border/80 pb-5">
          <div>
            <h1 className="page-title mt-1 mb-0.5 text-2xl md:text-3xl font-extrabold tracking-tight">
              Executive Administrator
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleExportCsv}
              className="btn btn-secondary text-xs py-2 px-3.5 flex items-center gap-2 font-medium"
              title="Export system analytics to CSV"
            >
              <Download size={15} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="card py-16 flex flex-col items-center justify-center text-center">
            <RefreshCw size={32} className="animate-spin text-primary mb-3" />
            <p className="text-sm font-medium text-text">Querying MySQL database…</p>
            <p className="text-xs text-muted mt-1">Aggregating live customer counts, orders, and inventory status.</p>
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div className="card border-l-4 border-rose-500 bg-rose-50/50 p-6">
            <div className="flex items-start gap-3">
              <AlertCircle size={22} className="text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-rose-900">Unable to load dashboard data</h3>
                <p className="text-xs text-rose-700 mt-1">{error}</p>
                <button
                  onClick={loadDashboard}
                  className="btn btn-secondary text-xs mt-3 py-1.5 px-3"
                >
                  Retry Connection
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Content View */}
        {!loading && !error && stats && (
          <>
            {/* UPI Reconciliation Notice Banner */}
            {stats.pendingPaymentVerifications > 0 && (
              <div className="card bg-amber-950/50 border-l-4 border-amber-500 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                    <CreditCard size={20} className="text-amber-700" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-amber-900">
                      {stats.pendingPaymentVerifications} UPI Payment{stats.pendingPaymentVerifications > 1 ? 's' : ''} Awaiting Reconciliation
                    </p>
                    <p className="text-xs text-amber-700">
                      Direct UPI prototype requires administrative reconciliation against bank transaction evidence before confirming orders.
                    </p>
                  </div>
                </div>
                <Link
                  to="/admin/orders-inventory?tab=payments"
                  className="btn btn-primary text-xs py-2 px-3.5 shrink-0 flex items-center gap-1.5 shadow-sm"
                >
                  <span>Review & Reconcile</span>
                  <ArrowRight size={14} />
                </Link>
              </div>
            )}

            {/* Primary Metrics Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <StatCard
                icon={Users}
                label="Registered Customers"
                value={stats.totalUsers}
                color="blue"
              />
              <StatCard
                icon={ShoppingBag}
                label="Total Orders Placed"
                value={stats.totalOrders}
                color="primary"
              />
              <StatCard
                icon={Clock}
                label="Awaiting Processing"
                value={stats.ordersAwaitingProcessing}
                color={stats.ordersAwaitingProcessing > 0 ? 'amber' : 'green'}
              />
              <StatCard
                icon={CreditCard}
                label="UPI Pending Verification"
                value={stats.pendingPaymentVerifications || 0}
                subtext={stats.pendingPaymentVerifications > 0 ? 'Reconciliation needed' : 'All clear'}
                color={stats.pendingPaymentVerifications > 0 ? 'amber' : 'green'}
              />
              <StatCard
                icon={AlertTriangle}
                label="Low-Stock Medicines"
                value={stats.lowStockMedicines}
                color={stats.lowStockMedicines > 0 ? 'rose' : 'green'}
              />
            </div>

            {/* Workflow Pipeline & Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Order Status Distribution */}
              <div className="card border border-border/80 shadow-sm lg:col-span-2">
                <div className="flex items-center justify-between pb-4 border-b border-border/70 mb-4">
                  <div className="flex items-center gap-2">
                    <Package size={18} className="text-primary" />
                    <h2 className="text-base font-bold text-text">Fulfillment & Delivery Pipeline</h2>
                  </div>
                  <Link
                    to="/admin/orders-inventory"
                    className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                  >
                    View All Orders
                    <ArrowRight size={14} />
                  </Link>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-700/50">
                    <p className="text-xs font-semibold text-amber-800">Pending</p>
                    <p className="text-2xl font-black text-amber-900 mt-1">{stats.ordersAwaitingProcessing}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200/50">
                    <p className="text-xs font-semibold text-indigo-800">Confirmed</p>
                    <p className="text-2xl font-black text-indigo-900 mt-1">{stats.confirmedOrders || 0}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-blue-950/40 border border-blue-700/50">
                    <p className="text-xs font-semibold text-blue-800">Dispatched</p>
                    <p className="text-2xl font-black text-blue-900 mt-1">{stats.dispatchedOrders || 0}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-700/50">
                    <p className="text-xs font-semibold text-emerald-800">Delivered</p>
                    <p className="text-2xl font-black text-emerald-900 mt-1">{stats.deliveredOrders || 0}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0D0B06] border border-border">
                    <p className="text-xs font-semibold text-gray-700">Cancelled</p>
                    <p className="text-2xl font-black text-gray-900 mt-1">{stats.cancelledOrders || 0}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Orders Table */}
            <div className="card border border-border/80 shadow-sm">
              <div className="flex items-center justify-between pb-4 border-b border-border/70 mb-4">
                <div>
                  <h2 className="text-base font-bold text-text flex items-center gap-2">
                    <ShoppingBag size={18} className="text-primary" />
                    Recent Customer Orders
                  </h2>
                </div>
                <Link
                  to="/admin/orders-inventory"
                  className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                >
                  View All
                  <ArrowRight size={14} />
                </Link>
              </div>

              {!stats.recentOrders || stats.recentOrders.length === 0 ? (
                <div className="text-center py-10">
                  <Package size={36} className="mx-auto text-muted/50 mb-2" />
                  <p className="text-sm font-medium text-text">No orders placed yet</p>
                  <p className="text-xs text-muted">New customer orders will immediately appear here from MySQL.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border/60 text-muted uppercase tracking-wider text-[11px]">
                        <th className="py-2.5 px-3">Order ID</th>
                        <th className="py-2.5 px-3">Customer</th>
                        <th className="py-2.5 px-3">Placed At</th>
                        <th className="py-2.5 px-3">Fulfillment Partner</th>
                        <th className="py-2.5 px-3 text-right">Total Amount</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50 font-medium">
                      {stats.recentOrders.map((ord) => {
                        const isPlaced = ord.status === 'PLACED';
                        const isConfirmed = ord.status === 'CONFIRMED';
                        const isDispatched = ord.status === 'DISPATCHED';
                        const canAdvance = isPlaced || isConfirmed || isDispatched;

                        return (
                          <tr key={ord.id} className="hover:bg-surface-alt/60 transition-colors">
                            <td className="py-3 px-3 font-mono font-bold text-primary">{ord.id}</td>
                            <td className="py-3 px-3">
                              <p className="font-semibold text-text">{ord.customerName || 'Customer'}</p>
                            </td>
                            <td className="py-3 px-3 text-muted">
                              {ord.createdAt ? formatDateTime(ord.createdAt) : 'Just now'}
                            </td>
                            <td className="py-3 px-3">
                              <span className="font-semibold text-text">{ord.selectedProvider || 'Tata 1mg'}</span>
                            </td>
                            <td className="py-3 px-3 text-right font-bold text-text">
                              {formatCurrency(ord.totalAmount || 0)}
                            </td>
                            <td className="py-3 px-3 text-center">
                              <StatusBadge status={ord.status} />
                            </td>
                            <td className="py-3 px-3 text-right">
                              {canAdvance && (
                                <button
                                  onClick={() => handleAdvanceOrder(ord.id, ord.status)}
                                  disabled={actionLoadingId === ord.id}
                                  className="btn btn-secondary text-[11px] py-1 px-2.5 font-semibold text-primary hover:bg-primary-light"
                                >
                                  {actionLoadingId === ord.id ? (
                                    'Updating…'
                                  ) : isPlaced ? (
                                    'Confirm →'
                                  ) : isConfirmed ? (
                                    'Dispatch →'
                                  ) : (
                                    'Deliver →'
                                  )}
                                </button>
                              )}
                              {!canAdvance && (
                                <span className="text-[11px] text-muted font-normal">Completed</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Recent Audit Trail Feed */}
            <div className="card border border-border/80 shadow-sm">
              <div className="flex items-center justify-between pb-4 border-b border-border/70 mb-4">
                <div>
                  <h2 className="text-base font-bold text-text flex items-center gap-2">
                    <Activity size={18} className="text-primary" />
                    Recent System Audit
                  </h2>
                </div>
                <Link
                  to="/admin/audit-log"
                  className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                >
                  Full Audit Log
                  <ArrowRight size={14} />
                </Link>
              </div>

              {!stats.recentAuditLogs || stats.recentAuditLogs.length === 0 ? (
                <div className="text-center py-8">
                  <Shield size={32} className="mx-auto text-muted/50 mb-2" />
                  <p className="text-sm font-medium text-text">No audit events recorded yet</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border/60 text-muted uppercase tracking-wider text-[11px]">
                        <th className="py-2.5 px-3">Timestamp</th>
                        <th className="py-2.5 px-3">Actor</th>
                        <th className="py-2.5 px-3">Action</th>
                        <th className="py-2.5 px-3">Target ID</th>
                        <th className="py-2.5 px-3">Outcome</th>
                        <th className="py-2.5 px-3">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50 font-medium">
                      {stats.recentAuditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-surface-alt/60 transition-colors">
                          <td className="py-2.5 px-3 text-muted font-mono text-[11px]">
                            {log.timestamp ? formatDateTime(log.timestamp) : '—'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-text">{log.actorName || log.actorId}</span>
                            <span className="text-[10px] text-muted ml-1.5 uppercase font-mono">({log.actorRole})</span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-mono text-[11px] font-bold text-primary">{log.action}</span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-muted text-[11px]">
                            {log.affectedRecordId || '—'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${log.outcome === 'SUCCESS'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                                }`}
                            >
                              {log.outcome}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-muted text-[11px] max-w-xs truncate">
                            {log.details || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
