import { useState } from 'react';
import { Link } from 'react-router-dom';
import { forgotPassword as apiForgot } from '../../api/index';
import Footer from '../../components/Footer';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(ev) {
    ev.preventDefault();
    if (!email.trim() || !/\S+@\S+\.\S+/.test(email)) {
      setError('Enter a valid email address');
      return;
    }
    setLoading(true);
    try {
      await apiForgot({ email });
      setSent(true);
    } catch {
      setSent(true); // Always show generic message (security)
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-primary mb-1">MediLoop AI</h1>
          </div>
          <div className="card">
            <h2 className="text-xl font-semibold text-text mb-2">Forgot password</h2>
            {sent ? (
              <div className="py-4">
                <p className="text-sm text-muted mb-4">
                  If this email is registered, you will receive a reset link shortly.
                </p>
                <Link to="/login" className="btn-primary inline-block">Back to sign in</Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-4 mt-4">
                <div>
                  <label className="label" htmlFor="forgot-email">Email</label>
                  <input
                    id="forgot-email"
                    type="email"
                    className={`input-field ${error ? 'border-red-400' : ''}`}
                    value={email}
                    onChange={e => { setEmail(e.target.value); setError(''); }}
                    placeholder="you@example.com"
                  />
                  {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
                </div>
                <button type="submit" id="forgot-submit" className="btn-primary w-full" disabled={loading}>
                  {loading ? 'Sending…' : 'Send reset link'}
                </button>
                <p className="text-center text-sm text-muted">
                  <Link to="/login" className="text-primary hover:underline">Back to sign in</Link>
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
