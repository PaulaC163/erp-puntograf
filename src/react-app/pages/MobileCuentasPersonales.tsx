import { useState, useEffect } from 'react';
import { 
  ArrowLeft, Plus, Edit2, Trash2, Save, User, Lock, LogOut,
  CreditCard, Home, Landmark, Zap, MoreHorizontal, Calendar, CheckCircle, Clock, AlertTriangle,
  Activity, FileText, Wallet, RefreshCw, Coffee, Users, Timer, Download, EyeOff, Eye, ChevronDown
} from 'lucide-react';
import { getColombianHolidays, Holiday } from '@/shared/holidays';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface CuentaPersonal {
  id: number;
  categoria: string;
  nombre: string;
  valor_total: number;
  tipo_pago: string;
  numero_cuotas: number | null;
  cuota_actual: number | null;
  estado: string;
  fecha_vencimiento: string | null;
  fecha_pago: string | null;
  es_recurrente: boolean;
  dia_pago_recurrente: number | null;
  observaciones: string | null;
}

interface MobileUser {
  id: number;
  username: string;
  module_access: string;
}

interface TimeEntry {
  id: number;
  user_id: number;
  user_name: string;
  clock_in_at: string;
  clock_out_at: string | null;
  entry_date: string;
  total_hours?: number;
  day_hours?: number;
  night_hours?: number;
  breaks: { break_start_at: string; break_end_at: string | null }[];
}

interface EstadoCuenta {
  id: number;
  numero_orden: string;
  cliente_nombre: string;
  total: number;
  abono: number;
  saldo: number;
  estado: string;
  fecha_orden: string;
}

const categorias = [
  { value: 'Tarjeta', icon: CreditCard, color: 'from-blue-500 to-indigo-600' },
  { value: 'Arriendo', icon: Home, color: 'from-green-500 to-emerald-600' },
  { value: 'Crédito', icon: Landmark, color: 'from-purple-500 to-violet-600' },
  { value: 'Servicios', icon: Zap, color: 'from-orange-500 to-amber-600' },
  { value: 'Otros', icon: MoreHorizontal, color: 'from-gray-500 to-slate-600' }
];

const tiposPago = ['Repetitivo', 'Un solo pago', 'A cuotas'];
const estados = ['Pendiente', 'Por Vencer', 'Pagado'];

type Module = 'menu' | 'cuentas' | 'jornada' | 'estados';

