import {useQuery, useQueryClient} from '@tanstack/react-query';
import {useCallback, useMemo} from 'react';
import {useAppAuth} from '@/app/providers/AuthProvider';
import {catalogSummary} from '@shared/domain/equipmentCatalog';
import type {DemoUser, EquipmentRecord, TaskTimeRange} from '@shared/types/domain';
import {getMechanixDataService, resolveDataProviderMode} from '@/services/providerFactory';

const selectEquipmentFamilies = (equipment: readonly EquipmentRecord[]) =>
  catalogSummary(equipment).families;

const selectDepartmentsSummary = (equipment: readonly EquipmentRecord[]) =>
  catalogSummary(equipment).departments;

export type OperationalQueryDomain =
  | 'dashboard'
  | 'equipment'
  | 'maintenance'
  | 'tasks'
  | 'alerts'
  | 'inspections'
  | 'knowledge'
  | 'contacts'
  | 'documents'
  | 'settings'
  | 'search';

const ALL_OPERATIONAL_DOMAINS: readonly OperationalQueryDomain[] = [
  'dashboard',
  'equipment',
  'maintenance',
  'tasks',
  'alerts',
  'inspections',
  'knowledge',
  'contacts',
  'documents',
  'settings',
  'search',
];

export function useDemoUsers(enabled = true) {
  return useQuery({
    queryKey: ['demo-users'],
    enabled,
    queryFn: () => getMechanixDataService().getDemoUsers(),
    staleTime: Infinity,
  });
}

export function useTeamMembers() {
  return useQuery({
    queryKey: ['team-members'],
    queryFn: () => getMechanixDataService().getTeamMembers(),
    staleTime: 5 * 60 * 1000,
  });
}

/** Never use a stored demo selection as the identity for a server write. */
export function useCatalogActor(activeUserId: string | null | undefined) {
  const {mode, principal, status} = useAppAuth();
  const remote = resolveDataProviderMode() === 'api';
  const demo = !remote && mode === 'demo';
  const {data: users} = useDemoUsers(demo);
  const currentUser = useMemo<DemoUser | undefined>(() => {
    if (demo) return users?.find((u) => u.userId === activeUserId) ?? users?.[0];
    if (!remote || mode !== 'clerk' || status !== 'authenticated' || !principal) return;
    const {userId, fullName, username, role, unitName, email, phone} = principal;
    return {
      userId,
      fullName,
      username,
      role,
      unit: unitName,
      email: email ?? '',
      phone: phone ?? '',
      isDemoAccount: false,
    };
  }, [activeUserId, demo, mode, principal, remote, status, users]);
  const canManage = demo || Boolean(principal?.permissions.includes('manage_users_and_base_data'));
  return {currentUser, canManage, remote};
}

export function useDashboardSummary() {
  return useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: () => getMechanixDataService().getDashboardSummary(),
  });
}

export function useEquipmentList() {
  return useQuery({
    queryKey: ['equipment', 'list'],
    queryFn: () => getMechanixDataService().getEquipmentList(),
  });
}

export function useEquipmentById(eqId: string) {
  return useQuery({
    queryKey: ['equipment', 'detail', eqId],
    queryFn: () => getMechanixDataService().getEquipmentById(eqId),
    enabled: eqId.length > 0,
  });
}

export function useEquipmentDetailSummary(eqId: string) {
  return useQuery({
    queryKey: ['equipment', 'summary', eqId],
    queryFn: () => getMechanixDataService().getEquipmentDetailSummary(eqId),
    enabled: eqId.length > 0,
  });
}

export function useEquipmentFamilies() {
  return useQuery({
    queryKey: ['equipment', 'list'],
    queryFn: () => getMechanixDataService().getEquipmentList(),
    select: selectEquipmentFamilies,
  });
}

export function useDepartmentsSummary() {
  return useQuery({
    queryKey: ['equipment', 'list'],
    queryFn: () => getMechanixDataService().getEquipmentList(),
    select: selectDepartmentsSummary,
  });
}

export function useManagedLocations() {
  return useQuery({
    queryKey: ['equipment', 'managed-locations'],
    queryFn: () => getMechanixDataService().getManagedLocations(),
  });
}

export function useManagedCategories() {
  return useQuery({
    queryKey: ['equipment', 'managed-categories'],
    queryFn: () => getMechanixDataService().getManagedCategories(),
  });
}

export function useMaintenanceSchedules(options?: {
  readonly includeArchived?: boolean;
  readonly enabled?: boolean;
}) {
  const includeArchived = Boolean(options?.includeArchived);
  return useQuery({
    queryKey: ['maintenance', 'schedules', includeArchived ? 'all' : 'active'],
    queryFn: () => getMechanixDataService().getMaintenanceSchedules({includeArchived}),
    enabled: options?.enabled ?? true,
  });
}

