import { useState, useEffect } from 'react';
import { Plus, Search, Edit, Trash2, Package, AlertTriangle, ChevronDown, ChevronUp, ArrowUp, ArrowDown, Users } from 'lucide-react';
import { Link } from 'react-router';
import AddProductModal from '@/react-app/components/AddProductModal';
import ClientSpecialStockModal from '@/react-app/components/ClientSpecialStockModal';
import { useAuth } from '@/react-app/contexts/AuthContext';

interface Product {
  id: number;
  name: string;
  price: number;
  has_inventory?: number;
  stock_quantity?: number;
  stock_minimum?: number;
  display_order?: number;
}

interface SpecialStockAssignment {
  id: number;
  client_name: string;
  product_id: number;
  product_name: string;
  special_stock_limit: number;
  special_stock_used: number;
  notes?: string;
  created_at: string;
  updated_at: string;
}

type JornadaStatus = 'IDLE' | 'OPEN' | 'ON_BREAK' | 'CLOSED';

export default function Catalogo() {
  const { user } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showLowStockPanel, setShowLowStockPanel] = useState(true);
  const [sortOrder, setSortOrder] = useState<'manual' | 'asc' | 'desc'>('manual');
  const [specialStockAssignments, setSpecialStockAssignments] = useState<SpecialStockAssignment[]>([]);
  const [showSpecialStockModal, setShowSpecialStockModal] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<SpecialStockAssignment | null>(null);
  const [showSpecialStockSection, setShowSpecialStockSection] = useState(false);
  const [jornadaStatus, setJornadaStatus] = useState<JornadaStatus>('IDLE');

  useEffect(() => {
    loadProducts();
    loadSpecialStockAssignments();
    if (user) {
      loadJornadaStatus();
    }
  }, [user]);

  const loadJornadaStatus = async () => {
    if (!user) return;
    
    try {
      const response = await fetch(`/api/time-entries/active?user_id=${user.id}`, {
        signal: AbortSignal.timeout(5000)
      });
      if (response.ok) {
        const data = await response.json();
        if (!data.entry) {
          setJornadaStatus('IDLE');
        } else if (data.status === 'ON_BREAK' || data.activeBreak) {
          setJornadaStatus('ON_BREAK');
        } else {
          setJornadaStatus('OPEN');
        }
      }
    } catch (error) {
      console.error('Error loading jornada status:', error);
    }
  };

  const loadProducts = async () => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/products');
      if (response.ok) {
        const data = await response.json();
        setProducts(data);
      }
    } catch (error) {
      console.error('Error loading products:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadSpecialStockAssignments = async () => {
    try {
      const response = await fetch('/api/client-special-stock');
      if (response.ok) {
        const data = await response.json();
        setSpecialStockAssignments(data);
      }
    } catch (error) {
      console.error('Error loading special stock assignments:', error);
    }
  };

  const handleProductAdded = () => {
    loadProducts();
    setShowAddModal(false);
    setEditingProduct(null);
  };

  const handleSpecialStockSuccess = () => {
    loadSpecialStockAssignments();
    setShowSpecialStockModal(false);
    setEditingAssignment(null);
  };

  const handleEditAssignment = (assignment: SpecialStockAssignment) => {
    setEditingAssignment(assignment);
    setShowSpecialStockModal(true);
  };

  const handleDeleteAssignment = async (assignment: SpecialStockAssignment) => {
    const confirmed = window.confirm(
      `¿Está seguro de eliminar esta asignación de stock especial?\n\nCliente: ${assignment.client_name}\nProducto: ${assignment.product_name}\nStock asignado: ${assignment.special_stock_limit}\n\nEsta acción no se puede deshacer.`
    );

    if (!confirmed) return;

    try {
      const response = await fetch(`/api/client-special-stock/${assignment.id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        loadSpecialStockAssignments();
      } else {
        alert('Error al eliminar la asignación');
      }
    } catch (error) {
      console.error('Error deleting assignment:', error);
      alert('Error al eliminar la asignación');
    }
  };

  const handleEditProduct = (product: Product) => {
    setEditingProduct(product);
    setShowAddModal(true);
  };

  const handleDeleteProduct = async (product: Product) => {
    const confirmed = window.confirm(
      `¿Está seguro de eliminar el producto?\n\n${product.name}\n\nEsta acción no se puede deshacer.`
    );

    if (!confirmed) return;

    try {
      const response = await fetch(`/api/products/${product.id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        loadProducts();
      } else {
        alert('Error al eliminar el producto');
      }
    } catch (error) {
      console.error('Error deleting product:', error);
      alert('Error al eliminar el producto');
    }
  };

  const handleMoveProduct = async (productId: number, direction: 'up' | 'down') => {
    const currentIndex = filteredProducts.findIndex(p => p.id === productId);
    if (currentIndex === -1) return;

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= filteredProducts.length) return;

    try {
      // Crear una copia del array y mover el elemento
      const reorderedProducts = [...filteredProducts];
      const [movedProduct] = reorderedProducts.splice(currentIndex, 1);
      reorderedProducts.splice(targetIndex, 0, movedProduct);

      // Asignar nuevos valores de display_order secuenciales a TODOS los productos
      const updatePromises = reorderedProducts.map((product, index) => 
        fetch(`/api/products/${product.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: product.name,
            price: product.price,
            has_inventory: product.has_inventory,
            stock_quantity: product.stock_quantity,
            stock_minimum: product.stock_minimum,
            display_order: index,
          }),
        })
      );

      await Promise.all(updatePromises);
      loadProducts();
    } catch (error) {
      console.error('Error moving product:', error);
      alert('Error al mover el producto');
    }
  };

  const filteredProducts = products
    .filter(product =>
      product.name.toLowerCase().includes(searchTerm.toLowerCase())
    )
    .sort((a, b) => {
      if (sortOrder === 'asc') {
        // Orden alfabético A-Z
        return a.name.localeCompare(b.name, 'es');
      } else if (sortOrder === 'desc') {
        // Orden alfabético Z-A
        return b.name.localeCompare(a.name, 'es');
      } else {
        // Orden manual (por display_order)
        const orderA = a.display_order ?? 0;
        const orderB = b.display_order ?? 0;
        if (orderA !== orderB) {
          return orderA - orderB;
        }
        return a.id - b.id;
      }
    });

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0,
    }).format(price);
  };

  const getStockBadge = (product: Product) => {
    if (!product.has_inventory) {
      return null;
    }

    const quantity = product.stock_quantity || 0;
    const minimum = product.stock_minimum || 5;

    if (quantity === 0) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
          <AlertTriangle className="w-3 h-3" />
          Agotado
        </span>
      );
    } else if (quantity <= minimum) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
          <AlertTriangle className="w-3 h-3" />
          Stock bajo: {quantity}
        </span>
      );
    } else {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
          <Package className="w-3 h-3" />
          Stock: {quantity}
        </span>
      );
    }
  };

  const lowStockProducts = products.filter(p => 
    p.has_inventory && (p.stock_quantity || 0) <= (p.stock_minimum || 5)
  ).sort((a, b) => (a.stock_quantity || 0) - (b.stock_quantity || 0));

  const lowStockCount = lowStockProducts.length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Stock / Inventario</h2>
            <p className="text-sm text-gray-600">Gestiona tu inventario de productos</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative group">
              <Link
                to={jornadaStatus === 'IDLE' || jornadaStatus === 'ON_BREAK' ? '#' : "/orden/nueva?new=true"}
                onClick={(e) => {
                  if (jornadaStatus === 'IDLE' || jornadaStatus === 'ON_BREAK') {
                    e.preventDefault();
                  }
                }}
                className={`btn-nueva-orden flex items-center space-x-2 text-white px-4 py-2 text-sm rounded-lg shadow-lg font-medium transition-all ${
                  jornadaStatus === 'IDLE' || jornadaStatus === 'ON_BREAK' 
                    ? 'opacity-40 cursor-not-allowed' 
                    : ''
                }`}
              >
                <Plus className="w-4 h-4" />
                <span>Nueva Orden</span>
              </Link>
              {jornadaStatus === 'IDLE' && (
                <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-2 bg-gray-900 text-white text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                  Debes iniciar sesión primero
                  <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1 border-4 border-transparent border-t-gray-900"></div>
                </div>
              )}
              {jornadaStatus === 'ON_BREAK' && (
                <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-2 bg-gray-900 text-white text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                  Debes cerrar tu hora de almuerzo primero
                  <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1 border-4 border-transparent border-t-gray-900"></div>
                </div>
              )}
            </div>
            <button 
              onClick={() => setShowAddModal(true)}
              className="flex items-center space-x-2 bg-gradient-to-r from-green-600 to-green-700 text-white px-4 py-2 text-sm rounded-lg shadow-lg hover:shadow-xl hover:from-green-700 hover:to-green-800 transition-all duration-200 font-medium"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo Item</span>
            </button>
          </div>
        </div>

        {/* Low Stock Alert Panel */}
        {lowStockCount > 0 && (
          <div className="mb-4 bg-gradient-to-r from-amber-50 to-red-50 border border-amber-200 rounded-lg overflow-hidden">
            <button
              onClick={() => setShowLowStockPanel(!showLowStockPanel)}
              className="w-full p-3 flex items-center justify-between hover:bg-amber-100/50 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="bg-amber-100 rounded-full p-2">
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                </div>
                <div className="text-left">
                  <p className="text-sm font-medium text-amber-800">
                    ⚠️ Alerta de Inventario: {lowStockCount} producto{lowStockCount > 1 ? 's' : ''} con stock bajo o agotado
                  </p>
                  <p className="text-xs text-amber-600">
                    {showLowStockPanel ? 'Clic para ocultar detalles' : 'Clic para ver detalles'}
                  </p>
                </div>
              </div>
              {showLowStockPanel ? (
                <ChevronUp className="w-5 h-5 text-amber-600" />
              ) : (
                <ChevronDown className="w-5 h-5 text-amber-600" />
              )}
            </button>
            
            {showLowStockPanel && (
              <div className="border-t border-amber-200 p-3">
                <div className="grid gap-2">
                  {lowStockProducts.map((product) => {
                    const quantity = product.stock_quantity || 0;
                    const isOutOfStock = quantity === 0;
                    
                    return (
                      <div
                        key={product.id}
                        className={`flex items-center justify-between p-2 rounded-lg ${
                          isOutOfStock 
                            ? 'bg-red-100 border border-red-200' 
                            : 'bg-amber-100 border border-amber-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {isOutOfStock ? (
                            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                          )}
                          <span className={`font-medium text-sm ${
                            isOutOfStock ? 'text-red-800' : 'text-amber-800'
                          }`}>
                            {product.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className={`text-xs font-bold px-2 py-1 rounded ${
                            isOutOfStock 
                              ? 'bg-red-200 text-red-800' 
                              : 'bg-amber-200 text-amber-800'
                          }`}>
                            {isOutOfStock ? 'AGOTADO' : `Stock: ${quantity} (mín: ${product.stock_minimum || 5})`}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleEditProduct(product);
                            }}
                            className="text-xs bg-blue-600 text-white px-2 py-1 rounded hover:bg-blue-700 transition-colors"
                          >
                            Reabastecer
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="mb-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar por nombre..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent shadow-sm"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="text-center py-12">
            <p className="text-gray-500">Cargando productos...</p>
          </div>
        ) : (
          <>
            {filteredProducts.length > 0 ? (
              <div className="bg-white rounded-lg shadow-md overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-2 text-center text-xs font-semibold text-gray-700">
                        {sortOrder === 'manual' ? 'Orden' : ''}
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-semibold text-gray-700">
                        <div className="flex items-center gap-2">
                          <span>Stock / Inventario</span>
                          <div className="flex flex-col gap-0.5">
                            <button
                              onClick={() => setSortOrder('asc')}
                              className={`p-1 rounded transition-colors ${
                                sortOrder === 'asc'
                                  ? 'bg-blue-600 text-white shadow-sm'
                                  : 'text-gray-400 hover:text-blue-600 hover:bg-blue-50'
                              }`}
                              title="Ordenar A-Z alfabéticamente"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setSortOrder('desc')}
                              className={`p-1 rounded transition-colors ${
                                sortOrder === 'desc'
                                  ? 'bg-blue-600 text-white shadow-sm'
                                  : 'text-gray-400 hover:text-blue-600 hover:bg-blue-50'
                              }`}
                              title="Ordenar Z-A alfabéticamente"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </th>
                      <th className="px-4 py-2 text-center text-xs font-semibold text-gray-700">
                        Inventario
                      </th>
                      <th className="px-4 py-2 text-right text-xs font-semibold text-gray-700">
                        Precio
                      </th>
                      <th className="px-4 py-2 text-center text-xs font-semibold text-gray-700">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {filteredProducts.map((product, index) => {
                      const isLowStock = product.has_inventory && 
                        (product.stock_quantity || 0) <= (product.stock_minimum || 5);
                      const isFirst = index === 0;
                      const isLast = index === filteredProducts.length - 1;
                      
                      return (
                        <tr 
                          key={product.id} 
                          className={`hover:bg-gray-50 transition-colors ${
                            isLowStock ? 'bg-amber-50/50' : ''
                          }`}
                        >
                          <td className="px-4 py-2">
                            {sortOrder === 'manual' && (
                              <div className="flex items-center justify-center space-x-1">
                                <button
                                  onClick={() => handleMoveProduct(product.id, 'up')}
                                  disabled={isFirst}
                                  className={`p-1 rounded transition-colors ${
                                    isFirst
                                      ? 'text-gray-300 cursor-not-allowed'
                                      : 'text-blue-600 hover:bg-blue-50'
                                  }`}
                                  title="Mover arriba"
                                >
                                  <ArrowUp className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleMoveProduct(product.id, 'down')}
                                  disabled={isLast}
                                  className={`p-1 rounded transition-colors ${
                                    isLast
                                      ? 'text-gray-300 cursor-not-allowed'
                                      : 'text-blue-600 hover:bg-blue-50'
                                  }`}
                                  title="Mover abajo"
                                >
                                  <ArrowDown className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2">
                            <span className="font-semibold text-gray-900">
                              {product.name}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-center">
                            {getStockBadge(product) || (
                              <span className="text-xs text-gray-400">Sin control</span>
                            )}
                          </td>
                          <td className="px-4 py-2 text-right whitespace-nowrap">
                            <span className="text-gray-900 font-medium">
                              {formatPrice(product.price)}
                            </span>
                          </td>
                          <td className="px-4 py-2">
                            <div className="flex items-center justify-center space-x-2">
                              <button
                                onClick={() => handleEditProduct(product)}
                                className="flex items-center space-x-1 px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                                title="Editar producto"
                              >
                                <Edit className="w-3 h-3" />
                                <span>Editar</span>
                              </button>
                              <button
                                onClick={() => handleDeleteProduct(product)}
                                className="flex items-center space-x-1 px-2 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
                                title="Eliminar producto"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Eliminar</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-12 bg-white rounded-lg shadow-md">
                <p className="text-gray-500">
                  {searchTerm 
                    ? 'No se encontraron productos con ese criterio' 
                    : 'No hay productos registrados. Agrega tu primer item usando el botón "Nuevo Item"'}
                </p>
              </div>
            )}
          </>
        )}

        {/* Special Stock Section */}
        <div className="mt-8">
          <div className="bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200 rounded-lg overflow-hidden">
            <button
              onClick={() => setShowSpecialStockSection(!showSpecialStockSection)}
              className="w-full p-4 flex items-center justify-between hover:bg-purple-100/50 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="bg-purple-100 rounded-full p-2">
                  <Users className="w-5 h-5 text-purple-600" />
                </div>
                <div className="text-left">
                  <h3 className="text-lg font-bold text-purple-900">
                    Stock Especial por Cliente
                  </h3>
                  <p className="text-sm text-purple-600">
                    {specialStockAssignments.length} asignación{specialStockAssignments.length !== 1 ? 'es' : ''} activa{specialStockAssignments.length !== 1 ? 's' : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {showSpecialStockSection && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingAssignment(null);
                      setShowSpecialStockModal(true);
                    }}
                    className="flex items-center space-x-2 bg-purple-600 text-white px-3 py-1.5 text-sm rounded-lg hover:bg-purple-700 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Nueva Asignación</span>
                  </button>
                )}
                {showSpecialStockSection ? (
                  <ChevronUp className="w-5 h-5 text-purple-600" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-purple-600" />
                )}
              </div>
            </button>

            {showSpecialStockSection && (
              <div className="border-t border-purple-200 p-4">
                <div className="bg-blue-50 border border-blue-200 px-3 py-2 rounded-lg mb-4">
                  <p className="text-xs text-blue-800">
                    ℹ️ <strong>Cómo funciona:</strong> Cuando creas una orden con un cliente que tiene stock especial asignado para un producto, 
                    el sistema descuenta automáticamente del stock normal y del stock especial, mostrando mensajes informativos. 
                    No bloquea ni pide confirmación, es solo para control.
                  </p>
                </div>

                {specialStockAssignments.length > 0 ? (
                  <div className="bg-white rounded-lg shadow-sm overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700">
                            Cliente
                          </th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700">
                            Producto/Formato
                          </th>
                          <th className="px-3 py-2 text-center text-xs font-semibold text-gray-700">
                            Stock Asignado
                          </th>
                          <th className="px-3 py-2 text-center text-xs font-semibold text-gray-700">
                            Stock Usado
                          </th>
                          <th className="px-3 py-2 text-center text-xs font-semibold text-gray-700">
                            Saldo Disponible
                          </th>
                          <th className="px-3 py-2 text-center text-xs font-semibold text-gray-700">
                            Acciones
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {specialStockAssignments.map((assignment) => {
                          const used = assignment.special_stock_used || 0;
                          const limit = assignment.special_stock_limit;
                          const remaining = limit - used;
                          const percentUsed = (used / limit) * 100;

                          let statusColor = 'green';
                          if (percentUsed >= 100) statusColor = 'red';
                          else if (percentUsed >= 75) statusColor = 'amber';

                          return (
                            <tr key={assignment.id} className="hover:bg-gray-50 transition-colors">
                              <td className="px-3 py-2">
                                <span className="font-semibold text-gray-900">
                                  {assignment.client_name}
                                </span>
                                {assignment.notes && (
                                  <p className="text-xs text-gray-500 mt-0.5">
                                    {assignment.notes}
                                  </p>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <span className="text-gray-700">
                                  {assignment.product_name}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-center">
                                <span className="font-medium text-gray-900">
                                  {limit}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-center">
                                <span className={`font-medium ${
                                  used > limit ? 'text-red-600' : 'text-gray-900'
                                }`}>
                                  {used}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-center">
                                <div className="flex flex-col items-center gap-1">
                                  <span className={`font-bold ${
                                    statusColor === 'red' ? 'text-red-600' :
                                    statusColor === 'amber' ? 'text-amber-600' :
                                    'text-green-600'
                                  }`}>
                                    {remaining}
                                  </span>
                                  <div className="w-full bg-gray-200 rounded-full h-1.5">
                                    <div 
                                      className={`h-1.5 rounded-full transition-all ${
                                        statusColor === 'red' ? 'bg-red-500' :
                                        statusColor === 'amber' ? 'bg-amber-500' :
                                        'bg-green-500'
                                      }`}
                                      style={{ width: `${Math.min(percentUsed, 100)}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-2">
                                <div className="flex items-center justify-center space-x-2">
                                  <button
                                    onClick={() => handleEditAssignment(assignment)}
                                    className="flex items-center space-x-1 px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                                  >
                                    <Edit className="w-3 h-3" />
                                    <span>Editar</span>
                                  </button>
                                  <button
                                    onClick={() => handleDeleteAssignment(assignment)}
                                    className="flex items-center space-x-1 px-2 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Eliminar</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-8 bg-white rounded-lg">
                    <Users className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                    <p className="text-gray-500 text-sm">
                      No hay asignaciones de stock especial.
                    </p>
                    <p className="text-gray-400 text-xs mt-1">
                      Usa el botón "Nueva Asignación" para crear una.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <AddProductModal
        isOpen={showAddModal}
        onClose={() => {
          setShowAddModal(false);
          setEditingProduct(null);
        }}
        onSuccess={handleProductAdded}
        editingProduct={editingProduct}
      />

      <ClientSpecialStockModal
        isOpen={showSpecialStockModal}
        onClose={() => {
          setShowSpecialStockModal(false);
          setEditingAssignment(null);
        }}
        onSuccess={handleSpecialStockSuccess}
        editingAssignment={editingAssignment}
      />
    </div>
  );
}
