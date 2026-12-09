import { broadcastApi } from "../../api/broadcastApi";
import type { BroadcastListResponseDto } from "../../types/broadcast.types";
import type { Facility } from "../../types/facility.types";

export function descendantIds(
  facilities: Facility[],
  rootId: string,
): Set<string> {
  const ids = new Set([rootId]);
  const childrenByParent = new Map<string, string[]>();

  for (const facility of facilities) {
    if (!facility.parentId) continue;
    const children = childrenByParent.get(facility.parentId) ?? [];
    children.push(facility.id);
    childrenByParent.set(facility.parentId, children);
  }

  const pending = [rootId];
  for (let index = 0; index < pending.length; index++) {
    for (const id of childrenByParent.get(pending[index]) ?? []) {
      if (ids.has(id)) continue;
      ids.add(id);
      pending.push(id);
    }
  }

  return ids;
}

export function scopeDashboardFacilities(
  facilities: Facility[],
  organizationId: string,
  facilityId?: string | null,
): Facility[] {
  const scoped = facilities.filter((item) => item.organizationId === organizationId);
  if (!facilityId) return scoped;
  if (!scoped.some((item) => item.id === facilityId)) {
    throw new Error("Không tìm thấy cơ sở được gán cho tài khoản.");
  }
  const branch = descendantIds(scoped, facilityId);
  return scoped.filter((item) => branch.has(item.id));
}

export async function loadDashboardBroadcasts(
  organizationId: string,
  facilityId: string | null | undefined,
  allowedIds: ReadonlySet<string>,
  isCurrent: () => boolean,
): Promise<BroadcastListResponseDto[]> {
  const rows = new Map<string, BroadcastListResponseDto>();
  const pageSize = 100;
  let totalPages = 1;

  for (let pageIndex = 1; pageIndex <= totalPages && isCurrent(); pageIndex++) {
    const page = await broadcastApi.getList({
      organizationId,
      requestingFacilityId: facilityId || undefined,
      pageIndex,
      pageSize,
    });
    if (!isCurrent()) break;

    if (
      !Array.isArray(page?.items) ||
      !Number.isInteger(page.totalPages) ||
      page.totalPages < 0
    ) {
      throw new Error("Dữ liệu danh sách bản tin không hợp lệ.");
    }
    if (pageIndex === 1) totalPages = page.totalPages;
    for (const item of page.items) {
      if (item.organizationId === organizationId && allowedIds.has(item.facilityId)) {
        rows.set(item.id, item);
      }
    }
    if (!page.hasNextPage || page.items.length === 0) break;
  }

  return [...rows.values()];
}
