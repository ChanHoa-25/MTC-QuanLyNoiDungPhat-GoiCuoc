export const ROUTES = {
  LOGIN: "/login",
  VERIFY_2FA: "/verify-2fa",
  FORGOT_PASSWORD: "/forgot-password",
  RESET_PASSWORD: "/reset-password",

  DASHBOARD: "/dashboard",
  DASHBOARD_FACILITIES: "/dashboard/facilities",
  DASHBOARD_DEVICES: "/dashboard/devices",
  DASHBOARD_BROADCASTS: "/dashboard/broadcasts",

  PROFILE: "/profile",
  EDIT_PROFILE: "/profile/edit",
  RENEWAL_HISTORY: "/profile/renewal-history",

  FACILITIES: "/facilities",
  DEVICES: "/devices",

  SOURCES: "/sources",
  SOURCE_MEDIA: "/sources/media",
  SOURCE_TEMPLATES: "/sources/templates",
  SOURCE_PLAYLISTS: "/sources/playlists",
  SOURCE_SHARED: "/sources/shared",

  BROADCASTS: "/broadcasts",
  BROADCAST_APPROVE: "/broadcasts/:id/approve",

  REPORTS: "/reports",

  SETTINGS: "/settings",
  SETTINGS_CATEGORIES: "/settings/categories",
  SETTINGS_ROLES: "/settings/roles",
  SETTINGS_DISTRIBUTORS: "/settings/distributors",
  SETTINGS_LOGS: "/settings/logs",
  SETTINGS_NEWS_MODE: "/settings/news-mode",
  SETTINGS_SYSTEM: "/settings/system",
  SETTINGS_PERSONAL: "/settings/personal",

  FORBIDDEN: "/403",
  NOT_FOUND: "/404",
} as const;

// Các đường dẫn dành riêng cho System User
export const SYSTEM_ROUTES = {
  DASHBOARD: ROUTES.DASHBOARD,

  ORGANIZATIONS: "/organizations",
  NOTIFICATIONS: "/notifications",
  PACKAGES: "/packages",

  REPORTS: "/reports",
  REPORTS_DEVICES: "/reports/devices",
  REPORTS_BROADCASTS: "/reports/broadcasts",
  REPORTS_SOURCES: "/reports/sources",
  REPORTS_STORAGE: "/reports/storage",
  REPORTS_REVENUE: "/reports/revenue",

  SETTINGS: ROUTES.SETTINGS,
  SETTINGS_CATEGORIES: ROUTES.SETTINGS_CATEGORIES,
  SETTINGS_ROLES: ROUTES.SETTINGS_ROLES,
  SETTINGS_DISTRIBUTORS: ROUTES.SETTINGS_DISTRIBUTORS,
  SETTINGS_LOGS: ROUTES.SETTINGS_LOGS,
  SETTINGS_NEWS_MODE: ROUTES.SETTINGS_NEWS_MODE,
} as const;
