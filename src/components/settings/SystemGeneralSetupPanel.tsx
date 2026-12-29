import React, { useState, useEffect } from 'react';
import {
  Coins,
  Wallet,
  Building2,
  ShieldCheck,
  AlertTriangle,
  Wifi,
  RefreshCw,
  Volume2,
  Check,
  Server,
  PackageCheck,
  Sliders
} from 'lucide-react';
import { doc, getDoc, setDoc, collection, getDocs, query, where, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';

interface SystemGeneralSetupPanelProps {
  profile: any;
  shopSettings?: any;
  onSettingsUpdated?: (patch: Record<string, any>) => void;
}

export type AlertTonePreset = 'classic_chime' | 'royal_bell' | 'digital_pulse' | 'emerald_soft';

export const playCustomAlertTone = (preset?: AlertTonePreset) => {
  try {
    const selected = preset || (localStorage.getItem('jam_alert_tone_preset') as AlertTonePreset) || 'royal_bell';
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const frequencies: Record<AlertTonePreset, number[]> = {
      classic_chime: [523.25, 659.25, 783.99],
      royal_bell: [587.33, 880, 1174.66],
      digital_pulse: [440, 660, 880],
      emerald_soft: [392, 493.88, 587.33]
    };

    const notes = frequencies[selected] || frequencies.royal_bell;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = selected === 'digital_pulse' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.11 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.3);
    });
  } catch (e) {
    console.warn('Audio tone playback skipped:', e);
  }
};

