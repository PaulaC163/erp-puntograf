import { useState, useEffect } from 'react';
import { X, Save, Clock } from 'lucide-react';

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

interface EditTimeEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (entryId: number, data: EditTimeEntryData) => Promise<void>;
  entry: TimeEntry;
  breaks: TimeBreak[];
}

export interface EditTimeEntryData {
  clock_in_at: string;
  clock_out_at: string | null;
  lunch_start_at: string | null;
  lunch_end_at: string | null;
}

export default function EditTimeEntryModal({ isOpen, onClose, onSave, entry, breaks }: EditTimeEntryModalProps) {
  const [clockInDate, setClockInDate] = useState('');
  const [clockInTime, setClockInTime] = useState('');
  const [clockOutDate, setClockOutDate] = useState('');
  const [clockOutTime, setClockOutTime] = useState('');
  const [lunchStartTime, setLunchStartTime] = useState('');
  const [lunchEndTime, setLunchEndTime] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen && entry) {
      // Clock in
      const clockInDateTime = new Date(entry.clock_in_at);
      setClockInDate(entry.entry_date);
      setClockInTime(clockInDateTime.toTimeString().substring(0, 5));

      // Clock out
      if (entry.clock_out_at) {
        const clockOutDateTime = new Date(entry.clock_out_at);
        setClockOutDate(clockOutDateTime.toISOString().split('T')[0]);
        setClockOutTime(clockOutDateTime.toTimeString().substring(0, 5));
      } else {
        setClockOutDate('');
        setClockOutTime('');
      }

      // Lunch break
      const lunchBreak = breaks.find(b => b.break_type === 'lunch');
      if (lunchBreak) {
        const lunchStart = new Date(lunchBreak.break_start_at);
        setLunchStartTime(lunchStart.toTimeString().substring(0, 5));
        
        if (lunchBreak.break_end_at) {
          const lunchEnd = new Date(lunchBreak.break_end_at);
          setLunchEndTime(lunchEnd.toTimeString().substring(0, 5));
        } else {
          setLunchEndTime('');
        }
      } else {
        setLunchStartTime('');
        setLunchEndTime('');
      }
    }
  }, [isOpen, entry, breaks]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const data: EditTimeEntryData = {
        clock_in_at: `${clockInDate}T${clockInTime}:00.000Z`,
        clock_out_at: clockOutDate && clockOutTime ? `${clockOutDate}T${clockOutTime}:00.000Z` : null,
        lunch_start_at: lunchStartTime ? `${clockInDate}T${lunchStartTime}:00.000Z` : null,
        lunch_end_at: lunchEndTime ? `${clockInDate}T${lunchEndTime}:00.000Z` : null,
      };

      await onSave(entry.id, data);
      onClose();
    } catch (error) {
      console.error('Error saving entry:', error);
      alert('Error al guardar los cambios');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 p-4 pt-8">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
        <div className="flex items-center justify-between p-4 border-b">
          <div className="flex items-center space-x-2">
            <Clock className="w-5 h-5 text-blue-600" />
            <h3 className="text-lg font-semibold text-gray-900">Editar Registro de Tiempo</h3>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <p className="text-sm text-blue-900 font-medium">{entry.user_name}</p>
            <p className="text-xs text-blue-700">{new Date(entry.entry_date).toLocaleDateString('es-CO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Hora de Entrada
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={clockInDate}
                onChange={(e) => setClockInDate(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <input
                type="time"
                value={clockInTime}
                onChange={(e) => setClockInTime(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Hora de Salida
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={clockOutDate}
                onChange={(e) => setClockOutDate(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <input
                type="time"
                value={clockOutTime}
                onChange={(e) => setClockOutTime(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="border-t pt-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Pausa de Almuerzo
            </label>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-gray-600 mb-1">Inicio</label>
                <input
                  type="time"
                  value={lunchStartTime}
                  onChange={(e) => setLunchStartTime(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-600 mb-1">Fin</label>
                <input
                  type="time"
                  value={lunchEndTime}
                  onChange={(e) => setLunchEndTime(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end space-x-2 p-4 border-t bg-gray-50">
          <button
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center space-x-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Guardando...' : 'Guardar Cambios'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
