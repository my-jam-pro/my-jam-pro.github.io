import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { MultiDatabaseRouter } from './MultiDatabaseRouter';
import { StrictPrecisionEngine } from './StrictPrecisionEngine';

export interface CreditCheckResult {
  allowed: boolean;
  currentDebt: number;
  creditLimit: number;
  availableCredit: number;
  codeValid: boolean;
  message: string;
  agingSummary?: CustomerDebtAgingReport;
  earlyWarningTriggered?: boolean;
  warningSeverity?: 'nominal' | 'warning' | 'critical';
}

export interface CreditProfile {
  accountId: string;
  accountName: string;
  creditLimit: number; // Maximum allowed debt limit
  currentDebt: number; // Current outstanding balance
  securityCode?: string; // Authorized verification pin/code
  isBlocked?: boolean;
}

export interface CustomerDebtAgingReport {
  customerId: string;
  customerName: string;
  customerPhone: string;
  totalDebt: number;
  creditLimit: number;
  utilizationPercent: number;
  bucket0to30: number;
  bucket30to60: number;
  bucket60to90: number;
  bucket90Plus: number;
  oldestDebtDays: number;
  isOverCreditLimit: boolean;
  hasCriticalOverdue90Plus: boolean;
  riskLevel: 'nominal' | 'warning' | 'critical';
}

export interface InvoiceWacSnapshot {
  lockedExchangeRate: number;
  currency: string;
  totalRevenueInInvoiceCurrency: number;
  totalWeightedCostInInvoiceCurrency: number;
  netProfitInInvoiceCurrency: number;
  netProfitInBaseCurrency: number;
  itemSnapshots: Array<{
    itemId: string;
    itemName: string;
    quantity: number;
    saleUnitPrice: number;
    weightedAverageCost: number;
    lineNetProfit: number;
    lockedExchangeRate: number;
  }>;
}

