import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Loader2,
  KeyRound,
  LogOut,
  Info
} from 'lucide-react';
import { updatePassword } from 'firebase/auth';
import { doc, setDoc, updateDoc, deleteField, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile } from '../types';
import { hashSecretPin, normalizeArabicDigits } from '../utils/passwordHashUtil';
import { OfflineAuthService } from '../services/OfflineCore';
import { FirebaseProjectRouter } from '../services/FirebaseProjectRouter';
import { inAppAlert } from './GlobalInAppDialog';

interface OwnerFirstLoginPasswordModalProps {
  profile: UserProfile;
  onPasswordUpdated: (updatedProfile: UserProfile) => void;
  onLogout: () => void;
}

export default function OwnerFirstLoginPasswordModal({
  profile,
  onPasswordUpdated,
  onLogout
}: OwnerFirstLoginPasswordModalProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Normalize Eastern-Arabic (٠-٩) and Persian (۰-۹) numerals to standard ASCII digits (0-9)
  const normalizedNew = normalizeArabicDigits(newPassword).trim();
  const normalizedConfirm = normalizeArabicDigits(confirmPassword).trim();

  const digitCount = (normalizedNew.match(/\d/g) || []).length;
  const hasSixDigits = digitCount >= 6 && normalizedNew.length >= 6;
  const hasNoSpaces = !/\s/.test(normalizedNew);
  const isMatching = normalizedNew.length > 0 && normalizedNew === normalizedConfirm;
  const canSubmit = hasSixDigits && hasNoSpaces && isMatching && !isSaving;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!normalizedNew || !normalizedConfirm) {
      setErrorMsg('يرجى إدخال كلمة المرور الجديدة وتأكيدها مرة أخرى.');
      return;
    }

    if (!hasNoSpaces) {
      setErrorMsg('يرجى عدم إدخال مسافات داخل كلمة المرور.');
      return;
    }

    if (!hasSixDigits) {
      setErrorMsg('يجب أن تحتوي كلمة المرور على 6 أرقام على الأقل (أرقام إنجليزية 0-9 أو عربية ٠-٩).');
      return;
    }

    if (!isMatching) {
      setErrorMsg('كلمة المرور غير متطابقة مع التأكيد، يرجى التأكد من إدخال نفس الرقم.');
      return;
    }

    setIsSaving(true);
    try {
      const uid = profile.uid || auth.currentUser?.uid || '';
      if (!uid) {
        throw new Error('تعذر تحديد معرف الحساب، يرجى تسجيل الدخول مرة أخرى.');
      }

      // 1. Update Firebase Auth password if authenticated with a non-anonymous user
      if (auth.currentUser && !auth.currentUser.isAnonymous) {
        try {
          await updatePassword(auth.currentUser, normalizedNew);
        } catch (authErr: any) {
          const code = String(authErr?.code || '');
          if (code === 'auth/requires-recent-login') {
            setErrorMsg('لأسباب أمنية، يرجى تسجيل الخروج والدخول مرة أخرى ثم تحديث كلمة المرور فوراً.');
            setIsSaving(false);
            return;
          }
          if (code === 'auth/weak-password') {
            setErrorMsg('كلمة المرور ضعيفة جداً، يرجى إدخال 6 أرقام على الأقل.');
            setIsSaving(false);
            return;
          }
          // Non-fatal fallback only if auth provider is custom/resilience session
          console.warn('[OwnerFirstLoginPasswordModal] Firebase Auth updatePassword notice:', authErr);
        }
      }

      // 2. Compute hardened salted SHA-256 hash using normalized digits
      const cleanPhone = normalizeArabicDigits(String(profile.phone || '')).replace(/\D/g, '');
      const saltKey = cleanPhone || uid;
      const newPasswordHash = await hashSecretPin(normalizedNew, saltKey);

      // 3. Persist updated passwordHash & completion flags in Firestore users/{uid}
      try {
        await updateDoc(doc(db, 'users', uid), {
          passwordHash: newPasswordHash,
          mustChangePassword: false,
          passwordChangedOnFirstLogin: true,
          passwordUpdatedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          password: deleteField(),
          currentPassword: deleteField()
        });
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.UPDATE, `users/${uid}`);
        throw fsErr;
      }

      // 4. Sync passwordHash across fast-routing user_index & shops doc (best-effort)
      const syncWrites: Promise<any>[] = [
        setDoc(
          doc(db, 'user_index', uid),
          { passwordHash: newPasswordHash, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {}),
        setDoc(
          doc(db, 'shops', uid),
          { passwordHash: newPasswordHash, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {})
      ];

      if (cleanPhone && cleanPhone !== '777503191') {
        syncWrites.push(
          setDoc(
            doc(db, 'user_index', cleanPhone),
            { passwordHash: newPasswordHash, updatedAt: serverTimestamp() },
            { merge: true }
          ).catch(() => {})
        );
      }

      const prefixed = String((profile as any).prefixedUsername || profile.username || '').trim().toLowerCase();
      if (prefixed) {
        syncWrites.push(
          setDoc(
            doc(db, 'user_index', prefixed),
            { passwordHash: newPasswordHash, updatedAt: serverTimestamp() },
            { merge: true }
          ).catch(() => {})
        );
      }

      await Promise.allSettled(syncWrites);

      // 5. Update local profile state & offline login cache so next offline login uses the new password
      const updatedProfile: UserProfile = {
        ...profile,
        mustChangePassword: false,
        passwordChangedOnFirstLogin: true,
        passwordUpdatedAt: new Date().toISOString()
      };

      const loginIdentifiers = Array.from(
        new Set(
          [
            localStorage.getItem('jam_remembered_identifier'),
            localStorage.getItem('jam_remembered_username'),
            (profile as any).prefixedUsername,
            profile.username,
            profile.phone,
            profile.email
          ].filter((v): v is string => Boolean(v && v.trim()))
        )
      );

      for (const ident of loginIdentifiers) {
        try {
          OfflineAuthService.saveCredentials(
            ident,
            normalizedNew,
            { uid, email: profile.email || auth.currentUser?.email || '' },
            updatedProfile
          );
        } catch {}
      }

      try {
        FirebaseProjectRouter.cacheUserSessionFast(updatedProfile);
      } catch {}

      inAppAlert('تم تحديث كلمة مرور الدخول بنجاح! يمكنك استخدامها الآن بأرقام عربية أو إنجليزية.', 'success');
      onPasswordUpdated(updatedProfile);
    } catch (err: any) {
      console.error('[OwnerFirstLoginPasswordModal] Password update failed:', err);
      setErrorMsg(err?.message || 'حدث خطأ أثناء تحديث كلمة المرور، يرجى المحاولة مرة أخرى.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[99980] flex items-center justify-center bg-[#040711]/95 backdrop-blur-md p-3 sm:p-5 overflow-y-auto select-none"
      dir="rtl"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.28, ease: 'easeOut' }}
        className="relative w-full max-w-md rounded-3xl border border-amber-400/35 bg-gradient-to-b from-[#0d172c] via-[#091122] to-[#040814] p-5 sm:p-7 shadow-[0_28px_80px_rgba(0,0,0,0.85)]"
      >
        {/* Header */}
        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center mb-3 shadow-[0_0_24px_rgba(245,158,11,0.2)]">
            <KeyRound className="w-8 h-8 text-amber-400" />
          </div>
          <h2 className="text-lg sm:text-xl font-black text-white">
            تحديث كلمة مرور الدخول
          </h2>
          <p className="mt-1.5 text-xs sm:text-[13px] text-slate-300 leading-relaxed">
            مرحباً <span className="text-amber-300 font-bold">{profile.shopName || profile.name || 'مالك المحل'}</span>،
            لحماية حساب متجرك عند تسجيل الدخول لأول مرة، يرجى تعيين كلمة مرور جديدة خاصة بك.
          </p>
        </div>

        {/* Clear Notice Banner: 6 Digits Arabic or English */}
        <div className="mb-4 rounded-2xl bg-cyan-500/10 border border-cyan-400/30 p-3.5 flex items-start gap-2.5 text-right">
          <Info className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
          <p className="text-[11.5px] sm:text-xs font-bold text-cyan-100 leading-relaxed">
            تنبيه: يجب أن تحتوي كلمة السر على <span className="text-amber-300">6 أرقام على الأقل</span>، ويمكنك كتابتها بالأرقام الإنجليزية (<span dir="ltr" className="font-mono">0-9</span>) أو العربية (<span className="font-mono">٠-٩</span>) — الأهم أن تكون نفس الرقم.
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Field 1: New Password */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-200 pr-1">
              أدخل كلمة المرور الجديدة
            </label>
            <div className="relative rounded-xl bg-slate-950/90 border border-slate-700/90 focus-within:border-amber-400 focus-within:ring-2 focus-within:ring-amber-400/25 transition-all">
              <div className="absolute right-3 top-1/2 -translate-y-1/2 text-amber-400/80 pointer-events-none">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type={showNewPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="مثال: 123456 أو ١٢٣٤٥٦"
                autoComplete="new-password"
                required
                className="w-full bg-transparent pr-10 pl-11 py-3 text-right text-sm sm:text-base font-bold text-white placeholder-slate-500 outline-none tracking-wider rounded-xl"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword(v => !v)}
                className="w-10 h-10 p-1 absolute left-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-300 flex items-center justify-center cursor-pointer"
                title={showNewPassword ? 'إخفاء' : 'إظهار'}
              >
                {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Field 2: Confirm New Password */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-200 pr-1">
              تأكيد كلمة المرور الجديدة مرة أخرى
            </label>
            <div className="relative rounded-xl bg-slate-950/90 border border-slate-700/90 focus-within:border-amber-400 focus-within:ring-2 focus-within:ring-amber-400/25 transition-all">
              <div className="absolute right-3 top-1/2 -translate-y-1/2 text-amber-400/80 pointer-events-none">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="أعد كتابة نفس كلمة المرور"
                autoComplete="new-password"
                required
                className="w-full bg-transparent pr-10 pl-11 py-3 text-right text-sm sm:text-base font-bold text-white placeholder-slate-500 outline-none tracking-wider rounded-xl"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(v => !v)}
                className="w-10 h-10 p-1 absolute left-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-300 flex items-center justify-center cursor-pointer"
                title={showConfirmPassword ? 'إخفاء' : 'إظهار'}
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Live Checklist */}
          <div className="rounded-xl bg-slate-900/70 border border-white/5 px-3.5 py-2.5 space-y-1.5">
            <div className={`flex items-center gap-2 text-[11.5px] font-bold ${hasSixDigits ? 'text-emerald-400' : 'text-slate-400'}`}>
              <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${hasSixDigits ? 'text-emerald-400' : 'text-slate-600'}`} />
              <span>تحتوي على 6 أرقام على الأقل (إنجليزي أو عربي) — الحالي: {digitCount}</span>
            </div>
            <div className={`flex items-center gap-2 text-[11.5px] font-bold ${isMatching ? 'text-emerald-400' : 'text-slate-400'}`}>
              <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${isMatching ? 'text-emerald-400' : 'text-slate-600'}`} />
              <span>تطابق كلمة المرور مع التأكيد</span>
            </div>
          </div>

          {/* Error Alert */}
          {errorMsg && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3.5 py-2.5 flex items-center gap-2 text-rose-200 text-xs font-bold">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/20 hover:brightness-105 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري حفظ كلمة المرور...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>حفظ كلمة المرور والدخول للنظام</span>
              </>
            )}
          </button>

          {/* Logout Fallback */}
          <button
            type="button"
            onClick={onLogout}
            disabled={isSaving}
            className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-400 hover:text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>تسجيل الخروج</span>
          </button>
        </form>
      </motion.div>
    </div>
  );
}
