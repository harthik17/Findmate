import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  ReactNode,
} from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  updateProfile,
  User,
  sendPasswordResetEmail,
  signInWithCredential,
} from 'firebase/auth';
import { auth, isMockMode } from '../services/firebase';
import { usersRepo, seedMockDatabase } from '../services/firestoreRepo';
import { signInWithGoogleGIS, isGoogleAuthConfigured, type GoogleUserInfo } from '../services/googleAuth';
import type { UserProfile } from '../types';
import { Capacitor } from '@capacitor/core';
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth';

// Initialize GoogleAuth on native platforms
if (Capacitor.isNativePlatform()) {
  GoogleAuth.initialize();
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface AuthContextValue {
  user: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithGoogleMock: (name: string, email: string) => Promise<void>;
  logOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  isGoogleConfigured: boolean;
}

// ─── Context ──────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async (uid: string) => {
    try {
      const profile = await usersRepo.get(uid);
      setUserProfile(profile);
    } catch (err) {
      console.error('[AuthContext] Failed to fetch user profile:', err);
    }
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    if (isMockMode) {
      const checkMockUser = async () => {
        seedMockDatabase();
        const storedUser = localStorage.getItem('findmate_mock_user');
        if (storedUser) {
          const parsed = JSON.parse(storedUser);
          setUser({
            uid: parsed.uid,
            email: parsed.email,
            displayName: parsed.name,
            photoURL: parsed.profilePicUrl,
            emailVerified: true,
          } as unknown as User);
          await fetchProfile(parsed.uid);
        } else {
          setUser(null);
          setUserProfile(null);
        }
        setLoading(false);
      };

      checkMockUser();

      const handleAuthChange = () => {
        checkMockUser();
      };
      window.addEventListener('findmate_auth_change', handleAuthChange);
      return () => {
        window.removeEventListener('findmate_auth_change', handleAuthChange);
      };
    } else {
      // Remove any legacy local mock data when connected to Firebase
      [
        'findmate_mock_user',
        'findmate_mock_users',
        'findmate_mock_reports',
        'findmate_mock_chats',
        'findmate_mock_messages',
        'findmate_mock_matches',
        'findmate_mock_seeded',
      ].forEach((key) => localStorage.removeItem(key));

      const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
        setUser(firebaseUser);
        if (firebaseUser) {
          await fetchProfile(firebaseUser.uid);
        } else {
          setUserProfile(null);
        }
        setLoading(false);
      });
      return unsubscribe;
    }
  }, [fetchProfile]);

  // ─── Actions ────────────────────────────────────────────────────────────────

  const signIn = async (email: string, password: string): Promise<void> => {
    if (isMockMode) {
      const users = JSON.parse(localStorage.getItem('findmate_mock_users') || '{}');
      const userList = Object.values(users) as any[];
      const found = userList.find((u) => u.email === email);
      if (!found) {
        throw new Error('AuthError: user-not-found — no account with that email.');
      }
      // Check password — if user has no stored password (legacy), accept any non-empty value
      if (found.password && found.password !== password) {
        throw new Error('AuthError: wrong-password — the password is incorrect.');
      }
      localStorage.setItem('findmate_mock_user', JSON.stringify(found));
      window.dispatchEvent(new CustomEvent('findmate_auth_change'));
      return;
    }
    await signInWithEmailAndPassword(auth, email, password);
  };


  const signUp = async (
    email: string,
    password: string,
    name: string
  ): Promise<void> => {
    if (isMockMode) {
      const uid = 'mock_uid_' + Math.random().toString(36).substring(2, 11);
      const profilePicUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=00E6FF&color=0A0E17&bold=true&size=128`;
      const newUser = {
        uid,
        name,
        email,
        password, // stored in mock mode only — never sent to any server
        role: email.toLowerCase().includes('admin') ? 'admin' : 'user',
        profilePicUrl,
        status: 'active',
      };

      const users = JSON.parse(localStorage.getItem('findmate_mock_users') || '{}');
      users[uid] = { ...newUser, createdAt: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 } };
      localStorage.setItem('findmate_mock_users', JSON.stringify(users));

      localStorage.setItem('findmate_mock_user', JSON.stringify(newUser));
      window.dispatchEvent(new CustomEvent('findmate_auth_change'));
      return;
    }
    const { user: newUser } = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(newUser, { displayName: name });

    // Create Firestore user document
    await usersRepo.create(newUser.uid, {
      name,
      email,
      role: 'user',
      profilePicUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=00E6FF&color=0A0E17&bold=true&size=128`,
      status: 'active',
    });

    await fetchProfile(newUser.uid);
  };

  const signInWithGoogle = async (): Promise<void> => {
    if (isMockMode) {
      if (isGoogleAuthConfigured) {
        // Real GIS flow — shows actual Google account picker
        const googleUser: GoogleUserInfo = await signInWithGoogleGIS();
        const uid = `google_${googleUser.sub}`;
        const users = JSON.parse(localStorage.getItem('findmate_mock_users') || '{}');
        if (!users[uid]) {
          users[uid] = {
            uid,
            name: googleUser.name,
            email: googleUser.email,
            role: 'user',
            profilePicUrl: googleUser.picture,
            status: 'active',
            createdAt: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
          };
          localStorage.setItem('findmate_mock_users', JSON.stringify(users));
        }
        const storedUser = users[uid];
        localStorage.setItem('findmate_mock_user', JSON.stringify(storedUser));
        window.dispatchEvent(new CustomEvent('findmate_auth_change'));
        return;
      }
      // No VITE_GOOGLE_CLIENT_ID — throw so caller can show the simulator modal
      throw new Error('GOOGLE_NOT_CONFIGURED');
    }

    // Real Firebase mode — check if running on a native device/emulator
    if (Capacitor.isNativePlatform()) {
      const nativeUser = await GoogleAuth.signIn();
      const credential = GoogleAuthProvider.credential(nativeUser.authentication.idToken);
      const { user: googleUser } = await signInWithCredential(auth, credential);
      const existingProfile = await usersRepo.get(googleUser.uid);
      if (!existingProfile) {
        await usersRepo.create(googleUser.uid, {
          name: googleUser.displayName || 'User',
          email: googleUser.email || '',
          role: 'user',
          profilePicUrl: googleUser.photoURL || `https://ui-avatars.com/api/?name=U&background=00E6FF&color=0A0E17&bold=true&size=128`,
          status: 'active',
        });
      }
      await fetchProfile(googleUser.uid);
      return;
    }

    // Real Firebase web mode — use Firebase Google provider
    const provider = new GoogleAuthProvider();
    const { user: googleUser } = await signInWithPopup(auth, provider);
    const existingProfile = await usersRepo.get(googleUser.uid);
    if (!existingProfile) {
      await usersRepo.create(googleUser.uid, {
        name: googleUser.displayName || 'User',
        email: googleUser.email || '',
        role: 'user',
        profilePicUrl: googleUser.photoURL || `https://ui-avatars.com/api/?name=U&background=00E6FF&color=0A0E17&bold=true&size=128`,
        status: 'active',
      });
    }
    await fetchProfile(googleUser.uid);
  };

  /** Used by the Google Sign-In Simulator modal (mock mode without real Client ID) */
  const signInWithGoogleMock = async (name: string, email: string): Promise<void> => {
    const uid = `mock_google_${email.replace(/[^a-z0-9]/gi, '_')}`;
    const profilePicUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=4285F4&color=ffffff&bold=true&size=128`;
    const newUser = {
      uid,
      name,
      email,
      role: email.toLowerCase().includes('admin') ? 'admin' : 'user',
      profilePicUrl,
      status: 'active',
    };
    const users = JSON.parse(localStorage.getItem('findmate_mock_users') || '{}');
    if (!users[uid]) {
      users[uid] = { ...newUser, createdAt: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 } };
      localStorage.setItem('findmate_mock_users', JSON.stringify(users));
    }
    localStorage.setItem('findmate_mock_user', JSON.stringify(users[uid]));
    window.dispatchEvent(new CustomEvent('findmate_auth_change'));
  };

  const logOut = async (): Promise<void> => {
    if (isMockMode) {
      localStorage.removeItem('findmate_mock_user');
      window.dispatchEvent(new CustomEvent('findmate_auth_change'));
      return;
    }
    await signOut(auth);
    setUserProfile(null);
  };

  const resetPassword = async (email: string): Promise<void> => {
    if (isMockMode) {
      return;
    }
    await sendPasswordResetEmail(auth, email);
  };

  const refreshProfile = async (): Promise<void> => {
    if (user) await fetchProfile(user.uid);
  };

  const isAdmin = userProfile?.role === 'admin';

  const value: AuthContextValue = {
    user,
    userProfile,
    loading,
    isAdmin,
    signIn,
    signUp,
    signInWithGoogle,
    signInWithGoogleMock,
    logOut,
    resetPassword,
    refreshProfile,
    isGoogleConfigured: isGoogleAuthConfigured,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}