class CreditGuardEngineService {
  /**
   * حساب شرائح أعمار الديون للعميل (0-30، 30-60، +90 يوم) مع فحص السقف الائتماني
   */
  public calculateCustomerDebtAging(
    customer: {
      id: string;
      name: string;
      phone?: string;
      debt?: number;
      creditLimit?: number;
      createdAt?: any;
      updatedAt?: any;
    },
    customerCreditSales: Array<{
      id?: string;
      total?: number;
      amount?: number;
      paidAmount?: number;
      paymentMethod?: string;
      createdAt?: any;
      date?: any;
    }> = []
  ): CustomerDebtAgingReport {
    const totalDebt = Math.max(0, Number(customer.debt || 0));
    const creditLimit = Math.max(0, Number(customer.creditLimit || 500000));
    const utilizationPercent = creditLimit > 0 ? Math.min(999, Math.round((totalDebt / creditLimit) * 100)) : 0;

    let bucket0to30 = 0;
    let bucket30to60 = 0;
    let bucket60to90 = 0;
    let bucket90Plus = 0;
    let oldestDebtDays = 0;
    const nowMs = Date.now();

    if (totalDebt > 0 && customerCreditSales.length > 0) {
      // Sort credit sales from newest to oldest to match remaining unpaid balance (FIFO aging)
      const sortedSales = [...customerCreditSales]
        .filter(s => !s.paymentMethod || s.paymentMethod === 'debt' || s.paymentMethod === 'credit')
        .sort((a, b) => {
          const tA = this.extractTimestampMs(a.createdAt || a.date);
          const tB = this.extractTimestampMs(b.createdAt || b.date);
          return tB - tA;
        });

      let remainingToAllocate = totalDebt;
      for (const sale of sortedSales) {
        if (remainingToAllocate <= 0) break;
        const saleUnpaid = Math.max(0, Number(sale.total || sale.amount || 0) - Number(sale.paidAmount || 0));
        if (saleUnpaid <= 0) continue;

        const allocated = Math.min(remainingToAllocate, saleUnpaid);
        const saleTimeMs = this.extractTimestampMs(sale.createdAt || sale.date);
        const ageDays = Math.max(0, Math.floor((nowMs - saleTimeMs) / (1000 * 60 * 60 * 24)));

        if (ageDays > oldestDebtDays) oldestDebtDays = ageDays;

        if (ageDays <= 30) {
          bucket0to30 += allocated;
        } else if (ageDays <= 60) {
          bucket30to60 += allocated;
        } else if (ageDays <= 90) {
          bucket60to90 += allocated;
        } else {
          bucket90Plus += allocated;
        }

        remainingToAllocate -= allocated;
      }

      // If any residual debt wasn't matched to individual invoices, classify by customer's updatedAt/createdAt age
      if (remainingToAllocate > 0) {
        const fallbackTimeMs = this.extractTimestampMs(customer.updatedAt || customer.createdAt);
        const fallbackDays = Math.max(0, Math.floor((nowMs - fallbackTimeMs) / (1000 * 60 * 60 * 24)));
        if (fallbackDays > oldestDebtDays) oldestDebtDays = fallbackDays;

        if (fallbackDays <= 30) {
          bucket0to30 += remainingToAllocate;
        } else if (fallbackDays <= 60) {
          bucket30to60 += remainingToAllocate;
        } else if (fallbackDays <= 90) {
          bucket60to90 += remainingToAllocate;
        } else {
          bucket90Plus += remainingToAllocate;
        }
      }
    } else if (totalDebt > 0) {
      // Estimate aging when invoice history is not passed in memory
      const refTimeMs = this.extractTimestampMs(customer.updatedAt || customer.createdAt);
      const ageDays = Math.max(0, Math.floor((nowMs - refTimeMs) / (1000 * 60 * 60 * 24)));
      oldestDebtDays = ageDays;

      if (ageDays <= 30) {
        bucket0to30 = totalDebt;
      } else if (ageDays <= 60) {
        bucket30to60 = totalDebt;
      } else if (ageDays <= 90) {
        bucket60to90 = totalDebt;
      } else {
        bucket90Plus = totalDebt;
      }
    }

    const isOverCreditLimit = creditLimit > 0 && totalDebt > creditLimit;
    const hasCriticalOverdue90Plus = bucket90Plus > 0 || bucket60to90 > 0;

    let riskLevel: 'nominal' | 'warning' | 'critical' = 'nominal';
    if (isOverCreditLimit || bucket90Plus > 0) {
      riskLevel = 'critical';
    } else if (utilizationPercent >= 80 || bucket30to60 > 0 || bucket60to90 > 0) {
      riskLevel = 'warning';
    }

    return {
      customerId: customer.id,
      customerName: customer.name || 'عميل',
      customerPhone: customer.phone || '',
      totalDebt: StrictPrecisionEngine.roundCommercial(totalDebt),
      creditLimit: StrictPrecisionEngine.roundCommercial(creditLimit),
      utilizationPercent,
      bucket0to30: StrictPrecisionEngine.roundCommercial(bucket0to30),
      bucket30to60: StrictPrecisionEngine.roundCommercial(bucket30to60),
      bucket60to90: StrictPrecisionEngine.roundCommercial(bucket60to90),
      bucket90Plus: StrictPrecisionEngine.roundCommercial(bucket90Plus + bucket60to90),
      oldestDebtDays,
      isOverCreditLimit,
      hasCriticalOverdue90Plus,
      riskLevel
    };
  }

