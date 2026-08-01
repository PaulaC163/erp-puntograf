import { useState, useEffect } from 'react';
import { Plus, Search, Edit, Trash2, ArrowLeft, Package } from 'lucide-react';
import { Link } from 'react-router';

interface CatalogItem {
  id: number;
  name: string;
}

interface EditModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: CatalogItem | null;
  title: string;
  onSave: (name: string) => void;
}

function EditModal({ isOpen, onClose, item, title, onSave }: EditModalProps) {
  const [name, setName] = useState('');

  useEffect(() => {
    if (item) {
      setName(item.name);
    } else {
      setName('');
    }
  }, [item]);

  if (!isOpen) return null;

  const handleSubmit = () => {
    if (name.trim()) {
      onSave(name.trim());
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 pt-8">
      <div className="bg-white rounded-lg p-5 w-96">
        <h3 className="text-lg font-bold text-gray-900 mb-3">
          {item ? `Editar ${title}` : `Agregar ${title}`}
        </h3>
        <div className="mb-4">
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Nombre
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder={`Nombre de ${title.toLowerCase()}`}
            autoFocus
            onKeyPress={(e) => e.key === 'Enter' && handleSubmit()}
          />
        </div>
        <div className="flex justify-end space-x-2">
          <button
            onClick={onClose}
            className="px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100 rounded"
          >
            Cancelar
          </button>
          <button
            onClick={handleSubmit}
            disabled={!name.trim()}
            className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {item ? 'Actualizar' : 'Agregar'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Catalogos() {
  const [pinzas, setPinzas] = useState<CatalogItem[]>([]);
  const [lineaturas, setLineaturas] = useState<CatalogItem[]>([]);
  const [pinzaSearch, setPinzaSearch] = useState('');
  const [lineaturaSearch, setLineaturaSearch] = useState('');
  const [editingPinza, setEditingPinza] = useState<CatalogItem | null>(null);
  const [editingLineatura, setEditingLineatura] = useState<CatalogItem | null>(null);
  const [showPinzaModal, setShowPinzaModal] = useState(false);
  const [showLineaturaModal, setShowLineaturaModal] = useState(false);
  const [isLoadingPinzas, setIsLoadingPinzas] = useState(true);
  const [isLoadingLineaturas, setIsLoadingLineaturas] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadCatalogs();
  }, []);

  const loadCatalogs = async () => {
    setIsLoadingPinzas(true);
    setIsLoadingLineaturas(true);
    try {
      const [pinzasRes, lineaturasRes] = await Promise.all([
        fetch('/api/pinzas'),
        fetch('/api/lineaturas'),
      ]);
      const pinzasData = await pinzasRes.json();
      const lineaturasData = await lineaturasRes.json();
      setPinzas(pinzasData);
      setLineaturas(lineaturasData);
    } catch (error) {
      console.error('Error loading catalogs:', error);
    } finally {
      setIsLoadingPinzas(false);
      setIsLoadingLineaturas(false);
    }
  };

  const handleSavePinza = async (name: string) => {
    try {
      const url = editingPinza ? `/api/pinzas/${editingPinza.id}` : '/api/pinzas';
      const method = editingPinza ? 'PUT' : 'POST';
      
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });

      if (res.ok) {
        setMessage(editingPinza ? 'Pinza actualizada exitosamente' : 'Pinza agregada exitosamente');
        setTimeout(() => setMessage(''), 3000);
        loadCatalogs();
        setEditingPinza(null);
      }
    } catch (error) {
      console.error('Error saving pinza:', error);
    }
  };

  const handleDeletePinza = async (item: CatalogItem) => {
    const confirmed = window.confirm(
      `¿Está seguro de eliminar esta pinza?\n\n${item.name}\n\nEsta acción no se puede deshacer.`
    );
    
    if (!confirmed) return;

    try {
      const res = await fetch(`/api/pinzas/${item.id}`, { method: 'DELETE' });
      if (res.ok) {
        setMessage('Pinza eliminada exitosamente');
        setTimeout(() => setMessage(''), 3000);
        loadCatalogs();
      }
    } catch (error) {
      console.error('Error deleting pinza:', error);
    }
  };

  const handleSaveLineatura = async (name: string) => {
    try {
      const url = editingLineatura ? `/api/lineaturas/${editingLineatura.id}` : '/api/lineaturas';
      const method = editingLineatura ? 'PUT' : 'POST';
      
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });

      if (res.ok) {
        setMessage(editingLineatura ? 'Lineatura actualizada exitosamente' : 'Lineatura agregada exitosamente');
        setTimeout(() => setMessage(''), 3000);
        loadCatalogs();
        setEditingLineatura(null);
      }
    } catch (error) {
      console.error('Error saving lineatura:', error);
    }
  };

  const handleDeleteLineatura = async (item: CatalogItem) => {
    const confirmed = window.confirm(
      `¿Está seguro de eliminar esta lineatura?\n\n${item.name}\n\nEsta acción no se puede deshacer.`
    );
    
    if (!confirmed) return;

    try {
      const res = await fetch(`/api/lineaturas/${item.id}`, { method: 'DELETE' });
      if (res.ok) {
        setMessage('Lineatura eliminada exitosamente');
        setTimeout(() => setMessage(''), 3000);
        loadCatalogs();
      }
    } catch (error) {
      console.error('Error deleting lineatura:', error);
    }
  };

  const filteredPinzas = pinzas.filter(p =>
    p.name.toLowerCase().includes(pinzaSearch.toLowerCase())
  );

  const filteredLineaturas = lineaturas.filter(l =>
    l.name.toLowerCase().includes(lineaturaSearch.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div className="mb-4">
          <Link
            to="/"
            className="inline-flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-3"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-sm">Volver</span>
          </Link>
          <div className="flex items-center space-x-2">
            <div className="bg-purple-600 p-2 rounded-lg">
              <Package className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Catálogos de Producción</h2>
              <p className="text-sm text-gray-600">Gestiona pinzas y lineaturas</p>
            </div>
          </div>
        </div>

        {message && (
          <div className="mb-4 p-3 rounded-lg bg-green-50 text-green-800 border border-green-200 text-sm">
            {message}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Pinzas Section */}
          <div>
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-xl font-bold text-gray-900">Pinzas</h3>
              <button
                onClick={() => {
                  setEditingPinza(null);
                  setShowPinzaModal(true);
                }}
                className="flex items-center space-x-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-3 py-1.5 text-sm rounded-lg shadow-lg hover:shadow-xl hover:from-blue-700 hover:to-blue-800 transition-all duration-200 font-medium"
              >
                <Plus className="w-4 h-4" />
                <span>Nueva Pinza</span>
              </button>
            </div>

            <div className="mb-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Buscar pinza..."
                  value={pinzaSearch}
                  onChange={(e) => setPinzaSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent shadow-sm"
                />
              </div>
            </div>

            {isLoadingPinzas ? (
              <div className="bg-white rounded-lg shadow-md p-6 text-center">
                <p className="text-gray-500 text-sm">Cargando pinzas...</p>
              </div>
            ) : (
              <>
                {filteredPinzas.length > 0 ? (
                  <div className="bg-white rounded-lg shadow-md overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                          <th className="px-4 py-2 text-left text-xs font-semibold text-gray-700">
                            Pinza
                          </th>
                          <th className="px-4 py-2 text-center text-xs font-semibold text-gray-700">
                            Acciones
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {filteredPinzas.map((pinza) => (
                          <tr key={pinza.id} className="hover:bg-gray-50 transition-colors">
                            <td className="px-4 py-2">
                              <span className="font-semibold text-gray-900">{pinza.name}</span>
                            </td>
                            <td className="px-4 py-2">
                              <div className="flex items-center justify-center space-x-2">
                                <button
                                  onClick={() => {
                                    setEditingPinza(pinza);
                                    setShowPinzaModal(true);
                                  }}
                                  className="flex items-center space-x-1 px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                                >
                                  <Edit className="w-3 h-3" />
                                  <span>Editar</span>
                                </button>
                                <button
                                  onClick={() => handleDeletePinza(pinza)}
                                  className="flex items-center space-x-1 px-2 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Eliminar</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="bg-white rounded-lg shadow-md p-6 text-center">
                    <p className="text-gray-500 text-sm">
                      {pinzaSearch
                        ? 'No se encontraron pinzas con ese criterio'
                        : 'No hay pinzas registradas. Agrega tu primera pinza usando el botón "Nueva Pinza"'}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Lineaturas Section */}
          <div>
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-xl font-bold text-gray-900">Lineaturas</h3>
              <button
                onClick={() => {
                  setEditingLineatura(null);
                  setShowLineaturaModal(true);
                }}
                className="flex items-center space-x-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-3 py-1.5 text-sm rounded-lg shadow-lg hover:shadow-xl hover:from-blue-700 hover:to-blue-800 transition-all duration-200 font-medium"
              >
                <Plus className="w-4 h-4" />
                <span>Nueva Lineatura</span>
              </button>
            </div>

            <div className="mb-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Buscar lineatura..."
                  value={lineaturaSearch}
                  onChange={(e) => setLineaturaSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent shadow-sm"
                />
              </div>
            </div>

            {isLoadingLineaturas ? (
              <div className="bg-white rounded-lg shadow-md p-6 text-center">
                <p className="text-gray-500 text-sm">Cargando lineaturas...</p>
              </div>
            ) : (
              <>
                {filteredLineaturas.length > 0 ? (
                  <div className="bg-white rounded-lg shadow-md overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                          <th className="px-4 py-2 text-left text-xs font-semibold text-gray-700">
                            Lineatura
                          </th>
                          <th className="px-4 py-2 text-center text-xs font-semibold text-gray-700">
                            Acciones
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {filteredLineaturas.map((lineatura) => (
                          <tr key={lineatura.id} className="hover:bg-gray-50 transition-colors">
                            <td className="px-4 py-2">
                              <span className="font-semibold text-gray-900">{lineatura.name}</span>
                            </td>
                            <td className="px-4 py-2">
                              <div className="flex items-center justify-center space-x-2">
                                <button
                                  onClick={() => {
                                    setEditingLineatura(lineatura);
                                    setShowLineaturaModal(true);
                                  }}
                                  className="flex items-center space-x-1 px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                                >
                                  <Edit className="w-3 h-3" />
                                  <span>Editar</span>
                                </button>
                                <button
                                  onClick={() => handleDeleteLineatura(lineatura)}
                                  className="flex items-center space-x-1 px-2 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Eliminar</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="bg-white rounded-lg shadow-md p-6 text-center">
                    <p className="text-gray-500 text-sm">
                      {lineaturaSearch
                        ? 'No se encontraron lineaturas con ese criterio'
                        : 'No hay lineaturas registradas. Agrega tu primera lineatura usando el botón "Nueva Lineatura"'}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-3">
          <p className="text-xs text-blue-900">
            <strong>Nota:</strong> Los catálogos de pinzas y lineaturas aparecen como opciones
            en los dropdowns al crear órdenes. Puedes dejar estos campos vacíos si no son necesarios
            para un ítem específico.
          </p>
        </div>
      </div>

      <EditModal
        isOpen={showPinzaModal}
        onClose={() => {
          setShowPinzaModal(false);
          setEditingPinza(null);
        }}
        item={editingPinza}
        title="Pinza"
        onSave={handleSavePinza}
      />

      <EditModal
        isOpen={showLineaturaModal}
        onClose={() => {
          setShowLineaturaModal(false);
          setEditingLineatura(null);
        }}
        item={editingLineatura}
        title="Lineatura"
        onSave={handleSaveLineatura}
      />
    </div>
  );
}
