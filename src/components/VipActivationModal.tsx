import React from 'react';
import SmartDualAccountModal from './SmartDualAccountModal';

interface VipActivationModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: any;
}

/**
 * يفتح مباشرة القائمة المعتمدة لتسجيل الحسابات (تاجر ERP أو عميل مواطن) بتصميم السند المباشر
 * دون أي نافذة وسيطة ودون ملء الشاشة أو حجب ما خلفها.
 */
export default function VipActivationModal({ isOpen, onClose, profile }: VipActivationModalProps) {
  if (!isOpen) return null;

  return (
    <SmartDualAccountModal
      isOpen={isOpen}
      onClose={onClose}
      registeringMerchantProfile={profile}
    />
  );
}
