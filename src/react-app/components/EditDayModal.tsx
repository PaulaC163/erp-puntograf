import { useState, useEffect } from 'react';
import { X, Save, Clock, Trash2, AlertCircle, Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useToast } from '@/react-app/hooks/useToast';
import Toast from '@/react-app/components/Toast';

interface EditDayModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: EditDayData) => Promise<void>;
  onNavigate?: (direction: 'prev' | 'next') => void;
  onDelete?: () => Promise<void>;
  date: string;
  dayOfWeek?: string;
  clockIn: string | null;
  lunchOut: string | null;
  lunchIn: string | null;
  clockOut: string | null;
  observations: string;
  userName: string;
  isHoliday?: boolean;
  holidayName?: string;
  currentNoveltyType?: string;
}

export interface EditDayData {
  date: string;
  clock_in_at: string | null;
  lunch_start_at: string | null;
  lunch_end_at: string | null;
  clock_out_at: string | null;
  observations: string;
  novelty_type: string;
  hours_to_add?: number;
  deducts_hours?: boolean;
}

const isoTo12h = (isoString: string | null): string => {
  if (!isoString) return '';
  const date = new Date(isoString);
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
  return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
};

const convert12hToISO = (time12h: string, dateStr: string): string | null => {
  if (!time12h || !time12h.trim()) return null;
  
  const cleaned = time12h.toUpperCase().trim();
  const match = cleaned.match(/^(\d{1,2}):?(\d{2})?\s*(AM|PM)?$/i);
  
  if (!match) return null;
  
  let hours = parseInt(match[1]) || 0;
  const minutes = parseInt(match[2] || '0') || 0;
  const period = match[3]?.toUpperCase();
  
  if (!period) {
    if (hours >= 7 && hours <= 11) {
      // AM
    } else if (hours === 12) {
      // PM
    } else if (hours >= 1 && hours <= 6) {
      hours += 12;
    }
  } else if (period === 'PM' && hours !== 12) {
    hours += 12;
  } else if (period === 'AM' && hours === 12) {
    hours = 0;
  }
  
  const paddedHours = hours.toString().padStart(2, '0');
  const paddedMinutes = minutes.toString().padStart(2, '0');
  
  return `${dateStr}T${paddedHours}:${paddedMinutes}:00`;
};

type NoveltyType = 'Normal' | 'Festivo' | 'Ausencia remunerada' | 'Ausencia no remunerada' | 'Incapacidad' | 'Permiso' | 'Vacaciones';

const noveltyOptions: { value: NoveltyType; label: string; color: string; description: string }[] = [
  { value: 'Normal', label: '✅ Normal', color: 'bg-green-100 text-green-800', description: 'Día laboral normal' },
  { value: 'Festivo', label: '🎉 Festivo', color: 'bg-purple-100 text-purple-800', description: 'Día festivo (8h automáticas)' },
  { value: 'Ausencia remunerada', label: '💰 Ausencia remunerada', color: 'bg-blue-100 text-blue-800', description: 'No vino pero se pagan horas' },
  { value: 'Ausencia no remunerada', label: '❌ Ausencia no remunerada', color: 'bg-red-100 text-red-800', description: 'No vino, se descuentan horas' },
  { value: 'Incapacidad', label: '🏥 Incapacidad', color: 'bg-orange-100 text-orange-800', description: 'Incapacidad médica' },
  { value: 'Permiso', label: '📝 Permiso', color: 'bg-cyan-100 text-cyan-800', description: 'Permiso autorizado' },
  { value: 'Vacaciones', label: '🏖️ Vacaciones', color: 'bg-teal-100 text-teal-800', description: 'Día de vacaciones' },
];

const getDefaultHoursForDay = (dateStr: string): number => {
  const d = new Date(dateStr + 'T12:00:00');
  const day = d.getDay();
  if (day === 6) return 4;
  if (day === 0) return 0;
  return 8;
};

