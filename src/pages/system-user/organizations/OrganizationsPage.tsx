import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams, useNavigate, useParams } from "react-router-dom";
import {
  FilePlus,
  Info,
  Menu,
  Plus,
  SquarePen,
  Trash2,
  X,
  AlertTriangle,
} from "lucide-react";
import { Alert, Button, message, Spin } from "antd";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";

import { SYSTEM_ROUTES } from "../../../constants/route.constants";
import { useActionPanel } from "../../../contexts/ActionPanelContext";

import AppTable from "../../../components/common/AppTable";
import AppTableActions from "../../../components/common/AppTableActions";
import AppSearch from "../../../components/common/AppSearch";
import AppFilter, {
  AppFilterField,
} from "../../../components/common/AppFilter";
import AppDateRangePicker from "../../../components/common/AppDateRangePicker";
import AppSelect from "../../../components/common/AppSelect";
import AppConfirmModal from "../../../components/common/AppConfirmModal";
import AppStatusTag from "../../../components/common/AppStatusTag";

import type {
  OrganizationItem,
  ConfirmModalType,
} from "./types/organization.types";

import { organizationApi } from "../../../api/organizationApi";
import { invoiceApi, getInvoiceError } from "../../../api/invoiceApi";
import OrganizationInvoiceModal from "./components/OrganizationInvoiceModal";
import { facilityApi } from "../../../api/facilityApi";
import { userApi } from "../../../api/userApi";
import { rolesApi } from "../../../api/rolesApi";
import { systemSettingApi } from "../../../api/systemSettingApi";
import {
  subscriptionApi,
  type CreateSubscriptionRequest,
  type SubscriptionItem,
} from "../../../api/subscriptionApi";

import OrganizationDetailPage from "./OrganizationDetailPage";
import OrganizationForm from "./components/OrganizationForm";
import OrganizationPackage from "./components/OrganizationPackage";
import customParseFormat from "dayjs/plugin/customParseFormat";

import "./OrganizationsPage.css";
dayjs.extend(customParseFormat);

