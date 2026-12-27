import type {UserRole} from '../types/domain';

export type PermissionAction =
  | 'view_portal'
  | 'execute_inspection'
  | 'report_corrective_action'
  | 'approve_corrective_closure'
  | 'return_from_maintenance'
  | 'return_from_down'
  | 'manage_users_and_base_data'
  | 'verify_vendor_certificate';

const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<PermissionAction>> = {
  viewer: new Set<PermissionAction>(['view_portal']),
  technician: new Set<PermissionAction>([
    'view_portal',
    'execute_inspection',
    'report_corrective_action',
    'return_from_maintenance',
  ]),
  manager: new Set<PermissionAction>([
    'view_portal',
    'execute_inspection',
    'report_corrective_action',
    'approve_corrective_closure',
    'return_from_maintenance',
    'return_from_down',
    'verify_vendor_certificate',
  ]),
  admin: new Set<PermissionAction>([
    'view_portal',
    'execute_inspection',
    'report_corrective_action',
    'approve_corrective_closure',
    'return_from_maintenance',
    'return_from_down',
    'manage_users_and_base_data',
    'verify_vendor_certificate',
  ]),
};

export function getPermissionsForRole(role: UserRole): ReadonlySet<PermissionAction> {
  return ROLE_PERMISSIONS[role];
}

export function hasPermission(role: UserRole, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role].has(action);
}
