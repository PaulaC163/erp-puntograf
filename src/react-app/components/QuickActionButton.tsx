import { useState, useEffect } from 'react';
import { Plus, FileText } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router';

export default function QuickActionButton() {
  const navigate = useNavigate();
  const location = useLocation();
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  
  // Cargar el logo de la empresa desde la configuración
  useEffect(() => {
    const loadLogo = async () => {
      try {
        const res = await fetch('/api/settings');
        if (res.ok) {
          const data = await res.json();
          if (data.logo_url) {
            setLogoUrl(data.logo_url);
          }
        }
      } catch (error) {
        console.error('Error loading company logo:', error);
      }
    };
    
    loadLogo();
  }, []);
  
  // No mostrar el botón en la página de Nueva Orden (sería redundante)
  if (location.pathname === '/orden/nueva') {
    return null;
  }
  
  return (
    <div className="fixed bottom-6 right-6 z-50">
      {/* Botón principal */}
      <button
        onClick={() => navigate('/orden/nueva')}
        onMouseEnter={() => setIsExpanded(true)}
        onMouseLeave={() => setIsExpanded(false)}
        className="group relative flex items-center"
        title="Nueva Orden (Acceso Rápido)"
      >
        {/* Tooltip expandible que aparece a la izquierda */}
        <div className={`absolute right-full mr-3 whitespace-nowrap transition-all duration-300 ${
          isExpanded ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-4 pointer-events-none'
        }`}>
          <div className="bg-gradient-to-r from-blue-700 to-purple-700 text-white px-4 py-2.5 rounded-xl shadow-2xl flex items-center space-x-2 border border-white/20">
            <FileText className="w-4 h-4" />
            <span className="font-bold text-sm">Nueva Orden</span>
          </div>
          {/* Flecha del tooltip */}
          <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-full w-0 h-0 border-t-8 border-t-transparent border-b-8 border-b-transparent border-l-8 border-l-purple-700"></div>
        </div>
        
        {/* Círculo con logo o ícono */}
        <div className="relative">
          {/* Anillo animado de fondo */}
          <div className="absolute inset-[-4px] bg-gradient-to-r from-blue-500 via-purple-500 to-blue-500 rounded-full blur-md opacity-60 group-hover:opacity-100 transition-opacity duration-300 animate-pulse"></div>
          
          {/* Círculo principal */}
          <div className="relative w-16 h-16 rounded-full shadow-2xl group-hover:scale-110 group-hover:shadow-purple-500/40 transition-all duration-300 cursor-pointer overflow-hidden flex items-center justify-center border-3 border-blue-600">
            {/* Contenido: Logo ocupando todo el círculo o ícono con gradiente */}
            {logoUrl ? (
              <>
                <img 
                  src={logoUrl} 
                  alt="Logo" 
                  className="w-full h-full object-cover rounded-full relative z-10 group-hover:scale-110 transition-transform duration-300"
                  onError={() => setLogoUrl(null)}
                />
                {/* Overlay sutil al hover */}
                <div className="absolute inset-0 bg-blue-600/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-full z-20"></div>
              </>
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-blue-600 via-blue-700 to-purple-700 flex items-center justify-center">
                {/* Efecto de brillo superior */}
                <div className="absolute inset-0 bg-gradient-to-b from-white/30 to-transparent opacity-50 rounded-full"></div>
                <Plus 
                  className="w-8 h-8 text-white relative z-10 group-hover:rotate-90 transition-transform duration-300" 
                  strokeWidth={3} 
                />
              </div>
            )}
          </div>
          
          {/* Indicador de pulsación (pequeño círculo verde) */}
          <div className="absolute -top-1 -right-1 w-5 h-5 bg-green-500 rounded-full border-2 border-white shadow-lg flex items-center justify-center">
            <Plus className="w-3 h-3 text-white" strokeWidth={3} />
          </div>
        </div>
      </button>
    </div>
  );
}
