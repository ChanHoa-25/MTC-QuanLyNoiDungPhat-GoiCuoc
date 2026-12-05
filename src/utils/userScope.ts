import { facilityApi } from "../api/facilityApi";

interface ScopedUser {
  organizationId: string | null;
  facilityId: string | null;
}

export async function getAllowedFacilityIds(
  organizationId: string,
  rootFacilityId: string,
): Promise<Set<string>> {
  const response = await facilityApi.getByOrganization(organizationId);

  if (!response.success || !Array.isArray(response.data)) {
    throw new Error("Không thể xác định phạm vi cơ sở.");
  }

  const facilities = response.data.filter(
    (item) => item.organizationId === organizationId,
  );

  if (!facilities.some((item) => item.id === rootFacilityId)) {
    throw new Error("Không tìm thấy cơ sở của tài khoản.");
  }

  const allowedIds = new Set<string>([rootFacilityId]);

  let changed = true;

  while (changed) {
    changed = false;

    facilities.forEach((facility) => {
      if (
        facility.parentId &&
        allowedIds.has(facility.parentId) &&
        !allowedIds.has(facility.id)
      ) {
        allowedIds.add(facility.id);
        changed = true;
      }
    });
  }

  return allowedIds;
}

export function isUserInScope(
  target: ScopedUser,
  isSystemUser: boolean,
  organizationId?: string | null,
  rootFacilityId?: string | null,
  allowedFacilityIds?: Set<string> | null,
): boolean {
  if (isSystemUser) {
    return target.organizationId === null;
  }

  if (!organizationId || target.organizationId !== organizationId) {
    return false;
  }

  if (!rootFacilityId) {
    return true;
  }

  return !!target.facilityId && !!allowedFacilityIds?.has(target.facilityId);
}
