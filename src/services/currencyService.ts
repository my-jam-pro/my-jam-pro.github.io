/**
 * 💱 JAM System Pro - Multi-Currency & Live Exchange Rate Service
 * Handles seamless real-time conversion between YER (ريال يمني), SAR (ريال سعودي), and USD (دولار أمريكي).
 * Provides immutable exchange snapshots for guest and commercial orders.
 */

import Big from 'big.js';

export type StandardCurrency = 'YER' | 'SAR' | 'USD';

export interface CurrencyConfig {
  code: StandardCurrency;
  symbol: string;
  nameAr: string;
  nameEn: string;
  flag: string;
  fractionDigits: number;
}

export const SUPPORTED_CURRENCIES: Record<StandardCurrency, CurrencyConfig> = {
  YER: {
    code: 'YER',
    symbol: 'ر.ي',
    nameAr: 'ريال يمني',
    nameEn: 'Yemeni Rial',
    flag: '🇾🇪',
    fractionDigits: 0
  },
  SAR: {
    code: 'SAR',
    symbol: 'ر.س',
    nameAr: 'ريال سعودي',
    nameEn: 'Saudi Riyal',
    flag: '🇸🇦',
    fractionDigits: 2
  },
  USD: {
    code: 'USD',
    symbol: '$',
    nameAr: 'دولار أمريكي',
    nameEn: 'US Dollar',
    flag: '🇺🇸',
    fractionDigits: 2
  }
};

/**
 * Standard baseline exchange rates against YER
 */
export const DEFAULT_FALLBACK_RATES: Record<string, { buy: number; sell: number }> = {
  YER: { buy: 1, sell: 1 },
  SAR: { buy: 140, sell: 140.5 },
  USD: { buy: 535, sell: 537 }
};

/**
 * Normalize any currency string to standard code ('YER' | 'SAR' | 'USD')
 */
export const normalizeCurrencyCode = (currencyStr?: string): StandardCurrency => {
  if (!currencyStr) return 'YER';
  const clean = currencyStr.trim().toUpperCase();
  if (clean === 'YER' || clean === 'ر.ي' || clean === 'ريال' || clean === 'ريال يمني') return 'YER';
  if (clean === 'SAR' || clean === 'ر.س' || clean === 'سعودي' || clean === 'ريال سعودي') return 'SAR';
  if (clean === 'USD' || clean === '$' || clean === 'دولار' || clean === 'دولار أمريكي') return 'USD';
  return 'YER';
};

/**
 * Return friendly currency symbol
 */
export const getCurrencySymbol = (currency?: string): string => {
  const norm = normalizeCurrencyCode(currency);
  return SUPPORTED_CURRENCIES[norm]?.symbol || 'ر.ي';
};

/**
 * Robust currency converter supporting custom shop rates or default fallbacks
 * Uses Big.js with roundHalfUp to eliminate IEEE-754 floating-point drift.
 */
export const convertCurrency = (
  amount: number, 
  from: string, 
  to: string, 
  rates?: Record<string, { buy: number; sell: number }> | null,
  type: 'buy' | 'sell' = 'sell'
): number => {
  if (!amount || isNaN(amount)) return 0;
  
  const fromCode = normalizeCurrencyCode(from);
  const toCode = normalizeCurrencyCode(to);
  const targetDigits = SUPPORTED_CURRENCIES[toCode]?.fractionDigits ?? 2;

  try {
    if (fromCode === toCode) {
      return parseFloat(new Big(amount).round(targetDigits, Big.roundHalfUp).toString());
    }

    const mergedRates = { ...DEFAULT_FALLBACK_RATES, ...(rates || {}) };

    // Convert from 'from' to base YER
    const rawFromRate = Number(mergedRates[fromCode]?.[type] || DEFAULT_FALLBACK_RATES[fromCode]?.[type] || 1);
    const fromRate = new Big(rawFromRate > 0 ? rawFromRate : 1);
    const amountInYER = fromCode === 'YER' ? new Big(amount) : new Big(amount).times(fromRate);

    // Convert from YER to 'to'
    const rawToRate = Number(mergedRates[toCode]?.[type] || DEFAULT_FALLBACK_RATES[toCode]?.[type] || 1);
    const toRate = new Big(rawToRate > 0 ? rawToRate : 1);
    const finalAmount = toCode === 'YER' ? amountInYER : amountInYER.div(toRate);

    return parseFloat(finalAmount.round(targetDigits, Big.roundHalfUp).toString());
  } catch {
    return Math.round(amount * 100) / 100;
  }
};

/**
 * Format currency amount with proper Arabic locale and currency symbol
 */
export const formatCurrency = (amount: number, currency: string = 'YER'): string => {
  const norm = normalizeCurrencyCode(currency);
  const config = SUPPORTED_CURRENCIES[norm] || SUPPORTED_CURRENCIES.YER;
  
  const formattedNumber = (amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: config.fractionDigits,
    maximumFractionDigits: config.fractionDigits
  });

  return `${formattedNumber} ${config.symbol}`;
};

/**
 * Create immutable currency snapshot for orders
 */
export const createOrderCurrencySnapshot = (
  selectedCurrency: StandardCurrency,
  shopBaseCurrency: StandardCurrency = 'YER',
  shopRates?: Record<string, { buy: number; sell: number }> | null
) => {
  const activeRates = { ...DEFAULT_FALLBACK_RATES, ...(shopRates || {}) };
  return {
    orderCurrency: selectedCurrency,
    shopBaseCurrency: shopBaseCurrency,
    exchangeRateUsed: selectedCurrency === 'YER' 
      ? 1 
      : activeRates[selectedCurrency]?.sell || DEFAULT_FALLBACK_RATES[selectedCurrency]?.sell || 1,
    snapshotTimestamp: Date.now()
  };
};
