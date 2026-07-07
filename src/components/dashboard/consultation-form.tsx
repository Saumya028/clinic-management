'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2 } from 'lucide-react';
import type { ConsultationFormData } from '@/types';

interface ConsultationFormProps {
  defaultValues?: Partial<ConsultationFormData>;
  onSubmit: (data: ConsultationFormData) => Promise<void>;
  onComplete?: () => void;
  isLoading?: boolean;
  isSaving?: boolean;
}

export function ConsultationForm({
  defaultValues,
  onSubmit,
  onComplete,
  isLoading,
  isSaving,
}: ConsultationFormProps) {
  const handleFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);

    const data: ConsultationFormData = {
      symptoms: formData.get('symptoms') as string || undefined,
      diagnosis: formData.get('diagnosis') as string || undefined,
      notes: formData.get('notes') as string || undefined,
      vitals: {
        bp: formData.get('bp') as string || undefined,
        temperature: formData.get('temperature') as string || undefined,
        pulse: formData.get('pulse') as string || undefined,
        weight: formData.get('weight') as string || undefined,
        height: formData.get('height') as string || undefined,
        spo2: formData.get('spo2') as string || undefined,
      },
    };

    onSubmit(data);
  };

  return (
    <form onSubmit={handleFormSubmit} className="space-y-6">
      {/* Vitals */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Vitals</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="bp" className="text-xs">Blood Pressure</Label>
              <Input
                id="bp"
                name="bp"
                placeholder="120/80"
                defaultValue={defaultValues?.vitals?.bp}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="temperature" className="text-xs">Temperature (°F)</Label>
              <Input
                id="temperature"
                name="temperature"
                placeholder="98.6"
                defaultValue={defaultValues?.vitals?.temperature}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pulse" className="text-xs">Pulse (bpm)</Label>
              <Input
                id="pulse"
                name="pulse"
                placeholder="72"
                defaultValue={defaultValues?.vitals?.pulse}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weight" className="text-xs">Weight (kg)</Label>
              <Input
                id="weight"
                name="weight"
                placeholder="70"
                defaultValue={defaultValues?.vitals?.weight}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="height" className="text-xs">Height (cm)</Label>
              <Input
                id="height"
                name="height"
                placeholder="170"
                defaultValue={defaultValues?.vitals?.height}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="spo2" className="text-xs">SpO₂ (%)</Label>
              <Input
                id="spo2"
                name="spo2"
                placeholder="98"
                defaultValue={defaultValues?.vitals?.spo2}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Symptoms & Diagnosis */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Clinical Notes</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="symptoms">Symptoms / Chief Complaint</Label>
            <Textarea
              id="symptoms"
              name="symptoms"
              placeholder="Patient's reported symptoms..."
              rows={3}
              defaultValue={defaultValues?.symptoms}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="diagnosis">Diagnosis</Label>
            <Textarea
              id="diagnosis"
              name="diagnosis"
              placeholder="Clinical diagnosis..."
              rows={3}
              defaultValue={defaultValues?.diagnosis}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="notes">Additional Notes</Label>
            <Textarea
              id="notes"
              name="notes"
              placeholder="Any additional observations or instructions..."
              rows={2}
              defaultValue={defaultValues?.notes}
            />
          </div>
        </CardContent>
      </Card>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3">
        <Button type="submit" variant="outline" disabled={isSaving || isLoading}>
          {isSaving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
          Save Progress
        </Button>
        {onComplete && (
          <Button
            type="button"
            onClick={onComplete}
            disabled={isLoading}
            className="bg-emerald-600 hover:bg-emerald-700"
          >
            {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Complete Consultation
          </Button>
        )}
      </div>
    </form>
  );
}
