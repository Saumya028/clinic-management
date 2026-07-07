'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Heart,
  Stethoscope,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  getInitials,
  formatDate,
  formatTime,
  getStatusLabel,
} from '@/lib/utils';

interface PatientDetail {
  patient: {
    id: string;
    full_name: string;
    phone: string;
    email: string | null;
    date_of_birth: string | null;
    gender: string | null;
    blood_group: string | null;
    address: string | null;
    city: string | null;
    medical_history: string | null;
    allergies: string | null;
    notes: string | null;
    created_at: string;
  };
  appointments: Array<{
    id: string;
    appointment_date: string;
    appointment_time: string;
    status: string;
    reason: string | null;
    doctors: {
      specialization: string | null;
      users: { full_name: string };
    };
  }>;
  consultations: Array<{
    id: string;
    symptoms: string | null;
    diagnosis: string | null;
    status: string;
    started_at: string;
    completed_at: string | null;
    vitals: Record<string, string>;
    prescriptions: Array<{
      id: string;
      diagnosis_summary: string | null;
      prescription_items: Array<{
        medicine_name: string;
        dosage: string | null;
        frequency: string | null;
        duration: string | null;
      }>;
    }>;
  }>;
}

export default function PatientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<PatientDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchPatient = useCallback(async () => {
    try {
      const res = await fetch(`/api/patients/${id}`);
      const result = await res.json();

      if (!result.success) {
        toast.error(result.error || 'Patient not found');
        router.back();
        return;
      }

      setData(result.data);
    } catch {
      toast.error('Failed to load patient');
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    fetchPatient();
  }, [fetchPatient]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-48 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (!data) return null;

  const { patient, appointments, consultations } = data;

  const age = patient.date_of_birth
    ? Math.floor(
        (new Date().getTime() - new Date(patient.date_of_birth).getTime()) /
          (365.25 * 24 * 60 * 60 * 1000)
      )
    : null;

  return (
    <div className="space-y-6">
      {/* Back button */}
      <Button variant="ghost" size="sm" className="gap-2" onClick={() => router.back()}>
        <ArrowLeft className="w-4 h-4" />
        Back to Patients
      </Button>

      {/* Patient Header */}
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col sm:flex-row items-start gap-4">
            <Avatar className="h-16 w-16 shrink-0">
              <AvatarFallback className="text-lg font-bold bg-primary/10 text-primary">
                {getInitials(patient.full_name)}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <h1 className="text-xl font-bold">{patient.full_name}</h1>
              <div className="flex flex-wrap items-center gap-3 mt-2 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" />
                  {patient.phone}
                </span>
                {patient.email && (
                  <span className="flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" />
                    {patient.email}
                  </span>
                )}
                {patient.city && (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    {patient.city}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                {patient.gender && (
                  <Badge variant="secondary" className="capitalize text-xs">
                    {patient.gender}
                  </Badge>
                )}
                {age !== null && (
                  <Badge variant="secondary" className="text-xs">
                    {age} years old
                  </Badge>
                )}
                {patient.blood_group && (
                  <Badge variant="outline" className="text-xs">
                    <Heart className="w-3 h-3 mr-1" />
                    {patient.blood_group}
                  </Badge>
                )}
                <Badge variant="outline" className="text-xs">
                  <Calendar className="w-3 h-3 mr-1" />
                  Since {formatDate(patient.created_at)}
                </Badge>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Medical Info */}
      {(patient.medical_history || patient.allergies) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {patient.medical_history && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  Medical History
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                  {patient.medical_history}
                </p>
              </CardContent>
            </Card>
          )}
          {patient.allergies && (
            <Card className="border-red-200/50">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2 text-red-600">
                  <AlertCircle className="w-4 h-4" />
                  Allergies
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-red-600/80 whitespace-pre-wrap">
                  {patient.allergies}
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Tabs: Appointments & Consultations */}
      <Tabs defaultValue="appointments">
        <TabsList>
          <TabsTrigger value="appointments" className="gap-1.5">
            <Calendar className="w-3.5 h-3.5" />
            Appointments ({appointments.length})
          </TabsTrigger>
          <TabsTrigger value="consultations" className="gap-1.5">
            <Stethoscope className="w-3.5 h-3.5" />
            Consultations ({consultations.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="appointments" className="mt-4">
          {appointments.length === 0 ? (
            <p className="text-center py-8 text-sm text-muted-foreground">
              No appointments found
            </p>
          ) : (
            <div className="space-y-3">
              {appointments.map((appt) => (
                <Card key={appt.id}>
                  <CardContent className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="text-center min-w-[80px]">
                        <p className="text-sm font-bold">{formatDate(appt.appointment_date)}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatTime(appt.appointment_time)}
                        </p>
                      </div>
                      <Separator orientation="vertical" className="h-8" />
                      <div>
                        <p className="text-sm font-medium">{appt.doctors.users.full_name}</p>
                        {appt.doctors.specialization && (
                          <p className="text-xs text-muted-foreground">
                            {appt.doctors.specialization}
                          </p>
                        )}
                        {appt.reason && (
                          <p className="text-xs text-muted-foreground italic mt-0.5">
                            {appt.reason}
                          </p>
                        )}
                      </div>
                    </div>
                    <Badge variant="outline" className="text-xs">
                      {getStatusLabel(appt.status)}
                    </Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="consultations" className="mt-4">
          {consultations.length === 0 ? (
            <p className="text-center py-8 text-sm text-muted-foreground">
              No consultation records
            </p>
          ) : (
            <div className="space-y-4">
              {consultations.map((c) => (
                <Card key={c.id}>
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium">
                        {formatDate(c.started_at, 'long')}
                      </p>
                      <Badge
                        variant={c.status === 'completed' ? 'secondary' : 'default'}
                        className="text-xs"
                      >
                        {getStatusLabel(c.status)}
                      </Badge>
                    </div>
                    {c.diagnosis && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">Diagnosis</p>
                        <p className="text-sm">{c.diagnosis}</p>
                      </div>
                    )}
                    {c.symptoms && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">Symptoms</p>
                        <p className="text-sm">{c.symptoms}</p>
                      </div>
                    )}
                    {c.prescriptions?.length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground mb-1">
                          Prescribed Medicines
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {c.prescriptions[0]?.prescription_items?.map((item, i) => (
                            <Badge key={i} variant="outline" className="text-[10px]">
                              {item.medicine_name}
                              {item.dosage ? ` ${item.dosage}` : ''}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
