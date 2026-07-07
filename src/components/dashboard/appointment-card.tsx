'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Clock, MoreVertical, Phone, Stethoscope } from 'lucide-react';
import { cn, formatTime, getInitials, getStatusLabel } from '@/lib/utils';

interface AppointmentCardProps {
  appointment: {
    id: string;
    appointment_time: string;
    end_time?: string | null;
    status: string;
    reason?: string | null;
    patients: {
      id: string;
      full_name: string;
      phone: string;
    };
    doctors: {
      specialization?: string | null;
      users: {
        full_name: string;
      };
    };
  };
  showDoctor?: boolean;
  onStatusChange?: (id: string, status: string) => void;
  onStartConsultation?: (id: string) => void;
}

const statusConfig: Record<string, { color: string; bg: string }> = {
  scheduled: { color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200' },
  confirmed: { color: 'text-indigo-700', bg: 'bg-indigo-50 border-indigo-200' },
  arrived: { color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200' },
  in_consultation: { color: 'text-violet-700', bg: 'bg-violet-50 border-violet-200' },
  completed: { color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' },
  cancelled: { color: 'text-red-700', bg: 'bg-red-50 border-red-200' },
  no_show: { color: 'text-gray-700', bg: 'bg-gray-50 border-gray-200' },
};

export function AppointmentCard({
  appointment,
  showDoctor = false,
  onStatusChange,
  onStartConsultation,
}: AppointmentCardProps) {
  const config = statusConfig[appointment.status] || statusConfig.scheduled;
  const patient = appointment.patients;
  const doctor = appointment.doctors;

  return (
    <div
      className={cn(
        'flex items-center gap-4 p-4 rounded-xl border transition-all duration-200 hover:shadow-sm',
        config.bg
      )}
    >
      {/* Time */}
      <div className="text-center shrink-0 min-w-[60px]">
        <p className="text-sm font-bold">{formatTime(appointment.appointment_time)}</p>
        {appointment.end_time && (
          <p className="text-[10px] text-muted-foreground">
            to {formatTime(appointment.end_time)}
          </p>
        )}
      </div>

      {/* Divider */}
      <div className="w-px h-12 bg-border shrink-0" />

      {/* Patient info */}
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <Avatar className="h-9 w-9 shrink-0">
          <AvatarFallback className="text-xs font-semibold bg-background">
            {getInitials(patient.full_name)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate">{patient.full_name}</p>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Phone className="w-3 h-3" />
            <span className="truncate">{patient.phone}</span>
          </div>
          {showDoctor && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
              <Stethoscope className="w-3 h-3" />
              <span className="truncate">{doctor.users.full_name}</span>
            </div>
          )}
          {appointment.reason && (
            <p className="text-xs text-muted-foreground truncate mt-0.5 italic">
              {appointment.reason}
            </p>
          )}
        </div>
      </div>

      {/* Status badge */}
      <Badge
        variant="outline"
        className={cn('shrink-0 text-[10px] font-medium', config.color)}
      >
        {getStatusLabel(appointment.status)}
      </Badge>

      {/* Actions */}
      {(onStatusChange || onStartConsultation) && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
              <MoreVertical className="w-4 h-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {appointment.status === 'scheduled' && onStatusChange && (
              <>
                <DropdownMenuItem onClick={() => onStatusChange(appointment.id, 'confirmed')}>
                  Confirm Appointment
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onStatusChange(appointment.id, 'arrived')}>
                  Mark as Arrived
                </DropdownMenuItem>
              </>
            )}
            {appointment.status === 'confirmed' && onStatusChange && (
              <DropdownMenuItem onClick={() => onStatusChange(appointment.id, 'arrived')}>
                Mark as Arrived
              </DropdownMenuItem>
            )}
            {(appointment.status === 'arrived' || appointment.status === 'confirmed') && onStartConsultation && (
              <DropdownMenuItem onClick={() => onStartConsultation(appointment.id)}>
                <Stethoscope className="w-4 h-4 mr-2" />
                Start Consultation
              </DropdownMenuItem>
            )}
            {!['completed', 'cancelled', 'no_show'].includes(appointment.status) && onStatusChange && (
              <>
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={() => onStatusChange(appointment.id, 'cancelled')}
                >
                  Cancel
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={() => onStatusChange(appointment.id, 'no_show')}
                >
                  No Show
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
