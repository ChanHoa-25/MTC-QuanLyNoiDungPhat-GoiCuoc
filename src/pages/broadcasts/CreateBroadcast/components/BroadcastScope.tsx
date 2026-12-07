import { useMemo, useState } from "react";
import type { TableColumnsType } from "antd";
import { Info, SquarePen } from "lucide-react";

import AppIconButton from "../../../../components/common/AppIconButton";
import AppSearch from "../../../../components/common/AppSearch";
import AppTable from "../../../../components/common/AppTable";

import DeviceBroadcastHistoryModal from "./DeviceBroadcastHistoryModal";

export interface BroadcastDevice {
  id: string;
  name: string;
  facilityId: string;
  facility: string;
  address: string;
}

interface BroadcastScopeProps {
  devices: BroadcastDevice[];
  loading?: boolean;
  showTitle?: boolean;
  disabled?: boolean;
  checkedDeviceIds: string[];
  onCheckedDeviceIdsChange: (ids: string[]) => void;
  error?: string;
  deviceKeyword: string;
  onDeviceKeywordChange: (value: string) => void;
  onOpenDeviceModal: () => void;
}

function BroadcastScope({
  devices,
  loading = false,
  showTitle = true,
  disabled = false,
  checkedDeviceIds,
  onCheckedDeviceIdsChange,
  error,
  deviceKeyword,
  onDeviceKeywordChange,
  onOpenDeviceModal,
}: BroadcastScopeProps) {
  const [detailId, setDetailId] = useState<string | null>(null);

  const filteredDevices = useMemo(() => {
    const keyword = deviceKeyword.trim().toLocaleLowerCase("vi");

    if (!keyword) {
      return devices;
    }

    return devices.filter(({ name, facility, address }) =>
      [name, facility, address].some((value) =>
        value.toLocaleLowerCase("vi").includes(keyword),
      ),
    );
  }, [devices, deviceKeyword]);

  const detailDevice = devices.find(({ id }) => id === detailId);

  const columns: TableColumnsType<BroadcastDevice> = [
    {
      title: "STT",
      key: "index",
      width: 55,
      align: "center",
      render: (_value, _record, index) => index + 1,
    },
    {
      title: "Thiết bị",
      dataIndex: "name",
      key: "name",
      width: 112,
      ellipsis: true,
      render: (name: string) => name || "—",
    },
    {
      title: "Cơ sở lắp đặt",
      dataIndex: "facility",
      key: "facility",
      width: 126,
      ellipsis: true,
      render: (facility: string) => facility || "—",
    },
    {
      title: "Địa chỉ lắp đặt",
      dataIndex: "address",
      key: "address",
      render: (address: string) => (
        <span
          title={address || undefined}
          style={{
            display: "-webkit-box",
            WebkitBoxOrient: "vertical",
            WebkitLineClamp: 2,
            overflow: "hidden",
            overflowWrap: "anywhere",
          }}>
          {address || "—"}
        </span>
      ),
    },
    {
      title: "",
      key: "detail",
      width: 52,
      align: "center",
      render: (_value, device) => (
        <AppIconButton
          aria-label={`Xem lịch sử phát của ${device.name}`}
          tooltip="Xem lịch sử phát"
          icon={<Info size={22} color="#f26d21" />}
          size={32}
          iconSize={22}
          onClick={() => setDetailId(device.id)}
        />
      ),
    },
  ];

  return (
    <section className={showTitle ? "create-broadcast__section create-broadcast__scope-section" : undefined}>
      {showTitle && <h2>4. Phạm vi phát</h2>}

      <div className="create-broadcast__device-search">
        <AppSearch
          width="100%"
          value={deviceKeyword}
          aria-label="Tìm thiết bị trong phạm vi phát"
          placeholder="Nhập tên thiết bị, cơ sở hoặc địa chỉ"
          onChange={onDeviceKeywordChange}
          onSearch={onDeviceKeywordChange}
          allowClear
          disabled={loading}
        />

        <AppIconButton
          aria-label="Mở hộp chọn thiết bị"
          tooltip="Chọn thiết bị phát"
          icon={<SquarePen size={22} />}
          size={44}
          iconSize={22}
          style={{ width: 72 }}
          className="create-broadcast__outline-icon"
          onClick={onOpenDeviceModal}
          disabled={loading || disabled}
        />
      </div>

      <div className="create-broadcast__table-wrap">
        <AppTable<BroadcastDevice>
          rowKey="id"
          className="create-broadcast__device-table"
          columns={columns}
          dataSource={filteredDevices}
          loading={loading}
          pagination={false}
          size="small"
          scroll={{ x: 580 }}
          selectable
          rowSelection={{
            selectedRowKeys: checkedDeviceIds,
            preserveSelectedRowKeys: true,
            onChange: (keys) => onCheckedDeviceIdsChange(keys.map(String)),
            getCheckboxProps: () => ({ disabled: loading || disabled }),
          }}
          showSelectedCount={false}
          locale={{
            emptyText:
              devices.length > 0
                ? "Không tìm thấy thiết bị phù hợp"
                : "Chưa chọn thiết bị phát",
          }}
        />
      </div>

      {error && (
        <div className="create-broadcast__field-error" role="alert">
          {error}
        </div>
      )}

      {detailDevice && (
        <DeviceBroadcastHistoryModal
          key={detailDevice.id}
          deviceId={detailDevice.id}
          deviceName={detailDevice.name}
          onClose={() => setDetailId(null)}
        />
      )}
    </section>
  );
}

export default BroadcastScope;
