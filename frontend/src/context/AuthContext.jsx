import {
  createContext, useContext, useEffect, useMemo, useState,
} from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithPopup,
  GoogleAuthProvider,
  updateProfile,
  signOut,
} from "firebase/auth";
import { auth, firebaseConfigured } from "../services/firebase";
import api from "../services/api";

const AuthContext = createContext(null);

async function syncBackendUser(firebaseUser) {
  await firebaseUser.getIdToken();
  const response = await api.post("/users", {
    display_name: firebaseUser.displayName || "",
    profile_image_url: firebaseUser.photoURL || "",
  });
  return response.data;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [backendReady, setBackendReady] = useState(false);
  const [syncError, setSyncError] = useState("");

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return undefined;
    }

    return onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setBackendReady(false);
      setSyncError("");

      if (!firebaseUser) {
        setLoading(false);
        return;
      }

      try {
        await syncBackendUser(firebaseUser);
        setBackendReady(true);
      } catch (error) {
        console.error("Backend profile synchronization failed:", error);
        setSyncError(
          error?.response?.data?.message ||
          "You are signed in, but SoundStop could not connect your account to the marketplace."
        );
      } finally {
        setLoading(false);
      }
    });
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    configured: firebaseConfigured,
    backendReady,
    syncError,

    login: (email, password) =>
      signInWithEmailAndPassword(auth, email, password),

    register: async (name, email, password) => {
      const result = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(result.user, { displayName: name });
      await syncBackendUser(result.user);
      setUser(result.user);
      setBackendReady(true);
      setSyncError("");
      return result;
    },

    loginWithGoogle: () =>
      signInWithPopup(auth, new GoogleAuthProvider()),

    resetPassword: (email) =>
      sendPasswordResetEmail(auth, email),

    logout: () => signOut(auth),

    retryProfileSync: async () => {
      if (!auth?.currentUser) return;
      setSyncError("");
      setBackendReady(false);
      try {
        await syncBackendUser(auth.currentUser);
        setBackendReady(true);
      } catch (error) {
        setSyncError(
          error?.response?.data?.message ||
          "Could not synchronize your SoundStop account. Please try again."
        );
        throw error;
      }
    },
  }), [user, loading, backendReady, syncError]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
