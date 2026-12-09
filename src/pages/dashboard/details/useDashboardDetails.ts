import { useEffect, useState } from "react";
import { isAxiosError } from "axios";

import { authApi } from "../../../api/authApi";
import { facilityApi } from "../../../api/facilityApi";
import deviceApi from "../../../api/deviceApi";
import mediaApi from "../../../api/mediaApi";

import type { MediaApiItem } from "../../../api/mediaApi";
import type { Facility } from "../../../types/facility.types";
import type { DeviceResponse } from "../../../types/device.types";

import { scopeDashboardFacilities } from "../dashboardData";

export { descendantIds } from "../dashboardData";

export function useDashboardDetails(includeMedia: boolean) {
  const [facilities, setFacilities] = useState<Facility[]>([]);

  const [devices, setDevices] = useState<DeviceResponse[]>([]);

  const [media, setMedia] = useState<MediaApiItem[]>([]);
  const [mediaError, setMediaError] = useState("");
  const [devicesError, setDevicesError] = useState("");
  const [deviceFacilityId, setDeviceFacilityId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let isMounted = true;

    setLoading(true);
    setError("");
    setFacilities([]);
    setDevices([]);
    setMedia([]);
    setMediaError("");
    setDevicesError("");
    setDeviceFacilityId(null);

    const loadData = async () => {
      try {
        const user = await authApi.getMe();

        const organizationId = user.organizationId;

        if (!organizationId) {
          throw new Error("Tài khoản không thuộc tổ chức.");
        }

        const facilityResponse =
          await facilityApi.getByOrganization(organizationId);

        if (
          !facilityResponse.success ||
          !Array.isArray(facilityResponse.data)
        ) {
          throw new Error("Không thể tải danh sách cơ sở.");
        }

        const scoped = scopeDashboardFacilities(
          facilityResponse.data,
          organizationId,
          user.facilityId,
        );
        const allowedIds = new Set(scoped.map(({ id }) => id));

        if (!isMounted) return;

        const [deviceResult, mediaResult] = await Promise.allSettled([
          deviceApi.getAll({
            organizationId,
            facilityId: user.facilityId || undefined,
          }),
          includeMedia ? mediaApi.getAll() : Promise.resolve([] as MediaApiItem[]),
        ]);

        if (!isMounted) return;

        setFacilities(scoped);
        setDeviceFacilityId(user.facilityId ?? null);

        if (deviceResult.status === "fulfilled" && Array.isArray(deviceResult.value)) {
          setDevices(
            deviceResult.value.filter(
              (device) =>
                device.organizationId === organizationId &&
                allowedIds.has(device.facilityId),
            ),
          );
        } else {
          const message = "Không thể tải số liệu thiết bị.";
          if (!includeMedia) throw new Error(message);
          setDevicesError(message);
        }

        if (includeMedia) {
          if (mediaResult.status === "fulfilled" && Array.isArray(mediaResult.value)) {
            setMedia(
              mediaResult.value.filter(
                (item) =>
                  item.organizationId === organizationId &&
                  (!user.facilityId ||
                    (!!item.facilityId && allowedIds.has(item.facilityId))),
              ),
            );
          } else {
            const reason = mediaResult.status === "rejected" ? mediaResult.reason : null;
            setMediaError(
              isAxiosError(reason) && reason.response?.status === 403
                ? "Tài khoản này không có quyền xem Media."
                : "Không thể tải dữ liệu Media.",
            );
          }
        }
      } catch (err) {
        if (!isMounted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Không thể tải dữ liệu thống kê.",
        );

        console.error("Không thể tải Dashboard chi tiết:", err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    void loadData();

    return () => {
      isMounted = false;
    };
  }, [includeMedia, revision]);

  const retry = () => {
    setRevision((previous) => previous + 1);
  };

  return {
    facilities,
    devices,
    media,
    mediaError,
    devicesError,
    deviceFacilityId,
    loading,
    error,
    retry,
  };
}
