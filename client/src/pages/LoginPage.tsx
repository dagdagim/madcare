import React, { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getDefaultRouteForRole } from '../utils/roleRoutes';
import { 
  HeartPulse, 
  Sparkles, 
  Lock, 
  Mail, 
  ArrowRight, 
  CheckCircle2, 
  Activity, 
  Shield, 
  Award,
  Zap,
  Building2,
  Stethoscope
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { user, login, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (user && !authLoading) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(email, password);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Invalid email or password. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-aqua-mist flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background Animated Ambient Lights */}
      <div className="absolute -top-24 -left-24 w-96 h-96 bg-soft-aqua/20 rounded-full blur-3xl animate-float-slow pointer-events-none" />
      <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-deep-navy/10 rounded-full blur-3xl animate-float-reverse pointer-events-none" />
      <div className="absolute top-1/2 left-1/4 w-64 h-64 bg-emerald-300/15 rounded-full blur-2xl animate-pulse-subtle pointer-events-none" />

      {/* Main Card Container */}
      <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full border border-border-gray overflow-hidden grid grid-cols-1 md:grid-cols-2 relative z-10 transition-all duration-300 hover:shadow-modal">
        
        {/* ========================================================================= */}
        {/* Left Side: Dynamic MediCare Advertisement Banner                          */}
        {/* ========================================================================= */}
        <div className="bg-deep-navy text-white p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden">
          {/* Internal Glow Effects */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-soft-aqua/10 rounded-full blur-2xl pointer-events-none animate-float-slow" />
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none animate-float-reverse" />

          <div className="relative z-10 space-y-6">
            {/* Logo & Headline */}
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 rounded-2xl bg-soft-aqua text-deep-navy flex items-center justify-center font-bold shadow-lg animate-heartbeat">
                <HeartPulse className="w-7 h-7 text-deep-navy" />
              </div>
              <div>
                <h1 className="text-2xl font-black tracking-tight leading-none text-white">MediCare</h1>
                <p className="text-[11px] text-soft-aqua font-bold tracking-wider uppercase mt-1">Smart Hospital Platform</p>
              </div>
            </div>

            {/* Award Badge Pill */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-soft-aqua text-xs font-semibold animate-pulse-subtle shadow-inner">
              <Award className="w-4 h-4 text-amber-300" />
              <span>Leading Healthcare Innovation Standard</span>
            </div>

            {/* Engaging Advertisement Content */}
            <div className="space-y-3 pt-1">
              <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
                Next-Generation Clinical Care. <br />
                <span className="text-soft-aqua">Faster, Smarter, Compassionate.</span>
              </h2>
              <p className="text-xs text-gray-300 leading-relaxed font-normal">
                MediCare powers modern hospitals with instantaneous patient workflows, reducing wait times by up to 70% while delivering unparalleled medical precision and patient satisfaction.
              </p>
            </div>

            {/* Feature Advertisement Highlights */}
            <div className="space-y-2.5 pt-2 text-xs">
              <div className="flex items-start gap-2.5 bg-white/5 p-2.5 rounded-xl border border-white/10 transition-all hover:bg-white/10 duration-200">
                <Zap className="w-4 h-4 text-soft-aqua shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block font-bold">Real-Time Clinical Velocity</strong>
                  <span className="text-gray-300 text-[11px]">Instant lab orders, digital radiology imaging, and smart e-prescriptions.</span>
                </div>
              </div>

              <div className="flex items-start gap-2.5 bg-white/5 p-2.5 rounded-xl border border-white/10 transition-all hover:bg-white/10 duration-200">
                <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block font-bold">Uncompromising Safety & Precision</strong>
                  <span className="text-gray-300 text-[11px]">Automated drug dosage verification, EHR history, and 99.9% uptime.</span>
                </div>
              </div>

              <div className="flex items-start gap-2.5 bg-white/5 p-2.5 rounded-xl border border-white/10 transition-all hover:bg-white/10 duration-200">
                <Stethoscope className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block font-bold">Empowered Care Teams</strong>
                  <span className="text-gray-300 text-[11px]">Intuitive workstations crafted specifically for doctors, nurses, and staff.</span>
                </div>
              </div>
            </div>
          </div>

          {/* Advertisement Footer Trust Bar */}
          <div className="relative z-10 pt-6 border-t border-white/10 text-[11px] text-gray-300 flex items-center justify-between">
            <span className="flex items-center gap-1 font-medium">
              <Building2 className="w-3.5 h-3.5 text-soft-aqua" />
              Trusted by Premier Medical Centers
            </span>
            <span className="text-emerald-400 font-extrabold flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping inline-block" />
              24/7 Active
            </span>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* Right Side: Professional Staff Login Form                                 */}
        {/* ========================================================================= */}
        <div className="p-8 sm:p-10 space-y-6 flex flex-col justify-center bg-white relative">
          <div>
            <div className="flex items-center gap-2 mb-1 text-xs font-bold text-soft-aqua bg-soft-aqua/10 w-fit px-2.5 py-1 rounded-md">
              <Sparkles className="w-3.5 h-3.5 text-deep-navy" />
              <span className="text-deep-navy">Secure Staff Portal</span>
            </div>
            <h2 className="text-2xl font-black text-deep-navy tracking-tight">Welcome Back</h2>
            <p className="text-xs text-muted-navy mt-1">Sign in with your authorized hospital credentials to access your station.</p>
          </div>

          {error && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-bold flex items-center gap-2 animate-pulse-subtle">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-deep-navy mb-1.5">Staff Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-3.5 text-muted-navy" />
                <input
                  type="email"
                  required
                  placeholder="e.g. doctor@medcare.com or admin@medcare.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-3 py-3 bg-soft-gray border border-border-gray rounded-xl text-xs font-medium text-deep-navy focus:outline-none focus:ring-2 focus:ring-deep-navy focus:bg-white transition-all shadow-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-deep-navy mb-1.5">Account Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-3.5 text-muted-navy" />
                <input
                  type="password"
                  required
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-3 py-3 bg-soft-gray border border-border-gray rounded-xl text-xs font-medium text-deep-navy focus:outline-none focus:ring-2 focus:ring-deep-navy focus:bg-white transition-all shadow-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-deep-navy text-soft-aqua hover:text-white font-black text-xs rounded-xl shadow-md hover:bg-deep-navy/90 hover:shadow-lg transition-all duration-300 flex items-center justify-center space-x-2 animate-shimmer group"
            >
              <span>{loading ? 'Authenticating Credentials...' : 'Sign In to Clinical Workstation'}</span>
              <ArrowRight className="w-4 h-4 text-soft-aqua transition-transform duration-300 group-hover:translate-x-1" />
            </button>
          </form>

          <div className="border-t border-border-gray pt-4 text-center space-y-2">
            <p className="text-[11px] text-muted-navy leading-relaxed">
              Need account assistance or department access? Contact the <strong className="text-deep-navy">Hospital IT Administrator</strong>.
            </p>
            <p className="text-[10px] text-muted-navy">
              Developed by <strong className="text-deep-navy font-bold">Tobya</strong> | Developer:{' '}
              <a
                href="https://dagimbekelebunera.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-700 hover:underline font-bold"
              >
                Dagim Bekele ↗
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
