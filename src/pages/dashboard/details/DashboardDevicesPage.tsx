import { useState } from "react";
import { Alert } from "antd";

import type { DeviceResponse } from "../../../types/device.types";
import { isDeviceOnline } from "../DashboardPage";

import { descendantIds, useDashboardDetails } from "./useDashboardDetails";

import {
  DetailLayout,
  DetailFilter,
  FacilityFilter,
  StatusPie,
  DetailTable,
} from "./DashboardDetailShared";

const CONNECTION_GROUPS = [
  {
    key: "online",
    name: "Đang kết nối",
    color: "#286bd2",
  },
  {
    key: "offline",
    name: "Mất kết nối",
    color: "#f44747",
  },
  {
    key: "inactive",
    name: "Ngưng hoạt động",
    color: "#bfbfbf",
  },
  {
    key: "unknown",
    name: "Chưa xác định",
    color: "#888888",
  },
];

const PLAYING_GROUPS = [
  {
    key: "playing",
    name: "Đang phát bản tin",
    color: "#286bd2",
  },
  {
    key: "stopped",
    name: "Không phát bản tin",
    color: "#f44747",
  },
  {
    key: "unknown",
    name: "Chưa xác định",
    color: "#888888",
  },
];

function normalize(value?: string | null) {
  return (value || "").trim().toLowerCase();
}

function getConnectionStatus(device: DeviceResponse) {
  if (!device.activeStatus) {
    return "inactive";
  }

  if (isDeviceOnline(device.connectionStatus)) {
    return "online";
  }

  const status = normalize(device.connectionStatus);

  if (
    ["offline", "disconnected", "mất kết nối", "không kết nối"].includes(status)
  ) {
    return "offline";
  }

  return "unknown";
}

function getPlayingStatus(device: DeviceResponse) {
  const status = normalize(device.playStatus);

  if (["playing", "đang phát", "đang phát bản tin"].includes(status)) {
    return "playing";
  }

  if (
    [
      "stopped",
      "idle",
      "notplaying",
      "dừng phát bản tin",
      "không phát",
      "không phát bản tin",
    ].includes(status)
  ) {
    return "stopped";
  }

  return "unknown";
}

