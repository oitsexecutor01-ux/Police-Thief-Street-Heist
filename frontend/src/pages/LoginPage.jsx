import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, LogIn, Mail, Shield } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { extractErrorMessage } from '../utils/formatters';
import TacticalCard from '../components/TacticalCard';
import TacticalButton from '../components/TacticalButton';
import FormInput from '../components/FormInput';
import AlertBanner from '../components/AlertBanner';

const LoginPage = () => {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await login(form);
      navigate('/dashboard');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to sign in.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-md items-center px-4 py-12">
      <TacticalCard accent="blue" className="w-full p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-blue-500/30 bg-blue-500/10 text-blue-400">
            <Shield className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-bold uppercase text-white">
            Operator Login
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Authenticate to access your tactical dashboard
          </p>
        </div>

        <AlertBanner type="error" message={error} className="mb-5" />

        <form onSubmit={handleSubmit} className="space-y-4">
          <FormInput
            id="email"
            name="email"
            type="email"
            label="Email Address"
            icon={Mail}
            placeholder="operator@example.com"
            value={form.email}
            onChange={handleChange}
            required
          />

          <FormInput
            id="password"
            name="password"
            type="password"
            label="Password"
            icon={Lock}
            placeholder="Enter your password"
            value={form.password}
            onChange={handleChange}
            required
          />

          <TacticalButton
            type="submit"
            variant="secondary"
            loading={submitting}
            className="mt-2 w-full"
          >
            <LogIn className="h-4 w-4" />
            Login
          </TacticalButton>
        </form>

        <p className="mt-6 text-center text-sm text-slate-400">
          New recruit?{' '}
          <Link
            to="/register"
            className="font-semibold text-emerald-400 hover:text-emerald-300"
          >
            Create an account
          </Link>
        </p>
      </TacticalCard>
    </div>
  );
};

export default LoginPage;
