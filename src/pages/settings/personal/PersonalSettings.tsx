import { useCallback, useEffect, useRef, useState } from "react";
import { message } from "antd";
import { Check, SquarePen, X } from "lucide-react";
import { Navigate } from "react-router-dom";

import { systemSettingApi } from "../../../api/systemSettingApi";
import type {
  TimezoneItemDto,
  UserPersonalSettingDto,
} from "../../../api/systemSettingApi";
import type { AppActionPanelItem } from "../../../components/common/AppActionPanel";
import AppButton from "../../../components/common/AppButton";
import AppSelect from "../../../components/common/AppSelect";
import { ROUTES } from "../../../constants/route.constants";
import { useActionPanel } from "../../../contexts/ActionPanelContext";
import { useAuth } from "../../../contexts/AuthContext";
import { authStorage } from "../../../utils/authStorage";

import "./PersonalSettings.css";

type NewsViewMode = "Table" | "Calendar";

interface PersonalSettingsState {
  userId: string;
  timezone: string;
  newsViewMode: NewsViewMode;
}

const newsViewOptions = [
  {
    label: "Dạng bảng",
    value: "Table",
  },
  {
    label: "Dạng lưới (chưa hỗ trợ)",
    value: "Grid",
    disabled: true,
  },
];

function readPersonalSettings(
  data: UserPersonalSettingDto,
  userId: string,
): PersonalSettingsState {
  if (data.userId?.toLowerCase() !== userId.toLowerCase()) {
    throw new Error("Cấu hình trả về không thuộc tài khoản hiện tại.");
  }

  const timezone = data.timezone?.trim();

  if (!timezone) {
    throw new Error("API chưa trả về múi giờ cá nhân.");
  }

  const mode = data.broadcastViewMode?.trim().toLowerCase() ?? "";

  if (["table", "bảng", "dạng bảng"].includes(mode)) {
    return {
      userId,
      timezone,
      newsViewMode: "Table",
    };
  }

  if (["calendar", "lịch", "dạng lịch"].includes(mode)) {
    return {
      userId,
      timezone,
      newsViewMode: "Calendar",
    };
  }

  throw new Error("API trả về chế độ xem bản tin không hợp lệ.");
}

