import { z } from 'zod';

export const createConsultationSchema = z.object({
  appointment_id: z.string().uuid('Invalid appointment'),
  symptoms: z.string().optional().or(z.literal('')),
  diagnosis: z.string().optional().or(z.literal('')),
  notes: z.string().optional().or(z.literal('')),
  vitals: z
    .object({
      bp: z.string().optional().or(z.literal('')),
      temperature: z.string().optional().or(z.literal('')),
      pulse: z.string().optional().or(z.literal('')),
      weight: z.string().optional().or(z.literal('')),
      height: z.string().optional().or(z.literal('')),
      spo2: z.string().optional().or(z.literal('')),
      respiratory_rate: z.string().optional().or(z.literal('')),
    })
    .optional(),
});

export const updateConsultationSchema = z.object({
  symptoms: z.string().optional(),
  diagnosis: z.string().optional(),
  notes: z.string().optional(),
  vitals: z
    .object({
      bp: z.string().optional(),
      temperature: z.string().optional(),
      pulse: z.string().optional(),
      weight: z.string().optional(),
      height: z.string().optional(),
      spo2: z.string().optional(),
      respiratory_rate: z.string().optional(),
    })
    .optional(),
  status: z.enum(['in_progress', 'completed']).optional(),
});

export type CreateConsultationFormData = z.infer<typeof createConsultationSchema>;
export type UpdateConsultationFormData = z.infer<typeof updateConsultationSchema>;
