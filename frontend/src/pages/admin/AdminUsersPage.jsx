import { useEffect, useState } from 'react';
import AppShell from '../../components/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getAdminUsers, updateUserStatus } from '../../api/index';
import { formatDateTime } from '../../utils/formatters';
import {
  Users,
  Search,
  Filter,
  RefreshCw,
  UserCheck,
  UserX,
  Clock,
  ShoppingBag,
  Mail,
  Phone,
  Shield,
  Calendar,
  AlertCircle,
} from 'lucide-react';

export default function AdminUsersPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [actionLoadingId, setActionLoadingId] = useState(null);

  async function loadUsers() {
    setLoading(true);
    try {
      const data = await getAdminUsers();
      setUsers(data);
    } catch (err) {
      addToast(err.message || 'Failed to load registered customers.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function handleToggleStatus(targetUser) {
    const newStatus = targetUser.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    setActionLoadingId(targetUser.id);
    try {
      await updateUserStatus(targetUser.id, newStatus);
      addToast(
        `User ${targetUser.email} has been ${newStatus === 'ACTIVE' ? 'activated' : 'deactivated'}.`,
        'success'
      );
      await loadUsers();
    } catch (err) {
      addToast(err.message || 'Failed to update user status.', 'error');
    } finally {
      setActionLoadingId(null);
    }
  }

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      (u.name && u.name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (u.email && u.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (u.phone && u.phone.includes(searchQuery));
    const matchesStatus = statusFilter === 'ALL' || u.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto pb-16 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-border/80 pb-5">
          <div>
            <h1 className="page-title mt-1 mb-0.5 text-2xl md:text-3xl font-extrabold tracking-tight">
              Customer Accounts Management
            </h1>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-border/80 shadow-sm">
          {/* Status Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-muted">Status:</span>
            {['ALL', 'ACTIVE', 'DISABLED'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${statusFilter === st
                  ? 'bg-primary text-black font-semibold shadow-sm'
                  : 'bg-surface-alt text-muted hover:text-text'
                  }`}
              >
                {st === 'ALL' ? 'All Customers' : st === 'ACTIVE' ? 'Active Only' : 'Deactivated'}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, email, or phone…"
              className="input pl-9 text-xs py-1.5 w-72"
            />
          </div>
        </div>

        {/* Users Table */}
        <div className="card p-0 overflow-hidden border border-border/80 shadow-sm">
          {loading ? (
            <div className="py-16 text-center">
              <RefreshCw size={28} className="animate-spin text-primary mx-auto mb-2" />
              <p className="text-xs text-muted">Loading registered accounts from MySQL…</p>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="py-16 text-center">
              <Users size={40} className="mx-auto text-muted/40 mb-3" />
              <h3 className="text-sm font-bold text-text">No registered customer accounts found</h3>
              <p className="text-xs text-muted mt-1">
                New accounts created on the registration portal will be listed here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border/70 bg-surface-alt/70 text-muted uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Customer Name</th>
                    <th className="py-3 px-4">Contact Info</th>
                    <th className="py-3 px-4">Registration Date</th>
                    <th className="py-3 px-4">Last Login</th>
                    <th className="py-3 px-4 text-center">Orders Placed</th>
                    <th className="py-3 px-4 text-center">Account Status</th>
                    <th className="py-3 px-4 text-right">Access Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50 font-medium">
                  {filteredUsers.map((u) => {
                    const isActive = u.status === 'ACTIVE';

                    return (
                      <tr key={u.id} className="hover:bg-surface-alt/50 transition-colors">
                        <td className="py-3 px-4">
                          <p className="font-bold text-text text-sm">{u.name}</p>
                          <span className="font-mono text-[10px] text-muted">ID: {u.id}</span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="space-y-0.5">
                            <span className="flex items-center gap-1.5 text-text">
                              <Mail size={12} className="text-muted shrink-0" />
                              {u.email}
                            </span>
                            {u.phone && (
                              <span className="flex items-center gap-1.5 text-muted text-[11px]">
                                <Phone size={12} className="shrink-0" />
                                {u.phone}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-muted whitespace-nowrap">
                          {u.createdAt ? formatDateTime(u.createdAt) : '—'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {u.lastLoginAt ? (
                            <span className="text-text font-medium flex items-center gap-1">
                              <Clock size={12} className="text-emerald-600" />
                              {formatDateTime(u.lastLoginAt)}
                            </span>
                          ) : (
                            <span className="text-muted text-[11px] italic">No recorded sessions</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center gap-1 font-mono font-bold px-2 py-0.5 rounded bg-surface-alt text-text text-xs">
                            <ShoppingBag size={12} className="text-primary" />
                            {u.orderCount || 0}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {isActive ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              <UserCheck size={12} />
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                              <UserX size={12} />
                              Deactivated
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => handleToggleStatus(u)}
                            disabled={actionLoadingId === u.id}
                            className={`btn text-[11px] py-1 px-3 font-semibold transition-all ${isActive
                              ? 'btn-secondary text-rose-600 hover:bg-rose-50'
                              : 'btn-primary bg-emerald-600 hover:bg-emerald-700 text-white'
                              }`}
                          >
                            {actionLoadingId === u.id
                              ? 'Updating…'
                              : isActive
                                ? 'Deactivate'
                                : 'Reactivate'}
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
    </AppShell>
  );
}