export default function MobileCuentasPersonales() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [user, setUser] = useState<MobileUser | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loading, setLoading] = useState(false);

  // Set mobile-specific meta tags and manifest
  useEffect(() => {
    // Update page title
    document.title = 'Puntograf Móvil';
    
    // Force reload from server, not cache
    if (navigator.onLine && window.location.search.includes('source=pwa')) {
      window.location.replace('/movil');
    }
    
    // Update or add manifest link
    let manifestLink = document.querySelector('link[rel="manifest"]') as HTMLLinkElement;
    if (!manifestLink) {
      manifestLink = document.createElement('link');
      manifestLink.rel = 'manifest';
      document.head.appendChild(manifestLink);
    }
    manifestLink.href = '/manifest-mobile.json';
    
    // Update theme color
    let themeColor = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement;
    if (!themeColor) {
      themeColor = document.createElement('meta');
      themeColor.name = 'theme-color';
      document.head.appendChild(themeColor);
    }
    themeColor.content = '#2563eb';
    
    // Update Apple mobile web app title
    let appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]') as HTMLMetaElement;
    if (!appleTitle) {
      appleTitle = document.createElement('meta');
      appleTitle.name = 'apple-mobile-web-app-title';
      document.head.appendChild(appleTitle);
    }
    appleTitle.content = 'Puntograf';
    
    return () => {
      // Reset to main app manifest when leaving
      const mainManifest = document.querySelector('link[rel="manifest"]') as HTMLLinkElement;
      if (mainManifest) {
        mainManifest.href = '/manifest.json';
      }
      document.title = 'PUNTOGRAF - Órdenes de Pedido';
    };
  }, []);
  
  // Navigation
  const [currentModule, setCurrentModule] = useState<Module>('menu');
  
  // Jornada date filters
  const [jornadaStartDate, setJornadaStartDate] = useState('');
  const [jornadaEndDate, setJornadaEndDate] = useState('');
  
  // Cuentas Personales
  const [cuentas, setCuentas] = useState<CuentaPersonal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingCuenta, setEditingCuenta] = useState<CuentaPersonal | null>(null);
  const [filterEstado, setFilterEstado] = useState<string>('todos');
  
  const [formData, setFormData] = useState({
    categoria: 'Tarjeta',
    nombre: '',
    valor_total: '',
    tipo_pago: 'Un solo pago',
    numero_cuotas: '',
    estado: 'Pendiente',
    dia_pago_recurrente: '',
    fecha_vencimiento: '',
    observaciones: ''
  });

  // Monitoreo Jornada
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [loadingJornada, setLoadingJornada] = useState(false);
  const [showOvertimeStats, setShowOvertimeStats] = useState(false);
  
  // Overtime stats interface (per user)
  interface UserOvertimeStats {
    userId: number;
    userName: string;
    totalWorkedHours: number;
    totalScheduledHours: number;
    extraDayHours: number;
    extraNightHours: number;
    dominicalHours: number;
    totalExtraHours: number;
    entriesCount: number;
  }
  
  interface OvertimeStats {
    totalWorkedHours: number;
    totalScheduledHours: number;
    extraDayHours: number;
    extraNightHours: number;
    dominicalHours: number;
    totalExtraHours: number;
    entriesWithOvertime: number;
    byUser: UserOvertimeStats[];
  }
  
  const [overtimeStats, setOvertimeStats] = useState<OvertimeStats>({
    totalWorkedHours: 0,
    totalScheduledHours: 0,
    extraDayHours: 0,
    extraNightHours: 0,
    dominicalHours: 0,
    totalExtraHours: 0,
    entriesWithOvertime: 0,
    byUser: []
  });

  // Estados de Cuenta
  const [estadosCuenta, setEstadosCuenta] = useState<EstadoCuenta[]>([]);
  const [loadingEstados, setLoadingEstados] = useState(false);
  const [estadoFilter, setEstadoFilter] = useState<string>('todos');

  // PWA Install
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  // Hidden entries (visual only, stored in localStorage)
  const [hiddenJornadas, setHiddenJornadas] = useState<number[]>([]);
  const [hiddenEstados, setHiddenEstados] = useState<number[]>([]);
  const [showHiddenJornadas, setShowHiddenJornadas] = useState(false);
  const [showHiddenEstados, setShowHiddenEstados] = useState(false);

  // Check for saved session and credentials
  useEffect(() => {
    const savedUser = localStorage.getItem('mobileUser');
    if (savedUser) {
      const parsed = JSON.parse(savedUser);
      setUser(parsed);
      setIsLoggedIn(true);
    }

    // Load remembered credentials
    const savedUsername = localStorage.getItem('rememberedUsername');
    const savedPassword = localStorage.getItem('rememberedPassword');
    if (savedUsername && savedPassword) {
      setUsername(savedUsername);
      setPassword(savedPassword);
      setRememberMe(true);
    }

    // Load hidden items from localStorage
    const savedHiddenJornadas = localStorage.getItem('hiddenJornadas');
    const savedHiddenEstados = localStorage.getItem('hiddenEstados');
    if (savedHiddenJornadas) setHiddenJornadas(JSON.parse(savedHiddenJornadas));
    if (savedHiddenEstados) setHiddenEstados(JSON.parse(savedHiddenEstados));

    // Check if already installed
    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
    }

    // Listen for install prompt
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  // Load data when module changes
  useEffect(() => {
    if (isLoggedIn) {
      if (currentModule === 'cuentas') loadCuentas();
      if (currentModule === 'jornada') {
        // Initialize to today when entering jornada module
        if (!jornadaStartDate && !jornadaEndDate) {
          setJornadaToday();
        }
      }
      if (currentModule === 'estados') loadEstadosCuenta();
    }
  }, [isLoggedIn, currentModule]);
  
  // Load jornada when dates change
  useEffect(() => {
    if (isLoggedIn && currentModule === 'jornada' && jornadaStartDate && jornadaEndDate) {
      loadJornada();
    }
  }, [jornadaStartDate, jornadaEndDate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setLoginError('');
    
    try {
      const response = await fetch('/api/mobile-auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      
      const data = await response.json();
      
      if (response.ok && data.success) {
        setUser(data.user);
        setIsLoggedIn(true);
        localStorage.setItem('mobileUser', JSON.stringify(data.user));
        
        // Save or clear credentials based on remember me
        if (rememberMe) {
          localStorage.setItem('rememberedUsername', username);
          localStorage.setItem('rememberedPassword', password);
        } else {
          localStorage.removeItem('rememberedUsername');
          localStorage.removeItem('rememberedPassword');
        }
      } else {
        setLoginError(data.error || 'Error al iniciar sesión');
      }
    } catch {
      setLoginError('Error de conexión');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setUser(null);
    setCurrentModule('menu');
    localStorage.removeItem('mobileUser');
    
    // Don't clear credentials if remember me is checked
    if (!rememberMe) {
      setUsername('');
      setPassword('');
    }
  };

  // Cuentas Personales functions
  const loadCuentas = async () => {
    try {
      const response = await fetch('/api/cuentas-personales');
      if (response.ok) {
        const data = await response.json();
        setCuentas(data);
      }
    } catch (error) {
      console.error('Error loading cuentas:', error);
    }
  };

  const resetForm = () => {
    setFormData({
      categoria: 'Tarjeta',
      nombre: '',
      valor_total: '',
      tipo_pago: 'Un solo pago',
      numero_cuotas: '',
      estado: 'Pendiente',
      dia_pago_recurrente: '',
      fecha_vencimiento: '',
      observaciones: ''
    });
    setEditingCuenta(null);
  };

  // Calculate next payment date for recurring payments
  const calcularProximaFecha = (diaPago: number): string => {
    const hoy = new Date();
    const mesActual = hoy.getMonth();
    const anioActual = hoy.getFullYear();
    const diaActual = hoy.getDate();
    
    let proximaFecha: Date;
    
    if (diaPago > diaActual) {
      // Still this month
      proximaFecha = new Date(anioActual, mesActual, diaPago);
    } else {
      // Next month
      proximaFecha = new Date(anioActual, mesActual + 1, diaPago);
    }
    
    return proximaFecha.toISOString().split('T')[0];
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const esRecurrente = formData.tipo_pago === 'Repetitivo';
    const diaPago = esRecurrente ? parseInt(formData.dia_pago_recurrente) : null;
    
    const payload = {
      categoria: formData.categoria,
      nombre: formData.nombre,
      valor_total: parseFloat(formData.valor_total),
      tipo_pago: formData.tipo_pago,
      numero_cuotas: formData.tipo_pago === 'A cuotas' ? parseInt(formData.numero_cuotas) : null,
      estado: formData.estado,
      fecha_vencimiento: esRecurrente && diaPago ? calcularProximaFecha(diaPago) : (formData.fecha_vencimiento || null),
      fecha_pago: formData.estado === 'Pagado' ? new Date().toISOString().split('T')[0] : null,
      es_recurrente: esRecurrente,
      dia_pago_recurrente: diaPago,
      frecuencia_dias: esRecurrente ? 30 : null,
      observaciones: formData.observaciones || null
    };

    try {
      const url = editingCuenta ? `/api/cuentas-personales/${editingCuenta.id}` : '/api/cuentas-personales';
      const method = editingCuenta ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        loadCuentas();
        setShowForm(false);
        resetForm();
      }
    } catch (error) {
      console.error('Error saving cuenta:', error);
    }
  };

  const handleEdit = (cuenta: CuentaPersonal) => {
    setEditingCuenta(cuenta);
    setFormData({
      categoria: cuenta.categoria,
      nombre: cuenta.nombre,
      valor_total: cuenta.valor_total.toString(),
      tipo_pago: cuenta.tipo_pago,
      numero_cuotas: cuenta.numero_cuotas?.toString() || '',
      estado: cuenta.estado,
      dia_pago_recurrente: cuenta.dia_pago_recurrente?.toString() || '',
      fecha_vencimiento: cuenta.fecha_vencimiento || '',
      observaciones: cuenta.observaciones || ''
    });
    setShowForm(true);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Eliminar esta cuenta?')) return;
    
    try {
      await fetch(`/api/cuentas-personales/${id}`, { method: 'DELETE' });
      loadCuentas();
    } catch (error) {
      console.error('Error deleting cuenta:', error);
    }
  };

  // Helper para obtener fecha actual de Colombia
  const getColombiaDate = (): { year: number; month: number; day: number } => {
    const now = new Date();
    const colombiaFormatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    
    const parts = colombiaFormatter.formatToParts(now);
    const getPart = (type: string) => parts.find(p => p.type === type)?.value || '01';
    
    return {
      year: parseInt(getPart('year')),
      month: parseInt(getPart('month')) - 1,
      day: parseInt(getPart('day'))
    };
  };

  const formatDateForInput = (year: number, month: number, day: number): string => {
    const yyyy = year.toString();
    const mm = (month + 1).toString().padStart(2, '0');
    const dd = day.toString().padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const setJornadaToday = () => {
    const { year, month, day } = getColombiaDate();
    const today = formatDateForInput(year, month, day);
    setJornadaStartDate(today);
    setJornadaEndDate(today);
  };

  const setJornadaCurrentWeek = () => {
    const { year, month, day } = getColombiaDate();
    const today = new Date(year, month, day);
    const dayOfWeek = today.getDay();
    const monday = new Date(today);
    monday.setDate(day - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    
    setJornadaStartDate(formatDateForInput(monday.getFullYear(), monday.getMonth(), monday.getDate()));
    setJornadaEndDate(formatDateForInput(sunday.getFullYear(), sunday.getMonth(), sunday.getDate()));
  };

  const setJornadaPreviousWeek = () => {
    const { year, month, day } = getColombiaDate();
    const today = new Date(year, month, day);
    const dayOfWeek = today.getDay();
    const monday = new Date(today);
    monday.setDate(day - (dayOfWeek === 0 ? 6 : dayOfWeek - 1) - 7);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    
    setJornadaStartDate(formatDateForInput(monday.getFullYear(), monday.getMonth(), monday.getDate()));
    setJornadaEndDate(formatDateForInput(sunday.getFullYear(), sunday.getMonth(), sunday.getDate()));
  };

  const setJornadaCurrentFortnight = () => {
    const { year, month, day } = getColombiaDate();
    
    if (day <= 15) {
      setJornadaStartDate(formatDateForInput(year, month, 1));
      setJornadaEndDate(formatDateForInput(year, month, 15));
    } else {
      const lastDay = new Date(year, month + 1, 0).getDate();
      setJornadaStartDate(formatDateForInput(year, month, 16));
      setJornadaEndDate(formatDateForInput(year, month, lastDay));
    }
  };

  const setJornadaPreviousFortnight = () => {
    const { year: currentYear, month: currentMonth, day } = getColombiaDate();
    let year = currentYear;
    let month = currentMonth;
    
    if (day <= 15) {
      month = month - 1;
      if (month < 0) {
        month = 11;
        year = year - 1;
      }
      const lastDay = new Date(year, month + 1, 0).getDate();
      setJornadaStartDate(formatDateForInput(year, month, 16));
      setJornadaEndDate(formatDateForInput(year, month, lastDay));
    } else {
      setJornadaStartDate(formatDateForInput(year, month, 1));
      setJornadaEndDate(formatDateForInput(year, month, 15));
    }
  };

  // Scheduled hours per day (default values, same as desktop)
  const defaultScheduledHours: Record<string, number> = {
    'Lunes': 8, 'Martes': 8, 'Miércoles': 8, 'Jueves': 8, 'Viernes': 8, 'Sábado': 4, 'Domingo': 0
  };

  const getDayOfWeekName = (dateStr: string): string => {
    const date = new Date(dateStr + 'T12:00:00');
    const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    return days[date.getDay()];
  };

  // Check if a date is a Colombian holiday
  const isHolidayDate = (dateStr: string, holidays: Holiday[]): Holiday | undefined => {
    const [year, month, day] = dateStr.split('-').map(Number);
    const checkDate = new Date(year, month - 1, day);
    checkDate.setHours(0, 0, 0, 0);
    
    return holidays.find(h => {
      const hDate = new Date(h.date);
      hDate.setHours(0, 0, 0, 0);
      return hDate.getTime() === checkDate.getTime();
    });
  };

  // FUNCIÓN CENTRALIZADA: Calcular horas extras por tipo (EXACTA del escritorio)
  const calculateExtraHoursByType = (
    extraHours: number,
    dayHours: number,
    nightHours: number,
    scheduledHours: number
  ): { extraDayHours: number; extraNightHours: number } => {
    let extraDayHours = 0;
    let extraNightHours = 0;
    
    if (extraHours > 0) {
      if (nightHours > 0) {
        // Hay horas nocturnas trabajadas
        const remainingDayHours = Math.max(0, dayHours - scheduledHours);
        
        if (remainingDayHours > 0) {
          // Horas diurnas después de las programadas = extras diurnas
          extraDayHours = remainingDayHours;
          // Todas las nocturnas son extras
          extraNightHours = nightHours;
        } else {
          // Las programadas cubrieron las diurnas, las extras vienen de nocturnas
          extraNightHours = Math.min(nightHours, extraHours);
          extraDayHours = extraHours - extraNightHours;
        }
      } else {
        // No hay nocturnas, todas las extras son diurnas
        extraDayHours = extraHours;
      }
    }
    
    return { extraDayHours, extraNightHours };
  };

  // Calculate overtime stats from loaded entries (SINCRONIZADO con escritorio)
  const calculateOvertimeStats = (entries: TimeEntry[]) => {
    let totalWorkedHours = 0;
    let totalScheduledHours = 0;
    let extraDayHours = 0;
    let extraNightHours = 0;
    let dominicalHours = 0;
    let entriesWithOvertime = 0;
    
    // Get holidays for relevant years
    const years = new Set<number>();
    entries.forEach(e => {
      if (e.entry_date) {
        const year = parseInt(e.entry_date.split('-')[0]);
        years.add(year);
        years.add(year - 1);
        years.add(year + 1);
      }
    });
    const holidays: Holiday[] = [];
    years.forEach(y => holidays.push(...getColombianHolidays(y)));
    
    // Group by user
    const userStats: Record<number, UserOvertimeStats> = {};

    entries.forEach(entry => {
      if (entry.clock_out_at) {
        const dayName = getDayOfWeekName(entry.entry_date);
        const scheduledForDay = defaultScheduledHours[dayName] || 0;
        const workedHours = entry.total_hours || 0;
        const dayHrs = entry.day_hours || 0;
        const nightHrs = entry.night_hours || 0;
        
        // Check if Sunday or holiday (same as desktop)
        const isSunday = dayName === 'Domingo';
        const holidayInfo = isHolidayDate(entry.entry_date, holidays);
        const isDominical = isSunday || !!holidayInfo;
        
        totalWorkedHours += workedHours;
        totalScheduledHours += scheduledForDay;
        
        // Initialize user stats if not exists
        if (!userStats[entry.user_id]) {
          userStats[entry.user_id] = {
            userId: entry.user_id,
            userName: entry.user_name,
            totalWorkedHours: 0,
            totalScheduledHours: 0,
            extraDayHours: 0,
            extraNightHours: 0,
            dominicalHours: 0,
            totalExtraHours: 0,
            entriesCount: 0
          };
        }
        
        userStats[entry.user_id].totalWorkedHours += workedHours;
        userStats[entry.user_id].totalScheduledHours += scheduledForDay;
        userStats[entry.user_id].entriesCount++;
        
        // Si es domingo o festivo, todas las horas son dominicales (no extras normales)
        if (isDominical) {
          dominicalHours += workedHours;
          userStats[entry.user_id].dominicalHours += workedHours;
          // Dominical hours count towards total extra value
          userStats[entry.user_id].totalExtraHours += workedHours;
          if (workedHours > 0) entriesWithOvertime++;
        } else {
          // Calculate extra hours (if worked more than scheduled)
          const extraHrs = Math.max(0, workedHours - scheduledForDay);
          if (extraHrs > 0) {
            entriesWithOvertime++;
            
            // USAR FUNCIÓN CENTRALIZADA (exacta del escritorio)
            const { extraDayHours: userExtraDay, extraNightHours: userExtraNight } = 
              calculateExtraHoursByType(extraHrs, dayHrs, nightHrs, scheduledForDay);
            
            extraDayHours += userExtraDay;
            extraNightHours += userExtraNight;
            
            userStats[entry.user_id].extraDayHours += userExtraDay;
            userStats[entry.user_id].extraNightHours += userExtraNight;
            userStats[entry.user_id].totalExtraHours += userExtraDay + userExtraNight;
          }
        }
      }
    });

    // Convert to array and sort by total extra hours (descending)
    const byUser = Object.values(userStats)
      .filter(u => u.totalExtraHours > 0 || u.dominicalHours > 0)
      .sort((a, b) => b.totalExtraHours - a.totalExtraHours);

    setOvertimeStats({
      totalWorkedHours,
      totalScheduledHours,
      extraDayHours,
      extraNightHours,
      dominicalHours,
      totalExtraHours: extraDayHours + extraNightHours + dominicalHours,
      entriesWithOvertime,
      byUser
    });
  };

  // Monitoreo Jornada functions
  const loadJornada = async () => {
    setLoadingJornada(true);
    try {
      let url = '/api/time-entries/today';
      
      // Si hay fechas seleccionadas, usar el endpoint con filtros
      if (jornadaStartDate && jornadaEndDate) {
        url = `/api/time-entries?start=${jornadaStartDate}&end=${jornadaEndDate}`;
      }
      
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        setTimeEntries(data);
        calculateOvertimeStats(data);
      }
    } catch (error) {
      console.error('Error loading jornada:', error);
    } finally {
      setLoadingJornada(false);
    }
  };

  const getJornadaStatus = (entry: TimeEntry) => {
    if (entry.clock_out_at) return { label: 'Cerrada', color: 'bg-purple-500' };
    
    const activeBreak = entry.breaks?.find(b => b.break_start_at && !b.break_end_at);
    if (activeBreak) return { label: 'En Almuerzo', color: 'bg-orange-500' };
    
    const completedBreak = entry.breaks?.find(b => b.break_start_at && b.break_end_at);
    if (completedBreak) return { label: 'TRABAJANDO', color: 'bg-green-500' };
    
    return { label: 'Trabajando', color: 'bg-cyan-500' };
  };

  const getLunchDuration = (entry: TimeEntry) => {
    const activeBreak = entry.breaks?.find(b => b.break_start_at && !b.break_end_at);
    if (activeBreak) {
      const start = new Date(activeBreak.break_start_at);
      const now = new Date();
      const mins = Math.floor((now.getTime() - start.getTime()) / 60000);
      return `${mins} min`;
    }
    
    const completedBreak = entry.breaks?.find(b => b.break_start_at && b.break_end_at);
    if (completedBreak) {
      const start = new Date(completedBreak.break_start_at);
      const end = new Date(completedBreak.break_end_at!);
      const mins = Math.floor((end.getTime() - start.getTime()) / 60000);
      return `${mins} min`;
    }
    
    return '-';
  };

  // PWA Install
  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
    }
    setDeferredPrompt(null);
  };

  // Hide/Show entries functions
  const hideJornada = (id: number) => {
    const newHidden = [...hiddenJornadas, id];
    setHiddenJornadas(newHidden);
    localStorage.setItem('hiddenJornadas', JSON.stringify(newHidden));
  };

  const showJornada = (id: number) => {
    const newHidden = hiddenJornadas.filter(h => h !== id);
    setHiddenJornadas(newHidden);
    localStorage.setItem('hiddenJornadas', JSON.stringify(newHidden));
  };

  const hideEstado = (id: number) => {
    const newHidden = [...hiddenEstados, id];
    setHiddenEstados(newHidden);
    localStorage.setItem('hiddenEstados', JSON.stringify(newHidden));
  };

  const showEstado = (id: number) => {
    const newHidden = hiddenEstados.filter(h => h !== id);
    setHiddenEstados(newHidden);
    localStorage.setItem('hiddenEstados', JSON.stringify(newHidden));
  };

  const clearHiddenJornadas = () => {
    setHiddenJornadas([]);
    localStorage.removeItem('hiddenJornadas');
  };

  const clearHiddenEstados = () => {
    setHiddenEstados([]);
    localStorage.removeItem('hiddenEstados');
  };

  // Estados de Cuenta functions
  const loadEstadosCuenta = async () => {
    setLoadingEstados(true);
    try {
      const response = await fetch('/api/estado-cuenta');
      if (response.ok) {
        const data = await response.json();
        setEstadosCuenta(data);
      }
    } catch (error) {
      console.error('Error loading estados:', error);
    } finally {
      setLoadingEstados(false);
    }
  };

  const getCategoriaInfo = (cat: string) => {
    return categorias.find(c => c.value === cat) || categorias[4];
  };

  const getEstadoStyle = (estado: string) => {
    switch (estado) {
      case 'Pagado': return 'bg-green-500 text-white';
      case 'Por Vencer': return 'bg-amber-500 text-white';
      default: return 'bg-gray-500 text-white';
    }
  };

  const filteredCuentas = filterEstado === 'todos' 
    ? cuentas 
    : cuentas.filter(c => c.estado === filterEstado);

  const totales = {
    pendiente: cuentas.filter(c => c.estado === 'Pendiente').reduce((s, c) => s + c.valor_total, 0),
    porVencer: cuentas.filter(c => c.estado === 'Por Vencer').reduce((s, c) => s + c.valor_total, 0),
    pagado: cuentas.filter(c => c.estado === 'Pagado').reduce((s, c) => s + c.valor_total, 0)
  };

  // Filter out hidden entries
  const visibleJornadas = showHiddenJornadas 
    ? timeEntries 
    : timeEntries.filter(e => !hiddenJornadas.includes(e.id));
  
  const visibleEstados = showHiddenEstados
    ? (estadoFilter === 'todos' ? estadosCuenta : estadosCuenta.filter(e => e.estado === estadoFilter))
    : (estadoFilter === 'todos' ? estadosCuenta : estadosCuenta.filter(e => e.estado === estadoFilter)).filter(e => !hiddenEstados.includes(e.id));

  const jornadaStats = {
    total: visibleJornadas.length,
    trabajando: visibleJornadas.filter(e => !e.clock_out_at && !e.breaks?.find(b => !b.break_end_at)).length,
    almuerzo: visibleJornadas.filter(e => e.breaks?.find(b => b.break_start_at && !b.break_end_at)).length,
    cerradas: visibleJornadas.filter(e => e.clock_out_at).length,
    ocultas: hiddenJornadas.length
  };

  const estadosStats = {
    total: visibleEstados.length,
    pendientes: visibleEstados.filter(e => e.estado === 'Pendiente').length,
    totalSaldo: visibleEstados.reduce((s, e) => s + e.saldo, 0),
    ocultas: hiddenEstados.length
  };

  // Login Screen
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 flex items-center justify-center p-4">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="w-20 h-20 bg-white/20 backdrop-blur-lg rounded-2xl mx-auto mb-4 flex items-center justify-center">
              <Wallet className="w-10 h-10 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white">Puntograf Móvil</h1>
            <p className="text-blue-200 text-sm mt-1">Edición Móvil</p>
          </div>

          <form onSubmit={handleLogin} className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 border border-white/20">
            <div className="space-y-4">
              <div>
                <label className="text-white/80 text-sm mb-1 block">Usuario</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/50" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full bg-white/10 border border-white/20 rounded-xl pl-11 pr-4 py-3 text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white/40"
                    placeholder="Ingresa tu usuario"
                    required
                  />
                </div>
              </div>
              
              <div>
                <label className="text-white/80 text-sm mb-1 block">Contraseña</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/50" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-white/10 border border-white/20 rounded-xl pl-11 pr-4 py-3 text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white/40"
                    placeholder="Ingresa tu contraseña"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="rememberMe"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-white/20 bg-white/10 text-blue-500 focus:ring-2 focus:ring-white/40"
                />
                <label htmlFor="rememberMe" className="text-white/80 text-sm cursor-pointer select-none">
                  Recordar contraseña
                </label>
              </div>

              {loginError && (
                <div className="bg-red-500/20 border border-red-400/30 rounded-xl p-3 text-red-200 text-sm text-center">
                  {loginError}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-white text-blue-600 font-semibold py-3 rounded-xl hover:bg-blue-50 transition-colors disabled:opacity-50"
              >
                {loading ? 'Ingresando...' : 'Ingresar'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Main Menu
  if (currentModule === 'menu') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-indigo-900">
        {/* Header */}
        <div className="p-6 pb-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-white">Puntograf Móvil</h1>
              <p className="text-blue-300 text-sm">Hola, {user?.username}</p>
            </div>
            <button
              onClick={handleLogout}
              className="p-3 bg-white/10 hover:bg-white/20 rounded-xl transition-colors"
            >
              <LogOut className="w-5 h-5 text-white" />
            </button>
          </div>
        </div>

        {/* Module Cards */}
        <div className="px-4 space-y-4">
          {/* Cuentas Personales */}
          <button
            onClick={() => setCurrentModule('cuentas')}
            className="w-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-2xl p-5 text-left shadow-lg shadow-blue-500/30 active:scale-98 transition-transform"
          >
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-white/20 rounded-xl flex items-center justify-center">
                <CreditCard className="w-7 h-7 text-white" />
              </div>
              <div className="flex-1">
                <h2 className="text-xl font-bold text-white">Cuentas Personales</h2>
                <p className="text-blue-200 text-sm">Tarjetas, arriendos, créditos</p>
              </div>
            </div>
          </button>

          {/* Monitoreo Jornada */}
          <button
            onClick={() => setCurrentModule('jornada')}
            className="w-full bg-gradient-to-r from-cyan-500 to-teal-600 rounded-2xl p-5 text-left shadow-lg shadow-cyan-500/30 active:scale-98 transition-transform"
          >
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-white/20 rounded-xl flex items-center justify-center">
                <Activity className="w-7 h-7 text-white" />
              </div>
              <div className="flex-1">
                <h2 className="text-xl font-bold text-white">Monitoreo Jornada</h2>
                <p className="text-cyan-200 text-sm">Entradas, almuerzos, salidas</p>
              </div>
            </div>
          </button>

          {/* Estados de Cuenta */}
          <button
            onClick={() => setCurrentModule('estados')}
            className="w-full bg-gradient-to-r from-purple-500 to-pink-600 rounded-2xl p-5 text-left shadow-lg shadow-purple-500/30 active:scale-98 transition-transform"
          >
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-white/20 rounded-xl flex items-center justify-center">
                <FileText className="w-7 h-7 text-white" />
              </div>
              <div className="flex-1">
                <h2 className="text-xl font-bold text-white">Estados de Cuenta</h2>
                <p className="text-purple-200 text-sm">Órdenes y saldos pendientes</p>
              </div>
            </div>
          </button>
        </div>

        {/* Install Button & Footer */}
        <div className="fixed bottom-0 left-0 right-0 p-4">
          {!isInstalled && deferredPrompt && (
            <button
              onClick={handleInstall}
              className="w-full bg-gradient-to-r from-green-500 to-emerald-600 text-white font-semibold py-4 rounded-2xl shadow-lg shadow-green-500/30 mb-3 flex items-center justify-center gap-3 active:scale-98 transition-transform"
            >
              <Download className="w-6 h-6" />
              Instalar en mi celular
            </button>
          )}
          {isInstalled && (
            <div className="bg-green-500/20 border border-green-400/30 rounded-xl p-3 mb-3 flex items-center justify-center gap-2 text-green-300">
              <CheckCircle className="w-5 h-5" />
              <span className="text-sm">App instalada</span>
            </div>
          )}
          <p className="text-white/40 text-xs text-center">Puntograf © 2024</p>
        </div>
      </div>
    );
  }

  // Cuentas Personales - Form
  if (currentModule === 'cuentas' && showForm) {
    return (
      <div className="min-h-screen bg-gray-100">
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white p-4 sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <button
              onClick={() => { setShowForm(false); resetForm(); }}
              className="p-2 hover:bg-white/20 rounded-xl transition-colors"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <h1 className="text-lg font-bold">{editingCuenta ? 'Editar Cuenta' : 'Nueva Cuenta'}</h1>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {/* Categoría */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">Categoría</label>
            <div className="grid grid-cols-5 gap-2">
              {categorias.map((cat) => {
                const Icon = cat.icon;
                const isSelected = formData.categoria === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setFormData({ ...formData, categoria: cat.value })}
                    className={`p-3 rounded-xl flex flex-col items-center gap-1 transition-all ${
                      isSelected 
                        ? `bg-gradient-to-br ${cat.color} text-white shadow-lg scale-105` 
                        : 'bg-white border border-gray-200 text-gray-600 hover:border-gray-300'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-[10px] font-medium">{cat.value}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Nombre */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">Nombre</label>
            <input
              type="text"
              value={formData.nombre}
              onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
              className="w-full border border-gray-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="Ej: Tarjeta Visa, Arriendo Casa..."
              required
            />
          </div>

          {/* Valor */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">Valor Total</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 font-semibold">$</span>
              <input
                type="number"
                value={formData.valor_total}
                onChange={(e) => setFormData({ ...formData, valor_total: e.target.value })}
                className="w-full border border-gray-300 rounded-xl pl-8 pr-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="0"
                required
              />
            </div>
          </div>

          {/* Tipo de Pago */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">Tipo de Pago</label>
            <div className="grid grid-cols-3 gap-2">
              {tiposPago.map((tipo) => (
                <button
                  key={tipo}
                  type="button"
                  onClick={() => setFormData({ ...formData, tipo_pago: tipo })}
                  className={`p-3 rounded-xl text-sm font-medium transition-all ${
                    formData.tipo_pago === tipo
                      ? 'bg-blue-600 text-white shadow-lg'
                      : 'bg-white border border-gray-200 text-gray-600'
                  }`}
                >
                  {tipo}
                </button>
              ))}
            </div>
          </div>

          {/* Día de Pago Recurrente (solo si es Repetitivo) */}
          {formData.tipo_pago === 'Repetitivo' && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
              <label className="text-sm font-medium text-blue-800 mb-2 block flex items-center gap-2">
                <RefreshCw className="w-4 h-4" />
                Día de Pago Mensual
              </label>
              <div className="flex items-center gap-2">
                <span className="text-gray-600">Cada día</span>
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={formData.dia_pago_recurrente}
                  onChange={(e) => setFormData({ ...formData, dia_pago_recurrente: e.target.value })}
                  className="w-20 border border-blue-300 rounded-lg px-3 py-2 text-center font-bold text-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="15"
                  required
                />
                <span className="text-gray-600">del mes</span>
              </div>
              <p className="text-xs text-blue-600 mt-2">
                La fecha de vencimiento se calculará automáticamente
              </p>
            </div>
          )}

          {/* Cuotas (si aplica) */}
          {formData.tipo_pago === 'A cuotas' && (
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Número de Cuotas</label>
              <input
                type="number"
                value={formData.numero_cuotas}
                onChange={(e) => setFormData({ ...formData, numero_cuotas: e.target.value })}
                className="w-full border border-gray-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Ej: 12"
              />
            </div>
          )}

          {/* Estado */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">Estado</label>
            <div className="grid grid-cols-3 gap-2">
              {estados.map((est) => (
                <button
                  key={est}
                  type="button"
                  onClick={() => setFormData({ ...formData, estado: est })}
                  className={`p-3 rounded-xl text-sm font-medium transition-all ${
                    formData.estado === est
                      ? est === 'Pagado' ? 'bg-green-500 text-white'
                        : est === 'Por Vencer' ? 'bg-amber-500 text-white'
                        : 'bg-gray-600 text-white'
                      : 'bg-white border border-gray-200 text-gray-600'
                  }`}
                >
                  {est}
                </button>
              ))}
            </div>
          </div>

          {/* Fecha Vencimiento (solo si NO es repetitivo) */}
          {formData.tipo_pago !== 'Repetitivo' && (
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Fecha Vencimiento</label>
              <input
                type="date"
                value={formData.fecha_vencimiento}
                onChange={(e) => setFormData({ ...formData, fecha_vencimiento: e.target.value })}
                className="w-full border border-gray-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          )}

          {/* Observaciones */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">Observaciones</label>
            <textarea
              value={formData.observaciones}
              onChange={(e) => setFormData({ ...formData, observaciones: e.target.value })}
              className="w-full border border-gray-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
              rows={3}
              placeholder="Notas adicionales..."
            />
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold py-4 rounded-xl shadow-lg active:scale-98 transition-transform flex items-center justify-center gap-2"
          >
            <Save className="w-5 h-5" />
            {editingCuenta ? 'Guardar Cambios' : 'Crear Cuenta'}
          </button>
        </form>
      </div>
    );
  }

  // Cuentas Personales - List
  if (currentModule === 'cuentas') {
    return (
      <div className="min-h-screen bg-gray-100 pb-24">
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white p-4 sticky top-0 z-10">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setCurrentModule('menu')}
                className="p-2 hover:bg-white/20 rounded-xl transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-xl font-bold">Cuentas Personales</h1>
                <p className="text-blue-200 text-sm">Gestiona tus pagos</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="bg-white/10 backdrop-blur rounded-xl p-3 text-center">
              <Clock className="w-4 h-4 mx-auto mb-1 opacity-80" />
              <div className="text-xs opacity-80">Pendiente</div>
              <div className="font-bold text-sm">${totales.pendiente.toLocaleString()}</div>
            </div>
            <div className="bg-amber-500/30 backdrop-blur rounded-xl p-3 text-center">
              <AlertTriangle className="w-4 h-4 mx-auto mb-1" />
              <div className="text-xs opacity-80">Por Vencer</div>
              <div className="font-bold text-sm">${totales.porVencer.toLocaleString()}</div>
            </div>
            <div className="bg-green-500/30 backdrop-blur rounded-xl p-3 text-center">
              <CheckCircle className="w-4 h-4 mx-auto mb-1" />
              <div className="text-xs opacity-80">Pagado</div>
              <div className="font-bold text-sm">${totales.pagado.toLocaleString()}</div>
            </div>
          </div>
        </div>

        <div className="px-4 py-3 bg-white border-b sticky top-[168px] z-10">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {['todos', 'Pendiente', 'Por Vencer', 'Pagado'].map((estado) => (
              <button
                key={estado}
                onClick={() => setFilterEstado(estado)}
                className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all ${
                  filterEstado === estado
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-600'
                }`}
              >
                {estado === 'todos' ? 'Todas' : estado}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 space-y-3">
          {filteredCuentas.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <CreditCard className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p>No hay cuentas registradas</p>
            </div>
          ) : (
            filteredCuentas.map((cuenta) => {
              const catInfo = getCategoriaInfo(cuenta.categoria);
              const Icon = catInfo.icon;
              return (
                <div
                  key={cuenta.id}
                  className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100"
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${catInfo.color} flex items-center justify-center flex-shrink-0`}>
                      <Icon className="w-6 h-6 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-semibold text-gray-900 truncate">{cuenta.nombre}</h3>
                          <p className="text-sm text-gray-500">
                            {cuenta.categoria} • {cuenta.tipo_pago}
                            {cuenta.es_recurrente && cuenta.dia_pago_recurrente && (
                              <span className="text-blue-600"> • Día {cuenta.dia_pago_recurrente}</span>
                            )}
                          </p>
                        </div>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium flex-shrink-0 ${getEstadoStyle(cuenta.estado)}`}>
                          {cuenta.estado}
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-3">
                        <div className="text-xl font-bold text-gray-900">
                          ${cuenta.valor_total.toLocaleString()}
                        </div>
                        <div className="flex gap-1">
                          <button
                            onClick={() => handleEdit(cuenta)}
                            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                          >
                            <Edit2 className="w-4 h-4 text-blue-600" />
                          </button>
                          <button
                            onClick={() => handleDelete(cuenta.id)}
                            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </button>
                        </div>
                      </div>
                      {cuenta.fecha_vencimiento && (
                        <div className="flex items-center gap-1 mt-2 text-xs text-gray-500">
                          <Calendar className="w-3 h-3" />
                          Vence: {new Date(cuenta.fecha_vencimiento).toLocaleDateString('es-CO')}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <button
          onClick={() => { resetForm(); setShowForm(true); }}
          className="fixed bottom-6 right-6 w-14 h-14 bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-2xl shadow-lg shadow-blue-500/40 flex items-center justify-center active:scale-95 transition-transform"
        >
          <Plus className="w-7 h-7" />
        </button>
      </div>
    );
  }

  // Monitoreo Jornada
  if (currentModule === 'jornada') {
    return (
      <div className="min-h-screen bg-gray-100 pb-8">
        <div className="bg-gradient-to-r from-cyan-600 to-teal-600 text-white p-4 sticky top-0 z-10">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setCurrentModule('menu')}
                className="p-2 hover:bg-white/20 rounded-xl transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-xl font-bold">Monitoreo Jornada</h1>
                <p className="text-cyan-200 text-sm">
                  {jornadaStartDate && jornadaEndDate 
                    ? `${new Date(jornadaStartDate).toLocaleDateString('es-CO')} - ${new Date(jornadaEndDate).toLocaleDateString('es-CO')}`
                    : 'Seleccione fechas'}
                </p>
              </div>
            </div>
            <button
              onClick={loadJornada}
              disabled={loadingJornada}
              className="p-2 hover:bg-white/20 rounded-xl transition-colors"
            >
              <RefreshCw className={`w-5 h-5 ${loadingJornada ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Date Filters */}
          <div className="space-y-2 mb-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-medium text-white/80 mb-1 block">Desde</label>
                <input
                  type="date"
                  value={jornadaStartDate}
                  onChange={(e) => setJornadaStartDate(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg text-sm text-gray-900 border-0"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-white/80 mb-1 block">Hasta</label>
                <input
                  type="date"
                  value={jornadaEndDate}
                  onChange={(e) => setJornadaEndDate(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg text-sm text-gray-900 border-0"
                />
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={setJornadaToday}
                className="bg-white/20 hover:bg-white/30 text-white px-2 py-1.5 rounded-lg text-xs font-medium transition"
              >
                Hoy
              </button>
              <button
                onClick={setJornadaCurrentWeek}
                className="bg-white/20 hover:bg-white/30 text-white px-2 py-1.5 rounded-lg text-xs font-medium transition"
              >
                Esta Semana
              </button>
            </div>
            
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={setJornadaPreviousWeek}
                className="bg-white/10 hover:bg-white/20 text-white px-2 py-1.5 rounded-lg text-xs font-medium transition"
              >
                Semana Anterior
              </button>
              <button
                onClick={setJornadaCurrentFortnight}
                className="bg-white/20 hover:bg-white/30 text-white px-2 py-1.5 rounded-lg text-xs font-medium transition"
              >
                Esta Quincena
              </button>
            </div>
            
            <button
              onClick={setJornadaPreviousFortnight}
              className="w-full bg-white/10 hover:bg-white/20 text-white px-2 py-1.5 rounded-lg text-xs font-medium transition"
            >
              Quincena Anterior
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2 mb-3">
            <div className="bg-white/10 backdrop-blur rounded-xl p-2 text-center">
              <Users className="w-4 h-4 mx-auto mb-1 opacity-80" />
              <div className="text-[10px] opacity-80">Total</div>
              <div className="font-bold">{jornadaStats.total}</div>
            </div>
            <div className="bg-cyan-400/30 backdrop-blur rounded-xl p-2 text-center">
              <Activity className="w-4 h-4 mx-auto mb-1" />
              <div className="text-[10px] opacity-80">Trabajando</div>
              <div className="font-bold">{jornadaStats.trabajando}</div>
            </div>
            <div className="bg-orange-400/30 backdrop-blur rounded-xl p-2 text-center">
              <Coffee className="w-4 h-4 mx-auto mb-1" />
              <div className="text-[10px] opacity-80">Almuerzo</div>
              <div className="font-bold">{jornadaStats.almuerzo}</div>
            </div>
            <div className="bg-purple-400/30 backdrop-blur rounded-xl p-2 text-center">
              <CheckCircle className="w-4 h-4 mx-auto mb-1" />
              <div className="text-[10px] opacity-80">Cerradas</div>
              <div className="font-bold">{jornadaStats.cerradas}</div>
            </div>
          </div>

          {/* Overtime Stats Button */}
          <button
            onClick={() => setShowOvertimeStats(!showOvertimeStats)}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition mb-2 ${
              showOvertimeStats ? 'bg-amber-500/30' : 'bg-white/10 hover:bg-white/20'
            }`}
          >
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4" />
              <span className="text-sm font-medium">Horas Extras</span>
              {overtimeStats.totalExtraHours > 0 && (
                <span className="bg-amber-400 text-amber-900 px-2 py-0.5 rounded-full text-xs font-bold">
                  {overtimeStats.totalExtraHours.toFixed(1)}h
                </span>
              )}
            </div>
            <ChevronDown className={`w-4 h-4 transition-transform ${showOvertimeStats ? 'rotate-180' : ''}`} />
          </button>

          {/* Overtime Stats Panel */}
          {showOvertimeStats && (
            <div className="bg-gradient-to-br from-amber-500/20 to-orange-500/20 rounded-xl p-3 mb-3 border border-amber-400/30">
              {/* Total Summary */}
              <div className="flex items-center justify-between bg-amber-400/30 rounded-lg px-3 py-2 mb-3 border border-amber-400/50">
                <span className="text-sm font-semibold">TOTAL HORAS EXTRAS</span>
                <span className="text-lg font-bold text-amber-300">{overtimeStats.totalExtraHours.toFixed(1)}h</span>
              </div>
              
              {/* Per-User Breakdown */}
              {overtimeStats.byUser.length > 0 ? (
                <div className="space-y-2">
                  <div className="text-xs font-semibold opacity-70 uppercase tracking-wide mb-2">
                    Detalle por Empleado
                  </div>
                  {overtimeStats.byUser.map((userStat) => (
                    <div key={userStat.userId} className="bg-white/10 rounded-lg p-3">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <User className="w-4 h-4 text-amber-300" />
                          <span className="font-semibold text-sm">{userStat.userName}</span>
                        </div>
                        <span className="bg-amber-400 text-amber-900 px-2 py-0.5 rounded-full text-xs font-bold">
                          {userStat.totalExtraHours.toFixed(1)}h
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1 text-xs">
                        <div className="flex items-center gap-1">
                          <div className="w-2 h-2 bg-yellow-400 rounded-full"></div>
                          <span className="opacity-70">Diur:</span>
                          <span className="font-semibold">{userStat.extraDayHours.toFixed(1)}h</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <div className="w-2 h-2 bg-indigo-400 rounded-full"></div>
                          <span className="opacity-70">Noct:</span>
                          <span className="font-semibold">{userStat.extraNightHours.toFixed(1)}h</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <div className="w-2 h-2 bg-orange-400 rounded-full"></div>
                          <span className="opacity-70">Dom:</span>
                          <span className="font-semibold">{userStat.dominicalHours.toFixed(1)}h</span>
                        </div>
                      </div>
                      <div className="mt-1 text-[10px] opacity-50">
                        {userStat.entriesCount} jornada{userStat.entriesCount > 1 ? 's' : ''} • 
                        Trabajadas: {userStat.totalWorkedHours.toFixed(1)}h / Programadas: {userStat.totalScheduledHours}h
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center text-sm opacity-70 py-4">
                  No hay horas extras en este período
                </div>
              )}
              
              {overtimeStats.entriesWithOvertime > 0 && (
                <div className="mt-3 pt-2 border-t border-white/10 grid grid-cols-3 gap-2 text-xs text-center">
                  <div>
                    <span className="opacity-70">Diurnas: </span>
                    <span className="font-bold text-yellow-300">{overtimeStats.extraDayHours.toFixed(1)}h</span>
                  </div>
                  <div>
                    <span className="opacity-70">Nocturnas: </span>
                    <span className="font-bold text-indigo-300">{overtimeStats.extraNightHours.toFixed(1)}h</span>
                  </div>
                  <div>
                    <span className="opacity-70">Dominicales: </span>
                    <span className="font-bold text-orange-300">{overtimeStats.dominicalHours.toFixed(1)}h</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Show/Hide toggle */}
          {jornadaStats.ocultas > 0 && (
            <div className="flex items-center justify-between">
              <button
                onClick={() => setShowHiddenJornadas(!showHiddenJornadas)}
                className="flex items-center gap-2 text-sm text-cyan-200 hover:text-white transition-colors"
              >
                {showHiddenJornadas ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                {showHiddenJornadas ? 'Mostrando ocultas' : `${jornadaStats.ocultas} ocultas`}
              </button>
              {showHiddenJornadas && (
                <button
                  onClick={clearHiddenJornadas}
                  className="text-xs text-cyan-300 hover:text-white"
                >
                  Mostrar todas
                </button>
              )}
            </div>
          )}
        </div>

        <div className="p-4 space-y-3">
          {loadingJornada ? (
            <div className="text-center py-12 text-gray-500">
              <RefreshCw className="w-8 h-8 mx-auto mb-3 animate-spin opacity-30" />
              <p>Cargando...</p>
            </div>
          ) : visibleJornadas.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Activity className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p>No hay jornadas registradas hoy</p>
            </div>
          ) : (
            visibleJornadas.map((entry) => {
              const status = getJornadaStatus(entry);
              const lunchDuration = getLunchDuration(entry);
              const isHidden = hiddenJornadas.includes(entry.id);
              return (
                <div
                  key={entry.id}
                  className={`bg-white rounded-2xl p-4 shadow-sm border ${isHidden ? 'border-gray-300 opacity-60' : 'border-gray-100'}`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-gradient-to-br from-cyan-500 to-teal-600 rounded-xl flex items-center justify-center">
                        <User className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-gray-900">{entry.user_name}</h3>
                        <p className="text-xs text-gray-500">
                          Entrada: {new Date(entry.clock_in_at).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`px-3 py-1 rounded-full text-xs font-medium text-white ${status.color}`}>
                        {status.label}
                      </span>
                      <button
                        onClick={() => isHidden ? showJornada(entry.id) : hideJornada(entry.id)}
                        className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                        title={isHidden ? 'Mostrar' : 'Ocultar'}
                      >
                        {isHidden ? <Eye className="w-4 h-4 text-gray-400" /> : <EyeOff className="w-4 h-4 text-gray-400" />}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="bg-gray-50 rounded-lg p-2">
                      <Clock className="w-4 h-4 mx-auto mb-1 text-gray-400" />
                      <div className="text-gray-500">Entrada</div>
                      <div className="font-medium">
                        {new Date(entry.clock_in_at).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-2">
                      <Coffee className="w-4 h-4 mx-auto mb-1 text-orange-400" />
                      <div className="text-gray-500">Almuerzo</div>
                      <div className="font-medium">{lunchDuration}</div>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-2">
                      <Timer className="w-4 h-4 mx-auto mb-1 text-gray-400" />
                      <div className="text-gray-500">Salida</div>
                      <div className="font-medium">
                        {entry.clock_out_at 
                          ? new Date(entry.clock_out_at).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
                          : '-'
                        }
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // Estados de Cuenta
  if (currentModule === 'estados') {
    return (
      <div className="min-h-screen bg-gray-100 pb-8">
        <div className="bg-gradient-to-r from-purple-600 to-pink-600 text-white p-4 sticky top-0 z-10">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setCurrentModule('menu')}
                className="p-2 hover:bg-white/20 rounded-xl transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-xl font-bold">Estados de Cuenta</h1>
                <p className="text-purple-200 text-sm">Órdenes pendientes</p>
              </div>
            </div>
            <button
              onClick={loadEstadosCuenta}
              disabled={loadingEstados}
              className="p-2 hover:bg-white/20 rounded-xl transition-colors"
            >
              <RefreshCw className={`w-5 h-5 ${loadingEstados ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 mb-3">
            <div className="bg-white/10 backdrop-blur rounded-xl p-3 text-center">
              <FileText className="w-4 h-4 mx-auto mb-1 opacity-80" />
              <div className="text-xs opacity-80">Total</div>
              <div className="font-bold">{estadosStats.total}</div>
            </div>
            <div className="bg-amber-400/30 backdrop-blur rounded-xl p-3 text-center">
              <AlertTriangle className="w-4 h-4 mx-auto mb-1" />
              <div className="text-xs opacity-80">Pendientes</div>
              <div className="font-bold">{estadosStats.pendientes}</div>
            </div>
            <div className="bg-white/10 backdrop-blur rounded-xl p-3 text-center">
              <Wallet className="w-4 h-4 mx-auto mb-1" />
              <div className="text-xs opacity-80">Saldo Total</div>
              <div className="font-bold text-sm">${estadosStats.totalSaldo.toLocaleString()}</div>
            </div>
          </div>

          {/* Show/Hide toggle */}
          {estadosStats.ocultas > 0 && (
            <div className="flex items-center justify-between">
              <button
                onClick={() => setShowHiddenEstados(!showHiddenEstados)}
                className="flex items-center gap-2 text-sm text-purple-200 hover:text-white transition-colors"
              >
                {showHiddenEstados ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                {showHiddenEstados ? 'Mostrando ocultas' : `${estadosStats.ocultas} ocultas`}
              </button>
              {showHiddenEstados && (
                <button
                  onClick={clearHiddenEstados}
                  className="text-xs text-purple-300 hover:text-white"
                >
                  Mostrar todas
                </button>
              )}
            </div>
          )}
        </div>

        <div className="px-4 py-3 bg-white border-b sticky top-[148px] z-10">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {['todos', 'Pendiente', 'Abonado', 'Pagado'].map((estado) => (
              <button
                key={estado}
                onClick={() => setEstadoFilter(estado)}
                className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all ${
                  estadoFilter === estado
                    ? 'bg-purple-600 text-white'
                    : 'bg-gray-100 text-gray-600'
                }`}
              >
                {estado === 'todos' ? 'Todas' : estado}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 space-y-3">
          {loadingEstados ? (
            <div className="text-center py-12 text-gray-500">
              <RefreshCw className="w-8 h-8 mx-auto mb-3 animate-spin opacity-30" />
              <p>Cargando...</p>
            </div>
          ) : visibleEstados.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p>No hay estados de cuenta</p>
            </div>
          ) : (
            visibleEstados.map((estado) => {
              const isHidden = hiddenEstados.includes(estado.id);
              return (
              <div
                key={estado.id}
                className={`bg-white rounded-2xl p-4 shadow-sm border ${isHidden ? 'border-gray-300 opacity-60' : 'border-gray-100'}`}
              >
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h3 className="font-bold text-gray-900">Orden #{estado.numero_orden}</h3>
                    <p className="text-sm text-gray-600">{estado.cliente_nombre}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      estado.estado === 'Pagado' ? 'bg-green-500 text-white' :
                      estado.estado === 'Abonado' ? 'bg-blue-500 text-white' :
                      'bg-amber-500 text-white'
                    }`}>
                      {estado.estado}
                    </span>
                    <button
                      onClick={() => isHidden ? showEstado(estado.id) : hideEstado(estado.id)}
                      className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                      title={isHidden ? 'Mostrar' : 'Ocultar'}
                    >
                      {isHidden ? <Eye className="w-4 h-4 text-gray-400" /> : <EyeOff className="w-4 h-4 text-gray-400" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-3 text-center text-xs">
                  <div className="bg-gray-50 rounded-lg p-2">
                    <div className="text-gray-500">Total</div>
                    <div className="font-bold text-gray-900">${estado.total.toLocaleString()}</div>
                  </div>
                  <div className="bg-green-50 rounded-lg p-2">
                    <div className="text-gray-500">Abonado</div>
                    <div className="font-bold text-green-600">${estado.abono.toLocaleString()}</div>
                  </div>
                  <div className="bg-red-50 rounded-lg p-2">
                    <div className="text-gray-500">Saldo</div>
                    <div className="font-bold text-red-600">${estado.saldo.toLocaleString()}</div>
                  </div>
                </div>

                <div className="flex items-center gap-1 mt-3 text-xs text-gray-500">
                  <Calendar className="w-3 h-3" />
                  {new Date(estado.fecha_orden).toLocaleDateString('es-CO')}
                </div>
              </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  return null;
}
