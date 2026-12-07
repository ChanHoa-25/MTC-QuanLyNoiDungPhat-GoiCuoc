import { useEffect, useState } from "react";
import { Form } from "antd";

import { mediaCategoryApi } from "../../../../api/mediaCategoryApi";
import { useFacility } from "../../../../contexts/FacilityContext";
import AppInput from "../../../../components/common/AppInput";
import AppSelect from "../../../../components/common/AppSelect";

interface CategoryOption {
  value: string;
  label: string;
}

interface BroadcastInfoProps {
  edit?: {
    organizationId: string;
    legacyDescription?: string;
  };
}

function BroadcastInfo({ edit }: BroadcastInfoProps) {
  const form = Form.useFormInstance();
  const { selectedFacility } = useFacility();

  const organizationId = edit?.organizationId ?? selectedFacility?.organizationId;
  const legacyDescription = edit?.legacyDescription;

  const [categoryOptions, setCategoryOptions] = useState<
    CategoryOption[] | null
  >([]);

  const [loadingCategories, setLoadingCategories] = useState(true);

  useEffect(() => {
    let active = true;

    const loadCategories = async () => {
      setLoadingCategories(true);
      setCategoryOptions([]);

      try {
        if (!organizationId || legacyDescription) {
          setCategoryOptions(null);
          return;
        }

        const categories = await mediaCategoryApi.getAll();

        if (!active) return;

        const options = categories
          .filter(
            (category) =>
              category.organizationId == null ||
              category.organizationId === organizationId,
          )
          .filter(
            (category) =>
              Boolean(category.id) && Boolean(category.categoryName?.trim()),
          )
          .map((category) => ({
            value: category.id,
            label: category.categoryName.trim(),
          }))
          .filter(
            (category, index, items) =>
              items.findIndex((item) => item.value === category.value) ===
              index,
          )
          .sort((a, b) => a.label.localeCompare(b.label, "vi"));

        setCategoryOptions(options);

        const selectedCategory = form.getFieldValue("category");

        if (
          selectedCategory &&
          !options.some((option) => option.value === selectedCategory)
        ) {
          form.setFieldValue("category", undefined);
        }
      } catch (error) {
        if (!active) return;

        console.error("Không thể tải danh mục lĩnh vực:", error);

        setCategoryOptions(null);
        form.setFieldValue("category", undefined);
      } finally {
        if (active) {
          setLoadingCategories(false);
        }
      }
    };

    void loadCategories();

    return () => {
      active = false;
    };
  }, [organizationId, legacyDescription, form]);

  const categoryLoadFailed = categoryOptions === null;
  const options = categoryOptions ?? [];

  const categoryHelp = !organizationId
    ? "Không xác định được tổ chức hiện tại."
    : categoryLoadFailed
      ? "Không tải được danh sách lĩnh vực."
      : !loadingCategories && options.length === 0
        ? "Chưa có lĩnh vực để chọn."
        : undefined;

  return (
    <section className="create-broadcast__section create-broadcast__info-section">
      <h2>1. Thông tin bản tin</h2>

      <div className="create-broadcast__info-grid">
        <Form.Item
          name="code"
          label="Mã bản tin"
          rules={[
            {
              required: true,
              whitespace: true,
              message: "Vui lòng nhập mã bản tin.",
            },
          ]}>
          <AppInput width="100%" placeholder="Nhập mã bản tin" readOnly={Boolean(edit)} />
        </Form.Item>

        <Form.Item
          name="title"
          label="Tiêu đề"
          rules={[
            {
              required: true,
              whitespace: true,
              message: "Vui lòng nhập tiêu đề.",
            },
            {
              max: 255,
              message: "Tiêu đề không được vượt quá 255 ký tự.",
            },
          ]}>
          <AppInput width="100%" placeholder="Nhập tiêu đề bản tin" />
        </Form.Item>

        {legacyDescription ? (
          <Form.Item label="Lĩnh vực">
            <AppInput width="100%" value={legacyDescription} readOnly />
          </Form.Item>
        ) : (
          <Form.Item
            name="category"
            label="Lĩnh vực"
            extra={categoryHelp}
            rules={[
              {
                required: !edit,
                message: "Vui lòng chọn lĩnh vực.",
              },
            ]}>
            <AppSelect
              width="100%"
              placeholder={
                loadingCategories ? "Đang tải lĩnh vực..." : "Chọn lĩnh vực"
              }
              options={options}
              loading={loadingCategories}
              disabled={
                !organizationId || loadingCategories || options.length === 0
              }
              showSearch={{ optionFilterProp: "label" }}
            />
          </Form.Item>
        )}
        <Form.Item
          name="broadcastType"
          label="Loại bản tin"
          rules={[{ required: true, message: "Vui lòng chọn loại bản tin." }]}>
          <AppSelect
            width="100%"
            options={[
              { value: "Thường", label: "Tin thường" },
              { value: "Ưu tiên", label: "Tin ưu tiên" },
            ]}
          />
        </Form.Item>
      </div>
    </section>
  );
}

export default BroadcastInfo;
