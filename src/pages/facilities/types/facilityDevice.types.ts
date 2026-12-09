export type DeviceActivityStatus = "active" | "inactive";
export type DeviceConnectionStatus = "connected" | "disconnected";

export interface FacilityDevice {
  id: string;
  facilityId: string;
  identifier: string;
  name: string;
  ipAddress: string;
  facilityName: string;
  activityStatus: DeviceActivityStatus;
  connectionStatus: DeviceConnectionStatus;

  provider?: string;
  simPhoneNumber?: string;
  simSerial?: string;
  tag?: string;

  deviceGroup?: string;
  description?: string;

  address?: string;
  longitude?: string;
  latitude?: string;
}

export interface FacilityDeviceFormValues {
  name: string;
  identifier: string;
  provider: string;
  simSerial: string;
  simPhoneNumber: string;

  ipAddress?: string;
  tag?: string;
}
