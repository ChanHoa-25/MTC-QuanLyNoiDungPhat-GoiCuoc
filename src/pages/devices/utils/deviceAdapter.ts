import type { DeviceResponse } from "../../../types/device.types";
import type { Device } from "../types/device.types";

export function isDeviceConnected(status?: string | null): boolean {
  const normalized = status?.trim().toLowerCase();
  return normalized === "đang kết nối" || normalized === "đã kết nối" ||
    normalized === "kết nối" || normalized === "connected" || normalized === "online";
}

export function toDeviceView(
  item: DeviceResponse,
  facilityName = "",
  supplierPhone = "",
): Device {
  return {
    id: item.id,
    name: item.deviceName,
    code: item.deviceCode,
    supplier: item.vendorName ?? "",
    location: item.installationAddress ?? "",
    facilityId: item.facilityId,
    facilityName,
    status: item.activeStatus ? "active" : "inactive",
    connection: isDeviceConnected(item.connectionStatus) ? "online" : "offline",
    broadcast: item.playStatus === "Đang phát bản tin" ? "playing" : "stopped",
    longitude: item.longitude == null ? "" : String(item.longitude),
    latitude: item.latitude == null ? "" : String(item.latitude),
    simPhone: item.simPhoneNumber ?? "",
    simSerial: item.simSerialNumber ?? "",
    description: item.description ?? "",
    supplierPhone,
    volume: item.volume,
    apiSnapshot: item,
  };
}

export function toBackendConnectionStatus(value: Device["connection"]): string {
  return value === "online" ? "Đang kết nối" : "Mất kết nối";
}

export function toBackendPlayStatus(value: Device["broadcast"]): string {
  return value === "playing" ? "Đang phát bản tin" : "Dừng phát bản tin";
}
