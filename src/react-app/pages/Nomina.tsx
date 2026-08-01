import { useState, useEffect } from 'react';
import { Clock, Coffee, Play, Square, Calendar, User } from 'lucide-react';
import { useAuth } from '@/react-app/contexts/AuthContext';

interface TimeEntry {
  id: number;
  user_id: number;
  user_name: string;
  clock_in_at: string;
  clock_out_at: string | null;
  total_hours: number | null;
  entry_date: string;
}

interface TimeBreak {
  id: number;
  time_entry_id: number;
  break_start_at: string;
  break_end_at: string | null;
  break_duration_minutes: number | null;
  break_type: string;
}

export default function Nomina() {
  const { user } = useAuth();
  const [currentEntry, setCurrentEntry] = useState<TimeEntry | null>(null);
  const [activeBreak, setActiveBreak] = useState<TimeBreak | null>(null);
  const [todayEntries, setTodayEntries] = useState<TimeEntry[]>([]);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [breakTime, setBreakTime] = useState(0);

  useEffect(() => {
    loadTodayData();
  }, []);

  useEffect(() => {
    if (!currentEntry || currentEntry.clock_out_at) {
      setElapsedTime(0);
      return;
    }

    const interval = setInterval(() => {
      const start = new Date(currentEntry.clock_in_at).getTime();
      const now = Date.now();
      const diff = Math.floor((now - start) / 1000);
      setElapsedTime(diff);
    }, 1000);

    return () => clearInterval(interval);
  }, [currentEntry]);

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

  const loadTodayData = async () => {
    try {
      const [entriesRes, activeBreakRes] = await Promise.all([
        fetch('/api/time-entries/today'),
        fetch('/api/time-breaks/active'),
      ]);

      if (entriesRes.ok) {
        const entries = await entriesRes.json();
        setTodayEntries(entries);
        const active = entries.find((e: TimeEntry) => !e.clock_out_at);
        setCurrentEntry(active || null);
      }

      if (activeBreakRes.ok) {
        const breakData = await activeBreakRes.json();
        setActiveBreak(breakData.break || null);
      }
    } catch (error) {
      console.error('Error loading data:', error);
    }
  };

  const handleClockIn = async () => {
    try {
      const res = await fetch('/api/time-entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user?.id || 1,
          user_name: user?.name || 'Usuario',
        }),
      });

      if (res.ok) {
        await loadTodayData();
      }
    } catch (error) {
      console.error('Error clocking in:', error);
    }
  };

  const handleClockOut = async () => {
    if (!currentEntry) return;

    try {
      const res = await fetch(`/api/time-entries/${currentEntry.id}/clock-out`, {
        method: 'PUT',
      });

      if (res.ok) {
        await loadTodayData();
      }
    } catch (error) {
      console.error('Error clocking out:', error);
    }
  };

  const handleStartBreak = async (breakType: string) => {
    if (!currentEntry || activeBreak) return;

    try {
      const res = await fetch('/api/time-breaks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          time_entry_id: currentEntry.id,
          break_type: breakType,
        }),
      });

      if (res.ok) {
        await loadTodayData();
      }
    } catch (error) {
      console.error('Error starting break:', error);
    }
  };

  const handleEndBreak = async () => {
    if (!activeBreak) return;

    try {
      const res = await fetch(`/api/time-breaks/${activeBreak.id}/end`, {
        method: 'PUT',
      });

      if (res.ok) {
        await loadTodayData();
      }
    } catch (error) {
      console.error('Error ending break:', error);
    }
  };

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getTotalWorkedToday = () => {
    return todayEntries.reduce((sum, entry) => sum + (entry.total_hours || 0), 0);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <div className="flex items-center space-x-3 mb-2">
            <div className="bg-blue-600 p-3 rounded-lg">
              <Clock className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="text-3xl font-bold text-gray-900">Control de Horas</h2>
              <p className="text-sm text-gray-600">Registro de tiempo trabajado</p>
            </div>
          </div>
        </div>

        {/* Time Clock Card */}
        <div className="bg-white rounded-2xl shadow-xl p-8 mb-6">
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center space-x-3">
              <User className="w-5 h-5 text-gray-500" />
              <span className="text-lg font-medium text-gray-700">{user?.name || 'Usuario'}</span>
            </div>
            <div className="flex items-center space-x-2 text-gray-500">
              <Calendar className="w-5 h-5" />
              <span className="text-sm">{new Date().toLocaleDateString('es-CO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
            </div>
          </div>

          {/* Timer Display */}
          <div className="text-center mb-8">
            <div className="inline-block bg-gradient-to-br from-blue-50 to-blue-100 rounded-2xl px-12 py-8 mb-4">
              <div className="text-6xl font-bold text-blue-600 font-mono">
                {formatTime(elapsedTime)}
              </div>
              {activeBreak && (
                <div className="mt-3 flex items-center justify-center space-x-2 text-orange-600">
                  <Coffee className="w-5 h-5" />
                  <span className="text-lg font-medium">Pausa: {formatTime(breakTime)}</span>
                </div>
              )}
            </div>
            <p className="text-gray-600">
              {!currentEntry && 'No has iniciado tu jornada'}
              {currentEntry && !currentEntry.clock_out_at && !activeBreak && 'Trabajando...'}
              {activeBreak && 'En pausa'}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-3 justify-center">
            {!currentEntry && (
              <button
                onClick={handleClockIn}
                className="flex items-center space-x-2 bg-gradient-to-r from-green-600 to-green-700 text-white px-8 py-4 rounded-xl shadow-lg hover:shadow-xl hover:from-green-700 hover:to-green-800 transition-all duration-200 font-medium text-lg"
              >
                <Play className="w-5 h-5" />
                <span>Iniciar Jornada</span>
              </button>
            )}

            {currentEntry && !currentEntry.clock_out_at && !activeBreak && (
              <>
                <button
                  onClick={() => handleStartBreak('lunch')}
                  className="flex items-center space-x-2 bg-gradient-to-r from-orange-500 to-orange-600 text-white px-6 py-4 rounded-xl shadow-lg hover:shadow-xl hover:from-orange-600 hover:to-orange-700 transition-all duration-200 font-medium"
                >
                  <Coffee className="w-5 h-5" />
                  <span>Iniciar Almuerzo</span>
                </button>
                <button
                  onClick={() => handleStartBreak('break')}
                  className="flex items-center space-x-2 bg-gradient-to-r from-yellow-500 to-yellow-600 text-white px-6 py-4 rounded-xl shadow-lg hover:shadow-xl hover:from-yellow-600 hover:to-yellow-700 transition-all duration-200 font-medium"
                >
                  <Coffee className="w-5 h-5" />
                  <span>Iniciar Pausa</span>
                </button>
                <button
                  onClick={handleClockOut}
                  className="flex items-center space-x-2 bg-gradient-to-r from-red-600 to-red-700 text-white px-6 py-4 rounded-xl shadow-lg hover:shadow-xl hover:from-red-700 hover:to-red-800 transition-all duration-200 font-medium"
                >
                  <Square className="w-5 h-5" />
                  <span>Finalizar Jornada</span>
                </button>
              </>
            )}

            {activeBreak && (
              <button
                onClick={handleEndBreak}
                className="flex items-center space-x-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-8 py-4 rounded-xl shadow-lg hover:shadow-xl hover:from-blue-700 hover:to-blue-800 transition-all duration-200 font-medium text-lg"
              >
                <Play className="w-5 h-5" />
                <span>Finalizar Pausa</span>
              </button>
            )}
          </div>
        </div>

        {/* Today's Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-white rounded-xl shadow-md p-6">
            <div className="text-sm text-gray-600 mb-1">Horas trabajadas hoy</div>
            <div className="text-3xl font-bold text-gray-900">
              {getTotalWorkedToday().toFixed(2)}h
            </div>
          </div>
          <div className="bg-white rounded-xl shadow-md p-6">
            <div className="text-sm text-gray-600 mb-1">Entrada</div>
            <div className="text-3xl font-bold text-gray-900">
              {currentEntry ? formatDateTime(currentEntry.clock_in_at) : '--:--'}
            </div>
          </div>
          <div className="bg-white rounded-xl shadow-md p-6">
            <div className="text-sm text-gray-600 mb-1">Salida</div>
            <div className="text-3xl font-bold text-gray-900">
              {currentEntry?.clock_out_at ? formatDateTime(currentEntry.clock_out_at) : '--:--'}
            </div>
          </div>
        </div>

        {/* Today's Entries */}
        {todayEntries.length > 0 && (
          <div className="bg-white rounded-xl shadow-md overflow-hidden">
            <div className="px-6 py-4 bg-gray-50 border-b">
              <h3 className="text-lg font-semibold text-gray-900">Registros de Hoy</h3>
            </div>
            <div className="overflow-x-auto -mx-4 sm:mx-0">
              <div className="inline-block min-w-full align-middle">
                <table className="min-w-full">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="px-4 sm:px-6 py-3 text-left text-xs font-semibold text-gray-700 whitespace-nowrap">Entrada</th>
                      <th className="px-4 sm:px-6 py-3 text-left text-xs font-semibold text-gray-700 whitespace-nowrap">Salida</th>
                      <th className="px-4 sm:px-6 py-3 text-right text-xs font-semibold text-gray-700 whitespace-nowrap">Horas</th>
                      <th className="px-4 sm:px-6 py-3 text-center text-xs font-semibold text-gray-700 whitespace-nowrap">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {todayEntries.map((entry) => (
                      <tr key={entry.id} className="hover:bg-gray-50">
                        <td className="px-4 sm:px-6 py-4 text-sm text-gray-900 whitespace-nowrap">
                          {formatDateTime(entry.clock_in_at)}
                        </td>
                        <td className="px-4 sm:px-6 py-4 text-sm text-gray-900 whitespace-nowrap">
                          {entry.clock_out_at ? formatDateTime(entry.clock_out_at) : '--:--'}
                        </td>
                        <td className="px-4 sm:px-6 py-4 text-sm text-right text-gray-900 font-semibold whitespace-nowrap">
                          {entry.total_hours ? entry.total_hours.toFixed(2) + 'h' : '--'}
                        </td>
                        <td className="px-4 sm:px-6 py-4 text-center whitespace-nowrap">
                          {!entry.clock_out_at ? (
                            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                              Activa
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                              Finalizada
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
