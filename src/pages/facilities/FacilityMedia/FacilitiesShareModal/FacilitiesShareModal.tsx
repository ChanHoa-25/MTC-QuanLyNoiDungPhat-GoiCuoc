import { useEffect, useRef, useState } from "react";
import { Alert, Checkbox } from "antd";
import { UpOutlined, DownOutlined } from "@ant-design/icons";

import AppModal from "../../../../components/common/AppModal";
import AppButton from "../../../../components/common/AppButton";
import AppStatusTag from "../../../../components/common/AppStatusTag";

import mediaApi from "../../../../api/mediaApi";
import { authStorage } from "../../../../utils/authStorage";
import type { Facility } from "../../types/facility.types";
import type { FacilityMediaItem } from "../../types/facilityMedia.types";
import "./FacilitiesShareModal.css";

interface FacilitiesShareModalProps {
  media: FacilityMediaItem;
  facility: Facility;
  onCancel: () => void;
  onShared: (count: number) => void;
}

function FacilitiesShareModal({ media, facility, onCancel, onShared }: FacilitiesShareModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sharedIds, setSharedIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(true);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const eligible = facility.isActive && media.status === "approved" &&
    media.facilityId === facility.id && media.organizationId === facility.organizationId;
  const facilities = eligible ? (facility.children ?? []).filter((child) =>
    child.isActive && child.parentId === facility.id &&
    child.organizationId === facility.organizationId,
  ) : [];
  const targets = facilities.filter(({ id }) => selectedIds.includes(id) && !sharedIds.includes(id));

  const handleSelect = (id: string, checked: boolean) => {
    setSelectedIds((previous) => checked
      ? [...new Set([...previous, id])]
      : previous.filter((item) => item !== id));
  };

  const handleShare = async () => {
    if (submitting.current || targets.length === 0) return;
    const version = authStorage.getSessionVersion();
    const isCurrent = () => mounted.current && authStorage.getSessionVersion() === version;
    submitting.current = true;
    setSaving(true);
    setErrors([]);

    const confirmed: string[] = [];
    const failures: string[] = [];
    try {
      for (const target of targets) {
        if (!isCurrent()) return;
        const result = await mediaApi.share(media.id, [target.id]);
        if (result.successIds.includes(target.id)) {
          confirmed.push(target.id);
        } else {
          failures.push(`${target.facilityName}: ${result.failures[0]?.message || "Chưa xác nhận chia sẻ."}`);
        }
      }
    } catch {
      failures.push("Không thể hoàn tất chia sẻ. Kiểm tra kết nối và thử lại.");
    } finally {
      submitting.current = false;
      if (isCurrent()) {
        setSaving(false);
        setSharedIds((current) => [...new Set([...current, ...confirmed])]);
        setSelectedIds((current) => current.filter((id) => !confirmed.includes(id)));
        setErrors(failures);
        if (confirmed.length > 0) onShared(confirmed.length);
        if (confirmed.length === targets.length && failures.length === 0) onCancel();
      }
    }
  };

  return (
    <AppModal
      open
      onCancel={() => { if (!submitting.current) onCancel(); }}
      maskClosable={false}
      keyboard={!saving}
      closable={!saving}
      title="Chia sẻ Media đến cơ sở"
      width={844}
      footer={null}
      className="facilities-share-modal">
      <div className="facilities-share-modal__layout">
        <section className="facilities-share-modal__left">
          <h3>Chọn cơ sở để chia sẻ</h3>

          <div className="facilities-share-modal__tree">
            <button
              type="button"
              className="facilities-share-modal__tree-header"
              onClick={() => setExpanded((previous) => !previous)}
              aria-expanded={expanded}>
              <span className="facilities-share-modal__tree-root">
                <span className="facilities-share-modal__root-icon">
                  {expanded ? "−" : "+"}
                </span>
                {facility.facilityName}
              </span>

              {expanded ? <UpOutlined /> : <DownOutlined />}
            </button>

            {expanded && (
              <div className="facilities-share-modal__tree-list">
                {facilities.length === 0 && <p>Không có cơ sở con trực tiếp đủ điều kiện nhận Media.</p>}
                {facilities.map((facility) => {
                  const checked = selectedIds.includes(facility.id);

                  return (
                    <label
                      key={facility.id}
                      className={`facilities-share-modal__tree-item ${
                        checked ? "is-selected" : ""
                      }`}>
                      <Checkbox
                        checked={checked || sharedIds.includes(facility.id)}
                        disabled={saving || sharedIds.includes(facility.id)}
                        onChange={(event) =>
                          handleSelect(facility.id, event.target.checked)
                        }
                      />

                      <span>{facility.facilityName}{sharedIds.includes(facility.id) ? " (Đã chia sẻ)" : ""}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="facilities-share-modal__right">
          <h3>Thông tin Media</h3>
          <div className="facilities-share-modal__info">
            <span>Tên Media:</span><span>{media.title}</span>
            <span>Cơ sở quản lý:</span><span>{facility.facilityName}</span>
            <span>Trạng thái:</span><span><AppStatusTag variant="green" label="Đã duyệt" /></span>
          </div>
        </section>
      </div>

      {errors.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message="Chưa chia sẻ được đến tất cả cơ sở đã chọn"
          description={<ul>{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
        />
      )}
      <div className="facilities-share-modal__footer">
        <AppButton variant="outline" width={148} height={44} onClick={onCancel} disabled={saving}>
          Hủy
        </AppButton>

        <AppButton
          variant="primary"
          width={148}
          height={44}
          onClick={handleShare}
          loading={saving}
          disabled={saving || targets.length === 0}>
          Chia sẻ Media
        </AppButton>
      </div>
    </AppModal>
  );
}

export default FacilitiesShareModal;
