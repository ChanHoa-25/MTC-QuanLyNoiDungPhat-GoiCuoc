import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useSearchParams, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import dayjs from "dayjs";
import {
  FilePlus,
  Info,
  Plus,
  SquarePen,
  Trash2,
  X,
  AlertTriangle,
} from "lucide-react";
import { message } from "antd";

import { organizationApi } from "../../../api/organizationApi";
import { packageApi, type PackageDto } from "../../../api/packageApi";
import { packageChangeApi } from "../../../api/packageChangeApi";
import {
  subscriptionApi,
  type SubscriptionDto,
} from "../../../api/subscriptionApi";
import { userApi, type UserDto } from "../../../api/userApi";
import { rolesApi } from "../../../api/rolesApi";
import { facilityApi } from "../../../api/facilityApi";

import { SYSTEM_ROUTES } from "../../../constants/route.constants";
import { useActionPanel } from "../../../contexts/ActionPanelContext";

import AppTable from "../../../components/common/AppTable";
import AppTableActions from "../../../components/common/AppTableActions";
import AppSearch from "../../../components/common/AppSearch";
import AppFilter, {
  AppFilterField,
} from "../../../components/common/AppFilter";
import AppDateRangePicker, {
  type DateRangeValue,
} from "../../../components/common/AppDateRangePicker";
import AppSelect from "../../../components/common/AppSelect";
import AppConfirmModal from "../../../components/common/AppConfirmModal";
import AppStatusTag from "../../../components/common/AppStatusTag";

import type {
  OrganizationItem,
  ConfirmModalType,
  TransactionRecord,
} from "./types/organization.types";

import { INITIAL_ORGS } from "./data/organizations.mock";

import OrganizationDetailPage, {
  type PendingPackageChangeInfo,
} from "./OrganizationDetailPage";
import OrganizationForm, {
  type OrganizationFormData,
} from "./components/OrganizationForm/OrganizationForm";
import OrganizationPackage, {
  type PackageFormData,
} from "./components/OrganizationPackage/OrganizationPackage";

import "./OrganizationsPage.css";

