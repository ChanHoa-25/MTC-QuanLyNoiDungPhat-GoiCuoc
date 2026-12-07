import { useEffect, useMemo, useState } from "react";
import type { Key } from "react";

import { Form, message } from "antd";
import type { TableColumnsType } from "antd";
import { useNavigate } from "react-router-dom";

import {
  Plus,
  Trash2,
  RefreshCw,
  Volume2,
  SquarePen,
  Info,
} from "lucide-react";

import { ROUTES } from "../../constants/route.constants";

import AppFilter, { AppFilterField } from "../../components/common/AppFilter";
import AppSelect from "../../components/common/AppSelect";
import AppSearch from "../../components/common/AppSearch";
import AppTable from "../../components/common/AppTable";
import AppTableActions from "../../components/common/AppTableActions";
import AppActionPanel from "../../components/common/AppActionPanel";
import AppStatusTag from "../../components/common/AppStatusTag";
import AppConfirmModal from "../../components/common/AppConfirmModal";

import { useDevices } from "../../contexts/DeviceContext";
import { usePermission } from "../../contexts/PermissionContext";
import { useFacility } from "../../contexts/FacilityContext";
import deviceCommandApi from "../../api/deviceCommandApi";

import DeviceVolumeModal from "./components/DeviceVolumeModal";

import {
  flattenFacilities,
  getFacilityDescendantIds,
} from "../facilities/utils/facility.utils";

import type { Device } from "./types/device.types";

import "./DevicesPage.css";

interface DeviceFilters {
  facilityId?: string;
  status?: string;
  connection?: string;
  broadcast?: string;
}

const PAGE_SIZE = 10;

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function chunkIds(ids: string[], size = 100): string[][] {
  const chunks: string[][] = [];
  for (let index = 0; index < ids.length; index += size) {
    chunks.push(ids.slice(index, index + size));
  }
  return chunks;
}

function countNotSent(results: { sentRealtime: boolean }[]): number {
  return results.filter((result) => !result.sentRealtime).length;
}

