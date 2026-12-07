import { useMemo, useState } from "react";
import { Button, Input, Tag } from "antd";
import { Plus, Search, SquarePlus, SquareX } from "lucide-react";

import AppButton from "../../../../components/common/AppButton";
import AppModal from "../../../../components/common/AppModal";

import type { BroadcastDevice } from "./BroadcastScope";

import "./DeviceSelectionModal.css";

interface DeviceSelectionModalProps {
  open: boolean;
  devices: BroadcastDevice[];
  loading?: boolean;
  selectedIds: string[];
  onCancel: () => void;
  onSave: (ids: string[]) => void;
}

type DeviceSelectionDialogProps = Omit<DeviceSelectionModalProps, "open">;

function matchesDevice(device: BroadcastDevice, keyword: string): boolean {
  return [device.name, device.facility, device.address].some((value) =>
    value.toLocaleLowerCase("vi").includes(keyword),
  );
}

function DeviceSelectionDialog({
  devices,
  loading = false,
  selectedIds,
  onCancel,
  onSave,
}: DeviceSelectionDialogProps) {
  const [draftIds, setDraftIds] = useState<string[]>(() =>
    Array.from(new Set(selectedIds)),
  );
  const [availableKeyword, setAvailableKeyword] = useState("");
  const [selectedKeyword, setSelectedKeyword] = useState("");
  const [facilityFilter, setFacilityFilter] = useState<string[]>([]);
  const [showAllFacilities, setShowAllFacilities] = useState(false);
  const [showFacilityOptions, setShowFacilityOptions] = useState(false);

  const facilities = useMemo(() => {
    const byId = new Map<string, string>();
    for (const device of devices) {
      if (device.facility) byId.set(device.facilityId, device.facility);
    }
    return [...byId].map(([id, name]) => ({ id, name }));
  }, [devices]);

  const selectedFacilities = facilities.filter(({ id }) => facilityFilter.includes(id));
  const shownFacilities = showAllFacilities
    ? selectedFacilities
    : selectedFacilities.slice(0, 3);
  const otherFacilities = facilities.filter(({ id }) => !facilityFilter.includes(id));

  const draftIdSet = useMemo(() => new Set(draftIds), [draftIds]);

  const availableDevices = useMemo(() => {
    const keyword = availableKeyword.trim().toLocaleLowerCase("vi");

    return devices.filter(
      (device) =>
        facilityFilter.includes(device.facilityId) &&
        matchesDevice(device, keyword),
    );
  }, [devices, availableKeyword, facilityFilter]);

  const selectedDevices = useMemo(() => {
    const keyword = selectedKeyword.trim().toLocaleLowerCase("vi");

    return devices.filter(
      (device) => draftIdSet.has(device.id) && matchesDevice(device, keyword),
    );
  }, [devices, draftIdSet, selectedKeyword]);

  const canAddMore = availableDevices.some(({ id }) => !draftIdSet.has(id));

  const addDevice = (id: string) => {
    setDraftIds((current) =>
      current.includes(id) ? current : [...current, id],
    );
  };

  const removeDevice = (id: string) => {
    setDraftIds((current) => current.filter((item) => item !== id));
  };

  const addAll = () => {
    setDraftIds((current) =>
      Array.from(
        new Set([...current, ...availableDevices.map(({ id }) => id)]),
      ),
    );
  };

  const removeFacility = (id: string) => {
    setFacilityFilter((current) => current.filter((item) => item !== id));
  };

  const addFacility = (id: string) => {
    setFacilityFilter((current) =>
      current.includes(id) ? current : [...current, id],
    );
    setShowFacilityOptions(false);
  };

  const handleSave = () => {
    const validIds = new Set(devices.map(({ id }) => id));
    onSave(draftIds.filter((id) => validIds.has(id)));
  };

  const renderTable = (
    tableDevices: BroadcastDevice[],
    type: "available" | "selected",
  ) => (
    <div className="device-selection__table">
      <div className="device-selection__table-header">
        <span>STT</span>
        <span>Thiết bị</span>
        <span>Cơ sở lắp đặt</span>
        <span>Địa chỉ lắp đặt</span>
        <span />
      </div>

      <div className="device-selection__table-body">
        {loading ? (
          <div className="device-selection__empty">
            Đang tải danh sách thiết bị...
          </div>
        ) : tableDevices.length === 0 ? (
          <div className="device-selection__empty">
            {type === "available"
              ? facilityFilter.length === 0
                ? "Chọn cơ sở để xem thiết bị có thể thêm."
                : "Không có thiết bị phù hợp"
              : draftIds.length === 0
                ? "Chưa chọn thiết bị"
                : "Không tìm thấy thiết bị phù hợp trong danh sách đã chọn"}
          </div>
        ) : (
          tableDevices.map((device, index) => {
            const isAvailable = type === "available";
            const isSelected = draftIdSet.has(device.id);

            return (
              <div className="device-selection__table-row" key={device.id}>
                <span>{index + 1}</span>
                <span title={device.name}>{device.name || "—"}</span>
                <span title={device.facility}>{device.facility || "—"}</span>
                <span
                  className="device-selection__address"
                  title={device.address || undefined}>
                  {device.address || "—"}
                </span>

                <Button
                  type="link"
                  htmlType="button"
                  className="device-selection__row-action"
                  aria-label={
                    isAvailable
                      ? `Thêm thiết bị ${device.name}`
                      : `Gỡ thiết bị ${device.name}`
                  }
                  onClick={() =>
                    isAvailable ? addDevice(device.id) : removeDevice(device.id)
                  }
                  disabled={isAvailable && isSelected}>
                  {isAvailable ? (isSelected ? "Đã thêm" : "Thêm") : "Gỡ"}
                </Button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <AppModal
      open
      title={
        <span className="device-selection__title">
          Chọn thiết bị phát bản tin
        </span>
      }
      width={1460}
      onCancel={onCancel}
      footer={null}>
      <div className="device-selection">
        <div className="device-selection__columns">
          <section className="device-selection__column">
            <div className="device-selection__filters">
              <div className="device-selection__facility">
                <label>Cơ sở</label>

                <div className="device-selection__facility-box">
                  {shownFacilities.map(({ id, name }) => (
                    <Tag
                      key={id}
                      closable={!loading}
                      onClose={() => removeFacility(id)}
                      className="device-selection__facility-tag">
                      {name}
                    </Tag>
                  ))}

                  <Button
                    type="text"
                    htmlType="button"
                    aria-label="Thêm cơ sở vào bộ lọc"
                    aria-expanded={
                      showFacilityOptions && otherFacilities.length > 0
                    }
                    icon={<Plus size={16} />}
                    className="device-selection__facility-add"
                    onClick={() => setShowFacilityOptions((value) => !value)}
                    disabled={loading || otherFacilities.length === 0}>
                    {selectedFacilities.length === 0 && "Chọn cơ sở"}
                  </Button>

                  {selectedFacilities.length > 3 && (
                    <Button
                      type="link"
                      htmlType="button"
                      className="device-selection__view-more"
                      onClick={() => setShowAllFacilities((value) => !value)}>
                      {showAllFacilities ? "Thu gọn" : "Xem thêm"}
                    </Button>
                  )}
                </div>

                {showFacilityOptions && otherFacilities.length > 0 && (
                  <div className="device-selection__facility-options">
                    {otherFacilities.map(({ id, name }) => (
                      <Button
                        key={id}
                        size="small"
                        htmlType="button"
                        onClick={() => addFacility(id)}>
                        {name}
                      </Button>
                    ))}
                  </div>
                )}
              </div>

              <Input
                className="device-selection__search"
                aria-label="Tìm thiết bị có thể thêm"
                placeholder="Nhập tên thiết bị"
                value={availableKeyword}
                onChange={(event) => setAvailableKeyword(event.target.value)}
                suffix={<Search size={20} />}
                allowClear
              />
            </div>

            <div className="device-selection__toolbar">
              <Button
                type="link"
                htmlType="button"
                className="device-selection__bulk-action"
                onClick={addAll}
                disabled={loading || !canAddMore}
                icon={<SquarePlus size={20} />}
                iconPlacement="end">
                Thêm tất cả
              </Button>
            </div>

            {renderTable(availableDevices, "available")}
          </section>

          <section className="device-selection__column">
            <div className="device-selection__selected-filter">
              <label htmlFor="device-selection-selected-search">
                Danh sách thiết bị đã chọn
              </label>

              <Input
                id="device-selection-selected-search"
                className="device-selection__search"
                placeholder="Nhập tên thiết bị"
                value={selectedKeyword}
                onChange={(event) => setSelectedKeyword(event.target.value)}
                suffix={<Search size={20} />}
                allowClear
              />
            </div>

            <div className="device-selection__toolbar">
              <Button
                type="link"
                htmlType="button"
                className="device-selection__bulk-action"
                onClick={() => setDraftIds([])}
                disabled={loading || draftIds.length === 0}
                icon={<SquareX size={20} />}
                iconPlacement="end">
                Gỡ tất cả
              </Button>
            </div>

            {renderTable(selectedDevices, "selected")}
          </section>
        </div>

        <div className="device-selection__footer">
          <AppButton
            variant="outline"
            htmlType="button"
            width={162}
            onClick={onCancel}>
            Trở về
          </AppButton>

          <AppButton
            variant="primary"
            htmlType="button"
            width={173}
            disabled={loading}
            onClick={handleSave}>
            Lưu
          </AppButton>
        </div>
      </div>
    </AppModal>
  );
}

function DeviceSelectionModal({ open, ...props }: DeviceSelectionModalProps) {
  return open ? <DeviceSelectionDialog {...props} /> : null;
}

export default DeviceSelectionModal;