  /**
   * فحص الإنذار المبكر للبيع الآجل عند اقتراب أو تجاوز السقف الائتماني أو وجود ديون متأخرة (+90 يوم)
   */
  public evaluateEarlyCreditWarning(
    customer: {
      id: string;
      name: string;
      phone?: string;
      debt?: number;
      creditLimit?: number;
      createdAt?: any;
      updatedAt?: any;
    } | null,
    newInvoiceAmount: number,
    customerCreditSales: any[] = []
  ): {
    shouldWarn: boolean;
    requiresManagerApproval: boolean;
    severity: 'nominal' | 'warning' | 'critical';
    title: string;
    message: string;
    aging: CustomerDebtAgingReport | null;
    projectedDebt: number;
    excessAmount: number;
  } {
    if (!customer) {
      return {
        shouldWarn: false,
        requiresManagerApproval: false,
        severity: 'nominal',
        title: '',
        message: '',
        aging: null,
        projectedDebt: 0,
        excessAmount: 0
      };
    }

    const aging = this.calculateCustomerDebtAging(customer, customerCreditSales);
    const projectedDebt = StrictPrecisionEngine.add(aging.totalDebt, Math.max(0, newInvoiceAmount));
    const excessAmount = Math.max(0, StrictPrecisionEngine.subtract(projectedDebt, aging.creditLimit));
    const projectedUtilization = aging.creditLimit > 0 ? Math.round((projectedDebt / aging.creditLimit) * 100) : 0;

    if (excessAmount > 0 || aging.bucket90Plus > 0) {
      const reasons: string[] = [];
      if (excessAmount > 0) {
        reasons.push(`تجاوز السقف الائتماني بمقدار ${excessAmount.toLocaleString()} ر.ي (الرصيد المتوقع: ${projectedDebt.toLocaleString()} من أصل ${aging.creditLimit.toLocaleString()})`);
      }
      if (aging.bucket90Plus > 0) {
        reasons.push(`وجود مديونية متأخرة (+90 يوم) بقيمة ${aging.bucket90Plus.toLocaleString()} ر.ي`);
      }
      return {
        shouldWarn: true,
        requiresManagerApproval: true,
        severity: 'critical',
        title: 'إنذار ائتماني حرج — تجاوز السقف أو أعمار الديون (+90 يوم)',
        message: reasons.join(' · '),
        aging,
        projectedDebt,
        excessAmount
      };
    }

    if (projectedUtilization >= 80 || aging.bucket30to60 > 0) {
      return {
        shouldWarn: true,
        requiresManagerApproval: false,
        severity: 'warning',
        title: 'تنبيه مبكر للسقف الائتماني وأعمار الديون',
        message: `العميل يستهلك ${projectedUtilization}% من السقف الائتماني${aging.bucket30to60 > 0 ? ` · مديونية (30-60 يوم): ${aging.bucket30to60.toLocaleString()} ر.ي` : ''}`,
        aging,
        projectedDebt,
        excessAmount: 0
      };
    }

    return {
      shouldWarn: false,
      requiresManagerApproval: false,
      severity: 'nominal',
      title: 'الوضع الائتماني سليم',
      message: `الرصيد المتاح ضمن السقف: ${Math.max(0, aging.creditLimit - projectedDebt).toLocaleString()} ر.ي`,
      aging,
      projectedDebt,
      excessAmount: 0
    };
  }

