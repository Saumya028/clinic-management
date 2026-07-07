'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Phone,
  User,
  Stethoscope,
  CheckCircle,
  Pill,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ConsultationForm } from '@/components/dashboard/consultation-form';
import { PrescriptionBuilder } from '@/components/dashboard/prescription-builder';
import {
  getInitials,
  formatDate,
  formatTime,
  getStatusLabel,
} from '@/lib/utils';
import type { ConsultationFormData } from '@/types';

interface ConsultationData {
  id: string;
  symptoms: string | null;
  diagnosis: string | null;
  notes: string | null;
  vitals: Record<string, string>;
  status: string;
  started_at: string;
  completed_at: string | null;
  appointments: {
    id: string;
    appointment_date: string;
    appointment_time: string;
    status: string;
    reason: string | null;
    patients: {
      id: string;
      full_name: string;
      phone: string;
      email: string | null;
      date_of_birth: string | null;
      gender: string | null;
      blood_group: string | null;
      medical_history: string | null;
      allergies: string | null;
    };
  };
  doctors: {
    specialization: string | null;
    users: { full_name: string };
  };
  prescriptions: Array<{
    id: string;
    diagnosis_summary: string | null;
    prescription_items: Array<{
      medicine_name: string;
      dosage: string | null;
      frequency: string | null;
      duration: string | null;
      timing: string | null;
    }>;
  }>;
}

