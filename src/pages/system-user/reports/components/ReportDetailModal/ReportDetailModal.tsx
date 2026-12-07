import type { ReactNode } from "react";
import { Modal, Descriptions } from "antd";

import "./ReportDetailModal.css";

export interface ReportDetailItem {
  key: string;
  label: ReactNode;
  value: ReactNode;
}

interface ReportDetailModalProps {
  title: string;
  open: boolean;
  items: ReportDetailItem[];
  onClose: () => void;
  width?: number | string;
}

function ReportDetailModal({
  title,
  open,
  items,
  onClose,
  width = 650,
}: ReportDetailModalProps) {
  return (
    <Modal
      className="system-report-detail-modal"
      title={title}
      open={open}
      onCancel={onClose}
      footer={null}
      width={width}
      centered>
      <Descriptions bordered column={1} size="middle">
        {items.map((item) => (
          <Descriptions.Item key={item.key} label={item.label}>
            {item.value ?? "—"}
          </Descriptions.Item>
        ))}
      </Descriptions>
    </Modal>
  );
}

export default ReportDetailModal;
