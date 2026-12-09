import type { OrganizationItem } from "../../../../api/organizationApi";

import type {
  SubscriptionItem,
  PackageItem,
} from "../../../../api/subscriptionApi";

import type {
  OrganizationRevenueResponse,
  SystemRevenueReportItem,
  SystemRevenueReportFilters,
  RevenueChartItem,
} from "../types/revenueReport.types";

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

export const formatRevenue = (value: number | null): string => {
  if (value === null) {
    return "—";
  }

  return `${value.toLocaleString("vi-VN", {
    maximumFractionDigits: 2,
  })} đ`;
};

export const mapSystemRevenueReports = (
  organizations: OrganizationItem[],
  subscriptions: SubscriptionItem[],
  packages: PackageItem[],
  revenues: OrganizationRevenueResponse[],
): SystemRevenueReportItem[] => {
  const now = Date.now();

  const packageMap = new Map(packages.map((item) => [item.id, item]));

  const revenueMap = new Map<string, OrganizationRevenueResponse>();

  revenues.forEach((item) => {
    const current = revenueMap.get(item.organizationId);

    revenueMap.set(item.organizationId, {
      organizationId: item.organizationId,
      revenue: (current?.revenue ?? 0) + item.revenue,
      transactions: (current?.transactions ?? 0) + item.transactions,
    });
  });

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

  const reports: SystemRevenueReportItem[] = organizations.map((organization) => {
    const revenueItem = revenueMap.get(organization.id);

    const activeSubscriptions = subscriptionMap.get(organization.id) ?? [];

    let packageId: string | null = null;
    let packageName: string | null = null;

    if (activeSubscriptions.length === 1) {
      const subscription = activeSubscriptions[0];

      packageId = subscription.packageId ?? null;

      const packageItem = packageId ? packageMap.get(packageId) : undefined;

      packageName =
        subscription.customPackageName?.trim() ||
        packageItem?.packageName ||
        null;
    }

    return {
      id: organization.id,
      organizationName: organization.organizationName,
      revenue: revenueItem?.revenue ?? 0,
      transactions: revenueItem?.transactions ?? 0,
      packageId,
      packageName,
    };
  });

  // Hóa đơn lịch sử có thể thuộc tổ chức không còn trong danh sách hiện tại.
  const knownOrganizationIds = new Set(organizations.map(({ id }) => id));
  revenueMap.forEach(({ organizationId, revenue, transactions }) => {
    if (!knownOrganizationIds.has(organizationId)) {
      reports.push({
        id: organizationId,
        organizationName: `Tổ chức (${organizationId})`,
        revenue,
        transactions,
        packageId: null,
        packageName: null,
      });
    }
  });

  return reports;
};

export const filterSystemRevenueReports = (
  reports: SystemRevenueReportItem[],
  filters: SystemRevenueReportFilters,
): SystemRevenueReportItem[] => {
  if (!filters.organizationId || filters.organizationId === "all") {
    return reports;
  }

  return reports.filter((report) => report.id === filters.organizationId);
};

export const mapRevenueChartData = (
  reports: SystemRevenueReportItem[],
): RevenueChartItem[] =>
  reports.map((report) => ({
    id: report.id,
    name: report.organizationName,
    value: report.revenue,
  }));

export const mapRevenuePieData = (
  reports: SystemRevenueReportItem[],
): RevenueChartItem[] =>
  reports
    .filter((report) => report.revenue > 0)
    .map((report) => ({
      id: report.id,
      name: report.organizationName,
      value: report.revenue,
    }));

export const mapCurrentPackageChartData = (
  reports: SystemRevenueReportItem[],
): RevenueChartItem[] => {
  const packageMap = new Map<string, RevenueChartItem>();

  reports.forEach((report) => {
    if (!report.packageName) {
      return;
    }

    const key = report.packageId ?? `custom:${report.packageName}`;

    const current = packageMap.get(key);

    if (current) {
      current.value += 1;
      return;
    }

    packageMap.set(key, {
      id: key,
      name: report.packageName,
      value: 1,
    });
  });

  return Array.from(packageMap.values());
};

export const summarizeRevenueReports = (reports: SystemRevenueReportItem[]) =>
  reports.reduce(
    (summary, report) => ({
      revenue: summary.revenue + report.revenue,
      transactions: summary.transactions + report.transactions,
      organizations: summary.organizations + 1,
    }),
    {
      revenue: 0,
      transactions: 0,
      organizations: 0,
    },
  );
