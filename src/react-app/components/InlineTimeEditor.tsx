import { useState, useRef, useEffect } from 'react';
import { Clock, Check, X } from 'lucide-react';

interface InlineTimeEditorProps {
  value: string | null;
  onSave: (value: string) => void;
  onCancel: () => void;
  placeholder?: string;
  contextHint?: 'morning' | 'afternoon' | 'evening';
}

// Sugerencias comunes basadas en contexto
const getTimeSuggestions = (contextHint?: string): string[] => {
  if (contextHint === 'morning') {
    return ['7:00 AM', '7:30 AM', '8:00 AM', '8:30 AM', '9:00 AM'];
  } else if (contextHint === 'afternoon') {
    return ['12:00 PM', '12:30 PM', '1:00 PM', '1:30 PM', '2:00 PM'];
  } else if (contextHint === 'evening') {
    return ['5:00 PM', '5:30 PM', '6:00 PM', '6:30 PM', '7:00 PM', '7:30 PM', '8:00 PM'];
  }
  return ['7:00 AM', '12:00 PM', '1:00 PM', '5:00 PM', '6:00 PM'];
};

// Normalizar entrada de tiempo - acepta múltiples formatos
const normalizeTimeInput = (input: string, contextHint?: string): string => {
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
  
  // Ajustar según contexto si se proporciona
  if (contextHint === 'morning' && hours >= 6 && hours <= 11) {
    return `${hours}:${minutes.toString().padStart(2, '0')} AM`;
  } else if (contextHint === 'afternoon' && hours >= 12 && hours <= 5) {
    return `${hours}:${minutes.toString().padStart(2, '0')} PM`;
  } else if (contextHint === 'evening' && hours >= 5 && hours <= 11) {
    return `${hours}:${minutes.toString().padStart(2, '0')} PM`;
  }
  
  // Asumir PM para horas típicas de trabajo (después de mediodía)
  if (hours >= 1 && hours <= 5) {
    return `${hours}:${minutes.toString().padStart(2, '0')} PM`;
  } else if (hours >= 6 && hours <= 11) {
    return `${hours}:${minutes.toString().padStart(2, '0')} AM`;
  }
  
  return `${hours}:${minutes.toString().padStart(2, '0')} PM`;
};

// Convertir formato 12h a ISO datetime
export const convert12hToISO = (time12h: string, date: string): string => {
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
  
  return `${date}T${hours.toString().padStart(2, '0')}:${minutes}:00`;
};

export default function InlineTimeEditor({ value, onSave, onCancel, placeholder, contextHint }: InlineTimeEditorProps) {
  const [inputValue, setInputValue] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions] = useState(() => getTimeSuggestions(contextHint));
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value) {
      const date = new Date(value);
      const formatted = date.toLocaleTimeString('es-CO', { 
        hour: 'numeric', 
        minute: '2-digit', 
        hour12: true 
      }).toUpperCase();
      setInputValue(formatted);
    } else {
      setInputValue('');
    }
    // Focus the input and show suggestions when component mounts
    setTimeout(() => {
      inputRef.current?.focus();
      setShowSuggestions(true);
    }, 50);
  }, [value]);

  // Close suggestions when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSave = () => {
    // Permitir guardar valores vacíos directamente
    if (!inputValue.trim()) {
      onSave(''); // Guardar vacío para borrar el valor
      return;
    }
    
    // Intentar normalizar, pero si falla, permitir guardar el valor original
    // El backend decidirá si es válido
    try {
      const normalized = normalizeTimeInput(inputValue, contextHint);
      if (normalized) {
        onSave(normalized);
      } else {
        // Si normalización falla, permitir guardar el input original
        onSave(inputValue.trim());
      }
    } catch (error) {
      // En caso de cualquier error, guardar el valor tal cual
      onSave(inputValue.trim());
    }
  };

  const handleSuggestionClick = (suggestion: string) => {
    setInputValue(suggestion);
    setShowSuggestions(false);
    onSave(suggestion);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSave();
    } else if (e.key === 'Escape') {
      onCancel();
    }
  };

  return (
    <div ref={containerRef} className="relative">
      {/* Input principal con mejor diseño */}
      <div className="flex items-center gap-1.5 bg-white p-1.5 rounded-lg shadow-lg border-2 border-blue-400">
        <div className="relative flex-1">
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => setShowSuggestions(true)}
            placeholder={placeholder || "Ej: 7, 730, 7:30, 7am"}
            className="w-full px-3 py-1.5 pr-8 text-sm font-medium border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
            style={{ minWidth: '100px' }}
          />
          <Clock className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        </div>
        <button
          onClick={handleSave}
          className="p-1.5 bg-gradient-to-br from-green-500 to-green-600 text-white rounded-lg hover:from-green-600 hover:to-green-700 transition-all shadow-sm hover:shadow"
          title="Guardar (Enter)"
        >
          <Check className="w-4 h-4" />
        </button>
        <button
          onClick={onCancel}
          className="p-1.5 bg-gradient-to-br from-red-500 to-red-600 text-white rounded-lg hover:from-red-600 hover:to-red-700 transition-all shadow-sm hover:shadow"
          title="Cancelar (Esc)"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Panel de sugerencias mejorado */}
      {showSuggestions && suggestions.length > 0 && (
        <div className="absolute top-full left-0 mt-2 w-full bg-white border-2 border-blue-200 rounded-xl shadow-xl z-50 overflow-hidden">
          {/* Header del panel */}
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 px-3 py-2 border-b border-blue-100">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600" />
              <span className="text-xs font-semibold text-blue-900">Horas comunes</span>
            </div>
            <p className="text-xs text-blue-600 mt-0.5">O escribe: 7, 730, 7:30, 7am, 19:00</p>
          </div>
          
          {/* Lista de sugerencias */}
          <div className="p-2 max-h-48 overflow-y-auto">
            {suggestions.map((suggestion, index) => (
              <button
                key={index}
                onClick={() => handleSuggestionClick(suggestion)}
                className="w-full text-left px-3 py-2 text-sm hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 rounded-lg transition-all flex items-center gap-2.5 group"
              >
                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center group-hover:bg-blue-200 transition-colors">
                  <Clock className="w-4 h-4 text-blue-600" />
                </div>
                <span className="font-semibold text-gray-800 group-hover:text-blue-900">{suggestion}</span>
              </button>
            ))}
          </div>
          
          {/* Opción de borrar */}
          <div className="border-t-2 border-gray-100 p-2">
            <button
              onClick={() => {
                setInputValue('');
                setShowSuggestions(false);
                onSave('');
              }}
              className="w-full text-left px-3 py-2 text-sm hover:bg-red-50 rounded-lg transition-all flex items-center gap-2.5 text-red-600 group"
            >
              <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center group-hover:bg-red-200 transition-colors">
                <X className="w-4 h-4 text-red-600" />
              </div>
              <span className="font-semibold">Borrar hora</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
