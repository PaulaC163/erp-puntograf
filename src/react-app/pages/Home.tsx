import { useState, useEffect, useMemo } from 'react';
import { Plus, Search, Edit, Clock, Coffee, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Loader2, Sun, Moon } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '@/react-app/contexts/AuthContext';
import { useToast } from '@/react-app/hooks/useToast';
import { useSettings } from '@/react-app/hooks/useSettings';
import Toast from '@/react-app/components/Toast';
import CelebrationMessage from '@/react-app/components/CelebrationMessage';
import { NIGHT_START_HOUR, NIGHT_END_HOUR } from '@/config/constants';

interface Order {
  id: number;
  order_number: string;
  client_name: string;
  vendor_name: string;
  order_date: string;
  order_time: string;
  total: number;
  is_cancelled?: boolean;
}

interface TimeEntry {
  id: number;
  user_id: number;
  clock_in_at: string;
  clock_out_at: string | null;
}

interface TimeBreak {
  id: number;
  time_entry_id: number;
  break_start_at: string;
  break_end_at: string | null;
  break_duration_minutes: number | null;
  break_type: string;
}

// Estados de la máquina de estados de jornada
type JornadaStatus = 'IDLE' | 'OPEN' | 'ON_BREAK' | 'CLOSED';

export default function Home() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toasts, hideToast, error: showError, info } = useToast();
  const { settings } = useSettings();
  
  const [searchTerm, setSearchTerm] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [vendorFilter, setVendorFilter] = useState('');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTimeEntry, setActiveTimeEntry] = useState<TimeEntry | null>(null);
  const [activeBreak, setActiveBreak] = useState<TimeBreak | null>(null);
  const [jornadaStatus, setJornadaStatus] = useState<JornadaStatus>('IDLE');
  const [elapsedTime, setElapsedTime] = useState(0);
  const [breakTime, setBreakTime] = useState(0);
  const [currentDateTime, setCurrentDateTime] = useState(new Date());
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [activeTab, setActiveTab] = useState<'recientes' | 'ordenes'>('recientes');
  const [ordersWithChangedClient] = useState<Set<number>>(new Set());
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [isLoadingTimeEntry, setIsLoadingTimeEntry] = useState(false);
  const [isStartingJornada, setIsStartingJornada] = useState(false);
  const [isProcessingBreak, setIsProcessingBreak] = useState(false);
  const [isClosingJornada, setIsClosingJornada] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalServerPages, setTotalServerPages] = useState(1);
  const [totalServerCount, setTotalServerCount] = useState(0);
  const [showBreakConfirmation, setShowBreakConfirmation] = useState<'salida' | 'entrada' | null>(null);
  const [showFinishConfirmation, setShowFinishConfirmation] = useState(false);
  const [celebrationMessage, setCelebrationMessage] = useState<{ message: string; type: 'lunch' | 'return' | 'start' | 'end'; workedHours?: string } | null>(null);
  const [breakUsedInCurrentSession, setBreakUsedInCurrentSession] = useState(false);
  
  // Connection monitoring states
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [serverAvailable, setServerAvailable] = useState(true);
  const [showRestoredMessage, setShowRestoredMessage] = useState(false);

  // Determinar si es jornada diurna o nocturna
  const isDayShift = useMemo(() => {
    const hour = currentDateTime.getHours();
    return hour >= NIGHT_END_HOUR && hour < NIGHT_START_HOUR;
  }, [currentDateTime]);

  useEffect(() => {
    loadOrders();
    
    // Auto-actualizar órdenes cada 5 minutos para sincronización multiusuario (optimizado para mejor rendimiento)
    const interval = setInterval(() => {
      loadOrders(true); // true = actualización silenciosa
    }, 300000);
    
    // Escuchar cambios de localStorage para sincronización entre módulos
    // Cuando Contabilidad actualiza una orden, este evento se dispara
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'order-updated') {
        // Recargar órdenes silenciosamente cuando otro módulo las actualiza
        loadOrders(true);
      }
    };
    
    window.addEventListener('storage', handleStorageChange);

    return () => {
      clearInterval(interval);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  // Cargar clientes al montar el componente


  useEffect(() => {
    if (user) {
      loadActiveTimeEntry();
      
      // Reintentar después de 1 segundo para capturar la entrada auto-creada al login
      const retryTimeout = setTimeout(() => {
        loadActiveTimeEntry();
      }, 1000);
      
      // Auto-actualizar estado de jornada cada 60 segundos (optimizado para mejor rendimiento)
      const interval = setInterval(() => {
        loadActiveTimeEntry();
      }, 60000);
      
      return () => {
        clearTimeout(retryTimeout);
        clearInterval(interval);
      };
    }
  }, [user]);

  useEffect(() => {
    if (!activeTimeEntry || activeTimeEntry.clock_out_at) {
      setElapsedTime(0);
      return;
    }

    const interval = setInterval(() => {
      const start = new Date(activeTimeEntry.clock_in_at).getTime();
      const now = Date.now();
      const diff = Math.floor((now - start) / 1000);
      setElapsedTime(diff);
    }, 1000);

    return () => clearInterval(interval);
  }, [activeTimeEntry]);

  useEffect(() => {
    if (!activeBreak || activeBreak.break_end_at) {
      setBreakTime(0);
      return;
    }

    const interval = setInterval(() => {
      const start = new Date(activeBreak.break_start_at).getTime();
      const now = Date.now();
      const diff = Math.floor((now - start) / 1000);
      setBreakTime(diff);
    }, 1000);

    return () => clearInterval(interval);
  }, [activeBreak]);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentDateTime(new Date());
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Connection monitoring - check internet and server status
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      // Show restored message briefly
      setShowRestoredMessage(true);
      setTimeout(() => setShowRestoredMessage(false), 5000);
    };
    
    const handleOffline = () => {
      setIsOnline(false);
      setShowRestoredMessage(false);
    };

    // Listen to browser online/offline events
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Check server availability periodically (every 30 seconds)
    const checkServerHealth = async () => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);
        
        const response = await fetch('/api/health', {
          method: 'GET',
          signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        
        if (response.ok) {
          // Server is available
          if (!serverAvailable) {
            // Server just came back online
            setShowRestoredMessage(true);
            setTimeout(() => setShowRestoredMessage(false), 5000);
          }
          setServerAvailable(true);
        } else {
          setServerAvailable(false);
        }
      } catch (error) {
        // Server is unavailable (timeout, network error, etc.)
        setServerAvailable(false);
      }
    };

    // Initial check
    checkServerHealth();
    
    // Check every 30 seconds
    const healthCheckInterval = setInterval(checkServerHealth, 30000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(healthCheckInterval);
    };
  }, [serverAvailable]);

  const loadOrders = async (silent = false) => {
    // Prevenir llamadas concurrentes
    if (isLoadingOrders) {
      return;
    }
    
    setIsLoadingOrders(true);
    
    // Solo mostrar spinner en carga inicial
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      // Optimización: cargar solo lo necesario según la pestaña activa
      let url = '/api/orders';
      if (activeTab === 'recientes') {
        // Para recientes: solo cargar 10 órdenes más recientes
        url = '/api/orders?page=1&limit=10';
      } else {
        // Para ordenes: cargar con paginación de 100 por página
        url = `/api/orders?page=${currentPage}&limit=100`;
      }
      
      const response = await fetch(url, {
        signal: AbortSignal.timeout(10000) // 10 second timeout
      });
      if (response.ok) {
        const data = await response.json();
        setOrders(data);
        
        // Extraer información de paginación de los headers para ORDENES tab
        if (activeTab === 'ordenes') {
          const totalCount = parseInt(response.headers.get('X-Total-Count') || '0');
          const totalPagesHeader = parseInt(response.headers.get('X-Total-Pages') || '1');
          setTotalServerCount(totalCount);
          setTotalServerPages(totalPagesHeader);
        }
        
        setLastUpdate(new Date());
        setError(null);
      } else {
        const errorText = await response.text();
        console.error('Error loading orders:', response.status, errorText);
        if (!silent) {
          if (response.status === 429) {
            setError('Demasiadas solicitudes. Por favor, espere unos segundos antes de recargar.');
          } else {
            setError(`Error al cargar órdenes: ${response.status}`);
          }
        }
      }
    } catch (error) {
      console.error('Error loading orders:', error);
      if (!silent && error instanceof Error) {
        if (error.name === 'TimeoutError') {
          setError('La carga de órdenes está tardando mucho. Por favor, intente de nuevo.');
        } else if (error.message.includes('fetch')) {
          setError('No se pudo conectar con el servidor. Verifique su conexión.');
        } else {
          setError(`Error: ${error.message}`);
        }
      } else if (!silent) {
        setError('Error desconocido al cargar las órdenes');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
      setIsLoadingOrders(false);
    }
  };

  const loadActiveTimeEntry = async () => {
    if (!user || isLoadingTimeEntry) return;
    
    setIsLoadingTimeEntry(true);
    try {
      // Buscar jornada activa del usuario (sin importar la fecha)
      const response = await fetch(`/api/time-entries/active?user_id=${user.id}`, {
        signal: AbortSignal.timeout(5000)
      });
      if (response.ok) {
        const data = await response.json();
        setActiveTimeEntry(data.entry || null);
        setActiveBreak(data.activeBreak || null);
        // IMPORTANTE: Sincronizar con el estado real de la base de datos
        // Si el backend dice que ya hay un break completado, deshabilitar los botones
        setBreakUsedInCurrentSession(data.hasCompletedBreak || false);
        // Establecer estado de la máquina de estados
        if (!data.entry) {
          setJornadaStatus('IDLE');
        } else if (data.status === 'ON_BREAK' || data.activeBreak) {
          setJornadaStatus('ON_BREAK');
        } else {
          setJornadaStatus('OPEN');
        }
      }
    } catch (error) {
      console.error('Error loading time entry:', error);
    } finally {
      setIsLoadingTimeEntry(false);
    }
  };

  const loadOrdersForOrdenes = async () => {
    setIsLoadingOrders(true);
    setLoading(true);
    setError(null);
    
    try {
      // Construir URL con filtros de búsqueda
      const params = new URLSearchParams();
      params.append('page', currentPage.toString());
      params.append('limit', '100');
      
      // Enviar filtros al backend para búsqueda en toda la base de datos
      if (searchTerm) {
        // searchTerm puede buscar por cliente, número de orden o vendedor
        // Por ahora usar order_number si parece un número, sino client_name
        if (/^\d/.test(searchTerm)) {
          params.append('order_number', searchTerm);
        } else {
          params.append('client_name', searchTerm);
        }
      }
      if (clientFilter) {
        params.append('client_name', clientFilter);
      }
      if (vendorFilter) {
        params.append('vendor_name', vendorFilter);
      }
      
      const response = await fetch(`/api/orders?${params.toString()}`, {
        signal: AbortSignal.timeout(10000)
      });
      
      if (response.ok) {
        const data = await response.json();
        // El backend ya filtra órdenes canceladas
        setOrders(data);
        
        // Extraer información de paginación de los headers
        const totalCount = parseInt(response.headers.get('X-Total-Count') || '0');
        const totalPagesHeader = parseInt(response.headers.get('X-Total-Pages') || '1');
        setTotalServerCount(totalCount);
        setTotalServerPages(totalPagesHeader);
        
        setLastUpdate(new Date());
        setError(null);
      } else {
        const errorText = await response.text();
        console.error('Error loading orders:', response.status, errorText);
        setError(`Error al cargar órdenes: ${response.status}`);
      }
    } catch (error) {
      console.error('Error loading orders:', error);
      if (error instanceof Error) {
        if (error.name === 'TimeoutError') {
          setError('La carga de órdenes está tardando mucho. Por favor, intente de nuevo.');
        } else {
          setError(`Error: ${error.message}`);
        }
      } else {
        setError('Error desconocido al cargar las órdenes');
      }
    } finally {
      setLoading(false);
      setIsLoadingOrders(false);
    }
  };

  

  const handleStartJornada = async () => {
    // Protección robusta contra doble clic
    if (!user || isStartingJornada || activeTimeEntry) return;
    
    setIsStartingJornada(true);
    
    try {
      const res = await fetch('/api/time-entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user.id,
          user_name: user.name,
        }),
        signal: AbortSignal.timeout(10000)
      });

      if (res.ok) {
        const data = await res.json();
        // Actualizar inmediatamente con la respuesta del servidor
        setActiveTimeEntry(data);
        setJornadaStatus('OPEN');
        // Resetear el uso de break al iniciar nueva sesión
        setBreakUsedInCurrentSession(false);
        // Recargar para confirmar
        await loadActiveTimeEntry();
        // Mostrar mensaje de celebración grande
        setCelebrationMessage({
          message: `${user?.name}, ¡que tengas una excelente jornada!`,
          type: 'start'
        });
      } else {
        const errorData = await res.json();
        showError(errorData.error || 'Error al iniciar jornada');
      }
    } catch (error) {
      console.error('Error starting work day:', error);
      if (error instanceof Error && error.name === 'TimeoutError') {
        showError('La operación está tardando mucho. Intente de nuevo.');
      } else {
        showError('Error al iniciar jornada. Intente de nuevo.');
      }
    } finally {
      setIsStartingJornada(false);
    }
  };

  const handleStartBreak = async (breakType: string) => {
    // Prevenir doble clic
    if (!activeTimeEntry || activeBreak || isProcessingBreak) return;

    setIsProcessingBreak(true);
    setShowBreakConfirmation(null);
    try {
      const res = await fetch('/api/time-breaks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          time_entry_id: activeTimeEntry.id,
          break_type: breakType,
        }),
        signal: AbortSignal.timeout(10000)
      });

      if (res.ok) {
        const data = await res.json();
        // Actualizar inmediatamente el estado local
        setActiveBreak(data.break);
        setJornadaStatus('ON_BREAK');
        // Recargar para confirmar
        await loadActiveTimeEntry();
        // Mostrar mensaje de celebración grande
        setCelebrationMessage({
          message: `${user?.name}, disfruta tu almuerzo`,
          type: 'lunch'
        });
      } else {
        const errorData = await res.json();
        showError(errorData.error || 'Error al iniciar pausa de almuerzo');
      }
    } catch (error) {
      console.error('Error starting break:', error);
      showError('Error al iniciar pausa de almuerzo. Intente de nuevo.');
    } finally {
      setIsProcessingBreak(false);
    }
  };

  const handleEndBreak = async () => {
    // Prevenir doble clic
    if (!activeBreak || isProcessingBreak) return;

    setIsProcessingBreak(true);
    setShowBreakConfirmation(null);
    try {
      const res = await fetch(`/api/time-breaks/${activeBreak.id}/end`, {
        method: 'PUT',
        signal: AbortSignal.timeout(10000)
      });

      if (res.ok) {
        // Actualizar inmediatamente el estado local
        setActiveBreak(null);
        setJornadaStatus('OPEN');
        // Marcar que el break ya fue usado en esta sesión
        setBreakUsedInCurrentSession(true);
        // Recargar para confirmar
        await loadActiveTimeEntry();
        // Mostrar mensaje de celebración grande
        setCelebrationMessage({
          message: `${user?.name}, continuemos trabajando`,
          type: 'return'
        });
      } else {
        const errorData = await res.json();
        showError(errorData.error || 'Error al finalizar pausa');
      }
    } catch (error) {
      console.error('Error ending break:', error);
      showError('Error al finalizar pausa. Intente de nuevo.');
    } finally {
      setIsProcessingBreak(false);
    }
  };

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleEdit = (orderId: number) => {
    navigate(`/orden/nueva?id=${orderId}`);
  };

  const handleClockOut = async () => {
    if (!activeTimeEntry || activeTimeEntry.clock_out_at || isClosingJornada) return;

    setIsClosingJornada(true);
    setShowFinishConfirmation(false);
    info('Finalizando jornada...');
    
    try {
      let closedCount = 0;
      let errorCount = 0;
      
      // 1. Cerrar la jornada ACTIVA actual con hora actual (endpoint normal)
      const currentRes = await fetch(`/api/time-entries/${activeTimeEntry.id}/clock-out`, {
        method: 'PUT',
        signal: AbortSignal.timeout(10000)
      });
      
      if (currentRes.ok) {
        closedCount++;
      } else {
        errorCount++;
        console.error('Error closing current session');
      }
      
      // 2. Obtener y cerrar OTRAS jornadas abiertas del usuario (días anteriores) con force-close (6 PM)
      try {
        const openSessionsRes = await fetch('/api/jornadas/open', {
          signal: AbortSignal.timeout(10000)
        });
        
        if (openSessionsRes.ok) {
          const allOpenSessions = await openSessionsRes.json();
          // Filtrar solo las del usuario actual, excluyendo la que ya cerramos
          const otherOpenSessions = allOpenSessions.filter(
            (s: any) => s.user_id === user?.id && s.id !== activeTimeEntry.id
          );
          
          // Cerrar jornadas de días anteriores con force-close (6 PM)
          for (const session of otherOpenSessions) {
            try {
              const closeRes = await fetch(`/api/jornadas/${session.id}/force-close`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(10000)
              });
              
              if (closeRes.ok) {
                closedCount++;
              } else {
                errorCount++;
              }
            } catch (err) {
              console.error('Error closing old session:', err);
              errorCount++;
            }
          }
        }
      } catch (err) {
        console.error('Error fetching open sessions:', err);
        // No es crítico si falla obtener otras sesiones
      }
      
      // Actualizar el estado local
      setActiveTimeEntry(null);
      setActiveBreak(null);
      setJornadaStatus('IDLE');
      
      // Calcular tiempo trabajado antes de cerrar
      const workedTime = formatTime(elapsedTime);
      
      if (errorCount > 0 && closedCount === 0) {
        showError('Error al finalizar la jornada. Intente de nuevo.');
        return;
      } else if (errorCount > 0) {
        showError(`Se cerraron ${closedCount} jornadas, pero ${errorCount} tuvieron errores. Cerrando sesión...`);
      } else {
        // Mostrar mensaje de celebración grande
        setCelebrationMessage({
          message: `${user?.name}, descansa bien y hasta pronto`,
          type: 'end',
          workedHours: workedTime
        });
      }
      
      // Cerrar sesión y redirigir al login
      setTimeout(() => {
        localStorage.removeItem('puntograf_user');
        window.location.href = '/login';
      }, 1500);
    } catch (error) {
      console.error('Error ending work day:', error);
      showError('Error al finalizar la jornada. Intente de nuevo.');
    } finally {
      setIsClosingJornada(false);
    }
  };



  // ELIMINADO: La función handleDelete ya no está disponible
  // Solo se puede ANULAR desde Contabilidad para mantener consecutividad estricta

  const getFilteredOrdersByTab = () => {
    let filtered = orders;
    
    if (activeTab === 'recientes') {
      // SIEMPRE return first 10 most recent - NO afectado por filtros
      filtered = orders.slice(0, 10);
    } else if (activeTab === 'ordenes') {
      // ORDENES: mostrar todas las órdenes sin filtro de fechas
      filtered = orders;
    }
    
    return filtered;
  };

  // Para ORDENES tab, NO filtrar localmente - el servidor ya aplicó los filtros
  const filteredOrders = getFilteredOrdersByTab();

  // Paginated orders for "ORDENES" tab
  const paginatedOrders = useMemo(() => {
    if (activeTab !== 'ordenes') {
      return filteredOrders;
    }
    // Para ORDENES, el servidor ya maneja la paginación - solo retornar lo que cargó
    return filteredOrders;
  }, [filteredOrders, activeTab]);

  const totalPages = useMemo(() => {
    if (activeTab !== 'ordenes') return 1;
    // Usar paginación del servidor para ORDENES tab
    return totalServerPages;
  }, [totalServerPages, activeTab]);

  // Reset to page 1 and reload when tab or filters change
  useEffect(() => {
    setCurrentPage(1);
    if (activeTab === 'ordenes') {
      loadOrdersForOrdenes();
    }
  }, [activeTab, searchTerm, clientFilter, vendorFilter]);

  // Reload orders when page changes in ORDENES tab
  useEffect(() => {
    if (activeTab === 'ordenes') {
      loadOrdersForOrdenes();
    }
  }, [currentPage]);

  // Get unique client names and vendor names for filter dropdowns
  const uniqueClients = Array.from(new Set(orders.map(o => o.client_name))).sort();
  const uniqueVendors = Array.from(new Set(orders.map(o => o.vendor_name))).sort();



  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/20 page-enter">
      {/* Connection Status Banners */}
      {!isOnline && (
        <div className="fixed top-0 left-0 right-0 z-[300] bg-gradient-to-r from-red-600 to-red-700 text-white px-6 py-4 shadow-2xl animate-in slide-in-from-top duration-500">
          <div className="max-w-7xl mx-auto flex items-center justify-center gap-3">
            <div className="w-3 h-3 bg-white rounded-full animate-pulse"></div>
            <span className="text-lg font-bold">🚫 Sin conexión a internet</span>
            <div className="w-3 h-3 bg-white rounded-full animate-pulse"></div>
          </div>
        </div>
      )}
      
      {isOnline && !serverAvailable && (
        <div className="fixed top-0 left-0 right-0 z-[300] bg-gradient-to-r from-orange-500 to-orange-600 text-white px-6 py-4 shadow-2xl animate-in slide-in-from-top duration-500">
          <div className="max-w-7xl mx-auto flex items-center justify-center gap-3">
            <div className="w-3 h-3 bg-white rounded-full animate-pulse"></div>
            <span className="text-lg font-bold">⚠️ El servidor no está disponible. Puede estar en mantenimiento</span>
            <div className="w-3 h-3 bg-white rounded-full animate-pulse"></div>
          </div>
        </div>
      )}
      
      {showRestoredMessage && isOnline && serverAvailable && (
        <div className="fixed top-0 left-0 right-0 z-[300] bg-gradient-to-r from-green-500 to-green-600 text-white px-6 py-4 shadow-2xl animate-in slide-in-from-top duration-500">
          <div className="max-w-7xl mx-auto flex items-center justify-center gap-3">
            <span className="text-lg font-bold">✅ Conexión restablecida</span>
          </div>
        </div>
      )}

      {/* Toast notifications */}
      {toasts.map(toast => (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onClose={() => hideToast(toast.id)}
        />
      ))}

      {/* Mensaje de celebración grande */}
      {celebrationMessage && (
        <CelebrationMessage
          message={celebrationMessage.message}
          type={celebrationMessage.type}
          isDayShift={isDayShift}
          workedHours={celebrationMessage.workedHours}
          onClose={() => setCelebrationMessage(null)}
        />
      )}

      {/* Modal de Confirmación de Finalizar Jornada - Grande y Dinámico */}
      {showFinishConfirmation && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[200] animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full mx-4 animate-in zoom-in duration-300">
            {/* Header con gradiente rojo */}
            <div className="rounded-t-3xl p-8 text-center bg-gradient-to-br from-red-600 via-red-700 to-rose-600">
              <div className="inline-flex items-center justify-center w-24 h-24 bg-white/20 backdrop-blur-sm rounded-full mb-4 animate-pulse">
                <Clock className="w-12 h-12 text-white" />
              </div>
              <h3 className="text-3xl font-bold text-white mb-2">
                🏁 Finalizar Jornada
              </h3>
              <p className="text-white/90 text-lg font-medium">
                {user?.name}, ¿deseas finalizar tu jornada laboral?
              </p>
            </div>
            
            {/* Body */}
            <div className="p-8 space-y-5">
              {/* Información de tiempo trabajado */}
              <div className="rounded-2xl p-6 bg-gradient-to-br from-blue-50 to-indigo-50 border-2 border-blue-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold text-blue-900">⏱️ Tiempo trabajado hoy</span>
                  <span className="text-xs text-blue-700 bg-white px-3 py-1 rounded-full font-medium">
                    {isDayShift ? '☀️ Diurna' : '🌙 Nocturna'}
                  </span>
                </div>
                <div className="text-4xl font-bold text-blue-900 font-mono text-center mb-2">
                  {formatTime(elapsedTime)}
                </div>
                <div className="text-sm text-center text-blue-700">
                  Iniciaste a las {new Date(activeTimeEntry?.clock_in_at || '').toLocaleTimeString('es-CO', { 
                    hour: '2-digit', 
                    minute: '2-digit',
                    hour12: true 
                  })}
                </div>
              </div>

              {/* Advertencia */}
              <div className="rounded-2xl p-5 bg-gradient-to-br from-amber-50 to-orange-50 border-2 border-amber-300">
                <p className="text-sm font-semibold text-amber-900 mb-2 flex items-center gap-2">
                  <span className="text-lg">⚠️</span>
                  Importante
                </p>
                <ul className="text-sm text-amber-800 space-y-1.5">
                  <li className="flex items-start gap-2">
                    <span className="text-amber-600 mt-0.5">•</span>
                    <span>Se cerrarán TODAS tus sesiones abiertas</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-amber-600 mt-0.5">•</span>
                    <span>Se cerrará tu sesión en el sistema</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-amber-600 mt-0.5">•</span>
                    <span>Esta acción no se puede deshacer</span>
                  </li>
                </ul>
              </div>
              
              {/* Botones */}
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowFinishConfirmation(false)}
                  className="flex-1 px-6 py-4 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-lg transition-all shadow-sm hover:shadow-md"
                >
                  ❌ Cancelar
                </button>
                <button
                  onClick={handleClockOut}
                  className="flex-1 px-6 py-4 text-white rounded-xl font-bold text-lg transition-all shadow-md hover:shadow-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700"
                >
                  ✓ Finalizar Jornada
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmación de Almuerzo - Grande y Dinámico */}
      {showBreakConfirmation && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[200] animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full mx-4 animate-in zoom-in duration-300">
            {/* Header con gradiente según el tipo */}
            <div className={`rounded-t-3xl p-8 text-center ${
              showBreakConfirmation === 'salida' 
                ? 'bg-gradient-to-br from-orange-500 via-orange-600 to-red-500' 
                : 'bg-gradient-to-br from-blue-500 via-blue-600 to-indigo-600'
            }`}>
              <div className="inline-flex items-center justify-center w-20 h-20 bg-white/20 backdrop-blur-sm rounded-full mb-4 animate-pulse">
                {showBreakConfirmation === 'salida' ? (
                  <Coffee className="w-10 h-10 text-white" />
                ) : (
                  <Clock className="w-10 h-10 text-white" />
                )}
              </div>
              <h3 className="text-3xl font-bold text-white mb-2">
                {showBreakConfirmation === 'salida' ? '🍽️ Lunch Break' : '✅ Return from Lunch'}
              </h3>
              <p className="text-white/90 text-lg font-medium">
                {showBreakConfirmation === 'salida' 
                  ? `${user?.name}, ¿deseas registrar tu salida a almuerzo?` 
                  : `${user?.name}, ¿deseas registrar tu regreso de almuerzo?`}
              </p>
            </div>
            
            {/* Body */}
            <div className="p-8 space-y-4">
              <div className={`rounded-2xl p-5 text-center ${
                showBreakConfirmation === 'salida' 
                  ? 'bg-orange-50 border-2 border-orange-200' 
                  : 'bg-blue-50 border-2 border-blue-200'
              }`}>
                <p className={`text-lg font-semibold mb-2 ${
                  showBreakConfirmation === 'salida' ? 'text-orange-900' : 'text-blue-900'
                }`}>
                  {showBreakConfirmation === 'salida' 
                    ? '⏸️ Se pausará el contador' 
                    : '▶️ Se reanudará el contador'}
                </p>
                <p className={`text-sm ${
                  showBreakConfirmation === 'salida' ? 'text-orange-700' : 'text-blue-700'
                }`}>
                  {showBreakConfirmation === 'salida' 
                    ? 'Su tiempo de almuerzo comenzará a contarse' 
                    : 'Volverá a contar su tiempo de trabajo'}
                </p>
              </div>
              
              {/* Botones */}
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowBreakConfirmation(null)}
                  className="flex-1 px-6 py-4 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-lg transition-all shadow-sm hover:shadow-md"
                >
                  ❌ Cancelar
                </button>
                <button
                  onClick={() => {
                    if (showBreakConfirmation === 'salida') {
                      handleStartBreak('lunch');
                    } else {
                      handleEndBreak();
                    }
                  }}
                  className={`flex-1 px-6 py-4 text-white rounded-xl font-bold text-lg transition-all shadow-md hover:shadow-xl ${
                    showBreakConfirmation === 'salida'
                      ? 'bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-700 hover:to-red-700'
                      : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700'
                  }`}
                >
                  ✓ Confirmar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      
      <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-10" style={{ paddingTop: (!isOnline || !serverAvailable || showRestoredMessage) ? '5rem' : '2.5rem' }}>
        <div className="flex justify-between items-start mb-10">
          <div className="space-y-3">
            {settings.logo_url ? (
              <div className="w-28 h-28 rounded-full bg-gradient-to-br from-white via-blue-50 to-indigo-50 border-4 border-white shadow-2xl flex items-center justify-center overflow-hidden hover:scale-105 transition-transform duration-300">
                <img 
                  src={settings.logo_url} 
                  alt={`${settings.company_name} Logo`}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-28 h-28 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shadow-2xl border-4 border-white">
                <span className="text-3xl font-bold text-white">{settings.company_name.charAt(0)}</span>
              </div>
            )}
            <div className="flex items-center gap-2 pl-2">
              <span className="text-[11px] text-gray-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></span>
                Actualizado: {lastUpdate.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {/* Grupo de Jornada Laboral */}
            {user && (
              <div className="flex items-center gap-3 bg-gradient-to-r from-slate-50 to-gray-50 border border-gray-200 rounded-2xl px-4 py-3 shadow-sm">
                {/* Diseño Horizontal Integrado: Jornada + Reloj + Fecha */}
                <div className={`relative px-4 py-2.5 rounded-xl shadow-md border transition-all duration-500 ${
                  isDayShift 
                    ? 'bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 border-amber-200' 
                    : 'bg-gradient-to-r from-indigo-900 via-blue-950 to-purple-900 border-indigo-500'
                }`}>
                  <div className="flex items-center gap-4">
                    {/* Icono Sol/Luna a la izquierda */}
                    {isDayShift ? (
                      <div className="relative">
                        <Sun className="w-6 h-6 text-amber-500 animate-pulse drop-shadow-[0_0_6px_rgba(245,158,11,0.5)]" />
                        <div className="absolute inset-0 w-6 h-6">
                          <Sun className="w-6 h-6 text-yellow-400 opacity-30 animate-ping" />
                        </div>
                      </div>
                    ) : (
                      <div className="relative">
                        <Moon className="w-6 h-6 text-blue-300 animate-pulse drop-shadow-[0_0_6px_rgba(147,197,253,0.5)]" />
                        <div className="absolute inset-0 w-6 h-6">
                          <Moon className="w-6 h-6 text-purple-300 opacity-30 animate-ping" />
                        </div>
                      </div>
                    )}
                    
                    {/* Reloj al centro con fecha abajo */}
                    <div className="flex flex-col items-center">
                      <div className="flex items-baseline gap-1.5">
                        <span className={`text-xl font-bold tracking-tight transition-colors duration-500 ${
                          isDayShift ? 'text-gray-900' : 'text-white'
                        }`}>
                          {currentDateTime.toLocaleTimeString('es-CO', { 
                            hour: '2-digit', 
                            minute: '2-digit', 
                            second: '2-digit',
                            hour12: true 
                          }).replace(/\s[AP]\.?\s?M\.?/i, '')}
                        </span>
                        <span className={`text-xs font-semibold transition-colors duration-500 ${
                          isDayShift ? 'text-amber-600' : 'text-blue-300'
                        }`}>
                          {currentDateTime.getHours() >= 12 ? 'PM' : 'AM'}
                        </span>
                      </div>
                      <span className={`text-[10px] mt-0.5 font-medium uppercase tracking-wide transition-colors duration-500 ${
                        isDayShift ? 'text-amber-600' : 'text-blue-200'
                      }`}>
                        {currentDateTime.toLocaleDateString('es-CO', { 
                          day: 'numeric', 
                          month: 'short' 
                        })}
                      </span>
                    </div>
                    
                    {/* Texto "Jornada Diurna/Nocturna" a la derecha */}
                    <div className="flex flex-col items-end leading-tight">
                      <span className={`text-[10px] font-semibold uppercase tracking-wide transition-colors duration-500 ${
                        isDayShift ? 'text-amber-600' : 'text-blue-200'
                      }`}>
                        Jornada
                      </span>
                      <span className={`text-sm font-bold transition-colors duration-500 ${
                        isDayShift ? 'text-amber-900' : 'text-white'
                      }`}>
                        {isDayShift ? 'Diurna' : 'Nocturna'}
                      </span>
                    </div>
                  </div>
                </div>
                
                {/* Botones según estado de máquina de estados */}
                {jornadaStatus === 'IDLE' && (
                  <button
                    onClick={handleStartJornada}
                    disabled={isStartingJornada}
                    className="flex items-center gap-2.5 bg-gradient-to-r from-green-500 to-green-600 text-white px-5 py-3 rounded-xl shadow-sm hover:shadow-md hover:from-green-600 hover:to-green-700 transition-all font-semibold text-base disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isStartingJornada ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Clock className="w-5 h-5" />
                    )}
                    <span>{isStartingJornada ? 'Iniciando...' : 'Iniciar Jornada'}</span>
                  </button>
                )}
                
                {jornadaStatus === 'OPEN' && (
                  <>
                    {/* Salida Almuerzo */}
                    <div className="relative group">
                      <button
                        onClick={() => setShowBreakConfirmation('salida')}
                        disabled={isProcessingBreak || breakUsedInCurrentSession}
                        className="btn-almuerzo flex items-center gap-2.5 bg-gradient-to-r from-orange-500 to-orange-600 text-white px-5 py-3 rounded-xl shadow-sm hover:shadow-md transition-all font-semibold text-base disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Salir a almuerzo"
                      >
                        {isProcessingBreak ? (
                          <Loader2 className="w-5 h-5 animate-spin" />
                        ) : (
                          <Coffee className="w-5 h-5" />
                        )}
                        <span>{isProcessingBreak ? 'Processing...' : 'Lunch Break'}</span>
                      </button>
                      {breakUsedInCurrentSession && (
                        <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-2 bg-orange-600 text-white text-sm rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                          🧃 Break completado ✓ - No disponible hasta mañana - SIGUE PARTICIPANDO
                          <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1 border-4 border-transparent border-t-orange-600"></div>
                        </div>
                      )}
                    </div>
                    
                    {/* Tiempo trabajado - Hexágono Tech */}
                    <div className="relative inline-block w-28 h-28">
                      {/* Resplandor tech exterior */}
                      <div className="absolute -inset-2 opacity-60 blur-xl animate-hex-glow" style={{
                        clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)'
                      }}></div>
                      
                      {/* Hexágono exterior con borde brillante */}
                      <div className="absolute inset-0 animate-hex-border-pulse" style={{
                        clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)',
                        background: 'linear-gradient(135deg, #3b82f6, #06b6d4, #8b5cf6)',
                        boxShadow: '0 0 25px rgba(59, 130, 246, 0.6), inset 0 0 15px rgba(6, 182, 212, 0.3)'
                      }}></div>
                      
                      {/* Hexágono interior con contenido */}
                      <div className="absolute inset-1 bg-gradient-to-br from-slate-950 via-blue-950 to-slate-950 flex flex-col items-center justify-center hover:scale-105 transition-all duration-300" style={{
                        clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)'
                      }}>
                        <Clock className="w-6 h-6 text-blue-400 mb-1 drop-shadow-[0_0_12px_rgba(59,130,246,0.9)]" />
                        <span className="text-[10px] font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-cyan-400 uppercase tracking-widest drop-shadow-[0_0_8px_rgba(59,130,246,0.6)]">Activo</span>
                        <span className="text-lg font-bold font-mono text-white drop-shadow-[0_0_10px_rgba(96,165,250,0.8)]">{formatTime(elapsedTime)}</span>
                      </div>
                    </div>
                    
                    {/* Finalizar Jornada - SIEMPRE visible cuando hay jornada activa */}
                    <button
                      onClick={() => setShowFinishConfirmation(true)}
                      disabled={isClosingJornada}
                      className="flex items-center gap-2.5 bg-gradient-to-r from-red-600 to-red-700 text-white px-5 py-3 rounded-xl shadow-sm hover:shadow-md transition-all font-semibold text-base disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Finalizar jornada laboral"
                    >
                      {isClosingJornada && <Loader2 className="w-5 h-5 animate-spin" />}
                      <span>{isClosingJornada ? 'Finalizando...' : 'Finalizar Jornada'}</span>
                    </button>
                  </>
                )}
                
                {jornadaStatus === 'ON_BREAK' && (
                  <>
                    {/* Entrada Almuerzo (regresar del break) */}
                    <div className="relative group">
                      <button
                        onClick={() => setShowBreakConfirmation('entrada')}
                        disabled={isProcessingBreak || breakUsedInCurrentSession}
                        className="btn-fin-descanso flex items-center gap-2.5 bg-gradient-to-r from-blue-500 to-blue-600 text-white px-5 py-3 rounded-xl shadow-sm hover:shadow-md transition-all font-semibold text-base disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Regresar de almuerzo"
                      >
                        {isProcessingBreak ? (
                          <Loader2 className="w-5 h-5 animate-spin" />
                        ) : (
                          <Clock className="w-5 h-5" />
                        )}
                        <span>{isProcessingBreak ? 'Processing...' : 'Return from Lunch'}</span>
                      </button>
                      {breakUsedInCurrentSession && (
                        <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-2 bg-blue-600 text-white text-sm rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                          🧃 Break completado ✓ - No disponible hasta mañana - SIGUE PARTICIPANDO
                          <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1 border-4 border-transparent border-t-blue-600"></div>
                        </div>
                      )}
                    </div>
                    
                    {/* Tiempo trabajado + tiempo en break */}
                    <div className="flex items-center gap-2.5 bg-gradient-to-r from-orange-50 to-amber-50 border border-orange-200 text-orange-700 px-4 py-3 rounded-xl">
                      <Coffee className="w-5 h-5 text-orange-500 animate-pulse" />
                      <div className="flex flex-col leading-tight">
                        <span className="text-xs font-medium text-orange-600">En Almuerzo</span>
                        <span className="text-base font-bold font-mono">{formatTime(breakTime)}</span>
                        <span className="text-xs text-green-600 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatTime(elapsedTime)} trabajado
                        </span>
                      </div>
                    </div>
                    
                    {/* Finalizar Jornada - deshabilitado cuando está en break */}
                    <div className="relative group">
                      <button
                        onClick={() => setShowFinishConfirmation(true)}
                        disabled={isClosingJornada || jornadaStatus === 'ON_BREAK'}
                        className="flex items-center gap-2.5 bg-gradient-to-r from-red-600 to-red-700 text-white px-5 py-3 rounded-xl shadow-sm hover:shadow-md transition-all font-semibold text-base disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Finalizar jornada laboral"
                      >
                        {isClosingJornada && <Loader2 className="w-5 h-5 animate-spin" />}
                        <span>{isClosingJornada ? 'Finalizando...' : 'Finalizar Jornada'}</span>
                      </button>
                      {jornadaStatus === 'ON_BREAK' && (
                        <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-2 bg-amber-600 text-white text-sm rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                          ⚠️ Primero cierra tu hora de almuerzo
                          <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1 border-4 border-transparent border-t-amber-600"></div>
                        </div>
                      )}
                    </div>
                  </>
                )}
                
                {/* Usuario */}
                <span className="text-base font-bold text-gray-800">
                  {user?.name}
                </span>
              </div>
            )}
            
            {/* Nueva Orden - separado */}
            <div className="relative group">
              <Link
                to={jornadaStatus === 'IDLE' || jornadaStatus === 'ON_BREAK' ? '#' : "/orden/nueva?new=true"}
                onClick={(e) => {
                  if (jornadaStatus === 'IDLE' || jornadaStatus === 'ON_BREAK') {
                    e.preventDefault();
                  }
                }}
                className={`btn-nueva-orden flex items-center space-x-2 text-white px-6 py-3 rounded-xl shadow-lg font-semibold transition-all ${
                  jornadaStatus === 'IDLE' || jornadaStatus === 'ON_BREAK' 
                    ? 'opacity-40 cursor-not-allowed' 
                    : ''
                }`}
              >
                <span className="sparkle"></span>
                <span className="sparkle"></span>
                <span className="sparkle"></span>
                <Plus className="w-5 h-5" />
                <span>Nueva Orden</span>
              </Link>
              {jornadaStatus === 'IDLE' && (
                <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-2 bg-gray-900 text-white text-sm rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                  Debes iniciar sesión primero
                  <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1 border-4 border-transparent border-t-gray-900"></div>
                </div>
              )}
              {jornadaStatus === 'ON_BREAK' && (
                <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-2 bg-gray-900 text-white text-sm rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                  Debes cerrar tu hora de almuerzo primero
                  <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1 border-4 border-transparent border-t-gray-900"></div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mb-8 space-y-4">
          {/* Tabs simplificados */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
            <div className="grid grid-cols-2 gap-3 mb-5">
              <button
                onClick={() => {
                  setActiveTab('recientes');
                  // Cargar sin límite para mostrar las 10 más recientes
                  loadOrders();
                }}
                className={`px-5 py-3 rounded-xl font-semibold transition-all ${
                  activeTab === 'recientes'
                    ? 'bg-gradient-to-r from-blue-600 to-blue-700 text-white shadow-md'
                    : 'bg-gray-50 text-gray-700 hover:bg-gray-100 border border-gray-200'
                }`}
              >
                Recientes (10)
              </button>
              <button
                onClick={() => {
                  setActiveTab('ordenes');
                  setCurrentPage(1);
                  // Cargar TODAS las órdenes habilitadas
                  loadOrdersForOrdenes();
                }}
                className={`px-5 py-3 rounded-xl font-semibold transition-all ${
                  activeTab === 'ordenes'
                    ? 'bg-gradient-to-r from-purple-600 to-purple-700 text-white shadow-md'
                    : 'bg-gray-50 text-gray-700 hover:bg-gray-100 border border-gray-200'
                }`}
              >
                ORDENES
              </button>
            </div>

            {/* Mostrar mensaje informativo para ORDENES */}
            {activeTab === 'ordenes' && (
              <div className="text-xs text-purple-700 bg-purple-50 px-4 py-2 rounded-lg border border-purple-200 text-center font-semibold">
                ✓ Mostrando TODAS las órdenes habilitadas - 100 por página
              </div>
            )}
          </div>
          
          {/* Filtros solo visibles en pestaña ORDENES */}
          {activeTab === 'ordenes' && (
            <div className="flex gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Buscar por cliente o número de orden..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck="false"
                  className="w-full pl-12 pr-4 py-3.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-sm transition-shadow"
                />
              </div>
              <div className="relative w-64">
                <select
                  value={clientFilter}
                  onChange={(e) => setClientFilter(e.target.value)}
                  className="w-full appearance-none pl-4 pr-10 py-3.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-sm cursor-pointer transition-shadow"
                >
                  <option value="">Todos los clientes</option>
                  {uniqueClients.map(client => (
                    <option key={client} value={client}>{client}</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
              </div>
              <div className="relative min-w-64">
                <select
                  value={vendorFilter}
                  onChange={(e) => setVendorFilter(e.target.value)}
                  className="w-full appearance-none pl-4 pr-10 py-3.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-sm cursor-pointer transition-shadow"
                >
                  <option value="">Todos los vendedores</option>
                  {uniqueVendors.map(vendor => (
                    <option key={vendor} value={vendor}>{vendor}</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
              </div>
            </div>
          )}
          

        </div>

        {/* Pagination controls - only show for "ORDENES" tab */}
        {activeTab === 'ordenes' && filteredOrders.length > 0 && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 mb-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <span className="text-sm text-gray-700">
                  Mostrando <span className="font-semibold">{((currentPage - 1) * 100) + 1}</span> - <span className="font-semibold">{Math.min(currentPage * 100, totalServerCount)}</span> de <span className="font-semibold">{totalServerCount}</span> órdenes
                </span>
                <span className="text-xs text-purple-600 font-semibold">(100 por página)</span>
              </div>
              
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setCurrentPage(1)}
                  disabled={currentPage === 1}
                  className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  title="Primera página"
                >
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  title="Página anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                
                <div className="flex items-center space-x-1">
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pageNum;
                    if (totalPages <= 5) {
                      pageNum = i + 1;
                    } else if (currentPage <= 3) {
                      pageNum = i + 1;
                    } else if (currentPage >= totalPages - 2) {
                      pageNum = totalPages - 4 + i;
                    } else {
                      pageNum = currentPage - 2 + i;
                    }
                    
                    return (
                      <button
                        key={pageNum}
                        onClick={() => setCurrentPage(pageNum)}
                        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                          currentPage === pageNum
                            ? 'bg-purple-600 text-white'
                            : 'hover:bg-gray-100 text-gray-700'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>
                
                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  title="Página siguiente"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={currentPage === totalPages}
                  className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  title="Última página"
                >
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {error ? (
          <div className="bg-white rounded-lg shadow-md p-8 text-center">
            <div className="text-red-600 mb-4">
              <p className="text-lg font-semibold mb-2">⚠️ Error al cargar las órdenes</p>
              <p className="text-sm text-gray-600">{error}</p>
            </div>
            <button
              onClick={() => loadOrders()}
              className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
            >
              Reintentar
            </button>
          </div>
        ) : loading ? (
          <div className="text-center py-16">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent mb-4"></div>
            <p className="text-gray-500 text-lg">Cargando órdenes...</p>
          </div>
        ) : (
          <>
            {filteredOrders.length > 0 ? (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[800px]">
                    <thead className="bg-gradient-to-r from-indigo-600 via-blue-600 to-indigo-700 text-white">
                      <tr>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-white/95">
                        Orden
                      </th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-white/95">
                        Cliente
                      </th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-white/95">
                        Vendedor
                      </th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-white/95">
                        Fecha
                      </th>
                      <th className="px-6 py-4 text-center text-sm font-semibold text-white/95">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {paginatedOrders.map((order, index) => (
                      <tr 
                        key={order.id} 
                        className={`transition-all duration-200 ${
                          index % 2 === 0 
                            ? 'bg-white hover:bg-gradient-to-r hover:from-blue-50/50 hover:to-indigo-50/50' 
                            : 'bg-slate-50/60 hover:bg-gradient-to-r hover:from-slate-100 hover:to-blue-50/30'
                        } hover:shadow-sm`}
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="font-semibold text-blue-600">
                            {order.order_number}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className="text-gray-900 font-medium">
                            {order.client_name}
                          </span>
                        </td>
                        <td className="px-6 py-4 min-w-[150px]">
                          <span className="text-gray-600">
                            {order.vendor_name}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="text-gray-600 text-sm">
                            {order.order_date}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-center space-x-2">
                            {ordersWithChangedClient.has(order.id) ? (
                              <button
                                onClick={() => handleEdit(order.id)}
                                className="flex items-center justify-center space-x-1 px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors shadow-sm hover:shadow-md animate-pulse"
                                title="⚠️ Cliente modificado - DEBE reemplazar orden en Contabilidad"
                              >
                                <Edit className="w-4 h-4 flex-shrink-0" />
                                <span>IMPRIMIR</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => handleEdit(order.id)}
                                className="flex items-center justify-center space-x-1 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm hover:shadow-md"
                                title="Ver / Editar / Imprimir orden"
                              >
                                <Edit className="w-4 h-4 flex-shrink-0" />
                                <span>Ver / Editar</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            ) : (
              <div className="text-center py-20 bg-white rounded-xl shadow-sm border border-gray-200">
                <p className="text-gray-500 text-lg">
                  {searchTerm ? 'No se encontraron órdenes' : 'No hay órdenes guardadas aún'}
                </p>
                {!searchTerm && (
                  <Link
                    to="/orden/nueva?new=true"
                    className="inline-flex items-center space-x-2 mt-4 text-blue-600 hover:text-blue-700 font-medium"
                  >
                    <Plus className="w-5 h-5" />
                    <span>Crear primera orden</span>
                  </Link>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
