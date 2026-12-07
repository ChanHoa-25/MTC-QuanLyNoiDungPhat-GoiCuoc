import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Form, message } from "antd";

import AppForm from "../../../../components/common/AppForm";
import AppInput from "../../../../components/common/AppInput";
import AppSelect from "../../../../components/common/AppSelect";
import AppTextArea from "../../../../components/common/AppTextArea";
import AppButton from "../../../../components/common/AppButton";

import { ROUTES } from "../../../../constants/route.constants";
import { useDevices } from "../../../../contexts/DeviceContext";
import { useFacility } from "../../../../contexts/FacilityContext";

import deviceVendorApi from "../../../../api/deviceVendorApi";
import type { DeviceVendor } from "../../../../types/deviceVendor.types";

import {
  findFacilityById,
  flattenFacilities,
} from "../../../facilities/utils/facility.utils";

import type { Device, DeviceStatus } from "../../types/device.types";

import "./DeviceForm.css";

interface DeviceFormProps {
  mode: "create" | "edit";
}

interface DeviceFormValues {
  name: string;
  code: string;
  facilityId: string;
  simSerial?: string;
  simPhone?: string;
  supplier: string;
  status: DeviceStatus;
  description?: string;
}

const statusOptions = [
  { label: "Đang hoạt động", value: "active" },
  { label: "Ngưng hoạt động", value: "inactive" },
];

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Không thể lưu thiết bị.";
}