export function useTasksByRange(range: TaskTimeRange) {
  return useQuery({
    queryKey: ['tasks', 'range', range],
    queryFn: () => getMechanixDataService().getTasksByRange(range),
  });
}

export function useCorrectiveActions(options?: {readonly enabled?: boolean}) {
  return useQuery({
    queryKey: ['tasks', 'corrective-actions'],
    queryFn: () => getMechanixDataService().getCorrectiveActions(),
    enabled: options?.enabled ?? true,
  });
}

export function useReturnToServiceLog(options?: {readonly enabled?: boolean}) {
  return useQuery({
    queryKey: ['tasks', 'return-to-service'],
    queryFn: () => getMechanixDataService().getReturnToServiceLog(),
    enabled: options?.enabled ?? true,
  });
}

export function useUpcomingInspections() {
  return useQuery({
    queryKey: ['inspections', 'upcoming'],
    queryFn: () => getMechanixDataService().getUpcomingInspections(),
  });
}

export function useSignedInspections(options?: {readonly enabled?: boolean}) {
  return useQuery({
    queryKey: ['inspections', 'signed'],
    queryFn: () => getMechanixDataService().getSignedInspections(),
    enabled: options?.enabled ?? true,
  });
}

export function useOperationalAlerts() {
  return useQuery({
    queryKey: ['alerts', 'operational'],
    queryFn: () => getMechanixDataService().getOperationalAlerts(),
  });
}

export function useDemoInspectionTemplates(options?: {readonly includeArchived?: boolean}) {
  const includeArchived = Boolean(options?.includeArchived);
  return useQuery({
    queryKey: ['inspections', 'templates', includeArchived ? 'all' : 'active'],
    queryFn: () => getMechanixDataService().getDemoInspectionTemplates({includeArchived}),
  });
}

export function useKnowledgeEntries(options?: {readonly includeArchived?: boolean}) {
  const includeArchived = Boolean(options?.includeArchived);
  return useQuery({
    queryKey: ['knowledge', 'entries', includeArchived ? 'all' : 'active'],
    queryFn: () => getMechanixDataService().getKnowledgeEntries({includeArchived}),
  });
}

export function useContactsPreview(options?: {readonly includeArchived?: boolean}) {
  const includeArchived = Boolean(options?.includeArchived);
  return useQuery({
    queryKey: ['contacts', 'list', includeArchived ? 'all' : 'active'],
    queryFn: () => getMechanixDataService().getContactsPreview({includeArchived}),
  });
}

export function useVendorCertificates(options?: {readonly includeArchived?: boolean}) {
  const includeArchived = Boolean(options?.includeArchived);
  return useQuery({
    queryKey: ['contacts', 'certificates', includeArchived ? 'all' : 'active'],
    queryFn: () => getMechanixDataService().getVendorCertificates({includeArchived}),
  });
}

export function useTechnicalDocuments(options?: {readonly includeArchived?: boolean}) {
  const includeArchived = Boolean(options?.includeArchived);
  const isApiMode = resolveDataProviderMode() === 'api';
  return useQuery({
    queryKey: ['documents', 'list', includeArchived ? 'all' : 'active'],
    queryFn: () => getMechanixDataService().getTechnicalDocuments({includeArchived}),
    enabled: !isApiMode,
  });
}

export function useNotificationPreferences() {
  const isApiMode = resolveDataProviderMode() === 'api';
  return useQuery({
    queryKey: ['settings', 'notification-preferences'],
    queryFn: () => getMechanixDataService().getNotificationPreferences(),
    enabled: !isApiMode,
  });
}

export function useGlobalSearch(query: string) {
  return useQuery({
    queryKey: ['search', 'global', query],
    queryFn: () => getMechanixDataService().searchGlobal(query),
    enabled: query.trim().length > 0,
  });
}

/**
 * Domain-scoped query invalidation. Pass specific domains to avoid
 * redundant refetches across unrelated modules; omit arguments for a full reset.
 */
export function useInvalidateOperationalData() {
  const queryClient = useQueryClient();
  return useCallback(
    (domains?: readonly OperationalQueryDomain[]) => {
      const target = domains && domains.length > 0 ? domains : ALL_OPERATIONAL_DOMAINS;
      for (const domain of target) {
        void queryClient.invalidateQueries({queryKey: [domain]});
      }
    },
    [queryClient],
  );
}

/** Backwards-compatible alias supporting both targeted domains and full invalidation. */
export const useInvalidateDemoOperationalData = useInvalidateOperationalData;
