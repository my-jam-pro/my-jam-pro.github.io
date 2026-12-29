/**
 * 💹 liveExchangeRateService.ts
 * -------------------------------------------------------------------------
 * محرك أسعار الصرف الحية للريال السعودي والدولار الأمريكي (المحور الرابع)
 * - متوافق ومربوط مع محرك التسعير المزدوج (صنعاء / عدن)
 * - تحديث ومزامنة سحابية لأسعار الصرف دون تشويش
 */

import { LiveExchangeRateState } from '../types';
import { 
  currencyRateService, 
  DEFAULT_DUAL_CURRENCY_STATE, 
  SANAA_DEFAULT_RATES, 
  ADEN_DEFAULT_RATES 
} from './currencyRateService';

export const DEFAULT_MARKET_RATES: LiveExchangeRateState = DEFAULT_DUAL_CURRENCY_STATE;

/**
 * الاشتراك اللحظي بأسعار الصرف للمتجر مع التحديث عبر الإنترنت وتسعير صنعاء/عدن
 */
export function subscribeToLiveExchangeRates(
  ownerId: string, 
  callback: (rates: LiveExchangeRateState) => void
): () => void {
  return currencyRateService.subscribeRates(ownerId, callback);
}

/**
 * تحديث أسعار الصرف للمتجر وبثها لجميع الشاشات
 */
export async function updateStoreExchangeRates(
  ownerId: string, 
  updates: Partial<LiveExchangeRateState>
): Promise<void> {
  const current = currencyRateService.getCurrentRates();
  const targetRegion = updates.region || current.region || 'sanaa';

  await currencyRateService.updateRegionRates(ownerId, targetRegion, {
    sarBuy: updates.sarBuy,
    sarSell: updates.sarSell,
    usdBuy: updates.usdBuy,
    usdSell: updates.usdSell
  });
}

export { currencyRateService, SANAA_DEFAULT_RATES, ADEN_DEFAULT_RATES };
