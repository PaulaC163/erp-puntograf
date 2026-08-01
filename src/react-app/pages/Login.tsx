import { useState, useEffect, useCallback } from 'react';
import { LogIn, Phone, Lock, AlertCircle, CreditCard } from 'lucide-react';
import { useSettings } from '@/react-app/hooks/useSettings';

interface LoginProps {
  onLogin: (user: { id: number; name: string; phone: string; cedula: string; is_admin: boolean }) => void;
}

export default function Login({ onLogin }: LoginProps) {
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { settings } = useSettings();

  useEffect(() => {
    // Auto-login si hay sesión guardada
    const storedUser = localStorage.getItem('puntograf_user');
    if (storedUser) {
      try {
        const user = JSON.parse(storedUser);
        onLogin(user);
      } catch (e) {
        // Si hay error al parsear, limpiar y continuar con login normal
        localStorage.removeItem('puntograf_user');
      }
    }

    // Cargar credenciales guardadas si existen
    const savedIdentifier = localStorage.getItem('puntograf_saved_identifier');
    const savedPin = localStorage.getItem('puntograf_saved_pin');
    
    if (savedIdentifier && savedPin) {
      setIdentifier(savedIdentifier);
      setPin(savedPin);
      setRememberMe(true);
    }
  }, [onLogin]);



  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (!identifier.trim()) {
      setError('Ingresa tu teléfono o cédula');
      return;
    }
    
    if (!pin.trim() || pin.length !== 4) {
      setError('El PIN debe tener 4 dígitos');
      return;
    }
    
    setIsLoading(true);
    
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), pin: pin.trim() }),
      });
      
      const data = await res.json();
      
      if (res.ok && data.user) {
        // Guardar o eliminar credenciales según la opción "Recordar"
        if (rememberMe) {
          localStorage.setItem('puntograf_saved_identifier', identifier.trim());
          localStorage.setItem('puntograf_saved_pin', pin.trim());
        } else {
          localStorage.removeItem('puntograf_saved_identifier');
          localStorage.removeItem('puntograf_saved_pin');
        }
        
        onLogin(data.user);
      } else {
        setError(data.error || 'Teléfono/Cédula o PIN incorrectos');
      }
    } catch (err) {
      setError('Error de conexión. Intenta de nuevo.');
    } finally {
      setIsLoading(false);
    }
  }, [identifier, pin, rememberMe, onLogin]);

  const handleForgotPin = useCallback(() => {
    alert('Contacta al administrador para recuperar tu PIN.');
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 shadow-2xl border border-white/20">
          <div className="text-center mb-8">
            {settings.logo_url ? (
              <div className="inline-flex items-center justify-center bg-white rounded-2xl mb-4 p-4 shadow-lg">
                <img 
                  src={settings.logo_url} 
                  alt="Logo"
                  className="h-28 w-auto object-contain"
                />
              </div>
            ) : (
              <div className="inline-flex items-center justify-center w-24 h-24 bg-white/20 rounded-full mb-4 shadow-lg">
                <span className="text-4xl font-bold text-white">P</span>
              </div>
            )}
            <h1 className="text-2xl font-bold text-white mb-2">{settings.company_name}</h1>
            <p className="text-blue-100">Ingresa con tu cuenta</p>
          </div>
          
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="flex items-center gap-2 bg-red-500/20 border border-red-400/30 text-red-100 px-4 py-3 rounded-lg">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <span className="text-sm">{error}</span>
              </div>
            )}
            
            <div>
              <label className="block text-sm font-medium text-blue-100 mb-2">
                Teléfono, Cédula o Usuario
              </label>
              <div className="relative">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 flex items-center gap-1 text-blue-300">
                  <Phone className="w-4 h-4" />
                  <span className="text-blue-300/50">/</span>
                  <CreditCard className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Ej: 3001234567, cédula u operario"
                  className="w-full pl-16 pr-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-blue-200/50 focus:outline-none focus:ring-2 focus:ring-white/30 focus:border-transparent"
                  maxLength={20}
                />
              </div>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-blue-100 mb-2">
                PIN (4 dígitos)
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-blue-300" />
                <input
                  type="password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full pl-12 pr-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-blue-200/50 focus:outline-none focus:ring-2 focus:ring-white/30 focus:border-transparent text-center tracking-[0.5em] text-xl"
                  maxLength={4}
                  inputMode="numeric"
                />
              </div>
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                id="remember"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-white/20 bg-white/10 text-blue-600 focus:ring-2 focus:ring-white/30 focus:ring-offset-0 cursor-pointer"
              />
              <label htmlFor="remember" className="ml-2 text-sm text-blue-100 cursor-pointer select-none">
                Recordar usuario y PIN
              </label>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 bg-white text-blue-700 font-semibold py-3 px-4 rounded-lg hover:bg-blue-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg"
            >
              {isLoading ? (
                <>
                  <div className="w-5 h-5 border-2 border-blue-700/30 border-t-blue-700 rounded-full animate-spin" />
                  <span>Ingresando...</span>
                </>
              ) : (
                <>
                  <LogIn className="w-5 h-5" />
                  <span>Ingresar</span>
                </>
              )}
            </button>
          </form>
          
          <button
            type="button"
            onClick={handleForgotPin}
            className="mt-4 w-full text-center text-blue-200/70 text-sm hover:text-white transition-colors"
          >
            ¿Olvidaste tu PIN?
          </button>
        </div>
      </div>
    </div>
  );
}
