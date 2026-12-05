export interface Category {
  id: string | number;
  code: string;
  name: string;
  isDefault?: boolean;
  organizationId?: string | null;
  description?: string | null;
}

export type CategoryFormValues = Omit<Category, "id">;
