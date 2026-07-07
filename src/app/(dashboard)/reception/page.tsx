'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Users,
  TrendingUp,
  XCircle,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { StatsCard } from '@/components/dashboard/stats-card';
import { AppointmentCard } from '@/components/dashboard/appointment-card';
import { AppointmentForm } from '@/components/dashboard/appointment-form';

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

export default function ReceptionDashboard() {
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);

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

  const handleStatusChange = async (id: string, status: string) => {
    try {
      const res = await fetch(`/api/appointments/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();

      if (!data.success) {
        toast.error(data.error || 'Failed to update status');
        return;
      }

      toast.success(`Appointment ${status === 'cancelled' ? 'cancelled' : 'updated'}`);
      fetchData();
    } catch {
      toast.error('Failed to update status');
    }
  };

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
      fetchData();
    } catch {
      toast.error('Failed to start consultation');
    }
  };

  const handleBookAppointment = async (formData: {
    patient_id: string;
    doctor_id: string;
    appointment_date: string;
    appointment_time: string;
    reason?: string;
  }) => {
    setBookingLoading(true);
    try {
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      const data = await res.json();

      if (!data.success) {
        toast.error(data.error || 'Failed to book appointment');
        return;
      }

      toast.success('Appointment booked successfully!');
      setBookingOpen(false);
      fetchData();
    } catch {
      toast.error('Failed to book appointment');
    } finally {
      setBookingLoading(false);
    }
  };

  // Separate appointments into categories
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
          title="Today's Appointments"
          value={stats?.todayAppointments ?? 0}
          icon={<CalendarDays className="w-5 h-5" />}
          iconClassName="bg-blue-100 text-blue-600"
        />
        <StatsCard
          title="Waiting"
          value={stats?.waitingPatients ?? 0}
          subtitle={stats?.inConsultation ? `${stats.inConsultation} in consultation` : undefined}
          icon={<Clock className="w-5 h-5" />}
          iconClassName="bg-amber-100 text-amber-600"
        />
        <StatsCard
          title="Completed"
          value={stats?.completedToday ?? 0}
          icon={<CheckCircle2 className="w-5 h-5" />}
          iconClassName="bg-emerald-100 text-emerald-600"
        />
        <StatsCard
          title="Total Patients"
          value={stats?.totalPatients ?? 0}
          subtitle={`${stats?.upcomingAppointments ?? 0} upcoming this week`}
          icon={<Users className="w-5 h-5" />}
          iconClassName="bg-violet-100 text-violet-600"
        />
      </div>

      {/* Quick Actions */}
      <div className="flex items-center gap-3">
        <Dialog open={bookingOpen} onOpenChange={setBookingOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="gap-2">
              <Plus className="w-4 h-4" />
              New Appointment
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Book Appointment</DialogTitle>
            </DialogHeader>
            <AppointmentForm
              onSubmit={handleBookAppointment}
              onCancel={() => setBookingOpen(false)}
              isLoading={bookingLoading}
            />
          </DialogContent>
        </Dialog>
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={() => router.push('/reception/patients')}
        >
          <Users className="w-4 h-4" />
          Manage Patients
        </Button>
      </div>

      {/* Today's Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Waiting & Active */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600" />
                Waiting Queue
                <span className="text-xs font-normal text-muted-foreground">
                  ({waitingAppts.length + activeAppts.length})
                </span>
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 max-h-[500px] overflow-y-auto">
            {activeAppts.map((appt) => (
              <AppointmentCard
                key={appt.id}
                appointment={appt}
                showDoctor
                onStatusChange={handleStatusChange}
              />
            ))}
            {waitingAppts.map((appt) => (
              <AppointmentCard
                key={appt.id}
                appointment={appt}
                showDoctor
                onStatusChange={handleStatusChange}
                onStartConsultation={handleStartConsultation}
              />
            ))}
            {waitingAppts.length === 0 && activeAppts.length === 0 && (
              <div className="text-center py-8 text-muted-foreground text-sm">
                No patients in queue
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
              <AppointmentCard
                key={appt.id}
                appointment={appt}
                showDoctor
              />
            ))}
            {completedAppts.length === 0 && (
              <div className="text-center py-8 text-muted-foreground text-sm">
                No completed appointments yet
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
