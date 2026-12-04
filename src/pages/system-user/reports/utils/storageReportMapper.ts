import type { OrganizationItem } from "../../../../api/organizationApi";

import type {
  SubscriptionItem,
  PackageItem,
} from "../../../../api/subscriptionApi";

import type {
  SystemStorageReportItem,
  SystemStorageReportFilters,
} from "../types/storageReport.types";

const BYTES_PER_GB = 1024 ** 3;

const normalizeValue = (value?: string | null): string =>
  (value ?? "").trim().normalize("NFC").toLowerCase();

const isActiveSubscription = (
  subscription: SubscriptionItem,
  now: number,
): boolean => {
  const status = normalizeValue(subscription.status);

  const validStatus = status === "còn hạn" || status === "đang hoạt động";

  const startDate = new Date(subscription.startDate).getTime();

  const endDate = new Date(subscription.endDate).getTime();

  return (
    validStatus &&
    Number.isFinite(startDate) &&
    Number.isFinite(endDate) &&
    startDate <= now &&
    endDate > now
  );
};

export const bytesToGB = (bytes: number): number => bytes / BYTES_PER_GB;

export const formatStorageGB = (bytes: number | null): string => {
  if (bytes === null) {
    return "—";
  }

  return `${bytesToGB(bytes).toLocaleString("vi-VN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} GB`;
};

export const mapSystemStorageReports = (
  organizations: OrganizationItem[],
  subscriptions: SubscriptionItem[],
  packages: PackageItem[],
): SystemStorageReportItem[] => {
  const now = Date.now();

  const packageMap = new Map(packages.map((item) => [item.id, item]));

  const subscriptionMap = new Map<string, SubscriptionItem[]>();

  const processedSubscriptionIds = new Set<string>();

  subscriptions.forEach((subscription) => {
    if (
      processedSubscriptionIds.has(subscription.id) ||
      !isActiveSubscription(subscription, now)
    ) {
      return;
    }

    processedSubscriptionIds.add(subscription.id);

    const items = subscriptionMap.get(subscription.organizationId) ?? [];

    items.push(subscription);

    subscriptionMap.set(subscription.organizationId, items);
  });

  return organizations.map((organization) => {
    const activeSubscriptions = subscriptionMap.get(organization.id) ?? [];

    let quotaBytes: number | null = null;

    if (activeSubscriptions.length === 1) {
      const subscription = activeSubscriptions[0];

      const packageItem = subscription.packageId
        ? packageMap.get(subscription.packageId)
        : undefined;

      const storageGB =
        subscription.customStorageGB ?? packageItem?.maxStorageGB ?? null;

      if (storageGB !== null && Number.isFinite(storageGB) && storageGB >= 0) {
        quotaBytes = storageGB * BYTES_PER_GB;
      }
    }

    return {
      id: organization.id,
      organizationName: organization.organizationName,

      usedBytes: null,
      quotaBytes,
      remainingBytes: null,
      usagePercent: null,
    };
  });
};

export const filterSystemStorageReports = (
  reports: SystemStorageReportItem[],
  filters: SystemStorageReportFilters,
): SystemStorageReportItem[] => {
  if (!filters.organizationId || filters.organizationId === "all") {
    return reports;
  }

  return reports.filter((report) => report.id === filters.organizationId);
};
