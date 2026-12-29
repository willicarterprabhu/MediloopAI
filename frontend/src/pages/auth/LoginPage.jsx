import { useEffect, useState } from 'react';
import { useNavigate, Link, useLocation, useSearchParams } from 'react-router-dom';
import { login as apiLogin } from '../../api/index';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import Footer from '../../components/Footer';
import { User, ShieldCheck, ArrowRight, ArrowLeft } from 'lucide-react';
import './LoginPage.css';

const ROLE_HOME = {
  CUSTOMER: '/customer/dashboard',
  PHARMACIST: '/pharmacist/review',
  COLLECTION_PARTNER: '/partner/requests',
  ADMIN: '/admin/dashboard',
};

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login: setUser } = useAuth();
  const { addToast } = useToast();

  // Read ?portal=customer or ?portal=admin from URL and keep selectedPortal synced
  const [searchParams, setSearchParams] = useSearchParams();
  const portalParam = searchParams.get('portal')?.toUpperCase() === 'ADMIN' ? 'ADMIN' : 'CUSTOMER';
  const [selectedPortal, setSelectedPortal] = useState(portalParam);
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setSelectedPortal(portalParam);
  }, [portalParam]);

  // Show session-expired banner ONLY when explicitly redirected with ?session=expired
  const sessionExpired = searchParams.get('session') === 'expired';

  function validate() {
    const e = {};
    if (!form.email.trim()) e.email = 'Email is required';
    else if (!/\S+@\S+\.\S+/.test(form.email)) e.email = 'Enter a valid email';
    if (!form.password) e.password = 'Password is required';
    return e;
  }

  async function handleSubmit(ev) {
    ev.preventDefault();
    const e = validate();
    if (Object.keys(e).length) { setErrors(e); return; }
    setLoading(true);
    try {
      const user = await apiLogin({
        email: form.email,
        password: form.password,
        portal: selectedPortal,
      });
      setUser(user);
      const from = location.state?.from?.pathname;
      const rolePrefix = {
        CUSTOMER: '/customer',
        ADMIN: '/admin',
        PHARMACIST: '/pharmacist',
        COLLECTION_PARTNER: '/partner',
      }[user.role];
      const safeFrom = from && rolePrefix && from.startsWith(rolePrefix) ? from : null;
      navigate(safeFrom || ROLE_HOME[user.role] || '/', { replace: true });
    } catch (err) {
      addToast(err.message || 'Login failed', 'error');
    } finally {
      setLoading(false);
    }
  }

  function handleSelectPortal(portal) {
    setSelectedPortal(portal);
    setForm({ email: '', password: '' });
    setErrors({});
    setSearchParams({ portal: portal.toLowerCase() }, { replace: true });
  }

  return (
    <div className="min-h-screen flex flex-col mediloop-login-page">
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          {/* Session-expired notice banner */}
          {sessionExpired && (
            <div
              className="mb-4 flex items-start gap-3 rounded-xl px-4 py-3 border"
              style={{ background: '#0D0B06', borderColor: '#5A4719' }}
              role="alert"
            >
              <span style={{ fontSize: '1.1rem' }}>⚠️</span>
              <p style={{ fontSize: '0.85rem', color: '#F5C542', fontWeight: 600, margin: 0, lineHeight: 1.5 }}>
                Your session has expired. Please log in again to purchase medicines.
              </p>
            </div>
          )}

          {/* Header */}
          <div className="text-center mb-6">
            <h1 className="text-3xl font-bold mb-1 mediloop-login-title">MediLoop AI</h1>
          </div>

          {/* Portal Selector Tabs */}
          <div className="flex items-center justify-center p-1 rounded-xl shadow-xs mb-5 mediloop-login-tabs">
            <button
              type="button"
              id="customer-portal-tab"
              onClick={() => handleSelectPortal('CUSTOMER')}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-medium transition-all ${selectedPortal === 'CUSTOMER'
                ? 'mediloop-login-tab-active shadow-xs'
                : 'mediloop-login-tab-inactive'
                }`}
            >
              <User size={16} />
              Customer Portal
            </button>
            <button
              type="button"
              id="admin-portal-tab"
              onClick={() => handleSelectPortal('ADMIN')}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-medium transition-all ${selectedPortal === 'ADMIN'
                ? 'mediloop-login-tab-active shadow-xs'
                : 'mediloop-login-tab-inactive'
                }`}
            >
              <ShieldCheck size={16} />
              Administrator Portal
            </button>
          </div>

          {/* Form Card */}
          <div style={{ position: 'relative' }}>
            <div className="shutter" aria-hidden="true" />
            <div className="card shadow-sm mediloop-login-card">
            <div className="mb-5">
              <h2 className="text-xl font-semibold">
                {selectedPortal === 'CUSTOMER' ? 'Customer Sign in' : 'Administrator Sign in'}
              </h2>
              <p className="text-xs mt-1">
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label className="label" htmlFor="login-email">
                  {selectedPortal === 'CUSTOMER' ? 'Email Address' : 'Administrator Email'}
                </label>
                <input
                  id="login-email"
                  type="email"
                  className={`input-field mediloop-login-input ${errors.email ? 'border-red-400' : ''}`}
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  autoComplete="email"
                  placeholder={selectedPortal === 'CUSTOMER' ? 'Username' : 'Username'}
                />
                {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email}</p>}
              </div>

              <div>
                <label className="label" htmlFor="login-password">Password</label>
                <input
                  id="login-password"
                  type="password"
                  className={`input-field mediloop-login-input ${errors.password ? 'border-red-400' : ''}`}
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  autoComplete="current-password"
                  placeholder="Password"
                />
                {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password}</p>}
              </div>

              {selectedPortal === 'CUSTOMER' && (
                <div className="flex justify-end">
                  <Link to="/forgot-password" className="text-xs hover:underline">
                    Forgot password?
                  </Link>
                </div>
              )}

              <button
                type="submit"
                id="login-submit"
                className="btn-primary mediloop-login-submit w-full flex items-center justify-center gap-2"
                disabled={loading}
              >
                {loading ? 'Authenticating…' : selectedPortal === 'CUSTOMER' ? 'Sign in to Customer Portal' : 'Authenticate Administrator'}
                <ArrowRight size={16} />
              </button>
            </form>


            <p className="text-center text-sm mt-5 pt-4 border-t mediloop-login-divider">
              Don't have an account?{' '}
              <Link to="/register" className="font-medium hover:underline">
                Create customer account
              </Link>
            </p>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
