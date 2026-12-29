import React, { useMemo, useState } from 'react';
import {
  Check,
  Eye,
  FileText,
  Lock,
  Printer,
  Save,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { UserProfile } from '../../types';
import { isActualStoreOwnerProfile } from '../../utils/jamStoreWorkspace';
import {
  CategoryTemplatePreference,
  DOCUMENT_CATEGORIES_META,
  DocumentTemplateCategory,
  PAPER_SIZES_META,
  PaperSizeId,
  ShopDocumentTemplatesConfig,
  TEMPLATE_DESIGNS_META,
  TemplateDesignId,
  buildBilingualDocumentHtml,
  buildSampleDocumentForCategory,
  normalizeDocumentTemplatesConfig,
  openUnifiedPrintPreview
} from '../../services/printTemplatesEngine';

interface PrintTemplatesStudioTabProps {
  profile: UserProfile | null;
  shopSettings: Record<string, any>;
  setShopSettings: React.Dispatch<React.SetStateAction<any>>;
  onSaveTemplates: () => Promise<void>;
  isSaving?: boolean;
}

export const PrintTemplatesStudioTab: React.FC<PrintTemplatesStudioTabProps> = ({
  profile,
  shopSettings,
  setShopSettings,
  onSaveTemplates,
  isSaving = false
}) => {
  const canEdit = useMemo(() => isActualStoreOwnerProfile(profile), [profile]);
  const [selectedCategory, setSelectedCategory] = useState<DocumentTemplateCategory>('sales');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const templatesConfig: ShopDocumentTemplatesConfig = useMemo(
    () => normalizeDocumentTemplatesConfig(shopSettings?.documentTemplates),
    [shopSettings?.documentTemplates]
  );

  const activeCategoryMeta = useMemo(
    () => DOCUMENT_CATEGORIES_META.find((c) => c.id === selectedCategory) || DOCUMENT_CATEGORIES_META[0],
    [selectedCategory]
  );

  const activePref: CategoryTemplatePreference = templatesConfig.categories[selectedCategory];

  const updateCategoryPref = (patch: Partial<CategoryTemplatePreference>) => {
    if (!canEdit) return;
    const nextConfig: ShopDocumentTemplatesConfig = {
      ...templatesConfig,
      updatedAt: Date.now(),
      updatedBy: profile?.name || profile?.email || 'owner',
      categories: {
        ...templatesConfig.categories,
        [selectedCategory]: {
          ...activePref,
          ...patch
        }
      }
    };
    setShopSettings((prev: any) => ({
      ...prev,
      documentTemplates: nextConfig
    }));
  };

  const updateIdentityField = (key: string, value: string) => {
    if (!canEdit) return;
    setShopSettings((prev: any) => ({
      ...prev,
      [key]: value
    }));
  };

  const samplePayload = useMemo(
    () => buildSampleDocumentForCategory(selectedCategory, shopSettings),
    [selectedCategory, shopSettings]
  );

  const livePreviewHtml = useMemo(
    () =>
      buildBilingualDocumentHtml(samplePayload, {
        identity: shopSettings,
        templateId: activePref.templateId,
        paperSize: activePref.paperSize
      }),
    [samplePayload, shopSettings, activePref.templateId, activePref.paperSize]
  );

  const handleOpenTemplatePreview = (tplId: TemplateDesignId) => {
    openUnifiedPrintPreview(samplePayload, {
      identity: shopSettings,
      templateId: tplId,
      paperSize: activePref.paperSize
    });
  };

  const handleSave = async () => {
    if (!canEdit) return;
    setSaveFeedback(null);
    await onSaveTemplates();
    setSaveFeedback('تم حفظ التصاميم وتعميمها لحظياً على حساب المالك وجميع موظفي المتجر.');
    setTimeout(() => setSaveFeedback(null), 4500);
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <FileText size={24} />
          </div>
          <div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              استوديو تصاميم وتصدير الفواتير والسندات والتقارير
            </h3>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
              اختر تصميمك المفضل من بين 3 قوالب احترافية ثنائية اللغة (عربي / إنجليزي) لكل نوع مستند مع مقاس الورق المناسب، ليُعمَّم فوراً على جميع الموظفين.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => handleOpenTemplatePreview(activePref.templateId)}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-black flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Eye size={16} />
            <span>معاينة وطباعة تجريبية</span>
          </button>

          {canEdit && (
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSave}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-black flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Save size={16} />
              <span>{isSaving ? 'جاري التعميم...' : 'حفظ وتعميم التصاميم للعمال'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Role Lock Banner for Non-Owner Staff */}
      {!canEdit && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-800 flex items-center gap-3">
          <Lock size={20} className="text-amber-600 dark:text-amber-400 shrink-0" />
          <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
            هذه الإعدادات مخصصة لصاحب المحل فقط. حسابك يطبق تلقائياً ولحظياً التصاميم ومقاسات الورق التي يعتمدها صاحب المحل.
          </div>
        </div>
      )}

      {saveFeedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 flex items-center gap-2.5 text-xs font-black text-emerald-800 dark:text-emerald-300">
          <ShieldCheck size={18} className="shrink-0" />
          <span>{saveFeedback}</span>
        </div>
      )}

      {/* Bilingual Header Identity Section */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-black text-slate-900 dark:text-white">
              ترويسة المستندات المزدوجة (العربي يمين • الشعار وسط • الإنجليزي يسار)
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              تظهر هذه البيانات تلقائياً في أعلى جميع الفواتير والسندات والتقارير المطبوعة والمصدّرة.
            </p>
          </div>
          {shopSettings?.shopLogo ? (
            <img
              src={shopSettings.shopLogo}
              alt="شعار المحل"
              className="w-12 h-12 rounded-xl object-contain border border-slate-200 dark:border-slate-700 bg-white p-1 shrink-0"
            />
          ) : null}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-[11px] font-black text-slate-600 dark:text-slate-300 mb-1">
              اسم المحل (بالعربية)
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={shopSettings?.shopName || ''}
              onChange={(e) => updateIdentityField('shopName', e.target.value)}
              placeholder="مثال: مركز النخبة للجوالات والصيانة"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black text-slate-600 dark:text-slate-300 mb-1">
              اسم المحل بالإنجليزية (English Shop Name)
            </label>
            <input
              type="text"
              dir="ltr"
              disabled={!canEdit}
              value={shopSettings?.shopNameEn || ''}
              onChange={(e) => updateIdentityField('shopNameEn', e.target.value)}
              placeholder="e.g. Al-Nukhbah Mobile & Maintenance Center"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black text-slate-600 dark:text-slate-300 mb-1">
              رقم الهاتف للتواصل
            </label>
            <input
              type="text"
              dir="ltr"
              disabled={!canEdit}
              value={shopSettings?.shopPhone || ''}
              onChange={(e) => updateIdentityField('shopPhone', e.target.value)}
              placeholder="777000000"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white tabular-nums disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black text-slate-600 dark:text-slate-300 mb-1">
              العنوان (بالعربية)
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={shopSettings?.shopAddress || ''}
              onChange={(e) => updateIdentityField('shopAddress', e.target.value)}
              placeholder="صنعاء - شارع تعز - جولة..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black text-slate-600 dark:text-slate-300 mb-1">
              العنوان بالإنجليزية (English Address)
            </label>
            <input
              type="text"
              dir="ltr"
              disabled={!canEdit}
              value={shopSettings?.shopAddressEn || ''}
              onChange={(e) => updateIdentityField('shopAddressEn', e.target.value)}
              placeholder="Sana'a - Main Commercial St."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black text-slate-600 dark:text-slate-300 mb-1">
              الرقم الضريبي / السجل التجاري
            </label>
            <input
              type="text"
              dir="ltr"
              disabled={!canEdit}
              value={shopSettings?.taxNumber || ''}
              onChange={(e) => updateIdentityField('taxNumber', e.target.value)}
              placeholder="CR / VAT Number"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white tabular-nums disabled:opacity-60"
            />
          </div>
        </div>
      </div>

      {/* 8 Document Categories Grid */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-black text-slate-900 dark:text-white">
            1. اختر نوع المستند لتخصيص تصميمه ومقاس ورقه (8 أقسام كاملة)
          </h4>
          <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400">
            8 Categories × 3 Templates
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          {DOCUMENT_CATEGORIES_META.map((cat) => {
            const pref = templatesConfig.categories[cat.id];
            const tplMeta = TEMPLATE_DESIGNS_META.find((t) => t.id === pref.templateId);
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`p-3 rounded-xl border text-right transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-emerald-600 dark:border-emerald-500'
                    : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-emerald-500/60'
                }`}
              >
                <div className="text-xs font-black leading-snug">{cat.labelAr}</div>
                <div
                  className={`text-[10px] font-bold mt-0.5 ${
                    isSelected ? 'text-slate-300 dark:text-emerald-100' : 'text-slate-400'
                  }`}
                  dir="ltr"
                >
                  {cat.labelEn}
                </div>
                <div
                  className={`mt-2 pt-2 border-t flex items-center justify-between text-[10px] font-black tabular-nums ${
                    isSelected
                      ? 'border-white/20 text-amber-300 dark:text-white'
                      : 'border-slate-100 dark:border-slate-800 text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  <span>{tplMeta?.nameAr}</span>
                  <span dir="ltr">{pref.paperSize}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Category Studio: 3 Templates + Paper Size + Live Embedded Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left Controls (7 cols) */}
        <div className="xl:col-span-7 space-y-5">
          {/* 3 Templates Picker */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles size={16} className="text-emerald-600" />
                  <span>2. اختر التصميم المعتمد لقسم: {activeCategoryMeta.labelAr}</span>
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {activeCategoryMeta.descriptionAr}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {TEMPLATE_DESIGNS_META.map((tpl, index) => {
                const isActive = activePref.templateId === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-all ${
                      isActive
                        ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60'
                    }`}
                  >
                    <div className="space-y-2.5">
                      {/* Clean Structural Mini-Preview */}
                      <div className="rounded-lg bg-white border border-slate-200 p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <div className="h-2 w-12 rounded-sm bg-slate-800" />
                          <div
                            className="w-5 h-5 rounded-md border border-slate-300"
                            style={{ backgroundColor: tpl.accentHex }}
                          />
                          <div className="h-2 w-12 rounded-sm bg-slate-400" />
                        </div>
                        <div
                          className="h-2.5 w-full rounded-sm"
                          style={{
                            backgroundColor:
                              tpl.id === 'modern_executive'
                                ? tpl.accentHex
                                : tpl.id === 'classic_official'
                                  ? '#e2e8f0'
                                  : '#f1f5f9'
                          }}
                        />
                        <div className="grid grid-cols-3 gap-1">
                          <div className="h-2 rounded-xs bg-slate-200" />
                          <div className="h-2 rounded-xs bg-slate-200" />
                          <div className="h-2 rounded-xs bg-slate-200" />
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          <div className="h-1.5 rounded-xs bg-slate-100" />
                          <div className="h-1.5 rounded-xs bg-slate-100" />
                          <div className="h-1.5 rounded-xs bg-slate-100" />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            نموذج {index + 1}: {tpl.nameAr}
                          </span>
                          {isActive && <Check size={15} className="text-emerald-600 shrink-0" />}
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                          {tpl.summaryAr}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => updateCategoryPref({ templateId: tpl.id })}
                        className={`flex-1 py-2 rounded-lg text-[11px] font-black transition-colors cursor-pointer disabled:opacity-60 ${
                          isActive
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white'
                        }`}
                      >
                        {isActive ? 'مُعتمد حالياً' : 'اعتماد التصميم'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenTemplatePreview(tpl.id)}
                        title="معاينة كاملة لهذا النموذج"
                        className="px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500 cursor-pointer"
                      >
                        <Eye size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Paper Size & Display Options */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Printer size={16} className="text-sky-600" />
              <span>3. مقاس الورق وخيارات الترويسة لقسم: {activeCategoryMeta.labelAr}</span>
            </h4>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {PAPER_SIZES_META.map((paper) => {
                const selected = activePref.paperSize === paper.id;
                return (
                  <button
                    key={paper.id}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => updateCategoryPref({ paperSize: paper.id as PaperSizeId })}
                    className={`p-3 rounded-xl border text-center transition-all cursor-pointer disabled:opacity-60 ${
                      selected
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-sky-500'
                    }`}
                  >
                    <div className="text-xs font-black">{paper.labelAr}</div>
                    <div
                      className={`text-[10px] font-mono mt-0.5 tabular-nums ${
                        selected ? 'text-sky-100' : 'text-slate-400'
                      }`}
                      dir="ltr"
                    >
                      {paper.dimText}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              {[
                { key: 'showEnglishHeader', label: 'الترويسة الإنجليزية' },
                { key: 'showLogo', label: 'إظهار شعار المحل' },
                { key: 'showSignatures', label: 'خانات التوقيع' },
                { key: 'showStamp', label: 'إظهار الختم الرسمي' }
              ].map((opt) => {
                const checked = Boolean((activePref as any)[opt.key]);
                return (
                  <label
                    key={opt.key}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      checked
                        ? 'border-emerald-500/60 bg-emerald-50/60 dark:bg-emerald-950/30 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={checked}
                      onChange={(e) => updateCategoryPref({ [opt.key]: e.target.checked })}
                      className="accent-emerald-600 w-4 h-4"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Live Embedded Preview (5 cols) */}
        <div className="xl:col-span-5 p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 text-white">
            <div>
              <div className="text-xs font-black">معاينة حية فورية ({activeCategoryMeta.labelAr})</div>
              <div className="text-[10px] text-slate-400 tabular-nums" dir="ltr">
                {activePref.paperSize} • {activePref.templateId}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleOpenTemplatePreview(activePref.templateId)}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black cursor-pointer"
            >
              تكبير وطباعة
            </button>
          </div>

          <div className="flex-1 min-h-[460px] rounded-xl bg-slate-800 p-3 flex justify-center overflow-auto">
            <iframe
              title={`live-preview-${selectedCategory}`}
              srcDoc={livePreviewHtml}
              className="bg-white rounded-lg border-0 shadow-xl transition-all"
              style={{
                width:
                  activePref.paperSize === '58mm'
                    ? '240px'
                    : activePref.paperSize === '80mm'
                      ? '320px'
                      : '100%',
                minHeight: '440px'
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default PrintTemplatesStudioTab;
