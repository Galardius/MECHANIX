import type {D1Database} from '@cloudflare/workers-types';
import {createDatabase, type MechanixDatabase} from '../db/client';
import {ApiError} from '../errors';
import {D1AlertRepository} from '../repositories/alertRepository';
import {D1AuditRepository} from '../repositories/auditRepository';
import {D1CategoryRepository} from '../repositories/categoryRepository';
import {D1ContactRepository} from '../repositories/contactRepository';
import {D1CorrectiveActionRepository} from '../repositories/correctiveActionRepository';
import {D1TechnicalDocumentRepository} from '../repositories/documentRepository';
import {D1EquipmentRepository} from '../repositories/equipmentRepository';
import {D1InspectionRepository} from '../repositories/inspectionRepository';
import {D1KnowledgeRepository} from '../repositories/knowledgeRepository';
import {D1LocationRepository} from '../repositories/locationRepository';
import {D1MaintenanceRepository} from '../repositories/maintenanceRepository';
import {D1VendorCertificateRepository} from '../repositories/vendorCertificateRepository';
import {AlertService, TaskService} from '../services/alertService';
import {AuditService} from '../services/auditService';
import {CategoryService} from '../services/categoryService';
import {ContactService} from '../services/contactService';
import {CorrectiveActionService} from '../services/correctiveActionService';
import {DocumentService} from '../services/documentService';
import {EquipmentService} from '../services/equipmentService';
import {InspectionService} from '../services/inspectionService';
import {KnowledgeService} from '../services/knowledgeService';
import {LocationService} from '../services/locationService';
import {MaintenanceService} from '../services/maintenanceService';
import {VendorCertificateService} from '../services/vendorCertificateService';

export async function readJsonBody(c: {req: {json: () => Promise<unknown>}}): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new ApiError(400, 'BAD_REQUEST', 'גוף הבקשה אינו בפורמט JSON תקין.');
  }
}

export interface RouteServices {
  readonly db: MechanixDatabase;
  readonly equipment: EquipmentService;
  readonly locations: LocationService;
  readonly categories: CategoryService;
  readonly maintenance: MaintenanceService;
  readonly inspections: InspectionService;
  readonly correctiveActions: CorrectiveActionService;
  readonly alerts: AlertService;
  readonly tasks: TaskService;
  readonly contacts: ContactService;
  readonly knowledge: KnowledgeService;
  readonly documents: DocumentService;
  readonly vendorCertificates: VendorCertificateService;
}

/**
 * Per-request lazy service factory. Shares one Drizzle DB instance per request
 * and instantiates repositories/services on first access only.
 */
export function createRouteServices(d1: D1Database): RouteServices {
  const db = createDatabase(d1);
  let equipmentService: EquipmentService | undefined;
  let locationService: LocationService | undefined;
  let categoryService: CategoryService | undefined;
  let maintenanceService: MaintenanceService | undefined;
  let inspectionService: InspectionService | undefined;
  let correctiveActionService: CorrectiveActionService | undefined;
  let alertService: AlertService | undefined;
  let taskService: TaskService | undefined;
  let contactService: ContactService | undefined;
  let knowledgeService: KnowledgeService | undefined;
  let documentService: DocumentService | undefined;
  let vendorCertificateService: VendorCertificateService | undefined;

  return {
    db,
    get equipment() {
      return (equipmentService ??= new EquipmentService(new D1EquipmentRepository(db)));
    },
    get locations() {
      return (locationService ??= new LocationService(new D1LocationRepository(db)));
    },
    get categories() {
      return (categoryService ??= new CategoryService(new D1CategoryRepository(db)));
    },
    get maintenance() {
      return (maintenanceService ??= new MaintenanceService(new D1MaintenanceRepository(db)));
    },
    get inspections() {
      return (inspectionService ??= new InspectionService(new D1InspectionRepository(db)));
    },
    get correctiveActions() {
      return (correctiveActionService ??= new CorrectiveActionService(
        new D1CorrectiveActionRepository(db),
        new AuditService(new D1AuditRepository(db)),
      ));
    },
    get alerts() {
      return (alertService ??= new AlertService(new D1AlertRepository(db)));
    },
    get tasks() {
      return (taskService ??= new TaskService(
        new D1MaintenanceRepository(db),
        new D1CorrectiveActionRepository(db),
      ));
    },
    get contacts() {
      return (contactService ??= new ContactService(new D1ContactRepository(db)));
    },
    get knowledge() {
      return (knowledgeService ??= new KnowledgeService(new D1KnowledgeRepository(db)));
    },
    get documents() {
      return (documentService ??= new DocumentService(new D1TechnicalDocumentRepository(db)));
    },
    get vendorCertificates() {
      return (vendorCertificateService ??= new VendorCertificateService(
        new D1VendorCertificateRepository(db),
      ));
    },
  };
}
