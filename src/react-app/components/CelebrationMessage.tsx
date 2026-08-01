import { useEffect } from 'react';
import { Coffee, CheckCircle, Sun, Moon, Trophy, Star } from 'lucide-react';

interface CelebrationMessageProps {
  message: string;
  type: 'lunch' | 'return' | 'start' | 'end';
  onClose: () => void;
  duration?: number;
  isDayShift?: boolean;
  workedHours?: string;
}

export default function CelebrationMessage({ message, type, onClose, duration = 3000, isDayShift = true, workedHours }: CelebrationMessageProps) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [duration, onClose]);

  // Determinar configuración según el tipo
  const getConfig = () => {
    switch (type) {
      case 'lunch':
        return {
          icon: <Coffee className="w-20 h-20 text-orange-600" />,
          bgGradient: 'bg-gradient-to-br from-orange-100 to-red-100',
          textGradient: 'bg-gradient-to-r from-orange-600 via-red-600 to-orange-600 bg-clip-text text-transparent',
          title: '¡Buen Provecho!',
          emojis: '🍽️ 🥘 🍲',
          progressGradient: 'bg-gradient-to-r from-orange-500 to-red-500'
        };
      case 'return':
        return {
          icon: <CheckCircle className="w-20 h-20 text-green-600" />,
          bgGradient: 'bg-gradient-to-br from-green-100 to-emerald-100',
          textGradient: 'bg-gradient-to-r from-green-600 via-emerald-600 to-green-600 bg-clip-text text-transparent',
          title: '¡Bienvenido de Vuelta!',
          emojis: '💪 ⚡ 🚀',
          progressGradient: 'bg-gradient-to-r from-green-500 to-emerald-500'
        };
      case 'start':
        if (isDayShift) {
          return {
            icon: <Sun className="w-20 h-20 text-amber-500" />,
            bgGradient: 'bg-gradient-to-br from-amber-100 to-yellow-100',
            textGradient: 'bg-gradient-to-r from-amber-600 via-yellow-600 to-amber-600 bg-clip-text text-transparent',
            title: '¡Buenos Días!',
            emojis: '☀️ 🌅 ✨',
            progressGradient: 'bg-gradient-to-r from-amber-500 to-yellow-500'
          };
        } else {
          return {
            icon: <Moon className="w-20 h-20 text-indigo-400" />,
            bgGradient: 'bg-gradient-to-br from-indigo-100 to-purple-100',
            textGradient: 'bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-600 bg-clip-text text-transparent',
            title: '¡Buenas Noches!',
            emojis: '🌙 ⭐ 🌟',
            progressGradient: 'bg-gradient-to-r from-indigo-500 to-purple-500'
          };
        }
      case 'end':
        if (isDayShift) {
          return {
            icon: <Trophy className="w-20 h-20 text-yellow-500" />,
            bgGradient: 'bg-gradient-to-br from-yellow-100 to-amber-100',
            textGradient: 'bg-gradient-to-r from-yellow-600 via-amber-600 to-yellow-600 bg-clip-text text-transparent',
            title: '¡Excelente Trabajo!',
            emojis: '🏆 🎉 👏',
            progressGradient: 'bg-gradient-to-r from-yellow-500 to-amber-500'
          };
        } else {
          return {
            icon: <Star className="w-20 h-20 text-purple-400" />,
            bgGradient: 'bg-gradient-to-br from-purple-100 to-indigo-100',
            textGradient: 'bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent',
            title: '¡Gran Trabajo!',
            emojis: '⭐ 🌟 ✨',
            progressGradient: 'bg-gradient-to-r from-purple-500 to-indigo-500'
          };
        }
      default:
        return {
          icon: <CheckCircle className="w-20 h-20 text-blue-600" />,
          bgGradient: 'bg-gradient-to-br from-blue-100 to-indigo-100',
          textGradient: 'bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 bg-clip-text text-transparent',
          title: '¡Listo!',
          emojis: '✅ 👍 ✨',
          progressGradient: 'bg-gradient-to-r from-blue-500 to-indigo-500'
        };
    }
  };

  const config = getConfig();

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center animate-in fade-in duration-300">
      {/* Backdrop con blur */}
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose}></div>
      
      {/* Mensaje de celebración */}
      <div className="relative bg-white rounded-3xl shadow-2xl p-12 max-w-2xl mx-4 animate-in zoom-in duration-500">
        <div className="text-center space-y-6">
          {/* Ícono grande con animación */}
          <div className={`inline-flex items-center justify-center w-32 h-32 rounded-full mb-4 animate-bounce ${config.bgGradient}`}>
            {config.icon}
          </div>
          
          {/* Mensaje principal - ENORME */}
          <div className="space-y-4">
            <div className={`text-6xl font-black leading-tight ${config.textGradient}`}>
              {config.title}
            </div>
            
            <p className="text-2xl font-bold text-gray-700">
              {message}
            </p>

            {/* Mostrar horas trabajadas si está disponible (para finalizar jornada) */}
            {workedHours && type === 'end' && (
              <div className="mt-4 pt-4 border-t-2 border-gray-200">
                <p className="text-lg text-gray-600 mb-2">Tiempo trabajado hoy:</p>
                <p className="text-4xl font-bold text-blue-600 font-mono">{workedHours}</p>
              </div>
            )}
          </div>
          
          {/* Emojis decorativos */}
          <div className="text-5xl animate-pulse">
            {config.emojis}
          </div>
        </div>
        
        {/* Barra de progreso */}
        <div className="absolute bottom-0 left-0 right-0 h-2 bg-gray-100 rounded-b-3xl overflow-hidden">
          <div 
            className={`h-full animate-shrink ${config.progressGradient}`}
            style={{ animationDuration: `${duration}ms` }}
          ></div>
        </div>
      </div>
    </div>
  );
}
