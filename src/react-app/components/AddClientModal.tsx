import { useState, useEffect } from 'react';
import { X, AlertTriangle } from 'lucide-react';

interface Client {
  id: number;
  name: string;
  nit: string;
  phone?: string;
  address?: string;
  city?: string;
  email?: string;
}

interface AddClientModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (client: any) => void;
  editingClient?: Client | null;
}

export default function AddClientModal({
  isOpen,
  onClose,
  onSuccess,
  editingClient = null,
}: AddClientModalProps) {
  const [name, setName] = useState('');
  const [nit, setNit] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [similarWarning, setSimilarWarning] = useState<{ message: string; similar: any[] } | null>(null);

  useEffect(() => {
    if (editingClient) {
      setName(editingClient.name);
      setNit(editingClient.nit);
      setPhone(editingClient.phone || '');
      setAddress(editingClient.address || '');
      setCity(editingClient.city || '');
      setEmail(editingClient.email || '');
    }
    setSimilarWarning(null);
    setError('');
  }, [editingClient, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent, force: boolean = false) => {
    e.preventDefault();
    setError('');
    if (!force) setSimilarWarning(null);

    if (!name.trim()) {
      setError('El nombre es requerido');
      return;
    }

    if (!nit.trim()) {
      setError('El NIT es requerido');
      return;
    }

    setLoading(true);

    try {
      const url = editingClient 
        ? `/api/clients/${editingClient.id}` 
        : '/api/clients';
      
      const method = editingClient ? 'PUT' : 'POST';

      console.log('Creating/updating client:', { url, method, name: name.trim(), nit: nit.trim(), force });

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          nit: nit.trim(),
          phone: phone.trim() || null,
          address: address.trim() || null,
          city: city.trim() || null,
          email: email.trim() || null,
          force: force,
        }),
        signal: AbortSignal.timeout(10000)
      });

      console.log('Response status:', res.status);

      if (res.ok) {
        const client = await res.json();
        console.log('Client created/updated successfully:', client);
        // Call onSuccess FIRST to update the form, THEN close
        onSuccess(client);
        handleClose();
      } else if (res.status === 409) {
        // Similar clients found
        const data = await res.json();
        console.log('Similar clients found:', data);
        setSimilarWarning({
          message: data.error,
          similar: data.similar || []
        });
      } else {
        let errorText = '';
        try {
          errorText = await res.text();
        } catch (textErr) {
          console.error('Error reading response text:', textErr);
          errorText = '';
        }
        console.error('Error response:', res.status, errorText);
        try {
          const data = JSON.parse(errorText);
          setError(data.error || `Error al ${editingClient ? 'actualizar' : 'crear'} cliente`);
        } catch {
          if (errorText && errorText.length > 0) {
            setError(`Error ${res.status}: ${errorText.substring(0, 200)}`);
          } else {
            setError(`Error ${res.status}: Error del servidor. Intente de nuevo.`);
          }
        }
      }
    } catch (err) {
      console.error('Client creation error:', err);
      let errorMsg = 'Error de conexión';
      
      if (err instanceof Error) {
        if (err.name === 'TimeoutError') {
          errorMsg = 'La conexión está tardando mucho. Verifique su internet.';
        } else if (err.message.includes('fetch') || err.message.includes('network')) {
          errorMsg = 'No se pudo conectar con el servidor. Verifique su conexión.';
        } else {
          errorMsg = `Error: ${err.message}`;
        }
      }
      
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleForceCreate = (e: React.FormEvent) => {
    handleSubmit(e, true);
  };

  const handleClose = () => {
    setName('');
    setNit('');
    setPhone('');
    setAddress('');
    setCity('');
    setEmail('');
    setError('');
    setSimilarWarning(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[60]">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h3 className="text-xl font-bold text-gray-900">
            {editingClient ? 'Editar Cliente' : 'Nuevo Cliente'}
          </h3>
          <button
            onClick={handleClose}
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
                  <p className="font-medium">Clientes similares encontrados</p>
                  <ul className="mt-2 text-sm space-y-1">
                    {similarWarning.similar.map((c: any, idx: number) => (
                      <li key={idx} className="text-amber-700">• {c.name} (NIT: {c.nit})</li>
                    ))}
                  </ul>
                  <p className="mt-2 text-sm">¿Desea crear un cliente nuevo de todos modos?</p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={handleForceCreate}
                      disabled={loading}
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
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Nombre o Razón Social <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSimilarWarning(null);
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Papelería El Estudiante"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              NIT o CC <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={nit}
              onChange={(e) => {
                // Only allow numbers and dashes
                const value = e.target.value.replace(/[^0-9-]/g, '');
                setNit(value);
                setSimilarWarning(null);
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="900123456-7"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Teléfono
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => {
                  // Only allow numbers and dashes
                  const value = e.target.value.replace(/[^0-9-]/g, '');
                  setPhone(value);
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="601-2345678"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Ciudad
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Bogotá"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Dirección
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Carrera 69 P 70-67"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="contacto@empresa.com"
            />
          </div>

          <div className="flex justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-gray-700 bg-gray-200 rounded hover:bg-gray-300 transition-colors"
              disabled={loading}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || !!similarWarning}
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {loading ? 'Guardando...' : (editingClient ? 'Actualizar Cliente' : 'Guardar Cliente')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
