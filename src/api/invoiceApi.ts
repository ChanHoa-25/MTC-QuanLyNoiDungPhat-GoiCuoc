import axiosInstance from "./axiosInstance";
import type { ApiResponse } from "../types/api.types";

export interface Invoice {
  id: string;
  invoiceCode: string;
  organizationId: string;
  organizationName: string;
  subscriptionId: string;
  targetPackageId: string | null;
  targetPackageName: string | null;
  amountDue: number;
  status: string;
  transactionType: string;
  paidAt: string | null;
  createdAt: string;
  paymentMethod: string | null;
  paymentInstruction: {
    bankName: string;
    accountNumber: string;
    accountHolder: string;
    transferContent: string;
    amountDue: number;
  } | null;
}
export interface InvoiceFilters {
  organizationId?: string;
  status?: string;
  transactionType?: string;
  search?: string;
}
export interface InvoiceCheckoutRequest {
  organizationId?: string;
  packageId: string;
  transactionType: "Đăng ký mới" | "Gia hạn" | "Nâng cấp" | "Hạ cấp";
  autoRenew?: boolean;
  paymentMethod?: string;
}

function unwrap<T>(response: ApiResponse<T>): T {
  if (!response.success || response.data == null) {
    throw new Error(response.message || "Không thể tải hoặc cập nhật hóa đơn.");
  }
  return response.data;
}

export function getInvoiceError(error: unknown, fallback: string): string {
  const response = (error as { response?: { data?: { message?: string } } } | null)?.response;
  return response?.data?.message || (error instanceof Error ? error.message : fallback);
}

export const invoiceApi = {
  async getAll(filters: InvoiceFilters = {}, signal?: AbortSignal): Promise<Invoice[]> {
    const { data } = await axiosInstance.get<ApiResponse<Invoice[]>>("/Invoices", {
      params: filters,
      signal,
    });
    const invoices = unwrap(data);
    if (!Array.isArray(invoices)) throw new Error("Dữ liệu danh sách hóa đơn không hợp lệ.");
    return invoices;
  },
  async getById(id: string, signal?: AbortSignal): Promise<Invoice> {
    const { data } = await axiosInstance.get<ApiResponse<Invoice>>(
      `/Invoices/${encodeURIComponent(id)}`,
      { signal },
    );
    return unwrap(data);
  },
  async checkout(payload: InvoiceCheckoutRequest): Promise<Invoice> {
    const { data } = await axiosInstance.post<ApiResponse<Invoice>>("/Invoices/checkout", payload);
    return unwrap(data);
  },
  async confirmPayment(id: string): Promise<Invoice> {
    const { data } = await axiosInstance.post<ApiResponse<Invoice>>(
      `/Invoices/${encodeURIComponent(id)}/confirm`,
      {},
    );
    return unwrap(data);
  },
};
