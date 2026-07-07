'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, Search } from 'lucide-react';
import { createAppointmentSchema, type CreateAppointmentFormData } from '@/lib/validators/appointment';

interface Doctor {
  id: string;
  specialization: string | null;
  slot_duration_minutes: number;
  users: { full_name: string };
}

interface Patient {
  id: string;
  full_name: string;
  phone: string;
}

interface AppointmentFormProps {
  onSubmit: (data: CreateAppointmentFormData) => Promise<void>;
  onCancel?: () => void;
  isLoading?: boolean;
  preselectedPatientId?: string;
}

export function AppointmentForm({
  onSubmit,
  onCancel,
  isLoading,
  preselectedPatientId,
}: AppointmentFormProps) {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [patientSearch, setPatientSearch] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CreateAppointmentFormData>({
    resolver: zodResolver(createAppointmentSchema),
    defaultValues: {
      patient_id: preselectedPatientId || '',
      doctor_id: '',
      appointment_date: '',
      appointment_time: '',
      reason: '',
    },
  });

  const selectedPatientId = watch('patient_id');

  // Load doctors
  useEffect(() => {
    fetch('/api/doctors')
      .then((r) => r.json())
      .then((data) => {
        if (data.success) setDoctors(data.data);
      })
      .catch(console.error);
  }, []);

  // Search patients
  useEffect(() => {
    if (preselectedPatientId) return;
    if (patientSearch.length < 2) {
      setPatients([]);
      return;
    }

    const timeout = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await fetch(`/api/patients?q=${encodeURIComponent(patientSearch)}&limit=10`);
        const data = await res.json();
        if (data.success) setPatients(data.data);
      } catch (err) {
        console.error(err);
      } finally {
        setSearchLoading(false);
      }
    }, 300);

    return () => clearTimeout(timeout);
  }, [patientSearch, preselectedPatientId]);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {/* Patient selection */}
      {!preselectedPatientId && (
        <div className="space-y-1.5">
          <Label>Patient *</Label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search patient by name or phone..."
              className="pl-10"
              value={patientSearch}
              onChange={(e) => setPatientSearch(e.target.value)}
            />
          </div>
          {searchLoading && (
            <p className="text-xs text-muted-foreground">Searching...</p>
          )}
          {patients.length > 0 && !selectedPatientId && (
            <div className="border rounded-lg mt-1 max-h-40 overflow-y-auto">
              {patients.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="w-full text-left px-3 py-2 text-sm hover:bg-accent transition-colors flex items-center justify-between"
                  onClick={() => {
                    setValue('patient_id', p.id);
                    setPatientSearch(p.full_name);
                    setPatients([]);
                  }}
                >
                  <span className="font-medium">{p.full_name}</span>
                  <span className="text-xs text-muted-foreground">{p.phone}</span>
                </button>
              ))}
            </div>
          )}
          {selectedPatientId && (
            <p className="text-xs text-emerald-600">✓ Patient selected</p>
          )}
          {errors.patient_id && (
            <p className="text-xs text-destructive">{errors.patient_id.message}</p>
          )}
        </div>
      )}

      {/* Doctor */}
      <div className="space-y-1.5">
        <Label>Doctor *</Label>
        <Select onValueChange={(val: unknown) => { if (val) setValue('doctor_id', val as string); }}>
          <SelectTrigger>
            <SelectValue placeholder="Select doctor" />
          </SelectTrigger>
          <SelectContent>
            {doctors.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.users.full_name}
                {d.specialization ? ` — ${d.specialization}` : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errors.doctor_id && (
          <p className="text-xs text-destructive">{errors.doctor_id.message}</p>
        )}
      </div>

      {/* Date & Time */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="appt_date">Date *</Label>
          <Input
            id="appt_date"
            type="date"
            min={new Date().toISOString().split('T')[0]}
            {...register('appointment_date')}
          />
          {errors.appointment_date && (
            <p className="text-xs text-destructive">{errors.appointment_date.message}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="appt_time">Time *</Label>
          <Input
            id="appt_time"
            type="time"
            step="900"
            {...register('appointment_time')}
          />
          {errors.appointment_time && (
            <p className="text-xs text-destructive">{errors.appointment_time.message}</p>
          )}
        </div>
      </div>

      {/* Reason */}
      <div className="space-y-1.5">
        <Label htmlFor="appt_reason">Reason for Visit</Label>
        <Textarea
          id="appt_reason"
          placeholder="Brief description of the reason..."
          rows={2}
          {...register('reason')}
        />
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3 pt-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={isLoading}>
          {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
          Book Appointment
        </Button>
      </div>
    </form>
  );
}