  /**
   * حساب صافي الربح اللحظي بناءً على التكلفة المتوسطة المرجحة (WAC) وتثبيت سعر الصرف وقت الفاتورة
   */
  public calculateInvoiceWacProfitAndSnapshot(params: {
    items: Array<{
      id: string;
      name: string;
      quantity: number;
      price: number;
      cost?: number;
      weightedAverageCost?: number;
      selectedUnit?: { name: string; factor: number; price: number; cost: number };
      saleType?: string;
      replacementPrice?: number;
    }>;
    discount?: number;
    currency?: string;
    exchangeRate?: number;
    isReturn?: boolean;
  }): InvoiceWacSnapshot {
    const { items, discount = 0, currency = 'YER', exchangeRate = 1, isReturn = false } = params;
    const lockedRate = Number(exchangeRate) > 0 ? Number(exchangeRate) : 1;

    let grossRevenue = 0;
    let totalWeightedCost = 0;

    const itemSnapshots = items.map(item => {
      const qty = Math.max(0, Number(item.quantity || 1));
      const unitPrice = item.selectedUnit
        ? Number(item.selectedUnit.price || 0)
        : (item.saleType === 'replacement' && item.replacementPrice ? Number(item.replacementPrice) : Number(item.price || 0));

      // Prefer Weighted Average Cost (WAC) if present, otherwise standard cost
      const baseItemWac = Number((item as any).weightedAverageCost ?? item.cost ?? 0);
      const unitWac = item.selectedUnit
        ? Number(item.selectedUnit.cost || baseItemWac * Number(item.selectedUnit.factor || 1))
        : baseItemWac;

      const lineRev = StrictPrecisionEngine.multiply(unitPrice, qty);
      const lineCost = StrictPrecisionEngine.multiply(unitWac, qty);
      const lineProfit = isReturn
        ? StrictPrecisionEngine.subtract(lineCost, lineRev)
        : StrictPrecisionEngine.subtract(lineRev, lineCost);

      grossRevenue = StrictPrecisionEngine.add(grossRevenue, lineRev);
      totalWeightedCost = StrictPrecisionEngine.add(totalWeightedCost, lineCost);

      return {
        itemId: item.id,
        itemName: item.name,
        quantity: qty,
        saleUnitPrice: StrictPrecisionEngine.roundCommercial(unitPrice),
        weightedAverageCost: StrictPrecisionEngine.roundCommercial(unitWac),
        lineNetProfit: StrictPrecisionEngine.roundCommercial(lineProfit),
        lockedExchangeRate: lockedRate
      };
    });

    const netRevenue = Math.max(0, StrictPrecisionEngine.subtract(grossRevenue, Number(discount || 0)));
    const netProfitInInvoiceCurrency = isReturn
      ? StrictPrecisionEngine.subtract(totalWeightedCost, netRevenue)
      : StrictPrecisionEngine.subtract(netRevenue, totalWeightedCost);
    const netProfitInBaseCurrency = StrictPrecisionEngine.multiply(netProfitInInvoiceCurrency, lockedRate);

    return {
      lockedExchangeRate: lockedRate,
      currency,
      totalRevenueInInvoiceCurrency: StrictPrecisionEngine.roundCommercial(netRevenue),
      totalWeightedCostInInvoiceCurrency: StrictPrecisionEngine.roundCommercial(totalWeightedCost),
      netProfitInInvoiceCurrency: StrictPrecisionEngine.roundCommercial(netProfitInInvoiceCurrency),
      netProfitInBaseCurrency: StrictPrecisionEngine.roundCommercial(netProfitInBaseCurrency),
      itemSnapshots
    };
  }

  private extractTimestampMs(val: any): number {
    if (!val) return Date.now();
    if (typeof val === 'number') return val;
    if (typeof val?.toDate === 'function') return val.toDate().getTime();
    if (typeof val?.seconds === 'number') return val.seconds * 1000;
    const parsed = new Date(val).getTime();
    return Number.isNaN(parsed) ? Date.now() : parsed;
  }

