import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import {
  getCurrentUser,
  getAuthToken,
  loginUser as serviceLoginUser,
  verifyLoginOtp as serviceVerifyLoginOtp,
  resendLoginOtp as serviceResendLoginOtp,
  registerUser as serviceRegisterUser,
  logoutUser as serviceLogoutUser,
  updateStoredUserProfile,
  getCurrentSession
} from "../services/authService";

/**
 * NexBank – Global Authentication & Role Context
 * 
 * Demonstrates:
 * - React Context API (createContext, useContext, Provider)
 * - Centralized session synchronization across browser refresh and multiple tabs
 * - Role-Based authorization state (customer vs. admin)
 * - Controlled login, registration, profile update, and logout routines
 */
export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(() => getCurrentUser());
  const [authToken, setAuthTokenState] = useState(() => getAuthToken());
  const [isLoading, setIsLoading] = useState(true);

  // Synchronize initial session on mount
  useEffect(() => {
    try {
      const activeUser = getCurrentUser();
      const token = getAuthToken();
      setCurrentUser(activeUser);
      setAuthTokenState(token);
    } catch (err) {
      console.warn("[AUTH] Error initializing session state:", err);
      setCurrentUser(null);
      setAuthTokenState(null);
    } finally {
      setIsLoading(false);
    }

    // Listen for session expiration events dispatched by apiClient
    const handleSessionExpired = () => {
      console.warn("[AUTH] Caught session expiration event. Logging out.");
      setCurrentUser(null);
      setAuthTokenState(null);
    };

    window.addEventListener("nexbank_session_expired", handleSessionExpired);
    return () => {
      window.removeEventListener("nexbank_session_expired", handleSessionExpired);
    };
  }, []);

  /**
   * Login handler (Stage 1: verifies credentials & triggers email OTP; does not authenticate until Stage 2)
   */
  const login = useCallback(async (email, password, rememberMe = false) => {
    const result = await serviceLoginUser(email, password, rememberMe);
    if (result.success && !result.requiresOtp && result.user) {
      setCurrentUser(result.user);
      setAuthTokenState(getAuthToken());
    }
    return result;
  }, []);

  /**
   * Stage 2 OTP Verification handler
   */
  const verifyOtp = useCallback(async ({ challengeId, otp, email, rememberMe = false }) => {
    const result = await serviceVerifyLoginOtp({ challengeId, otp, email, rememberMe });
    if (result.success && result.user) {
      setCurrentUser(result.user);
      setAuthTokenState(getAuthToken());
    }
    return result;
  }, []);

  /**
   * Resend OTP handler
   */
  const resendOtp = useCallback(async (challengeId) => {
    return serviceResendLoginOtp(challengeId);
  }, []);

  /**
   * Register handler
   */
  const register = useCallback(async (formData) => {
    const result = await serviceRegisterUser(formData);
    if (result.success && result.user) {
      // Optional: automatically login or leave for user to sign in
    }
    return result;
  }, []);

  /**
   * Profile update handler
   */
  const updateProfile = useCallback(async (updatedData) => {
    const result = updateStoredUserProfile(updatedData);
    if (result.success && result.user) {
      setCurrentUser(result.user);
    }
    return result;
  }, []);

  /**
   * Logout handler
   */
  const logout = useCallback(() => {
    serviceLogoutUser();
    setCurrentUser(null);
    setAuthTokenState(null);
  }, []);

  const value = {
    currentUser,
    token: authToken,
    isAuthenticated: Boolean(currentUser && authToken),
    role: currentUser?.role || "customer",
    isAdmin: currentUser?.role === "admin",
    isLoading,
    login,
    verifyOtp,
    resendOtp,
    register,
    updateProfile,
    logout,
    setCurrentUser
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

export default AuthContext;
