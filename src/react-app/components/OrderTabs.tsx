import { Plus, X } from 'lucide-react';
import { useOrderTabs } from '@/react-app/contexts/OrderTabsContext';

export default function OrderTabs() {
  const { tabs, activeTabId, createTab, closeTab, setActiveTab } = useOrderTabs();

  return (
    <div className="flex items-center bg-gray-100 border-b border-gray-300 px-2 py-1 gap-1 overflow-x-auto no-print">
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className={`
            flex items-center gap-1 px-3 py-1.5 rounded-t-lg cursor-pointer
            transition-all duration-150 min-w-[120px] max-w-[200px] group
            ${activeTabId === tab.id 
              ? 'bg-white border-t border-l border-r border-gray-300 -mb-px text-blue-700 font-medium shadow-sm' 
              : 'bg-gray-200 hover:bg-gray-300 text-gray-600'
            }
          `}
          onClick={() => setActiveTab(tab.id)}
        >
          <span className="truncate text-sm flex-1">
            {tab.isSaved && <span className="text-green-600 mr-1">✓</span>}
            {!tab.isSaved && tab.clientName && <span className="text-orange-500 mr-1">●</span>}
            {tab.label}
          </span>
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (tab.isSaved || !tab.clientName) {
                closeTab(tab.id);
              } else {
                if (confirm('¿Cerrar esta orden sin guardar?')) {
                  closeTab(tab.id);
                }
              }
            }}
            className={`
              p-0.5 rounded hover:bg-gray-400/30 transition-colors
              ${activeTabId === tab.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}
            `}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
      
      {tabs.length < 6 && (
        <button
          onClick={createTab}
          className="flex items-center gap-1 px-3 py-1.5 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
          title="Nueva orden"
        >
          <Plus className="w-4 h-4" />
          <span className="text-sm">Nueva</span>
        </button>
      )}
    </div>
  );
}