const OrganizationsPage: React.FC = () => {
  const { id: routeOrgId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setActions } = useActionPanel();

  const [organizations, setOrganizations] = useState<OrganizationItem[]>([]);

  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchKeyword, setSearchKeyword] = useState<string>("");
  const [effectiveDateRange, setEffectiveDateRange] = useState<DateRangeValue>(
    [null, null],
  );
  const [expiryDateRange, setExpiryDateRange] = useState<DateRangeValue>([
    null,
    null,
  ]);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<OrganizationItem | null>(null);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isPackageModalOpen, setIsPackageModalOpen] = useState(false);

  const [confirmType, setConfirmType] = useState<ConfirmModalType>(null);
  const [targetOrg, setTargetOrg] = useState<OrganizationItem | null>(null);
  const [targetOrgs, setTargetOrgs] = useState<OrganizationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [subscriptions, setSubscriptions] = useState<SubscriptionDto[]>([]);
  const [packagesList, setPackagesList] = useState<PackageDto[]>([]);
  const [orgUsers, setOrgUsers] = useState<UserDto[]>([]);
  const [savingPackage, setSavingPackage] = useState(false);
  const [pendingChange, setPendingChange] = useState<
    (PendingPackageChangeInfo & { subscriptionId: string }) | null
  >(null);
  const [pendingCancelChange, setPendingCancelChange] = useState<{
    subscriptionId: string;
    changeId: string;
  } | null>(null);
  const [orgTransactions, setOrgTransactions] = useState<TransactionRecord[]>(
    [],
  );
  const applyingScheduleIdsRef = useRef<Set<string>>(new Set());

  const targetId = routeOrgId || searchParams.get("id");

  const isEditAction =
    searchParams.get("action") === "edit" ||
    searchParams.get("view") === "detail" ||
    Boolean(targetId);

  useEffect(() => {
    if (targetId) {
      const found = organizations.find(
        (item) => item.id === targetId || item.code === targetId,
      );

      if (found) {
        setSelectedOrg(found);
      } else if (organizations.length > 0) {
        setSelectedOrg(organizations[0]);
      }
    } else if (isEditAction && organizations.length > 0 && !selectedOrg) {
      setSelectedOrg(organizations[0]);
    } else if (!isEditAction && !targetId && selectedOrg) {
      setSelectedOrg(null);
    }
  }, [targetId, isEditAction, organizations, selectedOrg]);

  useEffect(() => {
    if (selectedOrg) {
      setActions([]);
      return;
    }

    setActions([
      {
        key: "add",
        icon: <Plus />,
        tooltip: "Thêm mới",
        onClick: () => setIsCreateModalOpen(true),
      },
      {
        key: "trash",
        icon: <Trash2 />,
        tooltip: "Thùng rác",
        danger: true,
        onClick: () => {
          const selectedOrgs = organizations.filter((item) =>
            selectedRowKeys.includes(item.id),
          );

          if (selectedOrgs.length === 0) {
            message.warning("Vui lòng chọn tổ chức cần xóa");
            return;
          }

          if (selectedOrgs.length === 1) {
            setTargetOrg(selectedOrgs[0]);
            setTargetOrgs([]);
          } else {
            setTargetOrg(null);
            setTargetOrgs(selectedOrgs);
          }
          setConfirmType("DELETE_ORG");
        },
      },
    ]);

    return () => setActions([]);
  }, [setActions, selectedOrg, organizations, selectedRowKeys]);

  const handleSelectOrg = (org: OrganizationItem, openEdit = false) => {
    setSelectedOrg(org);
    setSearchParams({ action: "edit", id: org.id });

    if (openEdit) {
      setIsEditModalOpen(true);
    }
  };

  const handleBackFromDetail = () => {
    setSelectedOrg(null);
    setSearchParams({});
    navigate(SYSTEM_ROUTES.ORGANIZATIONS);
  };

  const filteredOrganizations = useMemo(() => {
    const [effStart, effEnd] = effectiveDateRange;
    const [expStart, expEnd] = expiryDateRange;
    const kw = searchKeyword.trim().toLowerCase();

    return organizations.filter((item) => {
      const matchSearch =
        !kw ||
        item.name.toLowerCase().includes(kw) ||
        item.code.toLowerCase().includes(kw) ||
        (item.username || "").toLowerCase().includes(kw);

      const matchStatus =
        statusFilter === "ALL" || item.status === statusFilter;

      let matchEffectiveDate = true;
      if (effStart || effEnd) {
        const effDate = dayjs(item.effectiveDate, "DD/MM/YYYY", true);
        if (!effDate.isValid()) {
          matchEffectiveDate = false;
        } else {
          if (effStart && effDate.isBefore(effStart, "day")) {
            matchEffectiveDate = false;
          }
          if (effEnd && effDate.isAfter(effEnd, "day")) {
            matchEffectiveDate = false;
          }
        }
      }

      let matchExpiryDate = true;
      if (expStart || expEnd) {
        const expDate = dayjs(item.expiryDate, "DD/MM/YYYY", true);
        if (!expDate.isValid()) {
          matchExpiryDate = false;
        } else {
          if (expStart && expDate.isBefore(expStart, "day")) {
            matchExpiryDate = false;
          }
          if (expEnd && expDate.isAfter(expEnd, "day")) {
            matchExpiryDate = false;
          }
        }
      }

      return (
        matchSearch && matchStatus && matchEffectiveDate && matchExpiryDate
      );
    });
  }, [
    organizations,
    searchKeyword,
    statusFilter,
    effectiveDateRange,
    expiryDateRange,
  ]);

  const fetchOrganizations = useCallback(async () => {
    try {
      setLoading(true);
      const [res, subsRes, pkgsRes, usersRes] = await Promise.all([
        organizationApi.getAll(),
        subscriptionApi.getAll().catch(() => null),
        packageApi.getAll().catch(() => null),
        userApi.getAll({ PageSize: 200 }).catch(() => null),
      ]);

      const subList =
        subsRes?.success && Array.isArray(subsRes.data) ? subsRes.data : [];
      setSubscriptions(subList);

      const packageMap = new Map<string, PackageDto>();
      if (pkgsRes?.success && Array.isArray(pkgsRes.data)) {
        setPackagesList(pkgsRes.data);
        pkgsRes.data.forEach((p) => packageMap.set(p.id, p));
      }

      const userByOrgMap = new Map<string, UserDto>();
      if (usersRes?.items && Array.isArray(usersRes.items)) {
        setOrgUsers(usersRes.items);
        usersRes.items.forEach((u) => {
          if (u.organizationId && !userByOrgMap.has(u.organizationId)) {
            userByOrgMap.set(u.organizationId, u);
          }
        });
      } else {
        setOrgUsers([]);
      }

      const subByOrgMap = new Map<string, SubscriptionDto>();
      subList.forEach((sub) => {
        const existing = subByOrgMap.get(sub.organizationId);
        if (
          !existing ||
          (sub.status === "Đang hoạt động" && existing.status !== "Đang hoạt động")
        ) {
          subByOrgMap.set(sub.organizationId, sub);
        }
      });

      if (res.success && Array.isArray(res.data)) {
        const facilityCountMap = new Map<string, number>();
        const facilityResults = await Promise.allSettled(
          res.data.map((dto) => facilityApi.getByOrganization(dto.id)),
        );
        res.data.forEach((dto, idx) => {
          const facRes = facilityResults[idx];
          if (
            facRes?.status === "fulfilled" &&
            facRes.value.success &&
            Array.isArray(facRes.value.data)
          ) {
            facilityCountMap.set(dto.id, facRes.value.data.length);
          }
        });

        const mockMap = new Map<string, OrganizationItem>();
        INITIAL_ORGS.forEach((org) => {
          mockMap.set(org.id, org);
          mockMap.set(org.code, org);
        });

        const mappedList: OrganizationItem[] = res.data.map((dto, idx) => {
          const statusLower = (dto.status || "").trim().toLowerCase();
          let statusVariant = "green";
          let statusLabel = dto.status || "Còn hạn";

          if (statusLower.includes("hủy") || statusLower.includes("huy")) {
            statusVariant = "darkRed";
            statusLabel = "Hủy bỏ tổ chức";
          } else if (
            statusLower.includes("hết hạn") ||
            statusLower.includes("het han")
          ) {
            statusVariant = "red";
            statusLabel = "Hết hạn";
          } else if (
            statusLower.includes("chưa") ||
            statusLower.includes("chua")
          ) {
            statusVariant = "orange";
            statusLabel = "Chưa diễn ra";
          } else {
            statusVariant = "green";
            statusLabel = "Còn hạn";
          }

          const sub = subByOrgMap.get(dto.id);
          const pkg = sub?.packageId ? packageMap.get(sub.packageId) : undefined;

          const effectiveDateFormatted = sub?.startDate
            ? dayjs(sub.startDate).format("DD/MM/YYYY")
            : dto.effectiveDate
              ? dayjs(dto.effectiveDate).format("DD/MM/YYYY")
              : "—";

          const fallback =
            mockMap.get(dto.id) || mockMap.get(dto.organizationCode);
          const orgUser = userByOrgMap.get(dto.id);
          const nameParts = (orgUser?.fullName || "").trim().split(/\s+/);
          const parsedLastName =
            nameParts.length > 1 ? nameParts.slice(0, -1).join(" ") : "";
          const parsedFirstName =
            nameParts.length > 0 ? nameParts[nameParts.length - 1] : "";

          let packageInfo = fallback?.packageInfo ?? "Chưa có gói";
          if (pkg) {
            packageInfo = `${pkg.maxStorageGB}GB/${pkg.durationMonths} tháng`;
          } else if (sub?.customStorageGB) {
            packageInfo = `${sub.customStorageGB}GB/${sub.customDurationMonths ?? 0} tháng`;
          }

          const expiryDateFormatted = sub?.endDate
            ? dayjs(sub.endDate).format("DD/MM/YYYY")
            : (fallback?.expiryDate ?? "—");

          const expiredDaysValue: number | string = sub?.endDate
            ? dayjs(sub.endDate).startOf("day").diff(dayjs().startOf("day"), "day")
            : (fallback?.expiredDays ?? "—");

          return {
            id: dto.id,
            stt: idx + 1,
            code: dto.organizationCode,
            name: dto.organizationName,
            taxCode: dto.taxCode,
            address: dto.address,
            districtCount:
              facilityCountMap.get(dto.id) ?? fallback?.districtCount ?? 0,
            packageInfo,
            effectiveDate: effectiveDateFormatted,
            expiryDate: expiryDateFormatted,
            expiredDays: expiredDaysValue,
            status: statusVariant,
            statusLabel: statusLabel,
            representativeLastName:
              parsedLastName || fallback?.representativeLastName || "",
            representativeFirstName:
              parsedFirstName || fallback?.representativeFirstName || "",
            phone: orgUser?.phoneNumber || fallback?.phone || "",
            birthday: fallback?.birthday ?? "",
            username: orgUser?.username || fallback?.username || "",
            email: orgUser?.email || fallback?.email || "",
            timezone: fallback?.timezone ?? "Hà Nội (GMT+07:00)",
          };
        });

        setOrganizations(mappedList);
        setSelectedOrg((prev) => {
          if (!prev) return null;
          return mappedList.find((item) => item.id === prev.id) ?? prev;
        });
      }
    } catch (error) {
      console.warn("Không thể tải danh sách tổ chức từ API, dùng dữ liệu mẫu:", error);
      setOrganizations(INITIAL_ORGS);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchOrganizations();
  }, [fetchOrganizations]);

  const fetchPendingPackageChange = useCallback(
    async (orgId: string) => {
      const orgSubs = subscriptions.filter((s) => s.organizationId === orgId);
      const sub =
        orgSubs.find((s) => s.status === "Đang hoạt động") || orgSubs[0];

      if (!sub) {
        setPendingChange(null);
        setOrgTransactions([]);
        return;
      }

      const handlerName =
        `${selectedOrg?.representativeLastName || ""} ${selectedOrg?.representativeFirstName || ""}`.trim() ||
        selectedOrg?.username ||
        "Quản trị viên";
      const handlerPhone = selectedOrg?.phone || "—";

      const subRecords: TransactionRecord[] = orgSubs.map((s) => {
        const pkg = s.packageId
          ? packagesList.find((p) => p.id === s.packageId)
          : undefined;
        const storage = pkg
          ? `${pkg.maxStorageGB}GB`
          : s.customStorageGB
            ? `${s.customStorageGB}GB`
            : "—";
        const isSuccess = s.status === "Đang hoạt động";

        return {
          id: `sub-${s.id}`,
          time: dayjs(s.createdAt).format("DD/MM/YYYY HH:mm:ss"),
          storage,
          validity: `${dayjs(s.startDate).format("DD/MM/YYYY")} - ${dayjs(
            s.endDate,
          ).format("DD/MM/YYYY")}`,
          price: `${new Intl.NumberFormat("vi-VN").format(s.actualPrice)} VND`,
          handler: handlerName,
          phone: handlerPhone,
          status: isSuccess ? "success" : "cancelled",
          statusLabel: isSuccess ? "Thành công" : s.status,
          method: "Đăng ký gói",
        };
      });

      try {
        const res = await packageChangeApi.getBySubscription(sub.id);
        if (res.success && Array.isArray(res.data)) {
          const changeRecords: TransactionRecord[] = res.data.map((c) => {
            const newPkg = c.newPackageId
              ? packagesList.find((p) => p.id === c.newPackageId)
              : undefined;
            const effDate = dayjs(c.effectiveAt);
            const validity = newPkg
              ? `${effDate.format("DD/MM/YYYY")} - ${effDate
                  .add(newPkg.durationMonths || 1, "month")
                  .format("DD/MM/YYYY")}`
              : `Từ ${effDate.format("DD/MM/YYYY")}`;

            let storage = "—";
            if (newPkg) {
              storage = `${newPkg.maxStorageGB}GB`;
            } else if (c.customPackageName) {
              const match = c.customPackageName.match(/(\d+\s*GB)/i);
              storage = match ? match[1].replace(/\s+/g, "") : c.customPackageName;
            }

            const isAutoApplied =
              c.status === "Đã hủy" &&
              Boolean(c.newPackageId && sub.packageId === c.newPackageId) &&
              dayjs(sub.startDate).isSame(effDate, "day") &&
              Math.abs(sub.actualPrice - c.amountDue) < 1;
            const displayStatus = isAutoApplied ? "Thành công" : c.status;

            const statusMap: Record<string, TransactionRecord["status"]> = {
              "Đã đặt": "pending",
              "Đã hủy": "cancelled",
              "Đã áp dụng": "success",
              "Thành công": "success",
            };

            return {
              id: `chg-${c.id}`,
              time: effDate.format("DD/MM/YYYY HH:mm:ss"),
              storage,
              validity,
              price: `${new Intl.NumberFormat("vi-VN").format(c.amountDue)} VND`,
              handler: handlerName,
              phone: handlerPhone,
              status: statusMap[displayStatus] ?? "success",
              statusLabel: displayStatus,
              method: c.changeType || "Đổi gói",
            };
          });

          setOrgTransactions([...changeRecords, ...subRecords]);

          const scheduled = res.data.find((c) => c.status === "Đã đặt");
          if (!scheduled) {
            setPendingChange(null);
            return;
          }

          const newPkg = scheduled.newPackageId
            ? packagesList.find((p) => p.id === scheduled.newPackageId)
            : undefined;

          let capacityLabel = scheduled.customPackageName || "Gói mới";
          if (newPkg) {
            capacityLabel = `${newPkg.maxStorageGB}GB`;
          } else if (scheduled.customPackageName) {
            const match = scheduled.customPackageName.match(/(\d+\s*GB)/i);
            if (match) capacityLabel = match[1].replace(/\s+/g, "");
          }

          const effDate = dayjs(scheduled.effectiveAt);
          const dateRangeLabel = newPkg
            ? `${effDate.format("DD/MM/YYYY")} - ${effDate
                .add(newPkg.durationMonths || 1, "month")
                .format("DD/MM/YYYY")}`
            : `Từ ${effDate.format("DD/MM/YYYY")}`;

          const daysDiff = effDate
            .startOf("day")
            .diff(dayjs().startOf("day"), "day");

          if (
            daysDiff <= 0 &&
            newPkg &&
            !applyingScheduleIdsRef.current.has(scheduled.id)
          ) {
            applyingScheduleIdsRef.current.add(scheduled.id);
            try {
              const newEndDate = effDate
                .add(newPkg.durationMonths || 1, "month")
                .add(Math.max(0, scheduled.bonusDays || 0), "day");

              await packageChangeApi.cancel(sub.id, scheduled.id);
              await subscriptionApi.update(sub.id, {
                packageId: newPkg.id,
                startDate: effDate.toISOString(),
                endDate: newEndDate.toISOString(),
                status: "Đang hoạt động",
                customPackageName: null,
                customStorageGB: null,
                customMaxDevices: null,
                customDurationMonths: null,
                customPrice: null,
                actualPrice: scheduled.amountDue,
              });

              setPendingChange(null);
              message.success("Đã tự động cập nhật gói cước mới theo lịch hẹn.");
              await fetchOrganizations();
              return;
            } catch {
              applyingScheduleIdsRef.current.delete(scheduled.id);
            }
          }

          setPendingChange({
            id: scheduled.id,
            subscriptionId: sub.id,
            capacityLabel,
            dateRangeLabel,
            statusLabel:
              daysDiff > 0 ? `${daysDiff} ngày` : scheduled.status || "Đã đặt",
          });
        } else {
          setPendingChange(null);
          setOrgTransactions(subRecords);
        }
      } catch {
        setPendingChange(null);
        setOrgTransactions(subRecords);
      }
    },
    [subscriptions, packagesList, selectedOrg, fetchOrganizations],
  );

  useEffect(() => {
    if (!selectedOrg?.id) {
      setPendingChange(null);
      return;
    }
    void fetchPendingPackageChange(selectedOrg.id);
  }, [selectedOrg?.id, fetchPendingPackageChange]);

  const getApiErrorMessage = (error: unknown, fallback: string): string => {
    if (axios.isAxiosError(error)) {
      const data = error.response?.data as
        | { message?: string; errors?: Record<string, string[]> | string[] }
        | undefined;
      if (data?.message) return data.message;
      if (data?.errors && !Array.isArray(data.errors)) {
        const firstErr = Object.values(data.errors).flat()[0];
        if (firstErr) return firstErr;
      }
    }
    return error instanceof Error ? error.message : fallback;
  };

  const ensureOrganizationAdminRole = async (): Promise<string> => {
    const roles = await rolesApi.getRoles().catch(() => []);
    const adminRole = roles.find(
      (r) => r.roleCode.toUpperCase() === "ADMINISTRATOR",
    );
    return adminRole?.id || "aaaaaaaa-0001-0000-0000-000000000000";
  };

  const handleCreateOrganization = async (payload: OrganizationFormData) => {
    const trimmedUsername = payload.username.trim();
    const trimmedEmail = payload.email.trim();

    try {
      // Kiểm tra trùng Username / Email trước khi tạo tổ chức
      const usersCheck = await userApi.getAll({ PageSize: 200 }).catch(() => null);
      const existingUsers = usersCheck?.items ?? orgUsers;

      if (trimmedUsername) {
        const dupUser = existingUsers.some(
          (u) => u.username.toLowerCase() === trimmedUsername.toLowerCase(),
        );
        if (dupUser) {
          message.error("Tên đăng nhập đã tồn tại trong hệ thống.");
          return;
        }
      }

      if (trimmedEmail) {
        const dupEmail = existingUsers.some(
          (u) => (u.email || "").toLowerCase() === trimmedEmail.toLowerCase(),
        );
        if (dupEmail) {
          message.error("Email đã được sử dụng bởi tài khoản khác.");
          return;
        }
      }
    } catch {
      // Bỏ qua nếu không kiểm tra trước được, để backend kiểm tra
    }

    let effectiveDateIso = new Date().toISOString();
    if (payload.effectiveDate && payload.effectiveDate !== "—") {
      const parsed = dayjs(payload.effectiveDate, "DD/MM/YYYY", true);
      if (parsed.isValid() && parsed.isAfter(dayjs(), "day")) {
        effectiveDateIso = parsed.hour(12).minute(0).second(0).toISOString();
      }
    }

    try {
      const res = await organizationApi.create({
        organizationCode:
          payload.code || `ORG-${String(Date.now()).slice(-4)}`,
        organizationName: payload.name || "Tổ chức mới",
        taxCode: payload.taxCode || "",
        address: payload.address || "",
        effectiveDate: effectiveDateIso,
      });

      if (res.success && res.data) {
        const createdOrgId = res.data.id;

        if (trimmedUsername && payload.password.trim()) {
          try {
            const orgAdminRoleId = await ensureOrganizationAdminRole();

            await userApi.create({
              username: trimmedUsername,
              password: payload.password.trim(),
              fullName:
                `${payload.lastName} ${payload.firstName}`.trim() ||
                trimmedUsername,
              email: trimmedEmail || null,
              phoneNumber: payload.phone.trim() || null,
              organizationId: createdOrgId,
              facilityId: null,
              roleId: orgAdminRoleId,
              isActive: true,
            });
          } catch (userErr) {
            // Rollback tổ chức vừa tạo nếu tạo tài khoản thất bại
            await organizationApi.delete(createdOrgId).catch(() => null);
            message.error(
              `Không thể tạo tài khoản: ${getApiErrorMessage(
                userErr,
                "Lỗi tạo tài khoản",
              )}`,
            );
            return;
          }
        }

        const hasAvailablePackage =
          payload.packageType === "available" && Boolean(payload.packageId);
        const hasCustomPackage =
          payload.packageType === "other" && Number(payload.capacity) > 0;

        if (hasAvailablePackage || hasCustomPackage) {
          try {
            const durNum = Math.max(1, Number(payload.duration) || 1);
            const durationMonths =
              payload.durationUnit === "year" ? durNum * 12 : durNum;
            const endIso = dayjs(effectiveDateIso)
              .add(durationMonths, "month")
              .toISOString();
            const priceNum =
              Number(String(payload.price || "").replace(/[^\d]/g, "")) || 0;

            await subscriptionApi.create({
              organizationId: createdOrgId,
              packageId: hasAvailablePackage ? payload.packageId : null,
              startDate: effectiveDateIso,
              endDate: endIso,
              status: "Đang hoạt động",
              customPackageName: hasCustomPackage
                ? `Gói ${payload.capacity}GB / ${durationMonths} tháng`
                : null,
              customStorageGB: hasCustomPackage ? Number(payload.capacity) : null,
              customMaxDevices: hasCustomPackage ? 10 : null,
              customDurationMonths: hasCustomPackage ? durationMonths : null,
              customPrice: hasCustomPackage ? priceNum : null,
              actualPrice: priceNum,
            });
          } catch (subErr) {
            message.warning(
              `Đã tạo tổ chức, nhưng đăng ký gói cước gặp lỗi: ${getApiErrorMessage(
                subErr,
                "Không thể đăng ký gói cước",
              )}`,
            );
          }
        }

        message.success("Thêm mới tổ chức thành công!");
        setIsCreateModalOpen(false);
        await fetchOrganizations();
      } else {
        message.error(res.message || "Thêm mới tổ chức thất bại.");
      }
    } catch (error) {
      message.error(getApiErrorMessage(error, "Thêm mới tổ chức thất bại."));
    }
  };

  const handleEditOrganization = async (payload: OrganizationFormData) => {
    if (!selectedOrg) return;

    try {
      let backendStatus = "Còn hạn";
      if (
        selectedOrg.status === "darkRed" ||
        selectedOrg.statusLabel === "Hủy bỏ tổ chức"
      ) {
        backendStatus = "Hủy bỏ";
      } else if (
        selectedOrg.status === "red" ||
        selectedOrg.statusLabel === "Hết hạn"
      ) {
        backendStatus = "Hết hạn";
      }

      const res = await organizationApi.update(selectedOrg.id, {
        organizationName: payload.name || selectedOrg.name,
        taxCode: payload.taxCode || selectedOrg.taxCode || "",
        address: payload.address || selectedOrg.address || "",
        status: backendStatus,
      });

      if (res.success && res.data) {
        const existingUser = orgUsers.find(
          (u) => u.organizationId === selectedOrg.id,
        );
        const fullName =
          `${payload.lastName} ${payload.firstName}`.trim() ||
          payload.username.trim();

        if (existingUser) {
          try {
            await userApi.update(existingUser.id, {
              fullName: fullName || existingUser.fullName,
              email: payload.email.trim() || null,
              phoneNumber: payload.phone.trim() || null,
              organizationId: selectedOrg.id,
              facilityId: existingUser.facilityId ?? null,
              roleId: existingUser.roleId ?? null,
              isActive: existingUser.isActive,
            });
          } catch (userErr) {
            message.warning(
              `Đã cập nhật tổ chức, nhưng cập nhật tài khoản gặp lỗi: ${getApiErrorMessage(
                userErr,
                "Không thể cập nhật tài khoản",
              )}`,
            );
          }
        } else if (payload.username.trim()) {
          try {
            const orgAdminRoleId = await ensureOrganizationAdminRole();
            await userApi.create({
              username: payload.username.trim(),
              password: payload.password.trim() || "Mtc@123456",
              fullName: fullName || payload.username.trim(),
              email: payload.email.trim() || null,
              phoneNumber: payload.phone.trim() || null,
              organizationId: selectedOrg.id,
              facilityId: null,
              roleId: orgAdminRoleId,
              isActive: true,
            });
          } catch (userErr) {
            message.warning(
              `Đã cập nhật tổ chức, nhưng tạo tài khoản gặp lỗi: ${getApiErrorMessage(
                userErr,
                "Không thể tạo tài khoản",
              )}`,
            );
          }
        }

        message.success("Cập nhật tổ chức thành công!");
        setIsEditModalOpen(false);
        await fetchOrganizations();
      } else {
        message.error(res.message || "Cập nhật tổ chức thất bại.");
      }
    } catch (error) {
      message.error(getApiErrorMessage(error, "Cập nhật tổ chức thất bại."));
    }
  };

  const handleSavePackage = async (data: PackageFormData) => {
    if (!selectedOrg) return;

    const durationMonths =
      data.durationUnit === "year" ? data.duration * 12 : data.duration;

    const parsedStart = dayjs(data.effectiveDate, "DD/MM/YYYY", true);
    const startIso =
      parsedStart.isValid() && parsedStart.isAfter(dayjs(), "day")
        ? parsedStart.hour(12).minute(0).second(0).toISOString()
        : new Date().toISOString();

    const parsedEnd = dayjs(data.expiryDate, "DD/MM/YYYY", true);
    const endIso = parsedEnd.isValid()
      ? parsedEnd.hour(23).minute(59).second(59).toISOString()
      : dayjs(startIso).add(durationMonths || 1, "month").toISOString();

    const currentSub =
      subscriptions.find(
        (s) =>
          s.organizationId === selectedOrg.id && s.status === "Đang hoạt động",
      ) || subscriptions.find((s) => s.organizationId === selectedOrg.id);

    const isCustom = data.mode === "custom";
    const customName = isCustom
      ? `Gói ${data.capacity}GB / ${durationMonths} tháng`
      : null;

    try {
      setSavingPackage(true);

      if (currentSub) {
        const isFutureSchedule =
          parsedStart.isValid() && parsedStart.isAfter(dayjs(), "day");

        if (isFutureSchedule) {
          const res = await packageChangeApi.schedule(currentSub.id, {
              newPackageId: !isCustom ? data.packageId : null,
              customPackageName: customName,
              customStorageGB: isCustom ? Number(data.capacity) : null,
              customMaxDevices: isCustom ? (data.maxDevices ?? 10) : null,
              customDurationMonths: isCustom ? durationMonths : null,
              customPrice: isCustom ? data.price : null,
              effectiveAt: startIso,
            },
          );

          if (res.success) {
            message.success(res.message || "Đã đặt lịch thay đổi gói cước!");
            setIsPackageModalOpen(false);
            await fetchOrganizations();
            await fetchPendingPackageChange(selectedOrg.id);
          } else {
            message.error(res.message || "Đặt lịch đổi gói thất bại.");
          }
        } else {
          const res = await subscriptionApi.update(currentSub.id, {
            packageId: !isCustom ? data.packageId : null,
            startDate: startIso,
            endDate: endIso,
            status: "Đang hoạt động",
            customStorageGB: isCustom ? Number(data.capacity) : null,
            customMaxDevices: isCustom ? (data.maxDevices ?? 10) : null,
            customDurationMonths: isCustom ? durationMonths : null,
            customPrice: isCustom ? data.price : null,
            customPackageName: customName,
            actualPrice: data.amountDue ?? data.price,
            notes: currentSub.notes ?? null,
          });

          if (res.success) {
            message.success("Thay đổi gói cước ngay thành công!");
            setIsPackageModalOpen(false);
            await fetchOrganizations();
            await fetchPendingPackageChange(selectedOrg.id);
          } else {
            message.error(res.message || "Thay đổi gói cước thất bại.");
          }
        }
      } else {
        const res = await subscriptionApi.create({
          organizationId: selectedOrg.id,
          packageId: !isCustom ? data.packageId : null,
          startDate: startIso,
          endDate: endIso,
          status: "Đang hoạt động",
          customPackageName: customName,
          customStorageGB: isCustom ? Number(data.capacity) : null,
          customMaxDevices: isCustom ? (data.maxDevices ?? 10) : null,
          customDurationMonths: isCustom ? durationMonths : null,
          customPrice: isCustom ? data.price : null,
          actualPrice: data.price,
        });

        if (res.success) {
          message.success("Đăng ký gói cước cho tổ chức thành công!");
          setIsPackageModalOpen(false);
          await fetchOrganizations();
        } else {
          message.error(res.message || "Đăng ký gói cước thất bại.");
        }
      }
    } catch (error) {
      message.error(getApiErrorMessage(error, "Thay đổi gói cước thất bại."));
    } finally {
      setSavingPackage(false);
    }
  };

  const handleConfirmAction = async () => {
    if (confirmType === "DELETE_ORG") {
      const orgsToDelete =
        targetOrgs.length > 0 ? targetOrgs : targetOrg ? [targetOrg] : [];

      if (orgsToDelete.length > 0) {
        const results = await Promise.allSettled(
          orgsToDelete.map((item) => organizationApi.delete(item.id)),
        );

        const deletedIds: string[] = [];
        const failedMessages: string[] = [];

        results.forEach((result, idx) => {
          const orgItem = orgsToDelete[idx];
          if (result.status === "fulfilled") {
            if (result.value.success) {
              deletedIds.push(orgItem.id);
            } else {
              failedMessages.push(
                `${orgItem.name}: ${result.value.message || "Xóa thất bại"}`,
              );
            }
          } else {
            failedMessages.push(
              `${orgItem.name}: ${getApiErrorMessage(result.reason, "Xóa thất bại")}`,
            );
          }
        });

        if (deletedIds.length > 0) {
          message.success(
            deletedIds.length === 1
              ? "Xóa tổ chức thành công!"
              : `Đã xóa ${deletedIds.length} tổ chức thành công!`,
          );
          const deletedSet = new Set(deletedIds);
          setOrganizations((prev) =>
            prev.filter((item) => !deletedSet.has(item.id)),
          );
          setSelectedRowKeys((prev) =>
            prev.filter((key) => !deletedSet.has(String(key))),
          );
          if (selectedOrg && deletedSet.has(selectedOrg.id)) {
            setSelectedOrg(null);
            setSearchParams({});
          }
        }

        if (failedMessages.length > 0) {
          message.error(failedMessages[0]);
        }
      }
    } else if (confirmType === "CANCEL_ORG" && targetOrg) {
      try {
        const res = await organizationApi.update(targetOrg.id, {
          organizationName: targetOrg.name,
          taxCode: targetOrg.taxCode || "",
          address: targetOrg.address || "",
          status: "Hủy bỏ",
        });

        if (res.success) {
          message.success("Hủy bỏ tổ chức thành công!");
          setOrganizations((prev) =>
            prev.map((item) =>
              item.id === targetOrg.id
                ? {
                    ...item,
                    status: "darkRed",
                    statusLabel: "Hủy bỏ tổ chức",
                  }
                : item,
            ),
          );
          if (selectedOrg?.id === targetOrg.id) {
            setSelectedOrg((prev) =>
              prev
                ? { ...prev, status: "darkRed", statusLabel: "Hủy bỏ tổ chức" }
                : null,
            );
          }
        } else {
          message.error(res.message || "Hủy bỏ tổ chức thất bại.");
        }
      } catch (error) {
        message.error(
          error instanceof Error ? error.message : "Hủy bỏ tổ chức thất bại.",
        );
      }
    } else if (confirmType === "RENEW_PACKAGE" && targetOrg) {
      const sub =
        subscriptions.find(
          (s) =>
            s.organizationId === targetOrg.id && s.status === "Đang hoạt động",
        ) || subscriptions.find((s) => s.organizationId === targetOrg.id);

      if (!sub) {
        message.warning("Tổ chức này chưa có gói cước để gia hạn.");
      } else {
        try {
          const pkg = sub.packageId
            ? packagesList.find((p) => p.id === sub.packageId)
            : undefined;
          const monthsToAdd = Math.max(
            1,
            pkg?.durationMonths || sub.customDurationMonths || 1,
          );
          const baseEnd = dayjs(sub.endDate).isAfter(dayjs())
            ? dayjs(sub.endDate)
            : dayjs();
          const newEndIso = baseEnd.add(monthsToAdd, "month").toISOString();

          const res = await subscriptionApi.update(sub.id, {
            packageId: sub.packageId ?? null,
            startDate: sub.startDate,
            endDate: newEndIso,
            status: "Đang hoạt động",
            customStorageGB: sub.customStorageGB ?? null,
            customMaxDevices: sub.customMaxDevices ?? null,
            customDurationMonths: sub.customDurationMonths ?? null,
            customPrice: sub.customPrice ?? null,
            customPackageName: sub.customPackageName ?? null,
            actualPrice: sub.actualPrice,
            notes: sub.notes ?? null,
          });

          if (res.success) {
            message.success(
              `Gia hạn gói cước cho tổ chức "${targetOrg.name}" thêm ${monthsToAdd} tháng thành công!`,
            );
            await fetchOrganizations();
          } else {
            message.error(res.message || "Gia hạn gói cước thất bại.");
          }
        } catch (error) {
          message.error(
            getApiErrorMessage(error, "Gia hạn gói cước thất bại."),
          );
        }
      }
    } else if (confirmType === "CANCEL_PACKAGE_CHANGE" && pendingCancelChange) {
      try {
        const res = await packageChangeApi.cancel(
          pendingCancelChange.subscriptionId,
          pendingCancelChange.changeId,
        );
        if (res.success) {
          message.success(res.message || "Đã hủy lịch đổi gói!");
          setPendingChange(null);
          if (selectedOrg?.id) {
            await fetchPendingPackageChange(selectedOrg.id);
          }
        } else {
          message.error(res.message || "Hủy lịch đổi gói thất bại.");
        }
      } catch (error) {
        message.error(
          getApiErrorMessage(error, "Hủy lịch đổi gói thất bại."),
        );
      }
      setPendingCancelChange(null);
    }

    setConfirmType(null);
    setTargetOrg(null);
    setTargetOrgs([]);
  };

  const orgColumns = [
    {
      title: "Mã định danh",
      dataIndex: "code",
      key: "code",
      width: 120,
    },
    {
      title: "Tên tổ chức",
      dataIndex: "name",
      key: "name",
      width: 220,
      render: (name: string, record: OrganizationItem) => (
        <span
          className="org-table-name"
          onClick={() => handleSelectOrg(record)}>
          {name}
        </span>
      ),
    },
    {
      title: "Địa bàn trực thuộc",
      dataIndex: "districtCount",
      key: "districtCount",
      width: 150,
    },
    {
      title: "Gói cước gia hạn",
      dataIndex: "packageInfo",
      key: "packageInfo",
      width: 150,
    },
    {
      title: "Thời gian hiệu lực",
      dataIndex: "effectiveDate",
      key: "effectiveDate",
      width: 150,
    },
    {
      title: "Thời gian hết hạn",
      dataIndex: "expiryDate",
      key: "expiryDate",
      width: 150,
    },
    {
      title: "Số ngày hết hạn",
      dataIndex: "expiredDays",
      key: "expiredDays",
      width: 130,
    },
    {
      title: "Trạng thái",
      dataIndex: "status",
      key: "status",
      width: 160,
      render: (status: string, record: OrganizationItem) => (
        <AppStatusTag
          type="status"
          variant={status as any}
          label={record.statusLabel}
        />
      ),
    },

    {
      title: "Thao tác",
      key: "actions",
      width: 210,
      render: (_: unknown, record: OrganizationItem) => (
        <AppTableActions
          actions={[
            {
              key: "edit",
              icon: <SquarePen />,
              tooltip: "Chỉnh sửa",
              onClick: () => handleSelectOrg(record, true),
            },
            {
              key: "renew",
              icon: <FilePlus />,
              tooltip: "Gia hạn gói",
              onClick: () => {
                setTargetOrg(record);
                if (
                  record.status === "darkRed" ||
                  record.statusLabel?.toLowerCase().includes("hủy")
                ) {
                  setConfirmType("PACKAGE_INACTIVE");
                } else {
                  setConfirmType("RENEW_PACKAGE");
                }
              },
            },
            {
              key: "cancel",
              icon: <X />,
              tooltip: "Hủy tổ chức",
              onClick: () => {
                setTargetOrg(record);
                setConfirmType("CANCEL_ORG");
              },
            },
            {
              key: "info",
              icon: <Info />,
              tooltip: "Thông tin chi tiết",
              onClick: () => handleSelectOrg(record),
            },
          ]}
        />
      ),
    },
  ];

  const getConfirmConfig = () => {
    switch (confirmType) {
      case "DELETE_ORG":
        return {
          title: "Xác nhận xóa tổ chức",
          description:
            targetOrgs.length > 1
              ? `${targetOrgs.length} tổ chức đã chọn sẽ bị xóa và không thể khôi phục.`
              : "Tổ chức này sẽ bị xóa và không thể khôi phục.",
          type: "delete" as const,
          icon: <Trash2 size={42} />,
          confirmText: "Tiếp tục",
        };

      case "CANCEL_ORG":
        return {
          title: "Xác nhận hủy bỏ tổ chức",
          description: (
            <>
              Gói cước <strong>{targetOrg?.packageInfo || "—"}</strong> sẽ bị
              hủy và dữ liệu sẽ bị xóa sau khi hủy bỏ tổ chức.
            </>
          ),
          type: "delete" as const,
          icon: <X size={42} />,
          confirmText: "Đồng ý",
        };

      case "RENEW_PACKAGE":
        return {
          title: "Xác nhận gia hạn gói cước",
          description: (
            <>
              Gói cước <strong>{targetOrg?.packageInfo || "—"}</strong> sẽ được
              tiếp tục gia hạn
              {targetOrg?.effectiveDate && targetOrg?.expiryDate
                ? ` từ ngày ${targetOrg.effectiveDate} đến ngày ${targetOrg.expiryDate}`
                : ""}
              . Vui lòng xác nhận để tiếp tục.
            </>
          ),
          type: "restart" as const,
          icon: <FilePlus size={42} />,
          confirmText: "Gia hạn",
        };

      case "PACKAGE_INACTIVE":
        return {
          title: "Gói cước ngừng hoạt động",
          description: (
            <>
              Không thể gia hạn vì gói cước{" "}
              <strong>{targetOrg?.packageInfo || "—"}</strong> đã ngừng hoạt
              động. Vui lòng lựa chọn gói cước khác để sử dụng.
            </>
          ),
          type: "delete" as const,
          icon: <AlertTriangle size={42} />,
          confirmText: "Tiếp tục",
        };

      case "CANCEL_PACKAGE_CHANGE":
        return {
          title: "Xác nhận hủy gói cước thay đổi",
          description: (
            <>
              Gói cước thay đổi <strong>{targetOrg?.packageInfo || "—"}</strong>{" "}
              sẽ hủy bỏ.
            </>
          ),
          type: "delete" as const,
          icon: <X size={42} />,
          confirmText: "Đồng ý",
        };

      default:
        return {
          title: "",
          description: "",
          type: "success" as const,
          icon: <X size={42} />,
          confirmText: "Đồng ý",
        };
    }
  };

  const confirmCfg = getConfirmConfig();

  return (
    <div className="org-page-wrapper">
      {!selectedOrg ? (
        <div className="org-list-container">
          <div className="org-summary-cards">
            <div className="org-stat-card org-stat-card--pink">
              <div className="org-stat-card__value">{organizations.length}</div>
              <div className="org-stat-card__label">Tổng số tổ chức</div>
            </div>

            <div className="org-stat-card org-stat-card--blue">
              <div className="org-stat-card__value">
                {organizations.reduce(
                  (acc, curr) => acc + (Number(curr.districtCount) || 0),
                  0,
                )}
              </div>
              <div className="org-stat-card__label">Tổng số địa bàn</div>
            </div>
          </div>

          <div className="org-filter-container">
            <AppFilter showActions={false} gap={16} className="org-filter">
              <AppFilterField width="100%" className="org-filter-status">
                <label className="org-filter-label">Trạng thái</label>

                <AppSelect
                  width="100%"
                  value={statusFilter}
                  onChange={(value) =>
                    setStatusFilter((value as string) ?? "ALL")
                  }
                  options={[
                    { label: "Tất cả", value: "ALL" },
                    { label: "Còn hạn", value: "green" },
                    { label: "Hết hạn", value: "red" },
                    { label: "Chưa diễn ra", value: "orange" },
                    { label: "Hủy bỏ tổ chức", value: "darkRed" },
                  ]}
                />
              </AppFilterField>

              <AppFilterField width="100%" className="org-filter-effective">
                <label className="org-filter-label">Thời gian hiệu lực</label>

                <AppDateRangePicker
                  width="100%"
                  value={effectiveDateRange}
                  onChange={setEffectiveDateRange}
                  startPlaceholder="02/02/2000"
                  endPlaceholder="00/00/0000"
                />
              </AppFilterField>

              <AppFilterField width="100%" className="org-filter-expiry">
                <label className="org-filter-label">Thời gian hết hạn</label>

                <AppDateRangePicker
                  width="100%"
                  value={expiryDateRange}
                  onChange={setExpiryDateRange}
                  startPlaceholder="02/02/2000"
                  endPlaceholder="00/00/0000"
                />
              </AppFilterField>

              <AppFilterField width="100%" className="org-filter-search">
                <label className="org-filter-label">Từ khóa</label>

                <AppSearch
                  width="100%"
                  placeholder="Tên đăng nhập/ tên người dùng..."
                  value={searchKeyword}
                  onChange={(value) => setSearchKeyword(value)}
                />
              </AppFilterField>
            </AppFilter>
          </div>

          <div className="org-table-section">
            <h3 className="org-table-title">Danh sách tổ chức</h3>
            <div className="org-table-wrapper">
              <AppTable
                className="org-table"
                columns={orgColumns}
                dataSource={filteredOrganizations}
                rowKey="id"
                loading={loading}
                selectable
                rowSelection={{
                  selectedRowKeys,
                  onChange: (keys) => setSelectedRowKeys([...keys]),
                }}
                scroll={{ x: "max-content" }}
                pagination={{ pageSize: 10 }}
              />
            </div>
          </div>
        </div>
      ) : (
        <OrganizationDetailPage
          org={selectedOrg}
          onBack={handleBackFromDetail}
          onEdit={() => setIsEditModalOpen(true)}
          onChangePackage={() => setIsPackageModalOpen(true)}
          onRenewPackage={() => {
            setTargetOrg(selectedOrg);
            if (
              selectedOrg.status === "darkRed" ||
              selectedOrg.statusLabel?.toLowerCase().includes("hủy")
            ) {
              setConfirmType("PACKAGE_INACTIVE");
            } else {
              setConfirmType("RENEW_PACKAGE");
            }
          }}
          pendingChange={pendingChange}
          transactions={orgTransactions}
          onCancelPackageChange={(changeId) => {
            if (!pendingChange) return;
            setPendingCancelChange({
              subscriptionId: pendingChange.subscriptionId,
              changeId,
            });
            setTargetOrg({
              ...selectedOrg,
              packageInfo: pendingChange.capacityLabel,
            });
            setConfirmType("CANCEL_PACKAGE_CHANGE");
          }}
        />
      )}

      <OrganizationForm
        open={isCreateModalOpen}
        mode="create"
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={(data) => {
          handleCreateOrganization(data);
        }}
      />

      <OrganizationForm
        open={isEditModalOpen}
        mode="edit"
        initialData={selectedOrg}
        onClose={() => setIsEditModalOpen(false)}
        onSubmit={(data) => {
          handleEditOrganization(data);
        }}
      />

      <OrganizationPackage
        open={isPackageModalOpen}
        onClose={() => setIsPackageModalOpen(false)}
        onSave={handleSavePackage}
        saving={savingPackage}
        currentSubscription={
          selectedOrg
            ? subscriptions.find(
                (s) =>
                  s.organizationId === selectedOrg.id &&
                  s.status === "Đang hoạt động",
              ) ||
              subscriptions.find((s) => s.organizationId === selectedOrg.id) ||
              null
            : null
        }
      />

      {confirmType && (
        <AppConfirmModal
          open={confirmType !== null}
          type={confirmCfg.type}
          icon={confirmCfg.icon}
          title={confirmCfg.title}
          description={confirmCfg.description}
          confirmText={confirmCfg.confirmText}
          onConfirm={handleConfirmAction}
          onCancel={() => {
            setConfirmType(null);
            setTargetOrg(null);
          }}
        />
      )}
    </div>
  );
};

export default OrganizationsPage;
