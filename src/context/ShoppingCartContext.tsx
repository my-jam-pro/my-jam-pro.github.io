import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';

export interface CartItem {
  productId: string;
  name: string;
  quantity: number;
  price: number;
  wholesalerId: string;
  wholesalerName: string;
  selectedColor?: string;
  maxStock: number;
  warrantyType?: 'none' | 'operational' | 'limited';
  warrantyDuration?: number; // in days
  compensationOption?: 'refund' | 'replace_same' | 'replace_other';
  imageUrl?: string;
  photos?: string[];
  category?: string;
}

export interface SupplierCartSummary {
  wholesalerId: string;
  wholesalerName: string;
  items: CartItem[];
  total: number;
  count: number;
  isActive: boolean;
}

interface ShoppingCartContextType {
  cart: CartItem[];
  activeWholesalerId: string | null;
  supplierCarts: Record<string, CartItem[]>;
  activeSupplierNotice: string | null;
  clearActiveSupplierNotice: () => void;
  setActiveWholesalerId: (wholesalerId: string) => void;
  addItem: (item: Omit<CartItem, 'quantity'> & { quantity?: number }) => void;
  updateQuantity: (productId: string, selectedColor: string | undefined, quantity: number) => void;
  removeItem: (productId: string, selectedColor: string | undefined) => void;
  clearCart: (wholesalerId?: string) => void;
  clearAllSupplierCarts: () => void;
  getCartTotal: () => number;
  getCartCount: () => number;
  getWholesalersInCart: () => { id: string; name: string }[];
  getAllSupplierCarts: () => SupplierCartSummary[];
  updateItemOptions: (
    productId: string,
    oldColor: string | undefined,
    updates: Partial<Pick<CartItem, 'selectedColor' | 'warrantyType' | 'warrantyDuration' | 'compensationOption' | 'price' | 'maxStock'>>
  ) => void;
}

const ShoppingCartContext = createContext<ShoppingCartContextType | undefined>(undefined);

