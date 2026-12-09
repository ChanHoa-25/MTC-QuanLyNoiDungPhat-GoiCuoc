import { useEffect, useMemo, useState } from "react";
import type { TableColumnsType } from "antd";
import { Alert, Button, Form, Spin } from "antd";

import AppFilter, { AppFilterField } from "../../../../components/common/AppFilter";
import AppSelect from "../../../../components/common/AppSelect";
import AppSearch from "../../../../components/common/AppSearch";
import AppDateRangePicker from "../../../../components/common/AppDateRangePicker";
import type { DateRangeValue } from "../../../../components/common/AppDateRangePicker";
import PlaylistUsedNews from "../../../../components/playlists/PlaylistUsedNews/PlaylistUsedNews";
import { useActionPanel } from "../../../../contexts/ActionPanelContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { loadFacilityPlaylistUsage } from "./facilityPlaylistUsage";
import type { FacilityPlaylistUsage } from "./facilityPlaylistUsage";

interface FacilityPlaylistUsedNewsProps {
  playlistId: string;
  organizationId: string;
  facilityId: string;
}

const columns: TableColumnsType<FacilityPlaylistUsage> = [
  { title: "Mã bản tin", dataIndex: "code", width: 110, ellipsis: true },
  { title: "Tiêu đề", dataIndex: "title", width: 190, ellipsis: true },
  { title: "Loại bản tin", dataIndex: "newsType", width: 115 },
  { title: "Trạng thái duyệt", dataIndex: "approvalStatus", width: 130 },
  { title: "Trạng thái phát", dataIndex: "broadcastStatus", width: 125, render: (value) => value ?? "—" },
  { title: "Kiểu lặp", dataIndex: "repeatType", width: 135, render: (value) => value ?? "—" },
  { title: "Ngày phát", dataIndex: "broadcastDate", width: 145 },
  { title: "Giờ phát", dataIndex: "broadcastTime", width: 160 },
  { title: "Cơ sở phát", dataIndex: "facilityName", width: 150, ellipsis: true },
  { title: "Người tạo", dataIndex: "createdBy", width: 130, ellipsis: true },
];

const selectFields = [
  ["newsType", "Loại bản tin"],
  ["approvalStatus", "Trạng thái duyệt"],
  ["broadcastStatus", "Trạng thái phát"],
  ["repeatType", "Kiểu lặp"],
] as const;
type Field = (typeof selectFields)[number][0];

function FacilityPlaylistUsedNews({ playlistId, organizationId, facilityId }: FacilityPlaylistUsedNewsProps) {
  const { setActions } = useActionPanel();
  const { user, loading: authLoading } = useAuth();
  const userOrganizationId = user?.organizationId;
  const requestingFacilityId = user?.facilityId;
  const userId = user?.userId;
  const [news, setNews] = useState<FacilityPlaylistUsage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [selectors, setSelectors] = useState<Partial<Record<Field, string>>>({});
  const [keyword, setKeyword] = useState("");
  const [dateRange, setDateRange] = useState<DateRangeValue>([null, null]);

  useEffect(() => {
    setActions([]);
    return () => { setActions([]); };
  }, [setActions]);

  useEffect(() => {
    let alive = true;
    setNews([]);
    setError("");
    setLoading(true);
    if (authLoading) return;
    if (!userId || userOrganizationId !== organizationId) {
      setError("Không xác định được quyền xem bản tin của tổ chức này.");
      setLoading(false);
      return;
    }
    void loadFacilityPlaylistUsage(playlistId, organizationId, facilityId, requestingFacilityId, () => alive)
      .then((rows) => { if (alive) setNews(rows); })
      .catch(() => { if (alive) setError("Không thể tải đầy đủ bản tin sử dụng danh sách phát tại cơ sở này."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [playlistId, organizationId, facilityId, requestingFacilityId, userId, userOrganizationId, authLoading, revision]);

  const from = dateRange[0]?.format("YYYY-MM-DD");
  const to = dateRange[1]?.format("YYYY-MM-DD");
  const filtered = useMemo(() => {
    const query = keyword.trim().toLocaleLowerCase("vi");
    return news.filter((row) => {
      if (query && ![row.code, row.title].some((field) => field?.toLocaleLowerCase("vi").includes(query))) return false;
      if (from && (!row.startDay || row.startDay < from)) return false;
      if (to && (!row.startDay || row.startDay > to)) return false;
      return selectFields.every(([key]) => !selectors[key] || selectors[key] === row[key]);
    });
  }, [news, keyword, from, to, selectors]);

  const filters = (
    <AppFilter showActions={false} gap={10}>
      {selectFields.map(([key, label]) => {
        const values = [...new Set(news.map((row) => row[key]).filter((value): value is string => Boolean(value) && value !== "—"))];
        return (
          <AppFilterField key={key} width="13%">
            <Form.Item label={label}>
              <AppSelect
                width="100%"
                value={selectors[key] ?? ""}
                options={[{ label: "Tất cả", value: "" }, ...values.map((value) => ({ value, label: value }))]}
                onChange={(value) => setSelectors((previous) => ({ ...previous, [key]: String(value ?? "") }))}
              />
            </Form.Item>
          </AppFilterField>
        );
      })}
      <AppFilterField width="25%">
        <Form.Item label="Thời gian bắt đầu phát">
          <AppDateRangePicker width="100%" value={dateRange} onChange={(value) => setDateRange(value ?? [null, null])} />
        </Form.Item>
      </AppFilterField>
      <AppFilterField width="19%">
        <Form.Item label="Từ khóa">
          <AppSearch width="100%" value={keyword} onChange={setKeyword} placeholder="Nhập mã hoặc tiêu đề bản tin" />
        </Form.Item>
      </AppFilterField>
    </AppFilter>
  );

  if (loading) return <div role="status"><Spin /> Đang tải bản tin sử dụng…</div>;
  if (error) return <Alert type="error" showIcon message={error} action={<Button onClick={() => setRevision((n) => n + 1)}>Thử lại</Button>} />;

  return (
    <PlaylistUsedNews<FacilityPlaylistUsage>
      tableKey={JSON.stringify([playlistId, facilityId, keyword, from, to, selectors])}
      data={filtered}
      columns={columns}
      selectedRowKeys={[]}
      onSelectionChange={() => {}}
      selectable={false}
      filters={filters}
    />
  );
}

export default FacilityPlaylistUsedNews;
