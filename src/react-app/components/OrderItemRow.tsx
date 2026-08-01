import { useState, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import SimpleDropdown from './SimpleDropdown';
import SimpleProductDropdown from './SimpleProductDropdown';

interface Product {
  id: number;
  name: string;
  price?: number;
  has_inventory?: number;
  stock_quantity?: number;
  stock_minimum?: number;
}

interface OrderItemRowProps {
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
  unitPrice: number;
  totalPrice: number;
  productId?: number;
  hasInventory?: boolean;
  stockQuantity?: number;
  onFieldChange: (field: string, value: any, additionalFields?: Record<string, any>) => void;
  products: Product[];
  pinzas: string[];
  lineaturas: string[];
}

export default function OrderItemRow({
  itemNumber,
  quantity,
  description,
  pinza,
  lineatura,
  hasDQ,
  hasC,
  hasM,
  hasY,
  hasK,
  hasGrayscale,
  hasPantone,
  unitPrice,
  totalPrice,
  productId: _productId,
  hasInventory,
  stockQuantity,
  onFieldChange,
  products,
  pinzas,
  lineaturas,
}: OrderItemRowProps) {
  const [isFocused, setIsFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleUnitPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    // Remove any non-numeric characters except decimal point/comma
    const cleaned = value.replace(/[^\d,]/g, '');
    const numericValue = cleaned ? parseFloat(cleaned.replace(',', '.')) : 0;
    onFieldChange('unitPrice', numericValue);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      inputRef.current?.blur();
    }
  };

  const displayValue = isFocused 
    ? (unitPrice > 0 ? unitPrice.toString() : '')
    : (unitPrice > 0 ? new Intl.NumberFormat('es-CO').format(unitPrice) : '');

  // Check if quantity exceeds stock (allow negative, just warn)
  const exceedsStock = hasInventory && stockQuantity !== undefined && quantity > stockQuantity;
  const willBeNegative = hasInventory && stockQuantity !== undefined && quantity > stockQuantity;
  const isLowStock = hasInventory && stockQuantity !== undefined && stockQuantity > 0 && quantity > 0 && quantity <= stockQuantity && stockQuantity <= 5;

  return (
    <tr className={`border-b border-gray-200 hover:bg-gray-50 ${exceedsStock ? 'bg-amber-50' : ''}`}>
      <td className="px-2 py-2 text-center font-medium text-gray-700 w-12">
        {itemNumber}
      </td>
      <td className="px-2 py-2 w-28">
        <div className="relative">
          <input
            type="number"
            min="0"
            step="1"
            value={quantity > 0 ? quantity : ''}
            onChange={(e) => {
              const val = e.target.value;
              // Si está vacío, poner 0 explícitamente
              if (val === '' || val === null || val === undefined) {
                onFieldChange('quantity', 0);
              } else {
                const parsed = parseInt(val, 10);
                onFieldChange('quantity', isNaN(parsed) ? 0 : Math.max(0, parsed));
              }
            }}
            className={`w-full px-2 py-1 text-sm border rounded focus:outline-none focus:ring-1 focus:ring-blue-500 ${
              exceedsStock ? 'border-amber-400 bg-amber-50' : 'border-gray-300'
            }`}
            placeholder="0"
          />
          {exceedsStock && (
            <div className="absolute -right-1 -top-1">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
            </div>
          )}
        </div>
        {hasInventory && quantity > 0 && (
          <div className={`text-xs mt-0.5 ${willBeNegative ? 'text-amber-600 font-medium' : isLowStock ? 'text-amber-500' : 'text-gray-400'}`}>
            {willBeNegative 
              ? `⚠️ Stock: ${stockQuantity} → quedará en ${stockQuantity - quantity}` 
              : `Stock: ${stockQuantity}`
            }
          </div>
        )}
      </td>
      <td className="px-2 py-2 min-w-[350px]">
        <SimpleProductDropdown
          value={description}
          products={products}
          onChange={(name, price, newProductId, stockInfo) => {
            // Build additional fields
            const additionalFields: Record<string, any> = {};
            
            if (price !== undefined) {
              additionalFields.unitPrice = price;
            }
            
            if (newProductId !== undefined) {
              additionalFields.productId = newProductId;
            }
            
            if (stockInfo) {
              additionalFields.hasInventory = stockInfo.hasInventory;
              additionalFields.stockQuantity = stockInfo.stockQuantity;
            } else if (name.trim() === '') {
              // Clear inventory info when description is cleared
              additionalFields.productId = undefined;
              additionalFields.hasInventory = false;
              additionalFields.stockQuantity = undefined;
            }
            
            if (Object.keys(additionalFields).length > 0) {
              onFieldChange('description', name, additionalFields);
            } else {
              onFieldChange('description', name);
            }
          }}
          placeholder="Descripción"
        />
      </td>
      <td className="px-2 py-2 w-24">
        <SimpleDropdown
          value={pinza}
          options={pinzas}
          onChange={(value) => onFieldChange('pinza', value)}
          placeholder="Pinza"
        />
      </td>
      <td className="px-2 py-2 w-20">
        <SimpleDropdown
          value={lineatura}
          options={lineaturas}
          onChange={(value) => onFieldChange('lineatura', value)}
          placeholder="Lineatura"
        />
      </td>
      <td className="px-1 py-2 text-center w-10">
        <input
          type="checkbox"
          checked={hasDQ}
          onChange={(e) => onFieldChange('hasDQ', e.target.checked)}
          className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
        />
      </td>
      <td className="px-1 py-2 text-center w-10">
        <input
          type="checkbox"
          checked={hasGrayscale}
          onChange={(e) => onFieldChange('hasGrayscale', e.target.checked)}
          className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
        />
      </td>
      <td className="px-1 py-2 text-center w-10">
        <input
          type="checkbox"
          checked={hasC}
          onChange={(e) => onFieldChange('hasC', e.target.checked)}
          className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
        />
      </td>
      <td className="px-1 py-2 text-center w-10">
        <input
          type="checkbox"
          checked={hasM}
          onChange={(e) => onFieldChange('hasM', e.target.checked)}
          className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
        />
      </td>
      <td className="px-1 py-2 text-center w-10">
        <input
          type="checkbox"
          checked={hasY}
          onChange={(e) => onFieldChange('hasY', e.target.checked)}
          className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
        />
      </td>
      <td className="px-1 py-2 text-center w-10">
        <input
          type="checkbox"
          checked={hasK}
          onChange={(e) => onFieldChange('hasK', e.target.checked)}
          className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
        />
      </td>
      <td className="px-1 py-2 text-center w-8">
        <input
          type="checkbox"
          checked={hasPantone}
          onChange={(e) => onFieldChange('hasPantone', e.target.checked)}
          className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
        />
      </td>
      <td className="px-2 py-2 w-40">
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          value={displayValue}
          onChange={handleUnitPriceChange}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onKeyDown={handleKeyDown}
          className="w-full px-3 py-1 text-base border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
          placeholder="0"
        />
      </td>
      <td className="px-2 py-2 text-right font-semibold text-gray-900 w-36">
        {new Intl.NumberFormat('es-CO', {
          style: 'currency',
          currency: 'COP',
          minimumFractionDigits: 0,
        }).format(totalPrice)}
      </td>
    </tr>
  );
}
