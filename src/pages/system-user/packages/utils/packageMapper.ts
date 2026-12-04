import dayjs from "dayjs";

import type { PackageDto } from "../../../../api/packageApi";

import type {
  PackageGroup,
  PackageItem,
  PackageStatus,
} from "../types/package.types";

export const mapPackageStatus = (status: string): PackageStatus => {
  switch (status?.trim().toLowerCase()) {
    case "đang kinh doanh":
      return "active";

    case "chưa kinh doanh":
      return "inactive";

    case "ngưng kinh doanh":
    case "ngừng kinh doanh":
      return "stopped";

    case "đã kết thúc":
      return "expired";

    default:
      return "unknown";
  }
};

export const formatPackageDuration = (months: number): string => {
  if (months === 12) {
    return "1 năm";
  }

  return `${months} tháng`;
};

export const formatRegistrationPeriod = (
  startsAt: string,
  endsAt: string,
): string => {
  if (!startsAt || !endsAt) {
    return "—";
  }

  const start = dayjs(startsAt);
  const end = dayjs(endsAt);

  if (!start.isValid() || !end.isValid()) {
    return "—";
  }

  return `${start.format("DD/MM/YYYY")} - ${end.format("DD/MM/YYYY")}`;
};

export const mapPackageItem = (item: PackageDto): PackageItem => ({
  id: item.id,
  capacity: `${item.maxStorageGB}GB`,
  name: item.packageName,
  duration: formatPackageDuration(item.durationMonths),
  deviceLimit: String(item.maxDevices),
  price: item.pricePerMonth,
  visibility: formatRegistrationPeriod(
    item.registrationStartsAt,
    item.registrationEndsAt,
  ),
  registrations: null,
  createdAt: "—",
  status: mapPackageStatus(item.status),
});

export const mapPackageGroups = (items: PackageDto[]): PackageGroup[] => {
  const groups = new Map<number, PackageGroup>();

  items
    .filter((item) => item.isCustom === false)
    .sort(
      (a, b) =>
        a.maxStorageGB - b.maxStorageGB ||
        a.durationMonths - b.durationMonths ||
        a.packageName.localeCompare(b.packageName, "vi"),
    )
    .forEach((item) => {
      const capacity = item.maxStorageGB;

      let group = groups.get(capacity);

      if (!group) {
        group = {
          id: `capacity-${capacity}`,
          capacity: `${capacity}GB`,
          name: "—",
          packages: [],
        };

        groups.set(capacity, group);
      }

      group.packages.push(mapPackageItem(item));
    });

  return Array.from(groups.values());
};
