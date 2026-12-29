import * as React from 'react';
import {
  AlertCircle,
  Archive,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  OctagonAlert,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import {
  EQUIPMENT_STATUS_LABELS,
  FREQUENCY_LABELS,
  TASK_STATUS_LABELS,
} from '@shared/constants/labels';
import type {
  CorrectiveActionStatus,
  EquipmentOperationalStatus,
  MaintenanceFrequency,
} from '@shared/types/domain';
import {Badge, type BadgeProps} from '@/components/ui/badge';
import {cn} from '@/lib/utils';

const EQUIPMENT_STATUS_VARIANT: Record<EquipmentOperationalStatus, BadgeProps['variant']> = {
  active: 'success',
  maintenance: 'warning',
  down: 'error',
  archived: 'archived',
};

const EQUIPMENT_STATUS_ICON: Record<EquipmentOperationalStatus, React.ComponentType<{className?: string; strokeWidth?: number}>> = {
  active: CheckCircle2,
  maintenance: Wrench,
  down: OctagonAlert,
  archived: Archive,
};

export function EquipmentStatusBadge({
  status,
  className,
}: {
  readonly status: EquipmentOperationalStatus;
  readonly className?: string;
}) {
  const Icon = EQUIPMENT_STATUS_ICON[status];
  return (
    <Badge variant={EQUIPMENT_STATUS_VARIANT[status]} className={className}>
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{EQUIPMENT_STATUS_LABELS[status]}</span>
    </Badge>
  );
}

const TASK_STATUS_VARIANT: Record<CorrectiveActionStatus, BadgeProps['variant']> = {
  open: 'error',
  in_progress: 'info',
  pending_approval: 'warning',
  closed: 'success',
};

const TASK_STATUS_ICON: Record<
  CorrectiveActionStatus,
  React.ComponentType<{className?: string; strokeWidth?: number}>
> = {
  open: AlertCircle,
  in_progress: Clock,
  pending_approval: ShieldAlert,
  closed: CheckCircle2,
};

export function TaskStatusBadge({
  status,
  className,
}: {
  readonly status: CorrectiveActionStatus;
  readonly className?: string;
}) {
  const Icon = TASK_STATUS_ICON[status];
  return (
    <Badge variant={TASK_STATUS_VARIANT[status]} className={className}>
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{TASK_STATUS_LABELS[status]}</span>
    </Badge>
  );
}

const FREQUENCY_VARIANT: Record<MaintenanceFrequency, BadgeProps['variant']> = {
  monthly: 'freq-monthly',
  quarterly: 'freq-quarterly',
  annual: 'freq-annual',
  exceptional: 'freq-exceptional',
};

export function FrequencyBadge({
  frequency,
  className,
}: {
  readonly frequency: MaintenanceFrequency;
  readonly className?: string;
}) {
  return (
    <Badge variant={FREQUENCY_VARIANT[frequency]} className={className}>
      <CalendarClock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{FREQUENCY_LABELS[frequency]}</span>
    </Badge>
  );
}

export function ExternalVendorBadge({className}: {readonly className?: string}) {
  return (
    <Badge variant="freq-vendor" className={className}>
      <Building2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>גורם חוץ</span>
    </Badge>
  );
}

export function TechCode({
  children,
  className,
}: {
  readonly children: React.ReactNode;
  readonly className?: string;
}) {
  return <span className={cn('mech-code inline-block', className)}>{children}</span>;
}
