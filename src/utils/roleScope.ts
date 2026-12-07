import type { Role } from "../api/rolesApi";

const DEFAULT_END_USER_ROLE_CODES = new Set([
  "ADMINISTRATOR",
  "CREATOR",
  "APPROVER",
  "IT",
]);

export function isDefaultEndUserRole(role: Role): boolean {
  return (
    role.organizationId === null &&
    DEFAULT_END_USER_ROLE_CODES.has(role.roleCode.trim().toUpperCase())
  );
}

export function canViewRole(
  role: Role,
  isSystemUser: boolean,
  organizationId?: string | null,
): boolean {
  if (isSystemUser) {
    return role.organizationId === null;
  }

  if (!organizationId) {
    return false;
  }

  return isDefaultEndUserRole(role) || role.organizationId === organizationId;
}

export function canEditRole(
  role: Role,
  isSystemUser: boolean,
  organizationId?: string | null,
): boolean {
  if (isSystemUser) {
    return role.organizationId === null;
  }

  if (!organizationId || isDefaultEndUserRole(role)) {
    return false;
  }

  return role.organizationId === organizationId;
}

export function canAssignRole(
  role: Role,
  isSystemUser: boolean,
  organizationId?: string | null,
): boolean {
  return canViewRole(role, isSystemUser, organizationId);
}
