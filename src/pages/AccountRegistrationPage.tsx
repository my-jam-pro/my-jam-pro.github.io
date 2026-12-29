import React from 'react';
import { useNavigate } from 'react-router-dom';
import SmartDualAccountModal from '../components/SmartDualAccountModal';

interface AccountRegistrationPageProps {
  profile?: any;
}

/**
 * يعرض سند اعتماد وتسجيل الحسابات الميدانية بتصميم السند الملموم (غير ملء الشاشة)
 */
export const AccountRegistrationPage: React.FC<AccountRegistrationPageProps> = ({ profile }) => {
  const navigate = useNavigate();

  return (
    <SmartDualAccountModal
      isOpen={true}
      onClose={() => {
        if (window.history.length > 1) {
          navigate(-1);
        } else {
          navigate('/dashboard');
        }
      }}
      registeringMerchantProfile={profile}
    />
  );
};

export default AccountRegistrationPage;
