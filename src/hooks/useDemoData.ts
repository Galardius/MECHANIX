import {useQuery} from '@tanstack/react-query';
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

export function useTasksByRange(range: TaskTimeRange) {
  return useQuery({
    queryKey: ['tasks', 'range', range],
    queryFn: () => mechanixService.getTasksByRange(range),
  });
}

export function useUpcomingInspections() {
  return useQuery({
    queryKey: ['inspections', 'upcoming'],
    queryFn: () => mechanixService.getUpcomingInspections(),
  });
}

export function useOperationalAlerts() {
  return useQuery({
    queryKey: ['alerts', 'operational'],
    queryFn: () => mechanixService.getOperationalAlerts(),
  });
}

export function useDemoInspectionTemplates() {
  return useQuery({
    queryKey: ['inspections', 'templates'],
    queryFn: () => mechanixService.getDemoInspectionTemplates(),
    staleTime: Infinity,
  });
}

export function useGlobalSearch(query: string) {
  return useQuery({
    queryKey: ['search', 'global', query],
    queryFn: () => mechanixService.searchGlobal(query),
    enabled: query.trim().length > 0,
  });
}
