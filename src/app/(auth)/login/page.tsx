'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  Heart,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  Stethoscope,
  Shield,
  Activity,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { loginSchema, type LoginFormData } from '@/lib/validators/auth';

export default function LoginPage() {
  const { login } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: LoginFormData) => {
    setIsSubmitting(true);
    try {
      const result = await login(data.email, data.password);
      if (!result.success) {
        toast.error(result.error || 'Login failed');
      } else {
        toast.success('Welcome back!');
      }
    } catch {
      toast.error('Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* Left Panel — Branding */}
      <div className="hidden lg:flex lg:w-[55%] relative overflow-hidden bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950">
        {/* Animated gradient orbs */}
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute -top-40 -left-40 w-80 h-80 bg-blue-500/20 rounded-full blur-3xl animate-pulse" />
          <div className="absolute top-1/2 -right-20 w-96 h-96 bg-indigo-500/15 rounded-full blur-3xl animate-pulse [animation-delay:2s]" />
          <div className="absolute -bottom-40 left-1/3 w-72 h-72 bg-cyan-500/10 rounded-full blur-3xl animate-pulse [animation-delay:4s]" />
        </div>

        {/* Grid pattern overlay */}
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage: `linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), 
                              linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)`,
            backgroundSize: '60px 60px',
          }}
        />

        {/* Content */}
        <div className="relative z-10 flex flex-col justify-between p-12 text-white w-full">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white/10 backdrop-blur-md border border-white/10 flex items-center justify-center">
              <Heart className="w-6 h-6 text-blue-300" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">HealthFirst</h1>
              <p className="text-xs text-blue-300/80 -mt-0.5">Clinic Management</p>
            </div>
          </div>

          {/* Hero text */}
          <div className="max-w-lg">
            <h2 className="text-4xl font-bold leading-tight tracking-tight mb-4">
              Your clinic,
              <br />
              <span className="bg-gradient-to-r from-blue-300 via-cyan-300 to-indigo-300 bg-clip-text text-transparent">
                fully digital.
              </span>
            </h2>
            <p className="text-blue-200/70 text-lg leading-relaxed">
              Manage appointments, consultations, prescriptions, and patient
              communication — all from one powerful dashboard.
            </p>

            {/* Feature highlights */}
            <div className="mt-10 space-y-4">
              <FeatureItem
                icon={<Stethoscope className="w-5 h-5" />}
                title="Smart Consultations"
                description="Record symptoms, diagnosis, and prescriptions seamlessly"
              />
              <FeatureItem
                icon={<Activity className="w-5 h-5" />}
                title="Real-time Dashboard"
                description="Live appointment tracking and patient queue management"
              />
              <FeatureItem
                icon={<Shield className="w-5 h-5" />}
                title="WhatsApp Integration"
                description="Automated patient communication through WhatsApp"
              />
            </div>
          </div>

          {/* Footer */}
          <p className="text-blue-300/40 text-sm">
            © {new Date().getFullYear()} HealthFirst Clinic. Secure & HIPAA-aware.
          </p>
        </div>
      </div>

      {/* Right Panel — Login Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12 bg-background">
        <div className="w-full max-w-[420px]">
          {/* Mobile logo */}
          <div className="flex items-center gap-3 mb-8 lg:hidden">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <Heart className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-lg font-bold">HealthFirst</h1>
              <p className="text-xs text-muted-foreground -mt-0.5">Clinic Management</p>
            </div>
          </div>

          {/* Welcome text */}
          <div className="mb-8">
            <h2 className="text-2xl font-bold tracking-tight">Welcome back</h2>
            <p className="text-muted-foreground mt-1.5">
              Sign in to access your clinic dashboard
            </p>
          </div>

          {/* Login Card */}
          <Card className="border-0 shadow-none sm:border sm:shadow-sm">
            <CardContent className="p-0 sm:p-6">
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                {/* Email Field */}
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-sm font-medium">
                    Email Address
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="doctor@healthfirst.com"
                      className="pl-10 h-11"
                      autoComplete="email"
                      disabled={isSubmitting}
                      {...register('email')}
                    />
                  </div>
                  {errors.email && (
                    <p className="text-sm text-destructive">{errors.email.message}</p>
                  )}
                </div>

                {/* Password Field */}
                <div className="space-y-2">
                  <Label htmlFor="password" className="text-sm font-medium">
                    Password
                  </Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Enter your password"
                      className="pl-10 pr-10 h-11"
                      autoComplete="current-password"
                      disabled={isSubmitting}
                      {...register('password')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      tabIndex={-1}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="text-sm text-destructive">{errors.password.message}</p>
                  )}
                </div>

                {/* Submit Button */}
                <Button
                  type="submit"
                  className="w-full h-11 text-sm font-medium"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    'Sign in'
                  )}
                </Button>
              </form>

              {/* Demo credentials hint */}
              <div className="mt-6 p-4 rounded-lg bg-muted/50 border border-border/50">
                <p className="text-xs font-medium text-muted-foreground mb-2">
                  Demo Credentials
                </p>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p>
                    <span className="font-medium text-foreground">Doctor:</span>{' '}
                    doctor@healthfirst.com
                  </p>
                  <p>
                    <span className="font-medium text-foreground">Receptionist:</span>{' '}
                    reception@healthfirst.com
                  </p>
                  <p>
                    <span className="font-medium text-foreground">Password:</span>{' '}
                    password123
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Bottom text */}
          <p className="text-center text-xs text-muted-foreground mt-6">
            Protected by end-to-end encryption.
            <br />
            Only authorized clinic staff can access this portal.
          </p>
        </div>
      </div>
    </div>
  );
}

function FeatureItem({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-4 group">
      <div className="w-10 h-10 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-blue-300 shrink-0 group-hover:bg-white/10 transition-colors">
        {icon}
      </div>
      <div>
        <p className="text-sm font-semibold text-white/90">{title}</p>
        <p className="text-sm text-blue-200/50">{description}</p>
      </div>
    </div>
  );
}
