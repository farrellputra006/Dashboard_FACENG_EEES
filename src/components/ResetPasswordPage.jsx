import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  KeyRound,
  ArrowLeft,
  ShieldCheck
} from 'lucide-react';
import logoSkkMigas from '../assets/images/logo-skkmigas.png';
import logoEnergyEquity from '../assets/images/logo-energy-equity.png';

export default function ResetPasswordPage() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const { token } = useParams();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState(() => searchParams.get('email') || '');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  const validate = () => {
    const errors = {};
    if (!email.trim()) {
      errors.email = 'Alamat email wajib diisi.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Format alamat email tidak valid.';
    }
    if (!password) {
      errors.password = 'Password baru wajib diisi.';
    } else if (password.length < 8) {
      errors.password = 'Password baru minimal 8 karakter.';
    }
    if (!passwordConfirmation) {
      errors.passwordConfirmation = 'Konfirmasi password baru wajib diisi.';
    } else if (password !== passwordConfirmation) {
      errors.passwordConfirmation = 'Konfirmasi password baru tidak cocok.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const res = await apiRequest('/api/reset-password', {
        method: 'POST',
        body: {
          token: token || '',
          email: email.trim(),
          password,
          password_confirmation: passwordConfirmation,
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setServerError(data?.message || 'Gagal memperbarui password. Silakan ulangi permintaan reset.');
        return;
      }

      navigate('/login', {
        replace: true,
        state: {
          passwordResetSuccess:
            data?.message || 'Password berhasil diperbarui. Silakan login dengan password baru Anda.',
        },
      });
    } catch (err) {
      setServerError(err?.message || 'Gagal memperbarui password. Silakan ulangi permintaan reset.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 font-sans">
      {/* Left Column: Brand & Corporate Hero */}
      <div className="hidden lg:flex lg:w-[50%] xl:w-[52%] bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white p-10 xl:p-14 flex-col justify-between relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none -ml-20 -mb-20" />

        <div className="relative z-10">
          <div className="inline-block bg-white rounded-2xl shadow-xl shadow-slate-950/40 p-4 border border-slate-200/90">
            <div className="flex items-center gap-5">
              <img src={logoSkkMigas} alt="Logo SKK Migas" className="h-11 w-auto object-contain" />
              <div className="h-9 w-px bg-slate-300" />
              <img src={logoEnergyEquity} alt="Logo Energy Equity" className="h-12 max-h-[80px] w-auto object-contain" />
            </div>
          </div>
        </div>

        <div className="relative z-10 my-auto py-8">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-cyan-300 text-xs font-semibold mb-6">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            Energy Equity Epic (Sengkang) Pty. Ltd.
          </div>

          <h1 className="text-3xl xl:text-4xl font-extrabold tracking-tight text-white mb-4 leading-tight">
            Buat Password Baru <br />
            <span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-indigo-300 bg-clip-text text-transparent">
              Dashboard FACENG
            </span>
          </h1>

          <p className="text-slate-300 text-sm xl:text-base leading-relaxed mb-8 max-w-md">
            Atur kata sandi baru minimal 8 karakter untuk mengamankan kembali akses Anda ke Dashboard FACENG.
          </p>

          <div className="flex items-start gap-3.5 max-w-md">
            <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-cyan-300 border border-blue-500/30 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Keamanan Sesi</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Setelah password diperbarui, Anda dapat langsung masuk menggunakan password baru.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400 border-t border-slate-800/80 pt-5 flex items-center justify-between">
          <span>© 2026 Energy Equity Epic (Sengkang) Pty. Ltd.</span>
          <span className="font-mono text-slate-500">v2.4 Enterprise</span>
        </div>
      </div>

      {/* Right Column: Reset Password Form */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 sm:p-10 lg:p-12 bg-slate-50 min-h-screen">
        <div className="w-full max-w-[440px]">
          <div className="lg:hidden mb-6 flex justify-center">
            <div className="bg-white rounded-2xl shadow-md p-3 border border-slate-200 inline-flex items-center gap-4">
              <img src={logoSkkMigas} alt="Logo SKK Migas" className="h-9 w-auto object-contain" />
              <div className="h-7 w-px bg-slate-200" />
              <img src={logoEnergyEquity} alt="Logo Energy Equity" className="h-9 w-auto object-contain" />
            </div>
          </div>

          <div className="mb-7">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 transition-colors mb-4"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Halaman Login</span>
            </Link>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Reset Password</h2>
            <p className="text-sm text-slate-500 mt-1">
              Masukkan password baru Anda di bawah ini.
            </p>
          </div>

          {serverError && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span className="font-medium leading-relaxed">{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Email */}
            <div>
              <label
                htmlFor="reset-email"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                Alamat Email
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="reset-email"
                  type="email"
                  name="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: null }));
                  }}
                  disabled={isSubmitting}
                  placeholder="Masukkan email terdaftar (@gmail.com / @energyequity.co.id)"
                  className={`w-full pl-10 pr-4 py-2.5 bg-white border rounded-xl text-sm text-slate-900 placeholder-slate-400 transition-all focus:outline-none focus:ring-2 ${
                    fieldErrors.email
                      ? 'border-rose-400 focus:ring-rose-400/50 bg-rose-50/20'
                      : 'border-slate-300 focus:ring-blue-500/30 focus:border-blue-600'
                  }`}
                />
              </div>
              {fieldErrors.email && (
                <p className="mt-1.5 text-xs text-rose-600 font-medium">{fieldErrors.email}</p>
              )}
            </div>

            {/* Password Baru */}
            <div>
              <label
                htmlFor="reset-password"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                Password Baru
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="reset-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: null }));
                  }}
                  disabled={isSubmitting}
                  placeholder="Minimal 8 karakter"
                  className={`w-full pl-10 pr-11 py-2.5 bg-white border rounded-xl text-sm text-slate-900 placeholder-slate-400 transition-all focus:outline-none focus:ring-2 ${
                    fieldErrors.password
                      ? 'border-rose-400 focus:ring-rose-400/50 bg-rose-50/20'
                      : 'border-slate-300 focus:ring-blue-500/30 focus:border-blue-600'
                  }`}
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 focus:outline-none"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="mt-1.5 text-xs text-rose-600 font-medium">{fieldErrors.password}</p>
              )}
            </div>

            {/* Konfirmasi Password Baru */}
            <div>
              <label
                htmlFor="reset-password-confirm"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                Konfirmasi Password Baru
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="reset-password-confirm"
                  type={showConfirmPassword ? 'text' : 'password'}
                  name="password_confirmation"
                  value={passwordConfirmation}
                  onChange={(e) => {
                    setPasswordConfirmation(e.target.value);
                    if (fieldErrors.passwordConfirmation) {
                      setFieldErrors((prev) => ({ ...prev, passwordConfirmation: null }));
                    }
                  }}
                  disabled={isSubmitting}
                  placeholder="Ulangi password baru"
                  className={`w-full pl-10 pr-11 py-2.5 bg-white border rounded-xl text-sm text-slate-900 placeholder-slate-400 transition-all focus:outline-none focus:ring-2 ${
                    fieldErrors.passwordConfirmation
                      ? 'border-rose-400 focus:ring-rose-400/50 bg-rose-50/20'
                      : 'border-slate-300 focus:ring-blue-500/30 focus:border-blue-600'
                  }`}
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 focus:outline-none"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.passwordConfirmation && (
                <p className="mt-1.5 text-xs text-rose-600 font-medium">{fieldErrors.passwordConfirmation}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-md shadow-blue-500/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>Simpan Password Baru</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
