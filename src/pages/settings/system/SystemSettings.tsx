import { useCallback, useEffect, useRef, useState } from "react";
import { message, Radio } from "antd";
import { SquarePen } from "lucide-react";
import { Navigate } from "react-router-dom";

import { systemSettingApi } from "../../../api/systemSettingApi";
import type {
  OrganizationBroadcastSettingDto,
  TimezoneItemDto,
} from "../../../api/systemSettingApi";
import AppButton from "../../../components/common/AppButton";
import AppSelect from "../../../components/common/AppSelect";
import { ROUTES } from "../../../constants/route.constants";
import { useActionPanel } from "../../../contexts/ActionPanelContext";
import { useAuth } from "../../../contexts/AuthContext";
import { authStorage } from "../../../utils/authStorage";

import "./SystemSettings.css";

export type BroadcastCreationMode = "facility" | "device";

interface SystemSettingsState {
  organizationId: string;
  mode: BroadcastCreationMode;
  timezone: string;
  canEdit: boolean;
}

function readSystemSettings(
  data: OrganizationBroadcastSettingDto,
  organizationId: string,
): SystemSettingsState {
  if (data?.organizationId?.toLowerCase() !== organizationId.toLowerCase()) {
    throw new Error("Thiết lập trả về không thuộc tổ chức hiện tại.");
  }

  if (data.broadcastMode !== "Phát theo cơ sở" && data.broadcastMode !== "Phát theo thiết bị") {
    throw new Error("API trả về chế độ tạo bản tin không hợp lệ.");
  }

  const timezone = data.timezone?.trim();
  if (!timezone) throw new Error("API chưa trả về múi giờ của tổ chức.");

  return {
    organizationId,
    mode: data.broadcastMode === "Phát theo thiết bị" ? "device" : "facility",
    timezone,
    canEdit: data.canEdit === true,
  };
}

