import React, { useState } from 'react';
import { Smartphone, Loader2, Check, AlertCircle, Building2 } from 'lucide-react';
import {
  ElectronicVoucherItem,
  ElectronicVoucherDeviceInfo,
  ElectronicVoucherOfferInfo,
  sendManualVoucherToStorePro,
  sendMerchantToMerchantVoucher
} from '../services/electronicVoucherService';

export interface SendToStoreProButtonProps {
  mode?: 'customer' | 'merchant';
  kind:
    | 'sale'
    | 'maintenance'
    | 'debt_payment'
    | 'offer'
    | 'linkage'
    | 'b2b_invoice'
    | 'b2b_payment'
    | 'b2b_return';
  voucherNo: string;
  title: string;
  summary: string;
  senderStoreId: string;
  senderShopName: string;
  senderPhone?: string;
  recipientPhone?: string;
  recipientName?: string;
  recipientStoreId?: string;
  totalAmount?: number;
  paidAmount?: number;
  remainingAmount?: number;
  currency?: string;
  paymentMethod?: string;
  items?: ElectronicVoucherItem[];
  deviceInfo?: ElectronicVoucherDeviceInfo;
  offerInfo?: ElectronicVoucherOfferInfo;
  notes?: string;
  sourceDocId?: string;
  compact?: boolean;
  className?: string;
  onSent?: (voucherId: string) => void;
}

export const SendToStoreProButton: React.FC<SendToStoreProButtonProps> = ({
  mode = 'customer',
  kind,
  voucherNo,
  title,
  summary,
  senderStoreId,
  senderShopName,
  senderPhone,
  recipientPhone: initialPhone,
  recipientName,
  recipientStoreId,
  totalAmount,
  paidAmount,
  remainingAmount,
  currency,
  paymentMethod,
  items,
  deviceInfo,
  offerInfo,
  notes,
  sourceDocId,
  compact = false,
  className = '',
  onSent,
}) => {
  const [phoneInput, setPhoneInput] = useState(initialPhone || '');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'not_registered' | 'error'>('idle');
  const [feedback, setFeedback] = useState<string | null>(null);

  const effectivePhone = (initialPhone || phoneInput || '').trim();

  const handleSend = async () => {
    if (status === 'sending') return;

    if (mode === 'customer' && !effectivePhone) {
      setStatus('error');
      setFeedback('أدخل رقم هاتف الزبون المسجّل في Store pro أولاً.');
      return;
    }

    setStatus('sending');
    setFeedback(null);

    if (mode === 'merchant') {
      const b2bKind =
        kind === 'b2b_invoice' || kind === 'b2b_payment' || kind === 'b2b_return' || kind === 'linkage'
          ? kind
          : kind === 'debt_payment'
          ? 'b2b_payment'
          : 'b2b_invoice';

      const res = await sendMerchantToMerchantVoucher({
        kind: b2bKind,
        voucherNo,
        title,
        summary,
        senderStoreId,
        senderShopName,
        senderPhone,
        recipientStoreId,
        recipientPhone: effectivePhone,
        recipientShopName: recipientName,
        totalAmount,
        paidAmount,
        remainingAmount,
        currency,
        paymentMethod,
        items,
        notes,
        sourceDocId,
      });

      if (res.success) {
        setStatus('sent');
        setFeedback(res.message);
        if (res.voucherId && onSent) onSent(res.voucherId);
      } else if (res.notRegistered) {
        setStatus('not_registered');
        setFeedback(res.message);
      } else {
        setStatus('error');
        setFeedback(res.message);
      }
      return;
    }

    const custKind =
      kind === 'maintenance' || kind === 'debt_payment' || kind === 'offer' || kind === 'linkage'
        ? kind
        : 'sale';

    const res = await sendManualVoucherToStorePro({
      kind: custKind,
      voucherNo,
      title,
      summary,
      senderStoreId,
      senderShopName,
      senderPhone,
      recipientPhone: effectivePhone,
      recipientName,
      totalAmount,
      paidAmount,
      remainingAmount,
      currency,
      paymentMethod,
      items,
      deviceInfo,
      offerInfo,
      notes,
      sourceDocId,
    });

    if (res.success) {
      setStatus('sent');
      setFeedback(res.message);
      if (res.voucherId && onSent) onSent(res.voucherId);
    } else if (res.notRegistered) {
      setStatus('not_registered');
      setFeedback(res.message);
    } else {
      setStatus('error');
      setFeedback(res.message);
    }
  };

  const buttonLabel =
    status === 'sending'
      ? mode === 'merchant'
        ? 'جارٍ الإرسال والمزامنة...'
        : 'جارٍ التحقق من حساب Store pro...'
      : status === 'sent'
      ? mode === 'merchant'
        ? 'تم الإرسال والمزامنة لحساب التاجر'
        : 'تم الإرسال إلى تطبيق Store pro'
      : mode === 'merchant'
      ? 'إرسال ومزامنة إلى تاجر Jam store'
      : 'إرسال السند إلى Store pro';

  return (
    <div className={`space-y-1.5 ${className}`} dir="rtl">
      {!initialPhone && !recipientStoreId && !compact && (
        <input
          type="tel"
          value={phoneInput}
          onChange={(e) => setPhoneInput(e.target.value)}
          placeholder={mode === 'merchant' ? 'رقم هاتف التاجر في Jam store...' : 'رقم هاتف الزبون المسجّل في Store pro...'}
          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400 font-mono"
          dir="ltr"
        />
      )}

      <button
        type="button"
        onClick={handleSend}
        disabled={status === 'sending'}
        className={`w-full ${
          compact ? 'py-2 px-3 text-[11px] min-h-[40px]' : 'py-2.5 px-3.5 text-xs min-h-[44px]'
        } rounded-xl font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
          status === 'sent'
            ? 'bg-emerald-600 text-white'
            : mode === 'merchant'
            ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
            : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
        } disabled:opacity-60`}
      >
        {status === 'sending' ? (
          <Loader2 size={15} className="animate-spin shrink-0" />
        ) : status === 'sent' ? (
          <Check size={15} className="shrink-0" />
        ) : mode === 'merchant' ? (
          <Building2 size={15} className="shrink-0" />
        ) : (
          <Smartphone size={15} className="shrink-0" />
        )}
        <span className="truncate">{buttonLabel}</span>
      </button>

      {feedback && (
        <div
          className={`flex items-start gap-1.5 text-[11px] font-semibold px-2.5 py-2 rounded-lg ${
            status === 'sent'
              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
              : status === 'not_registered'
              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
              : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
          }`}
        >
          {status === 'sent' ? (
            <Check size={14} className="shrink-0 mt-0.5" />
          ) : (
            <AlertCircle size={14} className="shrink-0 mt-0.5" />
          )}
          <span className="leading-snug">{feedback}</span>
        </div>
      )}
    </div>
  );
};

export default SendToStoreProButton;
