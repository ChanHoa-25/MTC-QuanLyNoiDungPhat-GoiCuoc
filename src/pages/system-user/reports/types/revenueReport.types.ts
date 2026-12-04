export interface OrganizationRevenueResponse {
  organizationId: string;
  revenue: number;
  transactions: number;
}

export interface PackageRevenueResponse {
  packageId: string | null;
  revenue: number;
  transactions: number;
}

export interface SystemRevenueReportItem {
  id: string;
  organizationName: string;
  revenue: number;
  transactions: number;
  packageId: string | null;
  packageName: string | null;
}

export interface SystemRevenueReportFilters {
  organizationId: string;
  from?: string;
  to?: string;
}
export interface PackageDistributionItem {
  packageId: string | null;
  packageName: string | null;
  packageType: string;
  organizations: number;
}

export interface PackageDistributionResponse {
  readyMadeOrganizations: number;
  customOrganizations: number;
  byPackage: PackageDistributionItem[];
}

export interface RevenueReportParams {
  from?: string;
  to?: string;
}

export interface RevenueChartItem {
  id: string;
  name: string;
  value: number;
  [key: string]: string | number;
}
