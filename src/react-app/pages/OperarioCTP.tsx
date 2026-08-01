import { useState, useEffect } from 'react';
import { Clock, Coffee, Wrench, Package, FileText } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '@/react-app/contexts/AuthContext';

interface TimeEntry {
  id: number;
  user_id: number;
  clock_in_at: string;
  clock_out_at: string | null;
}

interface TimeBreak {
  id: number;
  time_entry_id: number;
  break_start_at: string;
  break_end_at: string | null;
  break_duration_minutes: number | null;
  break_type: string;
}

export default function OperarioCTP() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [activeTimeEntry, setActiveTimeEntry] = useState<TimeEntry | null>(null);
  const [activeBreak, setActiveBreak] = useState<TimeBreak | null>(null);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [breakTime, setBreakTime] = useState(0);
  const [currentDateTime, setCurrentDateTime] = useState(new Date());
  const [isStartingJornada, setIsStartingJornada] = useState(false);
  const [showBreakConfirmation, setShowBreakConfirmation] = useState<'salida' | 'entrada' | null>(null);
  const [showFinishConfirmation, setShowFinishConfirmation] = useState(false);
  const [isProcessingBreak, setIsProcessingBreak] = useState(false);
  const [isClosingJornada, setIsClosingJornada] = useState(false);

  useEffect(() => {
    if (user) {
      loadActiveTimeEntry();
      
      // Auto-actualizar estado de jornada cada 30 segundos
      const interval = setInterval(() => {
        loadActiveTimeEntry();
      }, 30000);
      
      return () => clearInterval(interval);
    }
  }, [user]);
  
  // Cargar el break activo cuando cambia activeTimeEntry
  useEffect(() => {
    if (activeTimeEntry) {
      loadActiveBreak();
    } else {
      setActiveBreak(null);
    }
  }, [activeTimeEntry]);

  useEffect(() => {
    if (!activeTimeEntry || activeTimeEntry.clock_out_at) {
      setElapsedTime(0);
      return;
    }

    const interval = setInterval(() => {
      const start = new Date(activeTimeEntry.clock_in_at).getTime();
      const now = Date.now();
      const diff = Math.floor((now - start) / 1000);
      setElapsedTime(diff);
    }, 1000);

    return () => clearInterval(interval);
  }, [activeTimeEntry]);

  useEffect(() => {
    if (!activeBreak || activeBreak.break_end_at) {
      setBreakTime(0);
      return;
    }

    const interval = setInterval(() => {
      const start = new Date(activeBreak.break_start_at).getTime();
      const now = Date.now();
      const diff = Math.floor((now - start) / 1000);
      setBreakTime(diff);
    }, 1000);

    return () => clearInterval(interval);
  }, [activeBreak]);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentDateTime(new Date());
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const loadActiveTimeEntry = async () => {
    if (!user) return;
    
    try {
      const response = await fetch('/api/time-entries/today');
      if (response.ok) {
        const entries = await response.json();
        // For Operario CTP (id: -1), we look for entries by name
        const active = entries.find((e: TimeEntry) => 
          (user.id === -1 ? e.user_id === -1 || (e as any).user_name === 'Operario CTP' : e.user_id === user.id) && 
          !e.clock_out_at
        );
        setActiveTimeEntry(active || null);
        
        // Después de cargar la jornada, cargar el break activo
        if (active) {
          await loadActiveBreak();
        }
      }
    } catch (error) {
      console.error('Error loading time entry:', error);
    }
  };

  const loadActiveBreak = async () => {
    if (!user) return;
    
    try {
      const response = await fetch(`/api/time-breaks/active?user_id=${user.id}`);
      if (response.ok) {
        const data = await response.json();
        setActiveBreak(data.break || null);
      }
    } catch (error) {
      console.error('Error loading active break:', error);
    }
  };

  const handleStartJornada = async () => {
    if (!user || isStartingJornada) return;
    
    setIsStartingJornada(true);
    try {
      const res = await fetch('/api/time-entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user.id,
          user_name: user.name,
        }),
      });

      if (res.ok) {
        await loadActiveTimeEntry();
      } else {
        const error = await res.json();
        alert(error.error || 'Error al iniciar jornada');
      }
    } catch (error) {
      console.error('Error starting work day:', error);
      alert('Error al iniciar jornada');
    } finally {
      setIsStartingJornada(false);
    }
  };

  const handleStartBreak = async (breakType: string) => {
    if (!activeTimeEntry || activeBreak || isProcessingBreak) return;

    setIsProcessingBreak(true);
    setShowBreakConfirmation(null);
    try {
      const res = await fetch('/api/time-breaks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          time_entry_id: activeTimeEntry.id,
          break_type: breakType,
        }),
      });

      if (res.ok) {
        await loadActiveBreak();
      }
    } catch (error) {
      console.error('Error starting break:', error);
    } finally {
      setIsProcessingBreak(false);
    }
  };

  const handleEndBreak = async () => {
    if (!activeBreak || isProcessingBreak) return;

    setIsProcessingBreak(true);
    setShowBreakConfirmation(null);
    try {
      const res = await fetch(`/api/time-breaks/${activeBreak.id}/end`, {
        method: 'PUT',
      });

      if (res.ok) {
        setActiveBreak(null);
        await loadActiveBreak();
      }
    } catch (error) {
      console.error('Error ending break:', error);
    } finally {
      setIsProcessingBreak(false);
    }
  };

  const handleClockOut = async () => {
    if (!activeTimeEntry || activeTimeEntry.clock_out_at || isClosingJornada) return;

    setIsClosingJornada(true);
    setShowFinishConfirmation(false);
    try {
      const res = await fetch(`/api/time-entries/${activeTimeEntry.id}/clock-out`, {
        method: 'PUT',
      });

      if (res.ok) {
        logout();
        navigate('/login');
      }
    } catch (error) {
      console.error('Error ending work day:', error);
      alert('Error al finalizar la jornada');
    } finally {
      setIsClosingJornada(false);
    }
  };

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const formatCurrentTime = (date: Date) => {
    return date.toLocaleTimeString('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  };

  const formatCurrentDate = (date: Date) => {
    return date.toLocaleDateString('es-CO', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-cyan-50 to-blue-100">
      {/* Modal de Confirmación de Finalizar Jornada */}
      {showFinishConfirmation && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[200] animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full mx-4 animate-in zoom-in duration-300">
            <div className="rounded-t-3xl p-8 text-center bg-gradient-to-br from-red-600 via-red-700 to-rose-600">
              <div className="inline-flex items-center justify-center w-24 h-24 bg-white/20 backdrop-blur-sm rounded-full mb-4 animate-pulse">
                <Clock className="w-12 h-12 text-white" />
              </div>
              <h3 className="text-3xl font-bold text-white mb-2">
                🏁 Finalizar Jornada
              </h3>
              <p className="text-white/90 text-lg font-medium">
                {user?.name}, ¿deseas finalizar tu jornada laboral?
              </p>
            </div>
            
            <div className="p-8 space-y-5">
              <div className="rounded-2xl p-6 bg-gradient-to-br from-blue-50 to-indigo-50 border-2 border-blue-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold text-blue-900">⏱️ Tiempo trabajado hoy</span>
                </div>
                <div className="text-4xl font-bold text-blue-900 font-mono text-center mb-2">
                  {formatTime(elapsedTime)}
                </div>
                <div className="text-sm text-center text-blue-700">
                  Iniciaste a las {new Date(activeTimeEntry?.clock_in_at || '').toLocaleTimeString('es-CO', { 
                    hour: '2-digit', 
                    minute: '2-digit',
                    hour12: true 
                  })}
                </div>
              </div>

              <div className="rounded-2xl p-5 bg-gradient-to-br from-amber-50 to-orange-50 border-2 border-amber-300">
                <p className="text-sm font-semibold text-amber-900 mb-2 flex items-center gap-2">
                  <span className="text-lg">⚠️</span>
                  Importante
                </p>
                <ul className="text-sm text-amber-800 space-y-1.5">
                  <li className="flex items-start gap-2">
                    <span className="text-amber-600 mt-0.5">•</span>
                    <span>Se cerrará tu sesión en el sistema</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-amber-600 mt-0.5">•</span>
                    <span>Esta acción no se puede deshacer</span>
                  </li>
                </ul>
              </div>
              
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowFinishConfirmation(false)}
                  className="flex-1 px-6 py-4 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-lg transition-all shadow-sm hover:shadow-md"
                >
                  ❌ Cancelar
                </button>
                <button
                  onClick={handleClockOut}
                  className="flex-1 px-6 py-4 text-white rounded-xl font-bold text-lg transition-all shadow-md hover:shadow-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700"
                >
                  ✓ Finalizar Jornada
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmación de Almuerzo */}
      {showBreakConfirmation && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[200] animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full mx-4 animate-in zoom-in duration-300">
            <div className={`rounded-t-3xl p-8 text-center ${
              showBreakConfirmation === 'salida' 
                ? 'bg-gradient-to-br from-orange-500 via-orange-600 to-red-500' 
                : 'bg-gradient-to-br from-blue-500 via-blue-600 to-indigo-600'
            }`}>
              <div className="inline-flex items-center justify-center w-20 h-20 bg-white/20 backdrop-blur-sm rounded-full mb-4 animate-pulse">
                {showBreakConfirmation === 'salida' ? (
                  <Coffee className="w-10 h-10 text-white" />
                ) : (
                  <Clock className="w-10 h-10 text-white" />
                )}
              </div>
              <h3 className="text-3xl font-bold text-white mb-2">
                {showBreakConfirmation === 'salida' ? '🍽️ Lunch Break' : '✅ Return from Lunch'}
              </h3>
              <p className="text-white/90 text-lg font-medium">
                {showBreakConfirmation === 'salida' 
                  ? `${user?.name}, ¿deseas registrar tu salida a almuerzo?` 
                  : `${user?.name}, ¿deseas registrar tu regreso de almuerzo?`}
              </p>
            </div>
            
            <div className="p-8 space-y-4">
              <div className={`rounded-2xl p-5 text-center ${
                showBreakConfirmation === 'salida' 
                  ? 'bg-orange-50 border-2 border-orange-200' 
                  : 'bg-blue-50 border-2 border-blue-200'
              }`}>
                <p className={`text-lg font-semibold mb-2 ${
                  showBreakConfirmation === 'salida' ? 'text-orange-900' : 'text-blue-900'
                }`}>
                  {showBreakConfirmation === 'salida' 
                    ? '⏸️ Se pausará el contador' 
                    : '▶️ Se reanudará el contador'}
                </p>
                <p className={`text-sm ${
                  showBreakConfirmation === 'salida' ? 'text-orange-700' : 'text-blue-700'
                }`}>
                  {showBreakConfirmation === 'salida' 
                    ? 'Su tiempo de almuerzo comenzará a contarse' 
                    : 'Volverá a contar su tiempo de trabajo'}
                </p>
              </div>
              
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowBreakConfirmation(null)}
                  className="flex-1 px-6 py-4 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-lg transition-all shadow-sm hover:shadow-md"
                >
                  ❌ Cancelar
                </button>
                <button
                  onClick={() => {
                    if (showBreakConfirmation === 'salida') {
                      handleStartBreak('lunch');
                    } else {
                      handleEndBreak();
                    }
                  }}
                  className={`flex-1 px-6 py-4 text-white rounded-xl font-bold text-lg transition-all shadow-md hover:shadow-xl ${
                    showBreakConfirmation === 'salida'
                      ? 'bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-700 hover:to-red-700'
                      : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700'
                  }`}
                >
                  ✓ Confirmar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-full mb-4 shadow-lg">
            <Wrench className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Panel Operario CTP</h1>
          <p className="text-gray-600">Bienvenido, {user?.name}</p>
        </div>

        {/* Current Time Card */}
        <div className="bg-white rounded-2xl shadow-lg p-6 mb-6">
          <div className="flex items-center justify-center gap-4">
            <Clock className="w-8 h-8 text-blue-600" />
            <div className="text-center">
              <div className="text-4xl font-bold text-gray-900 font-mono">
                {formatCurrentTime(currentDateTime)}
              </div>
              <div className="text-gray-600 capitalize">
                {formatCurrentDate(currentDateTime)}
              </div>
            </div>
          </div>
        </div>

        {/* Jornada Controls */}
        <div className="bg-white rounded-2xl shadow-lg p-6 mb-6">
          <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
            <Clock className="w-6 h-6 text-blue-600" />
            Control de Jornada
          </h2>

          {!activeTimeEntry ? (
            // No active time entry - show start button
            <div className="text-center py-8">
              <p className="text-gray-600 mb-6">No has iniciado tu jornada laboral hoy</p>
              <button
                onClick={handleStartJornada}
                disabled={isStartingJornada}
                className="bg-gradient-to-r from-green-500 to-green-600 text-white px-8 py-4 rounded-xl shadow-lg hover:shadow-xl hover:from-green-600 hover:to-green-700 transition-all font-semibold text-lg disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isStartingJornada ? 'Iniciando...' : 'Iniciar Jornada'}
              </button>
            </div>
          ) : (
            // Active time entry - show controls
            <div className="space-y-6">
              {/* Elapsed Time Display */}
              <div className="bg-gradient-to-r from-green-50 to-emerald-50 border-2 border-green-400 rounded-xl p-6">
                <div className="flex items-center justify-center gap-4">
                  <Clock className="w-10 h-10 text-green-600 animate-pulse" />
                  <div className="text-center">
                    <p className="text-sm font-medium text-green-700 mb-1">Tiempo trabajado</p>
                    <div className="text-5xl font-bold text-green-800 font-mono">
                      {formatTime(elapsedTime)}
                    </div>
                    {activeBreak && (
                      <div className="mt-2 flex items-center justify-center gap-2 text-orange-600">
                        <Coffee className="w-4 h-4" />
                        <span className="text-sm font-medium">Almuerzo: {formatTime(breakTime)}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {!activeBreak ? (
                  <button
                    onClick={() => setShowBreakConfirmation('salida')}
                    disabled={isProcessingBreak}
                    className="flex items-center justify-center gap-3 bg-gradient-to-r from-orange-500 to-orange-600 text-white px-6 py-4 rounded-xl shadow-lg hover:shadow-xl hover:from-orange-600 hover:to-orange-700 transition-all font-semibold text-lg disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Coffee className="w-6 h-6" />
                    <span>{isProcessingBreak ? 'Processing...' : 'Lunch Break'}</span>
                  </button>
                ) : (
                  <button
                    onClick={() => setShowBreakConfirmation('entrada')}
                    disabled={isProcessingBreak}
                    className="flex items-center justify-center gap-3 bg-gradient-to-r from-blue-500 to-blue-600 text-white px-6 py-4 rounded-xl shadow-lg hover:shadow-xl hover:from-blue-600 hover:to-blue-700 transition-all font-semibold text-lg disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Clock className="w-6 h-6" />
                    <span>{isProcessingBreak ? 'Processing...' : 'Return from Lunch'}</span>
                  </button>
                )}

                <Link
                  to="/jornada-laboral"
                  className="flex items-center justify-center gap-3 bg-gradient-to-r from-purple-500 to-purple-600 text-white px-6 py-4 rounded-xl shadow-lg hover:shadow-xl hover:from-purple-600 hover:to-purple-700 transition-all font-semibold text-lg"
                >
                  <FileText className="w-6 h-6" />
                  <span>Ver Jornada</span>
                </Link>

                <button
                  onClick={() => setShowFinishConfirmation(true)}
                  disabled={isClosingJornada}
                  className="flex items-center justify-center gap-3 bg-gradient-to-r from-red-500 to-red-600 text-white px-6 py-4 rounded-xl shadow-lg hover:shadow-xl hover:from-red-600 hover:to-red-700 transition-all font-semibold text-lg disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Clock className="w-6 h-6" />
                  <span>{isClosingJornada ? 'Finalizando...' : 'Finalizar Jornada'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Quick Access */}
        <div className="bg-white rounded-2xl shadow-lg p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Acceso Rápido</h2>
          <div className="grid grid-cols-2 gap-4">
            <Link
              to="/catalogo"
              className="flex items-center gap-4 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl hover:shadow-md transition-all border border-blue-200"
            >
              <div className="w-12 h-12 bg-blue-500 rounded-lg flex items-center justify-center">
                <Package className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900">Productos</h3>
                <p className="text-sm text-gray-600">Ver catálogo</p>
              </div>
            </Link>

            <Link
              to="/jornada-laboral"
              className="flex items-center gap-4 p-4 bg-gradient-to-r from-purple-50 to-pink-50 rounded-xl hover:shadow-md transition-all border border-purple-200"
            >
              <div className="w-12 h-12 bg-purple-500 rounded-lg flex items-center justify-center">
                <Clock className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900">Jornada Laboral</h3>
                <p className="text-sm text-gray-600">Ver historial</p>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
