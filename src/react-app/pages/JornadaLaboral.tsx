import { useState, useEffect, useMemo } from 'react';
import { Calendar, User, Clock, Download, FileText, AlertCircle, Edit2, Sun, Moon, DollarSign, Settings, X, Save, Info, ChevronDown, ChevronUp, CalendarRange, Loader2, AlertTriangle, Coffee, Users, Timer, Eye, Activity, LogOut, CheckCircle2, TrendingUp, TrendingDown } from 'lucide-react';
import OpenSessionsModal from '@/react-app/components/OpenSessionsModal';
import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getColombianHolidays, isHoliday } from '@/shared/holidays';
import { useAuth } from '@/react-app/contexts/AuthContext';
import EditDayModal, { type EditDayData } from '@/react-app/components/EditDayModal';
import { useToast } from '@/react-app/hooks/useToast';
import Toast from '@/react-app/components/Toast';
import '../styles/print.css';
import {
  NIGHT_START_HOUR,
  NIGHT_START_MINUTE,
  RECORDS_PER_PAGE_JORNADA,
  ERROR_MESSAGES,
  MIN_HOURLY_RATE,
  MAX_SCHEDULED_HOURS,
  MIN_SCHEDULED_HOURS
} from '@/config/constants';

interface TimeBreak {
  id: number;
  time_entry_id: number;
  break_start_at: string;
  break_end_at: string | null;
  break_duration_minutes: number | null;
  break_type: string;
}

interface TimeEntry {
  id: number;
  user_id: number;
  user_name: string;
  clock_in_at: string;
  clock_out_at: string | null;
  total_hours: number | null;
  entry_date: string;
  breaks: TimeBreak[];
}

interface Absence {
  id: number;
  user_id: number;
  user_name: string;
  absence_date: string;
  reason: string | null;
  is_justified: number;
  deducts_hours: number;
  hours_to_deduct: number;
}

interface User {
  id: number;
  name: string;
  phone: string | null;
  cedula: string | null;
  is_admin: number;
  is_active: number;
}

type NoveltyType = 'Normal' | 'Festivo' | 'Ausencia remunerada' | 'Ausencia no remunerada' | 'Incapacidad' | 'Permiso' | 'Vacaciones';
type RecordStatus = 'Completo' | 'Incompleto' | 'Sin registro';

interface DayRecord {
  date: string;
  dayOfWeek: string;
  clockIn: string | null;
  lunchOut: string | null;
  lunchIn: string | null;
  clockOut: string | null;
  lunchTime: number;
  workedHours: number;
  dayHours: number;
  nightHours: number;
  scheduledHours: number;
  extraHours: number;
  dominicalHours: number; // Horas trabajadas en domingos o festivos (recargo 75%)
  noveltyType: NoveltyType;
  observations: string;
  status: RecordStatus;
  isHoliday: boolean;
  holidayName?: string;
  entry?: TimeEntry;
  absence?: Absence;
}

interface ExtraHoursByType {
  extraDayHours: number;
  extraNightHours: number;
}

interface Totals {
  workedHours: number;
  dayHours: number;
  nightHours: number;
  scheduledHours: number;
  extraHours: number;
  dominicalHours: number;
  lunchTime: number;
  holidays: number;
  absences: number;
  extraDayHours: number;
  extraNightHours: number;
  extraDayValue: number;
  extraNightValue: number;
  dominicalValue: number;
  totalExtraValue: number;
  effectiveRates?: HourlyRates;
  hoursBalance: number;
  scheduledHoursInPeriod: number;
  workedNormalDays: number;
}

// Configuración de tarifas por defecto (valores por hora en pesos colombianos)
// Basado en tabla de conceptos laborales vigentes (periodo 1 Ene - 14 Jul 2026)
const DEFAULT_HOURLY_RATES = {
  dayRate: 7959, // Valor hora diurna normal (base)
  nightRate: 10745, // Valor hora nocturna (+35% recargo nocturno)
  extraDayRate: 9948, // Hora extra diurna (+25%)
  extraNightRate: 13928, // Hora extra nocturna (+75%)
  holidayRate: 14925, // Hora festiva (+50%)
};

interface HourlyRates {
  dayRate: number;
  nightRate: number;
  extraDayRate: number;
  extraNightRate: number;
  holidayRate: number;
  scheduledHoursLunes?: number;
  scheduledHoursMartes?: number;
  scheduledHoursMiercoles?: number;
  scheduledHoursJueves?: number;
  scheduledHoursViernes?: number;
  scheduledHoursSabado?: number;
  scheduledHoursDomingo?: number;
}

interface ScheduledHours {
  lunes: number;
  martes: number;
  miércoles: number;
  jueves: number;
  viernes: number;
  sábado: number;
  domingo: number;
}

const DEFAULT_SCHEDULED_HOURS: ScheduledHours = {
  lunes: 8,
  martes: 8,
  miércoles: 8,
  jueves: 8,
  viernes: 8,
  sábado: 4,
  domingo: 0
};

// Constantes para jornada nocturna (se importan de constants.ts)
const NIGHT_END_HOUR = 6; // 6 AM

interface CompanySettings {
  company_name: string;
  nit?: string;
  phone?: string;
  address?: string;
  logo_url?: string;
}

