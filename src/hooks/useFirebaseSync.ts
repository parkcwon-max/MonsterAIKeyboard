import { useState, useEffect } from 'react';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged, 
  User 
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { KeyboardSettings } from '../types';

export function useFirebaseSync(
  settings: KeyboardSettings, 
  setSettings: React.Dispatch<React.SetStateAction<KeyboardSettings>>,
  triggerToast: (msg: string) => void
) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [syncLoading, setSyncLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Monitor Auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      setAuthLoading(false);
      setAuthError(null);

      if (user) {
        setSyncLoading(true);
        try {
          const docRef = doc(db, 'users', user.uid);
          const docSnap = await getDoc(docRef);

          if (docSnap.exists()) {
            const data = docSnap.data();
            if (data.settings) {
              setSettings(data.settings as KeyboardSettings);
              triggerToast('클라우드에서 사용자 설정을 불러왔습니다.');
            }
          } else {
            // First time login - upload current local settings to initialize cloud
            await setDoc(docRef, { settings, email: user.email, updatedAt: new Date().toISOString() });
            triggerToast('새 계정 생성: 현재 설정을 클라우드에 연동했습니다.');
          }
        } catch (error: any) {
          console.error('Error fetching settings from Firestore:', error);
          triggerToast('설정 불러오기 실패: ' + error.message);
        } finally {
          setSyncLoading(false);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  // Save settings to Firestore
  const saveToCloud = async (nextSettings: KeyboardSettings) => {
    if (!currentUser) return;
    setSyncLoading(true);
    try {
      const docRef = doc(db, 'users', currentUser.uid);
      await setDoc(docRef, { 
        settings: nextSettings, 
        email: currentUser.email, 
        updatedAt: new Date().toISOString() 
      }, { merge: true });
    } catch (error: any) {
      console.error('Error saving settings to Firestore:', error);
      triggerToast('설정 동기화 실패: ' + error.message);
    } finally {
      setSyncLoading(false);
    }
  };

  // Sign up
  const registerWithEmail = async (email: string, pass: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await createUserWithEmailAndPassword(auth, email, pass);
      triggerToast('성공적으로 계정을 생성하고 로그인했습니다!');
    } catch (error: any) {
      console.error('Signup error:', error);
      setAuthError(error.message);
      triggerToast('회원가입 실패: ' + error.message);
    } finally {
      setAuthLoading(false);
    }
  };

  // Sign in
  const loginWithEmail = async (email: string, pass: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email, pass);
      triggerToast('성공적으로 로그인했습니다!');
    } catch (error: any) {
      console.error('Login error:', error);
      setAuthError(error.message);
      triggerToast('로그인 실패: ' + error.message);
    } finally {
      setAuthLoading(false);
    }
  };

  // Logout
  const logoutUser = async () => {
    setAuthLoading(true);
    try {
      await signOut(auth);
      triggerToast('성공적으로 로그아웃했습니다.');
    } catch (error: any) {
      console.error('Logout error:', error);
      triggerToast('로그아웃 실패: ' + error.message);
    } finally {
      setAuthLoading(false);
    }
  };

  return {
    currentUser,
    authLoading,
    syncLoading,
    authError,
    saveToCloud,
    registerWithEmail,
    loginWithEmail,
    logoutUser
  };
}
