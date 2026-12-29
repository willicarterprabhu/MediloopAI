import { useEffect, useState } from 'react';
import AppShell from '../../components/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getAdminAuditLog } from '../../api/index';
import { formatDateTime } from '../../utils/formatters';
import {
  Shield,
  Search,
  Filter,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  User,
  Key,
  ShoppingBag,
  Package,
  Layers,
  Activity,
  AlertTriangle,
} from 'lucide-react';

export default function AdminAuditLogPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  async function loadAuditLog() {
    setLoading(true);
    try {
      const data = await getAdminAuditLog({
        role: roleFilter !== 'ALL' ? roleFilter : '',
        action: actionFilter !== 'ALL' ? actionFilter : '',
        search: searchQuery,
      });
      setLogs(data);
    } catch (err) {
      addToast(err.message || 'Failed to retrieve system audit logs.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAuditLog();
  }, [roleFilter, actionFilter]);

  async function handleSearch(e) {
    e.preventDefault();
    await loadAuditLog();
  }

  // Filter client-side for outcome if set
  const filteredLogs = logs.filter((log) => {
    if (outcomeFilter !== 'ALL' && log.outcome !== outcomeFilter) {
      return false;
    }
    return true;
  });

  function getActionBadge(action) {
    const act = (action || '').toUpperCase();
    if (act.includes('LOGIN_SUCCESS')) {
      return <span className="badge bg-emerald-100 text-emerald-800 font-mono text-[10px]">LOGIN_SUCCESS</span>;
    }
    if (act.includes('LOGIN_FAILED')) {
      return <span className="badge bg-rose-100 text-rose-800 font-mono text-[10px]">LOGIN_FAILED</span>;
    }
    if (act.includes('REGISTERED')) {
      return <span className="badge bg-blue-100 text-blue-800 font-mono text-[10px]">REGISTERED</span>;
    }
    if (act.includes('ORDER')) {
      return <span className="badge bg-primary/10 text-primary font-mono text-[10px]">{action}</span>;
    }
    if (act.includes('STOCK') || act.includes('MEDICINE')) {
      return <span className="badge bg-amber-100 text-amber-800 font-mono text-[10px]">{action}</span>;
    }
    if (act.includes('STATUS')) {
      return <span className="badge bg-purple-100 text-purple-800 font-mono text-[10px]">{action}</span>;
    }
    return <span className="badge badge-neutral font-mono text-[10px]">{action}</span>;
  }

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto pb-16 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-border/80 pb-5">
          <div>
            <h1 className="page-title mt-1 mb-0.5 text-2xl md:text-3xl font-extrabold tracking-tight">
              System Audit log
            </h1>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="card p-4 space-y-4 border border-border/80 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Role Filter Buttons */}
            <div className="flex items-center gap-2">
              {['ALL', 'ADMIN', 'CUSTOMER', 'ANONYMOUS'].map((role) => (
                <button
                  key={role}
                  onClick={() => setRoleFilter(role)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${roleFilter === role
                    ? 'bg-primary text-black font-semibold shadow-sm'
                    : 'bg-surface-alt text-muted hover:text-text'
                    }`}
                >
                  {role}
                </button>
              ))}
            </div>

            {/* Action Dropdown & Search Form */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Action Category */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted font-medium">Action:</span>
                <select
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  className="input py-1 text-xs"
                >
                  <option value="ALL">All Actions</option>
                  <option value="LOGIN_SUCCESS">Login Success</option>
                  <option value="LOGIN_FAILED">Login Failed</option>
                  <option value="LOGOUT">Logout</option>
                  <option value="CUSTOMER_REGISTERED">Registration</option>
                  <option value="ORDER_PLACED">Order Placed</option>
                  <option value="ORDER_STATUS_CHANGED">Order Status Changed</option>
                  <option value="STOCK_UPDATED">Stock Updated</option>
                  <option value="USER_STATUS_CHANGED">User Status Changed</option>
                </select>
              </div>

              {/* Search Box */}
              <form onSubmit={handleSearch} className="flex items-center gap-1.5">
                <div className="relative">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search logs…"
                    className="input pl-8 text-xs py-1 w-44"
                  />
                </div>
                <button type="submit" className="btn btn-secondary text-xs py-1 px-2.5">
                  Filter
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Audit Log Table */}
        <div className="card p-0 overflow-hidden border border-border/80 shadow-sm">
          {loading ? (
            <div className="py-16 text-center">
              <RefreshCw size={28} className="animate-spin text-primary mx-auto mb-2" />
              <p className="text-xs text-muted">Retrieving audit log entries from MySQL…</p>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="py-16 text-center">
              <Shield size={40} className="mx-auto text-muted/40 mb-3" />
              <h3 className="text-sm font-bold text-text">No audit entries match filter</h3>
              <p className="text-xs text-muted mt-1">
                All authenticated operations and security events are logged here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border/70 bg-surface-alt/70 text-muted uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Event Times</th>
                    <th className="py-3 px-4">Members</th>
                    <th className="py-3 px-4">LOG in/out</th>
                    <th className="py-3 px-4">Record ID</th>
                    <th className="py-3 px-4 text-center">Outcome</th>
                    <th className="py-3 px-4">Outcome Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50 font-medium">
                  {filteredLogs.map((log) => {
                    const isSuccess = log.outcome === 'SUCCESS';

                    return (
                      <tr key={log.id} className="hover:bg-surface-alt/50 transition-colors">
                        <td className="py-3 px-4 text-muted whitespace-nowrap font-mono text-[11px]">
                          {log.timestamp ? formatDateTime(log.timestamp) : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-text">{log.actorName || log.actorId || 'System'}</p>
                          <span className="text-[10px] text-muted uppercase font-mono tracking-wider">
                            {log.actorRole}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {getActionBadge(log.action)}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-muted">
                          {log.affectedRecordId || '—'}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {isSuccess ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              <CheckCircle2 size={11} />
                              SUCCESS
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                              <XCircle size={11} />
                              FAILURE
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-muted text-xs max-w-md">
                          <p className="text-text font-normal">{log.details || '—'}</p>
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
    </AppShell>
  );
}