export default function EditDayModal({ 
  isOpen, 
  onClose, 
  onSave,
  onNavigate,
  onDelete,
  date,
  clockIn, 
  lunchOut, 
  lunchIn, 
  clockOut,
  observations: initialObservations,
  userName,
  isHoliday,
  holidayName,
  currentNoveltyType
}: EditDayModalProps) {
  const [entrada, setEntrada] = useState('');
  const [salAlmuerzo, setSalAlmuerzo] = useState('');
  const [regAlmuerzo, setRegAlmuerzo] = useState('');
  const [salida, setSalida] = useState('');
  const [observations, setObservations] = useState('');
  const [noveltyType, setNoveltyType] = useState<NoveltyType>('Normal');
  const [hoursToDeduct, setHoursToDeduct] = useState(8);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const { toasts, hideToast, success, error: showError } = useToast();

  useEffect(() => {
    if (isOpen) {
      setEntrada(isoTo12h(clockIn));
      setSalAlmuerzo(isoTo12h(lunchOut));
      setRegAlmuerzo(isoTo12h(lunchIn));
      setSalida(isoTo12h(clockOut));
      setObservations(initialObservations || '');
      setHoursToDeduct(getDefaultHoursForDay(date));
      setError('');
      
      if (currentNoveltyType && currentNoveltyType !== 'Normal') {
        setNoveltyType(currentNoveltyType as NoveltyType);
      } else if (isHoliday && !clockIn) {
        setNoveltyType('Festivo');
        setObservations(holidayName || 'Festivo');
      } else {
        setNoveltyType('Normal');
      }
    }
  }, [isOpen, clockIn, lunchOut, lunchIn, clockOut, initialObservations, isHoliday, holidayName, currentNoveltyType, date]);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    
    try {
      const isAbsenceType = ['Ausencia remunerada', 'Ausencia no remunerada', 'Incapacidad', 'Permiso', 'Vacaciones'].includes(noveltyType);
      const isFestivoSinTrabajo = noveltyType === 'Festivo' && !entrada && !salida;
      
      const data: EditDayData = {
        date,
        clock_in_at: (isAbsenceType || isFestivoSinTrabajo) ? null : convert12hToISO(entrada, date),
        lunch_start_at: (isAbsenceType || isFestivoSinTrabajo) ? null : convert12hToISO(salAlmuerzo, date),
        lunch_end_at: (isAbsenceType || isFestivoSinTrabajo) ? null : convert12hToISO(regAlmuerzo, date),
        clock_out_at: (isAbsenceType || isFestivoSinTrabajo) ? null : convert12hToISO(salida, date),
        observations: observations.trim(),
        novelty_type: noveltyType,
        hours_to_add: hoursToDeduct,
        deducts_hours: noveltyType === 'Ausencia no remunerada'
      };
      
      await onSave(data);
      success('Jornada guardada correctamente');
      // No cerrar el modal después de guardar para permitir navegar al siguiente día
      setSaving(false);
    } catch (err: any) {
      const errorMsg = err.message || 'Error al guardar';
      setError(errorMsg);
      showError(errorMsg);
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!onDelete) return;
    
    if (!confirm('¿Está seguro de que desea borrar completamente este registro? Esta acción no se puede deshacer.')) {
      return;
    }
    
    setDeleting(true);
    setError('');
    
    try {
      await onDelete();
      success('Registro borrado correctamente');
      // Cerrar el modal después de borrar exitosamente
      setTimeout(() => {
        onClose();
      }, 500);
    } catch (err: any) {
      const errorMsg = err.message || 'Error al borrar';
      setError(errorMsg);
      showError(errorMsg);
      setDeleting(false);
    }
  };

  const clearLunch = () => {
    setSalAlmuerzo('');
    setRegAlmuerzo('');
  };

  const clearAll = () => {
    setEntrada('');
    setSalAlmuerzo('');
    setRegAlmuerzo('');
    setSalida('');
    setObservations('');
    setNoveltyType('Normal');
    setHoursToDeduct(8);
  };

  const handleNavigate = (direction: 'prev' | 'next') => {
    if (onNavigate) {
      // Guardar cambios antes de navegar si hay datos
      if (entrada || salida || salAlmuerzo || regAlmuerzo || observations) {
        handleSave().then(() => {
          onNavigate(direction);
        });
      } else {
        onNavigate(direction);
      }
    }
  };

  if (!isOpen) return null;

  const formattedDate = new Date(date + 'T12:00:00').toLocaleDateString('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const showTimeInputs = noveltyType === 'Normal' || (noveltyType === 'Festivo' && (entrada || salida));
  const showHoursInput = ['Ausencia remunerada', 'Ausencia no remunerada', 'Incapacidad', 'Permiso', 'Vacaciones', 'Festivo'].includes(noveltyType);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 p-4 pt-8">
      {/* Toast notifications */}
      {toasts.map(toast => (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onClose={() => hideToast(toast.id)}
        />
      ))}
      
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden max-h-[90vh] overflow-y-auto">
        {/* Header con navegación */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-4 sticky top-0 z-10">
          <div className="flex items-center justify-between">
            {/* Botón día anterior */}
            {onNavigate && (
              <button
                onClick={() => handleNavigate('prev')}
                className="text-white/80 hover:text-white hover:bg-white/20 p-2 rounded-lg transition-colors"
                title="Día anterior"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            
            <div className="flex-1 text-center">
              <h3 className="text-lg font-bold text-white">Editar Jornada</h3>
              <p className="text-blue-100 text-sm capitalize">{formattedDate}</p>
              {isHoliday && holidayName && (
                <p className="text-yellow-200 text-xs mt-1">🎉 {holidayName}</p>
              )}
            </div>
            
            {/* Botón día siguiente */}
            {onNavigate && (
              <button
                onClick={() => handleNavigate('next')}
                className="text-white/80 hover:text-white hover:bg-white/20 p-2 rounded-lg transition-colors"
                title="Día siguiente"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
            
            <button
              onClick={onClose}
              className="text-white/80 hover:text-white hover:bg-white/20 p-2 rounded-lg transition-colors ml-2"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Empleado */}
          <div className="bg-gray-50 rounded-lg px-4 py-3">
            <span className="text-sm text-gray-500">Empleado:</span>
            <span className="ml-2 font-semibold text-gray-900">{userName}</span>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          {/* Tipo de novedad */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Calendar className="w-4 h-4 inline mr-1" />
              Tipo de día
            </label>
            <select
              value={noveltyType}
              onChange={(e) => setNoveltyType(e.target.value as NoveltyType)}
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
            >
              {noveltyOptions.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <p className="text-xs text-gray-500 mt-1">
              {noveltyOptions.find(o => o.value === noveltyType)?.description}
            </p>
          </div>

          {/* Mensaje para ausencias */}
          {showHoursInput && noveltyType !== 'Normal' && (
            <div className={`rounded-lg p-4 ${
              noveltyType === 'Ausencia no remunerada' ? 'bg-red-50 border border-red-200' :
              noveltyType === 'Festivo' ? 'bg-purple-50 border border-purple-200' :
              'bg-blue-50 border border-blue-200'
            }`}>
              <div className="flex items-start gap-3">
                <AlertCircle className={`w-5 h-5 mt-0.5 ${
                  noveltyType === 'Ausencia no remunerada' ? 'text-red-600' :
                  noveltyType === 'Festivo' ? 'text-purple-600' :
                  'text-blue-600'
                }`} />
                <div className="flex-1">
                  <p className={`text-sm font-medium ${
                    noveltyType === 'Ausencia no remunerada' ? 'text-red-800' :
                    noveltyType === 'Festivo' ? 'text-purple-800' :
                    'text-blue-800'
                  }`}>
                    {noveltyType === 'Ausencia no remunerada' 
                      ? 'Se restarán las horas del total trabajado'
                      : noveltyType === 'Festivo'
                      ? 'Se sumarán las horas como día festivo'
                      : 'Se sumarán las horas al total trabajado'
                    }
                  </p>
                  <div className="mt-2">
                    <label className="block text-xs text-gray-600 mb-1">
                      Horas a {noveltyType === 'Ausencia no remunerada' ? 'descontar' : 'agregar'}:
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="0"
                        max="24"
                        step="0.5"
                        value={hoursToDeduct}
                        onChange={(e) => setHoursToDeduct(Number(e.target.value))}
                        className="w-24 px-3 py-1.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
                      />
                      <span className="text-xs text-gray-500">
                        ({new Date(date + 'T12:00:00').toLocaleDateString('es-CO', { weekday: 'long' })})
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Horarios principales */}
          {showTimeInputs && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-1.5">
                    <div className="w-6 h-6 rounded-full bg-green-100 flex items-center justify-center">
                      <Clock className="w-3.5 h-3.5 text-green-700" />
                    </div>
                    Entrada
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={entrada}
                      onChange={(e) => setEntrada(e.target.value)}
                      placeholder="Ej: 7, 730, 7:30am"
                      className="w-full pl-3 pr-9 py-2.5 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-all placeholder:text-gray-400"
                    />
                    <Clock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  </div>
                  {entrada && (
                    <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                      <span className="w-1 h-1 rounded-full bg-green-600"></span>
                      Guardará: {entrada}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-1.5">
                    <div className="w-6 h-6 rounded-full bg-red-100 flex items-center justify-center">
                      <Clock className="w-3.5 h-3.5 text-red-700" />
                    </div>
                    Salida
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={salida}
                      onChange={(e) => setSalida(e.target.value)}
                      placeholder="Ej: 5, 530, 5:30pm"
                      className="w-full pl-3 pr-9 py-2.5 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 transition-all placeholder:text-gray-400"
                    />
                    <Clock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  </div>
                  {salida && (
                    <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                      <span className="w-1 h-1 rounded-full bg-red-600"></span>
                      Guardará: {salida}
                    </p>
                  )}
                </div>
              </div>

              {/* Almuerzo */}
              <div className="bg-gradient-to-br from-amber-50 to-orange-50 border-2 border-amber-200 rounded-xl p-4 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-amber-100 flex items-center justify-center">
                      <span className="text-base">🍽️</span>
                    </div>
                    <span className="text-sm font-semibold text-amber-900">Horario de Almuerzo</span>
                  </div>
                  {(salAlmuerzo || regAlmuerzo) && (
                    <button
                      type="button"
                      onClick={clearLunch}
                      className="text-xs text-red-600 hover:text-red-700 font-medium px-2 py-1 rounded hover:bg-red-50 transition-colors"
                    >
                      Borrar almuerzo
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-amber-800 mb-1.5 flex items-center gap-1">
                      <div className="w-4 h-4 rounded-full bg-amber-200 flex items-center justify-center">
                        <Clock className="w-2.5 h-2.5 text-amber-700" />
                      </div>
                      Salida almuerzo
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={salAlmuerzo}
                        onChange={(e) => setSalAlmuerzo(e.target.value)}
                        placeholder="Ej: 12, 1230pm"
                        className="w-full pl-3 pr-8 py-2 border-2 border-amber-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 bg-white transition-all placeholder:text-amber-400/70"
                      />
                      <Clock className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-amber-400 pointer-events-none" />
                    </div>
                    {salAlmuerzo && (
                      <p className="text-xs text-amber-700 mt-1 flex items-center gap-1">
                        <span className="w-1 h-1 rounded-full bg-amber-600"></span>
                        {salAlmuerzo}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-amber-800 mb-1.5 flex items-center gap-1">
                      <div className="w-4 h-4 rounded-full bg-amber-200 flex items-center justify-center">
                        <Clock className="w-2.5 h-2.5 text-amber-700" />
                      </div>
                      Regreso almuerzo
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={regAlmuerzo}
                        onChange={(e) => setRegAlmuerzo(e.target.value)}
                        placeholder="Ej: 1, 100pm"
                        className="w-full pl-3 pr-8 py-2 border-2 border-amber-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 bg-white transition-all placeholder:text-amber-400/70"
                      />
                      <Clock className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-amber-400 pointer-events-none" />
                    </div>
                    {regAlmuerzo && (
                      <p className="text-xs text-amber-700 mt-1 flex items-center gap-1">
                        <span className="w-1 h-1 rounded-full bg-amber-600"></span>
                        {regAlmuerzo}
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-3 bg-white/50 rounded-lg px-3 py-2 border border-amber-200/50">
                  <p className="text-xs text-amber-700 flex items-start gap-2">
                    <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                    <span>Deja vacío para contar todo el tiempo trabajado sin descontar almuerzo.</span>
                  </p>
                </div>
              </div>
            </>
          )}

          {/* Observaciones */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Observaciones / Motivo
            </label>
            <textarea
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              placeholder={noveltyType !== 'Normal' ? 'Motivo de la ausencia...' : 'Notas sobre este día...'}
              rows={2}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
            />
          </div>

          {/* Formato ayuda */}
          {showTimeInputs && (
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl px-4 py-3 border border-blue-200">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                  <Clock className="w-4 h-4 text-blue-600" />
                </div>
                <div className="flex-1">
                  <p className="text-xs font-semibold text-blue-900 mb-1">Formatos aceptados para hora:</p>
                  <div className="grid grid-cols-2 gap-2 text-xs text-blue-700">
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                      <code className="bg-white/60 px-1.5 py-0.5 rounded">7</code> → 7:00 AM
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                      <code className="bg-white/60 px-1.5 py-0.5 rounded">730</code> → 7:30 AM
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                      <code className="bg-white/60 px-1.5 py-0.5 rounded">7:30</code> → 7:30 AM
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                      <code className="bg-white/60 px-1.5 py-0.5 rounded">7pm</code> → 7:00 PM
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                      <code className="bg-white/60 px-1.5 py-0.5 rounded">19:30</code> → 7:30 PM
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                      <code className="bg-white/60 px-1.5 py-0.5 rounded">5:30pm</code> → 5:30 PM
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-gray-50 px-6 py-4 flex items-center justify-between sticky bottom-0">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={clearAll}
              className="flex items-center gap-1 text-sm text-gray-600 hover:text-gray-700 font-medium px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-100"
            >
              <Trash2 className="w-4 h-4" />
              Limpiar
            </button>
            
            {onDelete && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="flex items-center gap-1 text-sm text-white bg-red-600 hover:bg-red-700 font-medium px-3 py-2 rounded-lg disabled:bg-red-400"
              >
                {deleting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Borrando...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    Borrar
                  </>
                )}
              </button>
            )}
          </div>
          
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 transition-colors"
            >
              Cerrar
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:bg-blue-400"
            >
              {saving ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Guardando...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Guardar
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