const OrganizationsPage: React.FC = () => {
  const { id: routeOrgId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setActions } = useActionPanel();

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState("");
  const [organizations, setOrganizations] = useState<OrganizationItem[]>([]);
  const [totalDistricts, setTotalDistricts] = useState<number>(0);

  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchKeyword, setSearchKeyword] = useState<string>("");
  const [effectiveDateRange, setEffectiveDateRange] = useState<
    [Dayjs | null, Dayjs | null] | null
  >(null);
  const [expiryDateRange, setExpiryDateRange] = useState<
    [Dayjs | null, Dayjs | null] | null
  >(null);

  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<OrganizationItem | null>(null);
  const [editingOrg, setEditingOrg] = useState<OrganizationItem | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isPackageModalOpen, setIsPackageModalOpen] = useState(false);
  const [packageOrg, setPackageOrg] = useState<OrganizationItem | null>(null);

  const handleOpenPackageModal = (org: OrganizationItem) => {
    setPackageOrg(org);
    setIsPackageModalOpen(true);
  };

  const [confirmType, setConfirmType] = useState<ConfirmModalType>(null);
  const [targetOrg, setTargetOrg] = useState<OrganizationItem | null>(null);
  const [loadingRenewal, setLoadingRenewal] = useState(false);
  const [creatingRenewalInvoice, setCreatingRenewalInvoice] = useState(false);
  const [invoiceTarget, setInvoiceTarget] = useState<{ id: string; organizationId: string; allowConfirm: boolean } | null>(null);
  const [invoiceReloadKey, setInvoiceReloadKey] = useState(0);

  const [renewalInfo, setRenewalInfo] = useState<{
    subscription: SubscriptionItem;
    capacity: number;
    durationMonths: number;
    startDate: Dayjs;
    endDate: Dayjs;
    price: number;
  } | null>(null);
  const handleOpenCancelOrgModal = async (org: OrganizationItem) => {
    if (loadingCancelOrg || cancellingOrg) return;

    if (org.status === "darkRed") {
      message.warning("Tổ chức đã bị hủy bỏ");
      return;
    }

    if (org.status === "red") {
      message.warning("Không thể hủy bỏ tổ chức ở trạng thái hết hạn");
      return;
    }

    if (!org.subscriptionId) {
      message.warning("Không xác định được gói cước của tổ chức");
      return;
    }

    setLoadingCancelOrg(true);
    setCancelOrgCapacity(null);

    try {
      const [subscription, packages] = await Promise.all([
        subscriptionApi.getSubscriptionById(org.subscriptionId),
        subscriptionApi.getPackages(),
      ]);

      if (!subscription || subscription.organizationId !== org.id) {
        message.error("Thông tin gói cước không hợp lệ");
        return;
      }

      const currentPackage = packages.find(
        (item) => item.id === subscription.packageId,
      );

      const capacity = subscription.packageId
        ? currentPackage?.maxStorageGB
        : subscription.customStorageGB;

      if (capacity == null || !Number.isFinite(capacity) || capacity <= 0) {
        message.error("Không xác định được dung lượng gói cước");
        return;
      }

      setCancelOrgCapacity(capacity);
      setTargetOrg(org);
      setConfirmType("CANCEL_ORG");
    } catch (error: any) {
      message.error(
        error?.response?.data?.message || "Không thể tải thông tin gói cước",
      );
    } finally {
      setLoadingCancelOrg(false);
    }
  };

  const handleOpenRenewModal = async (org: OrganizationItem) => {
    if (loadingRenewal || creatingRenewalInvoice) return;

    if (org.status === "darkRed") {
      message.warning("Tổ chức đã bị hủy bỏ");
      return;
    }
    if (org.status === "orange") {
      message.warning("Gói cước chưa có hiệu lực, không thể gia hạn");
      return;
    }
    if (!org.subscriptionId) {
      message.warning("Không xác định được gói cước hiện tại");
      return;
    }

    setLoadingRenewal(true);
    setRenewalInfo(null);

    try {
      const [subscription, packages, changes] = await Promise.all([
        subscriptionApi.getSubscriptionById(org.subscriptionId),
        subscriptionApi.getPackages(),
        subscriptionApi.getPackageChanges(org.subscriptionId),
      ]);

      if (!subscription || subscription.organizationId !== org.id) {
        message.error("Thông tin thuê bao không hợp lệ");
        return;
      }

      if (changes.some((item) => item.status === "Đã đặt")) {
        message.warning("Tổ chức đang có lịch thay đổi gói cước");
        return;
      }

      const currentPackage = packages.find(
        (item) => item.id === subscription.packageId,
      );

      if (!subscription.packageId) {
        message.warning("Chỉ hỗ trợ tạo hóa đơn gia hạn cho gói có sẵn.");
        return;
      }

      if (!currentPackage) {
        message.error("Không tìm thấy thông tin gói cước");
        return;
      }

      if (!currentPackage.isActive) {
        setTargetOrg(org);
        setConfirmType("PACKAGE_INACTIVE");
        return;
      }

      const capacity = currentPackage
        ? currentPackage.maxStorageGB
        : subscription.customStorageGB;

      const durationMonths = currentPackage
        ? currentPackage.durationMonths
        : subscription.customDurationMonths;

      const price = currentPackage
        ? currentPackage.pricePerMonth * currentPackage.durationMonths
        : subscription.customPrice;

      if (durationMonths === 0) {
        message.info("Gói không thời hạn không cần gia hạn");
        return;
      }

      if (
        capacity == null ||
        capacity <= 0 ||
        durationMonths == null ||
        durationMonths <= 0 ||
        price == null ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        message.error("Thông tin gói cước không hợp lệ");
        return;
      }

      const currentEndDate = dayjs(subscription.endDate);

      if (!currentEndDate.isValid()) {
        message.error("Không xác định được ngày hết hạn");
        return;
      }

      const now = dayjs();
      const startDate = currentEndDate.isAfter(now) ? currentEndDate : now;
      const endDate = startDate.add(durationMonths, "month");

      setRenewalInfo({
        subscription,
        capacity,
        durationMonths,
        startDate,
        endDate,
        price,
      });

      setTargetOrg(org);
      setConfirmType("RENEW_PACKAGE");
    } catch (error: any) {
      message.error(
        error?.response?.data?.message || "Không thể tải thông tin gia hạn",
      );
    } finally {
      setLoadingRenewal(false);
    }
  };

  const targetId = routeOrgId || searchParams.get("id");
  const isEditAction =
    searchParams.get("action") === "edit" ||
    searchParams.get("view") === "detail" ||
    Boolean(targetId);
  const [savingOrganization, setSavingOrganization] = useState(false);
  const [creationBlocked, setCreationBlocked] = useState(false);
  const [loadingEditOrganization, setLoadingEditOrganization] = useState(false);
  const [loadingCancelOrg, setLoadingCancelOrg] = useState(false);
  const [cancellingOrg, setCancellingOrg] = useState(false);
  const [cancelOrgCapacity, setCancelOrgCapacity] = useState<number | null>(
    null,
  );
  const [deletingOrg, setDeletingOrg] = useState(false);

  const [deleteTargetOrgs, setDeleteTargetOrgs] = useState<OrganizationItem[]>(
    [],
  );

  // Tải danh sách tổ chức & thuê bao & cơ sở từ Backend API
  const fetchOrganizations = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [orgsRes, subsRes, pkgsRes] = await Promise.allSettled([
        organizationApi.getAll(),
        subscriptionApi.getSubscriptions(),
        subscriptionApi.getPackages(),
      ]);

      if (orgsRes.status === "rejected") {
        throw orgsRes.reason;
      }
      if (!orgsRes.value?.success || !Array.isArray(orgsRes.value.data)) {
        throw new Error(orgsRes.value?.message || "Không thể tải danh sách tổ chức.");
      }
      const rawOrgs = orgsRes.value.data;

      const subs = subsRes.status === "fulfilled" ? subsRes.value : [];
      const pkgs = pkgsRes.status === "fulfilled" ? pkgsRes.value : [];

      const pkgMap = new Map<string, string>();
      pkgs.forEach((p) => {
        pkgMap.set(p.id, p.packageName);
      });

      // Tính số địa bàn trực thuộc và tổng số địa bàn
      let calculatedDistricts = 0;

      const districtCountMap = new Map<string, number>();

      await Promise.allSettled(
        rawOrgs.map(async (org) => {
          try {
            const facRes = await facilityApi.getByOrganization(org.id);

            if (facRes?.success && Array.isArray(facRes.data)) {
              const facilities = facRes.data;

              // Chỉ đếm cơ sở trực thuộc cấp gần nhất
              const directFacilities = facilities.filter(
                (facility) => facility.parentId === null,
              );

              districtCountMap.set(org.id, directFacilities.length);

              // Tổng số địa bàn bao gồm tất cả các cấp
              calculatedDistricts += facilities.length;
            } else {
              districtCountMap.set(org.id, 0);
            }
          } catch {
            districtCountMap.set(org.id, 0);
          }
        }),
      );

      setTotalDistricts(calculatedDistricts);

      // Ánh xạ dữ liệu tổ chức sang dạng hiển thị trên bảng
      const now = dayjs();
      const mappedList: OrganizationItem[] = rawOrgs.map((org, index) => {
        // Tìm subscription của tổ chức
        const orgSubs = subs
          .filter((sub) => sub.organizationId === org.id)
          .sort(
            (a, b) =>
              new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
          );

        const activeStatuses = new Set([
          "còn hạn",
          "hoạt động",
          "đang hoạt động",
          "active",
        ]);

        const activeOrgSub = orgSubs.find((sub) => {
          const status = (sub.status ?? "").trim().toLowerCase();
          const startDate = dayjs(sub.startDate);
          const endDate = dayjs(sub.endDate);

          return (
            activeStatuses.has(status) &&
            startDate.isValid() &&
            endDate.isValid() &&
            !startDate.isAfter(now) &&
            endDate.isAfter(now)
          );
        });
        const orgSub = activeOrgSub ?? orgSubs[0];

        let pkgName = "—";
        if (orgSub?.customPackageName) {
          pkgName = orgSub.customPackageName;
        } else if (orgSub?.packageId && pkgMap.has(orgSub.packageId)) {
          pkgName = pkgMap.get(orgSub.packageId)!;
        }

        const effDateStr = orgSub?.startDate
          ? dayjs(orgSub.startDate).format("DD/MM/YYYY")
          : org.effectiveDate
            ? dayjs(org.effectiveDate).format("DD/MM/YYYY")
            : "—";

        const expDateStr = orgSub?.endDate
          ? dayjs(orgSub.endDate).format("DD/MM/YYYY")
          : "—";

        let expDays: number | string = "—";
        let statusKey = "green";
        let statusText = "Còn hạn";

        const orgStatusLower = (org.status || "").toLowerCase();

        if (
          orgStatusLower.includes("hủy") ||
          orgStatusLower.includes("cancel")
        ) {
          statusKey = "darkRed";
          statusText = "Hủy bỏ tổ chức";
        } else if (orgSub?.endDate) {
          const expDayjs = dayjs(orgSub.endDate);
          const diffDays = expDayjs.diff(now, "day");
          expDays = diffDays;

          if (!expDayjs.isAfter(now)) {
            statusKey = "red";
            statusText = "Hết hạn";
          } else if (orgSub.startDate && dayjs(orgSub.startDate).isAfter(now)) {
            statusKey = "orange";
            statusText = "Chưa diễn ra";
          } else {
            statusKey = "green";
            statusText = "Còn hạn";
          }
        } else if (
          orgStatusLower.includes("hết hạn") ||
          orgStatusLower.includes("expired")
        ) {
          statusKey = "red";
          statusText = "Hết hạn";
        } else if (orgStatusLower.includes("chưa")) {
          statusKey = "orange";
          statusText = "Chưa diễn ra";
        }

        const dCount = districtCountMap.get(org.id) || 0;

        return {
          id: org.id,
          subscriptionId: orgSub?.id,
          autoRenew: statusKey === "darkRed" ? undefined : activeOrgSub?.autoRenew,
          stt: index + 1,
          code: org.organizationCode || "—",
          name: org.organizationName,
          districtCount: dCount,
          packageInfo: pkgName,
          effectiveDate: effDateStr,
          expiryDate: expDateStr,
          expiredDays: expDays,
          status: statusKey,
          statusLabel: statusText,
          taxCode: org.taxCode || "",
          representativeLastName: "",
          representativeFirstName: "",
          phone: "",
          birthday: "",
          username: "",
          email: "",
          timezone: "",
        };
      });

      setOrganizations(mappedList);
    } catch (err) {
      console.error("Lỗi khi tải danh sách tổ chức:", err);
      setOrganizations([]);
      setTotalDistricts(0);
      setSelectedRowKeys([]);
      setLoadError("Không thể tải danh sách tổ chức từ máy chủ.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchOrganizations();
  }, [fetchOrganizations]);

  // Đồng bộ tổ chức được chọn từ URL hoặc state
  useEffect(() => {
    if (loading) return;

    if (loadError || !targetId) {
      setSelectedOrg(null);
      return;
    }

    const found = organizations.find(
      (item) => item.id === targetId || item.code === targetId,
    );
    setSelectedOrg(found ?? null);
  }, [loading, loadError, targetId, organizations]);

  // Thiết lập Action Panel bên phải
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
        onClick: () => {
          if (creationBlocked) {
            message.warning(
              "Cần kiểm tra kết quả tạo tổ chức trước đó trước khi tiếp tục",
            );
            return;
          }

          setIsCreateModalOpen(true);
        },
      },
      {
        key: "trash",
        icon: <Trash2 />,
        tooltip: "Thùng rác",
        danger: true,
        onClick: () => {
          if (deletingOrg || cancellingOrg) return;

          if (selectedRowKeys.length === 0) {
            message.warning("Vui lòng chọn tổ chức cần xóa");
            return;
          }

          const selectedOrganizations = organizations.filter((item) =>
            selectedRowKeys.includes(item.id),
          );

          if (selectedOrganizations.length !== selectedRowKeys.length) {
            message.warning("Danh sách tổ chức đã thay đổi. Vui lòng chọn lại");
            return;
          }

          const invalidOrganizations = selectedOrganizations.filter(
            (item) => item.status !== "darkRed",
          );

          if (invalidOrganizations.length > 0) {
            message.warning("Chỉ được xóa tổ chức ở trạng thái Hủy bỏ tổ chức");
            return;
          }

          const organizationsWithFacilities = selectedOrganizations.filter(
            (item) => item.districtCount > 0,
          );

          if (organizationsWithFacilities.length > 0) {
            message.warning("Không thể xóa tổ chức đang có cơ sở trực thuộc");
            return;
          }

          setDeleteTargetOrgs(selectedOrganizations);
          setConfirmType("DELETE_ORG");
        },
      },
    ]);

    return () => setActions([]);
  }, [
    setActions,
    selectedOrg,
    organizations,
    selectedRowKeys,
    creationBlocked,
    deletingOrg,
    cancellingOrg,
  ]);
  const handleSelectOrg = (org: OrganizationItem) => {
    setSelectedOrg(org);
    setSearchParams({ action: "edit", id: org.id });
  };

  const handleBackFromDetail = () => {
    setSelectedOrg(null);
    setSearchParams({});
    navigate(SYSTEM_ROUTES.ORGANIZATIONS);
  };
  const handleOpenEditOrganization = async (org: OrganizationItem) => {
    if (loadingEditOrganization || savingOrganization) return;

    setLoadingEditOrganization(true);

    try {
      const users = await userApi.getAll({
        OrganizationId: org.id,
        Page: 1,
        PageSize: 100,
      });

      const administrators = users.items.filter(
        (user) =>
          user.organizationId === org.id &&
          user.roleCode === "ADMINISTRATOR" &&
          !user.facilityId,
      );

      const representative =
        users.totalPages <= 1 && administrators.length === 1
          ? administrators[0]
          : null;

      const nameParts = representative?.fullName?.trim().split(/\s+/) ?? [];
      let timezone = "";

      if (representative) {
        try {
          const setting = await systemSettingApi.getUserPersonalSetting(
            representative.id,
          );

          if (setting.userId === representative.id) {
            timezone = setting.timezone ?? "";
          }
        } catch {
          message.warning("Không thể tải múi giờ của tài khoản");
        }
      }

      setEditingOrg({
        ...org,
        representativeUserId: representative?.id,
        representativeLastName: nameParts.slice(0, -1).join(" "),
        representativeFirstName: nameParts[nameParts.length - 1] ?? "",
        phone: representative?.phoneNumber ?? "",
        username: representative?.username ?? "",
        email: representative?.email ?? "",
        timezone,
      });

      setIsEditModalOpen(true);
    } catch {
      message.error("Không thể tải thông tin tài khoản");
    } finally {
      setLoadingEditOrganization(false);
    }
  };

  // Lọc dữ liệu tổ chức
  const filteredOrganizations = useMemo(() => {
    const keyword = searchKeyword.trim().toLowerCase();

    return organizations.filter((item) => {
      const matchSearch =
        item.name.toLowerCase().includes(keyword) ||
        item.code.toLowerCase().includes(keyword);

      const matchStatus =
        statusFilter === "ALL" || item.status === statusFilter;

      const matchDateRange = (
        value: string,
        range: [Dayjs | null, Dayjs | null] | null,
      ): boolean => {
        if (!range || (!range[0] && !range[1])) {
          return true;
        }

        const itemDate = dayjs(value, "DD/MM/YYYY", true);

        if (!itemDate.isValid()) {
          return false;
        }

        const [startDate, endDate] = range;

        const matchStart = !startDate || !itemDate.isBefore(startDate, "day");

        const matchEnd = !endDate || !itemDate.isAfter(endDate, "day");

        return matchStart && matchEnd;
      };

      return (
        matchSearch &&
        matchStatus &&
        matchDateRange(item.effectiveDate, effectiveDateRange) &&
        matchDateRange(item.expiryDate, expiryDateRange)
      );
    });
  }, [
    organizations,
    searchKeyword,
    statusFilter,
    effectiveDateRange,
    expiryDateRange,
  ]);

  // Thêm tổ chức mới qua Backend API
  const handleCreateOrganization = async (
    payload: Record<string, any>,
  ): Promise<boolean> => {
    if (savingOrganization || creationBlocked) return false;

    if (payload.packageType !== "available") {
      message.warning("Hiện chỉ hỗ trợ tạo tổ chức với gói cước có sẵn.");
      return false;
    }

    const code = String(payload.code ?? "").trim();
    const name = String(payload.name ?? "").trim();
    const username = String(payload.username ?? "").trim();
    const timezone = String(payload.timezone ?? "").trim();
    const fullName = [
      String(payload.lastName ?? "").trim(),
      String(payload.firstName ?? "").trim(),
    ]
      .filter(Boolean)
      .join(" ");

    const startDate = dayjs(payload.effectiveDate, "DD/MM/YYYY", true);

    const duration = Number(payload.duration);
    const capacity = Number(payload.capacity);
    const price = Number(payload.price);

    if (!code || !name || !username || !fullName) {
      message.error("Vui lòng nhập đầy đủ thông tin");
      return false;
    }

    if (!startDate.isValid() || startDate.isBefore(dayjs(), "day")) {
      message.error("Ngày hiệu lực không hợp lệ");
      return false;
    }

    if (
      !Number.isInteger(duration) ||
      duration <= 0 ||
      duration > 120 ||
      !Number.isInteger(capacity) ||
      capacity <= 0 ||
      capacity > 2147483647 ||
      !String(payload.price ?? "").trim() ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      message.error("Thông tin gói cước không hợp lệ");
      return false;
    }

    const endDate = startDate.add(duration, "month");

    setSavingOrganization(true);

    let organizationId: string | null = null;
    let creationStarted = false;
    let currentStep = "Kiểm tra dữ liệu";

    try {
      const email = String(payload.email ?? "").trim();

      const [roles, packages, existingOrganizations, existingUsers] =
        await Promise.all([
          rolesApi.getRoles(),
          subscriptionApi.getPackages(),
          organizationApi.getAll(),
          userApi.getAll({
            Search: username,
            Page: 1,
            PageSize: 100,
          }),
        ]);

      if (
        !existingOrganizations.success ||
        !Array.isArray(existingOrganizations.data)
      ) {
        message.error("Không thể kiểm tra danh sách tổ chức");
        return false;
      }

      const duplicateOrganization = existingOrganizations.data.some(
        (item) =>
          item.organizationCode.trim().toLowerCase() === code.toLowerCase(),
      );

      if (duplicateOrganization) {
        message.error("Mã định danh tổ chức đã tồn tại");
        return false;
      }

      const duplicateUsername = existingUsers.items.some(
        (item) => item.username.trim().toLowerCase() === username.toLowerCase(),
      );

      if (duplicateUsername) {
        message.error("Tên đăng nhập đã tồn tại");
        return false;
      }

      if (email) {
        const emailUsers = await userApi.getAll({
          Search: email,
          Page: 1,
          PageSize: 100,
        });

        const duplicateEmail = emailUsers.items.some(
          (item) => item.email?.trim().toLowerCase() === email.toLowerCase(),
        );

        if (duplicateEmail) {
          message.error("Email đã được sử dụng");
          return false;
        }
      }

      const adminRole = roles.find(
        (role) =>
          role.roleCode === "ADMINISTRATOR" && role.organizationId === null,
      );

      if (!adminRole) {
        message.error("Không tìm thấy vai trò quản trị viên");
        return false;
      }

      const subscriptionRequest: Omit<
        CreateSubscriptionRequest,
        "organizationId"
      > = {
        // startDate: startDate.format("YYYY-MM-DDTHH:mm:ssZ"),
        startDate: startDate.toISOString(),
        // endDate: endDate.format("YYYY-MM-DDTHH:mm:ssZ"),
        endDate: endDate.toISOString(),
        status: startDate.isAfter(dayjs()) ? "Chưa diễn ra" : "Đang hoạt động",
        autoRenew: Boolean(payload.autoRenew),
        actualPrice: price,
      };

      if (payload.packageType === "available") {
        const selectedPackage = packages.find(
          (item) => item.id === payload.packageId,
        );

        if (
          !selectedPackage ||
          !selectedPackage.isActive ||
          selectedPackage.isCustom
        ) {
          message.error("Gói cước không còn khả dụng");
          return false;
        }

        const registrationStart = selectedPackage.registrationStartsAt
          ? dayjs(selectedPackage.registrationStartsAt)
          : null;

        const registrationEnd = selectedPackage.registrationEndsAt
          ? dayjs(selectedPackage.registrationEndsAt)
          : null;
        if (
          !registrationStart ||
          !registrationEnd ||
          !registrationStart.isValid() ||
          !registrationEnd.isValid() ||
          startDate.isBefore(registrationStart) ||
          startDate.isAfter(registrationEnd)
        ) {
          message.error(
            "Ngày hiệu lực nằm ngoài thời gian đăng ký gói cước hoặc không xác định được thời gian đăng ký",
          );
          return false;
        }

        if (
          capacity !== selectedPackage.maxStorageGB ||
          duration !== selectedPackage.durationMonths ||
          price !==
            selectedPackage.pricePerMonth * selectedPackage.durationMonths
        ) {
          message.error(
            "Thông tin gói cước đã thay đổi. Vui lòng chọn lại gói",
          );
          return false;
        }

        subscriptionRequest.packageId = selectedPackage.id;
      } else if (payload.packageType === "other") {
        const customPackageName = String(
          payload.customPackageName ?? "",
        ).trim();

        if (!customPackageName || customPackageName.length > 255) {
          message.error("Tên gói cước không hợp lệ");
          return false;
        }

        if (packages.length === 0) {
          message.error("Không xác minh được danh sách gói cước");
          return false;
        }

        const existingPackage = packages.find(
          (item) =>
            !item.isCustom &&
            item.maxStorageGB === capacity &&
            item.durationMonths === duration,
        );

        if (existingPackage) {
          message.error(
            "Dung lượng và thời hạn đã có gói sẵn. Vui lòng chọn gói có sẵn",
          );
          return false;
        }

        subscriptionRequest.packageId = null;
        subscriptionRequest.customPackageName = customPackageName;
        subscriptionRequest.customStorageGB = capacity;
        subscriptionRequest.customDurationMonths = duration;
        subscriptionRequest.customPrice = price;
      } else {
        message.error("Loại gói cước không hợp lệ");
        return false;
      }
      const timezones = await systemSettingApi.getTimezones();

      if (!timezones.some((item) => item.id === timezone)) {
        message.error("Múi giờ không hợp lệ");
        return false;
      }

      currentStep = "Tạo tổ chức";
      creationStarted = true;

      const organizationResult = await organizationApi.create({
        organizationCode: code,
        organizationName: name,
        taxCode: "",
        address: "",
        effectiveDate: `${startDate.format("YYYY-MM-DD")}T00:00:00.000Z`,
      });

      if (!organizationResult.success || !organizationResult.data?.id) {
        throw new Error(organizationResult.message || "Không thể tạo tổ chức");
      }

      organizationId = organizationResult.data.id;

      currentStep = "Tạo tài khoản quản trị";

      const createdUser = await userApi.create({
        username,
        password: payload.password,
        fullName,
        email: String(payload.email ?? "").trim(),
        phoneNumber: String(payload.phone ?? "").trim(),
        organizationId,
        facilityId: null,
        roleId: adminRole.id,
        isActive: true,
      });

      currentStep = "Đăng ký gói cước";

      await subscriptionApi.createSubscription({
        ...subscriptionRequest,
        organizationId,
      });
      currentStep = "Cập nhật múi giờ tài khoản";

      const currentSetting = await systemSettingApi.getUserPersonalSetting(
        createdUser.id,
      );

      if (currentSetting.userId !== createdUser.id) {
        throw new Error("Cấu hình tài khoản không hợp lệ");
      }

      if (currentSetting.timezone !== timezone) {
        await systemSettingApi.updateUserPersonalSetting({
          userId: createdUser.id,
          timezone,
          broadcastViewMode: currentSetting.broadcastViewMode,
        });
      }

      message.success("Tạo tổ chức, tài khoản và đăng ký gói cước thành công");

      await fetchOrganizations();

      return true;
    } catch (error: any) {
      const errorMessage =
        error?.response?.data?.message || "Không thể tạo tổ chức";

      const isValidationError =
        !organizationId &&
        currentStep === "Tạo tổ chức" &&
        error?.response?.status === 400 &&
        error?.response?.data?.success === false;

      if (creationStarted && !isValidationError) {
        setCreationBlocked(true);

        message.error(
          organizationId
            ? `Lỗi tại bước ${currentStep}. Vui lòng kiểm tra lại.`
            : "Chưa xác định được kết quả tạo tổ chức",
        );

        await fetchOrganizations();
      } else {
        message.error(errorMessage);
      }

      return false;
    } finally {
      setSavingOrganization(false);
    }
  };

  // Cập nhật tổ chức qua Backend API
  const handleEditOrganization = async (
    payload: Record<string, any>,
  ): Promise<boolean> => {
    if (!editingOrg || savingOrganization) return false;

    const name = String(payload.name ?? "").trim();
    const lastName = String(payload.lastName ?? "").trim();
    const firstName = String(payload.firstName ?? "").trim();
    const phone = String(payload.phone ?? "").trim();
    const email = String(payload.email ?? "").trim();
    const timezone = String(payload.timezone ?? "").trim();
    const fullName = `${lastName} ${firstName}`.trim();

    if (!name) {
      message.warning("Vui lòng nhập tên tổ chức");
      return false;
    }

    const userChanged =
      lastName !== (editingOrg.representativeLastName ?? "") ||
      firstName !== (editingOrg.representativeFirstName ?? "") ||
      phone !== (editingOrg.phone ?? "") ||
      email !== (editingOrg.email ?? "");

    const organizationChanged = name !== editingOrg.name;

    const timezoneChanged = timezone !== (editingOrg.timezone ?? "");
    const autoRenewChanged =
      typeof editingOrg.autoRenew === "boolean" &&
      typeof payload.autoRenew === "boolean" &&
      payload.autoRenew !== editingOrg.autoRenew;

    if (
      !organizationChanged &&
      !userChanged &&
      !timezoneChanged &&
      !autoRenewChanged
    ) {
      return true;
    }

    if (autoRenewChanged && !editingOrg.subscriptionId) {
      message.warning("Không xác định được thuê bao của tổ chức");
      return false;
    }

    if ((userChanged || timezoneChanged) && !editingOrg.representativeUserId) {
      message.warning("Không xác định được tài khoản quản trị");
      return false;
    }

    setSavingOrganization(true);
    let userUpdated = false;
    let timezoneUpdated = false;
    let organizationUpdated = false;
    let subscriptionUpdated = false;
    let updateStarted = false;

    try {
      const currentRes = await organizationApi.getById(editingOrg.id);

      if (!currentRes.success || !currentRes.data) {
        message.error("Không thể lấy thông tin tổ chức");
        return false;
      }

      const currentOrg = currentRes.data;
      const currentSubscription =
        autoRenewChanged && editingOrg.subscriptionId
          ? await subscriptionApi.getSubscriptionById(editingOrg.subscriptionId)
          : null;

      if (autoRenewChanged) {
        if (
          !currentSubscription ||
          currentSubscription.id !== editingOrg.subscriptionId ||
          currentSubscription.organizationId !== editingOrg.id ||
          typeof currentSubscription.autoRenew !== "boolean"
        ) {
          message.error("Thông tin thuê bao không hợp lệ");
          return false;
        }

        if (currentSubscription.autoRenew !== editingOrg.autoRenew) {
          message.warning(
            "Trạng thái gia hạn đã thay đổi. Vui lòng mở lại thông tin tổ chức.",
          );

          await fetchOrganizations();
          setIsEditModalOpen(false);
          setEditingOrg(null);

          return false;
        }
      }

      if (!currentOrg.status) {
        message.error("Không xác định được trạng thái tổ chức");
        return false;
      }

      if ((userChanged || timezoneChanged) && editingOrg.representativeUserId) {
        const currentUser = await userApi.getById(
          editingOrg.representativeUserId,
        );

        if (
          currentUser.organizationId !== editingOrg.id ||
          currentUser.roleCode !== "ADMINISTRATOR" ||
          currentUser.facilityId ||
          !currentUser.roleId
        ) {
          message.error("Tài khoản quản trị không hợp lệ");
          return false;
        }

        const users = await userApi.getAll({
          OrganizationId: editingOrg.id,
          Page: 1,
          PageSize: 100,
        });

        const administrators = users.items.filter(
          (user) =>
            user.organizationId === editingOrg.id &&
            user.roleCode === "ADMINISTRATOR" &&
            !user.facilityId,
        );

        if (
          users.totalPages > 1 ||
          administrators.length !== 1 ||
          administrators[0].id !== currentUser.id
        ) {
          message.error("Không xác định được tài khoản quản trị duy nhất");
          return false;
        }

        if (userChanged && (!lastName || !firstName || !phone || !email)) {
          message.warning("Vui lòng nhập đầy đủ thông tin tài khoản");
          return false;
        }

        const currentSetting = timezoneChanged
          ? await systemSettingApi.getUserPersonalSetting(currentUser.id)
          : null;

        if (timezoneChanged) {
          const timezones = await systemSettingApi.getTimezones();

          if (!timezones.some((item) => item.id === timezone)) {
            message.error("Múi giờ không hợp lệ");
            return false;
          }

          if (!currentSetting || currentSetting.userId !== currentUser.id) {
            message.error("Cấu hình tài khoản không hợp lệ");
            return false;
          }
        }

        if (userChanged) {
          updateStarted = true;

          await userApi.update(currentUser.id, {
            fullName,
            email,
            phoneNumber: phone,
            organizationId: editingOrg.id,
            facilityId: currentUser.facilityId ?? null,
            roleId: currentUser.roleId,
            isActive: currentUser.isActive,
          });

          userUpdated = true;
        }

        if (timezoneChanged && currentSetting) {
          updateStarted = true;

          await systemSettingApi.updateUserPersonalSetting({
            userId: currentUser.id,
            timezone,
            broadcastViewMode: currentSetting.broadcastViewMode,
          });

          timezoneUpdated = true;
        }
      }

      if (organizationChanged) {
        updateStarted = true;

        const res = await organizationApi.update(editingOrg.id, {
          organizationName: name,
          taxCode: currentOrg.taxCode ?? "",
          address: currentOrg.address ?? "",
          status: currentOrg.status,
        });

        if (!res.success) {
          throw new Error(res.message || "Không thể cập nhật tổ chức");
        }

        organizationUpdated = true;
      }

      if (autoRenewChanged && currentSubscription) {
        updateStarted = true;

        const updatedSubscription = await subscriptionApi.updateSubscription(
          currentSubscription.id,
          {
            packageId: currentSubscription.packageId ?? null,
            startDate: currentSubscription.startDate,
            endDate: currentSubscription.endDate,
            status: currentSubscription.status,
            autoRenew: payload.autoRenew,
            customStorageGB: currentSubscription.customStorageGB ?? null,
            customMaxDevices: currentSubscription.customMaxDevices ?? null,
            customDurationMonths:
              currentSubscription.customDurationMonths ?? null,
            customPrice: currentSubscription.customPrice ?? null,
            customPackageName: currentSubscription.customPackageName ?? null,
            actualPrice: currentSubscription.actualPrice,
            notes: currentSubscription.notes ?? null,
          },
        );

        subscriptionUpdated = true;

        if (
          updatedSubscription.id !== currentSubscription.id ||
          updatedSubscription.autoRenew !== payload.autoRenew
        ) {
          throw new Error("Chưa xác nhận được trạng thái gia hạn tự động");
        }
      }
      message.success("Cập nhật thông tin thành công");

      await fetchOrganizations();

      return true;
    } catch (error: any) {
      if (
        userUpdated ||
        timezoneUpdated ||
        organizationUpdated ||
        subscriptionUpdated
      ) {
        message.warning(
          "Một phần thông tin đã được cập nhật. Vui lòng kiểm tra lại dữ liệu.",
        );

        await fetchOrganizations();

        setIsEditModalOpen(false);
        setEditingOrg(null);
      } else if (updateStarted && !error?.response) {
        message.warning(
          "Chưa xác định được kết quả cập nhật. Vui lòng kiểm tra lại dữ liệu.",
        );

        await fetchOrganizations();

        setIsEditModalOpen(false);
        setEditingOrg(null);
      } else {
        message.error(
          error?.response?.data?.message ||
            error?.message ||
            "Không thể cập nhật thông tin",
        );
      }

      return false;
    } finally {
      setSavingOrganization(false);
    }
  };

  const handleConfirmAction = async () => {
    if (confirmType === "RENEW_PACKAGE") {
      if (creatingRenewalInvoice || !targetOrg || !renewalInfo) return;
      const organizationId = targetOrg.id;
      const packageId = renewalInfo.subscription.packageId;
      if (!packageId) return;
      setCreatingRenewalInvoice(true);

      try {
        const [currentOrg, subscriptions, existingInvoices] = await Promise.all([
          organizationApi.getById(organizationId),
          subscriptionApi.getSubscriptionsStrict(),
          invoiceApi.getAll({ organizationId }),
        ]);
        if (!currentOrg.success || currentOrg.data?.id !== organizationId || !currentOrg.data.status ||
            /hủy|cancel/i.test(currentOrg.data.status)) {
          throw new Error("Tổ chức không còn đủ điều kiện gia hạn.");
        }

        const openInvoice = existingInvoices.find((invoice) =>
          invoice.organizationId === organizationId &&
          (invoice.status === "Chờ thanh toán" || invoice.status === "Đang xử lý"));
        if (openInvoice) {
          setConfirmType(null);
          setTargetOrg(null);
          setRenewalInfo(null);
          setInvoiceTarget({ id: openInvoice.id, organizationId, allowConfirm: true });
          message.info("Tổ chức đã có hóa đơn chưa hoàn tất. Không tạo thêm hóa đơn.");
          return;
        }

        const sameId = (a?: string | null, b?: string | null) =>
          Boolean(a && b && a.toLowerCase() === b.toLowerCase());
        const orgSubscriptions = subscriptions.filter((item) => sameId(item.organizationId, organizationId));
        const current = orgSubscriptions
          .filter((item) => item.status === "Đang hoạt động" || item.status === "Hết hạn")
          .sort((a, b) =>
            Number(b.status === "Đang hoạt động") - Number(a.status === "Đang hoạt động") ||
            Date.parse(b.endDate) - Date.parse(a.endDate))[0];
        if (!current) {
          const selected = orgSubscriptions.find((item) => sameId(item.id, renewalInfo.subscription.id));
          throw new Error(selected
            ? `Thuê bao đang có trạng thái “${selected.status}”. API gia hạn chỉ hỗ trợ “Đang hoạt động” hoặc “Hết hạn”.`
            : "Không tìm thấy thuê bao của tổ chức trong danh sách mới nhất.");
        }
        if (!sameId(current.id, renewalInfo.subscription.id)) {
          throw new Error("Thuê bao hiện hành khác với thuê bao trong hộp thoại. Hãy tải lại danh sách tổ chức.");
        }
        if (!sameId(current.packageId, packageId)) {
          throw new Error("Gói cước của thuê bao đã thay đổi. Hãy mở lại hộp thoại gia hạn.");
        }
        const currentEnd = Date.parse(current.endDate);
        const displayedEnd = Date.parse(renewalInfo.subscription.endDate);
        if (!Number.isFinite(currentEnd) || !Number.isFinite(displayedEnd)) {
          throw new Error("API trả ngày hết hạn không hợp lệ. Chưa tạo hóa đơn.");
        }
        if (currentEnd !== displayedEnd) {
          throw new Error("Ngày hết hạn của thuê bao đã thay đổi. Hãy mở lại hộp thoại gia hạn.");
        }

        const invoice = await invoiceApi.checkout({
          organizationId,
          packageId,
          transactionType: "Gia hạn",
          paymentMethod: "Chuyển khoản ngân hàng",
        });
        setConfirmType(null);
        setTargetOrg(null);
        setRenewalInfo(null);
        setInvoiceReloadKey((value) => value + 1);
        if (invoice.organizationId !== organizationId || !invoice.id) {
          message.warning("Chưa xác nhận được hóa đơn vừa tạo. Hãy kiểm tra Lịch sử giao dịch trước khi thử lại.");
          return;
        }
        const matchesRenewal = invoice.transactionType === "Gia hạn" && invoice.subscriptionId === current.id;
        setInvoiceTarget({ id: invoice.id, organizationId, allowConfirm: matchesRenewal });
        if (matchesRenewal) {
          message.success("Đã tạo hóa đơn gia hạn. Gói cước chưa được gia hạn cho đến khi thanh toán được xác nhận.");
        } else {
          message.warning("Hóa đơn trả về khác yêu cầu gia hạn. Vui lòng kiểm tra trước khi thanh toán.");
        }
      } catch (cause) {
        message.error(getInvoiceError(cause, "Chưa xác nhận được hóa đơn. Hãy kiểm tra lịch sử trước khi thử lại."));
      } finally {
        setCreatingRenewalInvoice(false);
      }
      return;
    }

    if (confirmType === "DELETE_ORG") {
      if (deletingOrg || deleteTargetOrgs.length === 0) {
        return;
      }

      setDeletingOrg(true);

      const deletedIds: string[] = [];
      const failedOrganizations: string[] = [];

      try {
        // Kiểm tra lại trạng thái thực tế trước khi xóa
        for (const org of deleteTargetOrgs) {
          const currentResult = await organizationApi.getById(org.id);

          if (!currentResult.success || !currentResult.data) {
            throw new Error(`Không tìm thấy tổ chức ${org.name}`);
          }

          if (currentResult.data.status !== "Hủy bỏ") {
            throw new Error(`Tổ chức ${org.name} chưa ở trạng thái Hủy bỏ`);
          }

          const facilitiesResult = await facilityApi.getByOrganization(org.id);

          if (
            !facilitiesResult.success ||
            !Array.isArray(facilitiesResult.data)
          ) {
            throw new Error(
              `Không thể kiểm tra cơ sở trực thuộc của ${org.name}`,
            );
          }

          if (facilitiesResult.data.length > 0) {
            throw new Error(`Tổ chức ${org.name} đang có cơ sở trực thuộc`);
          }
        }

        // Backend chỉ hỗ trợ xóa từng tổ chức theo ID
        for (const org of deleteTargetOrgs) {
          try {
            const res = await organizationApi.delete(org.id);

            if (res?.success && res.data === true) {
              deletedIds.push(org.id);
            } else {
              failedOrganizations.push(
                `${org.name}: ${res?.message || "Không thể xóa"}`,
              );
            }
          } catch (error: any) {
            failedOrganizations.push(
              `${org.name}: ${
                error?.response?.data?.message ||
                error?.message ||
                "Không thể xóa"
              }`,
            );
          }
        }

        if (deletedIds.length > 0) {
          setSelectedRowKeys((prev) =>
            prev.filter((key) => !deletedIds.includes(String(key))),
          );
        }

        if (failedOrganizations.length === 0) {
          message.success(
            deletedIds.length === 1
              ? "Xóa tổ chức thành công"
              : `Xóa thành công ${deletedIds.length} tổ chức`,
          );
        } else {
          message.warning(
            `Đã xóa ${deletedIds.length}/${deleteTargetOrgs.length} tổ chức`,
          );

          failedOrganizations.forEach((errorMessage) => {
            message.error(errorMessage);
          });
        }

        setConfirmType(null);
        setTargetOrg(null);
        setDeleteTargetOrgs([]);
      } catch (error: any) {
        message.error(
          error?.response?.data?.message ||
            error?.message ||
            "Không thể xóa tổ chức",
        );

        setConfirmType(null);
        setDeleteTargetOrgs([]);
      } finally {
        await fetchOrganizations();
        setDeletingOrg(false);
      }

      return;
    } else if (confirmType === "CANCEL_ORG" && targetOrg) {
      if (cancellingOrg) return;

      setCancellingOrg(true);

      try {
        const currentResult = await organizationApi.getById(targetOrg.id);

        const currentOrg = currentResult.data;

        if (!currentResult.success || !currentOrg) {
          throw new Error("Không tìm thấy thông tin tổ chức");
        }

        const currentStatus = (currentOrg.status || "").trim().toLowerCase();

        if (currentStatus.includes("hủy") || currentStatus.includes("cancel")) {
          message.warning("Tổ chức đã bị hủy bỏ");

          setConfirmType(null);
          setTargetOrg(null);
          setCancelOrgCapacity(null);

          await fetchOrganizations();
          return;
        }

        if (targetOrg.status === "red") {
          message.warning("Tổ chức đã hết hạn");
          return;
        }

        const res = await organizationApi.update(targetOrg.id, {
          organizationName: currentOrg.organizationName,
          taxCode: currentOrg.taxCode ?? "",
          address: currentOrg.address ?? "",
          status: "Hủy bỏ",
        });

        if (!res?.success) {
          throw new Error(res?.message || "Không thể hủy bỏ tổ chức");
        }

        if (res.data?.id === targetOrg.id && res.data.status === "Hủy bỏ") {
          message.success("Đã cập nhật trạng thái hủy bỏ tổ chức");
        } else {
          message.warning("Chưa xác nhận được trạng thái. Hãy kiểm tra lại danh sách.");
        }

        setConfirmType(null);
        setTargetOrg(null);
        setCancelOrgCapacity(null);

        await fetchOrganizations();
      } catch (error: any) {
        message.error(
          error?.response?.data?.message ||
            error?.message ||
            "Không thể hủy bỏ tổ chức",
        );
      } finally {
        setCancellingOrg(false);
      }

      return;
    }

    setConfirmType(null);
    setTargetOrg(null);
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
      render: (_: unknown, record: OrganizationItem) => {
        const isCancelled = record.status === "darkRed";
        const isExpired = record.status === "red";

        const actions = [
          {
            key: "edit",
            icon: <SquarePen />,
            tooltip: "Chỉnh sửa",
            visible: !isCancelled,
            onClick: () => {
              void handleOpenEditOrganization(record);
            },
          },
          {
            key: "renew",
            icon: <FilePlus />,
            tooltip: "Gia hạn gói cước",
            visible: !isCancelled,
            onClick: () => {
              void handleOpenRenewModal(record);
            },
          },
          {
            key: "cancel",
            icon: <X />,
            tooltip: "Hủy bỏ tổ chức",
            visible: !isCancelled && !isExpired,
            onClick: () => {
              void handleOpenCancelOrgModal(record);
            },
          },
          {
            key: "list",
            icon: <Menu />,
            tooltip: "Danh sách địa bàn",
            visible: !isCancelled && !isExpired,
            onClick: () => handleSelectOrg(record),
          },
          {
            key: "info",
            icon: <Info />,
            tooltip: "Thông tin chi tiết",
            visible: true,
            onClick: () => handleSelectOrg(record),
          },
        ];

        return (
          <div className="org-table-actions-fixed">
            {actions.map(({ visible, ...action }) => (
              <div key={action.key} className="org-table-action-slot">
                {visible && <AppTableActions actions={[action]} />}
              </div>
            ))}
          </div>
        );
      },
    },
  ];

  const getConfirmConfig = () => {
    switch (confirmType) {
      case "DELETE_ORG":
        return {
          title: "Xác nhận xóa tổ chức",
          description:
            deleteTargetOrgs.length > 1
              ? "Các tổ chức đã chọn sẽ bị xóa và không thể khôi phục."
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
              Gói cước{" "}
              {cancelOrgCapacity !== null ? `${cancelOrgCapacity}GB` : "—"} đang
              được đăng ký. Trạng thái của tổ chức sẽ chuyển sang Hủy bỏ.
            </>
          ),
          type: "delete" as const,
          icon: <X size={42} />,
          confirmText: "Đồng ý",
        };

      case "RENEW_PACKAGE":
        return {
          title: "Xác nhận gia hạn gói cước",
          description: renewalInfo ? (
            <>
              Gói cước{" "}
              <strong>
                {renewalInfo.capacity}GB /
                {renewalInfo.durationMonths % 12 === 0
                  ? `${renewalInfo.durationMonths / 12} năm`
                  : `${renewalInfo.durationMonths} tháng`}
              </strong>{" "}
              dự kiến được gia hạn từ{" "}
              <strong>{renewalInfo.startDate.format("DD/MM/YYYY")}</strong> đến{" "}
              <strong>{renewalInfo.endDate.format("DD/MM/YYYY")}</strong> với
              giá tiền là{" "}
              <strong>{renewalInfo.price.toLocaleString("vi-VN")} VND</strong>.
              <p>Tạo hóa đơn trước. Chỉ gia hạn sau khi xác nhận đã nhận tiền.</p>
            </>
          ) : (
            "Không xác định được thông tin gia hạn."
          ),
          type: "restart" as const,
          icon: <FilePlus size={42} />,
          confirmText: "Tạo hóa đơn",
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
          {!loading && !loadError && isEditAction && (
            <Alert
              type="warning"
              showIcon
              message="Không tìm thấy tổ chức theo đường dẫn này."
              action={<Button size="small" onClick={handleBackFromDetail}>Về danh sách</Button>}
              style={{ marginBottom: 16 }}
            />
          )}
          {/* 2 Thẻ thống kê tổng quan */}
          <div className="org-summary-cards">
            <div className="org-stat-card org-stat-card--pink">
              <div className="org-stat-card__value">{loadError ? "--" : organizations.length}</div>
              <div className="org-stat-card__label">Tổng số tổ chức</div>
            </div>

            <div className="org-stat-card org-stat-card--blue">
              <div className="org-stat-card__value">{loadError ? "--" : totalDistricts}</div>
              <div className="org-stat-card__label">Tổng số địa bàn</div>
            </div>
          </div>

          {/* Bộ lọc */}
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
                  startPlaceholder="02/02/2000"
                  endPlaceholder="00/00/0000"
                  value={effectiveDateRange}
                  onChange={(val) => setEffectiveDateRange(val)}
                />
              </AppFilterField>

              <AppFilterField width="100%" className="org-filter-expiry">
                <label className="org-filter-label">Thời gian hết hạn</label>

                <AppDateRangePicker
                  width="100%"
                  startPlaceholder="02/02/2000"
                  endPlaceholder="00/00/0000"
                  value={expiryDateRange}
                  onChange={(val) => setExpiryDateRange(val)}
                />
              </AppFilterField>

              <AppFilterField width="100%" className="org-filter-search">
                <label className="org-filter-label">Từ khóa</label>

                <AppSearch
                  width="100%"
                  placeholder="Mã định danh/ tên tổ chức..."
                  value={searchKeyword}
                  onChange={(value) => setSearchKeyword(value)}
                />
              </AppFilterField>
            </AppFilter>
          </div>

          {/* Bảng danh sách tổ chức */}
          <div className="org-table-section">
            <h3 className="org-table-title">Danh sách tổ chức</h3>
            <div className="org-table-wrapper">
              {loading ? (
                <div style={{ textAlign: "center", padding: "40px" }}>
                  <Spin tip="Đang tải dữ liệu tổ chức..." />
                </div>
              ) : loadError ? (
                <Alert
                  type="error"
                  showIcon
                  message={loadError}
                  action={<Button size="small" onClick={() => void fetchOrganizations()}>Thử lại</Button>}
                />
              ) : (
                <AppTable
                  className="org-table"
                  columns={orgColumns}
                  dataSource={filteredOrganizations}
                  rowKey="id"
                  scroll={{ x: "max-content" }}
                  selectable
                  rowSelection={{
                    selectedRowKeys,
                    onChange: (keys) => setSelectedRowKeys([...keys]),
                  }}
                  pagination={{
                    pageSize: 10,
                    showSizeChanger: true,
                    pageSizeOptions: ["7", "10", "20", "50"],
                  }}
                />
              )}
            </div>
          </div>
        </div>
      ) : (
        <OrganizationDetailPage
          key={selectedOrg.id}
          org={selectedOrg}
          invoiceReloadKey={invoiceReloadKey}
          onOpenInvoice={(invoice) => setInvoiceTarget({
            id: invoice.id,
            organizationId: selectedOrg.id,
            allowConfirm: selectedOrg.status !== "darkRed",
          })}
          onBack={handleBackFromDetail}
          onEdit={() => {
            void handleOpenEditOrganization(selectedOrg);
          }}
          onChangePackage={() => {
            if (selectedOrg) {
              handleOpenPackageModal(selectedOrg);
            }
          }}
        />
      )}

      {/* Modal tạo tổ chức */}
      <OrganizationForm
        open={isCreateModalOpen}
        mode="create"
        loading={savingOrganization}
        onClose={() => {
          if (!savingOrganization) {
            setIsCreateModalOpen(false);
          }
        }}
        onSubmit={async (payload) => {
          if (creationBlocked) {
            message.warning(
              "Cần kiểm tra kết quả tạo tổ chức trước đó trước khi thực hiện lại",
            );
            return;
          }

          const success = await handleCreateOrganization(payload);
          if (success) {
            setIsCreateModalOpen(false);
          }
        }}
      />

      <OrganizationForm
        open={isEditModalOpen}
        mode="edit"
        loading={savingOrganization}
        initialData={editingOrg}
        onClose={() => {
          if (!savingOrganization) {
            setIsEditModalOpen(false);
            setEditingOrg(null);
          }
        }}
        onSubmit={async (data) => {
          const success = await handleEditOrganization(data);

          if (success) {
            setIsEditModalOpen(false);
            setEditingOrg(null);
          }
        }}
      />

      {/* Modal gói cước */}
      <OrganizationPackage
        open={isPackageModalOpen}
        organizationId={packageOrg?.id ?? null}
        subscriptionId={packageOrg?.subscriptionId ?? null}
        onClose={() => {
          setIsPackageModalOpen(false);
          setPackageOrg(null);
        }}
        onChanged={async () => {
          await fetchOrganizations();
        }}
      />

      {/* Modal xác nhận thao tác */}
      {invoiceTarget && (
        <OrganizationInvoiceModal
          key={invoiceTarget.id}
          invoiceId={invoiceTarget.id}
          organizationId={invoiceTarget.organizationId}
          allowConfirm={invoiceTarget.allowConfirm}
          onClose={() => setInvoiceTarget(null)}
          onUpdated={async () => {
            setInvoiceReloadKey((value) => value + 1);
            await fetchOrganizations();
          }}
        />
      )}
      {confirmType && (
        <AppConfirmModal
          open={confirmType !== null}
          type={confirmCfg.type}
          icon={confirmCfg.icon}
          title={confirmCfg.title}
          description={confirmCfg.description}
          confirmText={confirmCfg.confirmText}
          cancelText="Hủy"
          confirmLoading={cancellingOrg || deletingOrg || creatingRenewalInvoice}
          onConfirm={handleConfirmAction}
          onCancel={() => {
            if (cancellingOrg || deletingOrg || creatingRenewalInvoice) return;

            setConfirmType(null);
            setTargetOrg(null);
            setRenewalInfo(null);
            setCancelOrgCapacity(null);
            setDeleteTargetOrgs([]);
          }}
        />
      )}
    </div>
  );
};

export default OrganizationsPage;
