import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Crosshair, Lock, Mail, User, UserPlus } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { extractErrorMessage } from '../utils/formatters';
import TacticalCard from '../components/TacticalCard';
import TacticalButton from '../components/TacticalButton';
import FormInput from '../components/FormInput';
import AlertBanner from '../components/AlertBanner';

const RegisterPage = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    username: '',
    email: '',
    password: '',
  });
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
      await register(form);
      navigate('/dashboard');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to create account.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-md items-center px-4 py-12">
      <TacticalCard accent="green" className="w-full p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
            <Crosshair className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-bold uppercase text-white">
            Enlist Operator
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Create your Thief vs Police tactical profile
          </p>
        </div>

        <AlertBanner type="error" message={error} className="mb-5" />

        <form onSubmit={handleSubmit} className="space-y-4">
          <FormInput
            id="username"
            name="username"
            type="text"
            label="Callsign / Username"
            icon={User}
            placeholder="GhostRunner"
            minLength={3}
            maxLength={24}
            value={form.username}
            onChange={handleChange}
            required
          />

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
            placeholder="Minimum 6 characters"
            minLength={6}
            value={form.password}
            onChange={handleChange}
            required
          />

          <TacticalButton
            type="submit"
            loading={submitting}
            className="mt-2 w-full"
          >
            <UserPlus className="h-4 w-4" />
            Register
          </TacticalButton>
        </form>

        <p className="mt-6 text-center text-sm text-slate-400">
          Already enlisted?{' '}
          <Link
            to="/login"
            className="font-semibold text-blue-400 hover:text-blue-300"
          >
            Sign in here
          </Link>
        </p>
      </TacticalCard>
    </div>
  );
};

export default RegisterPage;