export default function JornadaLaboral() {
  const { isAdmin } = useAuth();
  const { toasts, hideToast, success, error: showError, info } = useToast();
  
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState<number>(0);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [noveltyFilter, setNoveltyFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [showOnlyExtra, setShowOnlyExtra] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DayRecord | null>(null);
  const [showRatesModal, setShowRatesModal] = useState(false);
  const [hourlyRates, setHourlyRates] = useState<HourlyRates>(DEFAULT_HOURLY_RATES);
  const [tempRates, setTempRates] = useState<HourlyRates>(DEFAULT_HOURLY_RATES);
  const [scheduledHours, setScheduledHours] = useState<ScheduledHours>(DEFAULT_SCHEDULED_HOURS);
  const [tempScheduledHours, setTempScheduledHours] = useState<ScheduledHours>(DEFAULT_SCHEDULED_HOURS);
  const [showConceptsTable, setShowConceptsTable] = useState(false);
  const [companySettings, setCompanySettings] = useState<CompanySettings>({ company_name: 'PUNTOGRAF' });
  const [operarioCtpName, setOperarioCtpName] = useState('Operario CTP');
  const [currentPage, setCurrentPage] = useState(1);
  const [recordsPerPage] = useState(RECORDS_PER_PAGE_JORNADA);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isSavingRates, setIsSavingRates] = useState(false);
  const [showOpenSessionsModal, setShowOpenSessionsModal] = useState(false);
  const [userRates, setUserRates] = useState<Record<number, HourlyRates>>({});
  const [editingUserRates, setEditingUserRates] = useState<{userId: number; rates: HourlyRates} | null>(null);
  const [selectedWeeks, setSelectedWeeks] = useState<Set<number>>(new Set());

  const [activeTab, setActiveTab] = useState<'registro' | 'monitoreo'>('registro');
  const [lunchMonitorData, setLunchMonitorData] = useState<{
    user_id: number;
    user_name: string;
    clock_in_at: string;
    clock_out_at: string | null;
    break_start_at: string | null;
    break_end_at: string | null;
    is_on_lunch: boolean;
    lunch_duration_minutes: number;
    status: 'trabajando' | 'almuerzo' | 'regreso' | 'cerrada';
  }[]>([]);
  const [isLoadingMonitor, setIsLoadingMonitor] = useState(false);

  // Tabla de conceptos laborales vigentes (solo lectura)
  const laborConcepts = [
    { concepto: 'Hora diurna normal', porcentaje: '0 %', periodo1: '7.959', periodo2: '8.338' },
    { concepto: 'Hora extra diurna', porcentaje: '25 %', periodo1: '9.948', periodo2: '10.423' },
    { concepto: 'Hora extra nocturna', porcentaje: '75 %', periodo1: '13.928', periodo2: '14.592' },
    { concepto: 'Hora extra diurna dominical o festiva', porcentaje: '115 %', periodo1: '17.111', periodo2: '17.927' },
    { concepto: 'Hora extra nocturna dominical o festiva', porcentaje: '165 %', periodo1: '21.091', periodo2: '22.096' },
  ];

  useEffect(() => {
    loadData();
    loadSettings();
    
    const storedUser = localStorage.getItem('puntograf_user');
    if (storedUser) {
      const parsedUser = JSON.parse(storedUser);
      if (!isAdmin) {
        setSelectedUserId(parsedUser.id);
      }
    }
    
    // Por defecto, seleccionar quincena actual
    setCurrentFortnight();
  }, [isAdmin]);

  // Cargar datos de monitoreo de jornadas - usa endpoint dedicado
  const loadLunchMonitorData = async () => {
    if (!isAdmin) return;
    setIsLoadingMonitor(true);
    try {
      // Usar endpoint dedicado que devuelve jornadas relevantes para monitoreo:
      // - Jornadas de hoy (Colombia)
      // - Jornadas con breaks activos (sin cerrar)
      // - Jornadas sin clock_out
      const response = await fetch('/api/time-entries/monitor');
      if (!response.ok) {
        console.error('Error fetching monitor data:', response.status);
        setLunchMonitorData([]);
        return;
      }
      const todayEntries = await response.json();
      
      const monitorData = todayEntries.map((entry: TimeEntry) => {
        const lunchBreak = entry.breaks.find((b: TimeBreak) => b.break_type === 'lunch');
        const isOnLunch = lunchBreak && lunchBreak.break_start_at && !lunchBreak.break_end_at;
        let lunchDurationMinutes = 0;
        
        if (lunchBreak) {
          if (lunchBreak.break_duration_minutes) {
            lunchDurationMinutes = lunchBreak.break_duration_minutes;
          } else if (lunchBreak.break_start_at && !lunchBreak.break_end_at) {
            // Almuerzo en curso - calcular tiempo transcurrido
            const breakStart = new Date(lunchBreak.break_start_at);
            const now = new Date();
            lunchDurationMinutes = Math.floor((now.getTime() - breakStart.getTime()) / 60000);
          }
        }
        
        // Determinar estado
        let status: 'trabajando' | 'almuerzo' | 'regreso' | 'cerrada' = 'trabajando';
        if (entry.clock_out_at) {
          status = 'cerrada';
        } else if (isOnLunch) {
          status = 'almuerzo';
        } else if (lunchBreak?.break_end_at) {
          status = 'regreso';
        }
        
        return {
          user_id: entry.user_id,
          user_name: entry.user_name,
          clock_in_at: entry.clock_in_at,
          clock_out_at: entry.clock_out_at,
          break_start_at: lunchBreak?.break_start_at || null,
          break_end_at: lunchBreak?.break_end_at || null,
          is_on_lunch: !!isOnLunch,
          lunch_duration_minutes: lunchDurationMinutes,
          status
        };
      });
      
      setLunchMonitorData(monitorData);
    } catch (error) {
      console.error('Error loading lunch monitor data:', error);
    } finally {
      setIsLoadingMonitor(false);
    }
  };

  // Actualizar monitoreo cada 30 segundos cuando está activo
  useEffect(() => {
    if (activeTab === 'monitoreo' && isAdmin) {
      loadLunchMonitorData();
      const interval = setInterval(loadLunchMonitorData, 30000);
      return () => clearInterval(interval);
    }
  }, [activeTab, isAdmin]);

  // Helper para obtener fecha actual de Colombia usando zona horaria correcta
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
      month: parseInt(getPart('month')) - 1, // month es 0-indexed en Date
      day: parseInt(getPart('day'))
    };
  };

  // Función para formatear fecha sin zona horaria
  const formatDateForInput = (year: number, month: number, day: number): string => {
    const yyyy = year.toString();
    const mm = (month + 1).toString().padStart(2, '0');
    const dd = day.toString().padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  // Función para establecer la quincena actual
  const setCurrentFortnight = () => {
    const { year, month, day: currentDay } = getColombiaDate();
    
    if (currentDay <= 15) {
      // Primera quincena: del 1 al 15
      setStartDate(formatDateForInput(year, month, 1));
      setEndDate(formatDateForInput(year, month, 15));
    } else {
      // Segunda quincena: del 16 al último día del mes
      const lastDay = new Date(year, month + 1, 0).getDate();
      setStartDate(formatDateForInput(year, month, 16));
      setEndDate(formatDateForInput(year, month, lastDay));
    }
  };

  // Función para establecer la quincena anterior
  const setPreviousFortnight = () => {
    const { year: currentYear, month: currentMonth, day: currentDay } = getColombiaDate();
    
    let year = currentYear;
    let month = currentMonth;
    
    if (currentDay <= 15) {
      // Estamos en primera quincena, ir a segunda quincena del mes anterior
      month = month - 1;
      if (month < 0) {
        month = 11;
        year = year - 1;
      }
      const lastDay = new Date(year, month + 1, 0).getDate();
      setStartDate(formatDateForInput(year, month, 16));
      setEndDate(formatDateForInput(year, month, lastDay));
    } else {
      // Estamos en segunda quincena, ir a primera quincena del mismo mes
      setStartDate(formatDateForInput(year, month, 1));
      setEndDate(formatDateForInput(year, month, 15));
    }
  };

  const loadSettings = async () => {
    try {
      const response = await fetch('/api/settings');
      if (response.ok) {
        const settings = await response.json();
        
        // Cargar tarifas desde la base de datos
        const rates = {
          dayRate: settings.default_day_rate ?? DEFAULT_HOURLY_RATES.dayRate,
          nightRate: settings.default_night_rate ?? DEFAULT_HOURLY_RATES.nightRate,
          extraDayRate: settings.default_extra_day_rate ?? DEFAULT_HOURLY_RATES.extraDayRate,
          extraNightRate: settings.default_extra_night_rate ?? DEFAULT_HOURLY_RATES.extraNightRate,
          holidayRate: settings.default_holiday_rate ?? DEFAULT_HOURLY_RATES.holidayRate
        };
        setHourlyRates(rates);
        setTempRates(rates);
        
        // Cargar horas programadas desde la base de datos
        const hours = {
          lunes: settings.scheduled_hours_lunes ?? DEFAULT_SCHEDULED_HOURS.lunes,
          martes: settings.scheduled_hours_martes ?? DEFAULT_SCHEDULED_HOURS.martes,
          miércoles: settings.scheduled_hours_miercoles ?? DEFAULT_SCHEDULED_HOURS.miércoles,
          jueves: settings.scheduled_hours_jueves ?? DEFAULT_SCHEDULED_HOURS.jueves,
          viernes: settings.scheduled_hours_viernes ?? DEFAULT_SCHEDULED_HOURS.viernes,
          sábado: settings.scheduled_hours_sabado ?? DEFAULT_SCHEDULED_HOURS.sábado,
          domingo: settings.scheduled_hours_domingo ?? DEFAULT_SCHEDULED_HOURS.domingo
        };
        setScheduledHours(hours);
        setTempScheduledHours(hours);
        
        // Cargar configuración de la empresa
        setCompanySettings({
          company_name: settings.company_name || 'PUNTOGRAF',
          nit: settings.nit,
          phone: settings.phone,
          address: settings.address,
          logo_url: settings.logo_url
        });
        
        // Cargar nombre del operario CTP
        setOperarioCtpName(settings.operario_ctp_name || 'Operario CTP');
      } else {
        console.error('Failed to load settings:', response.status);
        // Usar valores por defecto si falla la carga
        setHourlyRates(DEFAULT_HOURLY_RATES);
        setTempRates(DEFAULT_HOURLY_RATES);
        setScheduledHours(DEFAULT_SCHEDULED_HOURS);
        setTempScheduledHours(DEFAULT_SCHEDULED_HOURS);
      }
    } catch (error) {
      console.error('Error loading settings:', error);
      // Usar valores por defecto en caso de error
      setHourlyRates(DEFAULT_HOURLY_RATES);
      setTempRates(DEFAULT_HOURLY_RATES);
      setScheduledHours(DEFAULT_SCHEDULED_HOURS);
      setTempScheduledHours(DEFAULT_SCHEDULED_HOURS);
    }
  };

  const saveHourlyRates = async () => {
    if (isSavingRates) return;
    
    try {
      // VALIDACIÓN: Verificar que las tarifas sean números positivos
      if (tempRates.dayRate <= MIN_HOURLY_RATE || tempRates.nightRate <= MIN_HOURLY_RATE || 
          tempRates.extraDayRate <= MIN_HOURLY_RATE || tempRates.extraNightRate <= MIN_HOURLY_RATE || 
          tempRates.holidayRate <= MIN_HOURLY_RATE) {
        showError(ERROR_MESSAGES.INVALID_RATES);
        return;
      }
      
      // VALIDACIÓN: Verificar que las horas programadas sean válidas
      const hoursValid = Object.values(tempScheduledHours).every(
        h => h >= MIN_SCHEDULED_HOURS && h <= MAX_SCHEDULED_HOURS
      );
      if (!hoursValid) {
        showError(ERROR_MESSAGES.INVALID_HOURS);
        return;
      }
      
      setIsSavingRates(true);
      info('Guardando configuración...');
      
      const response = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_name: companySettings.company_name,
          default_day_rate: tempRates.dayRate,
          default_night_rate: tempRates.nightRate,
          default_extra_day_rate: tempRates.extraDayRate,
          default_extra_night_rate: tempRates.extraNightRate,
          default_holiday_rate: tempRates.holidayRate,
          scheduled_hours_lunes: tempScheduledHours.lunes,
          scheduled_hours_martes: tempScheduledHours.martes,
          scheduled_hours_miercoles: tempScheduledHours.miércoles,
          scheduled_hours_jueves: tempScheduledHours.jueves,
          scheduled_hours_viernes: tempScheduledHours.viernes,
          scheduled_hours_sabado: tempScheduledHours.sábado,
          scheduled_hours_domingo: tempScheduledHours.domingo
        })
      });
      
      if (response.ok) {
        setHourlyRates(tempRates);
        setScheduledHours(tempScheduledHours);
        setShowRatesModal(false);
        success('Tarifas y horarios guardados correctamente');
      } else {
        showError(ERROR_MESSAGES.SAVE_FAILED);
      }
    } catch (error) {
      console.error('Error saving settings:', error);
      showError(ERROR_MESSAGES.SAVE_FAILED);
    } finally {
      setIsSavingRates(false);
    }
  };

  const loadAllUserRates = async () => {
    try {
      const ratesMap: Record<number, HourlyRates> = {};
      for (const user of users) {
        const res = await fetch(`/api/user-hourly-rates/${user.id}`);
        if (res.ok) {
          const data = await res.json();
          if (data.rates) {
            ratesMap[user.id] = {
              dayRate: data.rates.day_rate,
              nightRate: data.rates.night_rate,
              extraDayRate: data.rates.extra_day_rate,
              extraNightRate: data.rates.extra_night_rate,
              holidayRate: data.rates.holiday_rate,
              scheduledHoursLunes: data.rates.scheduled_hours_lunes,
              scheduledHoursMartes: data.rates.scheduled_hours_martes,
              scheduledHoursMiercoles: data.rates.scheduled_hours_miercoles,
              scheduledHoursJueves: data.rates.scheduled_hours_jueves,
              scheduledHoursViernes: data.rates.scheduled_hours_viernes,
              scheduledHoursSabado: data.rates.scheduled_hours_sabado,
              scheduledHoursDomingo: data.rates.scheduled_hours_domingo
            };
          }
        }
      }
      setUserRates(ratesMap);
    } catch (error) {
      console.error('Error loading user rates:', error);
    }
  };

  const saveUserRates = async (userId: number, rates: HourlyRates) => {
    if (isSavingRates) return;
    setIsSavingRates(true);
    try {
      const res = await fetch(`/api/user-hourly-rates/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          day_rate: rates.dayRate,
          night_rate: rates.nightRate,
          extra_day_rate: rates.extraDayRate,
          extra_night_rate: rates.extraNightRate,
          holiday_rate: rates.holidayRate,
          scheduled_hours_lunes: rates.scheduledHoursLunes,
          scheduled_hours_martes: rates.scheduledHoursMartes,
          scheduled_hours_miercoles: rates.scheduledHoursMiercoles,
          scheduled_hours_jueves: rates.scheduledHoursJueves,
          scheduled_hours_viernes: rates.scheduledHoursViernes,
          scheduled_hours_sabado: rates.scheduledHoursSabado,
          scheduled_hours_domingo: rates.scheduledHoursDomingo
        })
      });
      if (res.ok) {
        setUserRates(prev => ({ ...prev, [userId]: rates }));
        setEditingUserRates(null);
        success('Tarifas y horarios guardados correctamente');
      } else {
        showError('Error al guardar tarifas');
      }
    } catch (error) {
      console.error('Error saving user rates:', error);
      showError('Error al guardar tarifas');
    } finally {
      setIsSavingRates(false);
    }
  };

  const resetUserToDefaults = async (userId: number) => {
    if (isSavingRates) return;
    setIsSavingRates(true);
    try {
      const res = await fetch(`/api/user-hourly-rates/${userId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setUserRates(prev => {
          const newRates = { ...prev };
          delete newRates[userId];
          return newRates;
        });
        success('Se usarán las tarifas por defecto');
      }
    } catch (error) {
      console.error('Error resetting user rates:', error);
    } finally {
      setIsSavingRates(false);
    }
  };

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [entriesRes, usersRes, absencesRes] = await Promise.all([
        fetch('/api/time-entries'),
        fetch('/api/users'),
        fetch('/api/absences')
      ]);
      
      // Cargar time entries
      if (entriesRes.ok) {
        const data = await entriesRes.json();
        setTimeEntries(Array.isArray(data) ? data : []);
      } else {
        console.error('Failed to load time entries:', entriesRes.status);
        setTimeEntries([]);
      }
      
      // Cargar usuarios
      if (usersRes.ok) {
        const data = await usersRes.json();
        setUsers(Array.isArray(data) ? data : []);
      } else {
        console.error('Failed to load users:', usersRes.status);
        setUsers([]);
      }
      
      // Cargar ausencias
      if (absencesRes.ok) {
        const data = await absencesRes.json();
        setAbsences(Array.isArray(data) ? data : []);
      } else {
        console.error('Failed to load absences:', absencesRes.status);
        setAbsences([]);
      }
      
      // Solo mostrar error si TODOS los endpoints fallaron
      if (!entriesRes.ok && !usersRes.ok && !absencesRes.ok) {
        showError(ERROR_MESSAGES.LOAD_DATA);
      }
    } catch (error) {
      console.error('Error loading data:', error);
      showError(ERROR_MESSAGES.CONNECTION_ERROR);
      setTimeEntries([]);
      setUsers([]);
      setAbsences([]);
    } finally {
      setIsLoading(false);
    }
  };



  const getDayOfWeek = (date: Date): string => {
    return date.toLocaleDateString('es-CO', { weekday: 'long' }).toLowerCase();
  };

  // VALIDADORES DE DATOS
  const isValidDate = (dateStr: string): boolean => {
    if (!dateStr || typeof dateStr !== 'string') return false;
    const date = new Date(dateStr);
    return !isNaN(date.getTime()) && dateStr.match(/^\d{4}-\d{2}-\d{2}/) !== null;
  };

  const isValidTime = (timeStr: string | null): boolean => {
    if (!timeStr) return true; // null es válido (representa ausencia de valor)
    if (typeof timeStr !== 'string') return false;
    const date = new Date(timeStr);
    return !isNaN(date.getTime());
  };

  const validateTimeSequence = (clockIn: string | null, clockOut: string | null): boolean => {
    if (!clockIn || !clockOut) return true;
    const start = new Date(clockIn);
    const end = new Date(clockOut);
    return start < end;
  };

  // Función para calcular horas diurnas y nocturnas con tolerancia
  // Si sale a las 7:01 PM o antes → todo es diurno (tolerancia)
  // Si sale después de las 7:02 PM → las horas nocturnas empiezan desde las 7:02 PM
  // IMPORTANTE: Si NO hay horas de almuerzo registradas (lunchOut o lunchIn son null),
  // se suma TODO el tiempo desde Entrada hasta Salida sin ningún descuento.
  const calculateDayNightHours = (clockIn: string | null, clockOut: string | null, lunchOut: string | null, lunchIn: string | null): { dayHours: number; nightHours: number; totalHours: number } => {
    if (!clockIn || !clockOut) return { dayHours: 0, nightHours: 0, totalHours: 0 };
    
    // VALIDACIÓN: Verificar que las fechas sean válidas
    if (!isValidTime(clockIn) || !isValidTime(clockOut)) {
      console.error('Invalid time data:', { clockIn, clockOut });
      return { dayHours: 0, nightHours: 0, totalHours: 0 };
    }
    
    // VALIDACIÓN: Verificar que la salida sea después de la entrada
    if (!validateTimeSequence(clockIn, clockOut)) {
      console.error('Invalid time sequence:', { clockIn, clockOut });
      return { dayHours: 0, nightHours: 0, totalHours: 0 };
    }

    const startTime = new Date(clockIn);
    const endTime = new Date(clockOut);
    
    // Verificar si la salida excede la tolerancia (7:02 PM)
    const endHour = endTime.getHours();
    const endMinute = endTime.getMinutes();
    
    // Determinar si se aplica tolerancia o no
    // Si sale a las 7:01 PM o antes (y después de las 7:00 PM), todo es diurno
    // Si sale después de las 7:02 PM, las nocturnas empiezan desde las 7:02 PM
    let nightStartsAfterTolerance = false;
    
    if (endHour > NIGHT_START_HOUR) {
      // Salió después de las 8 PM - nocturnas desde las 7:02 PM
      nightStartsAfterTolerance = true;
    } else if (endHour === NIGHT_START_HOUR && endMinute > NIGHT_START_MINUTE) {
      // Salió después de las 7:02 PM - nocturnas desde las 7:02 PM
      nightStartsAfterTolerance = true;
    }
    // Si salió a las 7:01 PM o antes, nightStartsAfterTolerance = false (todo diurno hasta la salida)

    let dayMinutes = 0;
    let nightMinutes = 0;

    // Iterar minuto a minuto para calcular con precisión
    const currentTime = new Date(startTime);
    while (currentTime < endTime) {
      const hour = currentTime.getHours();
      
      // SOLO descontar tiempo de almuerzo si AMBAS horas están registradas
      // Si falta alguna (lunchOut o lunchIn es null), NO se descuenta nada
      if (lunchOut && lunchIn) {
        const lunchStart = new Date(lunchOut);
        const lunchEnd = new Date(lunchIn);
        if (currentTime >= lunchStart && currentTime < lunchEnd) {
          currentTime.setMinutes(currentTime.getMinutes() + 1);
          continue; // Skip este minuto - está en almuerzo
        }
      }

      // Determinar si es hora nocturna
      let isNightHour = false;
      
      if (hour < NIGHT_END_HOUR) {
        // Antes de las 6 AM - siempre nocturno
        isNightHour = true;
      } else if (nightStartsAfterTolerance) {
        // Si excedió tolerancia (sale después de 7:02 PM), nocturno desde las 7:02 PM
        if (hour > NIGHT_START_HOUR) {
          isNightHour = true;
        } else if (hour === NIGHT_START_HOUR && currentTime.getMinutes() >= NIGHT_START_MINUTE) {
          isNightHour = true;
        }
      }
      // Si no excedió tolerancia, todo entre 6 AM y hora de salida es diurno

      if (isNightHour) {
        nightMinutes++;
      } else {
        dayMinutes++;
      }

      currentTime.setMinutes(currentTime.getMinutes() + 1);
    }

    return {
      dayHours: dayMinutes / 60,
      nightHours: nightMinutes / 60,
      totalHours: (dayMinutes + nightMinutes) / 60
    };
  };

  const calculateLunchTime = (entry: TimeEntry): number => {
    const lunchBreak = entry.breaks.find(b => b.break_type === 'lunch');
    if (lunchBreak && lunchBreak.break_duration_minutes) {
      return lunchBreak.break_duration_minutes / 60;
    }
    return 0;
  };

  const generateDayRecords = (userId: number): DayRecord[] => {
    if (!startDate || !endDate) return [];
    
    // VALIDACIÓN: Verificar que las fechas sean válidas
    if (!isValidDate(startDate) || !isValidDate(endDate)) {
      console.error('Invalid date range:', { startDate, endDate });
      alert(ERROR_MESSAGES.INVALID_DATE);
      return [];
    }

    const records: DayRecord[] = [];
    // Parsear fechas manualmente para evitar problemas de zona horaria
    const [startYear, startMonth, startDay] = startDate.split('-').map(Number);
    const [endYear, endMonth, endDay] = endDate.split('-').map(Number);
    const currentDate = new Date(startYear, startMonth - 1, startDay);
    const endDateObj = new Date(endYear, endMonth - 1, endDay);
    
    // VALIDACIÓN: Verificar que la fecha inicial sea antes o igual a la final
    if (currentDate > endDateObj) {
      console.error('Invalid date range: start after end');
      alert(ERROR_MESSAGES.INVALID_DATE);
      return [];
    }
    
    const currentYear = new Date().getFullYear();
    const holidays = [
      ...getColombianHolidays(currentYear - 1),
      ...getColombianHolidays(currentYear),
      ...getColombianHolidays(currentYear + 1)
    ];

    const userEntries = timeEntries.filter(e => e.user_id === userId);
    const userAbsences = absences.filter(a => a.user_id === userId);
    
    // Helper para obtener horas programadas por día para este usuario específico
    const getScheduledHoursForDay = (dayOfWeek: string): number => {
      const customRates = userRates[userId];
      if (!customRates) return scheduledHours[dayOfWeek as keyof ScheduledHours] || 0;
      
      const dayMap: Record<string, keyof HourlyRates> = {
        'lunes': 'scheduledHoursLunes',
        'martes': 'scheduledHoursMartes',
        'miércoles': 'scheduledHoursMiercoles',
        'jueves': 'scheduledHoursJueves',
        'viernes': 'scheduledHoursViernes',
        'sábado': 'scheduledHoursSabado',
        'domingo': 'scheduledHoursDomingo'
      };
      
      const key = dayMap[dayOfWeek.toLowerCase()];
      const customValue = key ? customRates[key] : undefined;
      
      // Si tiene valor personalizado, usarlo; si no, usar global
      return customValue !== undefined && customValue !== null 
        ? customValue 
        : scheduledHours[dayOfWeek as keyof ScheduledHours] || 0;
    };

    while (currentDate <= endDateObj) {
      const dateStr = currentDate.toISOString().split('T')[0];
      const dayOfWeek = getDayOfWeek(currentDate);
      const holidayInfo = isHoliday(currentDate, holidays);
      
      const dayEntries = userEntries.filter(e => e.entry_date === dateStr);
      const entry = dayEntries[0];
      const absence = userAbsences.find(a => a.absence_date === dateStr);

      let record: DayRecord;

      if (entry && entry.clock_out_at) {
        const lunchTime = calculateLunchTime(entry);
        const lunchBreak = entry.breaks.find(b => b.break_type === 'lunch');
        
        const scheduledHoursForDay = getScheduledHoursForDay(dayOfWeek);
        
        // Calcular horas diurnas y nocturnas
        const { dayHours, nightHours, totalHours } = calculateDayNightHours(
          entry.clock_in_at,
          entry.clock_out_at,
          lunchBreak?.break_start_at || null,
          lunchBreak?.break_end_at || null
        );
        
        const workedHours = totalHours;
        // Si es domingo o festivo, las horas extras normales no aplican
        // En su lugar, todas las horas son dominicales/festivas con recargo 75%
        const isSunday = dayOfWeek === 'domingo';
        const isDominical = isSunday || !!holidayInfo;
        const extraHours = isDominical ? 0 : Math.max(0, workedHours - scheduledHoursForDay);
        const dominicalHours = isDominical ? workedHours : 0;

        record = {
          date: dateStr,
          dayOfWeek,
          clockIn: entry.clock_in_at,
          lunchOut: lunchBreak?.break_start_at || null,
          lunchIn: lunchBreak?.break_end_at || null,
          clockOut: entry.clock_out_at,
          lunchTime,
          workedHours,
          dayHours,
          nightHours,
          scheduledHours: isDominical ? 0 : scheduledHoursForDay, // Domingos/festivos = 0h programadas
          extraHours,
          dominicalHours,
          noveltyType: holidayInfo ? 'Festivo' : (isSunday ? 'Festivo' : 'Normal'),
          observations: isSunday ? 'Domingo trabajado' : '',
          status: 'Completo',
          isHoliday: !!holidayInfo || isSunday,
          holidayName: holidayInfo?.name || (isSunday ? 'Domingo' : undefined),
          entry
        };
      } else if (entry && !entry.clock_out_at) {
        const scheduledHoursForDay = getScheduledHoursForDay(dayOfWeek);
        const isSunday = dayOfWeek === 'domingo';
        const isDominical = isSunday || !!holidayInfo;
        
        record = {
          date: dateStr,
          dayOfWeek,
          clockIn: entry.clock_in_at,
          lunchOut: null,
          lunchIn: null,
          clockOut: null,
          lunchTime: 0,
          workedHours: 0,
          dayHours: 0,
          nightHours: 0,
          scheduledHours: isDominical ? 0 : scheduledHoursForDay, // Domingos/festivos = 0h programadas
          extraHours: 0,
          dominicalHours: 0,
          noveltyType: 'Normal',
          observations: 'Jornada sin cerrar',
          status: 'Incompleto',
          isHoliday: !!holidayInfo,
          holidayName: holidayInfo?.name,
          entry
        };
      } else if (absence) {
        let noveltyType: NoveltyType = 'Normal';
        if (absence.reason?.toLowerCase().includes('festivo')) {
          noveltyType = 'Festivo';
        } else if (Number(absence.is_justified) === 1 && Number(absence.deducts_hours) === 0) {
          noveltyType = 'Ausencia remunerada';
        } else if (Number(absence.deducts_hours) === 1) {
          noveltyType = 'Ausencia no remunerada';
        } else if (absence.reason?.toLowerCase().includes('incapacidad')) {
          noveltyType = 'Incapacidad';
        } else if (absence.reason?.toLowerCase().includes('permiso')) {
          noveltyType = 'Permiso';
        } else if (absence.reason?.toLowerCase().includes('vacaciones')) {
          noveltyType = 'Vacaciones';
        }

        const scheduledHoursForDay = getScheduledHoursForDay(dayOfWeek);
        const isSunday = dayOfWeek === 'domingo';
        const isDominical = isSunday || !!holidayInfo;
        
        // CORRECCIÓN DEFINITIVA para ausencias:
        // - Ausencia REMUNERADA (deducts_hours=0): workedHours = hours_to_deduct (suma como si trabajó)
        // - Ausencia NO REMUNERADA (deducts_hours=1): workedHours = 0 (no trabajó), scheduledHours = normal
        //   Esto hace que el balance = totalTrabajado - totalProgramado sea menor,
        //   reduciendo las horas extras proporcionalmente
        // NOTA: Usar Number() para manejar casos donde deducts_hours viene como string "1" o "0"
        const isUnpaidAbsence = Number(absence.deducts_hours) === 1;
        const workedHours = isUnpaidAbsence ? 0 : Number(absence.hours_to_deduct) || 0;
        
        // Para ausencia NO remunerada: las horas programadas SÍ cuentan (debía trabajar)
        // pero las horas trabajadas son 0, así el balance se reduce correctamente

        record = {
          date: dateStr,
          dayOfWeek,
          clockIn: null,
          lunchOut: null,
          lunchIn: null,
          clockOut: null,
          lunchTime: 0,
          workedHours,
          dayHours: workedHours > 0 ? workedHours : 0,
          nightHours: 0,
          scheduledHours: isDominical ? 0 : scheduledHoursForDay, // Solo domingos/festivos = 0h, ausencias no remuneradas SÍ cuentan
          extraHours: 0,
          dominicalHours: 0,
          noveltyType,
          observations: absence.reason || '',
          status: 'Sin registro',
          isHoliday: !!holidayInfo,
          holidayName: holidayInfo?.name,
          absence
        };
      } else if (holidayInfo && (dayOfWeek !== 'domingo')) {
        record = {
          date: dateStr,
          dayOfWeek,
          clockIn: null,
          lunchOut: null,
          lunchIn: null,
          clockOut: null,
          lunchTime: 0,
          workedHours: 8,
          dayHours: 8,
          nightHours: 0,
          scheduledHours: 0, // Festivo = 0h programadas
          extraHours: 0,
          dominicalHours: 0,
          noveltyType: 'Festivo',
          observations: holidayInfo.name,
          status: 'Sin registro',
          isHoliday: true,
          holidayName: holidayInfo.name
        };
      } else if (dayOfWeek !== 'domingo') {
        const scheduledHoursForDay = getScheduledHoursForDay(dayOfWeek);
        
        record = {
          date: dateStr,
          dayOfWeek,
          clockIn: null,
          lunchOut: null,
          lunchIn: null,
          clockOut: null,
          lunchTime: 0,
          workedHours: 0,
          dayHours: 0,
          nightHours: 0,
          scheduledHours: scheduledHoursForDay,
          extraHours: 0,
          dominicalHours: 0,
          noveltyType: 'Normal',
          observations: '',
          status: 'Sin registro',
          isHoliday: false
        };
      } else {
        // Este es el caso de domingo sin registro
        record = {
          date: dateStr,
          dayOfWeek,
          clockIn: null,
          lunchOut: null,
          lunchIn: null,
          clockOut: null,
          lunchTime: 0,
          workedHours: 0,
          dayHours: 0,
          nightHours: 0,
          scheduledHours: 0,
          extraHours: 0,
          dominicalHours: 0,
          noveltyType: 'Normal',
          observations: 'Domingo',
          status: 'Sin registro',
          isHoliday: false
        };
      }

      records.push(record);
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return records;
  };

  const filteredRecords = useMemo(() => {
    if (selectedUserId === 0) return [];
    
    let records = generateDayRecords(selectedUserId);

    if (noveltyFilter) {
      records = records.filter(r => r.noveltyType === noveltyFilter);
    }

    if (statusFilter) {
      records = records.filter(r => r.status === statusFilter);
    }

    if (showOnlyExtra) {
      records = records.filter(r => r.extraHours > 0);
    }

    return records;
  }, [selectedUserId, timeEntries, absences, startDate, endDate, noveltyFilter, statusFilter, showOnlyExtra, scheduledHours, userRates]);

  // Agrupar registros por semana
  const recordsByWeek = useMemo(() => {
    if (filteredRecords.length === 0) return [];

    const weeks: { weekNumber: number; weekStart: string; weekEnd: string; records: DayRecord[] }[] = [];
    
    filteredRecords.forEach(record => {
      const recordDate = new Date(record.date + 'T12:00:00');
      const dayOfWeek = recordDate.getDay(); // 0 = domingo, 1 = lunes, etc
      
      // Calcular el lunes de la semana (inicio de semana)
      const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const weekStart = new Date(recordDate);
      weekStart.setDate(recordDate.getDate() + mondayOffset);
      
      // Calcular el domingo de la semana (fin de semana)
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);
      
      const weekStartStr = weekStart.toISOString().split('T')[0];
      const weekEndStr = weekEnd.toISOString().split('T')[0];
      
      // Buscar si ya existe esta semana
      let week = weeks.find(w => w.weekStart === weekStartStr);
      
      if (!week) {
        week = {
          weekNumber: weeks.length + 1,
          weekStart: weekStartStr,
          weekEnd: weekEndStr,
          records: []
        };
        weeks.push(week);
      }
      
      week.records.push(record);
    });
    
    return weeks;
  }, [filteredRecords]);

  // Paginación - Ahora por semanas
  const totalPages = Math.ceil(recordsByWeek.length / recordsPerPage);
  const indexOfLastWeek = currentPage * recordsPerPage;
  const indexOfFirstWeek = indexOfLastWeek - recordsPerPage;
  const currentWeeks = recordsByWeek.slice(indexOfFirstWeek, indexOfLastWeek);

  // Reset página cuando cambian filtros
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedUserId, startDate, endDate, noveltyFilter, statusFilter, showOnlyExtra]);

  // Inicializar semanas seleccionadas cuando cambian los datos
  useEffect(() => {
    if (recordsByWeek.length > 0) {
      const allWeekNumbers = new Set(recordsByWeek.map(w => w.weekNumber));
      setSelectedWeeks(allWeekNumbers);
    }
  }, [recordsByWeek]);

  const handlePageChange = (pageNumber: number) => {
    setCurrentPage(pageNumber);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // FUNCIÓN CENTRALIZADA para calcular horas extras por tipo (diurna/nocturna)
  // Esta función garantiza que tabla, PDF y Excel usen EXACTAMENTE la misma lógica
  const calculateExtraHoursByType = (record: DayRecord): ExtraHoursByType => {
    let extraDayHours = 0;
    let extraNightHours = 0;
    
    // CASO 1: Horas dominicales (domingos/festivos)
    if (record.dominicalHours > 0) {
      // Las dominicales también tienen componente diurno/nocturno
      extraDayHours = record.dayHours;
      extraNightHours = record.nightHours;
    }
    // CASO 2: Horas extras normales (días de semana)
    else if (record.extraHours > 0) {
      if (record.nightHours > 0) {
        // Hay horas nocturnas trabajadas
        const remainingDayHours = Math.max(0, record.dayHours - record.scheduledHours);
        
        if (remainingDayHours > 0) {
          // Horas diurnas después de las programadas = extras diurnas
          extraDayHours = remainingDayHours;
          // Todas las nocturnas son extras
          extraNightHours = record.nightHours;
        } else {
          // Las programadas cubrieron las diurnas, las extras vienen de nocturnas
          extraNightHours = Math.min(record.nightHours, record.extraHours);
          extraDayHours = record.extraHours - extraNightHours;
        }
      } else {
        // No hay nocturnas, todas las extras son diurnas
        extraDayHours = record.extraHours;
      }
    }
    
    return { extraDayHours, extraNightHours };
  };

  const totals = useMemo((): Totals => {
    const base = filteredRecords.reduce((acc, record) => ({
      workedHours: acc.workedHours + record.workedHours,
      dayHours: acc.dayHours + record.dayHours,
      nightHours: acc.nightHours + record.nightHours,
      scheduledHours: acc.scheduledHours + record.scheduledHours,
      extraHours: acc.extraHours + record.extraHours,
      dominicalHours: acc.dominicalHours + record.dominicalHours,
      lunchTime: acc.lunchTime + record.lunchTime,
      holidays: acc.holidays + (record.isHoliday ? 1 : 0),
      absences: acc.absences + (record.status === 'Sin registro' && record.absence ? 1 : 0)
    }), {
      workedHours: 0,
      dayHours: 0,
      nightHours: 0,
      scheduledHours: 0,
      extraHours: 0,
      dominicalHours: 0,
      lunchTime: 0,
      holidays: 0,
      absences: 0
    });

    // NUEVO CÁLCULO: Considerar horas faltantes
    // Total programado en el período (solo días que no son domingo/festivo)
    // Ahora que domingos/festivos ya tienen scheduledHours=0, simplemente sumar todo
    const totalScheduledInPeriod = filteredRecords
      .reduce((sum, r) => sum + r.scheduledHours, 0);
    
    // Total trabajado en días normales (excluir dominicales/festivos)
    const totalWorkedNormalDays = filteredRecords
      .filter(r => r.dominicalHours === 0)
      .reduce((sum, r) => sum + r.workedHours, 0);
    
    // Diferencia: puede ser positiva (extras) o negativa (faltantes)
    const hoursBalance = totalWorkedNormalDays - totalScheduledInPeriod;

    // CÁLCULO CORRECTO DE HORAS EXTRAS POR TIPO
    // Solo contar extras si el balance general es positivo
    let totalExtraDayHours = 0;
    let totalExtraNightHours = 0;
    
    if (hoursBalance > 0) {
      // Primero calcular las extras brutas de cada día
      let rawExtraDayHours = 0;
      let rawExtraNightHours = 0;
      
      filteredRecords.forEach(record => {
        const { extraDayHours, extraNightHours } = calculateExtraHoursByType(record);
        rawExtraDayHours += extraDayHours;
        rawExtraNightHours += extraNightHours;
      });
      
      const rawTotalExtras = rawExtraDayHours + rawExtraNightHours;
      
      // CORRECCIÓN: Si las extras brutas exceden el balance real, ajustar
      // Las horas faltantes (por ausencias no remuneradas) se descuentan primero de diurnas
      if (rawTotalExtras <= hoursBalance) {
        // El balance cubre todas las extras - usar las brutas
        totalExtraDayHours = rawExtraDayHours;
        totalExtraNightHours = rawExtraNightHours;
      } else {
        // El balance NO cubre todas las extras - ajustar
        // Las extras reales = hoursBalance (lo que realmente excede las horas programadas)
        const realExtras = hoursBalance;
        
        // Descontar primero de las extras diurnas
        if (realExtras >= rawExtraNightHours) {
          // Hay suficiente balance para todas las nocturnas + algo de diurnas
          totalExtraNightHours = rawExtraNightHours;
          totalExtraDayHours = realExtras - rawExtraNightHours;
        } else {
          // El balance no cubre ni siquiera todas las nocturnas
          totalExtraNightHours = realExtras;
          totalExtraDayHours = 0;
        }
      }
    }
    // Si hoursBalance <= 0, no hay extras (hay faltantes o está justo)
    
    // Usar tarifas personalizadas del usuario si existen, sino usar globales
    const userSpecificRates = selectedUserId > 0 ? userRates[selectedUserId] : null;
    const effectiveRates = userSpecificRates || hourlyRates;
    
    const extraDayValue = Math.round(totalExtraDayHours * effectiveRates.extraDayRate);
    const extraNightValue = Math.round(totalExtraNightHours * effectiveRates.extraNightRate);
    // Horas dominicales tienen recargo del 75% - SOLO si cumplió con las horas programadas
    const dominicalValue = hoursBalance > 0 ? Math.round(base.dominicalHours * effectiveRates.holidayRate) : 0;
    const totalExtraValue = extraDayValue + extraNightValue + dominicalValue;

    return {
      ...base,
      extraDayHours: totalExtraDayHours,
      extraNightHours: totalExtraNightHours,
      extraDayValue,
      extraNightValue,
      dominicalValue,
      totalExtraValue,
      effectiveRates,
      hoursBalance,
      scheduledHoursInPeriod: totalScheduledInPeriod,
      workedNormalDays: totalWorkedNormalDays
    };
  }, [filteredRecords, hourlyRates, userRates, selectedUserId]);

  // Función para determinar la quincena a la que pertenece un rango de fechas
  const getFortnightFromDates = (firstDate: string, lastDate: string): { start: string; end: string } | null => {
    if (!firstDate || !lastDate) return null;
    
    const first = new Date(firstDate);
    const last = new Date(lastDate);
    const year = first.getFullYear();
    const month = first.getMonth();
    
    // Determinar si es primera o segunda quincena basado en la fecha final
    const lastDay = last.getDate();
    
    if (lastDay <= 15) {
      // Primera quincena (1-15)
      return {
        start: `${year}-${String(month + 1).padStart(2, '0')}-01`,
        end: `${year}-${String(month + 1).padStart(2, '0')}-15`
      };
    } else {
      // Segunda quincena (16-fin de mes)
      const endOfMonth = new Date(year, month + 1, 0).getDate();
      return {
        start: `${year}-${String(month + 1).padStart(2, '0')}-16`,
        end: `${year}-${String(month + 1).padStart(2, '0')}-${String(endOfMonth).padStart(2, '0')}`
      };
    }
  };

  // Estado para el botón de liquidar
  const [isLiquidating, setIsLiquidating] = useState(false);

  // Función para liquidar manualmente
  const handleLiquidar = async () => {
    if (selectedUserId <= 0 || filteredRecords.length === 0) {
      alert('Seleccione un usuario con registros para liquidar');
      return;
    }
    
    setIsLiquidating(true);
    try {
      const firstDate = filteredRecords[0]?.date;
      const lastDate = filteredRecords[filteredRecords.length - 1]?.date;
      
      // Determinar la quincena estándar (1-15 o 16-fin de mes)
      const fortnight = getFortnightFromDates(firstDate, lastDate);
      if (!fortnight) {
        alert('No se pudo determinar el periodo de liquidación');
        setIsLiquidating(false);
        return;
      }
      
      const response = await fetch('/api/nomina/guardar-liquidacion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: selectedUserId,
          startDate: fortnight.start,
          endDate: fortnight.end,
          horasProgramadas: totals.scheduledHoursInPeriod,
          horasTrabajadas: totals.workedNormalDays,
          horasBalance: totals.hoursBalance,
          horasExtraDiurnas: totals.extraDayHours,
          horasExtraNocturnas: totals.extraNightHours,
          valorExtraDiurnas: totals.extraDayValue,
          valorExtraNocturnas: totals.extraNightValue,
          valorDominicales: totals.dominicalValue,
          totalExtras: totals.totalExtraValue
        })
      });
      
      if (response.ok) {
        alert('Liquidación guardada exitosamente');
      } else {
        alert('Error al guardar la liquidación');
      }
    } catch (error) {
      console.error('Error guardando liquidación:', error);
      alert('Error al guardar la liquidación');
    } finally {
      setIsLiquidating(false);
    }
  };

  // Formato 12 horas AM/PM
  const formatTime12h = (isoString: string | null): string => {
    if (!isoString) return '-';
    const date = new Date(isoString);
    return date.toLocaleTimeString('es-CO', { 
      hour: 'numeric', 
      minute: '2-digit', 
      hour12: true 
    }).toUpperCase();
  };

  const formatHours = (hours: number): string => {
    if (hours === 0) return '0h';
    const isNegative = hours < 0;
    const absHours = Math.abs(hours);
    const h = Math.floor(absHours);
    const m = Math.round((absHours - h) * 60);
    const sign = isNegative ? '-' : '';
    if (m === 0) return `${sign}${h}h`;
    return `${sign}${h}h ${m}m`;
  };

  const formatMoney = (value: number): string => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(value);
  };

  const formatDate = (dateStr: string): string => {
    // Parsear fecha manualmente para evitar problemas de zona horaria
    const [year, month, day] = dateStr.split('-');
    return `${day}/${month}/${year}`;
  };

  const handleEditRecord = (record: DayRecord) => {
    setEditingRecord(record);
  };

  const handleNavigateDay = (direction: 'prev' | 'next') => {
    if (!editingRecord) return;
    
    const currentDate = new Date(editingRecord.date + 'T12:00:00');
    const newDate = new Date(currentDate);
    
    if (direction === 'prev') {
      newDate.setDate(newDate.getDate() - 1);
    } else {
      newDate.setDate(newDate.getDate() + 1);
    }
    
    const newDateStr = newDate.toISOString().split('T')[0];
    
    // Buscar el registro del nuevo día en los registros filtrados
    const newRecord = filteredRecords.find(r => r.date === newDateStr);
    
    if (newRecord) {
      setEditingRecord(newRecord);
    } else {
      // Si no existe registro, crear uno vacío para ese día
      const dayOfWeek = getDayOfWeek(newDate);
      const holidayInfo = isHoliday(newDate, [
        ...getColombianHolidays(newDate.getFullYear() - 1),
        ...getColombianHolidays(newDate.getFullYear()),
        ...getColombianHolidays(newDate.getFullYear() + 1)
      ]);
      
      const emptyRecord: DayRecord = {
        date: newDateStr,
        dayOfWeek,
        clockIn: null,
        lunchOut: null,
        lunchIn: null,
        clockOut: null,
        lunchTime: 0,
        workedHours: 0,
        dayHours: 0,
        nightHours: 0,
        scheduledHours: scheduledHours[dayOfWeek as keyof ScheduledHours] || 0,
        extraHours: 0,
        dominicalHours: 0,
        noveltyType: holidayInfo ? 'Festivo' : 'Normal',
        observations: holidayInfo ? holidayInfo.name : '',
        status: 'Sin registro',
        isHoliday: !!holidayInfo,
        holidayName: holidayInfo?.name
      };
      
      setEditingRecord(emptyRecord);
    }
  };

  const handleDeleteDay = async () => {
    try {
      if (!editingRecord || selectedUserId === 0) {
        throw new Error(ERROR_MESSAGES.NO_RECORD_TO_DELETE);
      }
      
      const response = await fetch('/api/jornada-laboral/delete-day', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: selectedUserId,
          date: editingRecord.date
        })
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Error al borrar');
      }
      
      // Recargar datos
      await loadData();
    } catch (error) {
      console.error('Error deleting day:', error);
      throw error; // Re-lanzar para que el modal lo maneje
    }
  };

  const handleSaveDay = async (data: EditDayData) => {
    try {
      if (selectedUserId === 0) throw new Error(ERROR_MESSAGES.NO_USER_SELECTED);

      const userName = selectedUserId === -1 
        ? operarioCtpName 
        : users.find(u => u.id === selectedUserId)?.name || '';

      const response = await fetch('/api/jornada-laboral/edit-day', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: selectedUserId,
          user_name: userName,
          ...data
        })
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Error al guardar');
      }
      
      // Recargar datos
      const [entriesRes, absencesRes] = await Promise.all([
        fetch('/api/time-entries'),
        fetch('/api/absences')
      ]);
      if (entriesRes.ok) setTimeEntries(await entriesRes.json());
      if (absencesRes.ok) setAbsences(await absencesRes.json());
    } catch (error) {
      console.error('Error saving day:', error);
      throw error; // Re-lanzar para que el modal lo maneje
    }
  };

  const getStatusBadgeClass = (status: string): string => {
    switch (status) {
      case 'Completo': return 'bg-green-100 text-green-800';
      case 'Incompleto': return 'bg-yellow-100 text-yellow-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getNoveltyBadgeClass = (novelty: string): string => {
    switch (novelty) {
      case 'Festivo': return 'bg-purple-100 text-purple-800';
      case 'Ausencia remunerada': return 'bg-blue-100 text-blue-800';
      case 'Ausencia no remunerada': return 'bg-red-100 text-red-800';
      case 'Incapacidad': return 'bg-orange-100 text-orange-800';
      case 'Permiso': return 'bg-cyan-100 text-cyan-800';
      case 'Vacaciones': return 'bg-teal-100 text-teal-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getFortnight = (start: string, end: string): string => {
    const startDate = new Date(start);
    const endDate = new Date(end);
    const startDay = startDate.getDate();
    const endDay = endDate.getDate();
    
    const monthName = startDate.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
    
    if (startDay === 1 && endDay === 15) {
      return `Primera Quincena de ${monthName}`;
    } else if (startDay === 16) {
      return `Segunda Quincena de ${monthName}`;
    } else {
      return `Período del ${formatDate(start)} al ${formatDate(end)}`;
    }
  };

  const getImageBase64 = async (url: string): Promise<string> => {
    try {
      const response = await fetch(url, { 
        mode: 'cors',
        cache: 'force-cache'
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const blob = await response.blob();
      
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = reader.result as string;
          resolve(result);
        };
        reader.onerror = () => {
          reject(new Error('Failed to read image'));
        };
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      console.error('Error loading image:', error);
      throw error;
    }
  };

  const toggleWeekSelection = (weekNumber: number) => {
    setSelectedWeeks(prev => {
      const newSet = new Set(prev);
      if (newSet.has(weekNumber)) {
        newSet.delete(weekNumber);
      } else {
        newSet.add(weekNumber);
      }
      return newSet;
    });
  };

  const selectAllWeeks = () => {
    const allWeekNumbers = new Set(recordsByWeek.map(w => w.weekNumber));
    setSelectedWeeks(allWeekNumbers);
  };

  const deselectAllWeeks = () => {
    setSelectedWeeks(new Set());
  };

  const generatePDF = async () => {
    if (filteredRecords.length === 0) {
      showError(ERROR_MESSAGES.NO_RECORDS);
      return;
    }

    if (selectedWeeks.size === 0) {
      showError('Seleccione al menos una semana para generar el PDF');
      return;
    }

    if (isGeneratingPDF) return;
    
    setIsGeneratingPDF(true);
    info('Generando PDF...');

    try {
      const doc = new jsPDF('p', 'mm', 'letter');
      const pageWidth = doc.internal.pageSize.width;
      const pageHeight = doc.internal.pageSize.height;
      const margin = 12;
      const pdfEmployeeName = selectedUserId === -1 ? operarioCtpName : (selectedUser?.name || 'N/A');
      const primaryColor: [number, number, number] = [41, 98, 255]; // Azul institucional
      const darkText: [number, number, number] = [33, 33, 33];
      
      // ========================================
      // 1) ENCABEZADO PROFESIONAL COMPACTO
      // ========================================
      
      // Logo (más pequeño)
      if (companySettings?.logo_url) {
        try {
          const logoBase64 = await getImageBase64(companySettings.logo_url);
          const format = logoBase64.includes('data:image/png') ? 'PNG' : 'JPEG';
          doc.addImage(logoBase64, format, margin, 8, 18, 18);
        } catch (error) {
          console.error('Failed to load logo:', error);
        }
      }
      
      // Empresa y título
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...darkText);
      doc.text(companySettings?.company_name || 'PUNTOGRAF', margin + 22, 14);
      
      doc.setFontSize(14);
      doc.setTextColor(...primaryColor);
      doc.text('JORNADA LABORAL', margin + 22, 22);
      
      // Info derecha: Empleado, Período, Fecha generación
      doc.setFontSize(8);
      doc.setTextColor(...darkText);
      doc.setFont('helvetica', 'bold');
      doc.text('Empleado:', pageWidth - margin - 70, 10);
      doc.setFont('helvetica', 'normal');
      doc.text(pdfEmployeeName, pageWidth - margin - 45, 10);
      
      doc.setFont('helvetica', 'bold');
      doc.text('Período:', pageWidth - margin - 70, 15);
      doc.setFont('helvetica', 'normal');
      doc.text(`${formatDate(startDate)} - ${formatDate(endDate)}`, pageWidth - margin - 45, 15);
      
      doc.setFont('helvetica', 'bold');
      doc.text('Generado:', pageWidth - margin - 70, 20);
      doc.setFont('helvetica', 'normal');
      doc.text(new Date().toLocaleDateString('es-CO'), pageWidth - margin - 45, 20);
      
      // Línea separadora
      doc.setDrawColor(...primaryColor);
      doc.setLineWidth(0.5);
      doc.line(margin, 28, pageWidth - margin, 28);
      
      // ========================================
      // 2) RESUMEN PRINCIPAL (LO MÁS IMPORTANTE ARRIBA)
      // ========================================
      
      let currentY = 33;
      
      // Fondo del resumen
      doc.setFillColor(245, 247, 250);
      doc.roundedRect(margin, currentY, pageWidth - margin * 2, 28, 2, 2, 'F');
      
      // Título del resumen
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...primaryColor);
      doc.text('RESUMEN DEL PERÍODO', margin + 4, currentY + 5);
      
      // Calcular anchos de columnas para el resumen (6 columnas)
      const summaryWidth = (pageWidth - margin * 2 - 8) / 6;
      const summaryStartX = margin + 4;
      const summaryValueY = currentY + 14;
      const summaryLabelY = currentY + 22;
      
      // Datos del resumen
      const summaryData = [
        { value: formatHours(totals.workedHours), label: 'Total Laborado', color: darkText },
        { value: formatHours(totals.extraDayHours), label: 'Extra Diurna', color: [180, 130, 0] as [number, number, number] },
        { value: formatHours(totals.extraNightHours), label: 'Extra Nocturna', color: [75, 0, 130] as [number, number, number] },
        { value: formatHours(totals.dominicalHours), label: 'Dominical/Fest.', color: [128, 0, 128] as [number, number, number] },
        { value: formatHours(totals.extraHours), label: 'Total Extras', color: [200, 80, 0] as [number, number, number] },
        { value: formatMoney(totals.totalExtraValue), label: 'TOTAL LIQUIDADO', color: [0, 128, 0] as [number, number, number] }
      ];
      
      summaryData.forEach((item, idx) => {
        const x = summaryStartX + idx * summaryWidth;
        
        // Valor grande
        doc.setFontSize(idx === 5 ? 11 : 10);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...item.color);
        doc.text(item.value, x + summaryWidth / 2, summaryValueY, { align: 'center' });
        
        // Etiqueta pequeña
        doc.setFontSize(6);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 100, 100);
        doc.text(item.label, x + summaryWidth / 2, summaryLabelY, { align: 'center' });
      });
      
      currentY += 32;
      
      // ========================================
      // 3) TABLA PRINCIPAL COMPACTA
      // ========================================
      
      // Solo mostrar días con datos (o resumir días sin datos)
      const tableData: any[] = [];
      
      // Filtrar solo las semanas seleccionadas
      const selectedWeeksData = recordsByWeek.filter(week => selectedWeeks.has(week.weekNumber));
      
      selectedWeeksData.forEach((week) => {
        // Calcular totales de la semana primero
        let weekTotals = {
          workedHours: 0,
          extraDayHours: 0,
          extraNightHours: 0,
          extraHours: 0,
          dominicalHours: 0,
          daysWithData: 0
        };
        
        week.records.forEach(record => {
          weekTotals.workedHours += record.workedHours;
          weekTotals.extraHours += record.extraHours;
          weekTotals.dominicalHours += record.dominicalHours;
          if (record.status === 'Completo' || record.workedHours > 0) {
            weekTotals.daysWithData++;
          }
          const { extraDayHours, extraNightHours } = calculateExtraHoursByType(record);
          weekTotals.extraDayHours += extraDayHours;
          weekTotals.extraNightHours += extraNightHours;
        });
        
        // Encabezado de semana con info de 44h
        // SANITIZADO: Usar solo texto ASCII para evitar caracteres corruptos en PDF
        const weekStatus = weekTotals.workedHours >= 44 
          ? `44h OK (${formatHours(weekTotals.workedHours)})` 
          : `Faltan ${formatHours(44 - weekTotals.workedHours)} para 44h`;
        
        // Sanitizar texto para PDF: eliminar caracteres de control y no imprimibles
        const sanitizeText = (text: string): string => {
          return text.replace(/[\u0000-\u001F\u007F-\u009F]/g, '').replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
        };
        
        const weekHeaderText = sanitizeText(`SEMANA ${week.weekNumber}: ${formatDate(week.weekStart)} al ${formatDate(week.weekEnd)} | ${weekStatus}`);
        
        tableData.push([
          {
            content: weekHeaderText,
            colSpan: 10,
            styles: {
              fillColor: primaryColor,
              textColor: [255, 255, 255],
              fontStyle: 'bold',
              halign: 'left',
              fontSize: 7,
              cellPadding: 2
            }
          }
        ]);
        
        // Solo registros con datos (Completo o con horas)
        week.records.forEach((record) => {
          // Mostrar solo días con registro o con horas
          if (record.status === 'Completo' || record.workedHours !== 0 || record.isHoliday) {
            const { extraDayHours, extraNightHours } = calculateExtraHoursByType(record);
            
            const row = [
              `${formatDate(record.date)} ${record.dayOfWeek.slice(0, 3).toUpperCase()}`,
              formatTime12h(record.clockIn),
              formatTime12h(record.lunchOut),
              formatTime12h(record.lunchIn),
              formatTime12h(record.clockOut),
              record.workedHours !== 0 ? formatHours(record.workedHours) : '-',
              extraDayHours > 0 ? formatHours(extraDayHours) : '-',
              extraNightHours > 0 ? formatHours(extraNightHours) : '-',
              record.dominicalHours > 0 ? formatHours(record.dominicalHours) : '-',
              record.observations ? record.observations.slice(0, 15) : ''
            ];
            tableData.push(row);
          }
        });
        
        // Subtotal de semana (más compacto)
        tableData.push([
          {
            content: `Subtotal S${week.weekNumber}`,
            styles: { fillColor: [230, 240, 255], fontStyle: 'bold', fontSize: 7 }
          },
          { content: '', styles: { fillColor: [230, 240, 255] } },
          { content: '', styles: { fillColor: [230, 240, 255] } },
          { content: '', styles: { fillColor: [230, 240, 255] } },
          { content: '', styles: { fillColor: [230, 240, 255] } },
          { content: formatHours(weekTotals.workedHours), styles: { fillColor: [230, 240, 255], fontStyle: 'bold', fontSize: 7 } },
          { content: formatHours(weekTotals.extraDayHours), styles: { fillColor: [255, 250, 230], fontStyle: 'bold', fontSize: 7 } },
          { content: formatHours(weekTotals.extraNightHours), styles: { fillColor: [240, 230, 255], fontStyle: 'bold', fontSize: 7 } },
          { content: formatHours(weekTotals.dominicalHours), styles: { fillColor: [250, 230, 250], fontStyle: 'bold', fontSize: 7 } },
          { content: '', styles: { fillColor: [230, 240, 255] } }
        ]);
      });

      // Tabla principal con columnas optimizadas
      autoTable(doc, {
        startY: currentY,
        head: [[
          'Fecha/Día', 'Entrada', 'Sal.Alm', 'Reg.Alm', 'Salida',
          'Hrs Trab.', 'Ext.Diur', 'Ext.Noct', 'Dom/Fest', 'Obs.'
        ]],
        body: tableData,
        headStyles: {
          fillColor: [60, 60, 60],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          fontSize: 6.5,
          cellPadding: 1.5
        },
        columnStyles: {
          0: { halign: 'left', cellWidth: 26 },
          1: { halign: 'center', cellWidth: 16 },
          2: { halign: 'center', cellWidth: 16 },
          3: { halign: 'center', cellWidth: 16 },
          4: { halign: 'center', cellWidth: 16 },
          5: { halign: 'right', cellWidth: 18, fontStyle: 'bold' },
          6: { halign: 'right', cellWidth: 18 },
          7: { halign: 'right', cellWidth: 18 },
          8: { halign: 'right', cellWidth: 18 },
          9: { halign: 'left', cellWidth: 24 }
        },
        styles: {
          fontSize: 6.5,
          cellPadding: 1.5,
          textColor: darkText,
          lineColor: [200, 200, 200],
          lineWidth: 0.1
        },
        margin: { left: margin, right: margin },
        didDrawPage: (data) => {
          // Pie de página en cada página
          doc.setFontSize(7);
          doc.setTextColor(120, 120, 120);
          doc.text(`${companySettings?.company_name || 'PUNTOGRAF'} - Jornada Laboral - ${pdfEmployeeName}`, margin, pageHeight - 8);
          doc.text(`Página ${data.pageNumber}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
        }
      });

      let finalY = ((doc as any).lastAutoTable?.finalY || 150) + 5;
      
      // ========================================
      // 4) VERIFICAR ESPACIO Y AGREGAR LIQUIDACIÓN
      // ========================================
      
      // Si no cabe la liquidación, agregar nueva página
      if (finalY > pageHeight - 70) {
        doc.addPage();
        finalY = 20;
      }
      
      // ========================================
      // 5) TABLA DE LIQUIDACIÓN CLARA
      // ========================================
      
      // Título
      doc.setFillColor(...primaryColor);
      doc.roundedRect(margin, finalY, pageWidth - margin * 2, 8, 1, 1, 'F');
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(255, 255, 255);
      doc.text('LIQUIDACIÓN DE HORAS EXTRAS', pageWidth / 2, finalY + 5.5, { align: 'center' });
      
      finalY += 10;

      // Tabla de liquidación
      autoTable(doc, {
        startY: finalY,
        head: [['Concepto', 'Horas', 'Tarifa/Hora', 'Valor Total']],
        body: [
          [
            'Hora Extra Diurna (+25%)',
            formatHours(totals.extraDayHours),
            formatMoney(totals.effectiveRates?.extraDayRate || hourlyRates.extraDayRate),
            { content: formatMoney(totals.extraDayValue), styles: { halign: 'right', fontStyle: 'bold' } }
          ],
          [
            'Hora Extra Nocturna (+75%)',
            formatHours(totals.extraNightHours),
            formatMoney(totals.effectiveRates?.extraNightRate || hourlyRates.extraNightRate),
            { content: formatMoney(totals.extraNightValue), styles: { halign: 'right', fontStyle: 'bold' } }
          ],
          [
            'Dominical/Festiva (+75%)',
            formatHours(totals.dominicalHours),
            formatMoney(totals.effectiveRates?.holidayRate || hourlyRates.holidayRate),
            { content: formatMoney(totals.dominicalValue), styles: { halign: 'right', fontStyle: 'bold' } }
          ]
        ],
        headStyles: {
          fillColor: [80, 80, 80],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          fontSize: 8
        },
        columnStyles: {
          0: { halign: 'left', cellWidth: 55 },
          1: { halign: 'center', cellWidth: 30 },
          2: { halign: 'right', cellWidth: 35 },
          3: { halign: 'right', cellWidth: 40 }
        },
        styles: {
          fontSize: 8,
          cellPadding: 3,
          textColor: darkText
        },
        margin: { left: margin + 10, right: margin + 10 }
      });
      
      const liquidacionY = ((doc as any).lastAutoTable?.finalY || finalY + 30) + 2;
      
      // Total grande destacado
      doc.setFillColor(0, 100, 0);
      doc.roundedRect(pageWidth / 2 - 50, liquidacionY, 100, 14, 2, 2, 'F');
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(255, 255, 255);
      doc.text('TOTAL LIQUIDADO', pageWidth / 2, liquidacionY + 5, { align: 'center' });
      doc.setFontSize(12);
      doc.text(formatMoney(totals.totalExtraValue), pageWidth / 2, liquidacionY + 11, { align: 'center' });

      // Guardar PDF
      const fortnight = getFortnight(startDate, endDate).replace(/\s+/g, '_');
      const filename = `Jornada_${pdfEmployeeName.replace(/\s+/g, '_')}_${fortnight}.pdf`;
      doc.save(filename);
      success('PDF generado correctamente');
    } catch (error) {
      console.error('Error generating PDF:', error);
      showError(ERROR_MESSAGES.PDF_GENERATION);
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const exportToExcel = async () => {
    if (filteredRecords.length === 0) {
      showError(ERROR_MESSAGES.NO_RECORDS);
      return;
    }

    if (isExportingExcel) return;
    
    setIsExportingExcel(true);
    info('Generando archivo Excel...');

    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Jornada Laboral');
      const selectedUser = users.find(u => u.id === selectedUserId);
    
    let currentRow = 1;

    // MEMBRETE - Logo y título
    worksheet.mergeCells(`A${currentRow}:J${currentRow}`);
    const titleRow = worksheet.getCell(`A${currentRow}`);
    titleRow.value = companySettings.company_name || 'PUNTOGRAF';
    titleRow.font = { bold: true, size: 14 };
    titleRow.alignment = { horizontal: 'center' };
    currentRow++;

    // Subtítulo del reporte
    worksheet.mergeCells(`A${currentRow}:J${currentRow}`);
    const subtitleRow = worksheet.getCell(`A${currentRow}`);
    subtitleRow.value = 'REPORTE JORNADA LABORAL';
    subtitleRow.font = { bold: true, size: 12 };
    subtitleRow.alignment = { horizontal: 'center' };
    currentRow++;
    currentRow++;

    // Información del empleado
    worksheet.mergeCells(`A${currentRow}:J${currentRow}`);
    const userRow = worksheet.getCell(`A${currentRow}`);
    const excelEmployeeName = selectedUserId === -1 ? operarioCtpName : (selectedUser?.name || 'N/A');
    const employeeCedula = selectedUserId === -1 ? 'N/A' : (selectedUser?.cedula || 'N/A');
    userRow.value = `Empleado: ${excelEmployeeName}     Cédula: ${employeeCedula}`;
    userRow.font = { size: 10, bold: true };
    userRow.alignment = { horizontal: 'left' };
    currentRow++;

    // Período y fecha de generación
    worksheet.mergeCells(`A${currentRow}:J${currentRow}`);
    const periodRow = worksheet.getCell(`A${currentRow}`);
    periodRow.value = `Período: ${getFortnight(startDate, endDate)}     Fecha: ${new Date().toLocaleDateString('es-CO')}`;
    periodRow.font = { size: 10 };
    periodRow.alignment = { horizontal: 'left' };
    currentRow++;
    currentRow++;

    // Encabezados de la tabla - SOLO LAS COLUMNAS SOLICITADAS
    const headers = [
      'Fecha', 'Día', 'Entrada', 'Sal. Almuerzo', 'Reg. Almuerzo', 'Salida',
      'H Extra Diurna', 'H Extra Nocturna', 'Total', 'Extra', 'H. Dominical'
    ];

    const headerRow = worksheet.getRow(currentRow);
    headers.forEach((header, index) => {
      const cell = headerRow.getCell(index + 1);
      cell.value = header;
      cell.font = { bold: true, size: 10 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };
    });
    currentRow++;

    // Datos de la tabla - SOLO LAS COLUMNAS SOLICITADAS
    filteredRecords.forEach((record) => {
      const row = worksheet.getRow(currentRow);
      
      // USAR FUNCIÓN CENTRALIZADA
      const { extraDayHours, extraNightHours } = calculateExtraHoursByType(record);
      
      const rowData = [
        formatDate(record.date),
        record.dayOfWeek.charAt(0).toUpperCase() + record.dayOfWeek.slice(1),
        formatTime12h(record.clockIn),
        formatTime12h(record.lunchOut),
        formatTime12h(record.lunchIn),
        formatTime12h(record.clockOut),
        formatHours(extraDayHours),
        formatHours(extraNightHours),
        formatHours(record.workedHours),
        formatHours(record.extraHours),
        formatHours(record.dominicalHours)
      ];

      rowData.forEach((value, colIndex) => {
        const cell = row.getCell(colIndex + 1);
        cell.value = value;
        cell.font = { size: 9 };
        cell.alignment = { 
          horizontal: 'center',
          vertical: 'middle'
        };
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      });
      
      currentRow++;
    });

    currentRow++;

    // Fila de totales - SOLO LAS COLUMNAS SOLICITADAS
    const totalsRow = worksheet.getRow(currentRow);
    const totalsData = [
      'TOTALES', '', '', '', '', '',
      formatHours(totals.extraDayHours),
      formatHours(totals.extraNightHours),
      formatHours(totals.workedHours),
      formatHours(totals.extraHours),
      formatHours(totals.dominicalHours)
    ];

    totalsData.forEach((value, index) => {
      const cell = totalsRow.getCell(index + 1);
      cell.value = value;
      cell.font = { bold: true, size: 10 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8E8E8' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = {
        top: { style: 'medium' },
        left: { style: 'thin' },
        bottom: { style: 'medium' },
        right: { style: 'thin' }
      };
    });
    currentRow++;
    currentRow++;

    // Ajustar anchos de columnas - SOLO LAS 10 COLUMNAS
    worksheet.columns = [
      { width: 12 },  // Fecha
      { width: 10 },  // Día
      { width: 12 },  // Entrada
      { width: 13 },  // Sal. Almuerzo
      { width: 13 },  // Reg. Almuerzo
      { width: 12 },  // Salida
      { width: 14 },  // H Extra Diurna
      { width: 15 },  // H Extra Nocturna
      { width: 12 },  // Total
      { width: 10 },  // Extra
      { width: 12 },  // H. Dominical
      { width: 10 },  // Total
      { width: 10 }   // Extra
    ];

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const fortnight = getFortnight(startDate, endDate).replace(/\s+/g, '_');
    const excelFileName = selectedUserId === -1 ? operarioCtpName : (selectedUser?.name || 'Empleado');
    a.download = `Jornada_${excelFileName.replace(/\s+/g, '_')}_${fortnight}.xlsx`;
    a.click();
    window.URL.revokeObjectURL(url);
    success('Archivo Excel generado correctamente');
    } catch (error) {
      console.error('Error exporting to Excel:', error);
      showError(ERROR_MESSAGES.EXCEL_GENERATION);
    } finally {
      setIsExportingExcel(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-600">Cargando...</div>
      </div>
    );
  }

  const selectedUser = users.find(u => u.id === selectedUserId);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-purple-50/20 to-indigo-50/30">
      {/* Toast notifications */}
      {toasts.map(toast => (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onClose={() => hideToast(toast.id)}
        />
      ))}
      
      {/* Modal de sesiones abiertas - Solo Admin */}
      {isAdmin && (
        <OpenSessionsModal
          isOpen={showOpenSessionsModal}
          onClose={() => setShowOpenSessionsModal(false)}
          onSessionClosed={() => {
            loadData();
          }}
        />
      )}

      {/* Modal de edición de jornada - Solo Admin */}
      {editingRecord && isAdmin && (
        <EditDayModal
          isOpen={!!editingRecord}
          onClose={() => setEditingRecord(null)}
          onSave={handleSaveDay}
          onNavigate={handleNavigateDay}
          onDelete={handleDeleteDay}
          date={editingRecord.date}
          dayOfWeek={editingRecord.dayOfWeek}
          clockIn={editingRecord.clockIn}
          lunchOut={editingRecord.lunchOut}
          lunchIn={editingRecord.lunchIn}
          clockOut={editingRecord.clockOut}
          observations={editingRecord.observations}
          userName={selectedUserId === -1 ? operarioCtpName : (selectedUser?.name || '')}
          isHoliday={editingRecord.isHoliday}
          holidayName={editingRecord.holidayName}
          currentNoveltyType={editingRecord.noveltyType}
        />
      )}

      {/* Modal de configuración de tarifas por usuario - Solo Admin */}
      {showRatesModal && isAdmin && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 p-4 pt-8">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            <div className="bg-blue-600 px-6 py-4 flex items-center justify-between rounded-t-lg">
              <h3 className="text-xl font-bold text-white flex items-center space-x-2">
                <Settings className="w-5 h-5" />
                <span>Tarifas por Usuario</span>
              </h3>
              <button
                onClick={() => {
                  setShowRatesModal(false);
                  setEditingUserRates(null);
                }}
                className="text-white hover:bg-blue-700 p-1 rounded transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1">
              {/* Tarifas por defecto (globales) */}
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-6">
                <h4 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
                  <Settings className="w-4 h-4" />
                  Tarifas por Defecto (Globales)
                </h4>
                <div className="grid grid-cols-5 gap-3 text-xs">
                  <div className="text-center">
                    <span className="block text-gray-500">Diurna</span>
                    <span className="font-semibold">${hourlyRates.dayRate.toLocaleString()}</span>
                  </div>
                  <div className="text-center">
                    <span className="block text-gray-500">Nocturna</span>
                    <span className="font-semibold">${hourlyRates.nightRate.toLocaleString()}</span>
                  </div>
                  <div className="text-center">
                    <span className="block text-gray-500">Extra D.</span>
                    <span className="font-semibold">${hourlyRates.extraDayRate.toLocaleString()}</span>
                  </div>
                  <div className="text-center">
                    <span className="block text-gray-500">Extra N.</span>
                    <span className="font-semibold">${hourlyRates.extraNightRate.toLocaleString()}</span>
                  </div>
                  <div className="text-center">
                    <span className="block text-gray-500">Festivo</span>
                    <span className="font-semibold">${hourlyRates.holidayRate.toLocaleString()}</span>
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  Los usuarios sin tarifas personalizadas usan estos valores.
                </p>
              </div>

              {/* Lista de usuarios con sus tarifas */}
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-gray-700">Tarifas por Usuario</h4>
                {users.filter(u => u.is_active).map(user => {
                  const customRates = userRates[user.id];
                  const isEditing = editingUserRates?.userId === user.id;
                  const displayRates = customRates || hourlyRates;
                  
                  return (
                    <div key={user.id} className={`border rounded-lg p-4 ${customRates ? 'border-blue-300 bg-blue-50' : 'border-gray-200 bg-white'}`}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-gray-800">{user.name}</span>
                          {customRates ? (
                            <span className="text-xs bg-blue-500 text-white px-2 py-0.5 rounded">Personalizado</span>
                          ) : (
                            <span className="text-xs bg-gray-400 text-white px-2 py-0.5 rounded">Por Defecto</span>
                          )}
                        </div>
                        {!isEditing && (
                          <div className="flex gap-2">
                            <button
                              onClick={() => setEditingUserRates({ 
                                userId: user.id, 
                                rates: customRates || { ...hourlyRates }
                              })}
                              className="text-xs px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700"
                            >
                              Editar
                            </button>
                            {customRates && (
                              <button
                                onClick={() => resetUserToDefaults(user.id)}
                                disabled={isSavingRates}
                                className="text-xs px-3 py-1 bg-gray-500 text-white rounded hover:bg-gray-600 disabled:opacity-50"
                              >
                                Usar Defecto
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      
                      {isEditing ? (
                        <div className="mt-3 space-y-3">
                          <div className="grid grid-cols-5 gap-3">
                            <div>
                              <label className="block text-xs text-gray-600 mb-1">Hora Diurna</label>
                              <input
                                type="number"
                                value={editingUserRates.rates.dayRate}
                                onChange={(e) => setEditingUserRates({
                                  ...editingUserRates,
                                  rates: { ...editingUserRates.rates, dayRate: Number(e.target.value) }
                                })}
                                className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-gray-600 mb-1">Hora Nocturna</label>
                              <input
                                type="number"
                                value={editingUserRates.rates.nightRate}
                                onChange={(e) => setEditingUserRates({
                                  ...editingUserRates,
                                  rates: { ...editingUserRates.rates, nightRate: Number(e.target.value) }
                                })}
                                className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-gray-600 mb-1">Extra Diurna</label>
                              <input
                                type="number"
                                value={editingUserRates.rates.extraDayRate}
                                onChange={(e) => setEditingUserRates({
                                  ...editingUserRates,
                                  rates: { ...editingUserRates.rates, extraDayRate: Number(e.target.value) }
                                })}
                                className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-gray-600 mb-1">Extra Nocturna</label>
                              <input
                                type="number"
                                value={editingUserRates.rates.extraNightRate}
                                onChange={(e) => setEditingUserRates({
                                  ...editingUserRates,
                                  rates: { ...editingUserRates.rates, extraNightRate: Number(e.target.value) }
                                })}
                                className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-gray-600 mb-1">Festivo</label>
                              <input
                                type="number"
                                value={editingUserRates.rates.holidayRate}
                                onChange={(e) => setEditingUserRates({
                                  ...editingUserRates,
                                  rates: { ...editingUserRates.rates, holidayRate: Number(e.target.value) }
                                })}
                                className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                          </div>
                          
                          <div className="border-t pt-3">
                            <h5 className="text-xs font-semibold text-gray-700 mb-2">Horas Programadas por Día</h5>
                            <div className="grid grid-cols-7 gap-2">
                              {['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((day, idx) => {
                                const key = ['scheduledHoursLunes', 'scheduledHoursMartes', 'scheduledHoursMiercoles', 'scheduledHoursJueves', 'scheduledHoursViernes', 'scheduledHoursSabado', 'scheduledHoursDomingo'][idx] as keyof HourlyRates;
                                const globalKey = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][idx] as keyof ScheduledHours;
                                const defaultValue = scheduledHours[globalKey];
                                
                                return (
                                  <div key={day}>
                                    <label className="block text-xs text-gray-600 mb-1">{day.substring(0, 3)}</label>
                                    <input
                                      type="number"
                                      step="0.5"
                                      min="0"
                                      max="24"
                                      value={editingUserRates.rates[key] ?? defaultValue}
                                      onChange={(e) => setEditingUserRates({
                                        ...editingUserRates,
                                        rates: { ...editingUserRates.rates, [key]: Number(e.target.value) }
                                      })}
                                      className="w-full px-1 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500"
                                      placeholder={defaultValue.toString()}
                                    />
                                  </div>
                                );
                              })}
                            </div>
                            <p className="text-xs text-gray-500 mt-1">
                              Dejar vacío para usar horas globales ({Object.values(scheduledHours).join(', ')})
                            </p>
                          </div>
                          
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => setEditingUserRates(null)}
                              className="text-xs px-3 py-1 border border-gray-300 rounded hover:bg-gray-50"
                            >
                              Cancelar
                            </button>
                            <button
                              onClick={() => saveUserRates(editingUserRates.userId, editingUserRates.rates)}
                              disabled={isSavingRates}
                              className="text-xs px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50 flex items-center gap-1"
                            >
                              {isSavingRates && <Loader2 className="w-3 h-3 animate-spin" />}
                              Guardar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {/* Mostrar horas semanales programadas */}
                          <div className="mb-3 p-2 bg-blue-50 border border-blue-200 rounded">
                            <span className="text-xs text-blue-700 font-semibold">
                              Horas Semanales Programadas: {
                                (() => {
                                  const days = ['scheduledHoursLunes', 'scheduledHoursMartes', 'scheduledHoursMiercoles', 'scheduledHoursJueves', 'scheduledHoursViernes', 'scheduledHoursSabado', 'scheduledHoursDomingo'] as const;
                                  const globalDays = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;
                                  let total = 0;
                                  days.forEach((key, idx) => {
                                    const customValue = customRates?.[key];
                                    total += customValue !== undefined && customValue !== null ? customValue : scheduledHours[globalDays[idx]];
                                  });
                                  return total;
                                })()
                              }h
                            </span>
                          </div>
                          <div className="grid grid-cols-5 gap-3 text-xs">
                            <div className="text-center">
                              <span className="block text-gray-500">Diurna</span>
                              <span className="font-semibold">${displayRates.dayRate.toLocaleString()}</span>
                          </div>
                          <div className="text-center">
                            <span className="block text-gray-500">Nocturna</span>
                            <span className="font-semibold">${displayRates.nightRate.toLocaleString()}</span>
                          </div>
                          <div className="text-center">
                            <span className="block text-gray-500">Extra D.</span>
                            <span className="font-semibold">${displayRates.extraDayRate.toLocaleString()}</span>
                          </div>
                          <div className="text-center">
                            <span className="block text-gray-500">Extra N.</span>
                            <span className="font-semibold">${displayRates.extraNightRate.toLocaleString()}</span>
                          </div>
                          <div className="text-center">
                            <span className="block text-gray-500">Festivo</span>
                            <span className="font-semibold">${displayRates.holidayRate.toLocaleString()}</span>
                          </div>
                        </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Horas programadas por día */}
              <div className="mt-6 pt-4 border-t">
                <h4 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  Horas Laborales por Día (Global)
                </h4>
                <div className="grid grid-cols-7 gap-2 text-xs">
                  {['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((day, idx) => {
                    const key = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][idx] as keyof ScheduledHours;
                    return (
                      <div key={day}>
                        <label className="block text-gray-600 mb-1">{day}</label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="24"
                          value={tempScheduledHours[key]}
                          onChange={(e) => setTempScheduledHours({ ...tempScheduledHours, [key]: Number(e.target.value) })}
                          className="w-full px-2 py-1 border border-gray-300 rounded focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            
            <div className="px-6 py-4 border-t bg-gray-50 flex justify-end space-x-3">
              <button
                onClick={() => {
                  setShowRatesModal(false);
                  setEditingUserRates(null);
                }}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100"
              >
                Cerrar
              </button>
              <button
                onClick={saveHourlyRates}
                disabled={isSavingRates}
                className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {isSavingRates ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Guardar Horas Globales</span>
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-10">
        {/* Header */}
        <div className="mb-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="bg-gradient-to-br from-blue-600 to-indigo-600 p-4 rounded-xl shadow-md">
                <Clock className="w-7 h-7 text-white" />
              </div>
              <div className="space-y-1">
                <h2 className="text-4xl font-bold text-gray-900 tracking-tight">Jornada Laboral</h2>
                <p className="text-base text-gray-600">Control detallado con horas diurnas y nocturnas</p>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              {isAdmin && (
                <>
                  <button
                    onClick={() => setShowOpenSessionsModal(true)}
                    className="flex items-center space-x-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white px-5 py-3 rounded-xl shadow-md hover:shadow-lg hover:from-amber-600 hover:to-orange-600 transition-all font-medium"
                    title="Ver y cerrar jornadas abiertas"
                  >
                    <AlertTriangle className="w-4 h-4" />
                    <span>Jornadas Abiertas</span>
                  </button>
                  <button
                    onClick={() => {
                      setTempRates(hourlyRates);
                      setTempScheduledHours(scheduledHours);
                      loadAllUserRates();
                      setShowRatesModal(true);
                    }}
                    className="flex items-center space-x-2 bg-gradient-to-r from-gray-600 to-gray-700 text-white px-5 py-3 rounded-xl shadow-md hover:shadow-lg hover:from-gray-700 hover:to-gray-800 transition-all font-medium"
                    title="Configurar tarifas y horarios (Solo Admin)"
                  >
                    <Settings className="w-4 h-4" />
                    <span>Tarifas</span>
                  </button>
                </>
              )}
              <div className="flex items-center gap-2">
                <button
                  onClick={selectAllWeeks}
                  className="flex items-center space-x-2 bg-gradient-to-r from-cyan-600 to-cyan-700 text-white px-4 py-2 rounded-lg shadow-md hover:shadow-lg hover:from-cyan-700 hover:to-cyan-800 transition-all text-sm font-medium"
                  title="Seleccionar todas las semanas para incluir en el PDF"
                >
                  <span>✓ Todas las Semanas</span>
                </button>
                <button
                  onClick={deselectAllWeeks}
                  className="flex items-center space-x-2 bg-gradient-to-r from-gray-500 to-gray-600 text-white px-4 py-2 rounded-lg shadow-md hover:shadow-lg hover:from-gray-600 hover:to-gray-700 transition-all text-sm font-medium"
                  title="Quitar selección de todas las semanas"
                >
                  <span>✗ Quitar Selección</span>
                </button>
              </div>
              <button
                onClick={exportToExcel}
                disabled={filteredRecords.length === 0 || isExportingExcel}
                className="flex items-center space-x-2 bg-gradient-to-r from-green-600 to-green-700 text-white px-5 py-3 rounded-xl shadow-md hover:shadow-lg hover:from-green-700 hover:to-green-800 transition-all font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isExportingExcel ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>{isExportingExcel ? 'Generando...' : 'Excel'}</span>
              </button>
              <button
                onClick={generatePDF}
                disabled={filteredRecords.length === 0 || isGeneratingPDF}
                className="btn-pdf flex items-center space-x-2 bg-gradient-to-r from-red-600 to-red-700 text-white px-5 py-3 rounded-xl shadow-md hover:shadow-lg hover:from-red-700 hover:to-red-800 transition-all font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isGeneratingPDF ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
                <span>{isGeneratingPDF ? 'Generando...' : 'PDF'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Tabs - Solo visible para Admin */}
        {isAdmin && (
          <div className="mb-6">
            <div className="flex space-x-1 bg-gray-100 p-1 rounded-xl w-fit">
              <button
                onClick={() => setActiveTab('registro')}
                className={`flex items-center space-x-2 px-6 py-3 rounded-lg font-medium transition-all ${
                  activeTab === 'registro'
                    ? 'bg-white text-blue-700 shadow-md'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>Registro</span>
              </button>
              <button
                onClick={() => setActiveTab('monitoreo')}
                className={`flex items-center space-x-2 px-6 py-3 rounded-lg font-medium transition-all ${
                  activeTab === 'monitoreo'
                    ? 'bg-white text-orange-700 shadow-md'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <Activity className="w-4 h-4" />
                <span>Monitoreo Jornada</span>
              </button>
            </div>
          </div>
        )}

        {/* Panel de Monitoreo de Almuerzos - Solo Admin */}
        {activeTab === 'monitoreo' && isAdmin ? (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-orange-50 to-amber-50 border border-orange-200 rounded-xl p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-3">
                  <div className="bg-gradient-to-br from-orange-500 to-amber-500 p-3 rounded-xl shadow-md">
                    <Eye className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-gray-900">Monitoreo en Tiempo Real</h3>
                    <p className="text-sm text-gray-600">Todas las jornadas de hoy</p>
                  </div>
                </div>
                <button
                  onClick={loadLunchMonitorData}
                  disabled={isLoadingMonitor}
                  className="flex items-center space-x-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors disabled:opacity-50"
                >
                  {isLoadingMonitor ? <Loader2 className="w-4 h-4 animate-spin" /> : <Timer className="w-4 h-4" />}
                  <span>Actualizar</span>
                </button>
              </div>

              {/* Resumen rápido */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
                <div className="bg-white rounded-xl p-4 border border-blue-200 shadow-sm">
                  <div className="flex items-center space-x-3">
                    <Users className="w-8 h-8 text-blue-600" />
                    <div>
                      <p className="text-2xl font-bold text-blue-900">{lunchMonitorData.length}</p>
                      <p className="text-xs text-blue-600">Total Jornadas</p>
                    </div>
                  </div>
                </div>
                <div className="bg-white rounded-xl p-4 border border-cyan-200 shadow-sm">
                  <div className="flex items-center space-x-3">
                    <Activity className="w-8 h-8 text-cyan-600" />
                    <div>
                      <p className="text-2xl font-bold text-cyan-900">{lunchMonitorData.filter(d => d.status === 'trabajando').length}</p>
                      <p className="text-xs text-cyan-600">Trabajando</p>
                    </div>
                  </div>
                </div>
                <div className="bg-white rounded-xl p-4 border border-orange-200 shadow-sm">
                  <div className="flex items-center space-x-3">
                    <Coffee className="w-8 h-8 text-orange-600" />
                    <div>
                      <p className="text-2xl font-bold text-orange-900">{lunchMonitorData.filter(d => d.status === 'almuerzo').length}</p>
                      <p className="text-xs text-orange-600">En Almuerzo</p>
                    </div>
                  </div>
                </div>
                <div className="bg-white rounded-xl p-4 border border-green-200 shadow-sm">
                  <div className="flex items-center space-x-3">
                    <CheckCircle2 className="w-8 h-8 text-green-600" />
                    <div>
                      <p className="text-2xl font-bold text-green-900">{lunchMonitorData.filter(d => d.status === 'regreso').length}</p>
                      <p className="text-xs text-green-600">TRABAJANDO</p>
                    </div>
                  </div>
                </div>
                <div className="bg-white rounded-xl p-4 border border-purple-200 shadow-sm">
                  <div className="flex items-center space-x-3">
                    <LogOut className="w-8 h-8 text-purple-600" />
                    <div>
                      <p className="text-2xl font-bold text-purple-900">{lunchMonitorData.filter(d => d.status === 'cerrada').length}</p>
                      <p className="text-xs text-purple-600">Jornada Cerrada</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Lista de empleados */}
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <table className="w-full">
                  <thead className="bg-gradient-to-r from-gray-50 to-slate-50 border-b border-gray-200">
                    <tr>
                      <th className="px-3 py-3 text-left text-xs font-semibold text-gray-700">Empleado</th>
                      <th className="px-3 py-3 text-center text-xs font-semibold text-gray-700">Entrada</th>
                      <th className="px-3 py-3 text-center text-xs font-semibold text-gray-700">Ini. Almuerzo</th>
                      <th className="px-3 py-3 text-center text-xs font-semibold text-gray-700">Fin Almuerzo</th>
                      <th className="px-3 py-3 text-center text-xs font-semibold text-gray-700">Salida</th>
                      <th className="px-3 py-3 text-center text-xs font-semibold text-gray-700">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {lunchMonitorData.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                          <Users className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                          <p>No hay jornadas registradas hoy</p>
                        </td>
                      </tr>
                    ) : (
                      lunchMonitorData.map((employee) => {
                        const isExtended = employee.is_on_lunch && employee.lunch_duration_minutes > 60;
                        const statusColors = {
                          trabajando: 'bg-cyan-500',
                          almuerzo: 'bg-orange-500',
                          regreso: 'bg-green-500',
                          cerrada: 'bg-purple-500'
                        };
                        const statusBadges = {
                          trabajando: { bg: 'bg-cyan-100', text: 'text-cyan-800', icon: Activity, label: 'Trabajando' },
                          almuerzo: { bg: 'bg-orange-100', text: 'text-orange-800', icon: Coffee, label: 'En Almuerzo' },
                          regreso: { bg: 'bg-green-100', text: 'text-green-800', icon: CheckCircle2, label: 'TRABAJANDO' },
                          cerrada: { bg: 'bg-purple-100', text: 'text-purple-800', icon: LogOut, label: 'Cerrada' }
                        };
                        const badge = statusBadges[employee.status];
                        const BadgeIcon = badge.icon;
                        return (
                          <tr key={employee.user_id} className={`hover:bg-gray-50 ${isExtended ? 'bg-red-50' : employee.status === 'almuerzo' ? 'bg-orange-50' : employee.status === 'cerrada' ? 'bg-purple-50/50' : ''}`}>
                            <td className="px-3 py-3">
                              <div className="flex items-center space-x-2">
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-white text-sm ${statusColors[employee.status]}`}>
                                  {employee.user_name.charAt(0).toUpperCase()}
                                </div>
                                <p className="font-medium text-gray-900 text-sm">{employee.user_name}</p>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-center text-sm text-gray-700 font-medium">
                              {new Date(employee.clock_in_at).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()}
                            </td>
                            <td className="px-3 py-3 text-center text-sm text-gray-700">
                              {employee.break_start_at ? new Date(employee.break_start_at).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase() : <span className="text-gray-400">-</span>}
                            </td>
                            <td className="px-3 py-3 text-center text-sm text-gray-700">
                              {employee.break_end_at ? new Date(employee.break_end_at).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase() : <span className="text-gray-400">-</span>}
                            </td>
                            <td className="px-3 py-3 text-center text-sm text-gray-700 font-medium">
                              {employee.clock_out_at ? new Date(employee.clock_out_at).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase() : <span className="text-gray-400">-</span>}
                            </td>
                            <td className="px-3 py-3 text-center">
                              <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${badge.bg} ${badge.text}`}>
                                <BadgeIcon className="w-3 h-3 mr-1" />
                                {badge.label}
                                {isExtended && <AlertTriangle className="w-3 h-3 ml-1 animate-pulse text-red-600" />}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs text-gray-500">
                <p>Se actualiza automáticamente cada 30 segundos</p>
                <p>Última actualización: {new Date().toLocaleTimeString('es-CO')}</p>
              </div>
            </div>
          </div>
        ) : (
        <>
        {/* Filters */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mb-5">
            {isAdmin ? (
              <div>
                <label className="flex items-center space-x-2 text-sm font-semibold text-gray-700 mb-2">
                  <User className="w-4 h-4" />
                  <span>Empleado</span>
                </label>
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(Number(e.target.value))}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-sm transition-shadow"
                >
                  <option value={0}>Seleccione un empleado</option>
                  {users.filter(u => u.is_active === 1).map(u => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                  <option value={-1}>Operario CTP</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="flex items-center space-x-2 text-sm font-semibold text-gray-700 mb-2">
                  <User className="w-4 h-4" />
                  <span>Empleado</span>
                </label>
                <div className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-700 shadow-sm">
                  {selectedUser?.name || 'Cargando...'}
                </div>
              </div>
            )}

            <div>
              <label className="flex items-center space-x-2 text-sm font-semibold text-gray-700 mb-2">
                <Calendar className="w-4 h-4" />
                <span>Fecha inicial</span>
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-sm transition-shadow"
              />
            </div>

            <div>
              <label className="flex items-center space-x-2 text-sm font-semibold text-gray-700 mb-2">
                <Calendar className="w-4 h-4" />
                <span>Fecha final</span>
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-sm transition-shadow"
              />
            </div>

            <div className="flex items-end gap-2">
              <button
                onClick={setPreviousFortnight}
                className="flex items-center space-x-2 bg-gradient-to-r from-gray-500 to-gray-600 text-white px-5 py-3 rounded-xl hover:from-gray-600 hover:to-gray-700 transition-all shadow-md hover:shadow-lg font-medium"
                title="Seleccionar quincena anterior"
              >
                <CalendarRange className="w-4 h-4" />
                <span>Quincena anterior</span>
              </button>
              <button
                onClick={setCurrentFortnight}
                className="flex items-center space-x-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white px-5 py-3 rounded-xl hover:from-purple-700 hover:to-indigo-700 transition-all shadow-md hover:shadow-lg font-medium"
                title="Seleccionar quincena actual automáticamente"
              >
                <CalendarRange className="w-4 h-4" />
                <span>Quincena actual</span>
              </button>
            </div>

            <div>
              <label className="text-sm font-semibold text-gray-700 mb-2 block">Tipo de novedad</label>
              <select
                value={noveltyFilter}
                onChange={(e) => setNoveltyFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Todos</option>
                <option value="Normal">Normal</option>
                <option value="Festivo">Festivo</option>
                <option value="Ausencia remunerada">Ausencia remunerada</option>
                <option value="Ausencia no remunerada">Ausencia no remunerada</option>
                <option value="Incapacidad">Incapacidad</option>
                <option value="Permiso">Permiso</option>
                <option value="Vacaciones">Vacaciones</option>
              </select>
            </div>

            <div>
              <label className="text-sm font-semibold text-gray-700 mb-2 block">Estado del día</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Todos</option>
                <option value="Completo">Completo</option>
                <option value="Incompleto">Incompleto</option>
                <option value="Sin registro">Sin registro</option>
              </select>
            </div>

            <div className="flex items-end">
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showOnlyExtra}
                  onChange={(e) => setShowOnlyExtra(e.target.checked)}
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <span className="text-sm font-medium text-gray-700">Solo días con horas extra</span>
              </label>
            </div>
          </div>
        </div>

        {/* Info banners */}
        <div className="space-y-4 mb-8">
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-start space-x-3">
              <AlertCircle className="w-5 h-5 text-blue-700 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm text-blue-900 font-medium">
                  Horario laboral: L: {scheduledHours.lunes}h | M: {scheduledHours.martes}h | X: {scheduledHours.miércoles}h | J: {scheduledHours.jueves}h | V: {scheduledHours.viernes}h | S: {scheduledHours.sábado}h | D: {scheduledHours.domingo}h
                  {isAdmin && <span className="ml-2 text-blue-600">(configurable en Tarifas)</span>}
                </p>
              </div>
            </div>
          </div>
          

        </div>

        {/* Tabla de Conceptos Laborales - Visible para todos */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-8 overflow-hidden">
          <button
            onClick={() => setShowConceptsTable(!showConceptsTable)}
            className="w-full px-6 py-4 flex items-center justify-between bg-gradient-to-r from-teal-50 to-cyan-50 hover:from-teal-100 hover:to-cyan-100 transition-colors"
          >
            <div className="flex items-center space-x-3">
              <Info className="w-5 h-5 text-teal-600" />
              <span className="font-semibold text-teal-900">Conceptos Laborales Vigentes</span>
              <span className="text-xs text-teal-600 bg-teal-100 px-2 py-0.5 rounded">Solo consulta</span>
            </div>
            {showConceptsTable ? (
              <ChevronUp className="w-5 h-5 text-teal-600" />
            ) : (
              <ChevronDown className="w-5 h-5 text-teal-600" />
            )}
          </button>
          
          {showConceptsTable && (
            <div className="p-4">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-teal-600 text-white">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-semibold">Concepto</th>
                      <th className="px-4 py-3 text-center text-sm font-semibold">Porcentaje</th>
                      <th className="px-4 py-3 text-center text-sm font-semibold">1 Ene – 14 Jul 2026</th>
                      <th className="px-4 py-3 text-center text-sm font-semibold">15 Jul – 31 Dic 2026</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {laborConcepts.map((item, index) => (
                      <tr 
                        key={index} 
                        className={`${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-teal-50 transition-colors`}
                      >
                        <td className="px-4 py-3 text-sm font-medium text-gray-900">{item.concepto}</td>
                        <td className="px-4 py-3 text-sm text-center text-gray-700">{item.porcentaje}</td>
                        <td className="px-4 py-3 text-sm text-center font-semibold text-teal-700">${item.periodo1}</td>
                        <td className="px-4 py-3 text-sm text-center font-semibold text-cyan-700">${item.periodo2}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 text-xs text-gray-500 text-center">
                * Valores expresados en pesos colombianos (COP). Información de referencia.
              </div>
            </div>
          )}
        </div>

        {selectedUserId === 0 && isAdmin ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-16 text-center">
            <User className="w-20 h-20 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600 text-lg font-medium">
              Seleccione un empleado para ver su jornada laboral
            </p>
          </div>
        ) : selectedUserId === 0 ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-16 text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-gray-600 text-lg font-medium">Cargando información...</p>
          </div>
        ) : (
          <>
            {/* Totals Summary - Enhanced */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-8">
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-xl font-bold text-gray-900">{selectedUserId === -1 ? operarioCtpName : selectedUser?.name}</h3>
                <span className="text-sm font-medium text-gray-600 bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-200">{formatDate(startDate)} - {formatDate(endDate)}</span>
              </div>
              
              {/* Resumen por día de la semana */}
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 mb-6">
                <h4 className="text-sm font-bold text-blue-900 mb-3 flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  Horas Trabajadas por Día de la Semana
                </h4>
                <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
                  {(['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const).map(day => {
                    const dayRecords = filteredRecords.filter(r => r.dayOfWeek.toLowerCase() === day && r.workedHours > 0);
                    const totalHours = dayRecords.reduce((sum, r) => sum + r.workedHours, 0);
                    const dayCount = dayRecords.length;
                    
                    return (
                      <div key={day} className="bg-white rounded-lg p-3 border border-blue-200 shadow-sm">
                        <div className="text-[10px] font-semibold text-blue-600 uppercase mb-1">
                          {day.slice(0, 3)}
                        </div>
                        <div className="text-lg font-bold text-blue-900">
                          {formatHours(totalHours)}
                        </div>
                        <div className="text-[9px] text-gray-500 mt-0.5">
                          {dayCount} {dayCount === 1 ? 'día' : 'días'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Indicador de Balance de Horas */}
              {totals.hoursBalance !== 0 && (
                <div className={`mb-4 p-4 rounded-xl border-2 ${
                  totals.hoursBalance > 0 
                    ? 'bg-gradient-to-r from-green-50 to-emerald-50 border-green-300' 
                    : 'bg-gradient-to-r from-red-50 to-rose-50 border-red-300'
                }`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {totals.hoursBalance > 0 ? (
                        <TrendingUp className="w-5 h-5 text-green-600" />
                      ) : (
                        <TrendingDown className="w-5 h-5 text-red-600" />
                      )}
                      <span className={`font-bold text-lg ${
                        totals.hoursBalance > 0 ? 'text-green-900' : 'text-red-900'
                      }`}>
                        {totals.hoursBalance > 0 ? 'Horas Extras: ' : 'Horas Faltantes: '}
                        {totals.hoursBalance > 0 
                          ? formatHours(totals.extraDayHours + totals.extraNightHours)
                          : formatHours(Math.abs(totals.hoursBalance))
                        }
                      </span>
                    </div>
                    <div className="text-sm text-gray-600">
                      Trabajadas: {formatHours(totals.workedHours - totals.dominicalHours)} | Programadas: {formatHours(totals.scheduledHours)}
                    </div>
                  </div>
                </div>
              )}

              {/* Horas */}
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 mb-5">
                <div className="bg-gradient-to-br from-yellow-50 to-amber-50 rounded-xl p-4 border border-yellow-200 shadow-sm">
                  <div className="flex items-center space-x-1 mb-1">
                    <Sun className="w-4 h-4 text-yellow-600" />
                    <p className="text-xs text-yellow-600 font-medium">Hora extra diurna</p>
                  </div>
                  <p className="text-2xl font-bold text-yellow-900">{formatHours(totals.extraDayHours)}</p>
                </div>
                <div className="bg-gradient-to-br from-indigo-50 to-purple-50 rounded-xl p-4 border border-indigo-200 shadow-sm">
                  <div className="flex items-center space-x-1 mb-1">
                    <Moon className="w-4 h-4 text-indigo-600" />
                    <p className="text-xs text-indigo-600 font-medium">Hora extra nocturna</p>
                  </div>
                  <p className="text-2xl font-bold text-indigo-900">{formatHours(totals.extraNightHours)}</p>
                </div>
                <div className="bg-gradient-to-br from-blue-50 to-cyan-50 rounded-xl p-4 border border-blue-200 shadow-sm">
                  <p className="text-xs text-blue-600 font-medium">Total Horas</p>
                  <p className="text-2xl font-bold text-blue-900">{formatHours(totals.workedHours)}</p>
                </div>
                <div className="bg-gradient-to-br from-orange-50 to-amber-50 rounded-xl p-4 border border-orange-200 shadow-sm">
                  <p className="text-xs text-orange-600 font-medium">Horas Extra</p>
                  <p className="text-2xl font-bold text-orange-900">{formatHours(totals.extraHours)}</p>
                </div>
                <div className="bg-gradient-to-br from-purple-50 to-fuchsia-50 rounded-xl p-4 border border-purple-200 shadow-sm">
                  <p className="text-xs text-purple-600 font-medium">H. Dominical</p>
                  <p className="text-2xl font-bold text-purple-900">{formatHours(totals.dominicalHours)}</p>
                </div>
                <div className="bg-gradient-to-br from-pink-50 to-rose-50 rounded-xl p-4 border border-pink-200 shadow-sm">
                  <p className="text-xs text-pink-600 font-medium">T. Almuerzo</p>
                  <p className="text-2xl font-bold text-pink-900">{formatHours(totals.lunchTime)}</p>
                </div>
                <div className="bg-gradient-to-br from-pink-50 to-rose-50 rounded-xl p-4 border border-pink-200 shadow-sm">
                  <p className="text-xs text-pink-600 font-medium">Festivos</p>
                  <p className="text-2xl font-bold text-pink-900">{totals.holidays}</p>
                </div>
                <div className="bg-gradient-to-br from-gray-50 to-slate-50 rounded-xl p-4 border border-gray-200 shadow-sm">
                  <p className="text-xs text-gray-600 font-medium">Ausencias</p>
                  <p className="text-2xl font-bold text-gray-900">{totals.absences}</p>
                </div>
              </div>

              {/* Valores monetarios - SOLO HORAS EXTRAS */}
              <div className="border-t border-gray-200 pt-5 mt-2">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center space-x-2">
                    <DollarSign className="w-5 h-5 text-green-600" />
                    <h4 className="font-bold text-lg text-gray-800">Valor Horas Extras</h4>
                  </div>
                  <div className="text-xs font-medium text-gray-600 bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-200">
                    Extra diurna: ${(selectedUserId > 0 && userRates[selectedUserId] ? userRates[selectedUserId].extraDayRate : hourlyRates.extraDayRate).toLocaleString()} | Extra nocturna: ${(selectedUserId > 0 && userRates[selectedUserId] ? userRates[selectedUserId].extraNightRate : hourlyRates.extraNightRate).toLocaleString()}
                    {selectedUserId > 0 && userRates[selectedUserId] && <span className="ml-2 text-blue-600 font-semibold">(Tarifa Personalizada)</span>}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="bg-gradient-to-br from-yellow-100 to-amber-100 rounded-xl p-4 border border-yellow-300 shadow-sm">
                    <p className="text-xs text-yellow-700 font-semibold mb-1">Hora extra diurna</p>
                    <p className="text-xl font-bold text-yellow-900">{formatMoney(totals.extraDayValue)}</p>
                  </div>
                  <div className="bg-gradient-to-br from-indigo-100 to-purple-100 rounded-xl p-4 border border-indigo-300 shadow-sm">
                    <p className="text-xs text-indigo-700 font-semibold mb-1">Hora extra nocturna</p>
                    <p className="text-xl font-bold text-indigo-900">{formatMoney(totals.extraNightValue)}</p>
                  </div>
                  <div className="bg-gradient-to-br from-purple-100 to-fuchsia-100 rounded-xl p-4 border border-purple-300 shadow-sm">
                    <p className="text-xs text-purple-700 font-semibold mb-1">H. Dominical/Festiva</p>
                    <p className="text-xl font-bold text-purple-900">{formatMoney(totals.dominicalValue)}</p>
                  </div>
                  <div className="bg-gradient-to-br from-green-100 to-emerald-100 rounded-xl p-4 border-2 border-green-400 shadow-md">
                    <p className="text-xs text-green-700 font-semibold mb-1">TOTAL EXTRAS</p>
                    <p className="text-xl font-bold text-green-900">{formatMoney(totals.totalExtraValue)}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Records Table */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              {/* Membrete para impresión - SIMPLIFICADO */}
              <div className="print-letterhead no-print" style={{ display: 'none' }}>
                <div className="print-letterhead-logo">
                  {companySettings.logo_url && (
                    <img src={companySettings.logo_url} alt="Logo" />
                  )}
                </div>
                <div className="print-letterhead-info">
                  <h1>{companySettings.company_name || 'PUNTOGRAF'}</h1>
                  <p><strong>Módulo:</strong> Jornada Laboral</p>
                  <p className="print-user"><strong>Empleado:</strong> {selectedUserId === -1 ? operarioCtpName : selectedUser?.name}</p>
                </div>
              </div>
              
              <div className="overflow-x-auto">
                <table className="w-full print-jornada-table">
                  <thead className="bg-gradient-to-r from-gray-50 to-slate-50 border-b-2 border-gray-200">
                    <tr>
                      <th className="px-2 py-3 text-left text-xs font-semibold text-gray-700">Fecha</th>
                      <th className="px-2 py-3 text-left text-xs font-semibold text-gray-700">Día</th>
                      <th className="px-2 py-3 text-center text-xs font-semibold text-gray-700 bg-blue-50">Entrada</th>
                      <th className="px-2 py-3 text-center text-xs font-semibold text-gray-700 bg-blue-50">Sal. Almuerzo</th>
                      <th className="px-2 py-3 text-center text-xs font-semibold text-gray-700 bg-blue-50">Reg. Almuerzo</th>
                      <th className="px-2 py-3 text-center text-xs font-semibold text-gray-700 bg-blue-50">Salida</th>
                      <th className="px-2 py-3 text-center text-xs font-semibold text-gray-700 bg-yellow-50">
                        <Sun className="w-3 h-3 inline mr-1 no-print" />H Extra Diurna
                      </th>
                      <th className="px-2 py-3 text-center text-xs font-semibold text-gray-700 bg-indigo-50">
                        <Moon className="w-3 h-3 inline mr-1 no-print" />H Extra Nocturna
                      </th>
                      <th className="px-2 py-3 text-center text-xs font-semibold text-gray-700">Total</th>
                      <th className="px-2 py-3 text-center text-xs font-semibold text-gray-700">Extra</th>
                      <th className="px-2 py-3 text-center text-xs font-semibold text-gray-700 bg-purple-50">
                        <Calendar className="w-3 h-3 inline mr-1 no-print" />H. Dominical
                      </th>

                      <th className="px-2 py-3 text-left text-xs font-semibold text-gray-700 no-print">Novedad</th>
                      <th className="px-2 py-3 text-center text-xs font-semibold text-gray-700 no-print">Estado</th>
                      {isAdmin && (
                        <th className="px-2 py-3 text-center text-xs font-semibold text-gray-700 no-print">Acción</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {currentWeeks.length === 0 ? (
                      <tr>
                        <td colSpan={isAdmin ? 14 : 13} className="px-3 py-8 text-center text-gray-500">
                          No hay registros para mostrar
                        </td>
                      </tr>
                    ) : (
                      currentWeeks.map((week) => {
                        // Calcular totales de la semana
                        let weekTotals = {
                          workedHours: 0,
                          extraDayHours: 0,
                          extraNightHours: 0,
                          extraHours: 0,
                          dominicalHours: 0
                        };
                        
                        week.records.forEach(record => {
                          weekTotals.workedHours += record.workedHours;
                          weekTotals.extraHours += record.extraHours;
                          weekTotals.dominicalHours += record.dominicalHours;
                          const { extraDayHours, extraNightHours } = calculateExtraHoursByType(record);
                          weekTotals.extraDayHours += extraDayHours;
                          weekTotals.extraNightHours += extraNightHours;
                        });
                        
                        const hoursOver44 = Math.max(0, weekTotals.workedHours - 44);
                        
                        return (
                          <>
                            {/* Encabezado de semana */}
                            <tr key={`week-header-${week.weekNumber}`} className="bg-gradient-to-r from-blue-600 to-indigo-600">
                              <td colSpan={isAdmin ? 14 : 13} className="px-4 py-3">
                                <div className="flex items-center justify-between text-white">
                                  <div className="flex items-center gap-3">
                                    <label className="flex items-center cursor-pointer hover:bg-blue-700 px-2 py-1 rounded transition-colors">
                                      <input
                                        type="checkbox"
                                        checked={selectedWeeks.has(week.weekNumber)}
                                        onChange={() => toggleWeekSelection(week.weekNumber)}
                                        className="w-4 h-4 text-blue-300 border-white rounded focus:ring-2 focus:ring-blue-300 bg-blue-500 cursor-pointer"
                                      />
                                      <span className="ml-2 text-xs font-medium">Incluir en PDF</span>
                                    </label>
                                    <span className="font-bold text-sm">
                                      SEMANA {week.weekNumber}: {formatDate(week.weekStart)} - {formatDate(week.weekEnd)}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-6 text-xs">
                                    <span>Total: {formatHours(weekTotals.workedHours)}</span>
                                    <span className={weekTotals.workedHours >= 44 ? 'text-green-300 font-bold' : 'text-yellow-300'}>
                                      44h legales: {weekTotals.workedHours >= 44 ? '✓' : `Faltan ${formatHours(44 - weekTotals.workedHours)}`}
                                    </span>
                                    {hoursOver44 > 0 && (
                                      <span className="text-orange-300 font-bold">
                                        Sobre 44h: {formatHours(hoursOver44)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                            
                            {/* Registros de la semana */}
                            {week.records.map((record, index) => {
                              const { extraDayHours, extraNightHours } = calculateExtraHoursByType(record);
                              
                              return (
                        <tr 
                          key={record.date} 
                          className={`hover:bg-gray-50 ${
                            record.isHoliday ? 'bg-purple-50' : 
                            index % 2 === 0 ? 'bg-white' : 'bg-gray-50'
                          }`}
                        >
                          <td className="px-2 py-2 text-xs text-gray-900">{formatDate(record.date)}</td>
                          <td className="px-2 py-2 text-xs text-gray-700 capitalize">{record.dayOfWeek.slice(0, 3)}</td>
                          <td className="px-2 py-2 text-xs text-center bg-blue-50">
                            <span
                              onClick={() => isAdmin && handleEditRecord(record)}
                              className={`${isAdmin ? 'cursor-pointer hover:bg-blue-200 hover:text-blue-900 px-3 py-1.5 rounded-md transition-all shadow-sm hover:shadow-md font-medium border-2 border-blue-200 hover:border-blue-400' : ''} text-gray-900 inline-block min-w-[70px]`}
                              title={isAdmin ? '✏️ Clic para editar' : ''}
                            >
                              {formatTime12h(record.clockIn)}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-xs text-center bg-blue-50">
                            <span
                              onClick={() => isAdmin && handleEditRecord(record)}
                              className={`${isAdmin ? 'cursor-pointer hover:bg-blue-200 hover:text-blue-900 px-3 py-1.5 rounded-md transition-all shadow-sm hover:shadow-md font-medium border-2 border-blue-200 hover:border-blue-400' : ''} text-gray-900 inline-block min-w-[70px]`}
                              title={isAdmin ? '✏️ Clic para editar' : ''}
                            >
                              {formatTime12h(record.lunchOut)}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-xs text-center bg-blue-50">
                            <span
                              onClick={() => isAdmin && handleEditRecord(record)}
                              className={`${isAdmin ? 'cursor-pointer hover:bg-blue-200 hover:text-blue-900 px-3 py-1.5 rounded-md transition-all shadow-sm hover:shadow-md font-medium border-2 border-blue-200 hover:border-blue-400' : ''} text-gray-900 inline-block min-w-[70px]`}
                              title={isAdmin ? '✏️ Clic para editar' : ''}
                            >
                              {formatTime12h(record.lunchIn)}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-xs text-center bg-blue-50">
                            <span
                              onClick={() => isAdmin && handleEditRecord(record)}
                              className={`${isAdmin ? 'cursor-pointer hover:bg-blue-200 hover:text-blue-900 px-3 py-1.5 rounded-md transition-all shadow-sm hover:shadow-md font-medium border-2 border-blue-200 hover:border-blue-400' : ''} text-gray-900 inline-block min-w-[70px]`}
                              title={isAdmin ? '✏️ Clic para editar' : ''}
                            >
                              {formatTime12h(record.clockOut)}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-xs text-center font-medium text-yellow-700 bg-yellow-50">
                            {extraDayHours > 0 ? formatHours(extraDayHours) : '-'}
                          </td>
                          <td className="px-2 py-2 text-xs text-center font-medium text-indigo-700 bg-indigo-50">
                            {extraNightHours > 0 ? formatHours(extraNightHours) : '-'}
                          </td>
                          <td className="px-2 py-2 text-xs text-center font-semibold text-gray-900">
                            {record.workedHours !== 0 ? formatHours(record.workedHours) : '-'}
                          </td>
                          <td className="px-2 py-2 text-xs text-center">
                            {record.extraHours > 0 ? (
                              <span className="font-bold text-orange-600">{formatHours(record.extraHours)}</span>
                            ) : '-'}
                          </td>
                          <td className="px-2 py-2 text-xs text-center bg-purple-50">
                            {record.dominicalHours > 0 ? (
                              <span className="font-bold text-purple-700">{formatHours(record.dominicalHours)}</span>
                            ) : '-'}
                          </td>

                          <td className="px-2 py-2 no-print">
                            <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded ${getNoveltyBadgeClass(record.noveltyType)}`}>
                              {record.noveltyType}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-center no-print">
                            <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded ${getStatusBadgeClass(record.status)}`}>
                              {record.status}
                            </span>
                          </td>
                          {isAdmin && (
                            <td className="px-2 py-2 text-center no-print">
                              <button
                                onClick={() => handleEditRecord(record)}
                                className="text-blue-600 hover:text-blue-800 hover:bg-blue-50 p-1 rounded transition-colors"
                                title="Editar jornada"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                            </td>
                          )}
                        </tr>
                              );
                            })}
                            
                            {/* Subtotal de semana */}
                            <tr key={`week-subtotal-${week.weekNumber}`} className="bg-gradient-to-r from-blue-100 to-indigo-100 border-t-2 border-blue-300">
                              <td colSpan={6} className="px-3 py-2 text-xs font-bold text-blue-900">
                                SUBTOTAL SEMANA {week.weekNumber}
                              </td>
                              <td className="px-2 py-2 text-xs text-center font-bold text-yellow-700">
                                {formatHours(weekTotals.extraDayHours)}
                              </td>
                              <td className="px-2 py-2 text-xs text-center font-bold text-indigo-700">
                                {formatHours(weekTotals.extraNightHours)}
                              </td>
                              <td className="px-2 py-2 text-xs text-center font-bold text-blue-900">
                                {formatHours(weekTotals.workedHours)}
                                <div className="text-[10px] text-gray-600 font-normal mt-0.5">
                                  {weekTotals.workedHours >= 44 ? (
                                    <span className="text-green-700">✓ 44h cumplidas</span>
                                  ) : (
                                    <span className="text-orange-700">⚠ Faltan {formatHours(44 - weekTotals.workedHours)} para 44h</span>
                                  )}
                                </div>
                              </td>
                              <td className="px-2 py-2 text-xs text-center font-bold text-orange-600">
                                {formatHours(weekTotals.extraHours)}
                                <div className="text-[10px] text-red-600 font-bold mt-0.5">
                                  HORAS EXTRAS
                                </div>
                              </td>
                              <td className="px-2 py-2 text-xs text-center font-bold text-purple-700">
                                {formatHours(weekTotals.dominicalHours)}
                              </td>
                              <td colSpan={isAdmin ? 3 : 2} className="px-2 py-2 text-xs text-right font-bold text-blue-900 no-print">
                                {hoursOver44 > 0 && (
                                  <span className="text-orange-600">Sobre 44h: {formatHours(hoursOver44)}</span>
                                )}
                              </td>
                            </tr>
                          </>
                        );
                      })
                    )}
                  </tbody>
                  {filteredRecords.length > 0 && (
                    <tfoot className="bg-yellow-50 border-t-2 border-yellow-300">
                      <tr>
                        <td colSpan={6} className="px-2 py-3 text-sm font-bold text-gray-900">TOTALES</td>
                        <td className="px-2 py-3 text-sm text-center font-bold text-yellow-800 bg-yellow-100">
                          {formatHours(totals.extraDayHours)}
                        </td>
                        <td className="px-2 py-3 text-sm text-center font-bold text-indigo-800 bg-indigo-100">
                          {formatHours(totals.extraNightHours)}
                        </td>
                        <td className="px-2 py-3 text-sm text-center font-bold text-gray-900">
                          {formatHours(totals.workedHours)}
                        </td>
                        <td className="px-2 py-3 text-sm text-center font-bold text-orange-600">
                          {formatHours(totals.extraHours)}
                        </td>
                        <td className="px-2 py-3 text-sm text-center font-bold text-purple-700 bg-purple-50">
                          {formatHours(totals.dominicalHours)}
                        </td>

                        <td colSpan={isAdmin ? 3 : 2} className="px-2 py-3 text-sm font-bold text-gray-700 no-print">
                          Festivos: {totals.holidays} | Ausencias: {totals.absences}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* Paginación */}
            {totalPages > 1 && (
              <div className="mt-8 flex items-center justify-between bg-white rounded-xl shadow-sm border border-gray-200 px-6 py-4">
                <div className="text-sm text-gray-700">
                  Mostrando semanas {indexOfFirstWeek + 1} - {Math.min(indexOfLastWeek, recordsByWeek.length)} de {recordsByWeek.length} semanas ({filteredRecords.length} días)
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="px-4 py-2 border border-gray-300 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Anterior
                  </button>
                  
                  {/* Números de página */}
                  <div className="flex items-center space-x-1">
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      let pageNum: number;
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
                          onClick={() => handlePageChange(pageNum)}
                          className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                            currentPage === pageNum
                              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md'
                              : 'border border-gray-300 text-gray-700 hover:bg-gray-50'
                          }`}
                        >
                          {pageNum}
                        </button>
                      );
                    })}
                  </div>
                  
                  <button
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    className="px-4 py-2 border border-gray-300 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            )}
            </>
            )}

            {/* Resumen de Liquidación */}
            <div className="mt-10 print-summary">
              <div className={`rounded-xl shadow-sm border overflow-hidden ${
                totals.hoursBalance < 0 
                  ? 'bg-gradient-to-r from-red-50 to-rose-50 border-red-200'
                  : 'bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200'
              }`}>
                <div className={`px-6 py-4 print-summary-title ${
                  totals.hoursBalance < 0
                    ? 'bg-gradient-to-r from-red-600 to-rose-600'
                    : 'bg-gradient-to-r from-emerald-600 to-teal-600'
                }`}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-xl font-bold text-white flex-1 text-center">
                      {totals.hoursBalance < 0 ? 'LIQUIDACIÓN - HORAS FALTANTES' : 'LIQUIDACIÓN DE HORAS EXTRAS'}
                    </h3>
                    <button
                      onClick={handleLiquidar}
                      disabled={isLiquidating}
                      className="ml-4 px-6 py-2 bg-white text-emerald-700 font-bold rounded-lg hover:bg-emerald-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg"
                    >
                      {isLiquidating ? 'Guardando...' : 'LIQUIDAR'}
                    </button>
                  </div>
                </div>
                
                <div className="p-6">
                  <table className="w-full print-summary-table">
                    <thead>
                      <tr className={totals.hoursBalance < 0 ? 'bg-red-600' : 'bg-emerald-600'}>
                        <th className="px-6 py-3 text-left text-sm font-semibold text-white">Concepto</th>
                        <th className="px-6 py-3 text-center text-sm font-semibold text-white">Horas</th>
                        <th className="px-6 py-3 text-center text-sm font-semibold text-white">Tarifa/Hora</th>
                        <th className="px-6 py-3 text-center text-sm font-semibold text-white">Valor Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className={totals.hoursBalance < 0 ? 'bg-white hover:bg-red-50' : 'bg-white hover:bg-emerald-50'} transition-colors>
                        <td className="px-6 py-4 text-sm font-medium text-gray-900">
                          <div className="flex items-center space-x-2">
                            <Sun className="w-5 h-5 text-yellow-600" />
                            <span>Hora Extra Diurna</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-sm text-center font-semibold text-yellow-700">
                          {formatHours(totals.extraDayHours)}
                        </td>
                        <td className="px-6 py-4 text-sm text-center text-gray-700">
                          {formatMoney(totals.effectiveRates?.extraDayRate || hourlyRates.extraDayRate)}
                        </td>
                        <td className="px-6 py-4 text-sm text-center font-bold text-yellow-800">
                          {totals.hoursBalance < 0 ? '-' : ''}{formatMoney(Math.abs(totals.extraDayValue))}
                        </td>
                      </tr>
                      <tr className={totals.hoursBalance < 0 ? 'bg-red-50 hover:bg-red-100' : 'bg-emerald-50 hover:bg-emerald-100'} transition-colors>
                        <td className="px-6 py-4 text-sm font-medium text-gray-900">
                          <div className="flex items-center space-x-2">
                            <Moon className="w-5 h-5 text-indigo-600" />
                            <span>Hora Extra Nocturna</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-sm text-center font-semibold text-indigo-700">
                          {formatHours(totals.extraNightHours)}
                        </td>
                        <td className="px-6 py-4 text-sm text-center text-gray-700">
                          {formatMoney(totals.effectiveRates?.extraNightRate || hourlyRates.extraNightRate)}
                        </td>
                        <td className="px-6 py-4 text-sm text-center font-bold text-indigo-800">
                          {totals.hoursBalance < 0 ? '-' : ''}{formatMoney(Math.abs(totals.extraNightValue))}
                        </td>
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr className={totals.hoursBalance < 0 ? 'bg-gradient-to-r from-red-700 to-rose-700' : 'bg-gradient-to-r from-emerald-700 to-teal-700'} print-total-row>
                        <td colSpan={3} className="px-6 py-5 text-base font-bold text-white text-right">
                          {totals.hoursBalance < 0 ? 'DESCUENTO POR HORAS FALTANTES' : 'TOTAL LIQUIDADO QUINCENA EN EXTRAS'}
                        </td>
                        <td className="px-6 py-5 text-lg font-bold text-white text-center">
                          {totals.hoursBalance < 0 ? '-' : ''}{formatMoney(Math.abs(totals.totalExtraValue))}
                        </td>
                      </tr>
                    </tfoot>
                  </table>

                  <div className={`mt-6 border-l-4 p-4 rounded ${
                    totals.hoursBalance < 0
                      ? 'bg-red-50 border-red-600'
                      : 'bg-blue-50 border-blue-600'
                  }`}>
                    <div className="flex items-start space-x-3">
                      <Info className={`w-5 h-5 mt-0.5 flex-shrink-0 ${totals.hoursBalance < 0 ? 'text-red-600' : 'text-blue-600'}`} />
                      <div className={`text-sm ${totals.hoursBalance < 0 ? 'text-red-900' : 'text-blue-900'}`}>
                        <p className="font-medium mb-1">Información del Reporte</p>
                        <p className="text-xs">
                          {totals.hoursBalance < 0 ? (
                            <>
                              El empleado no cumplió con las horas programadas. El descuento calculado se restará de su nómina quincenal.
                              Las tarifas aplicadas son: Hora Extra Diurna ${(totals.effectiveRates?.extraDayRate || hourlyRates.extraDayRate).toLocaleString()} y Hora Extra Nocturna ${(totals.effectiveRates?.extraNightRate || hourlyRates.extraNightRate).toLocaleString()}.
                            </>
                          ) : (
                            <>
                              Este reporte muestra únicamente el valor liquidado correspondiente a horas extras trabajadas durante el período de {getFortnight(startDate, endDate).toLowerCase()}.
                              Las tarifas aplicadas son: Hora Extra Diurna ${(totals.effectiveRates?.extraDayRate || hourlyRates.extraDayRate).toLocaleString()} y Hora Extra Nocturna ${(totals.effectiveRates?.extraNightRate || hourlyRates.extraNightRate).toLocaleString()}.
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
