import axiosInstance from "./axiosInstance";
import type { ApiResponse } from "../types/api.types";

export interface DeviceActivityLogResponse {
  id: string;
  deviceId: string;
  deviceCode: string;
  deviceName: string;
  userId: string | null;
  actionType: string;
  actionDetail: string | null;
  errorCodeRef: string | null;
  ipAddress: string | null;
  result: string;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export interface GetActivityLogsParams {
  deviceId?: string;
  actionType?: string;
  result?: string;
}

function checkResult<T>(result: ApiResponse<T>): T {
  if (!result.success) {
    throw new Error(result.message || "Không thể tải nhật ký hoạt động.");
  }

  return result.data;
}

const activityLogApi = {
  getLogs: async (
    params?: GetActivityLogsParams,
  ): Promise<DeviceActivityLogResponse[]> => {
    const response = await axiosInstance.get<
      ApiResponse<DeviceActivityLogResponse[]>
    >("/device-activity-logs", { params });

    return checkResult(response.data);
  },
};

export { activityLogApi };
export default activityLogApi;