export function SystemSettings() {
  const { user, isSystemUser } = useAuth();
  const { setActions } = useActionPanel();
  const organizationId =
    user &&
    !isSystemUser &&
    !user.facilityId &&
    ["ADMINISTRATOR", "Administrator"].includes(user.role)
      ? user.organizationId
      : null;
  const [savedSettings, setSavedSettings] =
    useState<SystemSettingsState | null>(null);
  const [draft, setDraft] = useState<SystemSettingsState | null>(null);
  const [timezones, setTimezones] = useState<TimezoneItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const savingRef = useRef(false);

  useEffect(() => {
    if (!organizationId) return;

    let active = true;
    setLoading(true);
    setLoadError("");
    setSavedSettings(null);
    setDraft(null);
    setTimezones([]);
    const sessionVersion = authStorage.getSessionVersion();
    const loadSettings = async () => {
      try {
        const [data, availableTimezones] = await Promise.all([
          systemSettingApi.getBroadcastSetting(organizationId),
          systemSettingApi.getTimezones(),
        ]);

        if (!active || sessionVersion !== authStorage.getSessionVersion()) {
          return;
        }

        if (!Array.isArray(availableTimezones)) {
          throw new Error("Danh sách múi giờ trả về không hợp lệ.");
        }
        setSavedSettings(readSystemSettings(data, organizationId));
        setTimezones(availableTimezones);
      } catch (error) {
        if (!active || sessionVersion !== authStorage.getSessionVersion()) {
          return;
        }

        setLoadError(
          error instanceof Error
            ? error.message
            : "Không thể tải thiết lập hệ thống.",
        );
      } finally {
        if (active && sessionVersion === authStorage.getSessionVersion()) {
          setLoading(false);
        }
      }
    };

    void loadSettings();

    return () => {
      active = false;
    };
  }, [organizationId]);

  const settingsLoaded =
    !loading && savedSettings !== null &&
    savedSettings.organizationId === organizationId;
  const canEdit = settingsLoaded && savedSettings.canEdit;
  const isEditing = draft !== null && canEdit;
  const displayedSettings = settingsLoaded ? (isEditing ? draft : savedSettings) : null;
  const hasChanges =
    draft !== null &&
    savedSettings !== null &&
    (draft.mode !== savedSettings.mode ||
      draft.timezone !== savedSettings.timezone);

  const openEdit = useCallback(() => {
    if (!canEdit || !savedSettings || savingRef.current) return;

    setDraft({ ...savedSettings });
  }, [canEdit, savedSettings]);

  useEffect(() => {
    setActions(
      organizationId
        ? [
            {
              key: "edit-system-settings",
              icon: <SquarePen size={22} color="#F26D21" />,
              tooltip: "Chỉnh sửa thiết lập hệ thống",
              disabled: !canEdit || isEditing || saving,
              onClick: openEdit,
            },
          ]
        : [],
    );

    return () => setActions([]);
  }, [canEdit, isEditing, openEdit, organizationId, saving, setActions]);

  const timezoneOptions = timezones.map((item) => ({
    label: item.displayName,
    value: item.id,
  }));

  if (
    savedSettings &&
    !timezoneOptions.some((option) => option.value === savedSettings.timezone)
  ) {
    timezoneOptions.unshift({
      label: savedSettings.timezone,
      value: savedSettings.timezone,
    });
  }

  const handleSave = async () => {
    if (
      !canEdit ||
      !draft ||
      !hasChanges ||
      savingRef.current ||
      draft.organizationId !== organizationId
    ) {
      return;
    }

    const sessionVersion = authStorage.getSessionVersion();
    savingRef.current = true;
    setSaving(true);

    try {
      const data = await systemSettingApi.updateBroadcastSetting(draft.organizationId, {
        broadcastMode:
          draft.mode === "facility" ? "Phát theo cơ sở" : "Phát theo thiết bị",
        timezone: draft.timezone,
      });

      if (sessionVersion !== authStorage.getSessionVersion()) return;

      setSavedSettings(readSystemSettings(data, draft.organizationId));
      setDraft(null);
      message.success("Đã lưu thiết lập hệ thống.");
    } catch (error) {
      if (sessionVersion === authStorage.getSessionVersion()) {
        message.error(
          error instanceof Error
            ? error.message
            : "Không thể lưu thiết lập hệ thống.",
        );
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (!organizationId) {
    return <Navigate to={ROUTES.FORBIDDEN} replace />;
  }

  return (
    <div className="system-settings-page">
      <section
        className="system-settings-card"
        aria-labelledby="system-settings-title">
        <h1 id="system-settings-title" className="system-settings-title">
          Thiết lập hệ thống
        </h1>

        {loadError && (
          <p className="system-settings-error" role="alert">
            {loadError}
          </p>
        )}

        <div className="system-settings-form" aria-busy={loading || saving}>
          <div className="system-settings-form-row">
            <span
              id="system-settings-mode-label"
              className="system-settings-form-label">
              Chế độ tạo bản tin
            </span>

            <Radio.Group
              aria-labelledby="system-settings-mode-label"
              className="system-settings-radio-group"
              value={displayedSettings?.mode}
              disabled={!isEditing || saving}
              onChange={(event) => {
                const mode = event.target.value as BroadcastCreationMode;
                setDraft((current) =>
                  current ? { ...current, mode } : current,
                );
              }}>
              <Radio value="facility">Phát theo cơ sở</Radio>
              <Radio value="device">Phát theo thiết bị</Radio>
            </Radio.Group>
          </div>

          <div className="system-settings-form-row">
            <label
              htmlFor="system-settings-timezone"
              className="system-settings-form-label">
              Múi giờ
            </label>

            <div className="system-settings-timezone">
              <AppSelect
                id="system-settings-timezone"
                width="100%"
                placeholder="Chọn múi giờ"
                value={displayedSettings?.timezone}
                options={timezoneOptions}
                loading={loading}
                disabled={!isEditing || saving}
                onChange={(timezone: string) => {
                  setDraft((current) =>
                    current ? { ...current, timezone } : current,
                  );
                }}
              />
            </div>
          </div>
        </div>

        {isEditing && (
          <div className="system-settings-footer">
            {hasChanges && (
              <span className="system-settings-footer-note" role="status">
                Có thay đổi chưa được lưu
              </span>
            )}

            <div className="system-settings-footer-actions">
              <AppButton
                variant="outline"
                width={140}
                height={44}
                disabled={saving}
                onClick={() => {
                  if (!savingRef.current) setDraft(null);
                }}>
                Hủy
              </AppButton>

              <AppButton
                width={160}
                height={44}
                loading={saving}
                disabled={!hasChanges || saving}
                onClick={handleSave}>
                Lưu thay đổi
              </AppButton>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export default SystemSettings;
