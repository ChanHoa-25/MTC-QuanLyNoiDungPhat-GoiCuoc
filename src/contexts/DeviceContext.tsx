import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import deviceApi from "../api/deviceApi";
import deviceVendorApi from "../api/deviceVendorApi";
import type {
  CreateDeviceRequest,
  UpdateDeviceRequest,
} from "../types/device.types";

import { useAuth } from "./AuthContext";
import { useFacility } from "./FacilityContext";

import type { Device } from "../pages/devices/types/device.types";
import { toDeviceView } from "../pages/devices/utils/deviceAdapter";
import { flattenFacilities } from "../pages/facilities/utils/facility.utils";

interface DeviceContextType {
  devices: Device[];
  loading: boolean;
  error: string | null;
  refreshDevices: () => Promise<void>;
  getDeviceById: (id: string) => Device | undefined;
  addDevice: (device: Device) => Promise<void>;
  updateDevice: (id: string, data: Partial<Device>) => Promise<void>;
  deleteDevices: (ids: string[]) => Promise<void>;
}

const DeviceContext = createContext<DeviceContextType | undefined>(undefined);

interface DeviceProviderProps {
  children: ReactNode;
}

function parseCoordinate(
  value: string | undefined,
  previousValue: number | null | undefined,
  fallback: number,
): number {
  if (value?.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }

  return previousValue ?? fallback;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Không thể xử lý thiết bị.";
}

