import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';
import {
  Mail,
  Lock,
  User,
  Briefcase,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  TrendingUp,
  ShieldCheck,
  CalendarCheck2,
  UserPlus
} from 'lucide-react';
import logoSkkMigas from '../assets/images/logo-skkmigas.png';
import logoEnergyEquity from '../assets/images/logo-energy-equity.png';

export default function RegisterPage() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('project_control');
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
    if (!name.trim()) {
      errors.name = 'Nama lengkap wajib diisi.';
    }
    if (!email.trim()) {
      errors.email = 'Alamat email wajib diisi.';
    } else if (!/^[^@\s]+@(gmail\.com|energyequity\.co\.id)$/i.test(email.trim())) {
      errors.email = 'Email hanya diperbolehkan menggunakan domain @gmail.com atau @energyequity.co.id.';
    }
    if (!['project_control', 'viewer'].includes(role)) {
      errors.role = 'Pilih role yang valid (Project Control atau Viewer).';
    }
    if (!password) {
      errors.password = 'Kata sandi wajib diisi.';
    } else if (password.length < 8) {
      errors.password = 'Kata sandi minimal 8 karakter.';
    }
    if (password !== passwordConfirmation) {
      errors.password_confirmation = 'Konfirmasi kata sandi tidak cocok.';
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
      const res = await apiRequest('/api/register', {
        method: 'POST',
        body: {
          name: name.trim(),
          email: email.trim(),
          role,
          password,
          password_confirmation: passwordConfirmation,
        },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (data.errors) {
          const mapped = {};
          Object.keys(data.errors).forEach((k) => {
            mapped[k] = Array.isArray(data.errors[k]) ? data.errors[k][0] : data.errors[k];
          });
          setFieldErrors(mapped);
        }
        setServerError(data.message || 'Gagal melakukan registrasi akun.');
        return;
      }

      // Redirect ke /login tanpa auto-login, bawa flash message sukses
      navigate('/login', {
        replace: true,
        state: {
          registrationSuccess:
            data.message ||
            'Registrasi berhasil! Akun Anda sedang menunggu persetujuan Admin sebelum dapat digunakan.',
        },
      });
    } catch {
      setServerError('Terjadi kesalahan koneksi ke server.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentYear = new Date().getFullYear();

  return (
    <div className="min-h-screen flex w-full bg-slate-50 font-sans antialiased">
      {/* 1. PANEL KIRI: ENTERPRISE BRANDING (Desktop >= lg) */}
      <div className="hidden lg:flex lg:w-1/2 xl:w-5/12 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 p-10 xl:p-14 flex-col justify-between relative overflow-hidden border-r border-slate-800 text-white">
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none -ml-20 -mb-20" />

        {/* Top: Logos Card */}
        <div className="relative z-10">
          <div className="inline-block bg-white rounded-2xl shadow-xl shadow-slate-950/40 p-4 border border-slate-200/90">
            <div className="flex items-center gap-5">
              <img src={logoSkkMigas} alt="Logo SKK Migas" className="h-11 w-auto object-contain" />
              <div className="h-9 w-px bg-slate-300" />
              <img src={logoEnergyEquity} alt="Logo Energy Equity" className="h-12 max-h-[80px] w-auto object-contain" />
            </div>
          </div>
        </div>

        {/* Center: Hero Information */}
        <div className="relative z-10 my-auto py-8">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-cyan-300 text-xs font-semibold mb-6">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            Energy Equity Epic (Sengkang) Pty. Ltd.
          </div>

          <h1 className="text-3xl xl:text-4xl font-extrabold tracking-tight text-white mb-4 leading-tight">
            Project Control <br />
            <span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-indigo-300 bg-clip-text text-transparent">
              Executive Dashboard
            </span>
          </h1>

          <p className="text-slate-300 text-sm xl:text-base leading-relaxed mb-8 max-w-md">
            Ajukan akses akun baru untuk memantau progres proyek, kurva S, WBS, dan pelaporan mingguan divisi FACENG.
          </p>

          <div className="space-y-4 max-w-md">
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-cyan-300 border border-blue-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-white">Validasi Domain Perusahaan &amp; Gmail</h4>
                <p className="text-xs text-slate-400">Hanya email @energyequity.co.id atau @gmail.com yang dapat mendaftar.</p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-white">Sistem Approval Administrator</h4>
                <p className="text-xs text-slate-400">Setiap pengajuan akun akan diverifikasi terlebih dahulu oleh Admin sebelum aktif.</p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <CalendarCheck2 className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-white">Hak Akses Sesuai Peran</h4>
                <p className="text-xs text-slate-400">Pilih peran Project Control atau Viewer sesuai kebutuhan kerja Anda.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 pt-6 border-t border-slate-800/80 text-xs text-slate-400 flex items-center justify-between">
          <span>&copy; {currentYear} Energy Equity Epic (Sengkang) Pty. Ltd.</span>
          <span className="font-mono text-[11px] text-slate-400">v2.1 Enterprise</span>
        </div>
      </div>

      {/* 2. PANEL KANAN: FORM REGISTRASI */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 sm:p-10 lg:p-12 relative bg-slate-50">
        <div className="w-full max-w-md">
          {/* Logo card for Mobile (< lg) */}
          <div className="lg:hidden mb-8 flex justify-center">
            <div className="inline-block bg-white rounded-2xl shadow-md p-4 border border-slate-200">
              <div className="flex items-center gap-4">
                <img src={logoSkkMigas} alt="Logo SKK Migas" className="h-9 w-auto object-contain" />
                <div className="h-8 w-px bg-slate-300" />
                <img src={logoEnergyEquity} alt="Logo Energy Equity" className="h-10 max-h-[70px] w-auto object-contain" />
              </div>
            </div>
          </div>

          {/* Header */}
          <div className="text-center sm:text-left mb-6">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-3">
              <UserPlus className="w-3.5 h-3.5" />
              Pendaftaran Akun Baru
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Daftar Akun Dashboard
            </h2>
            <p className="text-sm text-slate-600 mt-1.5">
              Lengkapi data berikut untuk mengajukan akses ke sistem.
            </p>
          </div>

          {/* Server Error Alert */}
          {serverError && (
            <div
              role="alert"
              className="mb-5 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-3 shadow-xs animate-in fade-in duration-200"
            >
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-sm">
                <span className="font-semibold block">Registrasi Gagal</span>
                <span>{serverError}</span>
              </div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Nama Lengkap */}
            <div>
              <label htmlFor="reg-name" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Nama Lengkap
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <User className="w-4 h-4" />
                </div>
                <input
                  id="reg-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: null }));
                  }}
                  disabled={isSubmitting}
                  placeholder="Nama lengkap Anda"
                  className={`w-full pl-10 pr-4 py-2.5 bg-white border rounded-xl text-sm text-slate-900 placeholder-slate-400 transition-all focus:outline-none focus:ring-2 ${
                    fieldErrors.name ? 'border-rose-400 focus:ring-rose-400/50' : 'border-slate-300 focus:ring-blue-500/30 focus:border-blue-600'
                  }`}
                />
              </div>
              {fieldErrors.name && <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.name}</p>}
            </div>

            {/* Email */}
            <div>
              <label htmlFor="reg-email" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Alamat Email
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: null }));
                  }}
                  disabled={isSubmitting}
                  placeholder="nama@energyequity.co.id atau @gmail.com"
                  className={`w-full pl-10 pr-4 py-2.5 bg-white border rounded-xl text-sm text-slate-900 placeholder-slate-400 transition-all focus:outline-none focus:ring-2 ${
                    fieldErrors.email ? 'border-rose-400 focus:ring-rose-400/50' : 'border-slate-300 focus:ring-blue-500/30 focus:border-blue-600'
                  }`}
                />
              </div>
              {fieldErrors.email ? (
                <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.email}</p>
              ) : (
                <p className="mt-1 text-[11px] text-slate-400">Gunakan domain @energyequity.co.id atau @gmail.com</p>
              )}
            </div>

            {/* Pilihan Role (Hanya Project Control & Viewer) */}
            <div>
              <label htmlFor="reg-role" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Pilihan Role
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Briefcase className="w-4 h-4" />
                </div>
                <select
                  id="reg-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                >
                  <option value="project_control">Project Control</option>
                  <option value="viewer">Viewer (Read-Only)</option>
                </select>
              </div>
              {fieldErrors.role && <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.role}</p>}
            </div>

            {/* Password */}
            <div>
              <label htmlFor="reg-password" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Kata Sandi
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: null }));
                  }}
                  disabled={isSubmitting}
                  placeholder="Minimal 8 karakter"
                  className={`w-full pl-10 pr-11 py-2.5 bg-white border rounded-xl text-sm text-slate-900 placeholder-slate-400 transition-all focus:outline-none focus:ring-2 ${
                    fieldErrors.password ? 'border-rose-400 focus:ring-rose-400/50' : 'border-slate-300 focus:ring-blue-500/30 focus:border-blue-600'
                  }`}
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password && <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.password}</p>}
            </div>

            {/* Konfirmasi Password */}
            <div>
              <label htmlFor="reg-confirm-password" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Konfirmasi Kata Sandi
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="reg-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={passwordConfirmation}
                  onChange={(e) => {
                    setPasswordConfirmation(e.target.value);
                    if (fieldErrors.password_confirmation) setFieldErrors((p) => ({ ...p, password_confirmation: null }));
                  }}
                  disabled={isSubmitting}
                  placeholder="Ketik ulang kata sandi"
                  className={`w-full pl-10 pr-11 py-2.5 bg-white border rounded-xl text-sm text-slate-900 placeholder-slate-400 transition-all focus:outline-none focus:ring-2 ${
                    fieldErrors.password_confirmation ? 'border-rose-400 focus:ring-rose-400/50' : 'border-slate-300 focus:ring-blue-500/30 focus:border-blue-600'
                  }`}
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password_confirmation && (
                <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.password_confirmation}</p>
              )}
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-md shadow-blue-500/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Mendaftarkan Akun...</span>
                </>
              ) : (
                <span>Daftar Sekarang</span>
              )}
            </button>
          </form>

          <div className="mt-5 text-center text-xs text-slate-600">
            Sudah punya akun?{' '}
            <Link to="/login" className="font-bold text-blue-600 hover:text-blue-700 hover:underline">
              Masuk di sini
            </Link>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-200 text-center">
            <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
              Sistem ini hanya untuk pengguna yang berwenang.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
