'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Plus, Trash2 } from 'lucide-react';

interface PrescriptionItem {
  medicine_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  timing: string;
  instructions: string;
}

interface PrescriptionBuilderProps {
  onSubmit: (data: {
    diagnosis_summary: string;
    additional_instructions: string;
    items: PrescriptionItem[];
  }) => Promise<void>;
  isLoading?: boolean;
  defaultDiagnosis?: string;
}

const emptyItem: PrescriptionItem = {
  medicine_name: '',
  dosage: '',
  frequency: '',
  duration: '',
  timing: '',
  instructions: '',
};

const frequencyOptions = ['Once daily', 'Twice daily', 'Thrice daily', 'Four times daily', 'As needed', 'Every 6 hours', 'Every 8 hours', 'Every 12 hours'];
const timingOptions = ['Before meals', 'After meals', 'With meals', 'Empty stomach', 'At bedtime', 'Morning only', 'Evening only'];

export function PrescriptionBuilder({
  onSubmit,
  isLoading,
  defaultDiagnosis,
}: PrescriptionBuilderProps) {
  const [items, setItems] = useState<PrescriptionItem[]>([{ ...emptyItem }]);
  const [diagnosisSummary, setDiagnosisSummary] = useState(defaultDiagnosis || '');
  const [additionalInstructions, setAdditionalInstructions] = useState('');

  const addItem = () => {
    setItems((prev) => [...prev, { ...emptyItem }]);
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: keyof PrescriptionItem, value: string) => {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items.filter((item) => item.medicine_name.trim());
    if (validItems.length === 0) return;

    onSubmit({
      diagnosis_summary: diagnosisSummary,
      additional_instructions: additionalInstructions,
      items: validItems,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Diagnosis Summary */}
      <div className="space-y-1.5">
        <Label htmlFor="rx_diagnosis">Diagnosis Summary</Label>
        <Textarea
          id="rx_diagnosis"
          value={diagnosisSummary}
          onChange={(e) => setDiagnosisSummary(e.target.value)}
          placeholder="Summary of diagnosis..."
          rows={2}
        />
      </div>

      {/* Medicine Items */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Label className="text-base font-semibold">Medicines</Label>
          <Button type="button" variant="outline" size="sm" onClick={addItem}>
            <Plus className="w-4 h-4 mr-1" />
            Add Medicine
          </Button>
        </div>

        {items.map((item, index) => (
          <Card key={index} className="relative">
            <CardHeader className="pb-2 pt-4 px-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Medicine #{index + 1}
                </CardTitle>
                {items.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-destructive hover:text-destructive"
                    onClick={() => removeItem(index)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                  <Label className="text-xs">Medicine Name *</Label>
                  <Input
                    value={item.medicine_name}
                    onChange={(e) => updateItem(index, 'medicine_name', e.target.value)}
                    placeholder="e.g., Paracetamol 500mg"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Dosage</Label>
                  <Input
                    value={item.dosage}
                    onChange={(e) => updateItem(index, 'dosage', e.target.value)}
                    placeholder="e.g., 500mg"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Frequency</Label>
                  <Input
                    value={item.frequency}
                    onChange={(e) => updateItem(index, 'frequency', e.target.value)}
                    placeholder="e.g., Twice daily"
                    list={`freq-options-${index}`}
                  />
                  <datalist id={`freq-options-${index}`}>
                    {frequencyOptions.map((f) => (
                      <option key={f} value={f} />
                    ))}
                  </datalist>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Duration</Label>
                  <Input
                    value={item.duration}
                    onChange={(e) => updateItem(index, 'duration', e.target.value)}
                    placeholder="e.g., 5 days"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Timing</Label>
                  <Input
                    value={item.timing}
                    onChange={(e) => updateItem(index, 'timing', e.target.value)}
                    placeholder="e.g., After meals"
                    list={`timing-options-${index}`}
                  />
                  <datalist id={`timing-options-${index}`}>
                    {timingOptions.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">Special Instructions</Label>
                  <Input
                    value={item.instructions}
                    onChange={(e) => updateItem(index, 'instructions', e.target.value)}
                    placeholder="Any special instructions..."
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Additional Instructions */}
      <div className="space-y-1.5">
        <Label htmlFor="rx_instructions">Additional Instructions</Label>
        <Textarea
          id="rx_instructions"
          value={additionalInstructions}
          onChange={(e) => setAdditionalInstructions(e.target.value)}
          placeholder="General advice, dietary recommendations, follow-up instructions..."
          rows={2}
        />
      </div>

      {/* Submit */}
      <div className="flex justify-end">
        <Button type="submit" disabled={isLoading}>
          {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
          Save Prescription
        </Button>
      </div>
    </form>
  );
}
