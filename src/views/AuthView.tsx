// ─── Login / Register View ─────────────────────────────────────────────────
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, User, Eye, EyeOff, Globe, ArrowRight } from 'lucide-react';
import { FindMateLogo } from '../components/layout/AppLayout';
import { useAuth } from '../context/AuthContext';
import { Spinner } from '../components/common/LoadingStates';
import { cn } from '../utils/helpers';
import toast from 'react-hot-toast';

type AuthMode = 'login' | 'register' | 'forgot';

export default function AuthView() {
  const { signIn, signUp, signInWithGoogle, signInWithGoogleMock, resetPassword, isGoogleConfigured } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<AuthMode>('login');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [googleForm, setGoogleForm] = useState({ name: '', email: '' });
  const [googleFormErrors, setGoogleFormErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const updateField = (field: string, value: string) => {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: '' }));
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!form.email) newErrors.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) newErrors.email = 'Invalid email';

    if (mode !== 'forgot') {
      if (!form.password) newErrors.password = 'Password is required';
      else if (form.password.length < 6) newErrors.password = 'Min 6 characters';
    }

    if (mode === 'register' && !form.name.trim()) newErrors.name = 'Name is required';

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      if (mode === 'login') {
        await signIn(form.email, form.password);
        toast.success('Welcome back! 👋');
        navigate('/dashboard');
      } else if (mode === 'register') {
        await signUp(form.email, form.password, form.name.trim());
        toast.success('Account created! Welcome to FindMate 🎉');
        navigate('/dashboard');
      } else if (mode === 'forgot') {
        await resetPassword(form.email);
        toast.success('Password reset email sent!');
        setMode('login');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Something went wrong';
      if (msg.includes('email-already-in-use')) toast.error('Email already registered');
      else if (msg.includes('user-not-found')) toast.error('No account found with that email');
      else if (msg.includes('wrong-password')) toast.error('Incorrect password');
      else if (msg.includes('too-many-requests')) toast.error('Too many attempts. Try later.');
      else toast.error(msg.replace('AuthError: ', ''));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      toast.success('Signed in with Google! 🚀');
      navigate('/dashboard');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed';
      if (msg === 'GOOGLE_NOT_CONFIGURED') {
        // No Client ID configured — show the simulator modal
        setGoogleLoading(false);
        setShowGoogleModal(true);
        return;
      }
      if (!msg.includes('popup-closed') && !msg.includes('cancelled')) {
        toast.error(msg);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleMockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!googleForm.name.trim()) errs.name = 'Name is required';
    if (!googleForm.email) errs.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(googleForm.email)) errs.email = 'Invalid email';
    if (Object.keys(errs).length) { setGoogleFormErrors(errs); return; }

    setGoogleLoading(true);
    try {
      await signInWithGoogleMock(googleForm.name.trim(), googleForm.email.trim());
      setShowGoogleModal(false);
      toast.success('Signed in! 🚀');
      navigate('/dashboard');
    } catch (err: unknown) {
      toast.error('Sign-in failed');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-black flex items-center justify-center p-4">
      {/* Background ambient orbs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full bg-white/[0.02] blur-3xl animate-float" />
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full bg-white/[0.01] blur-3xl animate-float" style={{ animationDelay: '1.5s' }} />
      </div>

      <div className="relative w-full max-w-sm animate-slide-up">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-lg bg-white text-black flex items-center justify-center mb-4">
            <FindMateLogo className="w-9 h-9 text-black" />
          </div>
          <h1 className="text-white font-black text-3xl tracking-tight">FindMate</h1>
          <p className="text-zinc-550 text-xs font-mono tracking-widest mt-1">AI-POWERED LOST & FOUND</p>
        </div>

        {/* Card */}
        <div className="cyber-card p-6">
          {/* Tab switcher */}
          {mode !== 'forgot' && (
            <div className="flex gap-1 bg-black rounded-lg p-1 mb-6 border border-zinc-900">
              {(['login', 'register'] as const).map((m) => (
                <button
                  key={m}
                  id={`auth-tab-${m}`}
                  className={cn(
                    'flex-1 py-2 rounded text-sm font-semibold transition-all duration-200 capitalize',
                    mode === m
                      ? 'bg-zinc-900 text-white shadow border border-zinc-850'
                      : 'text-zinc-500 hover:text-zinc-300'
                  )}
                  onClick={() => { setMode(m); setErrors({}); }}
                >
                  {m === 'login' ? 'Sign In' : 'Sign Up'}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Name (register only) */}
            {mode === 'register' && (
              <div>
                <label className="cyber-label" htmlFor="auth-name">Full Name</label>
                <div className="relative">
                  <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    className={cn('cyber-input pl-10', errors.name && 'border-red-500/50')}
                    placeholder="Jane Smith"
                    value={form.name}
                    onChange={(e) => updateField('name', e.target.value)}
                  />
                </div>
                {errors.name && <p className="text-red-400 text-xs mt-1">{errors.name}</p>}
              </div>
            )}

            {/* Email */}
            <div>
              <label className="cyber-label" htmlFor="auth-email">
                {mode === 'forgot' ? 'Enter your email to reset' : 'Email Address'}
              </label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  className={cn('cyber-input pl-10', errors.email && 'border-red-500/50')}
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                />
              </div>
              {errors.email && <p className="text-red-400 text-xs mt-1">{errors.email}</p>}
            </div>

            {/* Password */}
            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="cyber-label" htmlFor="auth-password">Password</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      className="text-white text-xs hover:underline"
                      onClick={() => { setMode('forgot'); setErrors({}); }}
                    >
                      Forgot?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    className={cn('cyber-input pl-10 pr-10', errors.password && 'border-red-500/50')}
                    placeholder="••••••••"
                    value={form.password}
                    onChange={(e) => updateField('password', e.target.value)}
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && <p className="text-red-400 text-xs mt-1">{errors.password}</p>}
              </div>
            )}

            {/* Submit */}
            <button
              id="auth-submit-btn"
              type="submit"
              className="w-full btn-primary mt-2 h-11"
              disabled={loading}
            >
              {loading ? (
                <Spinner size={18} />
              ) : (
                <>
                  {mode === 'login' ? 'Sign In' : mode === 'register' ? 'Create Account' : 'Send Reset Email'}
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          {/* Back to login from forgot */}
          {mode === 'forgot' && (
            <button
              className="w-full btn-ghost mt-3 text-sm"
              onClick={() => { setMode('login'); setErrors({}); }}
            >
              ← Back to Sign In
            </button>
          )}

          {/* Divider */}
          {mode !== 'forgot' && (
            <>
              <div className="flex items-center gap-3 my-4">
                <div className="neon-divider flex-1 my-0" />
                <span className="text-zinc-650 text-xs">or</span>
                <div className="neon-divider flex-1 my-0" />
              </div>

              {/* Google Sign-in */}
              <button
                id="auth-google-btn"
                className="w-full btn-secondary h-11 gap-3"
                onClick={handleGoogle}
                disabled={googleLoading}
                type="button"
              >
                {googleLoading ? (
                  <Spinner size={16} />
                ) : (
                  <Globe size={18} />
                )}
                Continue with Google
              </button>
            </>
          )}
        </div>

        {/* Footer */}
        <p className="text-center text-zinc-650 text-xs mt-6">
          By continuing, you agree to FindMate's{' '}
          <span className="text-white/60">Terms of Service</span>
        </p>
      </div>

      {/* ─── Google Sign-In Simulator Modal ─────────────────────────────── */}
      {showGoogleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setShowGoogleModal(false)}>
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" />

          <div
            className="relative w-full max-w-sm animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cyber-card p-6">
              {/* Google branding header */}
              <div className="flex flex-col items-center mb-6">
                <div className="w-12 h-12 rounded-lg bg-white flex items-center justify-center mb-3 shadow-lg">
                  {/* Google G logo SVG */}
                  <svg viewBox="0 0 24 24" className="w-7 h-7">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                </div>
                <h2 className="text-white font-black text-lg">Sign in with Google</h2>
                {!isGoogleConfigured && (
                  <p className="text-amber-400 text-[10px] text-center mt-1 font-mono">
                    Simulator — Add VITE_GOOGLE_CLIENT_ID for real OAuth
                  </p>
                )}
              </div>

              <form onSubmit={handleGoogleMockSubmit} noValidate className="space-y-4">
                <div>
                  <label className="cyber-label" htmlFor="g-name">Full Name</label>
                  <div className="relative">
                    <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                      id="g-name"
                      type="text"
                      autoComplete="name"
                      className={cn('cyber-input pl-10', googleFormErrors.name && 'border-red-500/55')}
                      placeholder="Jane Smith"
                      value={googleForm.name}
                      onChange={(e) => { setGoogleForm((f) => ({ ...f, name: e.target.value })); setGoogleFormErrors((f) => ({ ...f, name: '' })); }}
                      autoFocus
                    />
                  </div>
                  {googleFormErrors.name && <p className="text-red-400 text-xs mt-1">{googleFormErrors.name}</p>}
                </div>

                <div>
                  <label className="cyber-label" htmlFor="g-email">Google Email</label>
                  <div className="relative">
                    <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                      id="g-email"
                      type="email"
                      autoComplete="email"
                      className={cn('cyber-input pl-10', googleFormErrors.email && 'border-red-500/55')}
                      placeholder="you@gmail.com"
                      value={googleForm.email}
                      onChange={(e) => { setGoogleForm((f) => ({ ...f, email: e.target.value })); setGoogleFormErrors((f) => ({ ...f, email: '' })); }}
                    />
                  </div>
                  {googleFormErrors.email && <p className="text-red-400 text-xs mt-1">{googleFormErrors.email}</p>}
                </div>

                <button
                  type="submit"
                  className="w-full btn-primary h-11 mt-2"
                  disabled={googleLoading}
                >
                  {googleLoading ? <Spinner size={16} /> : (
                    <>
                      <Globe size={16} />
                      Continue
                    </>
                  )}
                </button>
              </form>

              <button
                className="w-full btn-ghost mt-3 text-sm"
                onClick={() => setShowGoogleModal(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
