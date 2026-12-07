import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { authApi } from "../api/authApi";
import type { AuthUser } from "../api/authApi";

import { authStorage, AUTH_SESSION_CHANGED_EVENT } from "../utils/authStorage";

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
  isAuthenticated: boolean;
  isSystemUser: boolean;
  refreshUser: () => void;
}

interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
  sessionVersion: number;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessionVersion, setSessionVersion] = useState(
    authStorage.getSessionVersion,
  );

  const [retry, setRetry] = useState(0);

  const [state, setState] = useState<AuthState>({
    user: null,
    loading: true,
    error: null,
    sessionVersion: -1,
  });

  useEffect(() => {
    const handleSessionChanged = () => {
      setSessionVersion(authStorage.getSessionVersion());
    };

    window.addEventListener(AUTH_SESSION_CHANGED_EVENT, handleSessionChanged);

    handleSessionChanged();

    return () => {
      window.removeEventListener(
        AUTH_SESSION_CHANGED_EVENT,
        handleSessionChanged,
      );
    };
  }, []);

  useEffect(() => {
    let active = true;

    const currentVersion = authStorage.getSessionVersion();

    const isCurrentSession = () =>
      active && currentVersion === authStorage.getSessionVersion();

    if (!authStorage.isAuthenticated()) {
      setState({
        user: null,
        loading: false,
        error: null,
        sessionVersion: currentVersion,
      });

      return;
    }

    setState({
      user: null,
      loading: true,
      error: null,
      sessionVersion: currentVersion,
    });

    const fetchUser = async () => {
      try {
        const user = await authApi.getMe();

        if (!isCurrentSession()) return;

        if (!user.userId || typeof user.isSuperAdmin !== "boolean") {
          throw new Error("Thông tin tài khoản không hợp lệ.");
        }

        setState({
          user,
          loading: false,
          error: null,
          sessionVersion: currentVersion,
        });
      } catch (error) {
        if (!isCurrentSession()) return;

        setState({
          user: null,
          loading: false,
          error:
            error instanceof Error
              ? error.message
              : "Không thể tải thông tin tài khoản.",
          sessionVersion: currentVersion,
        });
      }
    };

    void fetchUser();

    return () => {
      active = false;
    };
  }, [sessionVersion, retry]);

  const isAuthenticated = authStorage.isAuthenticated();

  const isCurrentSession =
    state.sessionVersion === authStorage.getSessionVersion();

  const user = isAuthenticated && isCurrentSession ? state.user : null;

  const loading = isAuthenticated && (!isCurrentSession || state.loading);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error: isCurrentSession ? state.error : null,
        isAuthenticated,
        isSystemUser: user?.isSuperAdmin === true,
        refreshUser: () => setRetry((previous) => previous + 1),
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth phải được sử dụng trong AuthProvider.");
  }

  return context;
}