function PersonalSettings() {
  const { user, isSystemUser } = useAuth();
  const { setActions } = useActionPanel();

  const userId = isSystemUser ? null : user?.userId;

  const [savedSettings, setSavedSettings] =
    useState<PersonalSettingsState | null>(null);

  const [draft, setDraft] = useState<PersonalSettingsState | null>(null);

  const [timezones, setTimezones] = useState<TimezoneItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");

  const savingRef = useRef(false);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      setSavedSettings(null);
      setDraft(null);
      setTimezones([]);
      setLoadError("");
      return;
    }

    let active = true;

    const sessionVersion = authStorage.getSessionVersion();

    const isCurrent = () =>
      active && sessionVersion === authStorage.getSessionVersion();

    setLoading(true);
    setLoadError("");
    setSavedSettings(null);
    setDraft(null);
    setTimezones([]);

    const loadSettings = async () => {
      try {
        const [data, availableTimezones] = await Promise.all([
          systemSettingApi.getCurrentUserPersonalSetting(),
          systemSettingApi.getTimezones(),
        ]);

        if (!isCurrent()) return;

        const loadedSettings = readPersonalSettings(data, userId);

        if (!Array.isArray(availableTimezones)) {
          throw new Error("Danh sách múi giờ trả về không hợp lệ.");
        }

        setSavedSettings(loadedSettings);
        setTimezones(availableTimezones);
      } catch (error: unknown) {
        if (!isCurrent()) return;

        setLoadError(
          error instanceof Error
            ? error.message
            : "Không thể tải cấu hình cá nhân.",
        );
      } finally {
        if (isCurrent()) {
          setLoading(false);
        }
      }
    };

    void loadSettings();

    return () => {
      active = false;
    };
  }, [userId]);

  const canEdit =
    Boolean(userId) && !loading && savedSettings?.userId === userId;

  const isEditing = canEdit && draft?.userId === userId;

  const displayedSettings = canEdit ? (draft ?? savedSettings) : null;

  const hasChanges =
    draft !== null &&
    savedSettings !== null &&
    (draft.timezone !== savedSettings.timezone ||
      draft.newsViewMode !== savedSettings.newsViewMode);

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

  const viewOptions = savedSettings?.newsViewMode === "Calendar"
    ? [...newsViewOptions, { label: "Dạng lịch (đã lưu)", value: "Calendar", disabled: true }]
    : newsViewOptions;

  const handleEdit = useCallback(() => {
    if (!canEdit || !savedSettings || savingRef.current) {
      return;
    }

    setDraft({ ...savedSettings });
  }, [canEdit, savedSettings]);

  const handleCancel = useCallback(() => {
    if (savingRef.current) return;

    setDraft(null);
  }, []);

  const handleSave = useCallback(async () => {
    if (
      !canEdit ||
      !userId ||
      !draft ||
      !savedSettings ||
      !hasChanges ||
      savingRef.current
    ) {
      return;
    }

    if (draft.userId !== userId) {
      return;
    }

    const sessionVersion = authStorage.getSessionVersion();

    savingRef.current = true;
    setSaving(true);

    try {
      const data = await systemSettingApi.updateCurrentUserPersonalSetting({
        timezone: draft.timezone !== savedSettings.timezone ? draft.timezone : undefined,
        broadcastViewMode:
          draft.newsViewMode !== savedSettings.newsViewMode
            ? draft.newsViewMode
            : undefined,
      });

      if (sessionVersion !== authStorage.getSessionVersion()) {
        return;
      }

      const updatedSettings = readPersonalSettings(data, userId);

      setSavedSettings(updatedSettings);
      setDraft(null);

      message.success("Đã lưu cấu hình cá nhân.");
    } catch (error: unknown) {
      if (sessionVersion === authStorage.getSessionVersion()) {
        message.error(
          error instanceof Error
            ? error.message
            : "Không thể lưu cấu hình cá nhân.",
        );
      }
    } finally {
      savingRef.current = false;

      if (sessionVersion === authStorage.getSessionVersion()) {
        setSaving(false);
      }
    }
  }, [canEdit, draft, hasChanges, savedSettings, userId]);

  useEffect(() => {
    if (!userId) {
      setActions([]);
      return;
    }

    const actions: AppActionPanelItem[] = isEditing
      ? [
          {
            key: "save-personal-settings",
            icon: <Check size={24} color="#52C41A" />,
            tooltip: "Lưu thay đổi",
            onClick: handleSave,
            disabled: !hasChanges || saving,
          },
          {
            key: "cancel-personal-settings",
            icon: <X size={24} color="#FF4D4F" />,
            tooltip: "Hủy",
            onClick: handleCancel,
            disabled: saving,
          },
        ]
      : [
          {
            key: "edit-personal-settings",
            icon: <SquarePen size={24} />,
            tooltip: "Chỉnh sửa cấu hình cá nhân",
            onClick: handleEdit,
            disabled: !canEdit,
          },
        ];

    setActions(actions);

    return () => {
      setActions([]);
    };
  }, [
    canEdit,
    handleCancel,
    handleEdit,
    handleSave,
    hasChanges,
    isEditing,
    saving,
    setActions,
    userId,
  ]);

  if (!userId) {
    return <Navigate to={ROUTES.FORBIDDEN} replace />;
  }

  return (
    <div className="personal-settings">
      <h2 className="personal-settings__title">Cấu hình cá nhân</h2>

      {loadError && (
        <p className="personal-settings__error" role="alert">
          {loadError}
        </p>
      )}

      <div className="personal-settings__form" aria-busy={loading || saving}>
        <div className="personal-settings__row">
          <label
            htmlFor="personal-settings-timezone"
            className="personal-settings__label">
            Múi giờ
          </label>

          <AppSelect
            id="personal-settings-timezone"
            width={325}
            placeholder="Chọn múi giờ"
            value={displayedSettings?.timezone}
            loading={loading}
            disabled={!isEditing || saving}
            options={timezoneOptions}
            onChange={(timezone: string) => {
              setDraft((current) =>
                current ? { ...current, timezone } : current,
              );
            }}
          />
        </div>

        <div className="personal-settings__row">
          <label
            htmlFor="personal-settings-view-mode"
            className="personal-settings__label">
            Chế độ xem bản tin
          </label>

          <AppSelect
            id="personal-settings-view-mode"
            width={325}
            placeholder="Chọn chế độ xem"
            value={displayedSettings?.newsViewMode}
            disabled={!isEditing || saving}
            options={viewOptions}
            onChange={(value: string) => {
              if (value !== "Table") return;

              setDraft((current) =>
                current
                  ? {
                      ...current,
                      newsViewMode: "Table",
                    }
                  : current,
              );
            }}
          />
        </div>

        {isEditing && (
          <div className="personal-settings__footer">
            <AppButton
              variant="outline"
              disabled={saving}
              onClick={handleCancel}>
              Hủy
            </AppButton>

            <AppButton
              variant="primary"
              loading={saving}
              disabled={!hasChanges || saving}
              onClick={handleSave}>
              Lưu thay đổi
            </AppButton>
          </div>
        )}
      </div>
    </div>
  );
}

export default PersonalSettings;
