import { useState, useRef, useEffect } from 'react';
import { Plus, ChevronDown } from 'lucide-react';

interface Product {
  id: number;
  name: string;
  price?: number;
}

interface ProductDropdownProps {
  value: string;
  products: Product[];
  onChange: (name: string, price: number) => void;
  onAddNew: (name: string, price: number) => void;
  placeholder?: string;
  className?: string;
}

export default function ProductDropdown({
  value,
  products,
  onChange,
  onAddNew,
  placeholder = '',
  className = '',
}: ProductDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState(value);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newProductName, setNewProductName] = useState('');
  const [newProductPrice, setNewProductPrice] = useState<number>(0);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setInputValue(value);
  }, [value]);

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
    prod.name.toLowerCase().includes(inputValue.toLowerCase())
  );

  const handleSelect = (product: Product) => {
    setInputValue(product.name);
    onChange(product.name, product.price || 0);
    setIsOpen(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputValue(val);
    onChange(val, 0);
    setIsOpen(true);
  };

  const handleAddClick = () => {
    setNewProductName(inputValue);
    setNewProductPrice(0);
    setShowAddModal(true);
  };

  const handleAddSubmit = () => {
    if (newProductName.trim()) {
      onAddNew(newProductName.trim(), newProductPrice);
      setInputValue(newProductName.trim());
      onChange(newProductName.trim(), newProductPrice);
      setShowAddModal(false);
      setNewProductName('');
      setNewProductPrice(0);
    }
  };

  return (
    <>
      <div className={`relative ${className}`} ref={dropdownRef}>
        <div className="flex space-x-1">
          <div className="relative flex-1">
            <input
              type="text"
              value={inputValue}
              onChange={handleInputChange}
              onFocus={() => setIsOpen(true)}
              className="w-full px-2 py-1 pr-6 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 text-sm"
              placeholder={placeholder}
            />
            <ChevronDown
              className="absolute right-1 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none"
            />
          </div>
          <button
            type="button"
            onClick={handleAddClick}
            className="p-1 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
        
        {isOpen && filteredProducts.length > 0 && (
          <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded shadow-lg max-h-60 overflow-y-auto">
            {filteredProducts.map((product) => (
              <div
                key={product.id}
                onClick={() => handleSelect(product)}
                className="px-3 py-2 hover:bg-blue-50 cursor-pointer text-sm"
              >
                <div className="flex justify-between items-center">
                  <span>{product.name}</span>
                  {product.price && product.price > 0 && (
                    <span className="text-gray-500 text-xs ml-2">
                      {new Intl.NumberFormat('es-CO', {
                        style: 'currency',
                        currency: 'COP',
                        minimumFractionDigits: 0,
                      }).format(product.price)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 pt-8">
          <div className="bg-white rounded-lg p-6 w-96 shadow-xl">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Agregar Nuevo Producto</h3>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Nombre
              </label>
              <input
                type="text"
                value={newProductName}
                onChange={(e) => setNewProductName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Nombre del producto"
                autoFocus
              />
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Precio (opcional)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={newProductPrice || ''}
                onChange={(e) => setNewProductPrice(parseFloat(e.target.value) || 0)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddSubmit()}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="0"
              />
            </div>
            <div className="flex justify-end space-x-2">
              <button
                onClick={() => {
                  setShowAddModal(false);
                  setNewProductName('');
                  setNewProductPrice(0);
                }}
                className="px-4 py-2 text-gray-700 bg-gray-200 rounded hover:bg-gray-300 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleAddSubmit}
                disabled={!newProductName.trim()}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                Agregar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
