
import { useState } from 'react';
import { Link } from 'react-router-dom';
import educationApi from './educationApi';

export default function EducationRegister() {
  const [form, setForm] = useState({
    accountType: 'individual_teacher',
    name: '',
    instituteName: '',
    email: '',
    phone: '',
    password: ''
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const update = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  const register = async (e) => {
    e.preventDefault();
    if (loading) return;

    setError('');
    setLoading(true);

    try {
      const { instituteName, ...fields } = form;

      const payload = form.accountType === 'institute'
        ? { ...fields, instituteName }
        : fields;

      const { data } = await educationApi.post(
        '/auth/register',
        payload
      );

      if (data.success) {
        setSuccess(true);
        setForm((previous) => ({
          ...previous,
          password: ''
        }));
      } else {
        setError(data.error || 'Registration failed.');
      }
    } catch (err) {
      setError(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Registration failed. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const inputStyle =
    'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-5">
      <div className="w-full max-w-5xl grid md:grid-cols-2 overflow-hidden rounded-3xl shadow-2xl">

        <div className="bg-gradient-to-br from-indigo-600 to-slate-900 p-10 text-white flex flex-col justify-center">

          <p className="text-sm tracking-widest text-indigo-200 font-bold">
            SSR NEXUS SYSTEMS
          </p>

          <h1 className="text-4xl font-bold mt-5">
            Education,
            <br />
            Simplified.
          </h1>

          <p className="mt-5 text-indigo-100 leading-relaxed">
            Manage your institutes, classes and students
            from one powerful platform.
          </p>

          <div className="mt-10 space-y-4 text-sm">
            <p>✓ Multiple Institute Management</p>
            <p>✓ Student Registration</p>
            <p>✓ Class Management</p>
            <p>✓ Student Enrollment</p>
          </div>

          <p className="mt-12 text-xs text-indigo-200">
            Powered by SSR Tech Solutions
          </p>
        </div>

        <div className="bg-white p-7 md:p-10 text-slate-900">

          <h2 className="text-3xl font-bold">
            Create Account
          </h2>

          <p className="text-slate-500 mt-2 mb-6">
            Welcome to SSR Nexus Education
          </p>

          {success ? (
            <div className="rounded-xl bg-green-50 border border-green-200 p-5">
              <h3 className="font-bold text-green-800">
                Registration Successful!
              </h3>

              <p className="text-green-700 mt-2 text-sm">
                Your account is awaiting approval.
                You can sign in after activation.
              </p>

              <Link
                to="/education/login"
                className="block mt-5 font-semibold text-indigo-600"
              >
                Go to Login
              </Link>
            </div>
          ) : (
            <form onSubmit={register} className="space-y-4">

              {error && (
                <div role="alert" className="bg-red-50 text-red-700 p-3 rounded-xl text-sm">
                  {error}
                </div>
              )}

              <label className="block text-sm font-semibold">
                Account Type
                <select
                  name="accountType"
                  value={form.accountType}
                  onChange={update}
                  className={`${inputStyle} mt-1`}
                >
                  <option value="individual_teacher">
                    Individual Teacher
                  </option>
                  <option value="institute">
                    Institute
                  </option>
                </select>
              </label>

              <label className="block text-sm font-semibold">
                Full Name
                <input
                  name="name"
                  value={form.name}
                  onChange={update}
                  placeholder="Enter your full name"
                  autoComplete="name"
                  className={`${inputStyle} mt-1`}
                  required
                />
              </label>

              {form.accountType === 'institute' && (
                <label className="block text-sm font-semibold">
                  Institute Name
                  <input
                    name="instituteName"
                    value={form.instituteName}
                    onChange={update}
                    className={`${inputStyle} mt-1`}
                    required
                  />
                </label>
              )}

              <label className="block text-sm font-semibold">
                Email Address
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={update}
                  placeholder="teacher@example.com"
                  autoComplete="email"
                  className={`${inputStyle} mt-1`}
                  required
                />
              </label>

              <label className="block text-sm font-semibold">
                Phone Number
                <input
                  type="tel"
                  name="phone"
                  value={form.phone}
                  onChange={update}
                  placeholder="077 000 0000"
                  autoComplete="tel"
                  className={`${inputStyle} mt-1`}
                  required
                />
              </label>

              <label className="block text-sm font-semibold">
                Password
                <input
                  type="password"
                  name="password"
                  value={form.password}
                  onChange={update}
                  placeholder="Create a strong password"
                  autoComplete="new-password"
                  minLength={15}
                  maxLength={72}
                  className={`${inputStyle} mt-1`}
                  required
                />
                <span className="text-xs text-slate-500">
                  Use at least 15 characters.
                </span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold py-3"
              >
                {loading ? 'Creating Account...' : 'Create Account'}
              </button>

              <p className="text-center text-sm text-slate-500">
                Already have an account?{' '}
                <Link
                  to="/education/login"
                  className="font-bold text-indigo-600"
                >
                  Sign In
                </Link>
              </p>

            </form>
          )}
        </div>
      </div>
    </div>
  );
}