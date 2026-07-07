'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Stethoscope,
  Users,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { StatsCard } from '@/components/dashboard/stats-card';
import { AppointmentCard } from '@/components/dashboard/appointment-card';

interface DashboardStats {
  todayAppointments: number;
  completedToday: number;
  waitingPatients: number;
  inConsultation: number;
  cancelledToday: number;
  totalPatients: number;
  upcomingAppointments: number;
}

interface Appointment {
  id: string;
  appointment_time: string;
  end_time: string | null;
  status: string;
  reason: string | null;
  patients: { id: string; full_name: string; phone: string };
  doctors: { specialization: string | null; users: { full_name: string } };
}

export default function DoctorDashboard() {
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);

  const today = new Date().toISOString().split('T')[0];

  const fetchData = useCallback(async () => {
    try {
      const [statsRes, apptsRes] = await Promise.all([
        fetch('/api/dashboard/stats'),
        fetch(`/api/appointments?date=${today}&limit=50`),
      ]);

      const statsData = await statsRes.json();
      const apptsData = await apptsRes.json();

      if (statsData.success) setStats(statsData.data);
      if (apptsData.success) setAppointments(apptsData.data);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleStartConsultation = async (appointmentId: string) => {
    try {
      const res = await fetch('/api/consultations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appointment_id: appointmentId }),
      });
      const data = await res.json();

      if (!data.success) {
        toast.error(data.error || 'Failed to start consultation');
        return;
      }

      toast.success('Consultation started');
      router.push(`/doctor/consultation/${data.data.id}`);
    } catch {
      toast.error('Failed to start consultation');
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    try {
      const res = await fetch(`/api/appointments/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();

      if (!data.success) {
        toast.error(data.error || 'Failed to update');
        return;
      }

      toast.success('Status updated');
      fetchData();
    } catch {
      toast.error('Failed to update');
    }
  };

  // Separate appointments
  const waitingAppts = appointments.filter((a) =>
    ['scheduled', 'confirmed', 'arrived'].includes(a.status)
  );
  const activeAppts = appointments.filter((a) => a.status === 'in_consultation');
  const completedAppts = appointments.filter((a) => a.status === 'completed');

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="Today's Patients"
          value={stats?.todayAppointments ?? 0}
          icon={<CalendarDays className="w-5 h-5" />}
          iconClassName="bg-blue-100 text-blue-600"
        />
        <StatsCard
          title="Waiting"
          value={stats?.waitingPatients ?? 0}
          icon={<Clock className="w-5 h-5" />}
          iconClassName="bg-amber-100 text-amber-600"
        />
        <StatsCard
          title="In Consultation"
          value={stats?.inConsultation ?? 0}
          icon={<Stethoscope className="w-5 h-5" />}
          iconClassName="bg-violet-100 text-violet-600"
        />
        <StatsCard
          title="Completed"
          value={stats?.completedToday ?? 0}
          icon={<CheckCircle2 className="w-5 h-5" />}
          iconClassName="bg-emerald-100 text-emerald-600"
        />
      </div>

      {/* Active Consultations */}
      {activeAppts.length > 0 && (
        <Card className="border-violet-200/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-violet-600" />
              Active Consultations
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {activeAppts.map((appt) => (
              <AppointmentCard
                key={appt.id}
                appointment={appt}
                onStatusChange={handleStatusChange}
              />
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Waiting Queue */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              Patient Queue
              <span className="text-xs font-normal text-muted-foreground">
                ({waitingAppts.length})
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 max-h-[500px] overflow-y-auto">
            {waitingAppts.map((appt) => (
              <AppointmentCard
                key={appt.id}
                appointment={appt}
                onStatusChange={handleStatusChange}
                onStartConsultation={handleStartConsultation}
              />
            ))}
            {waitingAppts.length === 0 && (
              <div className="text-center py-8 text-muted-foreground text-sm">
                No patients waiting
              </div>
            )}
          </CardContent>
        </Card>

        {/* Completed */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Completed Today
              <span className="text-xs font-normal text-muted-foreground">
                ({completedAppts.length})
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 max-h-[500px] overflow-y-auto">
            {completedAppts.map((appt) => (
              <AppointmentCard key={appt.id} appointment={appt} />
            ))}
            {completedAppts.length === 0 && (
              <div className="text-center py-8 text-muted-foreground text-sm">
                No completed consultations yet
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
