import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface OrderItem {
  itemNumber: number;
  quantity: number;
  description: string;
  pinza: string;
  lineatura: string;
  hasDQ: boolean;
  hasC: boolean;
  hasM: boolean;
  hasY: boolean;
  hasK: boolean;
  hasGrayscale: boolean;
  hasPantone: boolean;
  pantoneCode: string;
  unitPrice: number;
  totalPrice: number;
}

interface OrderTabData {
  id: string;
  label: string;
  orderId: number | null;
  orderNumber: string;
  vendorName: string;
  clientName: string;
  clientNit: string;
  clientPhone: string;
  clientAddress: string;
  clientCity: string;
  observations: string;
  ivaPercentage: number;
  items: OrderItem[];
  isSaved: boolean;
}

interface OrderTabsContextType {
  tabs: OrderTabData[];
  activeTabId: string;
  createTab: () => void;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  updateTab: (tabId: string, data: Partial<OrderTabData>) => void;
  getActiveTab: () => OrderTabData | undefined;
}

const createEmptyItem = (itemNumber: number): OrderItem => ({
  itemNumber,
  quantity: 0,
  description: '',
  pinza: '',
  lineatura: '',
  hasDQ: false,
  hasC: false,
  hasM: false,
  hasY: false,
  hasK: false,
  hasGrayscale: false,
  hasPantone: false,
  pantoneCode: '',
  unitPrice: 0,
  totalPrice: 0,
});

const createEmptyTabData = (id: string, tabNumber: number): OrderTabData => ({
  id,
  label: `Orden ${tabNumber}`,
  orderId: null,
  orderNumber: '',
  vendorName: '',
  clientName: '',
  clientNit: '',
  clientPhone: '',
  clientAddress: '',
  clientCity: '',
  observations: '',
  ivaPercentage: 19,
  items: Array.from({ length: 8 }, (_, i) => createEmptyItem(i + 1)),
  isSaved: false,
});

const OrderTabsContext = createContext<OrderTabsContextType | undefined>(undefined);

const MAX_TABS = 6;
const STORAGE_KEY = 'puntograf_order_tabs';
const ACTIVE_TAB_KEY = 'puntograf_active_tab';

// Load tabs from localStorage
const loadTabsFromStorage = (): { tabs: OrderTabData[]; activeTabId: string } => {
  try {
    const savedTabs = localStorage.getItem(STORAGE_KEY);
    const savedActiveTab = localStorage.getItem(ACTIVE_TAB_KEY);
    
    if (savedTabs) {
      const tabs = JSON.parse(savedTabs);
      // Mantener TODAS las pestañas (guardadas y no guardadas) para no perder órdenes en edición
      if (tabs.length > 0) {
        const activeTabId = savedActiveTab && tabs.find((t: OrderTabData) => t.id === savedActiveTab)
          ? savedActiveTab
          : tabs[0].id;
        return { tabs, activeTabId };
      }
    }
  } catch (e) {
    console.error('Error loading tabs from storage:', e);
  }
  
  // Return default tab if nothing in storage
  const defaultTab = createEmptyTabData('tab-1', 1);
  return { tabs: [defaultTab], activeTabId: 'tab-1' };
};

// Save tabs to localStorage
const saveTabsToStorage = (tabs: OrderTabData[], activeTabId: string) => {
  try {
    // Guardar TODAS las pestañas para no perder órdenes en edición
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tabs));
    localStorage.setItem(ACTIVE_TAB_KEY, activeTabId);
  } catch (e) {
    console.error('Error saving tabs to storage:', e);
  }
};

