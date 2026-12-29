import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getOrderList, getPrescriptionList, getImpact } from '../../api/index';
import AppShell from '../../components/AppShell';
import { ShoppingBag, Package, ClipboardList, Leaf, ChevronRight } from 'lucide-react';

function StatCard({ icon: Icon, label, value, color = 'primary' }) {
  const colors = {
    primary: 'bg-primary-light text-primary',
    amber: 'bg-warn-bg text-warn-text',
    green: 'bg-success-bg text-success-text',
    blue: 'bg-blue-950/60 text-blue-300',
  };
  return (
    <div className="card flex items-center gap-4">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${colors[color]}`}>
        <Icon size={22} />
      </div>
      <div>
        <p className="text-2xl font-bold text-text">{value ?? '—'}</p>
        <p className="text-sm text-muted">{label}</p>
      </div>
    </div>
  );
}

function QuickAction({ to, icon: Icon, label }) {
  return (
    <Link
      to={to}
      className="card flex items-center justify-between hover:border-primary hover:shadow-md transition-shadow group"
    >
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary-light flex items-center justify-center">
          <Icon size={18} className="text-primary" />
        </div>
        <span className="font-medium text-text">{label}</span>
      </div>
      <ChevronRight size={18} className="text-muted group-hover:text-primary transition-colors" />
    </Link>
  );
}

export default function CustomerDashboard() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [impact, setImpact] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [o, p, imp] = await Promise.all([
          getOrderList(),
          getPrescriptionList(),
          getImpact(),
        ]);
        setOrders(o);
        setPrescriptions(p);
        setImpact(imp);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const ordersOnTheWay = orders.filter(o => ['ORDERED', 'PLACED', 'CONFIRMED', 'SHIPPED', 'DISPATCHED', 'OUT_FOR_DELIVERY'].includes(o.status)).length;
  const inReview = prescriptions.filter(p => p.status === 'UNDER_REVIEW').length;

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="page-title mb-1">Good day, {user?.name?.split(' ')[0]} 👋</h1>
      </div>

      {loading ? (
        <p className="text-muted">Loading dashboard…</p>
      ) : (
        <>
          {/* Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-8">
            <StatCard icon={Package} label="Orders on the way" value={ordersOnTheWay} color="primary" />
            <StatCard icon={ShoppingBag} label="Total orders" value={orders.length} color="blue" />
            <StatCard icon={ClipboardList} label="Prescriptions in review" value={inReview} color="amber" />
            <StatCard icon={Leaf} label="Verified contributions" value={impact?.verifiedContributions ?? 0} color="green" />
          </div>

          {/* Quick actions */}
          <h2 className="section-title">Quick actions</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
            <QuickAction to="/customer/order" icon={ShoppingBag} label="Order medicines" />
            <QuickAction to="/customer/orders" icon={Package} label="Track orders" />
            <QuickAction to="/customer/takeback" icon={Leaf} label="Register take-back" />
          </div>
        </>
      )}
    </AppShell>
  );
}