  /**
   * Perform instantaneous 0ms credit limit & security code verification
   */
  public async verifyTransactionCredit(params: {
    accountId: string;
    transactionAmount: number;
    securityCode?: string;
    storeId?: string;
  }): Promise<CreditCheckResult> {
    const { accountId, transactionAmount, securityCode, storeId } = params;

    try {
      const targetDb = storeId ? MultiDatabaseRouter.getStoreDb(storeId) : MultiDatabaseRouter.getPrimaryDb();
      const accountRef = doc(targetDb, 'accounts', accountId);
      const accountSnap = await getDoc(accountRef);

      if (!accountSnap.exists()) {
        const customerRef = doc(targetDb, 'customers', accountId);
        const customerSnap = await getDoc(customerRef);

        if (!customerSnap.exists()) {
          return {
            allowed: true,
            currentDebt: 0,
            creditLimit: 1000000,
            availableCredit: 1000000,
            codeValid: true,
            message: 'حساب جديد - تم السماح بالمعاملة ضمن السقف الافتراضي'
          };
        }

        const custData = customerSnap.data();
        const currentDebt = Number(custData.balance || custData.totalDebt || custData.debt || 0);
        const creditLimit = Number(custData.creditLimit || 500000);
        const savedCode = custData.securityCode || custData.pinCode;

        return this.evaluateLimits({
          currentDebt,
          creditLimit,
          transactionAmount,
          securityCode,
          savedCode,
          isBlocked: custData.isBlocked || custData.status === 'suspended'
        });
      }

      const accData = accountSnap.data();
      const currentDebt = Number(accData.balance || accData.currentDebt || accData.debt || 0);
      const creditLimit = Number(accData.creditLimit || accData.maxDebtLimit || 1000000);
      const savedCode = accData.securityCode || accData.pinCode;

      return this.evaluateLimits({
        currentDebt,
        creditLimit,
        transactionAmount,
        securityCode,
        savedCode,
        isBlocked: accData.isBlocked || accData.status === 'suspended'
      });

    } catch (error) {
      console.warn('⚠️ [CreditGuard] Credit check query failed, using safe fallback:', error);
      const isLarge = transactionAmount > 5000000;
      return {
        allowed: !isLarge,
        currentDebt: 0,
        creditLimit: 5000000,
        availableCredit: 5000000 - transactionAmount,
        codeValid: true,
        message: !isLarge ? 'تم القبول عبر المحرك الاحتياطي المباشر' : 'المبلغ يتجاوز حد الأمان التلقائي'
      };
    }
  }

  private evaluateLimits(params: {
    currentDebt: number;
    creditLimit: number;
    transactionAmount: number;
    securityCode?: string;
    savedCode?: string;
    isBlocked?: boolean;
  }): CreditCheckResult {
    const { currentDebt, creditLimit, transactionAmount, securityCode, savedCode, isBlocked } = params;

    if (isBlocked) {
      return {
        allowed: false,
        currentDebt,
        creditLimit,
        availableCredit: 0,
        codeValid: false,
        message: '⛔ الحساب موقوف حالياً بقرار من إدارة المبيعات',
        earlyWarningTriggered: true,
        warningSeverity: 'critical'
      };
    }

    let codeValid = true;
    if (savedCode && securityCode) {
      if (String(savedCode).trim() !== String(securityCode).trim()) {
        return {
          allowed: false,
          currentDebt,
          creditLimit,
          availableCredit: Math.max(0, creditLimit - currentDebt),
          codeValid: false,
          message: '❌ شفرة الأمان الخاصة بالحساب غير صحيحة',
          earlyWarningTriggered: true,
          warningSeverity: 'critical'
        };
      }
    }

    const projectedDebt = currentDebt + transactionAmount;
    const availableCredit = creditLimit - currentDebt;

    if (projectedDebt > creditLimit) {
      const excess = projectedDebt - creditLimit;
      return {
        allowed: false,
        currentDebt,
        creditLimit,
        availableCredit: Math.max(0, availableCredit),
        codeValid: true,
        message: `⛔ المعاملة تتجاوز سقف الدين المحدد بـ (${excess.toLocaleString()} ريال). المتبقي المتاح: ${Math.max(0, availableCredit).toLocaleString()} ريال`,
        earlyWarningTriggered: true,
        warningSeverity: 'critical'
      };
    }

    return {
      allowed: true,
      currentDebt,
      creditLimit,
      availableCredit: availableCredit - transactionAmount,
      codeValid: true,
      message: '✅ المعاملة متوافقة تماماً مع سقف الدين والأمان',
      earlyWarningTriggered: projectedDebt >= creditLimit * 0.8,
      warningSeverity: projectedDebt >= creditLimit * 0.8 ? 'warning' : 'nominal'
    };
  }
}

export const CreditGuard = new CreditGuardEngineService();
