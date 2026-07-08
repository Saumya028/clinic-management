'use client';

// =============================================
// Reports & Clinical Follow-ups Dashboard
// Route: /reception/reports
//
// A full analytics page with:
//   • 4 overview stat cards
//   • Monthly appointment trend bar chart
//   • Specialty distribution donut chart
//   • Follow-up patient queue table with WhatsApp action
// =============================================

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Users,
  CheckCircle2,
  XCircle,
  CalendarClock,
  TrendingUp,
  Stethoscope,
  MessageCircle,
  AlertTriangle,
  RefreshCw,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  Activity,
} from 'lucide-react';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface MonthlyTrendPoint {
  month: string;
  monthNumber: number;
  total: number;
  completed: number;
  cancelled: number;
}

interface SpecialtyDistributionPoint {
  specialty: string;
  count: number;
  percentage: number;
}

interface ReportsStats {
  todayAppointments: number;
  completedToday: number;
  cancelledToday: number;
  totalPatients: number;
  upcomingAppointments: number;
  cancellationRateToday: number;
  completionRateToday: number;
  monthlyTrends: MonthlyTrendPoint[];
  specialtyDistribution: SpecialtyDistributionPoint[];
  pendingFollowups: number;
  newPatientsThisMonth: number;
  avgDailyAppointmentsThisMonth: number;
}

interface FollowupItem {
  id: string;
  followupDate: string;
  isOverdue: boolean;
  daysUntilFollowup: number;
  reason: string | null;
  status: string;
  patient: {
    id: string;
    fullName: string;
    phone: string;
    email: string | null;
  };
  doctor: {
    id: string;
    fullName: string;
    specialization: string | null;
  };
  lastAppointment: {
    id: string;
    date: string;
    time: string;
  } | null;
}

// ---------------------------------------------------------------------------
// Pure helpers (no React — safe to define at module level)
// ---------------------------------------------------------------------------

function formatDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('91') && digits.length === 12) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return phone;
}

function whatsappLink(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

const SPECIALTY_COLORS = [
  'bg-blue-500',
  'bg-violet-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-cyan-500',
  'bg-indigo-500',
  'bg-pink-500',
];

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

// ── Skeleton loaders ───────────────────────────────────────────────────────

function StatCardSkeleton() {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div className="space-y-2 flex-1">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="w-10 h-10 rounded-lg shrink-0" />
        </div>
      </CardContent>
    </Card>
  );
}

function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-2">
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-8 w-28 rounded-md" />
        </div>
      ))}
    </div>
  );
}

// ── Stat Card ──────────────────────────────────────────────────────────────

interface StatCardProps {
  title: string;
  value: number | string;
  subtitle?: string;
  icon: React.ReactNode;
  iconClass: string;
  trend?: { value: number; positive: boolean; label: string };
}

