import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import ClientSearchDropdown from './ClientSearchDropdown';
import SimpleProductDropdown from './SimpleProductDropdown';

interface Client {
  id: number;
  name: string;
  nit: string;
  phone?: string;
  address?: string;
  city?: string;
  email?: string;
}

interface Product {
  id: number;
  name: string;
  price?: number;
  has_inventory?: number;
  stock_quantity?: number;
  stock_minimum?: number;
}

interface SpecialStockAssignment {
  id?: number;
  client_name: string;
  product_id: number;
  product_name: string;
  special_stock_limit: number;
  special_stock_used?: number;
  notes?: string;
}

interface ClientSpecialStockModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editingAssignment?: SpecialStockAssignment | null;
}

export default function ClientSpecialStockModal({
  isOpen,
  onClose,
  onSuccess,
  editingAssignment
}: ClientSpecialStockModalProps) {
  const [clientName, setClientName] = useState('');
  const [productId, setProductId] = useState<number | null>(null);
  const [productName, setProductName] = useState('');
  const [specialStockLimit, setSpecialStockLimit] = useState(0);
  const [specialStockUsed, setSpecialStockUsed] = useState(0);
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    if (isOpen) {
      loadProducts();
      if (editingAssignment) {
        setClientName(editingAssignment.client_name);
        setProductId(editingAssignment.product_id);
        setProductName(editingAssignment.product_name);
        setSpecialStockLimit(editingAssignment.special_stock_limit);
        setSpecialStockUsed(editingAssignment.special_stock_used || 0);
        setNotes(editingAssignment.notes || '');
      } else {
        setClientName('');
        setProductId(null);
        setProductName('');
        setSpecialStockLimit(0);
        setSpecialStockUsed(0);
        setNotes('');
      }
      setError('');
    }
  }, [isOpen, editingAssignment]);

  const loadProducts = async () => {
    try {
      const response = await fetch('/api/products');
      if (response.ok) {
        const data = await response.json();
        // Solo mostrar productos con inventario habilitado
        const inventoryProducts = data.filter((p: Product) => p.has_inventory === 1);
        setProducts(inventoryProducts);
      }
    } catch (error) {
      console.error('Error loading products:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!clientName.trim()) {
      setError('Debe seleccionar un cliente');
      return;
    }

    if (!productId) {
      setError('Debe seleccionar un producto');
      return;
    }

    // Validar que el producto tenga inventario habilitado
    const selectedProduct = products.find(p => p.id === productId);
    if (!editingAssignment && selectedProduct && !selectedProduct.has_inventory) {
      setError('Solo se pueden asignar productos con inventario habilitado. Active el control de inventario en el producto primero.');
      return;
    }

    if (specialStockLimit <= 0) {
      setError('El stock especial debe ser mayor a 0');
      return;
    }

    setIsSaving(true);

    try {
      const url = editingAssignment 
        ? `/api/client-special-stock/${editingAssignment.id}`
        : '/api/client-special-stock';
      
      const method = editingAssignment ? 'PUT' : 'POST';
      
      const payload: any = {
        special_stock_limit: specialStockLimit,
        notes: notes.trim() || null,
      };

      // Al editar, incluir stock usado para permitir ajustes manuales
      if (editingAssignment) {
        payload.special_stock_used = specialStockUsed;
      }

      // Solo incluir estos campos al crear (no al editar)
      if (!editingAssignment) {
        payload.client_name = clientName.trim();
        payload.product_id = productId;
        payload.product_name = productName;
      }

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        onSuccess();
        onClose();
      } else {
        const data = await response.json();
        setError(data.error || 'Error al guardar la asignación');
      }
    } catch (err) {
      console.error('Error saving special stock:', err);
      setError('Error al guardar la asignación');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 p-4 pt-8">
      <div className="bg-white rounded-lg w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center">
          <h3 className="text-lg font-bold text-gray-900">
            {editingAssignment ? 'Editar Stock Especial' : 'Asignar Stock Especial'}
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          {editingAssignment && (
            <div className="bg-blue-50 border border-blue-200 px-4 py-3 rounded-lg">
              <p className="text-sm text-blue-800">
                <strong>Cliente:</strong> {editingAssignment.client_name}
              </p>
              <p className="text-sm text-blue-800 mt-1">
                <strong>Producto:</strong> {editingAssignment.product_name}
              </p>
              <p className="text-xs text-blue-600 mt-2">
                No se puede cambiar el cliente o producto de una asignación. Para hacerlo, elimine esta y cree una nueva.
              </p>
            </div>
          )}

          {!editingAssignment && (
            <>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Cliente *
                </label>
                <ClientSearchDropdown
                  value={clientName}
                  onSelect={(client: Client) => setClientName(client.name)}
                  onAddNew={() => {
                    alert('Para agregar un cliente nuevo, ve a la página de Clientes');
                  }}
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Producto/Formato *
                </label>
                <SimpleProductDropdown
                  value={productName}
                  products={products}
                  onChange={(name, _price, id) => {
                    setProductName(name);
                    setProductId(id ?? null);
                  }}
                  placeholder="Buscar producto..."
                />
                <p className="text-xs text-amber-600 mt-1 font-medium">
                  ⚠️ Solo aparecen productos con inventario habilitado
                </p>
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Stock Especial Asignado *
            </label>
            <input
              type="number"
              value={specialStockLimit}
              onChange={(e) => setSpecialStockLimit(parseInt(e.target.value) || 0)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Ej: 200"
              min="1"
              required
            />
            <p className="text-xs text-gray-500 mt-1">
              Cantidad de unidades asignadas para control especial
            </p>
          </div>

          {editingAssignment && (
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Stock Disponible (Ajuste Manual)
              </label>
              <input
                type="number"
                value={specialStockLimit - specialStockUsed}
                onChange={(e) => {
                  const nuevoDisponible = parseInt(e.target.value) || 0;
                  const nuevoUsado = specialStockLimit - nuevoDisponible;
                  setSpecialStockUsed(Math.max(0, nuevoUsado));
                }}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="0"
              />
              <div className="mt-2 bg-gray-50 border border-gray-200 px-3 py-2 rounded-lg">
                <p className="text-xs text-gray-600">
                  <strong>Stock asignado:</strong> {specialStockLimit}
                </p>
                <p className="text-xs text-gray-600 mt-1">
                  <strong>Stock usado:</strong> {specialStockUsed}
                </p>
                {(specialStockUsed > specialStockLimit) && (
                  <p className="text-xs text-red-600 mt-1 font-semibold">
                    ⚠️ El cliente se pasó del stock especial por {specialStockUsed - specialStockLimit}
                  </p>
                )}
              </div>
              <p className="text-xs text-amber-600 mt-2">
                ℹ️ <strong>Nota:</strong> El stock disponible se actualiza automáticamente al crear órdenes. 
                Use este campo solo para hacer ajustes manuales o correcciones.
              </p>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Notas / Observaciones
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Información adicional sobre esta asignación..."
              rows={3}
            />
          </div>

          <div className="bg-blue-50 border border-blue-200 px-3 py-2 rounded-lg">
            <p className="text-xs text-blue-800">
              ℹ️ <strong>Importante:</strong> El stock especial es solo para control interno. 
              Al crear órdenes se descontará del stock normal + stock especial, pero nunca bloqueará ni pedirá confirmación.
            </p>
          </div>

          <div className="flex justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
              disabled={isSaving}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isSaving ? 'Guardando...' : editingAssignment ? 'Actualizar' : 'Crear Asignación'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