function DeviceForm({ mode }: DeviceFormProps) {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [form] = Form.useForm<DeviceFormValues>();

  const isEdit = mode === "edit";

  const {
    devices,
    loading: devicesLoading,
    error: devicesError,
    getDeviceById,
    addDevice,
    updateDevice,
  } = useDevices();

  const {
    organizationId,
    facilities,
    loading: facilitiesLoading,
    error: facilitiesError,
  } = useFacility();

  const [vendors, setVendors] = useState<DeviceVendor[]>([]);
  const [vendorsLoading, setVendorsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [vendorError, setVendorError] = useState<string | null>(null);

  const device = isEdit && id ? getDeviceById(id) : undefined;

  const facilityOptions = useMemo(
    () =>
      flattenFacilities(facilities).map((facility) => ({
        label: facility.facilityName,
        value: facility.id,
      })),
    [facilities],
  );

  const supplierOptions = useMemo(
    () =>
      vendors.map((vendor) => ({
        label: vendor.vendorName,
        value: vendor.vendorName,
      })),
    [vendors],
  );

  useEffect(() => {
    let active = true;

    setVendorsLoading(true);
    setVendorError(null);

    deviceVendorApi
      .getAll(organizationId ? { organizationId } : undefined)
      .then((items) => {
        if (active) setVendors(items);
      })
      .catch((error: unknown) => {
        if (active) {
          setVendorError(getErrorMessage(error));
        }
      })
      .finally(() => {
        if (active) setVendorsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [organizationId]);

  useEffect(() => {
    if (isEdit && device) {
      form.setFieldsValue({
        name: device.name,
        code: device.code,
        facilityId: device.facilityId,
        supplier: device.supplier,
        status: device.status,
        simSerial: device.simSerial ?? "",
        simPhone: device.simPhone ?? "",
        description: device.description ?? "",
      });
    }
  }, [isEdit, device, form]);

  useEffect(() => {
    if (isEdit || vendors.length === 0) return;
    if (form.getFieldValue("supplier")) return;

    const defaultVendor =
      vendors.find((vendor) => vendor.isDefault) ?? vendors[0];

    form.setFieldValue("supplier", defaultVendor.vendorName);
  }, [form, isEdit, vendors]);

  const handleCancel = () => {
    if (isEdit && id) {
      navigate(`${ROUTES.DEVICES}/${id}`);
    } else {
      navigate(ROUTES.DEVICES);
    }
  };

  const handleSubmit = async (values: DeviceFormValues) => {
    if (saving) return;

    if (devicesLoading || facilitiesLoading || vendorsLoading) {
      message.info("Đang tải dữ liệu, vui lòng thử lại sau.");
      return;
    }

    if (devicesError) {
      message.error(devicesError);
      return;
    }

    if (facilitiesError) {
      message.error(facilitiesError);
      return;
    }

    if (vendorError) {
      message.error(vendorError);
      return;
    }

    const name = values.name.trim();
    const code = values.code.trim();

    const isDuplicate = devices.some(
      (item) =>
        item.code.trim().toLowerCase() === code.toLowerCase() &&
        (!isEdit || item.id !== id),
    );

    if (isDuplicate) {
      form.setFields([
        {
          name: "code",
          errors: ["Mã định danh thiết bị đã tồn tại"],
        },
      ]);
      return;
    }

    const facility = findFacilityById(facilities, values.facilityId);

    if (!facility) {
      message.error("Cơ sở quản lý không hợp lệ.");
      return;
    }

    const vendor = vendors.find((item) => item.vendorName === values.supplier);

    if (!vendor) {
      message.error("Vui lòng chọn nhà cung cấp hợp lệ.");
      return;
    }

    setSaving(true);

    try {
      if (isEdit) {
        if (!id || !device) {
          throw new Error("Không tìm thấy thiết bị cần chỉnh sửa.");
        }

        await updateDevice(id, {
          name,
          code,
          facilityId: facility.id,
          facilityName: facility.facilityName,
          supplier: vendor.vendorName,
          supplierPhone: vendor.contactPhone ?? "",
          status: values.status,
          simSerial: values.simSerial?.trim() ?? "",
          simPhone: values.simPhone?.trim() ?? "",
          description: values.description?.trim() ?? "",
        });

        message.success("Cập nhật thiết bị thành công.");
      } else {
        const newDevice: Device = {
          id: crypto.randomUUID(),
          name,
          code,
          facilityId: facility.id,
          facilityName: facility.facilityName,
          supplier: vendor.vendorName,
          supplierPhone: vendor.contactPhone ?? "",
          status: values.status,
          simSerial: values.simSerial?.trim() ?? "",
          simPhone: values.simPhone?.trim() ?? "",
          description: values.description?.trim() ?? "",
          location: "",
          connection: "offline",
          broadcast: "stopped",
          longitude: "",
          latitude: "",
          volume: 50,
        };

        await addDevice(newDevice);
        message.success("Thêm thiết bị thành công.");
      }

      navigate(ROUTES.DEVICES);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  if (isEdit && !device && devicesLoading) {
    return (
      <div className="device-form-page">
        <h2>Đang tải thiết bị...</h2>
      </div>
    );
  }

  if (isEdit && !device) {
    return (
      <div className="device-form-page">
        <h2>Không tìm thấy thiết bị</h2>

        <AppButton
          variant="primary"
          width="auto"
          onClick={() => navigate(ROUTES.DEVICES)}>
          Quay lại danh sách thiết bị
        </AppButton>
      </div>
    );
  }

  return (
    <div className="device-form-page">
      <h2 className="device-form-page__title">
        {isEdit ? "Chỉnh sửa thiết bị" : "Thêm thiết bị"}
      </h2>

      <AppForm<DeviceFormValues>
        form={form}
        layout="vertical"
        columns={1}
        gap={24}
        initialValues={{ status: "active" }}
        onFinish={handleSubmit}
        className="device-form-page__form">
        <div className="device-form-page__fields">
          <div className="device-form-page__column">
            <Form.Item
              label="Tên thiết bị"
              name="name"
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: "Vui lòng nhập tên thiết bị",
                },
              ]}>
              <AppInput
                width="100%"
                height={40}
                placeholder="Nhập tên thiết bị"
              />
            </Form.Item>

            <Form.Item
              label="Mã định danh thiết bị"
              name="code"
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: "Vui lòng nhập mã định danh thiết bị",
                },
              ]}>
              <AppInput
                width="100%"
                height={40}
                placeholder="Nhập mã định danh thiết bị"
              />
            </Form.Item>

            <Form.Item label="Số Seri SIM" name="simSerial">
              <AppInput
                width="100%"
                height={40}
                placeholder="Nhập số Seri SIM"
              />
            </Form.Item>

            <Form.Item label="Số thuê bao SIM" name="simPhone">
              <AppInput
                width="100%"
                height={40}
                placeholder="Nhập số thuê bao SIM"
              />
            </Form.Item>
          </div>

          <div className="device-form-page__column">
            <Form.Item
              label="Cơ sở quản lý"
              name="facilityId"
              rules={[
                {
                  required: true,
                  message: "Vui lòng chọn cơ sở quản lý",
                },
              ]}>
              <AppSelect
                width="100%"
                placeholder="Chọn cơ sở quản lý"
                options={facilityOptions}
              />
            </Form.Item>

            <Form.Item
              label="Nhà cung cấp"
              name="supplier"
              rules={[
                {
                  required: true,
                  message: "Vui lòng chọn nhà cung cấp",
                },
              ]}>
              <AppSelect
                width="100%"
                placeholder="Chọn nhà cung cấp"
                options={supplierOptions}
              />
            </Form.Item>

            <Form.Item
              label="Trạng thái hoạt động"
              name="status"
              rules={[
                {
                  required: true,
                  message: "Vui lòng chọn trạng thái hoạt động",
                },
              ]}>
              <AppSelect
                width="100%"
                placeholder="Chọn trạng thái hoạt động"
                options={statusOptions}
              />
            </Form.Item>

            <Form.Item label="Mô tả" name="description">
              <AppTextArea width="100%" height={116} placeholder="Nhập mô tả" />
            </Form.Item>
          </div>
        </div>

        <div className="device-form-page__actions">
          <AppButton
            variant="outline"
            width={136}
            htmlType="button"
            onClick={handleCancel}>
            Hủy
          </AppButton>

          <AppButton
            variant="primary"
            width={136}
            htmlType="submit"
            loading={saving}>
            Lưu
          </AppButton>
        </div>
      </AppForm>
    </div>
  );
}

export default DeviceForm;
