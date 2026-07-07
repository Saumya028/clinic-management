'use client';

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
import { Loader2 } from 'lucide-react';
import { createPatientSchema, type CreatePatientFormData } from '@/lib/validators/patient';

interface PatientFormProps {
  defaultValues?: Partial<CreatePatientFormData>;
  onSubmit: (data: CreatePatientFormData) => Promise<void>;
  onCancel?: () => void;
  isLoading?: boolean;
}

export function PatientForm({ defaultValues, onSubmit, onCancel, isLoading }: PatientFormProps) {
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<CreatePatientFormData>({
    resolver: zodResolver(createPatientSchema),
    defaultValues: {
      full_name: '',
      phone: '',
      email: '',
      ...defaultValues,
    },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Name */}
        <div className="space-y-1.5">
          <Label htmlFor="patient_name">Full Name *</Label>
          <Input
            id="patient_name"
            placeholder="Patient's full name"
            {...register('full_name')}
          />
          {errors.full_name && (
            <p className="text-xs text-destructive">{errors.full_name.message}</p>
          )}
        </div>

        {/* Phone */}
        <div className="space-y-1.5">
          <Label htmlFor="patient_phone">Phone Number *</Label>
          <Input
            id="patient_phone"
            placeholder="+91 98765 43210"
            {...register('phone')}
          />
          {errors.phone && (
            <p className="text-xs text-destructive">{errors.phone.message}</p>
          )}
        </div>

        {/* Email */}
        <div className="space-y-1.5">
          <Label htmlFor="patient_email">Email</Label>
          <Input
            id="patient_email"
            type="email"
            placeholder="patient@email.com"
            {...register('email')}
          />
          {errors.email && (
            <p className="text-xs text-destructive">{errors.email.message}</p>
          )}
        </div>

        {/* Date of Birth */}
        <div className="space-y-1.5">
          <Label htmlFor="patient_dob">Date of Birth</Label>
          <Input
            id="patient_dob"
            type="date"
            {...register('date_of_birth')}
          />
        </div>

        {/* Gender */}
        <div className="space-y-1.5">
          <Label htmlFor="patient_gender">Gender</Label>
          <Select onValueChange={(val: unknown) => { if (val) setValue('gender', val as CreatePatientFormData['gender']); }}>
            <SelectTrigger id="patient_gender">
              <SelectValue placeholder="Select gender" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="male">Male</SelectItem>
              <SelectItem value="female">Female</SelectItem>
              <SelectItem value="other">Other</SelectItem>
              <SelectItem value="prefer_not_to_say">Prefer not to say</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Blood Group */}
        <div className="space-y-1.5">
          <Label htmlFor="patient_blood">Blood Group</Label>
          <Select onValueChange={(val: unknown) => { if (val) setValue('blood_group', val as string); }}>
            <SelectTrigger id="patient_blood">
              <SelectValue placeholder="Select blood group" />
            </SelectTrigger>
            <SelectContent>
              {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                <SelectItem key={bg} value={bg}>{bg}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* City */}
        <div className="space-y-1.5">
          <Label htmlFor="patient_city">City</Label>
          <Input id="patient_city" placeholder="City" {...register('city')} />
        </div>

        {/* Address */}
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="patient_address">Address</Label>
          <Textarea
            id="patient_address"
            placeholder="Full address"
            rows={2}
            {...register('address')}
          />
        </div>

        {/* Medical History */}
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="patient_history">Medical History</Label>
          <Textarea
            id="patient_history"
            placeholder="Known conditions, past surgeries, etc."
            rows={2}
            {...register('medical_history')}
          />
        </div>

        {/* Allergies */}
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="patient_allergies">Allergies</Label>
          <Textarea
            id="patient_allergies"
            placeholder="Drug allergies, food allergies, etc."
            rows={2}
            {...register('allergies')}
          />
        </div>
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
          {defaultValues?.full_name ? 'Update Patient' : 'Add Patient'}
        </Button>
      </div>
    </form>
  );
}
