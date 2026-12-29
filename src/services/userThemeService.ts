import { doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

export type UserThemeId = 'standard-white' | 'luxury-dark' | 'classic-warm';
export type UserThemeMode = UserThemeId;

export type UserAccentId = 'light-gold' | 'royal-blue' | 'emerald-teal' | 'gold-light' | 'ocean-blue' | 'emerald-green';

export interface UserIsolatedThemeConfig {
  themeId: UserThemeId;
  themeMode?: UserThemeMode;
  accentId: UserAccentId;
  primaryAccent?: 'gold-light' | 'ocean-blue' | 'emerald-green';
  fontContrast?: 'high' | 'normal';
  invoiceCleanWhite: boolean;
  fontScale?: number;
  updatedAt?: string;
}

export interface ThemePresetDefinition {
  id: UserThemeId;
  nameAr: string;
  subtitleAr: string;
  descriptionAr: string;
  isDark: boolean;
  previewBg: string;
  previewCard: string;
  previewHeader: string;
  previewText: string;
  previewAccent: string;
  vars: Record<string, string>;
}

export const ACCENT_PALETTES: Record<UserAccentId, { nameAr: string; primary: string; secondary: string; glow: string }> = {
  'light-gold': {
    nameAr: 'الذهبي المشرق المتوازن (الفاتح)',
    primary: '#DEB238',
    secondary: '#C99B24',
    glow: '#F2C94C'
  },
  'gold-light': {
    nameAr: 'الذهبي المشرق المتوازن (الفاتح)',
    primary: '#DEB238',
    secondary: '#C99B24',
    glow: '#F2C94C'
  },
  'royal-blue': {
    nameAr: 'الأزرق الرسمي القياسي',
    primary: '#2563EB',
    secondary: '#1D4ED8',
    glow: '#60A5FA'
  },
  'ocean-blue': {
    nameAr: 'الأزرق الرسمي القياسي',
    primary: '#2563EB',
    secondary: '#1D4ED8',
    glow: '#60A5FA'
  },
  'emerald-teal': {
    nameAr: 'الأخضر الزمردي المحاسبي',
    primary: '#059669',
    secondary: '#047857',
    glow: '#34D399'
  },
  'emerald-green': {
    nameAr: 'الأخضر الزمردي المحاسبي',
    primary: '#059669',
    secondary: '#047857',
    glow: '#34D399'
  }
};

export const USER_THEME_PRESETS: Record<UserThemeId, ThemePresetDefinition> = {
  'standard-white': {
    id: 'standard-white',
    nameAr: 'الثيم العادي (الأبيض القياسي)',
    subtitleAr: 'صفحات بيضاء نظيفة مثل البرامج المحاسبية القياسية',
    descriptionAr: 'خلفيات صفحات وفواتير وسندات وأدراج بيضاء ناصعة، مع خطوط وعناوين كحلية/سوداء واضحة وأزرار وشريط علوي متناسق تماماً.',
    isDark: false,
    previewBg: '#F8FAFC',
    previewCard: '#FFFFFF',
    previewHeader: '#FFFFFF',
    previewText: '#0F172A',
    previewAccent: '#2563EB',
    vars: {
      '--navy-950': '#F8FAFC',
      '--navy-900': '#FFFFFF',
      '--navy-800': '#E2E8F0',
      '--navy-700': '#CBD5E1',
      '--app-bg': '#F8FAFC',
      '--card-bg': '#FFFFFF',
      '--smoke-white': '#FFFFFF',
      '--sidebar-bg': '#FFFFFF',
      '--sidebar-text': '#0F172A',
      '--sidebar-icon': '#1E293B',
      '--header-bg': '#FFFFFF',
      '--header-text': '#0F172A',
      '--header-border': '#E2E8F0',
      '--clock-text': '#0F172A',
      '--report-bar-bg': '#F1F5F9',
      '--report-bar-text': '#0F172A',
      '--input-text': '#0F172A',
      '--input-bg': '#FFFFFF',
      '--input-border': '#CBD5E1',
      '--heading-color': '#0F172A',
      '--invoice-bg': '#FFFFFF',
      '--invoice-text': '#0F172A',
      '--invoice-border': '#CBD5E1',
      '--drawer-bg': '#FFFFFF',
      '--drawer-text': '#0F172A'
    }
  },
  'luxury-dark': {
    id: 'luxury-dark',
    nameAr: 'الثيم الداكن الفاخر (ذهبي فاتح متوازن)',
    subtitleAr: 'شريط علوي داكن فخم مع ذهبي فاتح مريح للعين',
    descriptionAr: 'خلفية داكنة عميقة تمنع إجهاد العين مع شريط علوي داكن متناسق، وتدرجات اللون الذهبي الفاتح المشرق للعناوين والأزرار.',
    isDark: true,
    previewBg: '#0B1120',
    previewCard: '#131C31',
    previewHeader: '#0F172A',
    previewText: '#F8FAFC',
    previewAccent: '#DEB238',
    vars: {
      '--navy-950': '#0B1120',
      '--navy-900': '#131C31',
      '--navy-800': '#1E293B',
      '--navy-700': '#334155',
      '--app-bg': '#0B1120',
      '--card-bg': '#131C31',
      '--smoke-white': '#0B1120',
      '--sidebar-bg': '#0F172A',
      '--sidebar-text': '#F8FAFC',
      '--sidebar-icon': '#E8C15A',
      '--header-bg': '#0F172A',
      '--header-text': '#F8FAFC',
      '--header-border': '#1E293B',
      '--clock-text': '#F8FAFC',
      '--report-bar-bg': '#131C31',
      '--report-bar-text': '#F8FAFC',
      '--input-text': '#FFFFFF',
      '--input-bg': '#131C31',
      '--input-border': '#334155',
      '--heading-color': '#F8FAFC',
      '--invoice-bg': '#131C31',
      '--invoice-text': '#F8FAFC',
      '--invoice-border': '#334155',
      '--drawer-bg': '#0F172A',
      '--drawer-text': '#F8FAFC'
    }
  },
  'classic-warm': {
    id: 'classic-warm',
    nameAr: 'الثيم الكلاسيكي الدافئ (ذهبي وعاجي)',
    subtitleAr: 'صفحات عاجية هادئة مع لمسات ذهبية فاتحة',
    descriptionAr: 'مزيج هادئ من اللون العاجي الفاتح والذهبي المشرق لبيئة عمل دافئة وواضحة في الفواتير والسندات.',
    isDark: false,
    previewBg: '#FAF8F5',
    previewCard: '#FFFFFF',
    previewHeader: '#FFFDF9',
    previewText: '#1C1917',
    previewAccent: '#D9A72E',
    vars: {
      '--navy-950': '#FAF8F5',
      '--navy-900': '#FFFFFF',
      '--navy-800': '#E7E0D6',
      '--navy-700': '#D6CEC2',
      '--app-bg': '#FAF8F5',
      '--card-bg': '#FFFFFF',
      '--smoke-white': '#FFFFFF',
      '--sidebar-bg': '#FFFDF9',
      '--sidebar-text': '#1C1917',
      '--sidebar-icon': '#C99B24',
      '--header-bg': '#FFFDF9',
      '--header-text': '#1C1917',
      '--header-border': '#E7E0D6',
      '--clock-text': '#1C1917',
      '--report-bar-bg': '#F5F0E6',
      '--report-bar-text': '#1C1917',
      '--input-text': '#1C1917',
      '--input-bg': '#FFFFFF',
      '--input-border': '#D6CEC2',
      '--heading-color': '#1C1917',
      '--invoice-bg': '#FFFFFF',
      '--invoice-text': '#1C1917',
      '--invoice-border': '#E7E0D6',
      '--drawer-bg': '#FFFFFF',
      '--drawer-text': '#1C1917'
    }
  }
};

const DEFAULT_THEME_CONFIG: UserIsolatedThemeConfig = {
  themeId: 'luxury-dark',
  themeMode: 'luxury-dark',
  accentId: 'light-gold',
  primaryAccent: 'gold-light',
  fontContrast: 'high',
  invoiceCleanWhite: true,
  fontScale: 100
};

class UserThemeService {
  private getStorageKey(uid?: string | null): string {
    const cleanUid = (uid || '').trim() || 'guest';
    return `jam_isolated_user_theme_v2_${cleanUid}`;
  }

  private normalizeConfig(raw?: Partial<UserIsolatedThemeConfig> | null): UserIsolatedThemeConfig {
    const resolvedThemeId: UserThemeId =
      (raw?.themeId && USER_THEME_PRESETS[raw.themeId] ? raw.themeId : undefined) ||
      (raw?.themeMode && USER_THEME_PRESETS[raw.themeMode] ? raw.themeMode : undefined) ||
      DEFAULT_THEME_CONFIG.themeId;

    const rawAccent = (raw?.accentId || raw?.primaryAccent || DEFAULT_THEME_CONFIG.accentId) as UserAccentId;
    const resolvedAccentId: UserAccentId = ACCENT_PALETTES[rawAccent] ? rawAccent : 'light-gold';
    const resolvedPrimaryAccent: 'gold-light' | 'ocean-blue' | 'emerald-green' =
      resolvedAccentId === 'royal-blue' || resolvedAccentId === 'ocean-blue'
        ? 'ocean-blue'
        : resolvedAccentId === 'emerald-teal' || resolvedAccentId === 'emerald-green'
        ? 'emerald-green'
        : 'gold-light';

    return {
      ...DEFAULT_THEME_CONFIG,
      ...(raw || {}),
      themeId: resolvedThemeId,
      themeMode: resolvedThemeId,
      accentId: resolvedAccentId,
      primaryAccent: resolvedPrimaryAccent,
      fontContrast: raw?.fontContrast || 'high',
      invoiceCleanWhite: raw?.invoiceCleanWhite !== undefined ? raw.invoiceCleanWhite : true
    };
  }

  /**
   * Load isolated theme config for a specific user UID
   */
  public getUserThemeConfig(uid?: string | null, profileData?: any): UserIsolatedThemeConfig {
    if (typeof window === 'undefined') return DEFAULT_THEME_CONFIG;

    // 1. Check isolated local storage for this specific UID first
    try {
      const savedRaw = localStorage.getItem(this.getStorageKey(uid));
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        if (parsed && (USER_THEME_PRESETS[parsed.themeId as UserThemeId] || USER_THEME_PRESETS[parsed.themeMode as UserThemeId])) {
          return this.normalizeConfig(parsed);
        }
      }
    } catch (e) {}

    // 2. Check user profile document fields (isolated per user in Firestore users/{uid})
    if (profileData?.isolatedThemeConfig) {
      const cfg = this.normalizeConfig(profileData.isolatedThemeConfig);
      try {
        localStorage.setItem(this.getStorageKey(uid), JSON.stringify(cfg));
      } catch (e) {}
      return cfg;
    }

    if (profileData?.preferredThemeId && USER_THEME_PRESETS[profileData.preferredThemeId as UserThemeId]) {
      return this.normalizeConfig({
        themeId: profileData.preferredThemeId as UserThemeId
      });
    }

    return DEFAULT_THEME_CONFIG;
  }

  /**
   * Alias for getUserThemeConfig used by UserThemeSettingsCard
   */
  public getUserTheme(uid?: string | null, profileData?: any): UserIsolatedThemeConfig {
    return this.getUserThemeConfig(uid, profileData);
  }

  /**
   * Apply user's isolated theme directly to DOM variables and classes
   */
  public applyUserTheme(uid?: string | null, config?: Partial<UserIsolatedThemeConfig>, profileData?: any): UserIsolatedThemeConfig {
    const current = this.getUserThemeConfig(uid, profileData);
    const merged = this.normalizeConfig({
      ...current,
      ...(config || {}),
      themeId: (config?.themeId || config?.themeMode || current.themeId) as UserThemeId,
      accentId: (config?.accentId || config?.primaryAccent || current.accentId) as UserAccentId
    });

    const preset = USER_THEME_PRESETS[merged.themeId] || USER_THEME_PRESETS['luxury-dark'];
    const accent = ACCENT_PALETTES[merged.accentId] || ACCENT_PALETTES['light-gold'];

    if (typeof document !== 'undefined') {
      const root = document.documentElement;

      // Toggle dark class and theme data attributes cleanly
      if (preset.isDark) {
        root.classList.add('dark');
        root.classList.remove('theme-standard-white', 'theme-classic-warm');
        root.classList.add('theme-luxury-dark');
      } else {
        root.classList.remove('dark');
        root.classList.remove('theme-luxury-dark', 'theme-standard-white', 'theme-classic-warm');
        root.classList.add(`theme-${preset.id}`);
      }

      root.setAttribute('data-user-theme', preset.id);
      root.setAttribute('data-user-accent', merged.accentId);
      root.setAttribute('data-invoice-clean', merged.invoiceCleanWhite ? 'true' : 'false');

      // Apply preset CSS variables
      Object.entries(preset.vars).forEach(([varName, value]) => {
        root.style.setProperty(varName, value);
      });

      // Apply lightened gold or chosen accent
      root.style.setProperty('--brand-primary', accent.primary);
      root.style.setProperty('--brand-secondary', accent.secondary);
      root.style.setProperty('--color-royal-gold', '#DEB238');
      root.style.setProperty('--color-gold-glow', '#F2C94C');
    }

    if (typeof window !== 'undefined' && uid) {
      try {
        localStorage.setItem(this.getStorageKey(uid), JSON.stringify(merged));
      } catch (e) {}
    }

    return merged;
  }

  /**
   * Save isolated theme preference for this specific user (in localStorage and Firestore users/{uid})
   */
  public async saveUserThemePreference(
    uid: string | undefined | null,
    config: Partial<UserIsolatedThemeConfig>,
    profileData?: any
  ): Promise<UserIsolatedThemeConfig> {
    const applied = this.applyUserTheme(uid, config, profileData);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('jam:user-theme-changed', {
        detail: { uid, config: applied }
      }));
    }

    if (uid && uid !== 'guest' && uid !== 'system') {
      try {
        await setDoc(doc(db, 'users', uid), {
          isolatedThemeConfig: {
            ...applied,
            updatedAt: new Date().toISOString()
          },
          preferredThemeId: applied.themeId,
          visualTheme: applied.themeId === 'luxury-dark' ? 'dark' : 'light'
        }, { merge: true });
      } catch (e) {
        console.warn('Theme saved locally for user; cloud sync deferred:', e);
      }
    }

    return applied;
  }

  /**
   * Alias for saveUserThemePreference used by UserThemeSettingsCard
   */
  public async saveUserTheme(
    uid: string | undefined | null,
    patch: Partial<UserIsolatedThemeConfig>,
    profileData?: any
  ): Promise<UserIsolatedThemeConfig> {
    return this.saveUserThemePreference(uid, patch, profileData);
  }
}

export const userThemeService = new UserThemeService();
