import { useState, useEffect } from 'react';
import { UserPlus, Lock, Phone, User, CreditCard, AlertCircle, CheckCircle } from 'lucide-react';
import { useNavigate } from 'react-router';

export default function FirstSetup() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [cedula, setCedula] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [hasUsers, setHasUsers] = useState(false);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    checkForExistingUsers();
  }, []);

  const checkForExistingUsers = async () => {
    try {
      const res = await fetch('/api/users');
      if (res.ok) {
        const users = await res.json();
        setHasUsers(users && users.length > 0);
      }
    } catch (err) {
      console.error('Error checking users:', err);
    } finally {
      setIsChecking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    
    if (!name.trim()) {
      setError('El nombre es requerido');
      return;
    }
    
    if (!phone.trim() && !cedula.trim()) {
      setError('Debes ingresar teléfono o cédula');
      return;
    }
    
    if (!pin.trim() || pin.length !== 4) {
      setError('El PIN debe tener 4 dígitos');
      return;
    }
    
    if (pin !== confirmPin) {
      setError('Los PINs no coinciden');
      return;
    }
    
    setIsLoading(true);
    
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim() || null,
          cedula: cedula.trim() || null,
          pin: pin.trim(),
          is_admin: true,
        }),
      });
      
      const data = await res.json();
      
      if (res.ok) {
        setSuccess('¡Usuario administrador creado exitosamente! Redirigiendo al login...');
        setTimeout(() => {
          navigate('/login', { replace: true });
        }, 2000);
      } else {
        setError(data.error || 'Error al crear usuario');
      }
    } catch (err) {
      setError('Error de conexión. Intenta de nuevo.');
    } finally {
      setIsLoading(false);
    }
  };

  if (isChecking) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 flex items-center justify-center p-4">
        <div className="text-white text-center">
          <div className="w-12 h-12 border-4 border-white/30 border-t-white rounded-full animate-spin mx-auto mb-4" />
          <p>Verificando configuración...</p>
        </div>
      </div>
    );
  }

  if (hasUsers) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 shadow-2xl border border-white/20">
            <div className="text-center">
              <div className="inline-flex items-center justify-center w-20 h-20 bg-green-500/20 rounded-full mb-4">
                <CheckCircle className="w-10 h-10 text-green-300" />
              </div>
              <h1 className="text-2xl font-bold text-white mb-3">Aplicación Configurada</h1>
              <p className="text-blue-100 mb-6">
                Ya existen usuarios en el sistema. Esta página solo está disponible para la configuración inicial.
              </p>
              <button
                onClick={() => navigate('/login', { replace: true })}
                className="w-full bg-white text-blue-700 font-semibold py-3 px-4 rounded-lg hover:bg-blue-50 transition-colors"
              >
                Ir al Login
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 shadow-2xl border border-white/20">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-white/20 rounded-full mb-4">
              <UserPlus className="w-10 h-10 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white mb-2">Configuración Inicial</h1>
            <p className="text-blue-100">Crea el primer usuario administrador</p>
          </div>
          
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="flex items-center gap-2 bg-red-500/20 border border-red-400/30 text-red-100 px-4 py-3 rounded-lg">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <span className="text-sm">{error}</span>
              </div>
            )}
            
            {success && (
              <div className="flex items-center gap-2 bg-green-500/20 border border-green-400/30 text-green-100 px-4 py-3 rounded-lg">
                <CheckCircle className="w-5 h-5 flex-shrink-0" />
                <span className="text-sm">{success}</span>
              </div>
            )}
            
            <div>
              <label className="block text-sm font-medium text-blue-100 mb-2">
                Nombre Completo *
              </label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-blue-300" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Juan Pérez"
                  className="w-full pl-12 pr-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-blue-200/50 focus:outline-none focus:ring-2 focus:ring-white/30 focus:border-transparent"
                />
              </div>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-blue-100 mb-2">
                Teléfono
              </label>
              <div className="relative">
                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-blue-300" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="3001234567"
                  className="w-full pl-12 pr-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-blue-200/50 focus:outline-none focus:ring-2 focus:ring-white/30 focus:border-transparent"
                  maxLength={15}
                />
              </div>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-blue-100 mb-2">
                Cédula
              </label>
              <div className="relative">
                <CreditCard className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-blue-300" />
                <input
                  type="tel"
                  value={cedula}
                  onChange={(e) => setCedula(e.target.value.replace(/\D/g, ''))}
                  placeholder="1234567890"
                  className="w-full pl-12 pr-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-blue-200/50 focus:outline-none focus:ring-2 focus:ring-white/30 focus:border-transparent"
                  maxLength={15}
                />
              </div>
              <p className="text-xs text-blue-200/70 mt-1">* Debes ingresar teléfono o cédula</p>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-blue-100 mb-2">
                PIN (4 dígitos) *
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
            
            <div>
              <label className="block text-sm font-medium text-blue-100 mb-2">
                Confirmar PIN *
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-blue-300" />
                <input
                  type="password"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full pl-12 pr-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-blue-200/50 focus:outline-none focus:ring-2 focus:ring-white/30 focus:border-transparent text-center tracking-[0.5em] text-xl"
                  maxLength={4}
                  inputMode="numeric"
                />
              </div>
            </div>
            
            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 bg-white text-blue-700 font-semibold py-3 px-4 rounded-lg hover:bg-blue-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg"
            >
              {isLoading ? (
                <>
                  <div className="w-5 h-5 border-2 border-blue-700/30 border-t-blue-700 rounded-full animate-spin" />
                  <span>Creando...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-5 h-5" />
                  <span>Crear Administrador</span>
                </>
              )}
            </button>
          </form>
          
          <p className="mt-6 text-center text-blue-200/70 text-sm">
            Este usuario tendrá acceso completo como administrador
          </p>
        </div>
      </div>
    </div>
  );
}
