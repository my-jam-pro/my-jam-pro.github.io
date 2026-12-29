import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { DashboardInstantModalAction } from '../components/PageHeaderShortcuts';

interface UniversalShortcutsOptions {
  onOpenGlobalAction?: (
    type: 'receive' | 'send' | 'custody' | 'voucher' | 'payment' | 'expense' | 'cheque' | 'daily_shift'
  ) => void;
  onToggleSmartAI?: () => void;
  onToggleKeyGen?: () => void;
  onToggleOrdersDrawer?: () => void;
  onToggleVaultModal?: () => void;
}

/**
 * ⌨️ محرك اختصارات لوحة المفاتيح الشامل في النظام (يعمل باللغتين العربية والإنجليزية عبر e.code و e.key)
 * يشمل: المذكرة، الدردشة، السوق، مشغل ميديا، سند، كشف، سلة، رصيد، تالف، مرتجع، مخزن، نشر ترويج، والمحاسب الذكي
 */
export function useJamUniversalKeyboardShortcuts({
  onOpenGlobalAction,
  onToggleSmartAI,
  onToggleKeyGen,
  onToggleOrdersDrawer,
  onToggleVaultModal
}: UniversalShortcutsOptions = {}) {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const triggerDashboardInstantModal = (modal: DashboardInstantModalAction) => {
      const cleanPath = (location.pathname || '').toLowerCase().replace(/\/+$/, '') || '/';
      if (cleanPath === '/' || cleanPath === '/dashboard') {
        window.dispatchEvent(
          new CustomEvent('jam:open-dashboard-instant-modal', {
            detail: { modal }
          })
        );
      } else {
        try {
          sessionStorage.setItem('jam_pending_dashboard_modal', modal);
        } catch (_) {}
        navigate('/dashboard');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const code = e.code || '';
      const key = (e.key || '').toLowerCase();

      // F1 أو Alt + / لفتح دليل اختصارات الكيبورد الشامل
      if (e.key === 'F1' || (e.altKey && (code === 'Slash' || key === '/' || key === '؟'))) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('jam:open-keyboard-guide'));
        return;
      }

      // 1. مفاتيح الوظائف العليا (F2 - F10)
      if (!e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
        if (e.key === 'F2') {
          e.preventDefault();
          triggerDashboardInstantModal('sale');
          return;
        }
        if (e.key === 'F3') {
          e.preventDefault();
          navigate('/inventory');
          return;
        }
        if (e.key === 'F4') {
          e.preventDefault();
          triggerDashboardInstantModal('customer_statement');
          return;
        }
        if (e.key === 'F6') {
          e.preventDefault();
          onOpenGlobalAction?.('voucher');
          return;
        }
        if (e.key === 'F7') {
          e.preventDefault();
          onOpenGlobalAction?.('payment');
          return;
        }
        if (e.key === 'F8') {
          e.preventDefault();
          onOpenGlobalAction?.('expense');
          return;
        }
        if (e.key === 'F9') {
          e.preventDefault();
          navigate('/market');
          return;
        }
        if (e.key === 'F10') {
          e.preventDefault();
          onToggleSmartAI?.();
          return;
        }
      }

      // 2. اختصارات Alt + حرف (تعمل حتى لو كان الكيبورد بالعربي عبر فحص e.code)
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        // المذكرة السريعة: Alt + K أو Alt + N
        if (code === 'KeyK' || key === 'k' || code === 'KeyN' || key === 'n') {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('toggle-jam-scratchpad'));
          return;
        }

        // الدردشة: Alt + C
        if (code === 'KeyC' || key === 'c') {
          e.preventDefault();
          navigate('/chat');
          return;
        }

        // السوق الموحد: Alt + M
        if (code === 'KeyM' || key === 'm') {
          e.preventDefault();
          navigate('/market');
          return;
        }

        // مشغل الميديا: Alt + Y أو Alt + U
        if (code === 'KeyY' || key === 'y' || code === 'KeyU' || key === 'u') {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('toggle-jam-media-player'));
          return;
        }

        // سند قبض / صرف مالي فوري: Alt + V
        if (code === 'KeyV' || key === 'v') {
          e.preventDefault();
          onOpenGlobalAction?.('voucher');
          return;
        }

        // سند بيع فوري: Alt + S
        if (code === 'KeyS' || key === 's') {
          e.preventDefault();
          triggerDashboardInstantModal('sale');
          return;
        }

        // سند خرج / مصروف فوري: Alt + E
        if (code === 'KeyE' || key === 'e') {
          e.preventDefault();
          onOpenGlobalAction?.('expense');
          return;
        }

        // سند شراء فوري: Alt + Q
        if (code === 'KeyQ' || key === 'q') {
          e.preventDefault();
          triggerDashboardInstantModal('purchase');
          return;
        }

        // كشف حساب فوري: Alt + A
        if (code === 'KeyA' || key === 'a') {
          e.preventDefault();
          triggerDashboardInstantModal('customer_statement');
          return;
        }

        // سلة الطلبات والمشتريات: Alt + B
        if (code === 'KeyB' || key === 'b') {
          e.preventDefault();
          onToggleOrdersDrawer?.();
          return;
        }

        // رصيد وباقات فوري: Alt + L
        if (code === 'KeyL' || key === 'l') {
          e.preventDefault();
          triggerDashboardInstantModal('balance');
          return;
        }

        // تالف وفاقد: Alt + D
        if (code === 'KeyD' || key === 'd') {
          e.preventDefault();
          navigate('/damaged');
          return;
        }

        // مرتجع وضمان RMA: Alt + R
        if (code === 'KeyR' || key === 'r') {
          e.preventDefault();
          navigate('/returns');
          return;
        }

        // مخزن وأصناف: Alt + I
        if (code === 'KeyI' || key === 'i') {
          e.preventDefault();
          navigate('/inventory');
          return;
        }

        // نشر ترويج وعروض الفيديو/السوق: Alt + P
        if (code === 'KeyP' || key === 'p') {
          e.preventDefault();
          navigate('/reels-manager');
          return;
        }

        // سند الفايدة والعجز (تسوية الدرج): Alt + W
        if (code === 'KeyW' || key === 'w') {
          e.preventDefault();
          onOpenGlobalAction?.('daily_shift');
          return;
        }

        // المحاسب الذكي: Alt + G
        if (code === 'KeyG' || key === 'g') {
          e.preventDefault();
          onToggleSmartAI?.();
          return;
        }

        // لوحة التحكم الرئيسية: Alt + H
        if (code === 'KeyH' || key === 'h') {
          e.preventDefault();
          navigate('/dashboard');
          return;
        }

        // الحوالات المصرفية: Alt + T
        if (code === 'KeyT' || key === 't') {
          e.preventDefault();
          navigate('/bank-transfers');
          return;
        }

        // سوق قطع الغيار والطلبات: Alt + O
        if (code === 'KeyO' || key === 'o') {
          e.preventDefault();
          navigate('/open-demand');
          return;
        }

        // الاختصارات الرقمية السريعة Alt + 1..9
        if (!isInputFocused) {
          switch (key) {
            case '1':
              e.preventDefault();
              navigate('/dashboard');
              break;
            case '2':
              e.preventDefault();
              navigate('/sales');
              break;
            case '3':
              e.preventDefault();
              navigate('/inventory');
              break;
            case '4':
              e.preventDefault();
              navigate('/customers');
              break;
            case '5':
              e.preventDefault();
              navigate('/suppliers');
              break;
            case '6':
              e.preventDefault();
              navigate('/accounting');
              break;
            case '7':
              e.preventDefault();
              navigate('/maintenance');
              break;
            case '8':
              e.preventDefault();
              navigate('/market');
              break;
            case '9':
              e.preventDefault();
              navigate('/settings');
              break;
            default:
              break;
          }
        }
      }

      // 3. اختصارات Ctrl + Shift للسندات
      if ((e.ctrlKey || e.metaKey) && e.shiftKey) {
        if (code === 'KeyS' || key === 's') {
          e.preventDefault();
          triggerDashboardInstantModal('sale');
        } else if (code === 'KeyV' || key === 'v') {
          e.preventDefault();
          onOpenGlobalAction?.('voucher');
        } else if (code === 'KeyE' || key === 'e') {
          e.preventDefault();
          onOpenGlobalAction?.('expense');
        } else if (code === 'KeyA' || key === 'a') {
          e.preventDefault();
          onToggleSmartAI?.();
        } else if (code === 'KeyK' || key === 'k') {
          e.preventDefault();
          onToggleKeyGen?.();
        } else if (code === 'KeyB' || key === 'b') {
          e.preventDefault();
          onToggleVaultModal?.();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    navigate,
    location.pathname,
    onOpenGlobalAction,
    onToggleSmartAI,
    onToggleKeyGen,
    onToggleOrdersDrawer,
    onToggleVaultModal
  ]);
}
