import { Link, useLocation } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import Footer from '../../components/Footer';
import { useAuth } from '../../context/AuthContext';

const ROLE_HOME = {
  CUSTOMER: '/customer/dashboard',
  PHARMACIST: '/pharmacist/review',
  COLLECTION_PARTNER: '/partner/requests',
  ADMIN: '/admin/dashboard',
};

export default function AccessDeniedPage() {
  const { user } = useAuth();
  const location = useLocation();
  const requiredRoles = location.state?.requiredRoles || [];
  const home = user ? ROLE_HOME[user.role] || '/' : '/login?portal=customer';

  const loginPortal = requiredRoles.includes('ADMIN')
    ? 'admin'
    : user?.role === 'ADMIN'
      ? 'admin'
      : 'customer';
  const loginHref = `/login?portal=${loginPortal}&switch=1`;
  const loginLabel = loginPortal === 'admin' ? 'Return to Admin Login' : 'Return to Customer Login';

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <div className="w-20 h-20 rounded-full bg-danger-bg flex items-center justify-center mx-auto mb-6">
            <ShieldOff size={36} className="text-danger-text" />
          </div>
          <h1 className="text-2xl font-bold text-text mb-2">Access Denied</h1>
          <p className="text-muted mb-6">
            You don&apos;t have permission to view this page with your current session.
            Your active session has not been changed.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            {user && (
              <Link to={home} className="btn-primary inline-block">
                Go to my dashboard
              </Link>
            )}
            <Link to={loginHref} className="btn-secondary inline-block">
              {loginLabel}
            </Link>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
