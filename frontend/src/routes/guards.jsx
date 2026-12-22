import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * Role-based route guard.
 * allowedRoles: array of role strings, e.g. ['CUSTOMER']
 * If not authenticated → redirect to role-specific /login?portal=...
 * If authenticated but wrong role → /access-denied (preserving valid session)
 */
export function RequireRole({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-cream flex items-center justify-center">
        <p className="text-muted">Loading…</p>
      </div>
    );
  }

  if (!user) {
    const portal = allowedRoles?.includes('ADMIN') ? 'admin' : 'customer';
    return <Navigate to={`/login?portal=${portal}`} state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/access-denied" state={{ requiredRoles: allowedRoles, from: location }} replace />;
  }

  return children;
}

export function RequireGuest({ children }) {
  const { user, loading } = useAuth();
  const [searchParams] = useSearchParams();
  if (loading) return null;

  // Never auto-redirect away from Login when user explicitly arrives after
  // session expiry or clicks "Return to Login".
  const forceLogin =
    searchParams.get('session') === 'expired' ||
    searchParams.get('switch') === '1';

  if (user && !forceLogin) {
    const roleHome = {
      CUSTOMER: '/customer/dashboard',
      PHARMACIST: '/pharmacist/review',
      COLLECTION_PARTNER: '/partner/requests',
      ADMIN: '/admin/dashboard',
    };
    return <Navigate to={roleHome[user.role] || '/'} replace />;
  }
  return children;
}
