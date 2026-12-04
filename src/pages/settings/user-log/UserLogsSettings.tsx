import { useEffect, useState } from "react";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";

import AppTable from "../../../components/common/AppTable";
import AppDateRangePicker from "../../../components/common/AppDateRangePicker";

import { useActionPanel } from "../../../contexts/ActionPanelContext";

import type { UserLog } from "../types/userLogs.types";

import "./UserLogsSettings.css";

const columns: ColumnsType<UserLog> = [
  {
    title: "STT",
    key: "stt",
    width: 70,
    align: "center",
    render: (_value, _record, index) => index + 1,
  },
  {
    title: "Người tác động",
    dataIndex: "actor",
    key: "actor",
    width: 170,
    render: (value: string | null) => value || "—",
  },
  {
    title: "Thời gian tác động",
    dataIndex: "actionTime",
    key: "actionTime",
    width: 200,
    render: (value: string) => {
      if (!value || !dayjs(value).isValid()) {
        return "—";
      }

      return dayjs(value).format("DD/MM/YYYY HH:mm:ss");
    },
  },
  {
    title: "Chức năng bị tác động",
    dataIndex: "functionName",
    key: "functionName",
    width: 220,
    render: (value: string) => value || "—",
  },
  {
    title: "Nội dung cũ",
    dataIndex: "oldContent",
    key: "oldContent",
    width: 350,
    render: (value: string | null) => (
      <div className="user-logs__content">{value || "—"}</div>
    ),
  },
  {
    title: "Nội dung mới",
    dataIndex: "newContent",
    key: "newContent",
    width: 350,
    render: (value: string | null) => (
      <div className="user-logs__content">{value || "—"}</div>
    ),
  },
];

function UserLogsSettings() {
  const { setActions } = useActionPanel();

  const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null]>([
    null,
    null,
  ]);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setActions([]);

    return () => {
      setActions([]);
    };
  }, [setActions]);

  return (
    <div className="user-logs">
      <h2 className="user-logs__title">Nhật ký người dùng</h2>

      <div className="user-logs__filter">
        <label className="user-logs__filter-label">Thời gian:</label>

        <AppDateRangePicker
          value={dateRange}
          onChange={(dates) => {
            setDateRange(dates || [null, null]);
            setCurrentPage(1);
          }}
        />
      </div>

      <div className="user-logs__notice" role="status">
        Chưa thể tải nhật ký người dùng do hệ thống chưa cung cấp API truy vấn
        nhật ký.
      </div>

      <div className="user-logs__table">
        <AppTable<UserLog>
          columns={columns}
          dataSource={[]}
          rowKey="id"
          loading={false}
          pagination={{
            current: currentPage,
            pageSize,
            total: 0,
            onChange: (page, size) => {
              setCurrentPage(page);
              setPageSize(size);
            },
          }}
        />
      </div>
    </div>
  );
}

export default UserLogsSettings;