export function OrderTabsProvider({ children }: { children: ReactNode }) {
  const [tabs, setTabs] = useState<OrderTabData[]>(() => {
    const { tabs } = loadTabsFromStorage();
    return tabs;
  });
  const [activeTabId, setActiveTabId] = useState<string>(() => {
    const { activeTabId } = loadTabsFromStorage();
    return activeTabId;
  });

  // Save to localStorage whenever tabs or activeTabId changes
  useEffect(() => {
    saveTabsToStorage(tabs, activeTabId);
  }, [tabs, activeTabId]);

  // Find the next available tab number (1-6)
  const getNextAvailableNumber = (currentTabs: OrderTabData[]): number | null => {
    const usedNumbers = currentTabs.map(t => parseInt(t.id.split('-')[1]));
    for (let i = 1; i <= MAX_TABS; i++) {
      if (!usedNumbers.includes(i)) return i;
    }
    return null;
  };

  // Check if a tab has any real data entered
  const isTabEmpty = (tab: OrderTabData): boolean => {
    // If saved (has order number), it's not empty
    if (tab.isSaved || tab.orderNumber) return false;
    // If has client name, not empty
    if (tab.clientName?.trim()) return false;
    // Check if any item has data
    const hasItemData = tab.items.some(item => 
      item.quantity > 0 || 
      item.description?.trim() || 
      item.unitPrice > 0
    );
    return !hasItemData;
  };

  const createTab = () => {
    setTabs(prev => {
      // Separar pestañas guardadas (órdenes siendo editadas) de las no guardadas
      const savedTabs = prev.filter(t => t.isSaved);
      const unsavedTabs = prev.filter(t => !t.isSaved);
      
      // Filtrar pestañas no guardadas vacías (sin datos)
      const unsavedWithData = unsavedTabs.filter(t => !isTabEmpty(t));
      
      // Contar total de pestañas activas (guardadas + no guardadas con datos)
      const totalActiveTabs = savedTabs.length + unsavedWithData.length;
      
      // Check max tabs limit
      if (totalActiveTabs >= MAX_TABS) {
        // No crear nueva, mantener las existentes
        return [...savedTabs, ...unsavedWithData].sort((a, b) => 
          parseInt(a.id.split('-')[1]) - parseInt(b.id.split('-')[1])
        );
      }
      
      // Get next available number considering ALL tabs (saved and unsaved)
      const allActiveTabs = [...savedTabs, ...unsavedWithData];
      const nextNumber = getNextAvailableNumber(allActiveTabs);
      if (nextNumber === null) {
        // Fallback: find any number 1-6 not in use
        const usedNumbers = allActiveTabs.map(t => parseInt(t.id.split('-')[1]));
        let fallbackNumber = 1;
        for (let i = 1; i <= MAX_TABS; i++) {
          if (!usedNumbers.includes(i)) {
            fallbackNumber = i;
            break;
          }
        }
        const newTab = createEmptyTabData(`tab-${fallbackNumber}`, fallbackNumber);
        const newTabs = [...savedTabs, ...unsavedWithData, newTab].sort((a, b) => 
          parseInt(a.id.split('-')[1]) - parseInt(b.id.split('-')[1])
        );
        setActiveTabId(newTab.id);
        return newTabs;
      }
      
      const newTab = createEmptyTabData(`tab-${nextNumber}`, nextNumber);
      // Mantener pestañas guardadas + no guardadas con datos + nueva
      const newTabs = [...savedTabs, ...unsavedWithData, newTab].sort((a, b) => 
        parseInt(a.id.split('-')[1]) - parseInt(b.id.split('-')[1])
      );
      setActiveTabId(newTab.id);
      return newTabs;
    });
  };

  const closeTab = (tabId: string) => {
    setTabs(prev => {
      const newTabs = prev.filter(t => t.id !== tabId);
      
      // If we're closing the active tab, switch to another one
      if (tabId === activeTabId && newTabs.length > 0) {
        const closedIndex = prev.findIndex(t => t.id === tabId);
        const newActiveIndex = Math.min(closedIndex, newTabs.length - 1);
        setActiveTabId(newTabs[newActiveIndex].id);
      }
      
      return newTabs;
    });
  };

  const setActiveTab = (tabId: string) => {
    setActiveTabId(tabId);
  };

  const updateTab = (tabId: string, data: Partial<OrderTabData>) => {
    setTabs(prev => prev.map(tab => {
      if (tab.id === tabId) {
        const updatedTab = { ...tab, ...data };
        // Update label based on client name or order number
        if (data.clientName !== undefined || data.orderNumber !== undefined) {
          const clientName = data.clientName ?? tab.clientName;
          const orderNumber = data.orderNumber ?? tab.orderNumber;
          if (orderNumber) {
            updatedTab.label = `#${orderNumber}${clientName ? ` - ${clientName.substring(0, 15)}` : ''}`;
          } else if (clientName) {
            updatedTab.label = clientName.substring(0, 20) || `Orden ${tabId.split('-')[1]}`;
          }
        }
        return updatedTab;
      }
      return tab;
    }));
  };

  const getActiveTab = () => {
    return tabs.find(t => t.id === activeTabId);
  };

  return (
    <OrderTabsContext.Provider value={{
      tabs,
      activeTabId,
      createTab,
      closeTab,
      setActiveTab,
      updateTab,
      getActiveTab,
    }}>
      {children}
    </OrderTabsContext.Provider>
  );
}

export function useOrderTabs() {
  const context = useContext(OrderTabsContext);
  if (context === undefined) {
    throw new Error('useOrderTabs must be used within an OrderTabsProvider');
  }
  return context;
}
