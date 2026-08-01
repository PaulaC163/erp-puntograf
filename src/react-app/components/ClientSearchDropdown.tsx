import { useState, useRef, useEffect } from 'react';
import { Plus, ChevronDown, Search, Edit } from 'lucide-react';

interface Client {
  id: number;
  name: string;
  nit: string;
  phone?: string;
  address?: string;
  city?: string;
  email?: string;
}

interface ClientSearchDropdownProps {
  value: string;
  onSelect: (client: Client) => void;
  onAddNew: () => void;
  onEdit?: (client: Client) => void;
}

export default function ClientSearchDropdown({
  value,
  onSelect,
  onAddNew,
  onEdit,
}: ClientSearchDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState(value);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSearchTerm(value);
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

  useEffect(() => {
    if (searchTerm.length > 0) {
      searchClients(searchTerm);
    } else {
      setClients([]);
    }
  }, [searchTerm]);

  const searchClients = async (query: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/clients/search?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        setClients(data);
      }
    } catch (error) {
      console.error('Error searching clients:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchTerm(val);
    setIsOpen(true);
    setSelectedIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || clients.length === 0) {
      if (e.key === 'ArrowDown') {
        setIsOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex((prev) => (prev < clients.length - 1 ? prev + 1 : prev));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : -1));
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0 && selectedIndex < clients.length) {
          handleClientSelect(clients[selectedIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setIsOpen(false);
        setSelectedIndex(-1);
        break;
      case 'Tab':
        // Allow Tab to work normally for navigation
        setIsOpen(false);
        setSelectedIndex(-1);
        break;
    }
  };

  const handleClientSelect = (client: Client) => {
    setSearchTerm(client.name);
    onSelect(client);
    setIsOpen(false);
    setSelectedIndex(-1);
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <div className="flex space-x-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            ref={inputRef}
            type="text"
            value={searchTerm}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            onFocus={() => setIsOpen(true)}
            className="w-full pl-9 pr-8 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            placeholder="Buscar cliente por nombre o NIT..."
            autoComplete="off"
          />
          <ChevronDown
            className="absolute right-2 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none"
          />
        </div>
        <button
          type="button"
          onClick={onAddNew}
          className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 transition-colors flex items-center space-x-1 text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo Cliente</span>
        </button>
      </div>

      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded shadow-lg max-h-80 overflow-y-auto">
          {loading ? (
            <div className="px-4 py-3 text-sm text-gray-500">Buscando...</div>
          ) : clients.length > 0 ? (
            clients.map((client, index) => (
              <div
                key={client.id}
                className={`px-4 py-3 border-b border-gray-100 last:border-b-0 flex items-start justify-between group ${
                  index === selectedIndex ? 'bg-blue-100' : 'hover:bg-blue-50'
                }`}
              >
                <div 
                  onClick={() => handleClientSelect(client)}
                  className="flex-1 cursor-pointer"
                >
                  <div className="font-medium text-gray-900">{client.name}</div>
                  <div className="text-sm text-gray-600 mt-1">
                    <span className="font-medium">NIT:</span> {client.nit}
                    {client.phone && (
                      <span className="ml-3">
                        <span className="font-medium">Tel:</span> {client.phone}
                      </span>
                    )}
                  </div>
                  {client.address && (
                    <div className="text-sm text-gray-500 mt-1">
                      {client.address}
                      {client.city && `, ${client.city}`}
                    </div>
                  )}
                </div>
                {onEdit && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit(client);
                      setIsOpen(false);
                    }}
                    className="ml-2 p-1.5 text-blue-600 hover:bg-blue-100 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Editar cliente"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          ) : searchTerm.length > 0 ? (
            <div className="px-4 py-3 text-sm text-gray-500">
              No se encontraron clientes. Use el botón "Nuevo" para agregar uno.
            </div>
          ) : (
            <div className="px-4 py-3 text-sm text-gray-500">
              Escriba para buscar clientes
            </div>
          )}
        </div>
      )}
    </div>
  );
}
