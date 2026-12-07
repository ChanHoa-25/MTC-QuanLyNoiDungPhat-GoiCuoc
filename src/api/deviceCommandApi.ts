import axiosInstance from "./axiosInstance";
import type { ApiResponse } from "../types/api.types";

export interface DeviceCommandResult {
  deviceId: string;
  commandId: string;
  sentRealtime: boolean;
  volume: number | null;
}

export interface DeviceCommandBatchResult {
  count: number;
  results: DeviceCommandResult[];
}

function checkResult<T>(result: ApiResponse<T>): T {
  if (!result.success) {
    throw new Error(result.message || "Không thể gửi lệnh thiết bị.");
  }

  return result.data;
}

const deviceCommandApi = {
  setVolume: async (id: string, volume: number): Promise<DeviceCommandResult> => {
    const response = await axiosInstance.post<
      ApiResponse<DeviceCommandResult>
    >(`/devices/${encodeURIComponent(id)}/commands/volume`, { volume });

    return checkResult(response.data);
  },

  setVolumeMany: async (
    deviceIds: string[],
    volume: number,
  ): Promise<DeviceCommandBatchResult> => {
    const response = await axiosInstance.post<
      ApiResponse<DeviceCommandBatchResult>
    >("/devices/commands/volume", { volume, deviceIds });

    return checkResult(response.data);
  },

  reboot: async (id: string): Promise<DeviceCommandResult> => {
    const response = await axiosInstance.post<ApiResponse<DeviceCommandResult>>(
      `/devices/${encodeURIComponent(id)}/commands/reboot`,
    );

    return checkResult(response.data);
  },

  rebootMany: async (
    deviceIds: string[],
  ): Promise<DeviceCommandBatchResult> => {
    const response = await axiosInstance.post<
      ApiResponse<DeviceCommandBatchResult>
    >("/devices/commands/reboot", { deviceIds });

    return checkResult(response.data);
  },
};

export default deviceCommandApi;
