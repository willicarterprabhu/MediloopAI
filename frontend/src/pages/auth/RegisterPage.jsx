import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { register as apiRegister } from '../../api/index';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { validatePhone } from '../../utils/validators';
import Footer from '../../components/Footer';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { login: setUser } = useAuth();
  const { addToast } = useToast();

  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  function validate() {
    const e = {};
    if (!form.name.trim()) e.name = 'Full name is required';
    if (!form.email.trim() || !/\S+@\S+\.\S+/.test(form.email)) e.email = 'Valid email required';
    if (!validatePhone(form.phone)) e.phone = 'Enter a 10-digit mobile number';
    if (form.password.length < 8) e.password = 'Password must be at least 8 characters';
    if (form.password !== form.confirm) e.confirm = 'Passwords do not match';
    return e;
  }

  async function handleSubmit(ev) {
    ev.preventDefault();
    const e = validate();
    if (Object.keys(e).length) { setErrors(e); return; }
    setLoading(true);
    try {
      const user = await apiRegister({
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        // role is NOT sent — always CUSTOMER
      });
      setUser(user);
      navigate('/customer/dashboard', { replace: true });
    } catch (err) {
      addToast(err.message || 'Registration failed', 'error');
    } finally {
      setLoading(false);
    }
  }

  const field = (id, label, type = 'text', key = id) => (
    <div>
      <label className="label" htmlFor={`reg-${id}`}>{label}</label>
      <input
        id={`reg-${id}`}
        type={type}
        className={`input-field ${errors[key] ? 'border-red-400' : ''}`}
        value={form[key]}
        onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
        autoComplete={type === 'password' ? 'new-password' : undefined}
      />
      {errors[key] && <p className="text-xs text-red-500 mt-1">{errors[key]}</p>}
    </div>
  );

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-primary mb-1">MediLoop AI</h1>
            <p className="text-muted text-sm">Create your account</p>
          </div>

          <div className="card">
            <h2 className="text-xl font-semibold text-text mb-6">Register</h2>
            <p className="text-xs text-muted mb-5 bg-primary-light rounded-xl px-3 py-2">
              Registration creates a Customer account only.
            </p>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {field('name', 'Full name', 'text', 'name')}
              {field('email', 'Email', 'email', 'email')}
              {field('phone', 'Mobile number (10 digits)', 'tel', 'phone')}
              {field('password', 'Password', 'password', 'password')}
              {field('confirm', 'Confirm password', 'password', 'confirm')}

              <button
                type="submit"
                id="register-submit"
                className="btn-primary w-full mt-2"
                disabled={loading}
              >
                {loading ? 'Creating account…' : 'Create account'}
              </button>
            </form>

            <p className="text-center text-sm text-muted mt-5">
              Already have an account?{' '}
              <Link to="/login" className="text-primary font-medium hover:underline">Sign in</Link>
            </p>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
