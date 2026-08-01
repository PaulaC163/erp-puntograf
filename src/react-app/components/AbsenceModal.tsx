import { useState, useEffect } from 'react';
import { X, AlertTriangle, Calendar } from 'lucide-react';

interface AbsenceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (absence: AbsenceData) => void;
  absence?: Absence | null;
  userId: number;
  userName: string;
  date: string;
}

export interface Absence {
  id: number;
  user_id: number;
  user_name: string;
  absence_date: string;
  reason: string | null;
  is_justified: number;
  deducts_hours: number;
  hours_to_deduct: number;
}

export interface AbsenceData {
  user_id: number;
  user_name: string;
  absence_date: string;
  reason: string;
  is_justified: boolean;
  deducts_hours: boolean;
  hours_to_deduct: number;
}

export default function AbsenceModal({ isOpen, onClose, onSave, absence, userId, userName, date }: AbsenceModalProps) {
  const [reason, setReason] = useState('');
  const [isJustified, setIsJustified] = useState(false);
  const [deductsHours, setDeductsHours] = useState(true);
  const [hoursToDeduct, setHoursToDeduct] = useState(8);

  useEffect(() => {
    if (absence) {
      setReason(absence.reason || '');
      setIsJustified(absence.is_justified === 1);
      setDeductsHours(absence.deducts_hours === 1);
      setHoursToDeduct(absence.hours_to_deduct);
    } else {
      // Check if it's Saturday to default to 4 hours
      const absenceDate = new Date(date);
      const dayOfWeek = absenceDate.getDay();
      setHoursToDeduct(dayOfWeek === 6 ? 4 : 8);
      setReason('');
      setIsJustified(false);
      setDeductsHours(true);
    }
  }, [absence, date]);

  const handleSave = () => {
    onSave({
      user_id: userId,
      user_name: userName,
      absence_date: date,
      reason: reason.trim() || '',
      is_justified: isJustified,
      deducts_hours: deductsHours,
      hours_to_deduct: hoursToDeduct
    });
    onClose();
  };

  if (!isOpen) return null;

  const absenceDate = new Date(date);
  const dayName = absenceDate.toLocaleDateString('es-CO', { weekday: 'long' });
  const dateFormatted = absenceDate.toLocaleDateString('es-CO', { 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  });

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 p-4 pt-8">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div className="flex items-center space-x-3">
            <Calendar className="w-5 h-5 text-orange-600" />
            <h3 className="text-lg font-bold text-gray-900">Registrar Ausencia</h3>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-4 space-y-4">
          <div>
            <div className="text-sm font-semibold text-gray-700">Usuario</div>
            <div className="text-base text-gray-900">{userName}</div>
          </div>

          <div>
            <div className="text-sm font-semibold text-gray-700">Fecha</div>
            <div className="text-base text-gray-900 capitalize">{dayName}, {dateFormatted}</div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Motivo de ausencia
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              rows={3}
              placeholder="Ej: Permiso médico, asunto personal, etc."
            />
          </div>

          <div className="space-y-2">
            <label className="flex items-center space-x-2">
              <input
                type="checkbox"
                checked={isJustified}
                onChange={(e) => setIsJustified(e.target.checked)}
                className="w-4 h-4 text-orange-600 border-gray-300 rounded focus:ring-orange-500"
              />
              <span className="text-sm text-gray-700">
                Ausencia justificada (con permiso o incapacidad)
              </span>
            </label>

            <label className="flex items-center space-x-2">
              <input
                type="checkbox"
                checked={deductsHours}
                onChange={(e) => setDeductsHours(e.target.checked)}
                className="w-4 h-4 text-orange-600 border-gray-300 rounded focus:ring-orange-500"
              />
              <span className="text-sm text-gray-700">
                Descuenta horas del período
              </span>
            </label>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Horas a descontar
            </label>
            <input
              type="number"
              value={hoursToDeduct}
              onChange={(e) => setHoursToDeduct(parseFloat(e.target.value) || 0)}
              min="0"
              max="12"
              step="0.5"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              disabled={!deductsHours}
            />
            <p className="text-xs text-gray-500 mt-1">
              {absenceDate.getDay() === 6 ? 'Sábado: 4 horas normales' : 'Día laboral: 8 horas normales'}
            </p>
          </div>

          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
            <div className="flex items-start space-x-2">
              <AlertTriangle className="w-4 h-4 text-yellow-700 mt-0.5 flex-shrink-0" />
              <p className="text-xs text-yellow-800">
                {deductsHours 
                  ? `Esta ausencia descontará ${hoursToDeduct} horas del total de horas trabajadas en el período.`
                  : 'Esta ausencia no descontará horas (ejemplo: festivos compensados).'
                }
              </p>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t bg-gray-50 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 text-sm font-medium text-white bg-orange-600 rounded-lg hover:bg-orange-700 transition-colors"
          >
            Guardar Ausencia
          </button>
        </div>
      </div>
    </div>
  );
}
