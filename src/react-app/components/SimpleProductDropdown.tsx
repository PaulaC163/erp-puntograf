import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Package, AlertTriangle } from 'lucide-react';

interface Product {
  id: number;
  name: string;
  price?: number;
  has_inventory?: number;
  stock_quantity?: number;
  stock_minimum?: number;
}

interface SimpleProductDropdownProps {
  value: string;
  products: Product[];
  onChange: (name: string, price?: number, productId?: number, stockInfo?: { hasInventory: boolean; stockQuantity: number }) => void;
  placeholder?: string;
  className?: string;
}

export default function SimpleProductDropdown({
  value,
  products,
  onChange,
  placeholder = '',
  className = '',
}: SimpleProductDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const isSelectingRef = useRef(false);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredProducts = products.filter(prod =>
    prod.name.toLowerCase().includes(value.toLowerCase())
  );

  const handleSelect = (product: Product) => {
    isSelectingRef.current = true;
    const stockInfo = product.has_inventory 
      ? { hasInventory: true, stockQuantity: product.stock_quantity || 0 }
      : undefined;
    onChange(product.name, product.price || 0, product.id, stockInfo);
    setIsOpen(false);
    
    setTimeout(() => {
      isSelectingRef.current = false;
    }, 100);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    // When typing freely, don't change the price (pass undefined)
    // Only clear price if the field is completely empty
    if (val.trim() === '') {
      onChange(val, 0, undefined, undefined);
    } else {
      onChange(val);
    }
    setIsOpen(true);
    setHighlightedIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      setHighlightedIndex(0);
      e.preventDefault();
      return;
    }

    if (!isOpen) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex(prev => 
          prev < filteredProducts.length - 1 ? prev + 1 : prev
        );
        break;
      
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex(prev => prev > 0 ? prev - 1 : 0);
        break;
      
      case 'Enter':
        e.preventDefault();
        if (highlightedIndex >= 0 && highlightedIndex < filteredProducts.length) {
          handleSelect(filteredProducts[highlightedIndex]);
        }
        break;
      
      case 'Escape':
        e.preventDefault();
        setIsOpen(false);
        setHighlightedIndex(-1);
        break;
      
      case 'Tab':
        setIsOpen(false);
        setHighlightedIndex(-1);
        break;
    }
  };

  const handleItemMouseDown = (e: React.MouseEvent, product: Product) => {
    e.preventDefault();
    e.stopPropagation();
    isSelectingRef.current = true;
    handleSelect(product);
  };

  const getStockBadge = (product: Product) => {
    if (!product.has_inventory) {
      return null;
    }
    
    const stock = product.stock_quantity || 0;
    const minimum = product.stock_minimum || 5;
    
    if (stock <= 0) {
      return (
        <span className="flex items-center gap-1 text-xs px-1.5 py-0.5 bg-red-100 text-red-700 rounded">
          <AlertTriangle className="w-3 h-3" />
          Agotado
        </span>
      );
    }
    
    if (stock <= minimum) {
      return (
        <span className="flex items-center gap-1 text-xs px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded">
          <Package className="w-3 h-3" />
          {stock} uds
        </span>
      );
    }
    
    return (
      <span className="flex items-center gap-1 text-xs px-1.5 py-0.5 bg-green-100 text-green-700 rounded">
        <Package className="w-3 h-3" />
        {stock} uds
      </span>
    );
  };

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <div className="relative">
        <input
          type="text"
          value={value}
          onChange={handleInputChange}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          className="w-full px-2 py-1 pr-6 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 text-sm"
          placeholder={placeholder}
        />
        <ChevronDown
          className="absolute right-1 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400 cursor-pointer"
          onClick={() => setIsOpen(!isOpen)}
        />
      </div>
      
      {isOpen && filteredProducts.length > 0 && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded shadow-lg max-h-60 overflow-y-auto">
          {filteredProducts.map((product, index) => (
            <div
              key={product.id}
              onMouseDown={(e) => handleItemMouseDown(e, product)}
              onMouseEnter={() => setHighlightedIndex(index)}
              className={`px-3 py-2 cursor-pointer text-sm select-none transition-colors ${
                index === highlightedIndex 
                  ? 'bg-blue-500 text-white' 
                  : 'hover:bg-blue-50'
              }`}
            >
              <div className="flex justify-between items-center gap-2">
                <span className="flex-1 truncate">{product.name}</span>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {getStockBadge(product)}
                  {product.price && product.price > 0 && (
                    <span className="text-gray-500 text-xs">
                      {new Intl.NumberFormat('es-CO', {
                        style: 'currency',
                        currency: 'COP',
                        minimumFractionDigits: 0,
                      }).format(product.price)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
