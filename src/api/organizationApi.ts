import axiosInstance from "./axiosInstance";
import type { ApiResponse } from "../types/api.types";

export interface OrganizationDto {
  id: string;
  organizationCode: string;
  organizationName: string;
  taxCode: string;
  address: string;
  status: string;
  effectiveDate: string;
  createdAt: string;
}

export interface CreateOrganizationDto {
  organizationCode: string;
  organizationName: string;
  taxCode?: string;
  address?: string;
  effectiveDate?: string;
}

export interface UpdateOrganizationDto {
  organizationName: string;
  taxCode?: string;
  address?: string;
  status?: string;
}

export const organizationApi = {
  // Lấy toàn bộ danh sách tổ chức
  getAll: async (): Promise<ApiResponse<OrganizationDto[]>> => {
    const response =
      await axiosInstance.get<ApiResponse<OrganizationDto[]>>("/Organizations");
    return response.data;
  },

  // Lấy chi tiết tổ chức theo ID
  getById: async (id: string): Promise<ApiResponse<OrganizationDto>> => {
    const response = await axiosInstance.get<ApiResponse<OrganizationDto>>(
      `/Organizations/${id}`,
    );
    return response.data;
  },

  // Thêm mới tổ chức
  create: async (
    data: CreateOrganizationDto,
  ): Promise<ApiResponse<OrganizationDto>> => {
    const response = await axiosInstance.post<ApiResponse<OrganizationDto>>(
      "/Organizations",
      data,
    );
    return response.data;
  },

  // Cập nhật thông tin tổ chức
  update: async (
    id: string,
    data: UpdateOrganizationDto,
  ): Promise<ApiResponse<OrganizationDto>> => {
    const response = await axiosInstance.put<ApiResponse<OrganizationDto>>(
      `/Organizations/${id}`,
      data,
    );
    return response.data;
  },

  // Xóa tổ chức (Soft Delete)
  delete: async (id: string): Promise<ApiResponse<boolean>> => {
    const response = await axiosInstance.delete<ApiResponse<boolean>>(
      `/Organizations/${id}`,
    );
    return response.data;
  },
};
