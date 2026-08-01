import { useState, useEffect } from 'react';
import { Calendar } from 'lucide-react';

interface DateDropdownSelectorProps {
  value: string; // formato YYYY-MM-DD
  onChange: (date: string) => void;
  label?: string;
}

export default function DateDropdownSelector({ value, onChange, label }: DateDropdownSelectorProps) {
  // Parse date string into day, month, year
  const parseDate = (dateStr: string) => {
    if (!dateStr) return { day: '', month: '', year: '' };
    const [year, month, day] = dateStr.split('-');
    return { day: day || '', month: month || '', year: year || '' };
  };

  const parsed = parseDate(value);
  const [day, setDay] = useState(parsed.day);
  const [month, setMonth] = useState(parsed.month);
  const [year, setYear] = useState(parsed.year);

  // Update state when value prop changes
  useEffect(() => {
    const parsed = parseDate(value);
    setDay(parsed.day);
    setMonth(parsed.month);
    setYear(parsed.year);
  }, [value]);

  // Update parent when day/month/year changes
  useEffect(() => {
    if (day && month && year) {
      onChange(`${year}-${month}-${day}`);
    } else if (!day && !month && !year) {
      onChange('');
    }
  }, [day, month, year, onChange]);

  // Generate days (1-31)
  const days = Array.from({ length: 31 }, (_, i) => {
    const d = (i + 1).toString().padStart(2, '0');
    return { value: d, label: d };
  });

  // Months in Spanish
  const months = [
    { value: '01', label: 'Enero' },
    { value: '02', label: 'Febrero' },
    { value: '03', label: 'Marzo' },
    { value: '04', label: 'Abril' },
    { value: '05', label: 'Mayo' },
    { value: '06', label: 'Junio' },
    { value: '07', label: 'Julio' },
    { value: '08', label: 'Agosto' },
    { value: '09', label: 'Septiembre' },
    { value: '10', label: 'Octubre' },
    { value: '11', label: 'Noviembre' },
    { value: '12', label: 'Diciembre' },
  ];

  // Generate years (current year - 10 to current year + 1)
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 12 }, (_, i) => {
    const y = currentYear - 10 + i;
    return { value: y.toString(), label: y.toString() };
  });

  const handleClear = () => {
    setDay('');
    setMonth('');
    setYear('');
    onChange('');
  };

  return (
    <div className="w-full">
      {label && (
        <label className="flex items-center space-x-1.5 text-sm font-semibold text-gray-700 mb-2">
          <Calendar className="w-4 h-4 text-purple-600" />
          <span>{label}</span>
        </label>
      )}
      <div className="flex items-stretch gap-2">
        {/* Day dropdown */}
        <div className="flex-none w-20">
          <select
            value={day}
            onChange={(e) => setDay(e.target.value)}
            className="w-full h-full px-3 py-2.5 text-sm font-medium border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white cursor-pointer hover:border-purple-400 transition-all shadow-sm"
          >
            <option value="" className="text-gray-400">Día</option>
            {days.map(d => (
              <option key={d.value} value={d.value} className="text-gray-900">{d.label}</option>
            ))}
          </select>
        </div>

        {/* Month dropdown */}
        <div className="flex-1 min-w-[140px]">
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-full h-full px-3 py-2.5 text-sm font-medium border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white cursor-pointer hover:border-purple-400 transition-all shadow-sm"
          >
            <option value="" className="text-gray-400">Mes</option>
            {months.map(m => (
              <option key={m.value} value={m.value} className="text-gray-900">{m.label}</option>
            ))}
          </select>
        </div>

        {/* Year dropdown */}
        <div className="flex-none w-24">
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="w-full h-full px-3 py-2.5 text-sm font-medium border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white cursor-pointer hover:border-purple-400 transition-all shadow-sm"
          >
            <option value="" className="text-gray-400">Año</option>
            {years.map(y => (
              <option key={y.value} value={y.value} className="text-gray-900">{y.label}</option>
            ))}
          </select>
        </div>

        {/* Clear button */}
        {(day || month || year) && (
          <button
            onClick={handleClear}
            className="flex-none w-10 h-auto flex items-center justify-center text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all border-2 border-transparent hover:border-red-200"
            title="Limpiar fecha"
          >
            <span className="text-xl font-bold">×</span>
          </button>
        )}
      </div>
    </div>
  );
}