export function ShoppingCartProvider({ children }: { children: React.ReactNode }) {
  // 🏢 Supplier-Scoped Isolated Carts: Record<wholesalerId, CartItem[]>
  const [supplierCarts, setSupplierCarts] = useState<Record<string, CartItem[]>>(() => {
    try {
      const savedMulti = localStorage.getItem('jam_b2b_supplier_carts');
      if (savedMulti) {
        return JSON.parse(savedMulti);
      }
      
      // Fallback migration from single cart
      const legacySaved = localStorage.getItem('jam_supplier_market_cart');
      if (legacySaved) {
        const legacyItems: CartItem[] = JSON.parse(legacySaved);
        if (Array.isArray(legacyItems) && legacyItems.length > 0) {
          const map: Record<string, CartItem[]> = {};
          legacyItems.forEach((it) => {
            const wid = it.wholesalerId || 'default_supplier';
            if (!map[wid]) map[wid] = [];
            map[wid].push(it);
          });
          return map;
        }
      }
      return {};
    } catch (e) {
      console.error('Failed to parse saved marketplace carts:', e);
      return {};
    }
  });

  // 🎯 Currently Active Wholesaler Id in Cart Context
  const [activeWholesalerId, setActiveWholesalerIdState] = useState<string | null>(() => {
    try {
      const savedActive = localStorage.getItem('jam_b2b_active_wholesaler_id');
      if (savedActive) return savedActive;
      const initialKeys = Object.keys(supplierCarts);
      return initialKeys.length > 0 ? initialKeys[0] : null;
    } catch {
      return null;
    }
  });

  // 🛡️ Watchdog Notification on Cross-Supplier Transition
  const [activeSupplierNotice, setActiveSupplierNotice] = useState<string | null>(null);

  // Sync supplier carts to isolated storage
  useEffect(() => {
    try {
      localStorage.setItem('jam_b2b_supplier_carts', JSON.stringify(supplierCarts));
      if (activeWholesalerId) {
        localStorage.setItem('jam_b2b_active_wholesaler_id', activeWholesalerId);
        // Also sync active cart to legacy key for any components reading directly
        const currentActiveItems = supplierCarts[activeWholesalerId] || [];
        localStorage.setItem('jam_supplier_market_cart', JSON.stringify(currentActiveItems));
      } else {
        localStorage.removeItem('jam_b2b_active_wholesaler_id');
        localStorage.setItem('jam_supplier_market_cart', JSON.stringify([]));
      }
    } catch (e) {
      console.error('Failed to persist supplier carts:', e);
    }
  }, [supplierCarts, activeWholesalerId]);

  // Derived active cart for the currently selected wholesaler
  const cart = useMemo<CartItem[]>(() => {
    if (!activeWholesalerId) {
      const firstSupplierWithItems = Object.keys(supplierCarts).find(
        (wid) => (supplierCarts[wid]?.length || 0) > 0
      );
      if (firstSupplierWithItems) {
        return supplierCarts[firstSupplierWithItems] || [];
      }
      return [];
    }
    return supplierCarts[activeWholesalerId] || [];
  }, [supplierCarts, activeWholesalerId]);

  const clearActiveSupplierNotice = () => {
    setActiveSupplierNotice(null);
  };

  const setActiveWholesalerId = (wholesalerId: string) => {
    setActiveWholesalerIdState(wholesalerId);
  };

  // 🛡️ Add Item with Multi-Supplier Isolation Guard
  const addItem = (item: Omit<CartItem, 'quantity'> & { quantity?: number }) => {
    const targetWholesalerId = item.wholesalerId || 'general_supplier';
    const targetWholesalerName = item.wholesalerName || 'المورد';
    const quantityToAdd = item.quantity ?? 1;

    // Detect switch from another supplier who has active items
    if (activeWholesalerId && activeWholesalerId !== targetWholesalerId) {
      const prevCartItems = supplierCarts[activeWholesalerId] || [];
      if (prevCartItems.length > 0) {
        const prevSupplierName = prevCartItems[0]?.wholesalerName || 'المورد السابق';
        // Watchdog notification: inform merchant that previous supplier's cart is safely preserved!
        setActiveSupplierNotice(
          `تم عزل وحفظ سلة (${prevSupplierName}) بأمان، وتفعيل سلة (${targetWholesalerName}) لمنع خلط الفواتير والطلبيات بين الموردين.`
        );
      }
    }

    setActiveWholesalerIdState(targetWholesalerId);

    setSupplierCarts((prev) => {
      const existingItems = prev[targetWholesalerId] ? [...prev[targetWholesalerId]] : [];
      const existingIndex = existingItems.findIndex(
        (i) => i.productId === item.productId && i.selectedColor === item.selectedColor
      );

      if (existingIndex !== -1) {
        const existingItem = existingItems[existingIndex];
        const newQuantity = Math.min(existingItem.quantity + quantityToAdd, item.maxStock);
        existingItems[existingIndex] = {
          ...existingItem,
          quantity: newQuantity,
        };
      } else {
        existingItems.push({
          ...item,
          quantity: Math.min(quantityToAdd, item.maxStock),
        });
      }

      return {
        ...prev,
        [targetWholesalerId]: existingItems,
      };
    });
  };

  const updateQuantity = (productId: string, selectedColor: string | undefined, quantity: number) => {
    if (!activeWholesalerId) return;

    setSupplierCarts((prev) => {
      const currentList = prev[activeWholesalerId] || [];
      const updated = currentList
        .map((item) => {
          if (item.productId === productId && item.selectedColor === selectedColor) {
            return { ...item, quantity: Math.max(1, Math.min(quantity, item.maxStock)) };
          }
          return item;
        })
        .filter((item) => item.quantity > 0);

      return {
        ...prev,
        [activeWholesalerId]: updated,
      };
    });
  };

  const removeItem = (productId: string, selectedColor: string | undefined) => {
    if (!activeWholesalerId) return;

    setSupplierCarts((prev) => {
      const currentList = prev[activeWholesalerId] || [];
      const filtered = currentList.filter(
        (item) => !(item.productId === productId && item.selectedColor === selectedColor)
      );

      const next = {
        ...prev,
        [activeWholesalerId]: filtered,
      };

      // If active cart becomes empty, check if another supplier has items
      if (filtered.length === 0) {
        const nextSupplierWithItems = Object.keys(next).find(
          (wid) => (next[wid]?.length || 0) > 0
        );
        if (nextSupplierWithItems) {
          setActiveWholesalerIdState(nextSupplierWithItems);
        }
      }

      return next;
    });
  };

  // Clears the active supplier's cart (or specified supplier's cart), keeping other suppliers' carts intact
  const clearCart = (targetWholesalerId?: string) => {
    const widToClear = targetWholesalerId || activeWholesalerId;
    if (!widToClear) return;

    setSupplierCarts((prev) => {
      const copy = { ...prev };
      delete copy[widToClear];

      // Switch active supplier if needed
      const remainingSuppliers = Object.keys(copy).filter(
        (wid) => (copy[wid]?.length || 0) > 0
      );
      if (remainingSuppliers.length > 0) {
        setActiveWholesalerIdState(remainingSuppliers[0]);
      } else {
        setActiveWholesalerIdState(null);
      }

      return copy;
    });
  };

  // Clears all carts across all suppliers
  const clearAllSupplierCarts = () => {
    setSupplierCarts({});
    setActiveWholesalerIdState(null);
  };

  const getCartTotal = () => {
    return cart.reduce((total, item) => total + item.price * item.quantity, 0);
  };

  const getCartCount = () => {
    return cart.reduce((count, item) => count + item.quantity, 0);
  };

  const getWholesalersInCart = () => {
    const list: { id: string; name: string }[] = [];
    cart.forEach((item) => {
      if (!list.some((w) => w.id === item.wholesalerId)) {
        list.push({ id: item.wholesalerId, name: item.wholesalerName });
      }
    });
    return list;
  };

  // Returns list of all suppliers that currently have active carts
  const getAllSupplierCarts = (): SupplierCartSummary[] => {
    return Object.keys(supplierCarts)
      .map((wid) => {
        const items = supplierCarts[wid] || [];
        const wholesalerName = items[0]?.wholesalerName || wid;
        const total = items.reduce((sum, it) => sum + it.price * it.quantity, 0);
        const count = items.reduce((sum, it) => sum + it.quantity, 0);
        return {
          wholesalerId: wid,
          wholesalerName,
          items,
          total,
          count,
          isActive: wid === activeWholesalerId,
        };
      })
      .filter((sc) => sc.count > 0);
  };

  const updateItemOptions = (
    productId: string,
    oldColor: string | undefined,
    updates: Partial<Pick<CartItem, 'selectedColor' | 'warrantyType' | 'warrantyDuration' | 'compensationOption' | 'price' | 'maxStock'>>
  ) => {
    if (!activeWholesalerId) return;

    setSupplierCarts((prev) => {
      const currentList = prev[activeWholesalerId] || [];
      const updated = currentList.map((item) => {
        if (item.productId === productId && item.selectedColor === oldColor) {
          return { ...item, ...updates };
        }
        return item;
      });

      return {
        ...prev,
        [activeWholesalerId]: updated,
      };
    });
  };

  return (
    <ShoppingCartContext.Provider
      value={{
        cart,
        activeWholesalerId,
        supplierCarts,
        activeSupplierNotice,
        clearActiveSupplierNotice,
        setActiveWholesalerId,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        clearAllSupplierCarts,
        getCartTotal,
        getCartCount,
        getWholesalersInCart,
        getAllSupplierCarts,
        updateItemOptions,
      }}
    >
      {children}
    </ShoppingCartContext.Provider>
  );
}

export function useShoppingCart() {
  const context = useContext(ShoppingCartContext);
  if (context === undefined) {
    throw new Error('useShoppingCart must be used within a ShoppingCartProvider');
  }
  return context;
}