export default function ConsultationPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [consultation, setConsultation] = useState<ConsultationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [prescriptionSaving, setPrescriptionSaving] = useState(false);

  const fetchConsultation = useCallback(async () => {
    try {
      const res = await fetch(`/api/consultations/${id}`);
      const data = await res.json();

      if (!data.success) {
        toast.error(data.error || 'Consultation not found');
        router.back();
        return;
      }

      setConsultation(data.data);
    } catch {
      toast.error('Failed to load consultation');
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    fetchConsultation();
  }, [fetchConsultation]);

  const handleSave = async (data: ConsultationFormData) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/consultations/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await res.json();

      if (!result.success) {
        toast.error(result.error || 'Failed to save');
        return;
      }

      toast.success('Consultation saved');
      fetchConsultation();
    } catch {
      toast.error('Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async () => {
    setCompleting(true);
    try {
      const res = await fetch(`/api/consultations/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'completed' }),
      });
      const result = await res.json();

      if (!result.success) {
        toast.error(result.error || 'Failed to complete');
        return;
      }

      toast.success('Consultation completed!');
      router.push('/doctor');
    } catch {
      toast.error('Failed to complete');
    } finally {
      setCompleting(false);
    }
  };

  const handlePrescription = async (data: {
    diagnosis_summary: string;
    additional_instructions: string;
    items: Array<{
      medicine_name: string;
      dosage: string;
      frequency: string;
      duration: string;
      timing: string;
      instructions: string;
    }>;
  }) => {
    if (!consultation) return;

    setPrescriptionSaving(true);
    try {
      const res = await fetch('/api/prescriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consultation_id: consultation.id,
          ...data,
        }),
      });
      const result = await res.json();

      if (!result.success) {
        toast.error(result.error || 'Failed to save prescription');
        return;
      }

      toast.success('Prescription saved!');
      fetchConsultation();
    } catch {
      toast.error('Failed to save prescription');
    } finally {
      setPrescriptionSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-64 rounded-xl lg:col-span-2" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!consultation) return null;

  const patient = consultation.appointments.patients;
  const appt = consultation.appointments;
  const isCompleted = consultation.status === 'completed';
  const hasPrescription = consultation.prescriptions?.length > 0;

  return (
    <div className="space-y-6">
      {/* Back button + Title */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Consultation</h1>
            <p className="text-sm text-muted-foreground">
              {formatDate(appt.appointment_date, 'long')} at {formatTime(appt.appointment_time)}
            </p>
          </div>
        </div>
        <Badge
          variant={isCompleted ? 'secondary' : 'default'}
          className="text-xs"
        >
          {getStatusLabel(consultation.status)}
        </Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content — Left */}
        <div className="lg:col-span-2 space-y-6">
          <Tabs defaultValue="consultation">
            <TabsList>
              <TabsTrigger value="consultation" className="gap-1.5">
                <Stethoscope className="w-3.5 h-3.5" />
                Consultation
              </TabsTrigger>
              <TabsTrigger value="prescription" className="gap-1.5">
                <Pill className="w-3.5 h-3.5" />
                Prescription
                {hasPrescription && (
                  <CheckCircle className="w-3 h-3 text-emerald-600" />
                )}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="consultation" className="mt-4">
              {isCompleted ? (
                <Card>
                  <CardContent className="p-6 space-y-4">
                    {consultation.symptoms && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Symptoms</p>
                        <p className="text-sm mt-1">{consultation.symptoms}</p>
                      </div>
                    )}
                    {consultation.diagnosis && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Diagnosis</p>
                        <p className="text-sm mt-1">{consultation.diagnosis}</p>
                      </div>
                    )}
                    {consultation.notes && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Notes</p>
                        <p className="text-sm mt-1">{consultation.notes}</p>
                      </div>
                    )}
                    {Object.keys(consultation.vitals).length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Vitals</p>
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(consultation.vitals).map(([key, value]) => (
                            value && (
                              <Badge key={key} variant="outline" className="text-xs capitalize">
                                {key}: {value}
                              </Badge>
                            )
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ) : (
                <ConsultationForm
                  defaultValues={{
                    symptoms: consultation.symptoms || undefined,
                    diagnosis: consultation.diagnosis || undefined,
                    notes: consultation.notes || undefined,
                    vitals: consultation.vitals as ConsultationFormData['vitals'],
                  }}
                  onSubmit={handleSave}
                  onComplete={handleComplete}
                  isSaving={saving}
                  isLoading={completing}
                />
              )}
            </TabsContent>

            <TabsContent value="prescription" className="mt-4">
              {hasPrescription ? (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-emerald-600" />
                      Prescription Saved
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {consultation.prescriptions[0]?.diagnosis_summary && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">Diagnosis</p>
                        <p className="text-sm">{consultation.prescriptions[0].diagnosis_summary}</p>
                      </div>
                    )}
                    <Separator />
                    <div className="space-y-2">
                      {consultation.prescriptions[0]?.prescription_items?.map((item, i) => (
                        <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
                          <span className="text-xs font-bold text-muted-foreground mt-0.5">
                            {i + 1}.
                          </span>
                          <div>
                            <p className="text-sm font-medium">{item.medicine_name}</p>
                            <p className="text-xs text-muted-foreground">
                              {[item.dosage, item.frequency, item.duration, item.timing]
                                .filter(Boolean)
                                .join(' • ')}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ) : isCompleted ? (
                <div className="text-center py-12 text-muted-foreground text-sm">
                  No prescription was created for this consultation
                </div>
              ) : (
                <PrescriptionBuilder
                  onSubmit={handlePrescription}
                  isLoading={prescriptionSaving}
                  defaultDiagnosis={consultation.diagnosis || ''}
                />
              )}
            </TabsContent>
          </Tabs>
        </div>

        {/* Patient Info — Right Sidebar */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <User className="w-4 h-4" />
                Patient Info
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarFallback className="text-xs font-semibold bg-primary/10 text-primary">
                    {getInitials(patient.full_name)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="text-sm font-semibold">{patient.full_name}</p>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Phone className="w-3 h-3" />
                    {patient.phone}
                  </div>
                </div>
              </div>
              <Separator />
              <div className="space-y-2 text-xs">
                {patient.gender && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Gender</span>
                    <span className="capitalize font-medium">{patient.gender}</span>
                  </div>
                )}
                {patient.date_of_birth && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">DOB</span>
                    <span className="font-medium">{formatDate(patient.date_of_birth)}</span>
                  </div>
                )}
                {patient.blood_group && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Blood Group</span>
                    <span className="font-medium">{patient.blood_group}</span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {patient.medical_history && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Medical History</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground whitespace-pre-wrap">
                  {patient.medical_history}
                </p>
              </CardContent>
            </Card>
          )}

          {patient.allergies && (
            <Card className="border-red-200/50">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-red-600">⚠ Allergies</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-red-600/80 whitespace-pre-wrap">
                  {patient.allergies}
                </p>
              </CardContent>
            </Card>
          )}

          {appt.reason && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Reason for Visit</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">{appt.reason}</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
