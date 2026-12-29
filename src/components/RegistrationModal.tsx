import React from 'react';
import SmartDualAccountModal from './SmartDualAccountModal';

interface RegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function RegistrationModal({ isOpen, onClose }: RegistrationModalProps) {
  if (!isOpen) return null;

  return (
    <SmartDualAccountModal
      isOpen={isOpen}
      onClose={onClose}
    />
  );
}