function DevicesPage() {
  const [form] = Form.useForm();
  const navigate = useNavigate();

  const {
    devices,
    deleteDevices,
    loading: devicesLoading,
    error: devicesError,
  } = useDevices();
  const { facilities } = useFacility();
  const { hasPermission } = usePermission();
  const canManageDevices = hasPermission("DEVICE_MANAGE");
  const canControlDevices = hasPermission("DEVICE_CONTROL");

  const facilityOptions = useMemo(
    () =>
      flattenFacilities(facilities).map((facility) => ({
        label: facility.facilityName,
        value: facility.id,
      })),
    [facilities],
  );

  const [keyword, setKeyword] = useState("");
  const [filters, setFilters] = useState<DeviceFilters>({});

  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [currentPage, setCurrentPage] = useState(1);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [restartOpen, setRestartOpen] = useState(false);
  const [restartTargetIds, setRestartTargetIds] = useState<string[] | null>(null);
  const [volumeOpen, setVolumeOpen] = useState(false);

  const [volume, setVolume] = useState(50);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [restartLoading, setRestartLoading] = useState(false);
  const [volumeLoading, setVolumeLoading] = useState(false);

  useEffect(() => {
    if (devicesError) message.error(devicesError);
  }, [devicesError]);

  const selectedFacilityIds = useMemo(() => {
    if (!filters.facilityId) return null;

    return new Set(
      getFacilityDescendantIds(facilities, filters.facilityId),
    );
  }, [facilities, filters.facilityId]);

  const filteredDevices = useMemo(() => {
    const search = keyword.trim().toLowerCase();

    return devices.filter((device) => {
      const matchKeyword =
        !search ||
        [
          device.name,
          device.code,
          device.location,
          device.supplier,
          device.facilityName,
        ].some((value) => (value ?? "").toLowerCase().includes(search));

      const matchFacility =
        !selectedFacilityIds || selectedFacilityIds.has(device.facilityId);

      const matchStatus = !filters.status || device.status === filters.status;

      const matchConnection =
        !filters.connection || device.connection === filters.connection;

      const matchBroadcast =
        !filters.broadcast || device.broadcast === filters.broadcast;

      return (
        matchKeyword &&
        matchFacility &&
        matchStatus &&
        matchConnection &&
        matchBroadcast
      );
    });
  }, [devices, keyword, filters, selectedFacilityIds]);

  const updateFilters = (values: Record<string, unknown>) => {
    const nextFilters: DeviceFilters = {};

    if (typeof values.facilityId === "string") {
      nextFilters.facilityId = values.facilityId;
    }

    if (typeof values.status === "string") {
      nextFilters.status = values.status;
    }

    if (typeof values.connection === "string") {
      nextFilters.connection = values.connection;
    }

    if (typeof values.broadcast === "string") {
      nextFilters.broadcast = values.broadcast;
    }

    setFilters(nextFilters);
    setCurrentPage(1);
    setSelectedRowKeys([]);
  };

  const handleDeleteDevices = async () => {
    if (selectedRowKeys.length === 0 || deleteLoading) {
      setDeleteOpen(false);
      return;
    }

    setDeleteLoading(true);

    try {
      await deleteDevices(selectedRowKeys.map(String));

      setSelectedRowKeys([]);
      setCurrentPage(1);
      setDeleteOpen(false);
      message.success("Xóa thiết bị thành công.");
    } catch (error) {
      setSelectedRowKeys([]);
      setCurrentPage(1);
      setDeleteOpen(false);
      message.error(getErrorMessage(error, "Không thể xóa thiết bị."));
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleRestartDevices = async () => {
    const deviceIds = restartTargetIds ?? selectedRowKeys.map(String);

    if (deviceIds.length === 0 || restartLoading) {
      setRestartOpen(false);
      return;
    }

    setRestartLoading(true);

    try {
      const results: { sentRealtime: boolean }[] = [];
      if (deviceIds.length === 1) {
        results.push(await deviceCommandApi.reboot(deviceIds[0]));
      } else {
        for (const batch of chunkIds(deviceIds)) {
          const result = await deviceCommandApi.rebootMany(batch);
          results.push(...result.results);
        }
      }
      setRestartOpen(false);
      setRestartTargetIds(null);
      const notSent = countNotSent(results);
      if (notSent > 0) {
        message.warning(
          `Đã tạo lệnh khởi động lại, nhưng chưa gửi trực tiếp tới ${notSent} thiết bị đang ngoại tuyến.`,
        );
      } else {
        message.success("Đã gửi lệnh khởi động lại thiết bị.");
      }
    } catch (error) {
      message.error(
        getErrorMessage(error, "Không thể gửi lệnh khởi động lại thiết bị."),
      );
    } finally {
      setRestartLoading(false);
    }
  };

  const handleVolumeConfirm = async (nextVolume: number) => {
    if (selectedRowKeys.length === 0 || volumeLoading) return;

    setVolumeLoading(true);

    try {
      const results: { sentRealtime: boolean }[] = [];
      for (const batch of chunkIds(selectedRowKeys.map(String))) {
        const result = await deviceCommandApi.setVolumeMany(batch, nextVolume);
        results.push(...result.results);
      }

      setVolume(nextVolume);
      setVolumeOpen(false);
      const notSent = countNotSent(results);
      if (notSent > 0) {
        message.warning(
          `Đã tạo lệnh âm lượng ${nextVolume}%, nhưng chưa gửi trực tiếp tới ${notSent} thiết bị đang ngoại tuyến.`,
        );
      } else {
        message.success("Đã gửi lệnh điều chỉnh âm lượng thiết bị.");
      }
    } catch (error) {
      message.error(
        getErrorMessage(error, "Không thể gửi lệnh điều chỉnh âm lượng."),
      );
    } finally {
      setVolumeLoading(false);
    }
  };

  const openVolumeModal = () => {
    const selectedDevices = devices.filter((device) =>
      selectedRowKeys.map(String).includes(device.id),
    );
    setVolume(
      selectedDevices.length === 1 ? selectedDevices[0].volume ?? 50 : 50,
    );
    setVolumeOpen(true);
  };

  const columns: TableColumnsType<Device> = [
    {
      title: "Tên thiết bị",
      dataIndex: "name",
      key: "name",
      width: 150,
      ellipsis: true,
    },
    {
      title: "Mã định danh",
      dataIndex: "code",
      key: "code",
      width: 100,
    },
    {
      title: "Nhà cung cấp",
      dataIndex: "supplier",
      key: "supplier",
      width: 110,
      ellipsis: true,
    },
    {
      title: "Địa chỉ lắp đặt",
      dataIndex: "location",
      key: "location",
      width: 190,
      ellipsis: true,
    },
    {
      title: "Trạng thái hoạt động",
      dataIndex: "status",
      key: "status",
      width: 150,
      render: (status: Device["status"]) => (
        <AppStatusTag
          variant={status === "active" ? "green" : "red"}
          label={status === "active" ? "Đang hoạt động" : "Ngưng hoạt động"}
        />
      ),
    },
    {
      title: "Trạng thái kết nối",
      dataIndex: "connection",
      key: "connection",
      width: 140,
      render: (connection: Device["connection"]) => (
        <AppStatusTag
          variant={connection === "online" ? "green" : "red"}
          label={connection === "online" ? "Đang kết nối" : "Mất kết nối"}
        />
      ),
    },
    {
      title: "Trạng thái phát bản tin",
      dataIndex: "broadcast",
      key: "broadcast",
      width: 155,
      render: (broadcast: Device["broadcast"]) => (
        <AppStatusTag
          variant={broadcast === "playing" ? "green" : "red"}
          label={
            broadcast === "playing" ? "Đang phát bản tin" : "Dừng phát bản tin"
          }
        />
      ),
    },
    {
      title: "Hành động",
      key: "actions",
      width: 125,
      align: "center",
      render: (_, record) => (
        <AppTableActions
          actions={[
            ...(canManageDevices
              ? [
                  {
                    key: "edit",
                    icon: <SquarePen />,
                    tooltip: "Chỉnh sửa thiết bị",
                    onClick: () =>
                      navigate(`${ROUTES.DEVICES}/${record.id}/edit`),
                  },
                ]
              : []),
            {
              key: "detail",
              icon: <Info />,
              tooltip: "Thông tin thiết bị",
              onClick: () => navigate(`${ROUTES.DEVICES}/${record.id}`),
            },
            ...(canControlDevices
              ? [
                  {
                    key: "control",
                    icon: <RefreshCw />,
                    tooltip: "Khởi động lại thiết bị",
                    onClick: () => {
                      setRestartTargetIds([record.id]);
                      setRestartOpen(true);
                    },
                  },
                ]
              : []),
          ]}
        />
      ),
    },
  ];

  const panelActions = [
    ...(canManageDevices
      ? [
          {
            key: "add",
            icon: <Plus />,
            tooltip: "Thêm thiết bị",
            onClick: () => navigate(`${ROUTES.DEVICES}/create`),
          },
          {
            key: "delete",
            icon: <Trash2 />,
            tooltip: "Xóa thiết bị",
            disabled: selectedRowKeys.length === 0 || deleteLoading,
            onClick: () => setDeleteOpen(true),
          },
        ]
      : []),
    ...(canControlDevices
      ? [
          {
            key: "restart",
            icon: <RefreshCw />,
            tooltip: "Khởi động lại thiết bị",
            disabled: selectedRowKeys.length === 0 || restartLoading,
            onClick: () => {
              setRestartTargetIds(selectedRowKeys.map(String));
              setRestartOpen(true);
            },
          },
          {
            key: "volume",
            icon: <Volume2 />,
            tooltip: "Điều chỉnh âm lượng",
            disabled: selectedRowKeys.length === 0 || volumeLoading,
            onClick: openVolumeModal,
          },
        ]
      : []),
  ];

  return (
    <div className="devices-page">
      <div className="devices-page-main">
        <h2 className="devices-page-title">
          Quản lý thiết bị phát bản tin điện tử
        </h2>

        <AppFilter
          form={form}
          className="devices-page-filters"
          onValuesChange={(_, values) => updateFilters(values)}>
          <AppFilterField width="100%">
            <Form.Item name="facilityId" noStyle>
              <AppSelect
                placeholder="Cơ sở"
                width="100%"
                allowClear
                options={facilityOptions}
              />
            </Form.Item>
          </AppFilterField>

          <AppFilterField width="100%">
            <Form.Item name="status" noStyle>
              <AppSelect
                placeholder="Trạng thái hoạt động"
                width="100%"
                allowClear
                options={[
                  { label: "Đang hoạt động", value: "active" },
                  { label: "Ngưng hoạt động", value: "inactive" },
                ]}
              />
            </Form.Item>
          </AppFilterField>

          <AppFilterField width="100%">
            <Form.Item name="connection" noStyle>
              <AppSelect
                placeholder="Trạng thái kết nối"
                width="100%"
                allowClear
                options={[
                  { label: "Đang kết nối", value: "online" },
                  { label: "Mất kết nối", value: "offline" },
                ]}
              />
            </Form.Item>
          </AppFilterField>

          <AppFilterField width="100%">
            <Form.Item name="broadcast" noStyle>
              <AppSelect
                placeholder="Trạng thái phát bản tin"
                width="100%"
                allowClear
                options={[
                  { label: "Đang phát bản tin", value: "playing" },
                  { label: "Dừng phát bản tin", value: "stopped" },
                ]}
              />
            </Form.Item>
          </AppFilterField>

          <AppFilterField width="100%">
            <AppSearch
              width="100%"
              placeholder="Tìm kiếm từ khóa"
              value={keyword}
              onChange={(value) => {
                setKeyword(value);
                setCurrentPage(1);
                setSelectedRowKeys([]);
              }}
            />
          </AppFilterField>
        </AppFilter>

        <AppTable<Device>
          className="devices-page-table"
          rowKey="id"
          columns={columns}
          dataSource={filteredDevices}
          loading={devicesLoading}
          tableLayout="fixed"
          scroll={{ x: "max-content" }}
          selectable={canManageDevices || canControlDevices}
          rowSelection={{
            selectedRowKeys,
            columnWidth: 48,
            onChange: (keys) => setSelectedRowKeys([...keys]),
          }}
          selectedLabel="thiết bị"
          pagination={{
            current: Math.min(
              currentPage,
              Math.max(1, Math.ceil(filteredDevices.length / PAGE_SIZE)),
            ),
            pageSize: PAGE_SIZE,
            total: filteredDevices.length,
            onChange: (page) => setCurrentPage(page),
          }}
        />
      </div>

      <AppActionPanel className="devices-page-actions" actions={panelActions} />

      <AppConfirmModal
        open={deleteOpen}
        type="delete"
        title="Xác nhận xóa thiết bị"
        description="Các thiết bị được chọn sẽ bị xóa khỏi danh sách."
        confirmText="Tiếp tục"
        cancelText="Hủy"
        confirmLoading={deleteLoading}
        onConfirm={handleDeleteDevices}
        onCancel={() => setDeleteOpen(false)}
      />

      <AppConfirmModal
        open={restartOpen}
        type="restart"
        title={
          (restartTargetIds ?? selectedRowKeys).length === 1
            ? "Xác nhận khởi động lại thiết bị"
            : "Xác nhận khởi động lại các thiết bị"
        }
        description={
          (restartTargetIds ?? selectedRowKeys).length === 1
            ? "Thiết bị đã chọn sẽ được khởi động lại."
            : "Các thiết bị được chọn sẽ được khởi động lại."
        }
        confirmText="Tiếp tục"
        cancelText="Hủy"
        confirmLoading={restartLoading}
        onConfirm={handleRestartDevices}
        onCancel={() => {
          setRestartOpen(false);
          setRestartTargetIds(null);
        }}
      />

      <DeviceVolumeModal
        open={volumeOpen}
        initialVolume={volume}
        confirmLoading={volumeLoading}
        onCancel={() => setVolumeOpen(false)}
        onConfirm={handleVolumeConfirm}
      />
    </div>
  );
}

export default DevicesPage;
