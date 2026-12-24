import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "@/auth/auth-context";

export function AuthSessionRouting() {
  const navigate = useNavigate();
  const { sessionExpiryPending } = useAuth();

  useEffect(() => {
    if (!sessionExpiryPending) {
      return;
    }
    navigate("/sign-in?expired=1", { replace: true });
  }, [navigate, sessionExpiryPending]);

  return null;
}