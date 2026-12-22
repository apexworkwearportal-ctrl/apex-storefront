"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { auth, db } from "./firebase";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { cleanAreas } from "./admin-areas";

const AuthContext = createContext({
  user: null,
  userData: null,
  loading: true,
  isAdmin: false,
  staffAreas: [],
  login: async () => {},
  register: async () => {},
  logout: async () => {},
  resetPassword: async () => {},
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [adminClaim, setAdminClaim] = useState(false);
  const [staffAreas, setStaffAreas] = useState([]); // limited admin areas from the `staff` claim

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      // Admin = custom claim set with the Admin SDK (or users.role, which customers can't write).
      let claimAdmin = false;
      let areas = [];
      if (currentUser) {
        try {
          const claims = (await currentUser.getIdTokenResult()).claims;
          claimAdmin = claims.admin === true;
          areas = cleanAreas(claims.staff);
        } catch {
          claimAdmin = false;
        }
      }
      setAdminClaim(claimAdmin);
      setStaffAreas(areas);
      
      if (currentUser) {
        // Fetch custom user profile from Firestore
        try {
          const docRef = doc(db, "users", currentUser.uid);
          const docSnap = await getDoc(docRef);
          
          if (docSnap.exists()) {
            setUserData(docSnap.data());
          } else {
            // Create user document if it doesn't exist (e.g. newly registered)
            const newUserData = {
              name: currentUser.displayName || "",
              email: currentUser.email,
              addresses: [],
              createdAt: new Date(),
            };
            await setDoc(docRef, newUserData);
            setUserData(newUserData);
          }
        } catch (error) {
          console.error("Error fetching user data from firestore:", error);
        }
      } else {
        setUserData(null);
      }
      
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const login = async (email, password) => {
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } finally {
      setLoading(false);
    }
  };

  const register = async (name, email, password) => {
    setLoading(true);
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      // Update display name
      await updateProfile(userCredential.user, { displayName: name });
      
      // Save to Firestore
      const newUserData = {
        name,
        email,
        addresses: [],
        createdAt: new Date(),
      };
      await setDoc(doc(db, "users", userCredential.user.uid), newUserData);
      setUserData(newUserData);
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      await signOut(auth);
    } finally {
      setLoading(false);
    }
  };

  // lang "fr-CA": Firebase sends its French reset email template (auth.languageCode "fr"; the
  // template text itself is set in the Firebase console). The previous language is put back after.
  const resetPassword = async (email, lang = "en") => {
    const french = /^fr/i.test(String(lang || ""));
    if (!french) {
      await sendPasswordResetEmail(auth, email);
      return;
    }
    const previous = auth.languageCode;
    auth.languageCode = "fr";
    try {
      await sendPasswordResetEmail(auth, email);
    } finally {
      auth.languageCode = previous;
    }
  };

  // UI hint only: every admin API route and Firestore rule checks this again on the server.
  const isAdmin = Boolean(user && (adminClaim || userData?.role === "admin"));

  return (
    <AuthContext.Provider value={{ user, userData, loading, isAdmin, staffAreas: isAdmin ? [] : staffAreas, login, register, logout, resetPassword, setUserData }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