export function DeviceProvider({ children }: DeviceProviderProps) {
  const { user, loading: authLoading } = useAuth();
  const { facilities, loading: facilitiesLoading } = useFacility();

  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const refreshDevices = useCallback(async () => {
    if (authLoading || facilitiesLoading) return;

    const requestId = ++requestIdRef.current;

    if (!user) {
      setDevices([]);
      setError(null);
      setLoading(false);
      return;
    }

    const organizationId = user.isSuperAdmin
      ? undefined
      : (user.organizationId ?? undefined);

    if (!user.isSuperAdmin && !organizationId) {
      setDevices([]);
      setError("Không xác định được tổ chức của tài khoản.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [apiDevices, vendors] = await Promise.all([
        deviceApi.getAll(organizationId ? { organizationId } : undefined),
        deviceVendorApi
          .getAll(organizationId ? { organizationId } : undefined)
          .catch(() => []),
      ]);

      if (requestId !== requestIdRef.current) return;

      const facilityNameById = new Map(
        flattenFacilities(facilities).map((facility) => [
          facility.id,
          facility.facilityName,
        ]),
      );

      const vendorById = new Map(vendors.map((vendor) => [vendor.id, vendor]));
      const vendorByName = new Map(
        vendors.map((vendor) => [vendor.vendorName.toLowerCase(), vendor]),
      );

      setDevices(
        apiDevices.map((item) => {
          const vendor =
            (item.deviceVendorId
              ? vendorById.get(item.deviceVendorId)
              : undefined) ??
            (item.vendorName
              ? vendorByName.get(item.vendorName.toLowerCase())
              : undefined);

          return toDeviceView(
            item,
            facilityNameById.get(item.facilityId) ?? "",
            vendor?.contactPhone ?? "",
          );
        }),
      );
    } catch (loadError) {
      if (requestId === requestIdRef.current) {
        setError(getErrorMessage(loadError));
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [authLoading, facilitiesLoading, facilities, user]);

  useEffect(() => {
    if (!authLoading && !facilitiesLoading) {
      void refreshDevices();
    }
  }, [authLoading, facilitiesLoading, refreshDevices]);

  useEffect(
    () => () => {
      requestIdRef.current += 1;
    },
    [],
  );

  const getDeviceById = useCallback(
    (id: string) => devices.find((device) => device.id === id),
    [devices],
  );

  const addDevice = useCallback(
    async (device: Device) => {
      const facility = flattenFacilities(facilities).find(
        (item) => item.id === device.facilityId,
      );

      const organizationId =
        device.apiSnapshot?.organizationId ??
        facility?.organizationId ??
        user?.organizationId;

      if (!organizationId) {
        throw new Error("Không xác định được tổ chức của cơ sở đã chọn.");
      }

      const request: CreateDeviceRequest = {
        organizationId,
        facilityId: device.facilityId,
        deviceCode: device.code.trim().toUpperCase(),
        deviceName: device.name.trim(),
        description: device.description?.trim() || null,
        simPhoneNumber: device.simPhone?.trim() || null,
        simSerialNumber: device.simSerial?.trim() || null,
        osType: device.apiSnapshot?.osType || "Android",
        vendorName: device.supplier.trim() || null,
        deviceVendorId: device.apiSnapshot?.deviceVendorId ?? undefined,
        deviceGroupId: device.apiSnapshot?.deviceGroupId ?? undefined,
        activeStatus: device.status === "active",
        volume: device.volume ?? 50,
        latitude: parseCoordinate(device.latitude, null, 10.769878),
        longitude: parseCoordinate(device.longitude, null, 106.651172),
        installationAddress: device.location.trim() || null,
      };

      await deviceApi.create(request);
      await refreshDevices();
    },
    [facilities, user, refreshDevices],
  );

  const updateDevice = useCallback(
    async (id: string, data: Partial<Device>) => {
      const current = devices.find((device) => device.id === id);

      if (!current) {
        throw new Error("Không tìm thấy dữ liệu thiết bị để cập nhật.");
      }

      // Fetch the latest server copy before PUT. Device status can change while
      // the edit form is open, and must not be replaced by a stale context snapshot.
      const original = await deviceApi.getById(id);

      const supplierChanged =
        data.supplier !== undefined &&
        data.supplier.trim().toLowerCase() !==
          (original.vendorName ?? "").trim().toLowerCase();

      const request: UpdateDeviceRequest = {
        organizationId: original.organizationId,
        facilityId: data.facilityId ?? original.facilityId,
        deviceCode: (data.code ?? original.deviceCode).trim().toUpperCase(),
        deviceName: (data.name ?? original.deviceName).trim(),

        description: (data.description ?? original.description ?? "").trim() || null,
        serialNumber: original.serialNumber,
        ipAddress: original.ipAddress,
        simPhoneNumber: data.simPhone ?? original.simPhoneNumber,
        simSerialNumber: data.simSerial ?? original.simSerialNumber,
        tag: original.tag,

        osType: original.osType || "Android",
        vendorName: data.supplier?.trim() || original.vendorName,
        deviceVendorId: supplierChanged ? null : original.deviceVendorId,
        deviceGroupId: original.deviceGroupId,

        activeStatus:
          data.status === undefined
            ? original.activeStatus
            : data.status === "active",
        volume: data.volume ?? original.volume,

        screenshotUrl: original.screenshotUrl,
        screenshotSizeInBytes: original.screenshotSizeInBytes ?? 0,
        lastScreenshotAt: original.lastScreenshotAt,

        latitude: parseCoordinate(data.latitude, original.latitude, 10.769878),
        longitude: parseCoordinate(
          data.longitude,
          original.longitude,
          106.651172,
        ),
        installationAddress: (data.location ?? original.installationAddress ?? "")
          .trim() || null,

        connectionStatus: original.connectionStatus || "Mất kết nối",
        playStatus: original.playStatus || "Dừng phát bản tin",
        lastOnlineAt: original.lastOnlineAt,
      };

      await deviceApi.update(id, request);
      await refreshDevices();
    },
    [devices, refreshDevices],
  );

  const deleteDevices = useCallback(
    async (ids: string[]) => {
      const failedIds: string[] = [];
      let firstError: unknown;

      for (const id of ids) {
        try {
          await deviceApi.remove(id);
        } catch (requestError) {
          failedIds.push(id);
          firstError ??= requestError;
        }
      }

      // Tải lại để Context khớp backend, kể cả khi một lệnh xóa bị lỗi.
      await refreshDevices();

      if (failedIds.length > 0) {
        const succeededCount = ids.length - failedIds.length;
        const detail =
          firstError instanceof Error ? ` ${firstError.message}` : "";
        throw new Error(
          `Đã xóa ${succeededCount}/${ids.length} thiết bị; ${failedIds.length} thiết bị chưa xóa được.${detail}`,
        );
      }
    },
    [refreshDevices],
  );

  const value = useMemo<DeviceContextType>(
    () => ({
      devices,
      loading,
      error,
      refreshDevices,
      getDeviceById,
      addDevice,
      updateDevice,
      deleteDevices,
    }),
    [
      devices,
      loading,
      error,
      refreshDevices,
      getDeviceById,
      addDevice,
      updateDevice,
      deleteDevices,
    ],
  );

  return (
    <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>
  );
}

export function useDevices() {
  const context = useContext(DeviceContext);

  if (!context) {
    throw new Error("useDevices phải được sử dụng bên trong DeviceProvider");
  }

  return context;
}
