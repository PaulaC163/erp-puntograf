import { useState, useEffect } from 'react';
import { X, Save, Clock } from 'lucide-react';

interface EditDayRecordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: EditDayRecordData) => void;
  record: {
    date: string;
    dayOfWeek: string;
    clockIn: string | null;
    lunchOut: string | null;
    lunchIn: string | null;
    clockOut: string | null;
    noveltyType: string;
    observations: string;
  };
  userName: string;
}

export interface EditDayRecordData {
  date: string;
  clock_in_at: string | null;
  lunch_start_at: string | null;
  lunch_end_at: string | null;
  clock_out_at: string | null;
  novelty_type: string;
  observations: string;
  compensated_hours?: number;
}

// Normalizar entrada de tiempo - acepta múltiples formatos
const normalizeTimeInput = (input: string): string => {
  if (!input) return '';
  
  const cleaned = input.toLowerCase().trim();
  
  // Ya está en formato correcto
  if (/^\d{1,2}:\d{2}\s*(am|pm)$/i.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  
  // Detectar si tiene am/pm
  const hasAM = cleaned.includes('am') || cleaned.includes('a');
  const hasPM = cleaned.includes('pm') || cleaned.includes('p');
  const numericPart = cleaned.replace(/[^0-9:]/g, '');
  
  let hours = 0;
  let minutes = 0;
  
  // Formato: "710" → "7:10"
  if (/^\d{3,4}$/.test(numericPart)) {
    if (numericPart.length === 3) {
      hours = parseInt(numericPart[0]);
      minutes = parseInt(numericPart.slice(1));
    } else {
      hours = parseInt(numericPart.slice(0, 2));
      minutes = parseInt(numericPart.slice(2));
    }
  }
  // Formato: "7:10" o "19:10"
  else if (numericPart.includes(':')) {
    const [h, m] = numericPart.split(':');
    hours = parseInt(h) || 0;
    minutes = parseInt(m) || 0;
  }
  // Formato: "7" o "19"
  else if (/^\d{1,2}$/.test(numericPart)) {
    hours = parseInt(numericPart);
    minutes = 0;
  }
  
  // Hora militar (19 = 7 PM)
  if (hours >= 13 && hours <= 23) {
    hours = hours - 12;
    return `${hours}:${minutes.toString().padStart(2, '0')} PM`;
  }
  
  // Si es mediodía
  if (hours === 12) {
    if (hasAM) {
      return `12:${minutes.toString().padStart(2, '0')} AM`;
    }
    return `12:${minutes.toString().padStart(2, '0')} PM`;
  }
  
  // Si es medianoche
  if (hours === 0 || hours === 24) {
    return `12:${minutes.toString().padStart(2, '0')} AM`;
  }
  
  // Determinar AM/PM basado en contexto o input
  if (hasAM) {
    return `${hours}:${minutes.toString().padStart(2, '0')} AM`;
  }
  
  if (hasPM) {
    return `${hours}:${minutes.toString().padStart(2, '0')} PM`;
  }
  
  // Asumir PM para horas típicas de trabajo (después de mediodía)
  // y AM para horas temprano (antes del mediodía laboral)
  if (hours >= 1 && hours <= 5) {
    // Probablemente PM (1-5 PM)
    return `${hours}:${minutes.toString().padStart(2, '0')} PM`;
  } else if (hours >= 6 && hours <= 11) {
    // Podría ser AM o PM - asumimos AM para entrada, PM para salida
    return `${hours}:${minutes.toString().padStart(2, '0')} AM`;
  }
  
  return `${hours}:${minutes.toString().padStart(2, '0')} PM`;
};

// Convertir formato 12h a 24h para guardar
const convert12hTo24h = (time12h: string): string => {
  if (!time12h) return '';
  
  const match = time12h.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return '';
  
  let hours = parseInt(match[1]);
  const minutes = match[2];
  const period = match[3].toUpperCase();
  
  if (period === 'PM' && hours !== 12) {
    hours += 12;
  } else if (period === 'AM' && hours === 12) {
    hours = 0;
  }
  
  return `${hours.toString().padStart(2, '0')}:${minutes}`;
};

// Convertir ISO a formato 12h para mostrar
const isoTo12h = (isoString: string | null): string => {
  if (!isoString) return '';
  const date = new Date(isoString);
  return date.toLocaleTimeString('es-CO', { 
    hour: 'numeric', 
    minute: '2-digit', 
    hour12: true 
  }).toUpperCase();
};

// Componente de input de tiempo amigable
function TimeInput({ 
  value, 
  onChange, 
  label, 
  placeholder,
  contextHint
}: { 
  value: string; 
  onChange: (value: string) => void; 
  label: string;
  placeholder?: string;
  contextHint?: 'morning' | 'afternoon' | 'evening';
}) {
  const [inputValue, setInputValue] = useState(value);
  
  useEffect(() => {
    setInputValue(value);
  }, [value]);

  const handleBlur = () => {
    if (inputValue.trim()) {
      let normalized = normalizeTimeInput(inputValue);
      
      // Ajustar según contexto si no se especificó AM/PM
      if (contextHint && !inputValue.toLowerCase().includes('am') && !inputValue.toLowerCase().includes('pm')) {
        const match = normalized.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
        if (match) {
          const hours = parseInt(match[1]);
          if (contextHint === 'morning' && hours >= 6 && hours <= 11) {
            normalized = `${hours}:${match[2]} AM`;
          } else if (contextHint === 'afternoon' && hours >= 1 && hours <= 5) {
            normalized = `${hours}:${match[2]} PM`;
          } else if (contextHint === 'evening' && hours >= 5 && hours <= 11) {
            normalized = `${hours}:${match[2]} PM`;
          }
        }
      }
      
      setInputValue(normalized);
      onChange(normalized);
    } else {
      // Si está vacío, limpiar completamente
      setInputValue('');
      onChange('');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value);
  };

  return (
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-2">
        {label}
      </label>
      <div className="relative">
        <input
          type="text"
          value={inputValue}
          onChange={handleChange}
          onBlur={handleBlur}
          placeholder={placeholder || "Ej: 7:30 AM, 1:00 PM"}
          className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <Clock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
      </div>
      <p className="text-xs text-gray-500 mt-1">
        Formatos: 7 AM, 7:30 pm, 730, 19:30
      </p>
    </div>
  );
}

export default function EditDayRecordModal({ isOpen, onClose, onSave, record, userName }: EditDayRecordModalProps) {
  const [clockIn, setClockIn] = useState('');
  const [lunchOut, setLunchOut] = useState('');
  const [lunchIn, setLunchIn] = useState('');
  const [clockOut, setClockOut] = useState('');
  const [noveltyType, setNoveltyType] = useState('Normal');
  const [observations, setObservations] = useState('');
  const [compensatedHours, setCompensatedHours] = useState('8');

  useEffect(() => {
    if (isOpen) {
      setClockIn(isoTo12h(record.clockIn));
      setLunchOut(isoTo12h(record.lunchOut));
      setLunchIn(isoTo12h(record.lunchIn));
      setClockOut(isoTo12h(record.clockOut));
      setNoveltyType(record.noveltyType);
      setObservations(record.observations || '');
      // Default compensated hours to 8, can be changed by user
      setCompensatedHours('8');
    }
  }, [isOpen, record]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Convertir tiempos 12h a ISO
    const createISOString = (time12h: string): string | null => {
      if (!time12h) return null;
      const time24h = convert12hTo24h(time12h);
      if (!time24h) return null;
      return `${record.date}T${time24h}:00`;
    };

    const data: EditDayRecordData = {
      date: record.date,
      clock_in_at: createISOString(clockIn),
      lunch_start_at: createISOString(lunchOut),
      lunch_end_at: createISOString(lunchIn),
      clock_out_at: createISOString(clockOut),
      novelty_type: noveltyType,
      observations: observations.trim(),
      compensated_hours: noveltyType === 'Ausencia remunerada' ? parseFloat(compensatedHours) : undefined
    };

    onSave(data);
  };

  if (!isOpen) return null;

  const formattedDate = new Date(record.date + 'T00:00:00').toLocaleDateString('es-CO', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 p-4 pt-8">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="bg-blue-600 px-6 py-4 flex items-center justify-between rounded-t-lg">
          <h3 className="text-xl font-bold text-white">Editar Jornada</h3>
          <button
            onClick={onClose}
            className="text-white hover:bg-blue-700 p-1 rounded transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6">
          <div className="mb-6 pb-4 border-b">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="font-semibold text-gray-700">Empleado:</span>
                <span className="ml-2 text-gray-900">{userName}</span>
              </div>
              <div>
                <span className="font-semibold text-gray-700">Fecha:</span>
                <span className="ml-2 text-gray-900 capitalize">{formattedDate}</span>
              </div>
            </div>
          </div>

          <div className="space-y-4 mb-6">
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-200 rounded-lg p-4 mb-4">
              <h4 className="text-sm font-bold text-blue-900 mb-3 flex items-center gap-2">
                <Clock className="w-4 h-4" />
                Horarios de Trabajo (Todos Editables)
              </h4>
              <div className="grid grid-cols-2 gap-4">
                <TimeInput
                  label="Hora de Entrada"
                  value={clockIn}
                  onChange={setClockIn}
                  placeholder="Ej: 7:00 AM"
                  contextHint="morning"
                />
                <TimeInput
                  label="Hora de Salida"
                  value={clockOut}
                  onChange={setClockOut}
                  placeholder="Ej: 5:00 PM"
                  contextHint="evening"
                />
              </div>
            </div>

            <div className="bg-gradient-to-r from-green-50 to-teal-50 border-2 border-green-200 rounded-lg p-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-bold text-green-900 flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  Horario de Almuerzo (Editable)
                </h4>
                {(lunchOut || lunchIn) && (
                  <button
                    type="button"
                    onClick={() => {
                      setLunchOut('');
                      setLunchIn('');
                    }}
                    className="text-xs font-semibold px-3 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200 transition-colors"
                  >
                    🗑️ Borrar Almuerzo
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <TimeInput
                  label="Salida a Almuerzo"
                  value={lunchOut}
                  onChange={setLunchOut}
                  placeholder="Ej: 12:00 PM o dejar vacío"
                  contextHint="afternoon"
                />
                <TimeInput
                  label="Regreso de Almuerzo"
                  value={lunchIn}
                  onChange={setLunchIn}
                  placeholder="Ej: 1:00 PM o dejar vacío"
                  contextHint="afternoon"
                />
              </div>
              <p className="text-xs text-green-700 mt-2">
                💡 <strong>Consejo:</strong> Deja ambos campos VACÍOS para no descontar tiempo de almuerzo. Se contará todo el tiempo trabajado.
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Tipo de Novedad
              </label>
              <select
                value={noveltyType}
                onChange={(e) => setNoveltyType(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="Normal">Normal (día laboral regular)</option>
                <option value="Festivo">Festivo (marcar como día festivo)</option>
                <option value="Ausencia remunerada">Ausencia remunerada (compensar horas)</option>
                <option value="Ausencia no remunerada">Ausencia no remunerada</option>
                <option value="Incapacidad">Incapacidad</option>
                <option value="Permiso">Permiso</option>
                <option value="Vacaciones">Vacaciones</option>
              </select>
              {noveltyType === 'Festivo' && (
                <div className="mt-2 p-3 bg-purple-50 border border-purple-200 rounded-lg">
                  <p className="text-xs text-purple-800">
                    <strong>Festivo manual:</strong> Este día será tratado como festivo independientemente del calendario oficial.
                  </p>
                </div>
              )}
            </div>

            {noveltyType === 'Ausencia remunerada' && (
              <div className="bg-blue-50 border-2 border-blue-300 rounded-lg p-4">
                <label className="block text-sm font-bold text-blue-900 mb-2">
                  Horas a Compensar
                </label>
                <input
                  type="number"
                  min="0"
                  max="24"
                  step="0.5"
                  value={compensatedHours}
                  onChange={(e) => setCompensatedHours(e.target.value)}
                  className="w-full px-3 py-2 text-lg font-semibold border-2 border-blue-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="8"
                />
                <p className="text-xs text-blue-700 mt-2">
                  <strong>Importante:</strong> Especifique cuántas horas se compensarán para esta ausencia remunerada. 
                  Estas horas contarán como trabajadas en el reporte.
                </p>
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Observaciones
              </label>
              <textarea
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                rows={3}
                placeholder="Notas adicionales sobre esta jornada..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <p className="text-xs text-blue-800 font-semibold mb-2">
                ⌨️ Formatos de hora aceptados:
              </p>
              <ul className="text-xs text-blue-700 space-y-1 ml-3 list-disc">
                <li><code>7</code> → 7:00 AM/PM</li>
                <li><code>730</code> → 7:30 AM/PM</li>
                <li><code>7:30 pm</code> → 7:30 PM</li>
                <li><code>19:30</code> → 7:30 PM (24h)</li>
              </ul>
            </div>

            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
              <p className="text-xs text-yellow-800 font-semibold mb-2">
                🌙 Horas nocturnas:
              </p>
              <p className="text-xs text-yellow-700">
                Se calculan automáticamente para trabajo después de 7:15 PM (tolerancia 15 min) 
                o antes de 6:00 AM.
              </p>
            </div>
          </div>

          <div className="flex justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>Guardar Cambios</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
