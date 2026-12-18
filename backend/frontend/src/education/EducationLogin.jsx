
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import educationApi, {
  setEducationToken,
  clearEducationToken
} from './educationApi';

export default function EducationLogin() {
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const login = async (e) => {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    setError('');
    clearEducationToken();

    try {
      const { data } = await educationApi.post(
        '/auth/login',
        {
          email: email.trim(),
          password
        }
      );

      if (!data.success || !data.token) {
        throw new Error('Login failed.');
      }

      setEducationToken(data.token);

      const profile = await educationApi.get('/auth/me');

      if (!profile.data.success || !profile.data.account) {
        throw new Error('Account verification failed.');
      }

      setPassword('');

      navigate('/education/dashboard', {
        replace: true
      });

    } catch (err) {
      clearEducationToken();

      setError(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Unable to sign in. Please check your details.'
      );
    } finally {
      setLoading(false);
    }
  };

  const inputStyle =
    'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-5">

      <div className="w-full max-w-5xl grid md:grid-cols-2 rounded-3xl overflow-hidden shadow-2xl">

        <div className="bg-gradient-to-br from-indigo-600 to-slate-900 p-10 text-white flex flex-col justify-center">

          <p className="text-sm font-bold tracking-widest text-indigo-200">
            SSR NEXUS SYSTEMS
          </p>

          <h1 className="text-4xl font-bold mt-6">
            Welcome Back.
          </h1>

          <p className="mt-5 text-indigo-100 leading-relaxed">
            Your complete education management
            platform. Everything you need to manage
            your classes and students in one place.
          </p>

          <div className="mt-10 space-y-4 text-sm">
            <p>✓ Institute Management</p>
            <p>✓ Class Management</p>
            <p>✓ Student Management</p>
            <p>✓ Secure Account Access</p>
          </div>

          <p className="mt-12 text-xs text-indigo-200">
            Powered by SSR Tech Solutions
          </p>

        </div>

        <div className="bg-white p-8 md:p-12 text-slate-900 flex flex-col justify-center">

          <span className="text-indigo-600 font-semibold text-sm">
            SSR NEXUS EDUCATION
          </span>

          <h2 className="text-3xl font-bold mt-3">
            Sign In
          </h2>

          <p className="text-slate-500 mt-2 mb-8">
            Access your education dashboard.
          </p>

          <form onSubmit={login} className="space-y-5">

            {error && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl text-sm"
              >
                {error}
              </div>
            )}

            <label className="block text-sm font-semibold">
              Email Address

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teacher@example.com"
                autoComplete="email"
                className={`${inputStyle} mt-2`}
                required
              />
            </label>

            <label className="block text-sm font-semibold">
              Password

              <div className="relative mt-2">

                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className={`${inputStyle} pr-20`}
                  required
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-indigo-600 text-xs font-bold"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>

              </div>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold py-3.5 transition"
            >
              {loading ? 'Signing In...' : 'Sign In'}
            </button>

            <p className="text-center text-sm text-slate-500">
              Don't have an account?{' '}

              <Link
                to="/education/register"
                className="font-bold text-indigo-600"
              >
                Register Now
              </Link>
            </p>

          </form>

          <div className="mt-8 border-t border-slate-200 pt-5 text-center text-xs text-slate-400">
            SSR Nexus Education
          </div>

        </div>
      </div>
    </div>
  );
}