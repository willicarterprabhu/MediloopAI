import { NavLink } from 'react-router-dom';
import { useLang } from '../context/LangContext';
import { t } from '../utils/i18n';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard, ShoppingBag, Package, Recycle, Leaf,
  ClipboardList, Users, ScrollText, ShieldCheck, Truck,
} from 'lucide-react';

const NAV_BY_ROLE = {
  CUSTOMER: [
    { key: 'dashboard',      to: '/customer/dashboard',    Icon: LayoutDashboard },
    { key: 'orderMedicines', to: '/customer/order',         Icon: ShoppingBag },
    { key: 'myOrders',       to: '/customer/orders',        Icon: Package },
    { key: 'takeBack',       to: '/customer/takeback',      Icon: Recycle },
    { key: 'mediEarth',      to: '/customer/impact',        Icon: Leaf },
  ],
  PHARMACIST: [
    { key: 'reviewQueue',    to: '/pharmacist/review',      Icon: ClipboardList },
    { key: 'orders',         to: '/pharmacist/orders',      Icon: Package },
  ],
  COLLECTION_PARTNER: [
    { key: 'collectionRequests', to: '/partner/requests',   Icon: Truck },
  ],
  ADMIN: [
    { key: 'adminDashboard', to: '/admin/dashboard',        Icon: LayoutDashboard },
    { key: 'ordersInventory',to: '/admin/orders-inventory', Icon: ShoppingBag },
    { key: 'users',          to: '/admin/users',            Icon: Users },
    { key: 'auditLog',       to: '/admin/audit-log',        Icon: ScrollText },
  ],
};

function NavItem({ to, Icon, label }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors
         ${isActive
           ? 'bg-primary text-black font-semibold'
           : 'text-muted hover:bg-primary-light hover:text-primary'
         }`
      }
    >
      <Icon size={18} />
      <span>{label}</span>
    </NavLink>
  );
}

export default function Sidebar({ open, onClose }) {
  const { user } = useAuth();
  const { lang } = useLang();
  const navItems = user ? (NAV_BY_ROLE[user.role] || []) : [];

  return (
    <>
      {/* Overlay (mobile) */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`
          fixed top-14 left-0 h-[calc(100vh-3.5rem)] z-40 w-56 bg-black border-r border-border flex flex-col py-5 px-3 gap-1
          transition-transform duration-200
          md:translate-x-0 md:static md:h-auto md:z-auto
          ${open ? 'translate-x-0' : '-translate-x-full'}
        `}
        aria-label="Sidebar navigation"
      >
        {/* Role badge */}
        {user && (
          <div className="px-4 mb-3">
            <span className="text-xs font-semibold text-muted uppercase tracking-wider">
              {user.role.replace('_', ' ')}
            </span>
          </div>
        )}

        {navItems.map(({ key, to, Icon }) => (
          <NavItem key={key} to={to} Icon={Icon} label={t(lang, key)} />
        ))}
      </aside>
    </>
  );
}
