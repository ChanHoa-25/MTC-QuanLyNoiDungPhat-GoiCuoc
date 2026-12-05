interface CategoryPermissionUser {
  role?: string | null;
  organizationId?: string | null;
  facilityId?: string | null;
}

export function getCategoryPermissions(
  user: CategoryPermissionUser | null | undefined,
) {
  const role = user?.role?.trim().toUpperCase() ?? "";

  const hasOrganization = Boolean(user?.organizationId);

  const hasValidScope =
    hasOrganization && (role === "ADMINISTRATOR" || Boolean(user?.facilityId));

  const canManage =
    hasValidScope && (role === "ADMINISTRATOR" || role === "CREATOR");

  return {
    canView: canManage,
    canCreate: canManage,
    canUpdate: canManage,
    canDelete: canManage,
  };
}
