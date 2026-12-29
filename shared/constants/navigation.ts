export type NavIconKey =
  | 'home'
  | 'calendar'
  | 'clipboard-check'
  | 'list-checks'
  | 'cpu'
  | 'book-open'
  | 'file-text'
  | 'users'
  | 'bar-chart-3'
  | 'settings'
  | 'scan-line'
  | 'menu';

export interface NavChildConfig {
  readonly id: string;
  readonly label: string;
  readonly to: string;
  readonly search?: Record<string, string>;
}

export interface NavItemConfig {
  readonly id: string;
  readonly label: string;
  readonly to: string;
  readonly icon: NavIconKey;
  readonly group: 1 | 2 | 3;
  readonly children?: readonly NavChildConfig[];
}

export const SIDEBAR_NAV_ITEMS: readonly NavItemConfig[] = [
  // Group 1 — Core Operations
  {id: 'home', label: 'דף הבית', to: '/', icon: 'home', group: 1},
  {id: 'maintenance', label: 'לוח טיפולים', to: '/maintenance', icon: 'calendar', group: 1},
  {
    id: 'inspections',
    label: 'ביקורות',
    to: '/inspections',
    icon: 'clipboard-check',
    group: 1,
    children: [
      {id: 'inspections-monthly', label: 'ביקורות חודשיות', to: '/inspections', search: {freq: 'monthly'}},
      {id: 'inspections-quarterly', label: 'ביקורות רבעוניות', to: '/inspections', search: {freq: 'quarterly'}},
      {id: 'inspections-annual', label: 'ביקורות שנתיות', to: '/inspections', search: {freq: 'annual'}},
    ],
  },
  {id: 'tasks', label: 'משימות', to: '/tasks', icon: 'list-checks', group: 1},

  // Group 2 — Assets, Knowledge, Documents & Reports
  {id: 'equipment', label: 'ציוד ומכונות', to: '/equipment', icon: 'cpu', group: 2},
  {id: 'knowledge', label: 'מאגר ידע', to: '/knowledge', icon: 'book-open', group: 2},
  {id: 'documents', label: 'מסמכים', to: '/documents', icon: 'file-text', group: 2},
  {
    id: 'contacts',
    label: 'אנשי קשר',
    to: '/contacts',
    icon: 'users',
    group: 2,
    children: [
      {id: 'contacts-all', label: 'אנשי קשר וספקים', to: '/contacts'},
      {id: 'contacts-certs', label: 'תעודות והסמכות', to: '/contacts', search: {tab: 'certificates'}},
    ],
  },
  {id: 'reports', label: 'דוחות', to: '/reports', icon: 'bar-chart-3', group: 2},

  // Group 3 — Bottom-anchored Administration
  {
    id: 'settings',
    label: 'הגדרות',
    to: '/settings',
    icon: 'settings',
    group: 3,
    children: [
      {id: 'settings-general', label: 'הגדרות מערכת', to: '/settings'},
      {id: 'settings-appearance', label: 'מראה ותצוגה', to: '/settings/appearance'},
    ],
  },
];

export interface RouteBreadcrumbConfig {
  readonly label: string;
  readonly parent?: string;
}

export const ROUTE_BREADCRUMBS: Record<string, RouteBreadcrumbConfig> = {
  '/': {label: 'דף הבית'},
  '/maintenance': {label: 'לוח טיפולים', parent: '/'},
  '/inspections': {label: 'ביקורות', parent: '/'},
  '/tasks': {label: 'משימות', parent: '/'},
  '/equipment': {label: 'ציוד ומכונות', parent: '/'},
  '/knowledge': {label: 'מאגר ידע', parent: '/'},
  '/documents': {label: 'מסמכים טכניים', parent: '/'},
  '/contacts': {label: 'אנשי קשר', parent: '/'},
  '/reports': {label: 'דוחות', parent: '/'},
  '/settings': {label: 'הגדרות', parent: '/'},
  '/settings/appearance': {label: 'מראה ותצוגה', parent: '/settings'},
  '/notifications': {label: 'התראות', parent: '/'},
  '/profile': {label: 'פרופיל אישי', parent: '/'},
  '/login': {label: 'כניסה למערכת'},
};
