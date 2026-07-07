import { z } from 'zod';

export const createAppointmentSchema = z.object({
  patient_id: z.string().uuid('Invalid patient'),
  doctor_id: z.string().uuid('Invalid doctor'),
  appointment_date: z
    .string()
    .min(1, 'Date is required')
    .refine((val) => {
      const date = new Date(val);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return date >= today;
    }, 'Appointment date cannot be in the past'),
  appointment_time: z
    .string()
    .min(1, 'Time is required')
    .regex(/^\d{2}:\d{2}$/, 'Invalid time format (HH:mm)'),
  reason: z.string().optional().or(z.literal('')),
  notes: z.string().optional().or(z.literal('')),
});

export const updateAppointmentSchema = z.object({
  appointment_date: z.string().optional(),
  appointment_time: z.string().optional(),
  reason: z.string().optional(),
  notes: z.string().optional(),
  status: z
    .enum([
      'scheduled',
      'confirmed',
      'arrived',
      'in_consultation',
      'completed',
      'cancelled',
      'no_show',
    ])
    .optional(),
  cancelled_reason: z.string().optional(),
});

export const appointmentStatusTransitionSchema = z.object({
  status: z.enum([
    'scheduled',
    'confirmed',
    'arrived',
    'in_consultation',
    'completed',
    'cancelled',
    'no_show',
  ]),
  reason: z.string().optional(),
});

export type CreateAppointmentFormData = z.infer<typeof createAppointmentSchema>;
export type UpdateAppointmentFormData = z.infer<typeof updateAppointmentSchema>;
