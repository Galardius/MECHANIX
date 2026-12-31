export type NavIconKey =
  | 'home'
  | 'inbox'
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
  {id: 'home', label: 'בית', to: '/', icon: 'home', group: 1},
  {
    id: 'maintenance',
    label: 'לוח טיפולים',
    to: '/maintenance',
    icon: 'calendar',
    group: 1,
    children: [
      {id: 'maintenance-board', label: 'לוח טיפולים', to: '/maintenance'},
      {id: 'maintenance-annual', label: 'לוח שנתי', to: '/maintenance', search: {view: 'annual'}},
      {id: 'maintenance-specs', label: 'מפרט טיפולים', to: '/maintenance/specs'},
    ],
  },
  {
    id: 'inspections',
    label: 'ביקורות ותחזוקה',
    to: '/inspections',
    icon: 'clipboard-check',
    group: 1,
    children: [
      {id: 'inspections-execute', label: 'ביצוע ביקורת', to: '/inspections'},
      {id: 'inspections-printable', label: 'טפסי A4 להדפסה', to: '/inspections', search: {tab: 'printable'}},
    ],
  },
  {id: 'tasks', label: 'משימות', to: '/tasks', icon: 'list-checks', group: 1},

  // Group 2 — Assets, Knowledge, Contacts & Documents
  {
    id: 'equipment',
    label: 'ציוד ומערכות',
    to: '/equipment',
    icon: 'cpu',
    group: 2,
    children: [
      {id: 'equipment-catalog', label: 'קטלוג ציוד', to: '/equipment'},
      {id: 'equipment-mapping', label: 'מיפוי ציוד', to: '/equipment', search: {tab: 'mapping'}},
    ],
  },
  {id: 'knowledge', label: 'תקלות ופתרונות', to: '/knowledge', icon: 'book-open', group: 2},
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
  {id: 'documents', label: 'מסמכים', to: '/documents', icon: 'file-text', group: 2},

  // Group 3 — Bottom-anchored Reports & Administration
  {id: 'notifications', label: 'התראות', to: '/notifications', icon: 'inbox', group: 3},
  {id: 'reports', label: 'דוחות', to: '/reports', icon: 'bar-chart-3', group: 3},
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
  '/': {label: 'בית'},
  '/maintenance': {label: 'לוח טיפולים', parent: '/'},
  '/maintenance/specs': {label: 'מפרט טיפולים', parent: '/maintenance'},
  '/inspections': {label: 'ביקורות ותחזוקה', parent: '/'},
  '/tasks': {label: 'משימות', parent: '/'},
  '/equipment': {label: 'ציוד ומערכות', parent: '/'},
  '/knowledge': {label: 'תקלות ופתרונות', parent: '/'},
  '/documents': {label: 'מסמכים', parent: '/'},
  '/contacts': {label: 'אנשי קשר', parent: '/'},
  '/reports': {label: 'דוחות', parent: '/'},
  '/settings': {label: 'הגדרות', parent: '/'},
  '/settings/appearance': {label: 'מראה ותצוגה', parent: '/settings'},
  '/notifications': {label: 'התראות', parent: '/'},
  '/profile': {label: 'פרופיל אישי', parent: '/'},
  '/login': {label: 'כניסה למערכת'},
};