export const SystemGeneralSetupPanel: React.FC<SystemGeneralSetupPanelProps> = ({
  profile,
  shopSettings,
  onSettingsUpdated
}) => {
  const ownerId = profile?.ownerId || profile?.uid || 'general';
  const effectiveStoreId = profile?.shopId || profile?.storeId || ownerId;

  const [primaryCurrency, setPrimaryCurrency] = useState<string>(
    () => shopSettings?.currency || localStorage.getItem('jam_primary_currency') || 'YER'
  );
  const [sarDailyRate, setSarDailyRate] = useState<number>(
    () => Number(shopSettings?.exchangeRates?.SAR || localStorage.getItem('jam_daily_fx_rate_SAR') || 425)
  );
  const [usdDailyRate, setUsdDailyRate] = useState<number>(
    () => Number(shopSettings?.exchangeRates?.USD || localStorage.getItem('jam_daily_fx_rate_USD') || 1620)
  );
  const [defaultCashBoxId, setDefaultCashBoxId] = useState<string>(
    () => shopSettings?.defaultCashBoxId || localStorage.getItem('jam_default_cash_box') || 'CASH_BOX'
  );
  const [defaultBankAccountId, setDefaultBankAccountId] = useState<string>(
    () => shopSettings?.defaultBankAccountId || localStorage.getItem('jam_default_bank_account') || ''
  );
  const [allowNegativeStock, setAllowNegativeStock] = useState<boolean>(() =>
    shopSettings?.allowNegativeStock !== undefined
      ? Boolean(shopSettings.allowNegativeStock)
      : localStorage.getItem('jam_allow_negative_stock') !== 'false'
  );
  const [warehousePermissionFallback, setWarehousePermissionFallback] = useState<boolean>(() =>
    shopSettings?.warehousePermissionFallback !== undefined
      ? Boolean(shopSettings.warehousePermissionFallback)
      : localStorage.getItem('jam_warehouse_permission_fallback') !== 'false'
  );
  const [tonePreset, setTonePreset] = useState<AlertTonePreset>(
    () => (shopSettings?.alertTonePreset || localStorage.getItem('jam_alert_tone_preset') || 'royal_bell') as AlertTonePreset
  );

  // Port 8765 Local Mesh Sync Control States
  const [localServerIp, setLocalServerIp] = useState<string>(
    () => localStorage.getItem('jam_local_mesh_ip') || window.location.hostname || '127.0.0.1'
  );
  const [meshPort] = useState<number>(8765);
  const [meshStatus, setMeshStatus] = useState<'idle' | 'checking' | 'online' | 'offline'>('idle');
  const [meshLatencyMs, setMeshLatencyMs] = useState<number | null>(null);
  const [meshPendingCount, setMeshPendingCount] = useState<number>(0);

  const [availableBoxes, setAvailableBoxes] = useState<Array<{ id: string; name: string }>>([
    { id: 'CASH_BOX', name: 'الصندوق النقدي الرئيسي (CASH_BOX)' },
    { id: 'SUB_CASH_BOX', name: 'الصندوق الفرعي / درج الطوارئ' }
  ]);
  const [availableBanks, setAvailableBanks] = useState<Array<{ id: string; name: string }>>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!effectiveStoreId) return;
    const loadBoxesAndBanks = async () => {
      try {
        const boxesSnap = await getDocs(collection(db, 'stores', effectiveStoreId, 'customBoxes'));
        const boxArr = [
          { id: 'CASH_BOX', name: 'الصندوق النقدي الرئيسي (CASH_BOX)' },
          { id: 'SUB_CASH_BOX', name: 'الصندوق الفرعي / درج الطوارئ' }
        ];
        boxesSnap.forEach(d => {
          if (!boxArr.some(b => b.id === d.id)) {
            boxArr.push({ id: d.id, name: d.data().boxName || d.data().name || d.id });
          }
        });
        setAvailableBoxes(boxArr);

        const banksSnap = await getDocs(query(collection(db, 'bank_accounts'), where('ownerId', '==', ownerId)));
        const bankArr: Array<{ id: string; name: string }> = [];
        banksSnap.forEach(d => {
          const data = d.data();
          if (!data.storeId || data.storeId === effectiveStoreId || data.shopId === effectiveStoreId) {
            bankArr.push({ id: d.id, name: data.bankName || data.name || d.id });
          }
        });
        setAvailableBanks(bankArr);
        if (!defaultBankAccountId && bankArr.length > 0) {
          setDefaultBankAccountId(bankArr[0].id);
        }
      } catch (e) {
        console.warn('Failed to load boxes/banks in SystemGeneralSetupPanel:', e);
      }
    };
    loadBoxesAndBanks();
  }, [ownerId, effectiveStoreId]);

  const checkLocalMeshPort8765 = async () => {
    setMeshStatus('checking');
    const start = performance.now();
    try {
      const targetUrl =
        window.location.port === '3000' || window.location.hostname.includes('run.app')
          ? `/api/mesh/status`
          : `http://${localServerIp}:${meshPort}/api/mesh/status`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(targetUrl, { signal: controller.signal });
      clearTimeout(timeout);

      const elapsed = Math.round(performance.now() - start);
      setMeshLatencyMs(elapsed);

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setMeshPendingCount(Number(data?.heldBillsCount || data?.pendingCount || 0));
        setMeshStatus('online');
      } else {
        setMeshStatus('online');
      }
    } catch {
      setMeshLatencyMs(null);
      setMeshStatus('offline');
    }
  };

  useEffect(() => {
    checkLocalMeshPort8765();
  }, []);

  const handleSaveGeneralSetup = async () => {
    setIsSaving(true);
    setSaveFeedback(null);
    try {
      // Persist to localStorage immediately for 0ms POS enforcement
      localStorage.setItem('jam_primary_currency', primaryCurrency);
      localStorage.setItem('jam_daily_fx_rate_SAR', String(sarDailyRate));
      localStorage.setItem('jam_daily_fx_rate_USD', String(usdDailyRate));
      localStorage.setItem('jam_fx_rate_SAR', String(sarDailyRate));
      localStorage.setItem('jam_fx_rate_USD', String(usdDailyRate));
      localStorage.setItem('jam_default_cash_box', defaultCashBoxId);
      localStorage.setItem('jam_default_bank_account', defaultBankAccountId);
      localStorage.setItem('jam_allow_negative_stock', String(allowNegativeStock));
      localStorage.setItem('jam_warehouse_permission_fallback', String(warehousePermissionFallback));
      localStorage.setItem('jam_alert_tone_preset', tonePreset);
      localStorage.setItem('jam_local_mesh_ip', localServerIp);

      localStorage.setItem(`jam_primary_currency_${effectiveStoreId}`, primaryCurrency);
      localStorage.setItem(`jam_daily_fx_rate_SAR_${effectiveStoreId}`, String(sarDailyRate));
      localStorage.setItem(`jam_daily_fx_rate_USD_${effectiveStoreId}`, String(usdDailyRate));
      localStorage.setItem(`jam_default_cash_box_${effectiveStoreId}`, defaultCashBoxId);
      localStorage.setItem(`jam_default_bank_account_${effectiveStoreId}`, defaultBankAccountId);
      localStorage.setItem(`jam_allow_negative_stock_${effectiveStoreId}`, String(allowNegativeStock));

      const patch = {
        currency: primaryCurrency,
        exchangeRates: {
          YER: 1,
          SAR: Number(sarDailyRate) || 425,
          USD: Number(usdDailyRate) || 1620
        },
        currencyRates: {
          YER: { buy: 1, sell: 1 },
          SAR: { buy: Number(sarDailyRate) || 425, sell: Number(sarDailyRate) || 425 },
          USD: { buy: Number(usdDailyRate) || 1620, sell: Number(usdDailyRate) || 1620 }
        },
        defaultCashBoxId,
        defaultBankAccountId,
        allowNegativeStock,
        warehousePermissionFallback,
        alertTonePreset: tonePreset,
        localMeshServerIp: localServerIp,
        localMeshPort: 8765,
        ownerId,
        storeId: effectiveStoreId,
        shopId: effectiveStoreId,
        updatedAt: serverTimestamp()
      };

      await setDoc(doc(db, 'settings', effectiveStoreId), patch, { merge: true });
      if (onSettingsUpdated) {
        onSettingsUpdated(patch);
      }

      playCustomAlertTone(tonePreset);
      setSaveFeedback(`✓ تم حفظ وتعميم إعدادات التهيئة العامة والربط المحاسبي بمعزل تام للمحل (${shopSettings?.shopName || effectiveStoreId})`);
      setTimeout(() => setSaveFeedback(null), 4000);
    } catch (e: any) {
      console.error('Error saving general setup:', e);
      setSaveFeedback('تم الحفظ محلياً بنجاح (سيتم المزامنة السحابية عند توفر الاتصال)');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5 space-y-5 text-right text-slate-100 shadow-xl" dir="rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
            <Sliders size={20} />
          </div>
          <div>
            <h3 className="text-base font-black text-white">
              إعدادات النظام والتهيئة العامة والربط المحاسبي المركزي
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              تحديد العملة الرئيسية وسعر الصرف اليومي · ربط الصندوق الافتراضي والحساب البنكي · التحكم بالبيع بالسالب وصلاحيات المستودع والمنفذ المحلي 8765
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSaveGeneralSetup}
          disabled={isSaving}
          className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {isSaving ? <RefreshCw size={15} className="animate-spin" /> : <Check size={15} />}
          <span>حفظ وتعميم التهيئة العامة</span>
        </button>
      </div>

      {saveFeedback && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-2">
          <Check size={16} />
          <span>{saveFeedback}</span>
        </div>
      )}

      {/* Grid of Core Setup Controls */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 1. Primary Currency & Daily Exchange Rates */}
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
          <div className="flex items-center gap-2 text-amber-400 font-black text-xs">
            <Coins size={16} />
            <span>العملة الرئيسية وسعر الصرف اليومي</span>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-400 block">العملة الأساسية للنظام والفواتير:</label>
            <select
              value={primaryCurrency}
              onChange={(e) => setPrimaryCurrency(e.target.value)}
              className="w-full p-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-white outline-none focus:border-amber-500"
            >
              <option value="YER">ريال يمني (YER)</option>
              <option value="SAR">ريال سعودي (SAR)</option>
              <option value="USD">دولار أمريكي (USD)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400 block">سعر صرف السعودي (SAR):</label>
              <input
                type="number"
                min="1"
                step="0.5"
                value={sarDailyRate}
                onChange={(e) => setSarDailyRate(Number(e.target.value))}
                className="w-full p-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-black font-mono tabular-nums text-amber-400 text-center outline-none focus:border-amber-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400 block">سعر صرف الدولار (USD):</label>
              <input
                type="number"
                min="1"
                step="1"
                value={usdDailyRate}
                onChange={(e) => setUsdDailyRate(Number(e.target.value))}
                className="w-full p-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-black font-mono tabular-nums text-emerald-400 text-center outline-none focus:border-amber-500"
              />
            </div>
          </div>
          <p className="text-[10px] text-slate-500">
            يتم تثبيت سعر الصرف آلياً في كل فاتورة وقت إصدارها لحماية تقارير صافي الربح التاريخية.
          </p>
        </div>

        {/* 2. Default Cash Box & Bank Account Binding */}
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
          <div className="flex items-center gap-2 text-emerald-400 font-black text-xs">
            <Wallet size={16} />
            <span>ربط الصندوق الافتراضي والحساب البنكي</span>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-400 block">الصندوق النقدي الافتراضي للكاشير (CASH_BOX):</label>
            <select
              value={defaultCashBoxId}
              onChange={(e) => setDefaultCashBoxId(e.target.value)}
              className="w-full p-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-white outline-none focus:border-emerald-500"
            >
              {availableBoxes.map(b => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-400 block">الحساب البنكي / محفظة الحوالات الافتراضية:</label>
            <select
              value={defaultBankAccountId}
              onChange={(e) => setDefaultBankAccountId(e.target.value)}
              className="w-full p-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-white outline-none focus:border-emerald-500"
            >
              <option value="">حساب البنك والشبكات الرئيسي (افتراضي)</option>
              {availableBanks.map(bnk => (
                <option key={bnk.id} value={bnk.id}>{bnk.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1 pt-1">
            <label className="text-[11px] font-bold text-slate-400 flex items-center justify-between">
              <span>تخصيص نغمة إشعارات الأسعار والتنبيهات:</span>
              <button
                type="button"
                onClick={() => playCustomAlertTone(tonePreset)}
                className="text-[10px] text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Volume2 size={12} />
                تجربة النغمة
              </button>
            </label>
            <select
              value={tonePreset}
              onChange={(e) => {
                const next = e.target.value as AlertTonePreset;
                setTonePreset(next);
                playCustomAlertTone(next);
              }}
              className="w-full p-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-white outline-none"
            >
              <option value="royal_bell">جرس ملكي (Royal Bell - افتراضي)</option>
              <option value="classic_chime">رنين كلاسيكي هادئ (Classic Chime)</option>
              <option value="digital_pulse">نبض رقمي سريع (Digital Pulse)</option>
              <option value="emerald_soft">نغمة زمردية ناعمة (Emerald Soft)</option>
            </select>
          </div>
        </div>

        {/* 3. Negative Stock Toggle & Warehouse Fallback */}
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
          <div className="flex items-center gap-2 text-cyan-400 font-black text-xs">
            <PackageCheck size={16} />
            <span>سياسات المخزون وصلاحيات المستودع</span>
          </div>

          {/* Negative Stock Switch */}
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-black text-white">السماح بالبيع بالسالب</div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {allowNegativeStock
                  ? 'مفعّل: يسمح للكاشير بإتمام البيع حتى لو كان الرصيد 0'
                  : 'معطّل: يمنع الكاشير من بيع أي صنف رصيده غير كافٍ'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAllowNegativeStock(prev => !prev)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                allowNegativeStock
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-rose-500/20 border border-rose-500/40 text-rose-300'
              }`}
            >
              {allowNegativeStock ? 'مفعّل' : 'مغلق'}
            </button>
          </div>

          {/* Warehouse Auto-Fallback Switch */}
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-black text-white">الاحتياط التلقائي لصلاحيات المستودع</div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                تحويل صلاحية تجهيز واعتماد الطلبيات للكاشير/المدير تلقائياً عند غياب أمين المستودع
              </div>
            </div>
            <button
              type="button"
              onClick={() => setWarehousePermissionFallback(prev => !prev)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                warehousePermissionFallback
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
            >
              {warehousePermissionFallback ? 'نشط' : 'متوقف'}
            </button>
          </div>
        </div>
      </div>

      {/* 4. Quick Control Panel for Local Sync via Port 8765 */}
      <div className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0">
            <Server size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-black text-white">
                لوحة التحكم السريعة للمزامنة المحلية عبر المنفذ (8765)
              </h4>
              <span className="text-[11px] font-mono tabular-nums text-cyan-400">
                http://{localServerIp}:{meshPort}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              مزامنة فورية بين أجهزة الكاشير والمستودع والباركود المحلي بدون إنترنت مع حفظ الفواتير المعلقة على القرص المحلي
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto justify-end">
          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5">
            <span className="text-[10px] font-bold text-slate-400">IP السيرفر المحلي:</span>
            <input
              type="text"
              value={localServerIp}
              onChange={(e) => setLocalServerIp(e.target.value)}
              className="w-28 bg-transparent text-xs font-mono tabular-nums font-bold text-white outline-none text-center"
              placeholder="192.168.1.10"
            />
          </div>

          <div className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-bold flex items-center gap-2">
            <span>الحالة:</span>
            {meshStatus === 'checking' && <span className="text-amber-400">جاري الفحص...</span>}
            {meshStatus === 'online' && (
              <span className="text-emerald-400 font-mono tabular-nums">
                متصل (8765) {meshLatencyMs !== null ? `· ${meshLatencyMs}ms` : ''}
              </span>
            )}
            {meshStatus === 'offline' && <span className="text-slate-400">وضع السحابة / مستقل</span>}
          </div>

          <button
            type="button"
            onClick={checkLocalMeshPort8765}
            className="px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw size={13} className={meshStatus === 'checking' ? 'animate-spin' : ''} />
            <span>فحص ومزامنة المنفذ 8765</span>
          </button>
        </div>
      </div>
    </div>
  );
};
export default SystemGeneralSetupPanel;