function DashboardDevicesPage() {
  const data = useDashboardDetails(false);

  const [facilityId, setFacilityId] = useState("");
  const [groupId, setGroupId] = useState("");

  const allowedIds = facilityId
    ? descendantIds(data.facilities, facilityId)
    : null;

  const scopedFacilityId = data.deviceFacilityId;
  const selectedFacilityOutsideDeviceScope = Boolean(
    allowedIds && scopedFacilityId && !allowedIds.has(scopedFacilityId),
  );
  const scopedFacilityName =
    data.facilities.find(({ id }) => id === scopedFacilityId)?.facilityName ||
    "cơ sở được gán";

  const facilityDevices = data.devices.filter(
    (device) => !allowedIds || allowedIds.has(device.facilityId),
  );

  const deviceGroups = Array.from(
    new Map(
      facilityDevices
        .filter((device) => device.deviceGroupId)
        .map((device) => [
          device.deviceGroupId!,
          device.deviceGroupName || device.deviceGroupId!,
        ]),
    ).entries(),
  );

  const devices = facilityDevices.filter(
    (device) => !groupId || device.deviceGroupId === groupId,
  );

  const getFacilityName = (device: DeviceResponse) =>
    data.facilities.find((facility) => facility.id === device.facilityId)
      ?.facilityName || "Chưa xác định";

  const connectionChartData = CONNECTION_GROUPS.map((group) => ({
    name: group.name,
    color: group.color,
    value: devices.filter((device) => getConnectionStatus(device) === group.key)
      .length,
  }));

  const playingChartData = PLAYING_GROUPS.map((group) => ({
    name: group.name,
    color: group.color,
    value: devices.filter((device) => getPlayingStatus(device) === group.key)
      .length,
  }));

  const renderDeviceTable = (title: string, rows: DeviceResponse[]) => (
    <DetailTable<DeviceResponse>
      key={`${facilityId}-${groupId}-${title}`}
      title={title}
      rows={rows}
      columns={[
        {
          title: "Thiết bị",
          dataIndex: "deviceName",
        },
        {
          title: "Cơ sở",
          render: (_, device) => getFacilityName(device),
        },
        {
          title: "Nhóm thiết bị",
          render: (_, device) => device.deviceGroupName || "—",
        },
      ]}
      describe={(device) => [
        {
          label: "Mã thiết bị",
          value: device.deviceCode,
        },
        {
          label: "Tên thiết bị",
          value: device.deviceName,
        },
        {
          label: "Cơ sở",
          value: getFacilityName(device),
        },
        {
          label: "Nhóm thiết bị",
          value: device.deviceGroupName || "—",
        },
        {
          label: "Trạng thái kết nối",
          value: device.connectionStatus,
        },
        {
          label: "Trạng thái phát bản tin",
          value: device.playStatus || "—",
        },
        {
          label: "Trạng thái hoạt động",
          value: device.activeStatus ? "Hoạt động" : "Ngưng hoạt động",
        },
        {
          label: "Địa chỉ lắp đặt",
          value: device.installationAddress || "—",
        },
      ]}
    />
  );

  return (
    <DetailLayout
      title="Dashboard thiết bị"
      loading={data.loading}
      error={data.error}
      retry={data.retry}>
      <div className="dashboard-detail-filters">
        <FacilityFilter
          facilities={data.facilities}
          value={facilityId}
          onChange={(value) => {
            setFacilityId(value);
            setGroupId("");
          }}
        />

        <DetailFilter
          label="Nhóm thiết bị"
          value={groupId}
          onChange={setGroupId}
          options={[
            {
              value: "",
              label: "Tất cả",
            },
            ...deviceGroups.map(([value, label]) => ({
              value,
              label,
            })),
          ]}
        />
      </div>

      {scopedFacilityId && (
        <Alert
          type="info"
          showIcon
          message={
            selectedFacilityOutsideDeviceScope
              ? `Chưa có số liệu thiết bị cho cơ sở đang chọn. Hệ thống chỉ cung cấp số liệu của ${scopedFacilityName} cho tài khoản này.`
              : `Số liệu thiết bị chỉ tính tại ${scopedFacilityName}, không gồm cơ sở con.`
          }
        />
      )}

      {!selectedFacilityOutsideDeviceScope && (
        <>
          {/* Biểu đồ thống kê */}

          <div className="dashboard-detail-grid">
            <StatusPie
              title="Tỷ lệ hoạt động của thiết bị"
              data={connectionChartData}
            />

            <StatusPie
              title="Tỷ lệ phát bản tin của thiết bị"
              data={playingChartData}
            />
          </div>

          <Alert
            type="info"
            showIcon
            message="Biểu đồ phản ánh trạng thái kết nối và phát hiện tại, không phải lịch sử phát."
          />

          {/* Danh sách thiết bị theo trạng thái */}

          <div className="dashboard-detail-grid">
            <div>
              {CONNECTION_GROUPS.filter(
                (group) =>
                  group.key !== "unknown" ||
                  devices.some(
                    (device) => getConnectionStatus(device) === "unknown",
                  ),
              ).map((group) =>
                renderDeviceTable(
                  `Danh sách thiết bị ${group.name.toLowerCase()}`,
                  devices.filter(
                    (device) => getConnectionStatus(device) === group.key,
                  ),
                ),
              )}
            </div>

            <div>
              {PLAYING_GROUPS.filter(
                (group) =>
                  group.key !== "unknown" ||
                  devices.some((device) => getPlayingStatus(device) === "unknown"),
              ).map((group) =>
                renderDeviceTable(
                  `Danh sách thiết bị ${group.name.toLowerCase()}`,
                  devices.filter(
                    (device) => getPlayingStatus(device) === group.key,
                  ),
                ),
              )}
            </div>
          </div>
        </>
      )}
    </DetailLayout>
  );
}

export default DashboardDevicesPage;
