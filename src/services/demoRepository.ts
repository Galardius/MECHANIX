import {catalogSummary, lookupCode, matchesEquipment} from '@shared/domain/equipmentCatalog';
import {equipmentCatalogSchema} from '@shared/schemas/equipment';
import {diffDaysIso, getTodayIso} from '@shared/domain/clock';
import type {
  ContactPreview,
  DemoUser,
  DepartmentLocationSummary,
  EquipmentFamilySummary,
  EquipmentRecord,
  GlobalSearchResultGroup,
  InspectionTemplate,
  OperationalAlert,
  OperationalTask,
  TaskTimeRange,
  UpcomingInspectionPreview,
} from '@shared/types/domain';
import {
  DEMO_CONTACTS,
  DEMO_INSPECTION_TEMPLATES,
  DEMO_KNOWLEDGE,
  DEMO_USERS,
  buildDemoAlerts,
  buildDemoEquipment,
  buildDemoTasks,
  buildDemoUpcomingInspections,
} from './demoFixtures';
import type {MechanixDataService} from './types';

function matchesTaskRange(dueIso: string, range: TaskTimeRange, todayIso: string): boolean {
  const diff = diffDaysIso(todayIso, dueIso);
  switch (range) {
    case 'today':
      return diff <= 0;
    case 'week':
      return diff <= 7;
    case 'month':
      return diff <= 31;
    case 'year':
      return diff <= 365;
  }
}

export class DemoMechanixService implements MechanixDataService {
  async getDemoUsers(): Promise<readonly DemoUser[]> {
    return DEMO_USERS;
  }

  async getEquipmentList(): Promise<readonly EquipmentRecord[]> {
    return equipmentCatalogSchema.parse(buildDemoEquipment());
  }

  async getEquipmentById(eqId: string): Promise<EquipmentRecord | null> {
    const all = await this.getEquipmentList();
    return all.find((item) => item.eqId === eqId) ?? null;
  }

  async getEquipmentFamilies(): Promise<readonly EquipmentFamilySummary[]> {
    return catalogSummary(await this.getEquipmentList()).families;
  }

  async getDepartmentsSummary(): Promise<readonly DepartmentLocationSummary[]> {
    return catalogSummary(await this.getEquipmentList()).departments;
  }

  async getTasksByRange(range: TaskTimeRange): Promise<readonly OperationalTask[]> {
    const today = getTodayIso();
    return buildDemoTasks().filter((task) => matchesTaskRange(task.dueIso, range, today));
  }

  async getUpcomingInspections(): Promise<readonly UpcomingInspectionPreview[]> {
    return buildDemoUpcomingInspections();
  }

  async getOperationalAlerts(): Promise<readonly OperationalAlert[]> {
    return buildDemoAlerts();
  }

  async getDemoInspectionTemplates(): Promise<readonly InspectionTemplate[]> {
    return DEMO_INSPECTION_TEMPLATES;
  }

  async getContactsPreview(): Promise<readonly ContactPreview[]> {
    return DEMO_CONTACTS;
  }

  async searchGlobal(query: string): Promise<GlobalSearchResultGroup> {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return {equipment: [], knowledge: [], contacts: []};
    }

    const equipment = (await this.getEquipmentList()).filter(item => matchesEquipment(item, normalized));

    const knowledge = DEMO_KNOWLEDGE.filter((doc) => {
      const haystack = [doc.code, doc.title, doc.relatedModel ?? '', doc.partsNote ?? '']
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalized);
    });

    const contacts = DEMO_CONTACTS.filter((contact) => {
      const haystack = [contact.name, contact.roleTitle, contact.departmentOrVendor, contact.phone]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalized);
    });

    return {equipment, knowledge, contacts};
  }

  async findEquipmentByQrCode(code: string): Promise<readonly EquipmentRecord[]> {
    return lookupCode(await this.getEquipmentList(), code);
  }
}

export const mechanixService: MechanixDataService = new DemoMechanixService();
