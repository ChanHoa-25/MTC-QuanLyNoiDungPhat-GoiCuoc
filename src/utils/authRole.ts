import type { AuthUser } from "../api/authApi";
import { ROUTES, SYSTEM_ROUTES } from "../constants/route.constants";

/**
 * Chỉ tài khoản System Admin (không thuộc tổ chức nào, là SuperAdmin hoặc username = admin)
 * mới được phép truy cập phân hệ System User (/system/*).
 */
export function isSystemAdminUser(
  user?: Partial<AuthUser> | null,
): boolean {
  if (!user) return false;
  if (user.organizationId) return false;

  const username = (user.username || "").trim().toLowerCase();
  const role = (user.role || "").trim().toUpperCase();

  return (
    Boolean(user.isSuperAdmin) ||
    username === "admin" ||
    role === "ADMINISTRATOR"
  );
}

export function getPostLoginRedirectPath(
  user?: Partial<AuthUser> | null,
  from?: { pathname?: string; search?: string; hash?: string } | null,
): string {
  const isSysAdmin = isSystemAdminUser(user);
  const fromPathname = from?.pathname;

  const isSafeFrom =
    typeof fromPathname === "string" &&
    fromPathname.startsWith("/") &&
    !fromPathname.startsWith("//") &&
    fromPathname !== ROUTES.LOGIN &&
    fromPathname !== ROUTES.VERIFY_2FA;

  if (isSafeFrom) {
    const isSystemTarget = fromPathname.startsWith(SYSTEM_ROUTES.ROOT);
    if (isSysAdmin && isSystemTarget) {
      return `${fromPathname}${from?.search ?? ""}${from?.hash ?? ""}`;
    }
    if (!isSysAdmin && !isSystemTarget) {
      return `${fromPathname}${from?.search ?? ""}${from?.hash ?? ""}`;
    }
  }

  return isSysAdmin ? SYSTEM_ROUTES.DASHBOARD : ROUTES.DASHBOARD;
}