function StatCard({ title, value, subtitle, icon, iconClass, trend }: StatCardProps) {
  return (
    <Card className="overflow-hidden transition-all duration-200 hover:shadow-md group">
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div className="space-y-1.5 flex-1 min-w-0">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider truncate">
              {title}
            </p>
            <p className="text-2xl font-bold tracking-tight">{value}</p>
            {subtitle && (
              <p className="text-xs text-muted-foreground">{subtitle}</p>
            )}
            {trend && (
              <p
                className={cn(
                  'text-xs font-medium flex items-center gap-1',
                  trend.positive ? 'text-emerald-600' : 'text-rose-500'
                )}
              >
                {trend.positive ? (
                  <ArrowUpRight className="w-3 h-3" />
                ) : (
                  <ArrowDownRight className="w-3 h-3" />
                )}
                {Math.abs(trend.value)}% {trend.label}
              </p>
            )}
          </div>
          <div
            className={cn(
              'w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110',
              iconClass
            )}
          >
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Monthly Trend Bar Chart (pure CSS/SVG — no extra charting lib) ─────────

function MonthlyTrendChart({ data }: { data: MonthlyTrendPoint[] }) {
  const currentMonth = new Date().getMonth() + 1;
  const maxTotal = Math.max(...data.map((d) => d.total), 1);

  return (
    <div className="space-y-4">
      {/* Bar chart */}
      <div className="flex items-end gap-1.5 h-40">
        {data.map((point) => {
          const totalPct = (point.total / maxTotal) * 100;
          const completedPct = point.total > 0 ? (point.completed / point.total) * 100 : 0;
          const cancelledPct = point.total > 0 ? (point.cancelled / point.total) * 100 : 0;
          const isCurrentMonth = point.monthNumber === currentMonth;

          return (
            <div
              key={point.monthNumber}
              className="flex-1 flex flex-col items-center gap-1 group/bar"
            >
              {/* Tooltip on hover */}
              <div className="relative flex flex-col items-center" style={{ height: '100%', width: '100%' }}>
                {/* Bar wrapper — positioned at bottom */}
                <div className="w-full flex flex-col justify-end h-full">
                  {/* Stacked bar */}
                  <div
                    className="w-full rounded-t-sm overflow-hidden transition-all duration-500"
                    style={{ height: `${Math.max(totalPct, point.total > 0 ? 4 : 0)}%` }}
                  >
                    {/* Cancelled portion (top of stack) */}
                    {cancelledPct > 0 && (
                      <div
                        className="w-full bg-rose-400"
                        style={{ height: `${cancelledPct}%` }}
                      />
                    )}
                    {/* Completed portion */}
                    <div
                      className={cn(
                        'w-full',
                        isCurrentMonth ? 'bg-blue-600' : 'bg-blue-400/70'
                      )}
                      style={{ height: `${100 - cancelledPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Month label */}
              <span
                className={cn(
                  'text-[9px] font-medium transition-colors',
                  isCurrentMonth
                    ? 'text-blue-600 font-bold'
                    : 'text-muted-foreground'
                )}
              >
                {point.month}
              </span>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-blue-500 inline-block" />
          Appointments
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-400 inline-block" />
          Cancelled / No-show
        </span>
      </div>

      {/* Summary row */}
      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border">
        {data
          .filter((d) => d.monthNumber <= new Date().getMonth() + 1)
          .slice(-3)
          .map((d) => (
            <div key={d.monthNumber} className="text-center">
              <p className="text-base font-semibold">{d.total}</p>
              <p className="text-[10px] text-muted-foreground">{d.month}</p>
            </div>
          ))}
      </div>
    </div>
  );
}

// ── Specialty Donut / Bar Chart ────────────────────────────────────────────

function SpecialtyChart({ data }: { data: SpecialtyDistributionPoint[] }) {
  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
        <Stethoscope className="w-8 h-8 mb-2 opacity-30" />
        <p className="text-sm">No consultation data yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {data.map((item, index) => (
        <div key={item.specialty} className="space-y-1.5">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={cn(
                  'w-2.5 h-2.5 rounded-full shrink-0',
                  SPECIALTY_COLORS[index % SPECIALTY_COLORS.length]
                )}
              />
              <span className="truncate font-medium text-foreground">{item.specialty}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0 ml-2">
              <span className="text-xs text-muted-foreground">{item.count} cases</span>
              <span className="text-xs font-semibold w-8 text-right">{item.percentage}%</span>
            </div>
          </div>
          <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-700',
                SPECIALTY_COLORS[index % SPECIALTY_COLORS.length]
              )}
              style={{ width: `${item.percentage}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Follow-up Row Urgency Badge ────────────────────────────────────────────

function UrgencyBadge({ daysUntil }: { daysUntil: number }) {
  if (daysUntil < 0) {
    return (
      <Badge variant="destructive" className="gap-1 text-[10px]">
        <AlertTriangle className="w-2.5 h-2.5" />
        Overdue {Math.abs(daysUntil)}d
      </Badge>
    );
  }
  if (daysUntil === 0) {
    return (
      <Badge className="gap-1 text-[10px] bg-amber-500 text-white hover:bg-amber-500">
        <Clock className="w-2.5 h-2.5" />
        Today
      </Badge>
    );
  }
  if (daysUntil <= 3) {
    return (
      <Badge className="gap-1 text-[10px] bg-amber-100 text-amber-700 hover:bg-amber-100 border border-amber-200">
        <Clock className="w-2.5 h-2.5" />
        In {daysUntil}d
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="gap-1 text-[10px]">
      <CalendarClock className="w-2.5 h-2.5" />
      In {daysUntil}d
    </Badge>
  );
}

// ---------------------------------------------------------------------------
// Main Page Component
// ---------------------------------------------------------------------------

export default function ReportsPage() {
  const [stats, setStats] = useState<ReportsStats | null>(null);
  const [followups, setFollowups] = useState<FollowupItem[]>([]);
  const [statsLoading, setStatsLoading] = useState(true);
  const [followupsLoading, setFollowupsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [sendingReminder, setSendingReminder] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'followups'>('overview');

  // ── Fetch stats ──────────────────────────────────────────────────────────
  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError(null);
    try {
      const res = await fetch('/api/dashboard/stats');
      const json = await res.json() as { success: boolean; data?: ReportsStats; error?: string };
      if (!json.success) throw new Error(json.error ?? 'Failed to load stats');
      setStats(json.data ?? null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setStatsError(message);
      toast.error('Could not load report data');
    } finally {
      setStatsLoading(false);
    }
  }, []);

  // ── Fetch follow-ups ─────────────────────────────────────────────────────
  const fetchFollowups = useCallback(async () => {
    setFollowupsLoading(true);
    try {
      const res = await fetch('/api/followups?status=scheduled&limit=50');
      const json = await res.json() as {
        success: boolean;
        data?: FollowupItem[];
        error?: string;
      };
      if (!json.success) throw new Error(json.error ?? 'Failed to load follow-ups');
      setFollowups(json.data ?? []);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      toast.error(message);
    } finally {
      setFollowupsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
    fetchFollowups();
  }, [fetchStats, fetchFollowups]);

  // ── WhatsApp reminder handler ─────────────────────────────────────────────
  const handleSendReminder = async (item: FollowupItem) => {
    setSendingReminder(item.id);
    const clinicName = process.env.NEXT_PUBLIC_APP_NAME || 'HealthFirst Clinic';

    const message =
      `Hello ${item.patient.fullName.split(' ')[0]}! 👋\n\n` +
      `This is a friendly reminder from *${clinicName}* that you have a follow-up appointment scheduled with *Dr. ${item.doctor.fullName}* ` +
      `${item.doctor.specialization ? `(${item.doctor.specialization}) ` : ''}` +
      `on *${formatDate(item.followupDate)}*.\n\n` +
      (item.reason ? `Reason: _${item.reason}_\n\n` : '') +
      `Please call us or reply here if you need to reschedule. See you soon! 🏥`;

    const url = whatsappLink(item.patient.phone, message);
    window.open(url, '_blank', 'noopener,noreferrer');

    // Small delay for UX feedback
    await new Promise((r) => setTimeout(r, 600));
    setSendingReminder(null);
    toast.success(`WhatsApp opened for ${item.patient.fullName}`);
  };

  // ── Loading state ─────────────────────────────────────────────────────────
  if (statsLoading) {
    return (
      <div className="space-y-6">
        {/* Page header skeleton */}
        <div className="space-y-1">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-64" />
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <StatCardSkeleton key={i} />)}
        </div>

        {/* Chart panels */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <Skeleton className="h-72 rounded-xl" />
          </div>
          <Skeleton className="h-72 rounded-xl" />
        </div>

        {/* Follow-up table */}
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  // ── Error state ───────────────────────────────────────────────────────────
  if (statsError) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center">
          <XCircle className="w-6 h-6 text-destructive" />
        </div>
        <div className="text-center">
          <p className="font-semibold">Failed to load report data</p>
          <p className="text-sm text-muted-foreground mt-1">{statsError}</p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchStats} className="gap-2">
          <RefreshCw className="w-4 h-4" />
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      {/* ── Page Header ────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Reports & Analytics</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Clinical insights and follow-up management for{' '}
            <span className="font-medium">{new Date().getFullYear()}</span>
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="gap-2 shrink-0"
          onClick={() => { fetchStats(); fetchFollowups(); }}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </Button>
      </div>

      {/* ── Tabs ───────────────────────────────────────────────────────── */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as typeof activeTab)}
        className="space-y-6"
      >
        <TabsList className="h-9">
          <TabsTrigger value="overview" className="gap-2 text-xs">
            <Activity className="w-3.5 h-3.5" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="followups" className="gap-2 text-xs">
            <CalendarClock className="w-3.5 h-3.5" />
            Follow-up Queue
            {(stats?.pendingFollowups ?? 0) > 0 && (
              <span className="ml-0.5 bg-rose-500 text-white rounded-full text-[9px] leading-none px-1.5 py-0.5 font-bold">
                {stats?.pendingFollowups}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        {/* ── OVERVIEW TAB ─────────────────────────────────────────────── */}
        <TabsContent value="overview" className="space-y-6 mt-0">

          {/* ── Stat Cards Row ──────────────────────────────────────────── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              title="Total Patients"
              value={stats?.totalPatients ?? 0}
              subtitle={`+${stats?.newPatientsThisMonth ?? 0} this month`}
              icon={<Users className="w-5 h-5" />}
              iconClass="bg-blue-100 text-blue-600"
              trend={
                (stats?.newPatientsThisMonth ?? 0) > 0
                  ? { value: 0, positive: true, label: 'new this month' }
                  : undefined
              }
            />

            <StatCard
              title="Completed Today"
              value={stats?.completedToday ?? 0}
              subtitle={`of ${stats?.todayAppointments ?? 0} scheduled`}
              icon={<CheckCircle2 className="w-5 h-5" />}
              iconClass="bg-emerald-100 text-emerald-600"
              trend={
                (stats?.completionRateToday ?? 0) > 0
                  ? {
                      value: stats?.completionRateToday ?? 0,
                      positive: true,
                      label: 'completion rate',
                    }
                  : undefined
              }
            />

            <StatCard
              title="Cancelled / No-show"
              value={stats?.cancelledToday ?? 0}
              subtitle={`${stats?.cancellationRateToday ?? 0}% cancellation rate`}
              icon={<XCircle className="w-5 h-5" />}
              iconClass="bg-rose-100 text-rose-500"
              trend={
                (stats?.cancellationRateToday ?? 0) > 20
                  ? {
                      value: stats?.cancellationRateToday ?? 0,
                      positive: false,
                      label: 'cancellations today',
                    }
                  : undefined
              }
            />

            <StatCard
              title="Pending Follow-ups"
              value={stats?.pendingFollowups ?? 0}
              subtitle={`${stats?.upcomingAppointments ?? 0} upcoming this week`}
              icon={<CalendarClock className="w-5 h-5" />}
              iconClass="bg-amber-100 text-amber-600"
            />
          </div>

          {/* ── Chart Panels Row ────────────────────────────────────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* Monthly Trend — 2/3 width */}
            <Card className="lg:col-span-2">
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-blue-600" />
                      Monthly Appointment Trends
                    </CardTitle>
                    <CardDescription className="text-xs mt-0.5">
                      Appointment volume by month — {new Date().getFullYear()}
                    </CardDescription>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-bold">
                      {stats?.avgDailyAppointmentsThisMonth ?? 0}
                    </p>
                    <p className="text-[10px] text-muted-foreground">avg/day this month</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {(stats?.monthlyTrends?.length ?? 0) > 0 ? (
                  <MonthlyTrendChart data={stats!.monthlyTrends} />
                ) : (
                  <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
                    <TrendingUp className="w-8 h-8 mb-2 opacity-30" />
                    <p className="text-sm">No appointment data for this year yet</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Specialty Distribution — 1/3 width */}
            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-base flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-violet-600" />
                  Specialty Breakdown
                </CardTitle>
                <CardDescription className="text-xs">
                  Consultations by medical specialty
                </CardDescription>
              </CardHeader>
              <CardContent>
                <SpecialtyChart data={stats?.specialtyDistribution ?? []} />
              </CardContent>
            </Card>
          </div>

          {/* ── Quick Stats Row ─────────────────────────────────────────── */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Completion rate progress card */}
            <Card>
              <CardContent className="p-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Completion Rate Today
                    </p>
                    <span className="text-xs font-bold text-emerald-600">
                      {stats?.completionRateToday ?? 0}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-700"
                      style={{ width: `${stats?.completionRateToday ?? 0}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {stats?.completedToday ?? 0} of {stats?.todayAppointments ?? 0} appointments
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Upcoming 7-day pipeline */}
            <Card>
              <CardContent className="p-5">
                <div className="flex items-start justify-between">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Upcoming (7 days)
                    </p>
                    <p className="text-2xl font-bold">{stats?.upcomingAppointments ?? 0}</p>
                    <p className="text-xs text-muted-foreground">scheduled appointments</p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center">
                    <ChevronRight className="w-5 h-5" />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* New patients this month */}
            <Card>
              <CardContent className="p-5">
                <div className="flex items-start justify-between">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      New Patients
                    </p>
                    <p className="text-2xl font-bold">{stats?.newPatientsThisMonth ?? 0}</p>
                    <p className="text-xs text-muted-foreground">registered this month</p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-teal-100 text-teal-600 flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ── FOLLOW-UPS TAB ───────────────────────────────────────────── */}
        <TabsContent value="followups" className="space-y-4 mt-0">

          {/* Header row */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Follow-up Registry Queue</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Patients due for a scheduled follow-up check-up
              </p>
            </div>
            {followups.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {followups.length} pending
              </Badge>
            )}
          </div>

          <Card>
            <CardContent className="p-0">
              {followupsLoading ? (
                <div className="p-6">
                  <TableSkeleton rows={6} />
                </div>
              ) : followups.length === 0 ? (
                /* Empty state */
                <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
                  <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                  </div>
                  <div className="text-center">
                    <p className="font-medium text-foreground text-sm">All caught up!</p>
                    <p className="text-xs mt-1">No pending follow-ups scheduled.</p>
                  </div>
                </div>
              ) : (
                /* Table */
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="pl-5 text-xs">Patient</TableHead>
                        <TableHead className="text-xs">Phone</TableHead>
                        <TableHead className="text-xs">Assigned Doctor</TableHead>
                        <TableHead className="text-xs">Last Seen</TableHead>
                        <TableHead className="text-xs">Follow-up Date</TableHead>
                        <TableHead className="text-xs">Status</TableHead>
                        <TableHead className="text-xs text-right pr-5">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {followups.map((item) => (
                        <TableRow
                          key={item.id}
                          className={cn(
                            item.isOverdue && 'bg-rose-50/60 hover:bg-rose-50 dark:bg-rose-950/20 dark:hover:bg-rose-950/30'
                          )}
                        >
                          {/* Patient */}
                          <TableCell className="pl-5">
                            <div className="space-y-0.5">
                              <p className="font-medium text-sm leading-tight">
                                {item.patient.fullName}
                              </p>
                              {item.reason && (
                                <p className="text-[11px] text-muted-foreground truncate max-w-[160px]">
                                  {item.reason}
                                </p>
                              )}
                            </div>
                          </TableCell>

                          {/* Phone */}
                          <TableCell>
                            <span className="text-sm font-mono text-muted-foreground">
                              {formatPhone(item.patient.phone)}
                            </span>
                          </TableCell>

                          {/* Doctor */}
                          <TableCell>
                            <div className="space-y-0.5">
                              <p className="text-sm font-medium">Dr. {item.doctor.fullName}</p>
                              {item.doctor.specialization && (
                                <p className="text-[11px] text-muted-foreground">
                                  {item.doctor.specialization}
                                </p>
                              )}
                            </div>
                          </TableCell>

                          {/* Last seen */}
                          <TableCell>
                            <span className="text-sm text-muted-foreground">
                              {item.lastAppointment
                                ? formatDate(item.lastAppointment.date)
                                : '—'}
                            </span>
                          </TableCell>

                          {/* Follow-up date */}
                          <TableCell>
                            <span className={cn(
                              'text-sm font-medium',
                              item.isOverdue && 'text-rose-600'
                            )}>
                              {formatDate(item.followupDate)}
                            </span>
                          </TableCell>

                          {/* Urgency badge */}
                          <TableCell>
                            <UrgencyBadge daysUntil={item.daysUntilFollowup} />
                          </TableCell>

                          {/* WhatsApp reminder action */}
                          <TableCell className="text-right pr-5">
                            <Button
                              id={`reminder-${item.id}`}
                              size="sm"
                              variant="outline"
                              className="gap-1.5 text-xs h-8 border-green-200 text-green-700 hover:bg-green-50 hover:border-green-300 dark:border-green-900 dark:text-green-400 dark:hover:bg-green-950/30"
                              disabled={sendingReminder === item.id}
                              onClick={() => handleSendReminder(item)}
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              {sendingReminder === item.id ? 'Opening…' : 'WhatsApp'}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Overdue summary alert */}
          {followups.some((f) => f.isOverdue) && (
            <div className="flex items-start gap-3 p-4 rounded-lg bg-rose-50 border border-rose-200 dark:bg-rose-950/20 dark:border-rose-900">
              <AlertTriangle className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-rose-700 dark:text-rose-400">
                  {followups.filter((f) => f.isOverdue).length} overdue follow-up
                  {followups.filter((f) => f.isOverdue).length > 1 ? 's' : ''} need attention
                </p>
                <p className="text-xs text-rose-600/80 dark:text-rose-500/80 mt-0.5">
                  Use the WhatsApp button to send reminders directly to patients.
                </p>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
