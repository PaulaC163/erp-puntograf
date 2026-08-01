import { useState, useEffect } from 'react';
import { Plus, Search, Edit, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import AddClientModal from '@/react-app/components/AddClientModal';
import { useAuth } from '@/react-app/contexts/AuthContext';

interface Client {
  id: number;
  name: string;
  nit: string;
  phone?: string;
  address?: string;
  city?: string;
  email?: string;
}

type JornadaStatus = 'IDLE' | 'OPEN' | 'ON_BREAK' | 'CLOSED';

export default function Clientes() {
  const { user } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [clients, setClients] = useState<Client[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [jornadaStatus, setJornadaStatus] = useState<JornadaStatus>('IDLE');
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalClients, setTotalClients] = useState(0);
  const clientsPerPage = 50;

  useEffect(() => {
    loadClients();
    if (user) {
      loadJornadaStatus();
    }
  }, [currentPage, user]);
  
  // Reset to page 1 and reload when search term changes
  useEffect(() => {
    setCurrentPage(1);
    loadClients();
  }, [searchTerm]);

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

  const loadClients = async () => {
    setIsLoading(true);
    try {
      const searchParam = searchTerm.trim() ? `&search=${encodeURIComponent(searchTerm.trim())}` : '';
      const response = await fetch(`/api/clients?page=${currentPage}&limit=${clientsPerPage}${searchParam}`);
      if (response.ok) {
        const data = await response.json();
        setClients(data);
        
        // Get pagination info from headers
        const totalCount = parseInt(response.headers.get('X-Total-Count') || '0');
        const pages = parseInt(response.headers.get('X-Total-Pages') || '1');
        
        setTotalClients(totalCount);
        setTotalPages(pages);
      }
    } catch (error) {
      console.error('Error loading clients:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClientAdded = () => {
    loadClients();
    setShowAddModal(false);
    setEditingClient(null);
  };

  const handleEditClient = (client: Client) => {
    setEditingClient(client);
    setShowAddModal(true);
  };

  const handleDeleteClient = async (client: Client) => {
    const confirmed = window.confirm(
      `¿Está seguro de eliminar el cliente?\n\n${client.name}\nNIT: ${client.nit}\n\nEsta acción no se puede deshacer.`
    );

    if (!confirmed) return;

    try {
      const response = await fetch(`/api/clients/${client.id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        // If we deleted the last client on this page and it's not page 1, go back one page
        if (clients.length === 1 && currentPage > 1) {
          setCurrentPage(currentPage - 1);
        } else {
          loadClients();
        }
      } else {
        alert('Error al eliminar el cliente');
      }
    } catch (error) {
      console.error('Error deleting client:', error);
      alert('Error al eliminar el cliente');
    }
  };

  const handlePreviousPage = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) {
      setCurrentPage(currentPage + 1);
    }
  };

  // Filter clients by name and NIT only (client-side filtering within current page)
  const filteredClients = (() => {
    if (!searchTerm) return clients;
    
    const query = searchTerm.toLowerCase();
    
    // First, try to find clients that START with the query
    const startsWithResults = clients.filter(client =>
      client.name.toLowerCase().startsWith(query) ||
      client.nit.startsWith(searchTerm)
    );
    
    // If we found results that start with the query, return those
    if (startsWithResults.length > 0) {
      return startsWithResults;
    }
    
    // Otherwise, search anywhere in name or NIT
    return clients.filter(client =>
      client.name.toLowerCase().includes(query) ||
      client.nit.includes(searchTerm)
    );
  })();

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Clientes</h2>
            <p className="text-sm text-gray-600">
              {totalClients > 0 ? `${totalClients} clientes registrados` : 'Gestiona tu base de clientes'}
            </p>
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
              <span>Nuevo Cliente</span>
            </button>
          </div>
        </div>

        <div className="mb-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar en esta página por nombre o NIT..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent shadow-sm"
            />
          </div>
        </div>

        {/* Pagination Controls - Top */}
        {!isLoading && totalPages > 1 && (
          <div className="mb-4 flex items-center justify-between bg-white px-4 py-3 rounded-lg shadow-md">
            <div className="flex items-center space-x-2">
              <span className="text-sm text-gray-700">
                Página <span className="font-semibold">{currentPage}</span> de{' '}
                <span className="font-semibold">{totalPages}</span>
              </span>
              <span className="text-xs text-gray-500">
                ({((currentPage - 1) * clientsPerPage) + 1}-{Math.min(currentPage * clientsPerPage, totalClients)} de {totalClients} clientes)
              </span>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={handlePreviousPage}
                disabled={currentPage === 1}
                className="flex items-center space-x-1 px-3 py-1.5 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Anterior</span>
              </button>
              <button
                onClick={handleNextPage}
                disabled={currentPage === totalPages}
                className="flex items-center space-x-1 px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>Siguiente</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="text-center py-12">
            <p className="text-gray-500">Cargando clientes...</p>
          </div>
        ) : (
          <>
            {filteredClients.length > 0 ? (
              <>
                <div className="bg-white rounded-lg shadow-md overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-semibold text-gray-700">
                          Cliente
                        </th>
                        <th className="px-4 py-2 text-left text-xs font-semibold text-gray-700">
                          NIT / CC
                        </th>
                        <th className="px-4 py-2 text-left text-xs font-semibold text-gray-700">
                          Teléfono
                        </th>
                        <th className="px-4 py-2 text-left text-xs font-semibold text-gray-700">
                          Ciudad
                        </th>
                        <th className="px-4 py-2 text-center text-xs font-semibold text-gray-700">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {filteredClients.map((client) => (
                        <tr 
                          key={client.id} 
                          className="hover:bg-gray-50 transition-colors"
                        >
                          <td className="px-4 py-2">
                            <span className="font-semibold text-gray-900">
                              {client.name}
                            </span>
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <span className="text-gray-600">
                              {client.nit}
                            </span>
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <span className="text-gray-600">
                              {client.phone || '-'}
                            </span>
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <span className="text-gray-600">
                              {client.city || '-'}
                            </span>
                          </td>
                          <td className="px-4 py-2">
                            <div className="flex items-center justify-center space-x-2">
                              <button
                                onClick={() => handleEditClient(client)}
                                className="flex items-center space-x-1 px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                                title="Editar cliente"
                              >
                                <Edit className="w-3 h-3" />
                                <span>Editar</span>
                              </button>
                              <button
                                onClick={() => handleDeleteClient(client)}
                                className="flex items-center space-x-1 px-2 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
                                title="Eliminar cliente"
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
              </>
            ) : (
              <div className="text-center py-12 bg-white rounded-lg shadow-md">
                <p className="text-gray-500">
                  {searchTerm 
                    ? 'No se encontraron clientes con ese criterio en esta página' 
                    : 'No hay clientes registrados. Agrega tu primer cliente usando el botón "Nuevo Cliente"'}
                </p>
              </div>
            )}
          </>
        )}
      </div>

      <AddClientModal
        isOpen={showAddModal}
        onClose={() => {
          setShowAddModal(false);
          setEditingClient(null);
        }}
        onSuccess={handleClientAdded}
        editingClient={editingClient}
      />
    </div>
  );
}
