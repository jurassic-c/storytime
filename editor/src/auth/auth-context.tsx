import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  fetchApiEntry,
  fetchMe,
  isMeUnauthorizedError,
  postSignOut,
  registerSessionExpiredHandler,
  type ApiEntryDocument,
  type MeDocument,
} from "@/lib/api-client";

export type AuthStatus = "loading" | "unsigned" | "signed-in";

type AuthContextValue = {
  status: AuthStatus;
  entry: ApiEntryDocument | null;
  me: MeDocument | null;
  sessionExpiryPending: boolean;
  refreshEntry: () => Promise<void>;
  setSignedInEntry: (entry: ApiEntryDocument) => Promise<void>;
  signOut: () => Promise<void>;
  acknowledgeSessionExpiry: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function isSessionExpiredEntry(document: ApiEntryDocument): boolean {
  return document.properties.sessionExpired === true;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [entry, setEntry] = useState<ApiEntryDocument | null>(null);
  const [me, setMe] = useState<MeDocument | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [sessionExpiryPending, setSessionExpiryPending] = useState(false);
  const mountedRef = useRef(true);
  const statusRef = useRef<AuthStatus>("loading");

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const markSessionExpired = useCallback(() => {
    if (!mountedRef.current) {
      return;
    }
    setMe(null);
    setStatus("unsigned");
    setSessionExpiryPending(true);
  }, []);

  const acknowledgeSessionExpiry = useCallback(() => {
    setSessionExpiryPending(false);
  }, []);

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      if (statusRef.current === "signed-in") {
        markSessionExpired();
      }
    });
    return () => registerSessionExpiredHandler(null);
  }, [markSessionExpired]);

  const refreshEntry = useCallback(async () => {
    const document = await fetchApiEntry();
    if (!mountedRef.current) {
      return;
    }
    setEntry(document);

    if (isSessionExpiredEntry(document)) {
      markSessionExpired();
      return;
    }

    const authenticated = document.properties.authenticated === true;
    if (authenticated) {
      try {
        const user = await fetchMe();
        if (!mountedRef.current) {
          return;
        }
        setMe(user);
        setStatus("signed-in");
      } catch (error) {
        if (!mountedRef.current) {
          return;
        }
        if (isMeUnauthorizedError(error)) {
          markSessionExpired();
          return;
        }
        setMe(null);
        setStatus("unsigned");
      }
    } else {
      setMe(null);
      setStatus("unsigned");
    }
  }, [markSessionExpired]);

  const setSignedInEntry = useCallback(async (document: ApiEntryDocument) => {
    setEntry(document);
    const user = await fetchMe();
    if (!mountedRef.current) {
      return;
    }
    setMe(user);
    setStatus("signed-in");
    setSessionExpiryPending(false);
  }, []);

  const signOut = useCallback(async () => {
    const href =
      entry?.actions.find((action) => action.name === "signOut")?.href ??
      "/api/auth/sign-out";
    try {
      const unsignedEntry = await postSignOut(href);
      if (!mountedRef.current) {
        return;
      }
      setEntry(unsignedEntry);
      setMe(null);
      setStatus("unsigned");
      setSessionExpiryPending(false);
    } catch {
      if (mountedRef.current) {
        setMe(null);
        setEntry(null);
        setStatus("unsigned");
        setSessionExpiryPending(false);
      }
    }
  }, [entry]);

  useEffect(() => {
    void (async () => {
      try {
        await refreshEntry();
      } catch {
        if (mountedRef.current) {
          setStatus("unsigned");
          setEntry(null);
          setMe(null);
        }
      }
    })();
  }, [refreshEntry]);

  const value = useMemo(
    () => ({
      status,
      entry,
      me,
      sessionExpiryPending,
      refreshEntry,
      setSignedInEntry,
      signOut,
      acknowledgeSessionExpiry,
    }),
    [
      status,
      entry,
      me,
      sessionExpiryPending,
      refreshEntry,
      setSignedInEntry,
      signOut,
      acknowledgeSessionExpiry,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}