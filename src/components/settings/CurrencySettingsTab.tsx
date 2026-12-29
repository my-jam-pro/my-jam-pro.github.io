import React from 'react';
import { motion } from 'motion/react';
import { Coins, Calculator as CalculatorIcon, Loader2, Save } from 'lucide-react';
import PricingManager from '../PricingManager';
import { UserProfile } from '../../types';

interface CurrencySettingsTabProps {
  profile: UserProfile | null;
  shopSettings: any;
  setShopSettings: React.Dispatch<React.SetStateAction<any>>;
  currencySubTab: 'rates' | 'pricing';
  setCurrencySubTab: (tab: 'rates' | 'pricing') => void;
  saveSettings: () => void;
  isSaving: boolean;
}

export default function CurrencySettingsTab({
  profile,
  shopSettings,
  setShopSettings,
  currencySubTab,
  setCurrencySubTab,
  saveSettings,
  isSaving
}: CurrencySettingsTabProps) {
  return (
    <motion.div
      key="currency"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="space-y-6 md:space-y-8"
    >
      <div className="bg-white dark:bg-navy-800 p-5 md:p-6 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-brand-primary/10 text-brand-primary rounded-2xl flex items-center justify-center shrink-0">
            <Coins size={28} />
          </div>
          <div>
            <h3 className="text-lg md:text-xl font-black text-navy-900 dark:text-white">
              العملات والضريبة والتسعير
            </h3>
            <p className="text-xs text-gray-500 font-bold">
              العملة الرئيسية، أسعار الصرف المعتمدة (USD / SAR)، الضريبة، وقواعد التسعير الذكي
            </p>
          </div>
        </div>

        <div className="flex gap-2 p-1.5 bg-gray-100 dark:bg-navy-900 rounded-2xl border border-gray-200/60 dark:border-navy-700">
          <button
            type="button"
            onClick={() => setCurrencySubTab('rates')}
            className={`px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
              currencySubTab === 'rates'
                ? 'bg-brand-primary text-white shadow-sm'
                : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
            }`}
          >
            <Coins size={15} />
            العملات وأسعار الصرف والضريبة
          </button>
          <button
            type="button"
            onClick={() => setCurrencySubTab('pricing')}
            className={`px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
              currencySubTab === 'pricing'
                ? 'bg-brand-primary text-white shadow-sm'
                : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
            }`}
          >
            <CalculatorIcon size={15} />
            التسعير التلقائي للمخزون
          </button>
        </div>
      </div>

      {currencySubTab === 'rates' ? (
        <div className="card-glass p-6 md:p-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <h4 className="text-sm font-black text-gray-400 uppercase tracking-wider">
                اختيار العملة الرئيسية والضريبة
              </h4>
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="label-field">العملة الرئيسية للنظام والمحل</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: 'ر.ي (YER)', value: 'ر.ي', code: 'YER' },
                      { label: 'ر.س (SAR)', value: 'ر.س', code: 'SAR' },
                      { label: 'دولار (USD)', value: 'USD', code: 'USD' }
                    ].map((cur) => {
                      const isSelected =
                        shopSettings.currency === cur.value || shopSettings.primaryCurrency === cur.code;
                      return (
                        <button
                          key={cur.code}
                          type="button"
                          onClick={() =>
                            setShopSettings({
                              ...shopSettings,
                              currency: cur.value,
                              primaryCurrency: cur.code as 'YER' | 'SAR' | 'USD'
                            })
                          }
                          className={`py-3 rounded-xl font-black text-xs md:text-sm transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-brand-primary text-white border-brand-primary shadow-lg shadow-brand-primary/20'
                              : 'bg-navy-900/5 dark:bg-white/5 text-gray-500 border-transparent hover:bg-gray-100 dark:hover:bg-navy-800'
                          }`}
                        >
                          {cur.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="p-4 bg-orange-500/5 rounded-2xl border border-orange-500/10 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-black text-navy-900 dark:text-gray-100">تفعيل الضريبة (%)</p>
                    <p className="text-[10px] text-gray-500">تُضاف تلقائياً في الفواتير</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      step="0.1"
                      className="w-16 bg-white dark:bg-navy-800 border-none rounded-lg text-center font-bold text-sm py-1"
                      value={shopSettings.taxRate || 0}
                      onChange={(e) => setShopSettings({ ...shopSettings, taxRate: Number(e.target.value) })}
                    />
                    <button
                      type="button"
                      onClick={() => setShopSettings({ ...shopSettings, enableTax: !shopSettings.enableTax })}
                      className={`w-12 h-6 rounded-full transition-all relative cursor-pointer ${
                        shopSettings.enableTax ? 'bg-success' : 'bg-gray-300 dark:bg-navy-700'
                      }`}
                    >
                      <div
                        className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${
                          shopSettings.enableTax
                            ? document.dir === 'rtl'
                              ? 'left-7'
                              : 'right-7'
                            : document.dir === 'rtl'
                            ? 'left-1'
                            : 'right-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h4 className="text-sm font-black text-gray-400 uppercase tracking-wider">
                أسعار صرف العملات الأجنبية المعتمدة للمحل
              </h4>
              <div className="space-y-4">
                <div className="flex items-center gap-4 p-4 bg-white dark:bg-navy-900 rounded-2xl border border-blue-500/10">
                  <div className="w-12 h-12 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center font-black">
                    USD
                  </div>
                  <div className="flex-1">
                    <p className="text-[11px] font-bold text-gray-500 mb-1">
                      سعر صرف الدولار الأمريكي مقابل الريال اليمني
                    </p>
                    <input
                      type="number"
                      className="w-full bg-transparent font-black text-xl outline-none"
                      value={shopSettings.exchangeRates?.USD || 0}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setShopSettings({
                          ...shopSettings,
                          exchangeRates: { ...shopSettings.exchangeRates, USD: val },
                          currencyRates: {
                            ...(shopSettings.currencyRates || {
                              SAR_TO_YER: shopSettings.exchangeRates?.SAR || 140
                            }),
                            USD_TO_YER: val
                          }
                        });
                      }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-4 p-4 bg-white dark:bg-navy-900 rounded-2xl border border-success/10">
                  <div className="w-12 h-12 bg-success/10 text-success rounded-xl flex items-center justify-center font-black">
                    SAR
                  </div>
                  <div className="flex-1">
                    <p className="text-[11px] font-bold text-gray-500 mb-1">
                      سعر صرف الريال السعودي مقابل الريال اليمني
                    </p>
                    <input
                      type="number"
                      className="w-full bg-transparent font-black text-xl outline-none"
                      value={shopSettings.exchangeRates?.SAR || 0}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setShopSettings({
                          ...shopSettings,
                          exchangeRates: { ...shopSettings.exchangeRates, SAR: val },
                          currencyRates: {
                            ...(shopSettings.currencyRates || {
                              USD_TO_YER: shopSettings.exchangeRates?.USD || 530
                            }),
                            SAR_TO_YER: val
                          }
                        });
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="flex justify-end pt-4 border-t border-navy-700/10">
            <button
              type="button"
              onClick={saveSettings}
              disabled={isSaving}
              className="btn-primary px-10 py-4 flex items-center gap-3 cursor-pointer"
            >
              {isSaving ? <Loader2 className="animate-spin" size={20} /> : <Save size={20} />}
              حفظ واعتماد العملة وأسعار الصرف
            </button>
          </div>
        </div>
      ) : (
        <PricingManager
          profile={profile}
          shopSettings={shopSettings as any}
          setShopSettings={setShopSettings as any}
        />
      )}
    </motion.div>
  );
}
