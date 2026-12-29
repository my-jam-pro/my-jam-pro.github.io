import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import {
  UnifiedNotificationChannelId,
  NotificationAudience,
  AppTargetId
} from './UnifiedNotificationService';

export const sendNotification = async (
  ownerId: string,
  title: string,
  message: string,
  type: 'info' | 'success' | 'warning' | 'error' = 'info',
  options?: {
    channelId?: UnifiedNotificationChannelId;
    audience?: NotificationAudience;
    targetApp?: AppTargetId;
    recipientUid?: string;
    customerPhone?: string;
  }
) => {
  try {
    const channelId = options?.channelId || 'ch_merchant_chats';
    const audience = options?.audience || (channelId.startsWith('ch_customer_') ? 'customer' : channelId.startsWith('ch_merchant_') ? 'merchant' : 'all');
    const targetApp = options?.targetApp || (audience === 'merchant' ? 'jam_store' : audience === 'customer' ? 'store_pro' : undefined);

    await addDoc(collection(db, 'notifications'), {
      ownerId,
      title,
      message,
      type,
      severity: type,
      channelId,
      audience,
      ...(targetApp ? { targetApp } : {}),
      ...(options?.recipientUid
        ? {
            recipientUid: options.recipientUid,
            userId: options.recipientUid,
            receiverId: options.recipientUid
          }
        : {}),
      ...(options?.customerPhone ? { customerPhone: options.customerPhone } : {}),
      read: false,
      createdAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Error sending notification:', error);
  }
};

