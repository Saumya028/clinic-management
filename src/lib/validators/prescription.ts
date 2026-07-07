import { z } from 'zod';

const prescriptionItemSchema = z.object({
  medicine_name: z.string().min(1, 'Medicine name is required'),
  dosage: z.string().optional().or(z.literal('')),
  frequency: z.string().optional().or(z.literal('')),
  duration: z.string().optional().or(z.literal('')),
  timing: z.string().optional().or(z.literal('')),
  instructions: z.string().optional().or(z.literal('')),
});

export const createPrescriptionSchema = z.object({
  consultation_id: z.string().uuid('Invalid consultation'),
  diagnosis_summary: z.string().optional().or(z.literal('')),
  additional_instructions: z.string().optional().or(z.literal('')),
  items: z
    .array(prescriptionItemSchema)
    .min(1, 'At least one medicine is required'),
});

export const updatePrescriptionSchema = z.object({
  diagnosis_summary: z.string().optional(),
  additional_instructions: z.string().optional(),
  items: z.array(prescriptionItemSchema).optional(),
});

export type CreatePrescriptionFormData = z.infer<typeof createPrescriptionSchema>;
export type UpdatePrescriptionFormData = z.infer<typeof updatePrescriptionSchema>;
export type PrescriptionItemFormData = z.infer<typeof prescriptionItemSchema>;
