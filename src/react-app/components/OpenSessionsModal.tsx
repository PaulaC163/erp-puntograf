import { useState, useEffect } from 'react';
import { X, Clock, AlertTriangle, CheckCircle, Loader2, User } from 'lucide-react';

interface OpenSession {
  id: number;
  user_id: number;
  user_name: string;
  clock_in_at: string;
  entry_date: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSessionClosed: () => void;
}

export default function OpenSessionsModal({ isOpen, onClose, onSessionClosed }: Props) {
  const [sessions, setSessions] = useState<OpenSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [closingId, setClosingId] = useState<number | null>(null);
  const [isClosingAll, setIsClosingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadOpenSessions();
    }
  }, [isOpen]);

  const loadOpenSessions = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/jornadas/open');
      if (response.ok) {
        const data = await response.json();
        setSessions(data);
      } else {
        const errorData = await response.json();
        setError(errorData.error || 'Error al cargar sesiones');
      }
    } catch (err) {
      console.error('Error loading open sessions:', err);
      setError('Error de conexión');
    } finally {
      setIsLoading(false);
    }
  };

  const closeSession = async (sessionId: number) => {
    const session = sessions.find(s => s.id === sessionId);
    if (!session) return;
    
    if (!confirm(`¿Está seguro de cerrar esta jornada?\n\nUsuario: ${session.user_name}\nEntrada: ${formatDateTime(session.clock_in_at)}\n\nEsta acción cerrará la jornada automáticamente a las 6:00 PM del día registrado.`)) {
      return;
    }
    
    setClosingId(sessionId);
    setError(null);
    try {
      const response = await fetch(`/api/jornadas/${sessionId}/force-close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      
      if (response.ok) {
        // Remove from list
        setSessions(prev => prev.filter(s => s.id !== sessionId));
        onSessionClosed();
      } else {
        const errorData = await response.json();
        setError(errorData.error || 'Error al cerrar sesión');
      }
    } catch (err) {
      console.error('Error closing session:', err);
      setError('Error de conexión');
    } finally {
      setClosingId(null);
    }
  };

  const closeAllSessions = async () => {
    if (sessions.length === 0) return;
    
    if (!confirm(`¿Está seguro de cerrar TODAS las ${sessions.length} jornadas abiertas?\n\nEsta acción cerrará automáticamente todas las jornadas pendientes a las 6:00 PM de sus respectivos días.`)) {
      return;
    }
    
    setIsClosingAll(true);
    setError(null);
    
    let closedCount = 0;
    let errorCount = 0;
    
    for (const session of sessions) {
      try {
        const response = await fetch(`/api/jornadas/${session.id}/force-close`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        });
        
        if (response.ok) {
          closedCount++;
        } else {
          errorCount++;
        }
      } catch {
        errorCount++;
      }
    }
    
    // Reload sessions to show remaining (if any errors)
    await loadOpenSessions();
    onSessionClosed();
    
    if (errorCount > 0) {
      setError(`Se cerraron ${closedCount} jornadas. ${errorCount} tuvieron errores.`);
    }
    
    setIsClosingAll(false);
  };

  const formatDateTime = (isoString: string): string => {
    const date = new Date(isoString);
    return date.toLocaleString('es-CO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const getTimeSinceOpen = (clockInAt: string): string => {
    const now = new Date();
    const clockIn = new Date(clockInAt);
    const diffMs = now.getTime() - clockIn.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);
    
    if (diffDays > 0) {
      return `${diffDays} día${diffDays > 1 ? 's' : ''} abierta`;
    }
    return `${diffHours} hora${diffHours !== 1 ? 's' : ''} abierta`;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 p-4 pt-8">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <AlertTriangle className="w-6 h-6 text-white" />
            <h3 className="text-xl font-bold text-white">Jornadas Abiertas</h3>
          </div>
          <button
            onClick={onClose}
            className="text-white hover:bg-white/20 p-2 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {error && (
            <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-12">
              <Loader2 className="w-10 h-10 text-amber-500 animate-spin mb-3" />
              <p className="text-gray-600">Cargando sesiones abiertas...</p>
            </div>
          ) : sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <CheckCircle className="w-16 h-16 text-green-500 mb-4" />
              <h4 className="text-xl font-semibold text-gray-900 mb-2">Todo en orden</h4>
              <p className="text-gray-600 text-center">
                No hay jornadas abiertas pendientes de cerrar.
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[50vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <p className="text-sm text-gray-600">
                  Las siguientes jornadas no fueron cerradas correctamente.
                </p>
                {sessions.length > 1 && (
                  <button
                    onClick={closeAllSessions}
                    disabled={isClosingAll || closingId !== null}
                    className="flex items-center space-x-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
                  >
                    {isClosingAll ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle className="w-4 h-4" />
                    )}
                    <span>{isClosingAll ? 'Cerrando todas...' : `Cerrar Todas (${sessions.length})`}</span>
                  </button>
                )}
              </div>
              
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-lg p-4"
                >
                  <div className="flex items-center space-x-4">
                    <div className="bg-amber-100 p-2 rounded-full">
                      <User className="w-5 h-5 text-amber-700" />
                    </div>
                    <div>
                      <h5 className="font-semibold text-gray-900">{session.user_name}</h5>
                      <div className="flex items-center space-x-3 text-sm text-gray-600">
                        <span className="flex items-center space-x-1">
                          <Clock className="w-4 h-4" />
                          <span>Entrada: {formatDateTime(session.clock_in_at)}</span>
                        </span>
                      </div>
                      <p className="text-xs text-amber-700 font-medium mt-1">
                        {getTimeSinceOpen(session.clock_in_at)}
                      </p>
                    </div>
                  </div>
                  
                  <button
                    onClick={() => closeSession(session.id)}
                    disabled={closingId === session.id}
                    className="flex items-center space-x-2 bg-amber-600 text-white px-4 py-2 rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {closingId === session.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle className="w-4 h-4" />
                    )}
                    <span>{closingId === session.id ? 'Cerrando...' : 'Cerrar'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-gray-50 px-6 py-4 flex justify-end border-t">
          <button
            onClick={onClose}
            className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 transition-colors font-medium"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
