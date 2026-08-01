import { useState, useEffect } from 'react';
import { X, AlertTriangle, Package } from 'lucide-react';

interface Product {
  id: number;
  name: string;
  price: number;
  has_inventory?: number;
  stock_quantity?: number;
  stock_minimum?: number;
}

interface AddProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (product: Product) => void;
  editingProduct?: Product | null;
}

export default function AddProductModal({ isOpen, onClose, onSuccess, editingProduct }: AddProductModalProps) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [hasInventory, setHasInventory] = useState(false);
  const [stockQuantity, setStockQuantity] = useState('0');
  const [stockMinimum, setStockMinimum] = useState('5');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [similarWarning, setSimilarWarning] = useState<{ message: string; similar: any[] } | null>(null);

  useEffect(() => {
    if (editingProduct) {
      setName(editingProduct.name);
      setPrice(editingProduct.price.toString());
      setHasInventory(editingProduct.has_inventory === 1);
      setStockQuantity((editingProduct.stock_quantity || 0).toString());
      setStockMinimum((editingProduct.stock_minimum || 5).toString());
    } else {
      setName('');
      setPrice('');
      setHasInventory(false);
      setStockQuantity('0');
      setStockMinimum('5');
    }
    setError('');
    setSimilarWarning(null);
  }, [editingProduct, isOpen]);

  const handleSubmit = async (e: React.FormEvent, force: boolean = false) => {
    e.preventDefault();
    setError('');
    if (!force) setSimilarWarning(null);

    if (!name.trim()) {
      setError('El nombre del producto es requerido');
      return;
    }

    if (!price || parseFloat(price) < 0) {
      setError('El precio debe ser un número válido');
      return;
    }

    if (hasInventory && parseInt(stockQuantity) < 0) {
      setError('La cantidad en stock no puede ser negativa');
      return;
    }

    if (hasInventory && parseInt(stockMinimum) < 0) {
      setError('El stock mínimo no puede ser negativo');
      return;
    }

    setIsSubmitting(true);

    try {
      const url = editingProduct 
        ? `/api/products/${editingProduct.id}`
        : '/api/products';
      
      const method = editingProduct ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: name.trim(),
          price: parseFloat(price),
          has_inventory: hasInventory,
          stock_quantity: hasInventory ? parseInt(stockQuantity) : 0,
          stock_minimum: hasInventory ? parseInt(stockMinimum) : 5,
          force: force,
        }),
      });

      if (response.ok) {
        const product = await response.json();
        onSuccess(product);
        setName('');
        setPrice('');
        setHasInventory(false);
        setStockQuantity('0');
        setStockMinimum('5');
        setSimilarWarning(null);
      } else if (response.status === 409) {
        // Similar products found
        const data = await response.json();
        setSimilarWarning({
          message: data.error,
          similar: data.similar || []
        });
      } else {
        const data = await response.json();
        setError(data.error || 'Error al guardar el producto');
      }
    } catch (err) {
      setError('Error de conexión. Por favor intente nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForceCreate = (e: React.FormEvent) => {
    handleSubmit(e, true);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 p-4 pt-8">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h3 className="text-xl font-bold text-gray-900">
            {editingProduct ? 'Editar Producto' : 'Nuevo Producto'}
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={(e) => handleSubmit(e, false)} className="p-6 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
              {error}
            </div>
          )}

          {similarWarning && (
            <div className="bg-amber-50 border border-amber-300 text-amber-800 px-4 py-3 rounded">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-5 h-5 mt-0.5 flex-shrink-0" />
                <div className="flex-1">
                  <p className="font-medium">Productos similares encontrados</p>
                  <ul className="mt-2 text-sm space-y-1">
                    {similarWarning.similar.map((p: any, idx: number) => (
                      <li key={idx} className="text-amber-700">• {p.name}</li>
                    ))}
                  </ul>
                  <p className="mt-2 text-sm">¿Desea crear un producto nuevo de todos modos?</p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={handleForceCreate}
                      disabled={isSubmitting}
                      className="px-3 py-1.5 bg-amber-600 text-white text-sm rounded hover:bg-amber-700 transition-colors disabled:opacity-50"
                    >
                      Sí, crear nuevo
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimilarWarning(null)}
                      className="px-3 py-1.5 bg-gray-200 text-gray-700 text-sm rounded hover:bg-gray-300 transition-colors"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Nombre del Producto *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSimilarWarning(null);
              }}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Ej: Etiqueta adhesiva"
              disabled={isSubmitting}
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Precio *
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="0.00"
              disabled={isSubmitting}
            />
          </div>

          {/* Inventory Section */}
          <div className="border-t border-gray-200 pt-4 mt-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-2">
                <Package className="w-5 h-5 text-gray-600" />
                <span className="text-sm font-semibold text-gray-700">Control de Inventario</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasInventory}
                  onChange={(e) => setHasInventory(e.target.checked)}
                  className="sr-only peer"
                  disabled={isSubmitting}
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {hasInventory && (
              <div className="space-y-4 bg-gray-50 rounded-lg p-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Cantidad en Stock
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={stockQuantity}
                    onChange={(e) => setStockQuantity(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="0"
                    disabled={isSubmitting}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Stock Mínimo (Alerta)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={stockMinimum}
                    onChange={(e) => setStockMinimum(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="5"
                    disabled={isSubmitting}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Se mostrará una alerta cuando el stock sea igual o menor a este valor
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex space-x-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
              disabled={isSubmitting}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-lg hover:from-blue-700 hover:to-blue-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={isSubmitting || !!similarWarning}
            >
              {isSubmitting ? 'Guardando...' : (editingProduct ? 'Actualizar' : 'Guardar')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
