import {useQuery, useQueryClient} from '@tanstack/react-query';
import type {TaskTimeRange} from '@shared/types/domain';
import {mechanixService} from '@/services/demoRepository';

export function useDemoUsers() {
  return useQuery({
    queryKey: ['demo-users'],
    queryFn: () => mechanixService.getDemoUsers(),
    staleTime: Infinity,
  });
}

export function useEquipmentList() {
  return useQuery({
    queryKey: ['equipment', 'list'],
    queryFn: () => mechanixService.getEquipmentList(),
  });
}

export function useEquipmentById(eqId: string) {
  return useQuery({
    queryKey: ['equipment', 'detail', eqId],
    queryFn: () => mechanixService.getEquipmentById(eqId),
    enabled: eqId.length > 0,
  });
}

export function useEquipmentFamilies() {
  return useQuery({
    queryKey: ['equipment', 'families'],
    queryFn: () => mechanixService.getEquipmentFamilies(),
  });
}

export function useDepartmentsSummary() {
  return useQuery({
    queryKey: ['equipment', 'departments'],
    queryFn: () => mechanixService.getDepartmentsSummary(),
  });
}

export function useManagedLocations() {
  return useQuery({
    queryKey: ['equipment', 'managed-locations'],
    queryFn: () => mechanixService.getManagedLocations(),
  });
}

export function useManagedCategories() {
  return useQuery({
    queryKey: ['equipment', 'managed-categories'],
    queryFn: () => mechanixService.getManagedCategories(),
  });
}

export function useMaintenanceSchedules(options?: {readonly includeArchived?: boolean}) {
  const includeArchived = Boolean(options?.includeArchived);
  return useQuery({
    queryKey: ['maintenance', 'schedules', includeArchived ? 'all' : 'active'],
    queryFn: () => mechanixService.getMaintenanceSchedules({includeArchived}),
  });
}

export function useTasksByRange(range: TaskTimeRange) {
  return useQuery({
    queryKey: ['tasks', 'range', range],
    queryFn: () => mechanixService.getTasksByRange(range),
  });
}

export function useCorrectiveActions() {
  return useQuery({
    queryKey: ['tasks', 'corrective-actions'],
    queryFn: () => mechanixService.getCorrectiveActions(),
  });
}

export function useReturnToServiceLog() {
  return useQuery({
    queryKey: ['tasks', 'return-to-service'],
    queryFn: () => mechanixService.getReturnToServiceLog(),
  });
}

export function useUpcomingInspections() {
  return useQuery({
    queryKey: ['inspections', 'upcoming'],
    queryFn: () => mechanixService.getUpcomingInspections(),
  });
}

export function useSignedInspections() {
  return useQuery({
    queryKey: ['inspections', 'signed'],
    queryFn: () => mechanixService.getSignedInspections(),
  });
}

export function useOperationalAlerts() {
  return useQuery({
    queryKey: ['alerts', 'operational'],
    queryFn: () => mechanixService.getOperationalAlerts(),
  });
}

export function useDemoInspectionTemplates(options?: {readonly includeArchived?: boolean}) {
  const includeArchived = Boolean(options?.includeArchived);
  return useQuery({
    queryKey: ['inspections', 'templates', includeArchived ? 'all' : 'active'],
    queryFn: () => mechanixService.getDemoInspectionTemplates({includeArchived}),
  });
}

export function useKnowledgeEntries(options?: {readonly includeArchived?: boolean}) {
  const includeArchived = Boolean(options?.includeArchived);
  return useQuery({
    queryKey: ['knowledge', 'entries', includeArchived ? 'all' : 'active'],
    queryFn: () => mechanixService.getKnowledgeEntries({includeArchived}),
  });
}

export function useContactsPreview(options?: {readonly includeArchived?: boolean}) {
  const includeArchived = Boolean(options?.includeArchived);
  return useQuery({
    queryKey: ['contacts', 'list', includeArchived ? 'all' : 'active'],
    queryFn: () => mechanixService.getContactsPreview({includeArchived}),
  });
}

export function useVendorCertificates(options?: {readonly includeArchived?: boolean}) {
  const includeArchived = Boolean(options?.includeArchived);
  return useQuery({
    queryKey: ['contacts', 'certificates', includeArchived ? 'all' : 'active'],
    queryFn: () => mechanixService.getVendorCertificates({includeArchived}),
  });
}

export function useTechnicalDocuments(options?: {readonly includeArchived?: boolean}) {
  const includeArchived = Boolean(options?.includeArchived);
  return useQuery({
    queryKey: ['documents', 'list', includeArchived ? 'all' : 'active'],
    queryFn: () => mechanixService.getTechnicalDocuments({includeArchived}),
  });
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: ['settings', 'notification-preferences'],
    queryFn: () => mechanixService.getNotificationPreferences(),
  });
}

export function useGlobalSearch(query: string) {
  return useQuery({
    queryKey: ['search', 'global', query],
    queryFn: () => mechanixService.searchGlobal(query),
    enabled: query.trim().length > 0,
  });
}

export function useInvalidateDemoOperationalData() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({queryKey: ['equipment']});
    void queryClient.invalidateQueries({queryKey: ['maintenance']});
    void queryClient.invalidateQueries({queryKey: ['tasks']});
    void queryClient.invalidateQueries({queryKey: ['alerts']});
    void queryClient.invalidateQueries({queryKey: ['inspections']});
    void queryClient.invalidateQueries({queryKey: ['knowledge']});
    void queryClient.invalidateQueries({queryKey: ['contacts']});
    void queryClient.invalidateQueries({queryKey: ['documents']});
    void queryClient.invalidateQueries({queryKey: ['settings']});
    void queryClient.invalidateQueries({queryKey: ['search']});
  };
}
