import {
  BookOpen,
  Boxes,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardCheck,
  ContactRound,
  FileText,
  House,
  Inbox,
  ListChecks,
  Menu,
  ScanLine,
  Settings,
} from 'lucide-react';
import type {NavIconKey} from '@shared/constants/navigation';

/**
 * Centralized approved Lucide icon mapping (Milestone 1.2 Sections 7 & 12).
 * Default stroke width across the application is 1.75.
 */
export const ICON_STROKE_WIDTH = 1.75;

export const NAV_ICON_MAP: Record<
  NavIconKey,
  React.ComponentType<{className?: string; strokeWidth?: number}>
> = {
  home: House,
  inbox: Inbox,
  calendar: CalendarDays,
  'clipboard-check': ClipboardCheck,
  'list-checks': ListChecks,
  cpu: Boxes,
  'book-open': BookOpen,
  'file-text': FileText,
  users: ContactRound,
  'bar-chart-3': ChartNoAxesCombined,
  settings: Settings,
  'scan-line': ScanLine,
  menu: Menu,
};
