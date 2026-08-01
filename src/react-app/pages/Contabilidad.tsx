import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Filter, Calendar, CalendarRange, User, Users, FileSpreadsheet, AlertTriangle, Printer, ShoppingCart, Search, Plus, FileText, Trash2, Building2, CheckCircle, XCircle, Clock, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Settings, Calculator, TrendingUp, Eye, EyeOff, ArrowUp, ArrowDown, Wallet, X, Package, DollarSign, Share2, Camera, Loader2, Download } from 'lucide-react';
import { useNavigate } from 'react-router';
import CuentasPersonales from '@/react-app/components/CuentasPersonales';

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { useAuth } from '@/react-app/contexts/AuthContext';


interface OrderItem {
  item_number: number;
  quantity: number | null;
  description: string | null;
  unit_price: number | null;
  total_price: number | null;
  referencia?: string | null;
  product_id?: number | null;
}

interface Order {
  id: number;
  order_number: string;
  client_name: string;
  client_nit: string | null;
  order_date: string;
  total: number;
  items: OrderItem[];
  is_cancelled?: boolean;
  vendor_name?: string | null;
}

interface Client {
  id: number;
  name: string;
  nit: string;
}

interface Product {
  id: number;
  name: string;
  code: string;
}

interface EditableItem extends OrderItem {
  order_id: number;
  order_number: string;
  order_date: string;
  client_name: string;
  is_cancelled?: boolean;
}

interface Proveedor {
  id: number;
  nombre: string;
  nit: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  observaciones: string | null;
  tipo: string | null;
  categoria: string | null;
}

interface CuentaPorPagar {
  id: number;
  proveedor_id: number;
  proveedor_nombre?: string;
  fecha_registro: string;
  numero_factura: string;
  concepto: string;
  valor_total: number;
  monto_abonado: number;
  forma_pago: string;
  fecha_vencimiento: string;
  estado: 'pendiente' | 'pagada';
  fecha_pago: string | null;
  es_recurrente: boolean;
  frecuencia_dias: number | null;
  recordatorio_dias: number | null;
  proxima_fecha: string | null;
  cuenta_padre_id: number | null;
}

export default function Contabilidad() {
  const { isAdmin, user } = useAuth();
  const navigate = useNavigate();
  
  // Set default dates to current date
  const getCurrentDate = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  
  // Estados de Cuenta - Selectores de fecha tipo Reportes Financieros
  const currentYear = new Date().getFullYear();
  
  const [orders, setOrders] = useState<Order[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedClient, setSelectedClient] = useState('');
  const [startDate, setStartDate] = useState(getCurrentDate());
  const [endDate, setEndDate] = useState(getCurrentDate());
  const [startDay, setStartDay] = useState('1');
  const [startMonth, setStartMonth] = useState('0');
  const [startYear, setStartYear] = useState(String(currentYear));
  // Fecha final siempre por defecto al día actual (00:00 horas)
  const [endDay, setEndDay] = useState(String(new Date().getDate()));
  const [endMonth, setEndMonth] = useState(String(new Date().getMonth()));
  const [endYear, setEndYear] = useState(String(currentYear));
  const [dateError, setDateError] = useState<string | null>(null);
  
  // Validar fechas cuando cambian
  const validateDates = (sDay: string, sMonth: string, sYear: string, eDay: string, eMonth: string, eYear: string): string | null => {
    const sD = parseInt(sDay), sM = parseInt(sMonth), sY = parseInt(sYear);
    const eD = parseInt(eDay), eM = parseInt(eMonth), eY = parseInt(eYear);
    
    // Validar que los valores sean números válidos
    if (isNaN(sD) || isNaN(sM) || isNaN(sY) || isNaN(eD) || isNaN(eM) || isNaN(eY)) {
      return null; // No mostrar error si aún no están completos
    }
    
    // Validar días válidos (1-31)
    if (sD < 1 || sD > 31) return `⚠️ Día inicial inválido (${sD}). Debe ser entre 1 y 31.`;
    if (eD < 1 || eD > 31) return `⚠️ Día final inválido (${eD}). Debe ser entre 1 y 31.`;
    
    // Validar años razonables
    if (sY < 2000 || sY > 2100) return `⚠️ Año inicial fuera de rango (${sY}). Use años entre 2000-2100.`;
    if (eY < 2000 || eY > 2100) return `⚠️ Año final fuera de rango (${eY}). Use años entre 2000-2100.`;
    
    // Crear fechas para comparar
    const startDate = new Date(sY, sM, sD);
    const endDate = new Date(eY, eM, eD);
    
    // Validar que la fecha inicial no sea mayor que la final
    if (startDate > endDate) {
      return `⚠️ La fecha inicial (${sD}/${sM+1}/${sY}) es posterior a la fecha final (${eD}/${eM+1}/${eY}). Ajuste las fechas para que el rango sea válido.`;
    }
    
    // Validar rango máximo (ej: 2 años)
    const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays > 730) {
      return `⚠️ El rango de ${diffDays} días es muy amplio. Considere un rango menor a 2 años para mejor rendimiento.`;
    }
    
    return null;
  };
  
  // Efecto para validar fechas cuando cambian
  useEffect(() => {
    const error = validateDates(startDay, startMonth, startYear, endDay, endMonth, endYear);
    setDateError(error);
  }, [startDay, startMonth, startYear, endDay, endMonth, endYear]);
  
  const [showTimeTracking, setShowTimeTracking] = useState(false);
  const [showEditableView, setShowEditableView] = useState(false);
  const [showRetenciones, setShowRetenciones] = useState(false);
  const [showCuentasPorPagar, setShowCuentasPorPagar] = useState(false);
  const [showHistorial, setShowHistorial] = useState(false);
  const [showNomina, setShowNomina] = useState(false);
  const [editableItems, setEditableItems] = useState<EditableItem[]>([]);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingField, setEditingField] = useState<'price' | 'description' | 'quantity' | 'client' | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<number>>(new Set());
  const [editingValue, setEditingValue] = useState<string>('');
  const [companySettings, setCompanySettings] = useState<any>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  
  // Estados de Cuenta - Control visual para ocultar órdenes
  const [hiddenOrderIds, setHiddenOrderIds] = useState<Set<number>>(new Set());
  const [showHiddenOrders, setShowHiddenOrders] = useState(false);
  
  // Estados de Cuenta - Activar/Desactivar IVA
  const [ivaActivado, setIvaActivado] = useState(true);
  const [showShareModal, setShowShareModal] = useState(false);
  
  // Estados de Cuenta - Abono opcional
  const [abonoActivado, setAbonoActivado] = useState(false);
  const [valorAbono, setValorAbono] = useState<string>('');
  const [fechaAbono, setFechaAbono] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [searchResultsFromAPI, setSearchResultsFromAPI] = useState<Client[]>([]);
  const [isSearchingClients, setIsSearchingClients] = useState(false);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [orderNumberFilter, setOrderNumberFilter] = useState('');
  const [showClientEditDropdown, setShowClientEditDropdown] = useState(false);
  const [selectedClientIndex, setSelectedClientIndex] = useState<number>(-1);
  const [isSelectingFromDropdown, setIsSelectingFromDropdown] = useState(false);
  const [showProductEditDropdown, setShowProductEditDropdown] = useState(false);
  const [selectedProductIndex, setSelectedProductIndex] = useState<number>(-1);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [orderLimit, setOrderLimit] = useState<number>(() => {
    const saved = localStorage.getItem('contabilidad_order_limit');
    return saved ? parseInt(saved) : 100;
  });
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const [duplicateOrders, setDuplicateOrders] = useState<string[]>([]);
  
  // Pagination state for Estados de Cuenta
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(50);
  
  // Track which order IDs are already in historial (for color coding)
  const [orderIdsInHistorial, setOrderIdsInHistorial] = useState<Set<number>>(new Set());
  
  // Sort state for date column
  const [dateSortOrder, setDateSortOrder] = useState<'asc' | 'desc'>('desc');
  
  // Sort state for order number column
  const [orderNumberSortOrder, setOrderNumberSortOrder] = useState<'asc' | 'desc'>('asc');
  
  // Cuentas por pagar state
  const [cuentasPorPagar, setCuentasPorPagar] = useState<CuentaPorPagar[]>([]);
  const [allCuentasPorPagar, setAllCuentasPorPagar] = useState<CuentaPorPagar[]>([]); // Para estadísticas globales
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [cuentaFilter, setCuentaFilter] = useState<'todas' | 'pendiente' | 'pagada'>('todas');
  const [proveedorFilter, setProveedorFilter] = useState('');
  const [proveedorSearchText, setProveedorSearchText] = useState('');
  const [vencimientoFilter, setVencimientoFilter] = useState<'todas' | 'vencidas' | 'por_vencer' | 'pendientes' | 'pagadas'>('todas');
  const [showProveedorList, setShowProveedorList] = useState(false);
  const [showCuentasPersonales, setShowCuentasPersonales] = useState(false);
  const [showProveedorDropdown, setShowProveedorDropdown] = useState(false);
  const [selectedProveedorIndex, setSelectedProveedorIndex] = useState<number>(-1);
  const [totalValueFiltered, setTotalValueFiltered] = useState<number>(0);
  const [showTotalValue, setShowTotalValue] = useState(false);
  
  // Pagination state for Cuentas por Pagar
  const [cuentasPage, setCuentasPage] = useState(1);
  const [cuentasPerPage, setCuentasPerPage] = useState(25);
  const [cuentasTotalPages, setCuentasTotalPages] = useState(1);
  const [proveedoresPage, setProveedoresPage] = useState(1);
  const [isLoadingCuentas, setIsLoadingCuentas] = useState(false);
  const [proveedoresPerPage, setProveedoresPerPage] = useState(25);
  
  // Latest order info for selected client
  const [latestOrderGenerated, setLatestOrderGenerated] = useState<{order_number: string, order_date: string} | null>(null);
  const [latestOrderInHistory, setLatestOrderInHistory] = useState<{order_number: string, order_date: string} | null>(null);
  const [nextOrderAfterHistory, setNextOrderAfterHistory] = useState<{order_number: string, order_date: string} | null>(null);
  
  // Loading states for PDF and CAPTURE buttons
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [isGeneratingCapture, setIsGeneratingCapture] = useState(false);
  
  // Loading states for info cards
  const [loadingOrderGenerated, setLoadingOrderGenerated] = useState(false);
  const [loadingOrderInHistory, setLoadingOrderInHistory] = useState(false);
  const [loadingNextOrder, setLoadingNextOrder] = useState(false);

  useEffect(() => {
    loadClients();
  }, []);
  
  // Restaurar al entrar al módulo Estados de Cuenta
  useEffect(() => {
    if (showEditableView) {
      const savedState = localStorage.getItem('estados_cuenta_memory');
      if (savedState) {
        try {
          const parsed = JSON.parse(savedState);
          
          // Solo restaurar criterios de búsqueda - NO restaurar datos ni tarjetas
          if (parsed.selectedClient !== undefined) setSelectedClient(parsed.selectedClient);
          if (parsed.searchQuery !== undefined) setSearchQuery(parsed.searchQuery);
          if (parsed.orderNumberFilter !== undefined) setOrderNumberFilter(parsed.orderNumberFilter);
          if (parsed.startDay !== undefined) setStartDay(parsed.startDay);
          if (parsed.startMonth !== undefined) setStartMonth(parsed.startMonth);
          if (parsed.startYear !== undefined) setStartYear(parsed.startYear);
          if (parsed.endDay !== undefined) setEndDay(parsed.endDay);
          if (parsed.endMonth !== undefined) setEndMonth(parsed.endMonth);
          if (parsed.endYear !== undefined) setEndYear(parsed.endYear);
          
          // No establecer isRestoringState - las tarjetas se cargarán automáticamente con el useEffect de selectedClient
        } catch (e) {
          console.error('Error loading saved state:', e);
        }
      }
    }
  }, [showEditableView]);
  
  // Guardar al salir del módulo Estados de Cuenta
  const prevShowEditableView = useRef(showEditableView);
  useEffect(() => {
    // Si estamos saliendo del módulo (cambiando de true a false), guardar solo criterios de búsqueda
    if (prevShowEditableView.current === true && showEditableView === false) {
      const stateToSave = {
        selectedClient,
        searchQuery,
        orderNumberFilter,
        startDay,
        startMonth,
        startYear,
        endDay,
        endMonth,
        endYear
        // NO guardar orders, editableItems ni tarjetas - se recargarán automáticamente
      };
      localStorage.setItem('estados_cuenta_memory', JSON.stringify(stateToSave));
    }
    prevShowEditableView.current = showEditableView;
  }, [showEditableView, selectedClient, searchQuery, orderNumberFilter, startDay, startMonth, startYear, endDay, endMonth, endYear]);
  

  
  // Load latest order info when client is selected
  useEffect(() => {
    if (selectedClient) {
      loadLatestOrderInfo(selectedClient);
    } else {
      setLatestOrderGenerated(null);
      setLatestOrderInHistory(null);
      setNextOrderAfterHistory(null);
    }
  }, [selectedClient]);



  useEffect(() => {
    if (showEditableView && orders.length > 0) {
      loadEditableItems();
    }
  }, [showEditableView, orders, startDate, endDate, selectedClient]);

  const loadClients = async () => {
    try {
      const [clientsRes, settingsRes, productsRes] = await Promise.all([
        fetch('/api/clients'),
        fetch('/api/settings'),
        fetch('/api/products'),
      ]);
      
      if (clientsRes.ok) {
        const clientsData = await clientsRes.json();
        setClients(clientsData);
        
        if (settingsRes.ok) {
          const settingsData = await settingsRes.json();
          setCompanySettings(settingsData);
        }
      }
      
      if (productsRes.ok) {
        const productsData = await productsRes.json();
        setProducts(productsData);
      }
    } catch (error) {
      console.error('Error loading data:', error);
    }
  };

  // Buscar clientes desde la API (para búsquedas con más de 500 clientes)
  const searchClientsFromAPI = async (query: string) => {
    if (!query || query.trim().length < 1) {
      setSearchResultsFromAPI([]);
      return;
    }
    
    setIsSearchingClients(true);
    try {
      const response = await fetch(`/api/clients?search=${encodeURIComponent(query.trim())}&limit=50`);
      if (response.ok) {
        const results = await response.json();
        setSearchResultsFromAPI(results);
      }
    } catch (error) {
      console.error('Error searching clients:', error);
    } finally {
      setIsSearchingClients(false);
    }
  };

  // loadOrders acepta parámetros opcionales para evitar problemas de estado desincronizado
  // Cuando se llama desde setQuickFilter, las fechas se pasan directamente
  // Cuando se llama desde el botón Buscar, usa los valores del estado
  const loadOrderIdsInHistorial = async () => {
    try {
      const response = await fetch('/api/estado-cuenta-historial/all-order-ids');
      if (response.ok) {
        const { orderIds } = await response.json();
        setOrderIdsInHistorial(new Set(orderIds));
      }
    } catch (error) {
      console.error('Error loading historial order IDs:', error);
    }
  };

  const loadOrders = async (overrideStartDate?: string, overrideEndDate?: string, overrideClient?: string, searchOrderNumber?: string) => {
    setIsLoadingOrders(true);
    try {
      // Usar parámetros pasados o valores del estado
      const effectiveStartDate = overrideStartDate !== undefined ? overrideStartDate : startDate;
      const effectiveEndDate = overrideEndDate !== undefined ? overrideEndDate : endDate;
      const effectiveClient = overrideClient !== undefined ? overrideClient : selectedClient;
      const effectiveOrderNumber = searchOrderNumber !== undefined ? searchOrderNumber : orderNumberFilter;
      
      // PAGINACIÓN REAL DEL SERVIDOR: Enviar filtros al backend
      const params = new URLSearchParams();
      
      // Si se busca por número de orden, NO aplicar filtros de fecha
      if (effectiveOrderNumber) {
        params.append('order_number', effectiveOrderNumber);
      } else {
        // Solo aplicar filtros de fecha si NO se está buscando por número de orden
        if (effectiveStartDate) {
          params.append('start_date', effectiveStartDate);
        }
        
        if (effectiveEndDate) {
          params.append('end_date', effectiveEndDate);
        }
        
        if (effectiveClient) {
          params.append('client_name', effectiveClient);
        }
      }
      
      // Agregar límite de órdenes desde la configuración
      params.append('limit', orderLimit.toString());
      
      const ordersRes = await fetch(`/api/orders?${params.toString()}`);
      
      if (ordersRes.ok) {
        const ordersData = await ordersRes.json();
        setOrders(ordersData);
        
        // Cargar ítems editables inmediatamente después de obtener las órdenes
        // Esto evita problemas de sincronización del estado
        const items: EditableItem[] = [];
        ordersData.forEach((order: Order) => {
          if (order.items && Array.isArray(order.items)) {
            order.items.forEach((item: OrderItem) => {
              items.push({
                ...item,
                order_id: order.id,
                order_number: order.order_number,
                order_date: order.order_date,
                client_name: order.client_name,
                is_cancelled: order.is_cancelled
              });
            });
          }
        });
        setEditableItems(items);
        
        // Load historial order IDs for color coding
        loadOrderIdsInHistorial();
      } else {
        throw new Error('Error al cargar órdenes: ' + ordersRes.status);
      }
    } catch (error) {
      console.error('Error loading orders:', error);
      alert('Error al cargar las órdenes. Por favor, intente de nuevo.');
      setOrders([]);
      setEditableItems([]);
    } finally {
      setIsLoadingOrders(false);
    }
  };

  // Prevent multiple simultaneous calls to loadLatestOrderInfo
  const loadingLatestOrderInfoRef = useRef(false);
  const latestOrderInfoClientRef = useRef<string | null>(null);

  const loadLatestOrderInfo = async (clientName: string) => {
    // Skip if already loading for the same client
    if (loadingLatestOrderInfoRef.current && latestOrderInfoClientRef.current === clientName) {
      console.log('⏭️ Skipping duplicate loadLatestOrderInfo call for:', clientName);
      return;
    }
    
    console.log('🔍 Loading latest order info for:', clientName);
    
    // Mark as loading
    loadingLatestOrderInfoRef.current = true;
    latestOrderInfoClientRef.current = clientName;
    
    // Set loading states to true at the start
    setLoadingOrderGenerated(true);
    setLoadingOrderInHistory(true);
    setLoadingNextOrder(true);
    
    try {
      // Reset states first
      setLatestOrderGenerated(null);
      setLatestOrderInHistory(null);
      setNextOrderAfterHistory(null);
      
      // Use optimized endpoint that fetches all info in one request with timeout
      const params = new URLSearchParams();
      params.append('client_name', clientName);
      
      // Add timeout to prevent infinite loading with large datasets
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout
      
      const response = await fetch(`/api/orders-latest-info?${params.toString()}`, {
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      
      if (response.ok) {
        const data = await response.json();
        console.log('📦 Latest order info:', data);
        
        setLatestOrderGenerated(data.latestGenerated);
        setLatestOrderInHistory(data.latestInHistory);
        setNextOrderAfterHistory(data.nextOrderAfterHistory);
      } else {
        console.error('❌ API returned error:', response.status);
        // Set error state but don't null - let cards show error message
        setLatestOrderGenerated({ order_number: 'Error', order_date: '' });
        setLatestOrderInHistory({ order_number: 'Error', order_date: '' });
        setNextOrderAfterHistory(null);
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        console.error('⏱️ Timeout loading order info - dataset too large');
        // Show timeout message in cards
        setLatestOrderGenerated({ order_number: 'Timeout', order_date: '' });
        setLatestOrderInHistory({ order_number: 'Timeout', order_date: '' });
        setNextOrderAfterHistory(null);
      } else {
        console.error('❌ Error loading latest order info:', error);
        setLatestOrderGenerated({ order_number: 'Error', order_date: '' });
        setLatestOrderInHistory({ order_number: 'Error', order_date: '' });
        setNextOrderAfterHistory(null);
      }
    } finally {
      // Ensure loading states are cleared even on error
      setLoadingOrderGenerated(false);
      setLoadingOrderInHistory(false);
      setLoadingNextOrder(false);
      
      // Mark as not loading
      loadingLatestOrderInfoRef.current = false;
      latestOrderInfoClientRef.current = null;
    }
  };

  const loadCuentasPorPagar = async () => {
    setIsLoadingCuentas(true);
    try {
      // Construir parámetros de filtros para el servidor
      const params = new URLSearchParams();
      params.append('page', cuentasPage.toString());
      params.append('limit', cuentasPerPage.toString());
      
      if (cuentaFilter !== 'todas') {
        params.append('estado', cuentaFilter);
      }
      
      if (vencimientoFilter !== 'todas') {
        params.append('vencimiento', vencimientoFilter);
      }
      
      // Priorizar proveedorFilter (ID) si existe, sino usar búsqueda por texto
      if (proveedorFilter) {
        params.append('proveedor_id', proveedorFilter);
      } else if (proveedorSearchText.trim()) {
        params.append('proveedor_search', proveedorSearchText.trim());
      }
      
      const response = await fetch(`/api/cuentas-por-pagar?${params.toString()}`);
      if (response.ok) {
        const data = await response.json();
        setCuentasPorPagar(data);
        
        // Capturar suma total de valores filtrados
        const totalValue = response.headers.get('X-Total-Value');
        setTotalValueFiltered(totalValue ? parseFloat(totalValue) : 0);
        
        // Capturar total de páginas del servidor
        const totalPages = response.headers.get('X-Total-Pages');
        setCuentasTotalPages(totalPages ? parseInt(totalPages) : 1);
      }

      // Cargar todas las cuentas sin filtros para estadísticas globales
      const allResponse = await fetch('/api/cuentas-por-pagar?limit=10000');
      if (allResponse.ok) {
        const allData = await allResponse.json();
        setAllCuentasPorPagar(allData);
      }
    } catch (error) {
      console.error('Error loading cuentas por pagar:', error);
    } finally {
      setIsLoadingCuentas(false);
    }
  };

  const loadProveedores = async () => {
    try {
      const response = await fetch('/api/proveedores');
      if (response.ok) {
        const data = await response.json();
        setProveedores(data);
      }
    } catch (error) {
      console.error('Error loading proveedores:', error);
    }
  };

  const getColombiaDate = () => {
    // Obtener la fecha actual en zona horaria de Colombia (America/Bogota)
    const now = new Date();
    const colombiaTimeString = now.toLocaleString('en-US', { timeZone: 'America/Bogota' });
    return new Date(colombiaTimeString);
  };

  const formatDateForFilter = (date: Date): string => {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };



  const applyFilters = useCallback(() => {
    // El filtrado ahora se hace en el servidor, así que solo retornamos las órdenes
    // que ya vienen filtradas del backend
    return orders;
  }, [orders]);

  const loadEditableItems = useCallback(() => {
    const filtered = applyFilters();
    const items: EditableItem[] = [];
    
    filtered.forEach(order => {
      if (order.items && Array.isArray(order.items)) {
        order.items.forEach(item => {
          items.push({
            ...item,
            order_id: order.id,
            order_number: order.order_number,
            order_date: order.order_date,
            client_name: order.client_name,
            is_cancelled: order.is_cancelled
          });
        });
      }
    });
    
    setEditableItems(items);
  }, [applyFilters]);

  const updateItem = async (itemNumber: number, orderId: number, updates: { unit_price?: number, description?: string, quantity?: number, product_id?: number }) => {
    try {
      const response = await fetch(`/api/orders/${orderId}/items/${itemNumber}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });

      if (response.ok) {
        setEditableItems(prev => prev.map(item => {
          if (item.order_id === orderId && item.item_number === itemNumber) {
            return { ...item, ...updates };
          }
          return item;
        }));
        
        setEditingItemId(null);
        setEditingField(null);
        setEditingValue('');
        
        loadOrders();
      } else {
        const errorData = await response.json();
        console.error('Update failed:', errorData);
        alert(`Error: ${errorData.error}`);
        setEditingItemId(null);
        setEditingField(null);
        setEditingValue('');
      }
    } catch (error) {
      console.error('Error updating item:', error);
      alert('Error de conexión al actualizar el ítem');
      setEditingItemId(null);
      setEditingField(null);
      setEditingValue('');
    }
  };

  const updateOrderClient = async (orderId: number, clientName: string) => {
    try {
      const response = await fetch(`/api/orders/${orderId}/client`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_name: clientName })
      });

      if (response.ok) {
        // Actualizar todas las filas de esta orden con el nuevo nombre de cliente
        setEditableItems(prev => prev.map(item => {
          if (item.order_id === orderId) {
            return { ...item, client_name: clientName };
          }
          return item;
        }));
        
        setOrders(prev => prev.map(order => {
          if (order.id === orderId) {
            return { ...order, client_name: clientName };
          }
          return order;
        }));
        
        setEditingItemId(null);
        setEditingField(null);
        setEditingValue('');
        
        // Notificar a otros módulos (como Home/Órdenes) que se actualizó una orden
        // Esto permite sincronización en tiempo real entre módulos
        localStorage.setItem('order-updated', JSON.stringify({ 
          orderId, 
          timestamp: Date.now() 
        }));
      } else {
        const errorData = await response.json();
        console.error('Update failed:', errorData);
        alert(`Error: ${errorData.error}`);
        setEditingItemId(null);
        setEditingField(null);
        setEditingValue('');
      }
    } catch (error) {
      console.error('Error updating client:', error);
      alert('Error de conexión al actualizar el cliente');
      setEditingItemId(null);
      setEditingField(null);
      setEditingValue('');
    }
  };

  const toggleOrderSelection = useCallback((orderId: number, isCancelled?: boolean) => {
    // No permitir seleccionar órdenes canceladas
    if (isCancelled) {
      return;
    }
    
    setSelectedOrderIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(orderId)) {
        newSet.delete(orderId);
      } else {
        newSet.add(orderId);
      }
      return newSet;
    });
  }, []);

  const toggleOrderVisibility = useCallback((orderId: number) => {
    const isCurrentlyHidden = hiddenOrderIds.has(orderId);
    
    setHiddenOrderIds(prev => {
      const newSet = new Set(prev);
      if (isCurrentlyHidden) {
        newSet.delete(orderId);
      } else {
        newSet.add(orderId);
      }
      return newSet;
    });
    
    // OJO manda sobre CHULITO: Si ocultamos la orden, automáticamente la desmarcamos
    if (!isCurrentlyHidden) {
      setSelectedOrderIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(orderId);
        return newSet;
      });
    }
  }, [hiddenOrderIds]);

  const toggleOrderCancelled = useCallback(async (orderId: number, currentStatus: boolean) => {
    try {
      const response = await fetch(`/api/orders/${orderId}/cancel`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_cancelled: !currentStatus })
      });

      if (response.ok) {
        // Actualizar el estado local
        setOrders(prev => prev.map(order => 
          order.id === orderId ? { ...order, is_cancelled: !currentStatus } : order
        ));
        
        setEditableItems(prev => prev.map(item =>
          item.order_id === orderId ? { ...item, is_cancelled: !currentStatus } : item
        ));
        
        // Si se marca como cancelada, deseleccionar
        if (!currentStatus) {
          setSelectedOrderIds(prev => {
            const newSet = new Set(prev);
            newSet.delete(orderId);
            return newSet;
          });
        }
      } else {
        const error = await response.json();
        alert(`Error: ${error.error}`);
      }
    } catch (error) {
      console.error('Error toggling order cancelled status:', error);
      alert('Error al cambiar el estado de la orden');
    }
  }, []);

  const formatDate = useCallback((dateString: string) => {
    if (!dateString) return '-';
    // Parse date as local to avoid timezone issues with YYYY-MM-DD format
    const parts = dateString.split('-');
    if (parts.length === 3) {
      const [year, month, day] = parts;
      return `${day}/${month}/${year}`;
    }
    // Fallback for other formats
    const date = new Date(dateString + 'T12:00:00');
    if (isNaN(date.getTime())) return '-';
    return date.toLocaleDateString('es-CO', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  }, []);



  const formatCurrency = useCallback((amount: number) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0,
    }).format(amount);
  }, []);

  // Export all data to CSV files
  const exportAllData = async () => {
    setIsExporting(true);
    try {
      // Fetch all data
      const [ordersRes, clientsRes, pinzasRes, lineaturasRes, orderItemsRes, cuentasRes, proveedoresRes] = await Promise.all([
        fetch('/api/orders?limit=100000'),
        fetch('/api/clients'),
        fetch('/api/pinzas'),
        fetch('/api/lineaturas'),
        fetch('/api/order-items-all'),
        fetch('/api/cuentas-por-pagar'),
        fetch('/api/proveedores')
      ]);
      
      const ordersData = await ordersRes.json();
      const clientsData = await clientsRes.json();
      const pinzasData = await pinzasRes.json();
      const lineaturasData = await lineaturasRes.json();
      const orderItemsData = orderItemsRes.ok ? await orderItemsRes.json() : [];
      const cuentasData = cuentasRes.ok ? await cuentasRes.json() : [];
      const proveedoresData = proveedoresRes.ok ? await proveedoresRes.json() : [];

      // Helper to convert array to CSV
      const arrayToCSV = (data: any[], columns: { key: string; header: string }[]) => {
        if (!data || data.length === 0) return '';
        const header = columns.map(c => c.header).join(',');
        const rows = data.map(row => 
          columns.map(c => {
            const val = row[c.key];
            if (val === null || val === undefined) return '';
            const str = String(val).replace(/"/g, '""');
            return str.includes(',') || str.includes('"') || str.includes('\n') ? `"${str}"` : str;
          }).join(',')
        );
        return [header, ...rows].join('\n');
      };

      // Download helper
      const downloadCSV = (content: string, filename: string) => {
        const blob = new Blob(['\ufeff' + content], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
      };

      // Export Orders
      const ordersCSV = arrayToCSV(ordersData, [
        { key: 'id', header: 'ID' },
        { key: 'order_number', header: 'Número Orden' },
        { key: 'client_id', header: 'ID Cliente' },
        { key: 'client_name', header: 'Nombre Cliente' },
        { key: 'client_nit', header: 'NIT' },
        { key: 'client_phone', header: 'Teléfono' },
        { key: 'client_address', header: 'Dirección' },
        { key: 'client_city', header: 'Ciudad' },
        { key: 'vendor_name', header: 'Vendedor' },
        { key: 'subtotal', header: 'Subtotal' },
        { key: 'iva_percentage', header: 'IVA %' },
        { key: 'iva_amount', header: 'IVA Valor' },
        { key: 'total', header: 'Total' },
        { key: 'observations', header: 'Observaciones' },
        { key: 'order_date', header: 'Fecha' },
        { key: 'order_time', header: 'Hora' },
        { key: 'is_cancelled', header: 'Cancelada' },
        { key: 'created_at', header: 'Creada' }
      ]);
      downloadCSV(ordersCSV, 'ordenes.csv');

      // Export Order Items
      if (orderItemsData && orderItemsData.length > 0) {
        const itemsCSV = arrayToCSV(orderItemsData, [
          { key: 'id', header: 'ID' },
          { key: 'order_id', header: 'ID Orden' },
          { key: 'item_number', header: 'Número Item' },
          { key: 'quantity', header: 'Cantidad' },
          { key: 'description', header: 'Descripción' },
          { key: 'referencia', header: 'Referencia' },
          { key: 'pinza', header: 'Pinza' },
          { key: 'lineatura', header: 'Lineatura' },
          { key: 'unit_price', header: 'Precio Unitario' },
          { key: 'total_price', header: 'Precio Total' }
        ]);
        downloadCSV(itemsCSV, 'items_ordenes.csv');
      }

      // Export Clients
      const clientsCSV = arrayToCSV(clientsData, [
        { key: 'id', header: 'ID' },
        { key: 'name', header: 'Nombre' },
        { key: 'nit', header: 'NIT' },
        { key: 'phone', header: 'Teléfono' },
        { key: 'address', header: 'Dirección' },
        { key: 'city', header: 'Ciudad' },
        { key: 'email', header: 'Email' },
        { key: 'created_at', header: 'Creado' }
      ]);
      downloadCSV(clientsCSV, 'clientes.csv');

      // Export Pinzas
      const pinzasCSV = arrayToCSV(pinzasData, [
        { key: 'id', header: 'ID' },
        { key: 'name', header: 'Nombre' },
        { key: 'created_at', header: 'Creado' }
      ]);
      downloadCSV(pinzasCSV, 'pinzas.csv');

      // Export Lineaturas
      const lineaturasCSV = arrayToCSV(lineaturasData, [
        { key: 'id', header: 'ID' },
        { key: 'name', header: 'Nombre' },
        { key: 'created_at', header: 'Creado' }
      ]);
      downloadCSV(lineaturasCSV, 'lineaturas.csv');

      // Export Proveedores
      const proveedoresArray = Array.isArray(proveedoresData) ? proveedoresData : (proveedoresData.proveedores || []);
      if (proveedoresArray.length > 0) {
        const proveedoresCSV = arrayToCSV(proveedoresArray, [
          { key: 'id', header: 'ID' },
          { key: 'nombre', header: 'Nombre' },
          { key: 'nit', header: 'NIT' },
          { key: 'telefono', header: 'Teléfono' },
          { key: 'email', header: 'Email' },
          { key: 'direccion', header: 'Dirección' },
          { key: 'tipo', header: 'Tipo' },
          { key: 'categoria', header: 'Categoría' },
          { key: 'observaciones', header: 'Observaciones' },
          { key: 'created_at', header: 'Creado' }
        ]);
        downloadCSV(proveedoresCSV, 'proveedores.csv');
      }

      // Export Cuentas por Pagar
      const cuentasArray = Array.isArray(cuentasData) ? cuentasData : (cuentasData.cuentas || []);
      if (cuentasArray.length > 0) {
        const cuentasCSV = arrayToCSV(cuentasArray, [
          { key: 'id', header: 'ID' },
          { key: 'proveedor_id', header: 'ID Proveedor' },
          { key: 'proveedor_nombre', header: 'Proveedor' },
          { key: 'fecha_registro', header: 'Fecha Registro' },
          { key: 'numero_factura', header: 'Número Factura' },
          { key: 'concepto', header: 'Concepto' },
          { key: 'valor_total', header: 'Valor Total' },
          { key: 'monto_abonado', header: 'Monto Abonado' },
          { key: 'forma_pago', header: 'Forma Pago' },
          { key: 'fecha_vencimiento', header: 'Fecha Vencimiento' },
          { key: 'estado', header: 'Estado' },
          { key: 'fecha_pago', header: 'Fecha Pago' },
          { key: 'created_at', header: 'Creado' }
        ]);
        downloadCSV(cuentasCSV, 'cuentas_por_pagar.csv');
      }

      alert('✅ Datos exportados correctamente:\n- ordenes.csv\n- items_ordenes.csv\n- clientes.csv\n- pinzas.csv\n- lineaturas.csv\n- proveedores.csv\n- cuentas_por_pagar.csv');
    } catch (error) {
      console.error('Error exporting data:', error);
      alert('Error al exportar los datos');
    } finally {
      setIsExporting(false);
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

  const exportToExcel = useCallback(() => {
    const filteredOrders = applyFilters();
    // Filtrar órdenes ocultas y seleccionadas
    const ordersToExport = selectedOrderIds.size > 0
      ? filteredOrders.filter(o => selectedOrderIds.has(o.id) && !hiddenOrderIds.has(o.id))
      : filteredOrders.filter(o => !hiddenOrderIds.has(o.id));
    
    if (ordersToExport.length === 0) {
      alert('No hay órdenes para exportar con los filtros seleccionados');
      return;
    }

    const excelData: any[] = [];
    
    ordersToExport.forEach(order => {
      if (order.items && Array.isArray(order.items)) {
        order.items.forEach(item => {
          const qty = item.quantity || 0;
          const unitPrice = item.unit_price || 0;
          const totalPrice = qty * unitPrice;
          
          excelData.push({
            'ORDEN': order.order_number,
            'FECHA': formatDate(order.order_date),
            'CLIENTE': order.client_name,
            'DESCRIPCION': item.description || '',
            'CANTIDAD': qty,
            'VALOR UNITARIO': unitPrice,
            'TOTAL': totalPrice
          });
        });
      }
    });

    const worksheet = XLSX.utils.json_to_sheet(excelData);
    
    worksheet['!cols'] = [
      { wch: 15 },
      { wch: 12 },
      { wch: 25 },
      { wch: 40 },
      { wch: 10 },
      { wch: 15 },
      { wch: 15 }
    ];

    if (excelData.length > 0) {
      const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
      worksheet['!autofilter'] = { ref: XLSX.utils.encode_range(range) };
    }

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Órdenes');

    let filename = 'backup_ordenes_';
    if (selectedClient) {
      filename += selectedClient.replace(/\s+/g, '_') + '_';
    }
    if (startDate && endDate) {
      filename += `${startDate}_${endDate}`;
    } else if (startDate) {
      filename += `desde_${startDate}`;
    } else if (endDate) {
      filename += `hasta_${endDate}`;
    } else {
      filename += new Date().toISOString().split('T')[0];
    }
    filename += '.xlsx';

    XLSX.writeFile(workbook, filename);
  }, [applyFilters, selectedOrderIds, selectedClient, startDate, endDate, formatDate, hiddenOrderIds]);

  const generateScreenshot = async (saveToHistorial: boolean) => {
    setIsGeneratingCapture(true);
    const filteredOrders = applyFilters();
    let ordersToExport = selectedOrderIds.size > 0
      ? filteredOrders.filter(o => selectedOrderIds.has(o.id) && !hiddenOrderIds.has(o.id))
      : filteredOrders.filter(o => !hiddenOrderIds.has(o.id));
    
    ordersToExport = ordersToExport.sort((a, b) => {
      const numA = parseInt(a.order_number.replace(/\D/g, ''));
      const numB = parseInt(b.order_number.replace(/\D/g, ''));
      return numA - numB;
    });
    
    if (ordersToExport.length === 0) {
      alert('No hay órdenes para exportar con los filtros seleccionados');
      setIsGeneratingCapture(false);
      return;
    }

    // Si se debe guardar en historial, hacer el proceso completo
    if (saveToHistorial) {
      try {
        const ordenesIds = ordersToExport.map(o => o.id);
        const response = await fetch('/api/estado-cuenta-historial/verificar-duplicados', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ordenes_ids: ordenesIds })
        });

        if (response.ok) {
          const result = await response.json();
          if (result.tiene_duplicados) {
            setDuplicateOrders(result.ordenes_duplicadas);
            setShowDuplicateModal(true);
            setIsGeneratingCapture(false);
            return;
          }
        }
      } catch (error) {
        console.error('Error verificando duplicados:', error);
        alert('Error al verificar duplicados. Por favor, intenta de nuevo.');
        setIsGeneratingCapture(false);
        return;
      }

      // Calcular totales para guardar en historial
      const subtotalHistorial = ordersToExport.reduce((sum, order) => 
        sum + (order.items && Array.isArray(order.items) ? order.items.reduce((itemSum, item) => itemSum + ((item.quantity || 0) * (item.unit_price || 0)), 0) : 0), 0);
      const ivaHistorial = ivaActivado ? Math.ceil(subtotalHistorial * 0.19) : 0;
      const abonoHistorial = abonoActivado ? (parseFloat(valorAbono) || 0) : 0;
      const totalHistorial = subtotalHistorial + ivaHistorial - abonoHistorial;
      const totalItemsHistorial = ordersToExport.reduce((sum, order) => sum + (order.items?.length || 0), 0);

      // Guardar en historial
      const ordenesIds = ordersToExport.map(o => o.id).join(',');
      const selectedClientData = clients.find(c => c.name === selectedClient);
      const clientName = selectedClient || 'TODOS LOS CLIENTES';
      
      const saveResponse = await fetch('/api/estado-cuenta-historial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cliente_nombre: clientName,
          cliente_nit: selectedClientData?.nit || ordersToExport[0]?.client_nit || '',
          fecha_inicio: startDate || null,
          fecha_fin: endDate || null,
          total_ordenes: ordersToExport.length,
          total_items: totalItemsHistorial,
          subtotal: subtotalHistorial,
          iva: ivaHistorial,
          abono: abonoHistorial > 0 ? abonoHistorial : null,
          total: totalHistorial,
          ordenes_ids: ordenesIds,
          generado_por: user?.name || null
        })
      });

      if (!saveResponse.ok) {
        alert('Error al guardar en el historial');
        setIsGeneratingCapture(false);
        return;
      }
      
      // Actualizar tarjetas de información automáticamente
      if (selectedClient) {
        await loadLatestOrderInfo(selectedClient);
      }
    }

    // Generar imagen usando html2canvas (mejor manejo de SVG)
    try {
      // Calcular totales
      const subtotal = ordersToExport.reduce((sum, order) => 
        sum + (order.items && Array.isArray(order.items) ? order.items.reduce((itemSum, item) => itemSum + ((item.quantity || 0) * (item.unit_price || 0)), 0) : 0), 0);
      const iva = ivaActivado ? Math.ceil(subtotal * 0.19) : 0;
      const abono = abonoActivado ? (parseFloat(valorAbono) || 0) : 0;
      const total = subtotal + iva - abono;

      const fecha = new Date().toLocaleDateString('es-CO', { 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
      });

      // Crear elemento HTML temporal fuera de la vista
      const container = document.createElement('div');
      container.style.position = 'fixed';
      container.style.left = '-9999px';
      container.style.width = '1200px';
      container.style.background = 'linear-gradient(to bottom, #f8f9fa, #e9ecef)';
      container.style.padding = '40px';
      container.style.fontFamily = 'Inter, sans-serif';
      container.style.border = '8px solid #2563eb';

      // Construir HTML con tabla
      let html = `
        <div style="text-align: center; margin-bottom: 20px;">
          <div style="margin-bottom: 15px;">
            <h1 style="color: #000000; font-size: 42px; margin: 0; font-weight: 900; letter-spacing: 3px; line-height: 1;">PUNTOGRAF</h1>
            <p style="color: #2563eb; font-size: 18px; margin: 5px 0 0 0; font-weight: 600; letter-spacing: 1px;">DIGITAL SAS</p>
          </div>
          <hr style="border: none; border-top: 2px solid #2563eb; margin: 15px 0;" />
          <h2 style="color: #2563eb; font-size: 36px; margin: 10px 0; font-weight: bold;">ESTADO DE CUENTA</h2>
          <h3 style="color: #1f2937; font-size: 28px; margin: 8px 0; font-weight: bold;">${selectedClient || 'TODOS LOS CLIENTES'}</h3>
          <p style="color: #6b7280; font-size: 20px; margin: 5px 0;">${fecha}</p>
          <hr style="border: none; border-top: 1px solid #d1d5db; margin: 15px 0;" />
        </div>
        
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
          <thead>
            <tr style="background: #2563eb; color: white;">
              <th style="padding: 12px; text-align: left; font-size: 18px; font-weight: bold;">ORDEN</th>
              <th style="padding: 12px; text-align: left; font-size: 18px; font-weight: bold;">FECHA</th>
              <th style="padding: 12px; text-align: left; font-size: 18px; font-weight: bold;">DESCRIPCIÓN</th>
              <th style="padding: 12px; text-align: right; font-size: 18px; font-weight: bold;">CANT.</th>
              <th style="padding: 12px; text-align: right; font-size: 18px; font-weight: bold;">P. UNIT.</th>
              <th style="padding: 12px; text-align: right; font-size: 18px; font-weight: bold;">TOTAL</th>
            </tr>
          </thead>
          <tbody>
      `;

      ordersToExport.forEach((order, orderIndex) => {
        if (order.items && Array.isArray(order.items)) {
          order.items.forEach((item) => {
            const rowBg = orderIndex % 2 === 0 ? '#ffffff' : '#f3f4f6';
            html += `
              <tr style="background: ${rowBg};">
                <td style="padding: 10px; font-size: 16px; border-bottom: 1px solid #e5e7eb;">${order.order_number}</td>
                <td style="padding: 10px; font-size: 16px; border-bottom: 1px solid #e5e7eb;">${new Date(order.order_date).toLocaleDateString('es-CO')}</td>
                <td style="padding: 10px; font-size: 16px; border-bottom: 1px solid #e5e7eb;">${item.description || '-'}</td>
                <td style="padding: 10px; font-size: 16px; text-align: right; border-bottom: 1px solid #e5e7eb;">${item.quantity || 0}</td>
                <td style="padding: 10px; font-size: 16px; text-align: right; border-bottom: 1px solid #e5e7eb;">${formatCurrency(item.unit_price || 0)}</td>
                <td style="padding: 10px; font-size: 16px; text-align: right; border-bottom: 1px solid #e5e7eb;">${formatCurrency((item.quantity || 0) * (item.unit_price || 0))}</td>
              </tr>
            `;
          });
        }
      });

      html += `
          </tbody>
        </table>
        
        <hr style="border: none; border-top: 2px solid #2563eb; margin: 30px 0;" />
        
        <div style="text-align: right; margin-top: 30px;">
          <p style="font-size: 24px; font-weight: bold; color: #1f2937; margin: 10px 0;">
            SUBTOTAL: <span style="margin-left: 20px;">${formatCurrency(subtotal)}</span>
          </p>
      `;

      if (ivaActivado) {
        html += `
          <p style="font-size: 24px; font-weight: bold; color: #1f2937; margin: 10px 0;">
            IVA (19%): <span style="margin-left: 20px;">${formatCurrency(iva)}</span>
          </p>
        `;
      }

      if (abonoActivado && abono > 0) {
        html += `
          <p style="font-size: 24px; font-weight: bold; color: #dc2626; margin: 10px 0;">
            ABONO: <span style="margin-left: 20px;">- ${formatCurrency(abono)}</span>
          </p>
        `;
      }

      html += `
          <p style="font-size: 32px; font-weight: bold; color: #2563eb; margin: 20px 0;">
            TOTAL: <span style="margin-left: 20px;">${formatCurrency(total)}</span>
          </p>
        </div>
      `;

      container.innerHTML = html;
      document.body.appendChild(container);

      // Importar html2canvas y capturar
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(container, {
        scale: 2,
        backgroundColor: '#f8f9fa',
        logging: false,
        useCORS: true,
        allowTaint: true
      });

      // Remover elemento temporal
      document.body.removeChild(container);

      // Convertir a blob y descargar como JPG
      canvas.toBlob((blob) => {
        if (blob) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          const clientName = selectedClient || 'TODOS_LOS_CLIENTES';
          const dateStr = new Date().toISOString().split('T')[0];
          a.download = `Estado_Cuenta_${clientName}_${dateStr}.jpg`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          
          if (saveToHistorial) {
            alert('Estado de cuenta guardado en historial e imagen descargada');
          } else {
            alert('Imagen descargada exitosamente');
          }
        }
      }, 'image/jpeg', 0.95);
    } catch (error) {
      console.error('Error al generar la captura:', error);
      alert('Error al generar la imagen');
    } finally {
      setIsGeneratingCapture(false);
    }
  };

  const generatePDF = async () => {
    setIsGeneratingPDF(true);
    const filteredOrders = applyFilters();
    // Filtrar órdenes ocultas y seleccionadas
    let ordersToExport = selectedOrderIds.size > 0
      ? filteredOrders.filter(o => selectedOrderIds.has(o.id) && !hiddenOrderIds.has(o.id))
      : filteredOrders.filter(o => !hiddenOrderIds.has(o.id));
    
    // Ordenar de menor a mayor por número de orden
    ordersToExport = ordersToExport.sort((a, b) => {
      const numA = parseInt(a.order_number.replace(/\D/g, ''));
      const numB = parseInt(b.order_number.replace(/\D/g, ''));
      return numA - numB;
    });
    
    if (ordersToExport.length === 0) {
      alert('No hay órdenes para exportar con los filtros seleccionados');
      setIsGeneratingPDF(false);
      return;
    }

    // VALIDACIÓN: Verificar si hay órdenes duplicadas en el historial
    try {
      const ordenesIds = ordersToExport.map(o => o.id);
      const response = await fetch('/api/estado-cuenta-historial/verificar-duplicados', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ordenes_ids: ordenesIds })
      });

      if (response.ok) {
        const result = await response.json();
        if (result.tiene_duplicados) {
          // Hay órdenes duplicadas - mostrar modal profesional
          setDuplicateOrders(result.ordenes_duplicadas);
          setShowDuplicateModal(true);
          return;
        }
      }
    } catch (error) {
      console.error('Error verificando duplicados:', error);
      alert('Error al verificar duplicados. Por favor, intenta de nuevo.');
      setIsGeneratingPDF(false);
      return;
    }

    // Calcular totales para guardar en historial
    const subtotalHistorial = ordersToExport.reduce((sum, order) => 
      sum + (order.items && Array.isArray(order.items) ? order.items.reduce((itemSum, item) => itemSum + ((item.quantity || 0) * (item.unit_price || 0)), 0) : 0), 0);
    const ivaHistorial = ivaActivado ? Math.ceil(subtotalHistorial * 0.19) : 0;
    const abonoHistorial = abonoActivado ? (parseFloat(valorAbono) || 0) : 0;
    const totalHistorial = subtotalHistorial + ivaHistorial - abonoHistorial;
    const totalItemsHistorial = ordersToExport.reduce((sum, order) => sum + (order.items?.length || 0), 0);

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'letter'
    });
    
    const pageWidth = doc.internal.pageSize.width;
    const margin = 10;
    
    // HEADER SECTION - COMPACTO para maximizar espacio de ítems
    // Logo reducido
    if (companySettings?.logo_url) {
      try {
        const logoBase64 = await getImageBase64(companySettings.logo_url);
        const format = logoBase64.includes('data:image/png') ? 'PNG' : 'JPEG';
        doc.addImage(logoBase64, format, margin, 5, 22, 22);
      } catch (error) {
        console.error('Failed to load logo:', error);
      }
    }
    
    const companyName = companySettings?.company_name || 'PUNTOGRAF DIGITAL SAS';
    const companyNit = companySettings?.nit || '901.033.034-7';
    const companyPhone = companySettings?.phone || '3212007033';
    
    // Información de la empresa - COMPACTA
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(companyName, margin + 26, 10);
    
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.text(`NIT: ${companyNit}`, margin + 26, 15);
    doc.text(`Tel: ${companyPhone}`, margin + 26, 19);
    
    // Título ESTADO DE CUENTA - derecha del header COMPACTO
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text('ESTADO DE CUENTA', pageWidth - margin, 12, { align: 'right' });
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    const fechaDoc = new Date().toLocaleDateString('es-CO');
    doc.text(`Fecha: ${fechaDoc}`, pageWidth - margin, 18, { align: 'right' });
    
    // INFORMACIÓN DEL CLIENTE - Caja COMPACTA
    const clientBoxY = 32;
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, clientBoxY, pageWidth - (margin * 2), 18, 2, 2);
    
    // Fondo gris claro
    doc.setFillColor(248, 249, 250);
    doc.roundedRect(margin, clientBoxY, pageWidth - (margin * 2), 18, 2, 2, 'FD');
    
    const clientName = selectedClient || 'TODOS LOS CLIENTES';
    const selectedClientData = clients.find(c => c.name === selectedClient);
    const clientNit = selectedClientData?.nit || ordersToExport[0]?.client_nit || '';
    
    const dateRange = startDate && endDate 
      ? `${formatDate(startDate)} - ${formatDate(endDate)}`
      : startDate 
        ? `Desde ${formatDate(startDate)}`
        : endDate 
          ? `Hasta ${formatDate(endDate)}`
          : formatDate(new Date().toISOString());
    
    // Contenido de la caja del cliente - MUY COMPACTO
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(60, 60, 60);
    doc.text('CLIENTE:', margin + 2, clientBoxY + 5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(0, 0, 0);
    doc.text(clientName, margin + 20, clientBoxY + 5);
    
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(60, 60, 60);
    doc.text('NIT:', margin + 2, clientBoxY + 10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(0, 0, 0);
    doc.text(clientNit || 'N/A', margin + 20, clientBoxY + 10);
    
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(60, 60, 60);
    doc.text('PERÍODO:', margin + 2, clientBoxY + 14);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(0, 0, 0);
    doc.text(dateRange, margin + 20, clientBoxY + 14);

    const tableData: any[] = [];
    let itemNumber = 1;

    ordersToExport.forEach(order => {
      if (order.items && Array.isArray(order.items)) {
        order.items.forEach(item => {
          const qty = item.quantity || 0;
          const unitPrice = item.unit_price || 0;
          const totalPrice = qty * unitPrice;
          
          tableData.push([
            itemNumber,
            formatDate(order.order_date),
            order.order_number,
            qty.toLocaleString('es-CO'),
            item.description || '',
            unitPrice.toLocaleString('es-CO'),
            totalPrice.toLocaleString('es-CO')
          ]);
          
          itemNumber++;
        });
      }
    });

    const subtotal = ordersToExport.reduce((sum, order) => 
      sum + (order.items && Array.isArray(order.items) ? order.items.reduce((itemSum, item) => itemSum + ((item.quantity || 0) * (item.unit_price || 0)), 0) : 0), 0);
    const iva = ivaActivado ? Math.ceil(subtotal * 0.19) : 0;
    const abono = abonoActivado ? (parseFloat(valorAbono) || 0) : 0;
    const total = subtotal + iva - abono;

    autoTable(doc, {
      startY: 54,
      head: [['#', 'FECHA', 'ORDEN', 'CANT.', 'DESCRIPCIÓN', 'V. UNIT.', 'TOTAL']],
      body: tableData,
      margin: { left: margin, right: margin, top: 6, bottom: 15 },
      headStyles: {
        fillColor: [25, 55, 109],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center',
        fontSize: 7.5,
        cellPadding: 2,
        lineWidth: 0.1,
        lineColor: [255, 255, 255]
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 7, fontStyle: 'bold', fontSize: 6.5 },
        1: { halign: 'center', cellWidth: 16, fontStyle: 'normal', fontSize: 6.5 },
        2: { halign: 'left', cellWidth: 18, fontStyle: 'bold', fontSize: 6.5 },
        3: { halign: 'center', cellWidth: 12, fontStyle: 'bold', fontSize: 6.5 },
        4: { halign: 'left', cellWidth: 'auto', fontStyle: 'normal', fontSize: 6.5 },
        5: { halign: 'right', cellWidth: 26, fontStyle: 'normal', fontSize: 6.5 },
        6: { halign: 'right', cellWidth: 26, fontStyle: 'bold', fontSize: 7, textColor: [21, 128, 61] }
      },
      styles: {
        fontSize: 6.5,
        cellPadding: 1.5,
        overflow: 'linebreak',
        cellWidth: 'wrap',
        lineColor: [220, 220, 220],
        lineWidth: 0.2,
        minCellHeight: 4
      },
      alternateRowStyles: {
        fillColor: [249, 250, 251]
      },
      didDrawPage: (data) => {
        const pageCount = doc.getNumberOfPages();
        
        // Footer con línea superior
        const footerY = doc.internal.pageSize.height - 15;
        doc.setDrawColor(200, 200, 200);
        doc.setLineWidth(0.3);
        doc.line(margin, footerY, pageWidth - margin, footerY);
        
        doc.setFontSize(8);
        doc.setTextColor(120, 120, 120);
        doc.setFont('helvetica', 'normal');
        doc.text(`Página ${data.pageNumber} de ${pageCount}`, pageWidth / 2, doc.internal.pageSize.height - 10, { align: 'center' });
        
        doc.setFont('helvetica', 'italic');
        doc.text(companyName, margin, doc.internal.pageSize.height - 10);
      }
    });

    let currentY = (doc as any).lastAutoTable.finalY + 8;
    
    // VERIFICAR SI HAY ESPACIO SUFICIENTE PARA LOS TOTALES
    // Si no hay espacio, crear una nueva página
    const pageHeight = doc.internal.pageSize.height;
    const bottomMargin = 15;
    const totalsHeight = 65; // Altura estimada para totales completos
    
    if (currentY + totalsHeight > pageHeight - bottomMargin) {
      doc.addPage();
      currentY = 20; // Comenzar desde arriba en la nueva página
      
      // Agregar encabezado simple en la nueva página
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(25, 55, 109);
      doc.text('ESTADO DE CUENTA - RESUMEN DE TOTALES', pageWidth / 2, currentY, { align: 'center' });
      currentY += 10;
    }
    
    // Línea divisoria antes de totales
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.5);
    doc.line(pageWidth - margin - 80, currentY, pageWidth - margin, currentY);
    
    currentY += 6;
    
    // Caja de totales con diseño profesional
    const totalsBoxX = pageWidth - margin - 80;
    const totalsBoxWidth = 80;
    
    // Fondo suave para la caja de totales
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(totalsBoxX, currentY, totalsBoxWidth, 
      (ivaActivado ? 3 : 2) + (abonoActivado && abono > 0 ? 1 : 0) * 8 + 14, 2, 2, 'F');
    
    // Borde de la caja
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.3);
    doc.roundedRect(totalsBoxX, currentY, totalsBoxWidth, 
      (ivaActivado ? 3 : 2) + (abonoActivado && abono > 0 ? 1 : 0) * 8 + 14, 2, 2);
    
    let yPos = currentY + 7;
    
    // SUBTOTAL
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(60, 60, 60);
    doc.text('SUBTOTAL', totalsBoxX + 4, yPos);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0, 0, 0);
    doc.text(`$${subtotal.toLocaleString('es-CO')}`, totalsBoxX + totalsBoxWidth - 4, yPos, { align: 'right' });
    
    yPos += 8;
    
    // IVA si está activado
    if (ivaActivado) {
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(109, 40, 217);
      doc.text('IVA (19%)', totalsBoxX + 4, yPos);
      doc.setFont('helvetica', 'bold');
      doc.text(`$${iva.toLocaleString('es-CO')}`, totalsBoxX + totalsBoxWidth - 4, yPos, { align: 'right' });
      yPos += 8;
    }
    
    // ABONO si está activado
    if (abonoActivado && abono > 0) {
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(220, 38, 38);
      doc.text(`ABONO (${formatDate(fechaAbono)})`, totalsBoxX + 4, yPos);
      doc.setFont('helvetica', 'bold');
      doc.text(`-$${abono.toLocaleString('es-CO')}`, totalsBoxX + totalsBoxWidth - 4, yPos, { align: 'right' });
      yPos += 8;
    }
    
    // Línea divisoria antes del total
    doc.setDrawColor(25, 55, 109);
    doc.setLineWidth(0.5);
    doc.line(totalsBoxX + 4, yPos - 2, totalsBoxX + totalsBoxWidth - 4, yPos - 2);
    
    yPos += 6;
    
    // TOTAL - Destacado
    doc.setFillColor(25, 55, 109);
    doc.roundedRect(totalsBoxX + 2, yPos - 5, totalsBoxWidth - 4, 12, 2, 2, 'F');
    
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(255, 255, 255);
    doc.text('TOTAL', totalsBoxX + 6, yPos + 2);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(`$${total.toLocaleString('es-CO')}`, totalsBoxX + totalsBoxWidth - 6, yPos + 2, { align: 'right' });

    let filename = 'estado_cuenta_';
    if (selectedClient) {
      filename += selectedClient.replace(/\s+/g, '_') + '_';
    }
    if (startDate && endDate) {
      filename += `${startDate}_${endDate}`;
    } else if (startDate) {
      filename += `desde_${startDate}`;
    } else if (endDate) {
      filename += `hasta_${endDate}`;
    } else {
      filename += new Date().toISOString().split('T')[0];
    }
    filename += '.pdf';

    doc.save(filename);

    // Guardar en historial automáticamente
    try {
      const ordenesIds = ordersToExport.map(o => o.id).join(',');
      const selectedClientData = clients.find(c => c.name === selectedClient);
      
      await fetch('/api/estado-cuenta-historial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cliente_nombre: clientName,
          cliente_nit: selectedClientData?.nit || ordersToExport[0]?.client_nit || '',
          fecha_inicio: startDate || null,
          fecha_fin: endDate || null,
          total_ordenes: ordersToExport.length,
          total_items: totalItemsHistorial,
          subtotal: subtotalHistorial,
          iva: ivaHistorial,
          abono: abonoHistorial > 0 ? abonoHistorial : null,
          total: totalHistorial,
          ordenes_ids: ordenesIds,
          generado_por: user?.name || null
        })
      });
      
      console.log('Estado de cuenta guardado en historial');
      
      // Actualizar tarjetas de información automáticamente
      if (selectedClient) {
        await loadLatestOrderInfo(selectedClient);
      }
    } catch (error) {
      console.error('Error saving to historial:', error);
      // No mostrar error al usuario, el PDF ya se generó correctamente
    }
    
    setIsGeneratingPDF(false);
  };

  const clearFilters = useCallback(() => {
    setSelectedClient('');
    // Mantener el año actual al limpiar filtros
    const today = new Date();
    const currentYear = today.getFullYear();
    
    // Resetear selectores de fecha: inicio del año hasta el día actual
    setStartDay('1');
    setStartMonth('0'); // Enero
    setStartYear(String(currentYear));
    setEndDay(String(today.getDate())); // Día actual
    setEndMonth(String(today.getMonth())); // Mes actual (0-indexed)
    setEndYear(String(currentYear));
    
    const firstDayOfYear = `${currentYear}-01-01`;
    const todayFormatted = `${currentYear}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    setStartDate(firstDayOfYear);
    setEndDate(todayFormatted);
    setSelectedOrderIds(new Set());
    setSearchQuery('');
    setOrderNumberFilter('');
    // Limpiar las órdenes y ítems visibles
    setOrders([]);
    setEditableItems([]);
    
    // Limpiar las tarjetas de información
    setLatestOrderGenerated(null);
    setLatestOrderInHistory(null);
    setNextOrderAfterHistory(null);
    
    // Limpiar memoria de localStorage inmediatamente
    localStorage.removeItem('estados_cuenta_memory');
  }, []);

  const filteredOrders = useMemo(() => applyFilters(), [applyFilters]);

  // Filtro para búsqueda general en la página - usa resultados de API cuando hay búsqueda
  const filteredClientsForSearch = useMemo(() => {
    if (!searchQuery) return clients.slice(0, 50); // Mostrar solo 50 cuando no hay búsqueda
    
    // Si tenemos resultados de la API, usarlos
    if (searchResultsFromAPI.length > 0) {
      return searchResultsFromAPI;
    }
    
    // Fallback a búsqueda local mientras carga la API
    const query = searchQuery.toLowerCase().trim();
    return clients.filter(c => c.name && c.name.toLowerCase().includes(query)).slice(0, 50);
  }, [clients, searchQuery, searchResultsFromAPI]);
  
  // Filtro para edición de cliente en la tabla (usa editingValue)
  const filteredClientsForEdit = useMemo(() => {
    if (!editingValue || editingField !== 'client') return clients;
    const query = editingValue.toLowerCase().trim();
    
    if (!query) return clients;
    
    // Primero buscar coincidencias que empiezan con la búsqueda
    const startsWithResults = clients.filter(c => 
      c.name && c.name.toLowerCase().startsWith(query)
    );
    
    if (startsWithResults.length > 0) {
      return startsWithResults;
    }
    
    // Si no hay coincidencias que empiecen, buscar que contengan
    return clients.filter(c => c.name && c.name.toLowerCase().includes(query));
  }, [clients, editingValue, editingField]);
  
  // Filtro para edición de producto/descripción en la tabla (usa editingValue)
  const filteredProductsForEdit = useMemo(() => {
    if (!editingValue || editingField !== 'description') return products;
    const query = editingValue.toLowerCase().trim();
    
    if (!query) return products;
    
    // Buscar coincidencias que empiezan con la búsqueda
    const startsWithResults = products.filter(p => 
      (p.name && p.name.toLowerCase().startsWith(query)) || 
      (p.code && p.code.toLowerCase().startsWith(query))
    );
    
    if (startsWithResults.length > 0) {
      return startsWithResults;
    }
    
    // Si no hay coincidencias que empiecen, buscar que contengan
    return products.filter(p => 
      (p.name && p.name.toLowerCase().includes(query)) || 
      (p.code && p.code.toLowerCase().includes(query))
    );
  }, [products, editingValue, editingField]);

  const dashboardMetrics = useMemo(() => {
    const totalOrders = filteredOrders.length;
    const totalItems = filteredOrders.reduce((sum, order) => sum + (order.items?.length || 0), 0);
    const totalRevenue = filteredOrders.reduce((sum, order) => sum + order.total, 0);
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    
    return { totalOrders, totalItems, totalRevenue, avgOrderValue };
  }, [filteredOrders]);

  // Calculamos estadísticas GLOBALES usando todas las cuentas sin filtros
  const estadisticasVencimientoGlobal = useMemo(() => {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    
    const pendientes = allCuentasPorPagar.filter(c => c.estado === 'pendiente');
    const pagadas = allCuentasPorPagar.filter(c => c.estado === 'pagada');
    
    let vencidas = 0;
    let porVencer = 0;
    let pendientesConTiempo = 0;
    
    pendientes.forEach(c => {
      const vencimiento = new Date(c.fecha_vencimiento);
      vencimiento.setHours(0, 0, 0, 0);
      const diff = Math.ceil((vencimiento.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));
      
      if (diff < 0) {
        vencidas++;
      } else if (diff <= 7) {
        porVencer++;
      } else {
        pendientesConTiempo++;
      }
    });
    
    return { vencidas, porVencer, pendientes: pendientesConTiempo, pagadas: pagadas.length };
  }, [allCuentasPorPagar]);



  // Filtered items (ocultar órdenes cuando corresponda y filtrar por número de orden)
  const visibleItems = useMemo(() => {
    let filtered = showHiddenOrders 
      ? editableItems 
      : editableItems.filter(item => !hiddenOrderIds.has(item.order_id));
    
    // NO aplicar filtro local de número de orden - la API ya filtra los resultados
    // El filtro local causaba problemas de sincronización con el estado
    
    // Aplicar ordenamiento - primero por número de orden, luego por fecha
    const sorted = [...filtered].sort((a, b) => {
      // Extraer números de las órdenes (OP-000123 -> 123)
      const numA = parseInt(a.order_number.replace('OP-', ''));
      const numB = parseInt(b.order_number.replace('OP-', ''));
      
      // Ordenar por número de orden
      if (orderNumberSortOrder === 'asc') {
        if (numA !== numB) return numA - numB;
      } else {
        if (numA !== numB) return numB - numA;
      }
      
      // Si los números de orden son iguales, ordenar por fecha
      if (dateSortOrder === 'asc') {
        return a.order_date.localeCompare(b.order_date);
      } else {
        return b.order_date.localeCompare(a.order_date);
      }
    });
    
    return sorted;
  }, [editableItems, hiddenOrderIds, showHiddenOrders, dateSortOrder, orderNumberSortOrder]);

  // Paginated items for Estados de Cuenta
  const paginatedItems = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return visibleItems.slice(startIndex, endIndex);
  }, [visibleItems, currentPage, itemsPerPage]);

  const totalPages = useMemo(() => {
    return Math.ceil(visibleItems.length / itemsPerPage);
  }, [visibleItems.length, itemsPerPage]);

  // Create order group map for visual grouping in Estados de Cuenta
  const orderGroupMap = useMemo(() => {
    const groupMap = new Map<number, number>();
    let currentGroup = 0;
    let lastOrderId: number | null = null;
    
    paginatedItems.forEach((item) => {
      if (lastOrderId !== null && item.order_id !== lastOrderId) {
        currentGroup = currentGroup === 0 ? 1 : 0;
      }
      groupMap.set(item.order_id, currentGroup);
      lastOrderId = item.order_id;
    });
    
    return groupMap;
  }, [paginatedItems]);

  // Items de órdenes seleccionadas (para cálculo de totales)
  const selectedItems = useMemo(() => {
    return editableItems.filter(item => selectedOrderIds.has(item.order_id));
  }, [editableItems, selectedOrderIds]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [visibleItems.length]);

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center">
        <div className="bg-white rounded-xl shadow-lg p-8 text-center">
          <AlertTriangle className="w-12 h-12 text-orange-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900 mb-2">Acceso Restringido</h2>
          <p className="text-gray-600">Solo los administradores pueden acceder al módulo de Contabilidad.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 page-enter">
      <div className={`${showCuentasPorPagar ? 'max-w-[95%]' : 'max-w-7xl'} mx-auto px-4 sm:px-6 lg:px-8 py-8`}>
        <div className="mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="bg-green-600 p-3 rounded-lg">
                <FileSpreadsheet className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-3xl font-bold text-gray-900">Contabilidad</h2>
                <p className="text-sm text-gray-600">Gestiona estados de cuenta y reportes</p>
              </div>
            </div>
            <button
              onClick={() => setShowSettingsModal(true)}
              className="flex items-center space-x-2 px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
              title="Configuración de carga de órdenes"
            >
              <Settings className="w-4 h-4" />
              <span>Configuración</span>
            </button>
            <button
              onClick={exportAllData}
              disabled={isExporting}
              className="flex items-center space-x-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors disabled:bg-gray-400"
              title="Exportar todos los datos a CSV"
            >
              {isExporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>{isExporting ? 'Exportando...' : 'Exportar Todo'}</span>
            </button>
          </div>
        </div>

        {/* Duplicate Orders Modal */}
        {showDuplicateModal && (
          <div className="fixed inset-0 bg-black bg-opacity-60 flex items-start justify-center z-50 p-4 pt-8 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden animate-in">
              {/* Header con gradiente rojo */}
              <div className="bg-gradient-to-r from-red-600 via-red-500 to-orange-600 px-6 py-6">
                <div className="flex items-center space-x-4">
                  <div className="bg-white/20 p-3 rounded-xl backdrop-blur-sm">
                    <AlertTriangle className="w-8 h-8 text-white" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-black text-white">ERROR: Órdenes Duplicadas</h3>
                    <p className="text-red-100 text-sm font-medium mt-1">No se puede generar el estado de cuenta</p>
                  </div>
                </div>
              </div>

              {/* Contenido */}
              <div className="p-6">
                <div className="bg-red-50 border-2 border-red-200 rounded-xl p-4 mb-4">
                  <p className="text-red-900 font-semibold mb-3">
                    Las siguientes órdenes ya fueron incluidas en estados de cuenta anteriores:
                  </p>
                  <div className="bg-white rounded-lg p-4 max-h-48 overflow-y-auto border border-red-200">
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                      {duplicateOrders.map((orden, idx) => (
                        <div key={idx} className="flex items-center space-x-2 bg-red-100 px-3 py-2 rounded-lg">
                          <XCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
                          <span className="font-mono font-bold text-red-900 text-sm">{orden}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="bg-yellow-50 border-2 border-yellow-300 rounded-xl p-4 mb-4">
                  <div className="flex items-start space-x-3">
                    <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                    <div className="text-sm text-yellow-900">
                      <p className="font-bold mb-2">¿Por qué sucede esto?</p>
                      <p>Para evitar facturar la misma orden dos veces, el sistema verifica que cada orden solo se incluya en un estado de cuenta.</p>
                    </div>
                  </div>
                </div>

                <div className="bg-blue-50 border-2 border-blue-300 rounded-xl p-4">
                  <div className="flex items-start space-x-3">
                    <div className="bg-blue-600 p-1.5 rounded-lg">
                      <Clock className="w-4 h-4 text-white" />
                    </div>
                    <div className="text-sm text-blue-900">
                      <p className="font-bold mb-2">Solución:</p>
                      <ul className="list-disc list-inside space-y-1">
                        <li>Desmarca las órdenes duplicadas de tu selección actual</li>
                        <li>Consulta el tab <span className="font-bold">"Historial Estados de Cuenta"</span> para ver dónde fueron facturadas</li>
                        <li>Selecciona solo órdenes que no hayan sido incluidas anteriormente</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer con botón */}
              <div className="bg-gray-50 px-6 py-4 flex justify-end border-t border-gray-200">
                <button
                  onClick={() => {
                    setShowDuplicateModal(false);
                    setDuplicateOrders([]);
                  }}
                  className="px-6 py-3 bg-gradient-to-r from-red-600 to-orange-600 text-white rounded-lg hover:from-red-700 hover:to-orange-700 transition-all font-bold shadow-lg hover:shadow-xl transform hover:scale-105"
                >
                  Entendido
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Settings Modal */}
        {showSettingsModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 p-4 pt-8">
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
              <div className="bg-gray-600 px-6 py-4 flex items-center justify-between rounded-t-lg">
                <h3 className="text-xl font-bold text-white flex items-center space-x-2">
                  <Settings className="w-5 h-5" />
                  <span>Configuración de Carga</span>
                </h3>
                <button
                  onClick={() => setShowSettingsModal(false)}
                  className="text-white hover:bg-gray-700 p-1 rounded transition-colors"
                >
                  <span className="text-2xl leading-none">&times;</span>
                </button>
              </div>
              <div className="p-6">
                <div className="mb-4">
                  <label className="block text-sm font-bold text-gray-900 mb-3">
                    Límite de órdenes a cargar
                  </label>
                  <p className="text-sm text-gray-600 mb-4">
                    Elige cuántas órdenes máximo se cargarán al buscar. Más órdenes = búsqueda más lenta.
                  </p>
                  
                  <div className="space-y-2">
                    <button
                      onClick={() => {
                        setOrderLimit(100);
                        localStorage.setItem('contabilidad_order_limit', '100');
                      }}
                      className={`w-full px-4 py-3 rounded-lg text-left transition-all ${
                        orderLimit === 100
                          ? 'bg-green-600 text-white shadow-md'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-bold">100 órdenes</div>
                          <div className="text-xs opacity-90">⚡ Muy Rápido</div>
                        </div>
                        {orderLimit === 100 && (
                          <CheckCircle className="w-5 h-5" />
                        )}
                      </div>
                    </button>
                    
                    <button
                      onClick={() => {
                        setOrderLimit(500);
                        localStorage.setItem('contabilidad_order_limit', '500');
                      }}
                      className={`w-full px-4 py-3 rounded-lg text-left transition-all ${
                        orderLimit === 500
                          ? 'bg-blue-600 text-white shadow-md'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-bold">500 órdenes</div>
                          <div className="text-xs opacity-90">🚀 Rápido</div>
                        </div>
                        {orderLimit === 500 && (
                          <CheckCircle className="w-5 h-5" />
                        )}
                      </div>
                    </button>
                    
                    <button
                      onClick={() => {
                        setOrderLimit(1000);
                        localStorage.setItem('contabilidad_order_limit', '1000');
                      }}
                      className={`w-full px-4 py-3 rounded-lg text-left transition-all ${
                        orderLimit === 1000
                          ? 'bg-yellow-600 text-white shadow-md'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-bold">1,000 órdenes</div>
                          <div className="text-xs opacity-90">⏱️ Medio</div>
                        </div>
                        {orderLimit === 1000 && (
                          <CheckCircle className="w-5 h-5" />
                        )}
                      </div>
                    </button>
                    
                    <button
                      onClick={() => {
                        setOrderLimit(2000);
                        localStorage.setItem('contabilidad_order_limit', '2000');
                      }}
                      className={`w-full px-4 py-3 rounded-lg text-left transition-all ${
                        orderLimit === 2000
                          ? 'bg-orange-600 text-white shadow-md'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-bold">2,000 órdenes</div>
                          <div className="text-xs opacity-90">🐢 Lento</div>
                        </div>
                        {orderLimit === 2000 && (
                          <CheckCircle className="w-5 h-5" />
                        )}
                      </div>
                    </button>
                    
                    <button
                      onClick={() => {
                        setOrderLimit(999999);
                        localStorage.setItem('contabilidad_order_limit', '999999');
                      }}
                      className={`w-full px-4 py-3 rounded-lg text-left transition-all ${
                        orderLimit === 999999
                          ? 'bg-red-600 text-white shadow-md'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-bold">Todas (999,999)</div>
                          <div className="text-xs opacity-90">🐌 Muy Lento - Todo el historial</div>
                        </div>
                        {orderLimit === 999999 && (
                          <CheckCircle className="w-5 h-5" />
                        )}
                      </div>
                    </button>
                  </div>
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
                  <p className="text-xs text-blue-800">
                    <strong>💡 Nota:</strong> Este límite se aplica cuando buscas sin filtros de fecha. 
                    Con filtros de fecha específicos, se cargarán todas las órdenes de ese período.
                  </p>
                </div>

                <div className="flex justify-end space-x-3">
                  <button
                    onClick={() => setShowSettingsModal(false)}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Dashboard Metrics - Visible en Estados de Cuenta */}
        {!showTimeTracking && !showRetenciones && !showCuentasPorPagar && !showHistorial && !showNomina && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div className="bg-white rounded-lg shadow-md p-4">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <p className="text-sm text-gray-600">Total Órdenes</p>
                  <p className="text-2xl font-bold text-gray-900">{dashboardMetrics.totalOrders}</p>
                  {selectedClient && (
                    <p className="text-sm text-gray-700 mt-2">
                      Cliente: <span className="font-bold text-purple-700">{selectedClient}</span>
                    </p>
                  )}
                </div>
                <ShoppingCart className="w-8 h-8 text-green-600" />
              </div>
            </div>
            <div className="bg-white rounded-lg shadow-md p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Total Ítems</p>
                  <p className="text-2xl font-bold text-blue-600">{dashboardMetrics.totalItems}</p>
                </div>
                <FileSpreadsheet className="w-8 h-8 text-blue-600" />
              </div>
            </div>
          </div>
        )}

        {/* View Tabs - Professional Dynamic Design */}
        <div className="mb-6">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {/* Estados de Cuenta Tab */}
            <button
              onClick={() => {
                setShowEditableView(true);
                setShowTimeTracking(false);
                setShowRetenciones(false);
                setShowCuentasPorPagar(false);
                setShowHistorial(false);
                setSelectedClient('');
                setStartDate('');
                setEndDate('');
                setSelectedOrderIds(new Set());
              }}
              className={`group relative overflow-hidden rounded-xl p-4 transition-all duration-300 transform hover:scale-[1.02] ${
                !showTimeTracking && !showRetenciones && !showCuentasPorPagar && !showHistorial && !showNomina
                  ? 'bg-gradient-to-br from-emerald-500 via-green-500 to-teal-600 text-white shadow-lg shadow-green-500/30 ring-2 ring-green-400/50'
                  : 'bg-white hover:bg-gradient-to-br hover:from-emerald-50 hover:to-green-50 text-gray-600 hover:text-green-700 shadow-md hover:shadow-lg border border-gray-200 hover:border-green-300'
              }`}
            >
              <div className={`absolute inset-0 bg-gradient-to-r from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${!showTimeTracking && !showRetenciones && !showCuentasPorPagar && !showHistorial && !showNomina ? 'opacity-30' : ''}`}></div>
              <div className="relative flex flex-col items-center space-y-2">
                <div className={`p-2 rounded-lg ${!showTimeTracking && !showRetenciones && !showCuentasPorPagar && !showHistorial && !showNomina ? 'bg-white/20' : 'bg-green-100 group-hover:bg-green-200'} transition-colors`}>
                  <FileSpreadsheet className={`w-5 h-5 ${!showTimeTracking && !showRetenciones && !showCuentasPorPagar && !showHistorial && !showNomina ? 'text-white' : 'text-green-600'}`} />
                </div>
                <span className="font-semibold text-sm text-center leading-tight">Estados de Cuenta</span>
                {!showTimeTracking && !showRetenciones && !showCuentasPorPagar && !showHistorial && !showNomina && (
                  <div className="absolute -bottom-1 left-1/2 transform -translate-x-1/2 w-8 h-1 bg-white/60 rounded-full"></div>
                )}
              </div>
            </button>

            {/* Historial Estados de Cuenta Tab */}
            <button
              onClick={() => {
                setShowHistorial(true);
                setShowRetenciones(false);
                setShowTimeTracking(false);
                setShowEditableView(false);
                setShowCuentasPorPagar(false);
                setShowNomina(false);
              }}
              className={`group relative overflow-hidden rounded-xl p-4 transition-all duration-300 transform hover:scale-[1.02] ${
                showHistorial
                  ? 'bg-gradient-to-br from-blue-500 via-blue-600 to-blue-700 text-white shadow-lg shadow-blue-500/30 ring-2 ring-blue-400/50'
                  : 'bg-white hover:bg-gradient-to-br hover:from-blue-50 hover:to-blue-100 text-gray-600 hover:text-blue-700 shadow-md hover:shadow-lg border border-gray-200 hover:border-blue-300'
              }`}
            >
              <div className={`absolute inset-0 bg-gradient-to-r from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${showHistorial ? 'opacity-30' : ''}`}></div>
              <div className="relative flex flex-col items-center space-y-2">
                <div className={`p-2 rounded-lg ${showHistorial ? 'bg-white/20' : 'bg-blue-100 group-hover:bg-blue-200'} transition-colors`}>
                  <Clock className={`w-5 h-5 ${showHistorial ? 'text-white' : 'text-blue-600'}`} />
                </div>
                <span className="font-semibold text-sm text-center leading-tight">Historial Estados de Cuenta</span>
                {showHistorial && (
                  <div className="absolute -bottom-1 left-1/2 transform -translate-x-1/2 w-8 h-1 bg-white/60 rounded-full"></div>
                )}
              </div>
            </button>

            {/* Retenciones Tab */}
            <button
              onClick={() => {
                setShowRetenciones(true);
                setShowTimeTracking(false);
                setShowEditableView(false);
                setShowCuentasPorPagar(false);
                setShowHistorial(false);
                setShowNomina(false);
              }}
              className={`group relative overflow-hidden rounded-xl p-4 transition-all duration-300 transform hover:scale-[1.02] ${
                showRetenciones
                  ? 'bg-gradient-to-br from-purple-500 via-violet-500 to-indigo-600 text-white shadow-lg shadow-purple-500/30 ring-2 ring-purple-400/50'
                  : 'bg-white hover:bg-gradient-to-br hover:from-purple-50 hover:to-violet-50 text-gray-600 hover:text-purple-700 shadow-md hover:shadow-lg border border-gray-200 hover:border-purple-300'
              }`}
            >
              <div className={`absolute inset-0 bg-gradient-to-r from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${showRetenciones ? 'opacity-30' : ''}`}></div>
              <div className="relative flex flex-col items-center space-y-2">
                <div className={`p-2 rounded-lg ${showRetenciones ? 'bg-white/20' : 'bg-purple-100 group-hover:bg-purple-200'} transition-colors`}>
                  <Calculator className={`w-5 h-5 ${showRetenciones ? 'text-white' : 'text-purple-600'}`} />
                </div>
                <span className="font-semibold text-sm text-center leading-tight">Retenciones</span>
                {showRetenciones && (
                  <div className="absolute -bottom-1 left-1/2 transform -translate-x-1/2 w-8 h-1 bg-white/60 rounded-full"></div>
                )}
              </div>
            </button>

            {/* Cuentas por Pagar Tab */}
            <button
              onClick={() => {
                setShowCuentasPorPagar(true);
                setShowRetenciones(false);
                setShowTimeTracking(false);
                setShowEditableView(false);
                setShowHistorial(false);
                setShowNomina(false);
                // Cargar datos frescos al abrir esta sección
                loadCuentasPorPagar();
                loadProveedores();
              }}
              className={`group relative overflow-hidden rounded-xl p-4 transition-all duration-300 transform hover:scale-[1.02] ${
                showCuentasPorPagar
                  ? 'bg-gradient-to-br from-orange-500 via-amber-500 to-yellow-600 text-white shadow-lg shadow-orange-500/30 ring-2 ring-orange-400/50'
                  : 'bg-white hover:bg-gradient-to-br hover:from-orange-50 hover:to-amber-50 text-gray-600 hover:text-orange-700 shadow-md hover:shadow-lg border border-gray-200 hover:border-orange-300'
              }`}
            >
              <div className={`absolute inset-0 bg-gradient-to-r from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${showCuentasPorPagar ? 'opacity-30' : ''}`}></div>
              <div className="relative flex flex-col items-center space-y-2">
                <div className={`p-2 rounded-lg ${showCuentasPorPagar ? 'bg-white/20' : 'bg-orange-100 group-hover:bg-orange-200'} transition-colors`}>
                  <FileText className={`w-5 h-5 ${showCuentasPorPagar ? 'text-white' : 'text-orange-600'}`} />
                </div>
                <span className="font-semibold text-sm text-center leading-tight">Cuentas por Pagar</span>
                {showCuentasPorPagar && (
                  <div className="absolute -bottom-1 left-1/2 transform -translate-x-1/2 w-8 h-1 bg-white/60 rounded-full"></div>
                )}
              </div>
            </button>

            {/* Reporte Financiero Tab */}
            <button
              onClick={() => {
                setShowTimeTracking(true);
                setShowEditableView(false);
                setShowRetenciones(false);
                setShowCuentasPorPagar(false);
                setShowHistorial(false);
                setShowNomina(false);
              }}
              className={`group relative overflow-hidden rounded-xl p-4 transition-all duration-300 transform hover:scale-[1.02] ${
                showTimeTracking
                  ? 'bg-gradient-to-br from-blue-500 via-cyan-500 to-sky-600 text-white shadow-lg shadow-blue-500/30 ring-2 ring-blue-400/50'
                  : 'bg-white hover:bg-gradient-to-br hover:from-blue-50 hover:to-cyan-50 text-gray-600 hover:text-blue-700 shadow-md hover:shadow-lg border border-gray-200 hover:border-blue-300'
              }`}
            >
              <div className={`absolute inset-0 bg-gradient-to-r from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${showTimeTracking ? 'opacity-30' : ''}`}></div>
              <div className="relative flex flex-col items-center space-y-2">
                <div className={`p-2 rounded-lg ${showTimeTracking ? 'bg-white/20' : 'bg-blue-100 group-hover:bg-blue-200'} transition-colors`}>
                  <TrendingUp className={`w-5 h-5 ${showTimeTracking ? 'text-white' : 'text-blue-600'}`} />
                </div>
                <span className="font-semibold text-sm text-center leading-tight">Reporte Financiero</span>
                {showTimeTracking && (
                  <div className="absolute -bottom-1 left-1/2 transform -translate-x-1/2 w-8 h-1 bg-white/60 rounded-full"></div>
                )}
              </div>
            </button>


          </div>
        </div>

        {/* Historial View */}
        {showHistorial && (
          <HistorialEstadosCuentaView 
            formatCurrency={formatCurrency}
            formatDate={formatDate}
            clients={clients}
          />
        )}

        {/* Retenciones View */}
        {showRetenciones && (
          <RetencionesView formatCurrency={formatCurrency} />
        )}

        {/* Cuentas por Pagar View */}
        {showCuentasPorPagar && (
          <CuentasPorPagarView
            cuentasPorPagar={cuentasPorPagar}
            estadisticasVencimiento={estadisticasVencimientoGlobal}
            proveedores={proveedores}
            onReload={() => {
              loadCuentasPorPagar();
              loadProveedores();
            }}
            cuentaFilter={cuentaFilter}
            setCuentaFilter={setCuentaFilter}
            proveedorFilter={proveedorFilter}
            setProveedorFilter={setProveedorFilter}
            proveedorSearchText={proveedorSearchText}
            setProveedorSearchText={setProveedorSearchText}
            vencimientoFilter={vencimientoFilter}
            setVencimientoFilter={setVencimientoFilter}
            formatCurrency={formatCurrency}
            formatDate={formatDate}
            showProveedorList={showProveedorList}
            setShowProveedorList={setShowProveedorList}
            showCuentasPersonales={showCuentasPersonales}
            setShowCuentasPersonales={setShowCuentasPersonales}
            cuentasPage={cuentasPage}
            setCuentasPage={setCuentasPage}
            cuentasPerPage={cuentasPerPage}
            setCuentasPerPage={setCuentasPerPage}
            proveedoresPage={proveedoresPage}
            setProveedoresPage={setProveedoresPage}
            proveedoresPerPage={proveedoresPerPage}
            setProveedoresPerPage={setProveedoresPerPage}
            showProveedorDropdown={showProveedorDropdown}
            setShowProveedorDropdown={setShowProveedorDropdown}
            selectedProveedorIndex={selectedProveedorIndex}
            setSelectedProveedorIndex={setSelectedProveedorIndex}
            totalValueFiltered={totalValueFiltered}
            showTotalValue={showTotalValue}
            setShowTotalValue={setShowTotalValue}
            cuentasTotalPages={cuentasTotalPages}
            loadCuentasPorPagar={loadCuentasPorPagar}
            isLoadingCuentas={isLoadingCuentas}
            showNomina={showNomina}
            setShowNomina={setShowNomina}
          />
        )}

        {/* Nómina View */}
        {showNomina && (
          <div className="space-y-4">
            {/* Back button */}
            <div className="flex items-center space-x-4">
              <button
                onClick={() => setShowNomina(false)}
                className="flex items-center space-x-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Volver</span>
              </button>
            </div>
            <NominaView formatCurrency={formatCurrency} />
          </div>
        )}

        {/* Financial Report View */}
        {showTimeTracking && (
          <>
            {/* Métricas de períodos - Hoy, Esta Semana, Este Mes, Este Año */}
            <ReporteFinancieroMetrics 
              formatCurrency={formatCurrency}
              getColombiaDate={getColombiaDate}
              formatDateForFilter={formatDateForFilter}
            />
          </>
        )}

        {/* Estados de Cuenta View */}
        {!showTimeTracking && !showRetenciones && !showCuentasPorPagar && !showHistorial && !showNomina && (
          <>
            <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-3">
                  <div className="bg-purple-100 p-2 rounded-lg">
                    <Filter className="w-5 h-5 text-purple-600" />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900">Filtros de Búsqueda</h3>
                </div>

              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5">
                <div className="relative">
                  <label className="flex items-center space-x-2 text-sm font-bold text-gray-700 mb-2">
                    <Search className="w-5 h-5 text-purple-600" />
                    <span>BUSCAR CLIENTES</span>
                  </label>
                  <div className="relative group">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      disabled={((selectedClient !== '' || searchQuery === 'TODOS LOS CLIENTES') && editableItems.length > 0) || orderNumberFilter.trim() !== ''}
                      onChange={(e) => {
                        const value = e.target.value;
                        setSearchQuery(value);
                        setShowSearchDropdown(true);
                        setSelectedClientIndex(0);
                        
                        // Búsqueda con debounce en la API
                        if (searchTimeoutRef.current) {
                          clearTimeout(searchTimeoutRef.current);
                        }
                        searchTimeoutRef.current = setTimeout(() => {
                          searchClientsFromAPI(value);
                        }, 300);
                      }}
                      onKeyDown={async (e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          setShowSearchDropdown(false);
                          
                          if (selectedClientIndex === 0) {
                            // "TODOS LOS CLIENTES" está seleccionado
                            setSelectedClient('');
                            setSearchQuery('TODOS LOS CLIENTES');
                            setSelectedClientIndex(-1);
                            // No cargar órdenes automáticamente - el usuario debe presionar BUSCAR
                          } else if (selectedClientIndex > 0 && selectedClientIndex <= filteredClientsForSearch.length) {
                            // Un cliente específico está seleccionado (índice ajustado por -1 debido a "TODOS LOS CLIENTES")
                            const client = filteredClientsForSearch[selectedClientIndex - 1];
                            setSelectedClient(client.name);
                            setSearchQuery(client.name);
                            setSelectedClientIndex(-1);
                            await loadLatestOrderInfo(client.name);
                          }
                        } else if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setShowSearchDropdown(true);
                          // +1 porque índice 0 = "TODOS LOS CLIENTES", índices 1+ = clientes filtrados
                          setSelectedClientIndex(prev => 
                            prev < filteredClientsForSearch.length ? prev + 1 : prev
                          );
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setShowSearchDropdown(true);
                          setSelectedClientIndex(prev => prev > 0 ? prev - 1 : 0);
                        } else if (e.key === 'Escape') {
                          setShowSearchDropdown(false);
                          setSelectedClientIndex(-1);
                        }
                      }}
                      onFocus={() => {
                        setShowSearchDropdown(true);
                        setSelectedClientIndex(0);
                      }}
                      onBlur={() => setTimeout(() => {
                        setShowSearchDropdown(false);
                        setSelectedClientIndex(-1);
                      }, 200)}
                      placeholder={selectedClient && editableItems.length > 0 ? "Limpia filtros para buscar otro cliente" : "Buscar cliente (escribe cualquier parte del nombre)..."}
                      className={`w-full pl-11 pr-4 py-2.5 text-sm border-2 rounded-lg shadow-sm transition-all ${
                        ((selectedClient !== '' || searchQuery === 'TODOS LOS CLIENTES') && editableItems.length > 0) || orderNumberFilter.trim() !== ''
                          ? 'border-gray-200 bg-gray-100 text-gray-500 cursor-not-allowed'
                          : 'border-gray-300 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 hover:border-purple-400'
                      }`}
                    />
                    {(((selectedClient !== '' || searchQuery === 'TODOS LOS CLIENTES') && editableItems.length > 0) || orderNumberFilter.trim() !== '') && (
                      <div className="absolute left-0 right-0 -bottom-10 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-20">
                        <div className="px-3 py-1.5 bg-yellow-100 border border-yellow-400 rounded-lg shadow-lg">
                          <p className="text-xs text-yellow-800 font-medium">⚠️ Primero limpia los filtros</p>
                        </div>
                      </div>
                    )}
                  </div>
                  {showSearchDropdown && !(selectedClient && editableItems.length > 0) && (
                    <div className="absolute z-10 w-full mt-1 bg-white border-2 border-purple-300 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                      {/* Opción "Todos los clientes" siempre visible al inicio */}
                      <button
                        onClick={() => {
                          setSelectedClient('');
                          setSearchQuery('TODOS LOS CLIENTES');
                          setShowSearchDropdown(false);
                          setSelectedClientIndex(-1);
                          // No cargar órdenes automáticamente - el usuario debe presionar BUSCAR
                        }}
                        className={`w-full px-4 py-2.5 text-left text-sm hover:bg-amber-50 transition-colors border-b-2 border-amber-200 bg-amber-50/50 ${
                          selectedClientIndex === 0 ? 'bg-amber-100 border-amber-300' : ''
                        }`}
                      >
                        <div className="flex items-center space-x-2">
                          <Users className="w-4 h-4 text-amber-600" />
                          <span className="font-bold text-amber-700">TODOS LOS CLIENTES</span>
                        </div>
                      </button>
                      {filteredClientsForSearch.map((client, index) => (
                        <button
                          key={client.id}
                          onClick={async () => {
                            setSelectedClient(client.name);
                            setSearchQuery(client.name);
                            setShowSearchDropdown(false);
                            setSelectedClientIndex(-1);
                            await loadLatestOrderInfo(client.name);
                          }}
                          className={`w-full px-4 py-2.5 text-left text-sm hover:bg-purple-50 transition-colors border-b border-gray-100 last:border-b-0 ${
                            index + 1 === selectedClientIndex ? 'bg-purple-100 border-purple-300' : ''
                          }`}
                        >
                          <div className="flex items-center space-x-2">
                            <User className="w-4 h-4 text-purple-600" />
                            <span className="font-medium">{client.name}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {showSearchDropdown && searchQuery && filteredClientsForSearch.length === 0 && !isSearchingClients && (
                    <div className="absolute z-10 w-full mt-1 bg-white border-2 border-gray-300 rounded-lg shadow-lg p-3 text-sm text-gray-500 text-center">
                      No se encontraron clientes
                    </div>
                  )}
                  {showSearchDropdown && searchQuery && isSearchingClients && filteredClientsForSearch.length === 0 && (
                    <div className="absolute z-10 w-full mt-1 bg-white border-2 border-gray-300 rounded-lg shadow-lg p-3 text-sm text-gray-500 text-center">
                      Buscando clientes...
                    </div>
                  )}
                </div>

                <div>
                  <label className="flex items-center space-x-2 text-sm font-bold text-gray-700 mb-2">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <span>Buscar No. Orden</span>
                  </label>
                  <div className="relative group">
                    <input
                      type="text"
                      value={orderNumberFilter}
                      disabled={((selectedClient !== '' || searchQuery === 'TODOS LOS CLIENTES' || orderNumberFilter !== '') && editableItems.length > 0) || selectedClient !== '' || searchQuery === 'TODOS LOS CLIENTES'}
                      onChange={(e) => setOrderNumberFilter(e.target.value)}
                      onKeyDown={async (e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          // Usar el valor actual del input directamente (no el estado que puede no estar actualizado)
                          const currentValue = (e.target as HTMLInputElement).value.trim();
                          if (currentValue) {
                            // Limpiar filtros de fecha y cliente antes de buscar
                            setSelectedClient('');
                            setStartDate('');
                            setEndDate('');
                            await loadOrders(undefined, undefined, undefined, currentValue);
                          }
                        }
                      }}
                      placeholder="Ej: OP-000123"
                      className={`w-full px-4 py-2.5 text-sm border-2 rounded-lg shadow-sm transition-all ${
                        ((selectedClient !== '' || searchQuery === 'TODOS LOS CLIENTES' || orderNumberFilter !== '') && editableItems.length > 0) || selectedClient !== '' || searchQuery === 'TODOS LOS CLIENTES'
                          ? 'border-gray-200 bg-gray-100 text-gray-500 cursor-not-allowed'
                          : 'border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 hover:border-blue-400'
                      }`}
                    />
                    {(((selectedClient !== '' || searchQuery === 'TODOS LOS CLIENTES' || orderNumberFilter !== '') && editableItems.length > 0) || (selectedClient !== '' || searchQuery === 'TODOS LOS CLIENTES')) && (
                      <div className="absolute left-0 right-0 -bottom-10 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-20">
                        <div className="px-3 py-1.5 bg-yellow-100 border border-yellow-400 rounded-lg shadow-lg">
                          <p className="text-xs text-yellow-800 font-medium">⚠️ Primero limpia los filtros</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Date selectors - tipo Reportes Financieros */}
              <div className="grid grid-cols-2 gap-6">
                {/* Fecha Inicial */}
                <div>
                  <label className="block text-sm font-bold text-purple-700 mb-2">📅 Fecha Inicial</label>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs text-gray-600 mb-1 font-medium">Día</label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={startDay}
                        onChange={(e) => setStartDay(e.target.value)}
                        onKeyDown={async (e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (startDay && startMonth && startYear && endDay && endMonth && endYear) {
                              const startDateFormatted = `${startYear}-${String(parseInt(startMonth) + 1).padStart(2, '0')}-${String(startDay).padStart(2, '0')}`;
                              const endDateFormatted = `${endYear}-${String(parseInt(endMonth) + 1).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;
                              setStartDate(startDateFormatted);
                              setEndDate(endDateFormatted);
                              await loadOrders(startDateFormatted, endDateFormatted, selectedClient, orderNumberFilter);
                            }
                          }
                        }}
                        className="w-full px-3 py-2 text-sm font-bold text-gray-900 bg-white border-2 border-purple-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 text-center"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1 font-medium">Mes</label>
                      <select
                        value={startMonth}
                        onChange={(e) => setStartMonth(e.target.value)}
                        className="w-full px-2 py-2 text-sm font-bold text-gray-900 bg-white border-2 border-purple-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                      >
                        <option value="0">Enero</option>
                        <option value="1">Febrero</option>
                        <option value="2">Marzo</option>
                        <option value="3">Abril</option>
                        <option value="4">Mayo</option>
                        <option value="5">Junio</option>
                        <option value="6">Julio</option>
                        <option value="7">Agosto</option>
                        <option value="8">Septiembre</option>
                        <option value="9">Octubre</option>
                        <option value="10">Noviembre</option>
                        <option value="11">Diciembre</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1 font-medium">Año</label>
                      <input
                        type="number"
                        min="2020"
                        max="2099"
                        value={startYear}
                        onChange={(e) => setStartYear(e.target.value)}
                        onKeyDown={async (e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (startDay && startMonth && startYear && endDay && endMonth && endYear) {
                              const startDateFormatted = `${startYear}-${String(parseInt(startMonth) + 1).padStart(2, '0')}-${String(startDay).padStart(2, '0')}`;
                              const endDateFormatted = `${endYear}-${String(parseInt(endMonth) + 1).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;
                              setStartDate(startDateFormatted);
                              setEndDate(endDateFormatted);
                              await loadOrders(startDateFormatted, endDateFormatted, selectedClient, orderNumberFilter);
                            }
                          }
                        }}
                        className="w-full px-3 py-2 text-sm font-bold text-gray-900 bg-white border-2 border-purple-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 text-center"
                      />
                    </div>
                  </div>
                </div>

                {/* Fecha Final */}
                <div>
                  <label className="block text-sm font-bold text-purple-700 mb-2">📅 Fecha Final</label>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs text-gray-600 mb-1 font-medium">Día</label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={endDay}
                        onChange={(e) => setEndDay(e.target.value)}
                        onKeyDown={async (e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (startDay && startMonth && startYear && endDay && endMonth && endYear) {
                              const startDateFormatted = `${startYear}-${String(parseInt(startMonth) + 1).padStart(2, '0')}-${String(startDay).padStart(2, '0')}`;
                              const endDateFormatted = `${endYear}-${String(parseInt(endMonth) + 1).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;
                              setStartDate(startDateFormatted);
                              setEndDate(endDateFormatted);
                              await loadOrders(startDateFormatted, endDateFormatted, selectedClient, orderNumberFilter);
                            }
                          }
                        }}
                        className="w-full px-3 py-2 text-sm font-bold text-gray-900 bg-white border-2 border-purple-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 text-center"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1 font-medium">Mes</label>
                      <select
                        value={endMonth}
                        onChange={(e) => setEndMonth(e.target.value)}
                        className="w-full px-2 py-2 text-sm font-bold text-gray-900 bg-white border-2 border-purple-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                      >
                        <option value="0">Enero</option>
                        <option value="1">Febrero</option>
                        <option value="2">Marzo</option>
                        <option value="3">Abril</option>
                        <option value="4">Mayo</option>
                        <option value="5">Junio</option>
                        <option value="6">Julio</option>
                        <option value="7">Agosto</option>
                        <option value="8">Septiembre</option>
                        <option value="9">Octubre</option>
                        <option value="10">Noviembre</option>
                        <option value="11">Diciembre</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1 font-medium">Año</label>
                      <input
                        type="number"
                        min="2020"
                        max="2099"
                        value={endYear}
                        onChange={(e) => setEndYear(e.target.value)}
                        onKeyDown={async (e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (startDay && startMonth && startYear && endDay && endMonth && endYear) {
                              const startDateFormatted = `${startYear}-${String(parseInt(startMonth) + 1).padStart(2, '0')}-${String(startDay).padStart(2, '0')}`;
                              const endDateFormatted = `${endYear}-${String(parseInt(endMonth) + 1).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;
                              setStartDate(startDateFormatted);
                              setEndDate(endDateFormatted);
                              await loadOrders(startDateFormatted, endDateFormatted, selectedClient, orderNumberFilter);
                            }
                          }
                        }}
                        className="w-full px-3 py-2 text-sm font-bold text-gray-900 bg-white border-2 border-purple-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 text-center"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-between items-center mt-6 pt-5 border-t-2 border-gray-100">
                <div className="flex items-center space-x-3">
                  <button
                    onClick={async () => {
                      // Si hay número de orden, buscar SOLO por número (ignorar fechas/cliente)
                      if (orderNumberFilter.trim()) {
                        setSelectedClient('');
                        setStartDate('');
                        setEndDate('');
                        
                        // Actualizar localStorage inmediatamente para evitar que se restaure un cliente antiguo
                        const stateToSave = {
                          selectedClient: '',
                          searchQuery,
                          orderNumberFilter,
                          startDay,
                          startMonth,
                          startYear,
                          endDay,
                          endMonth,
                          endYear
                        };
                        localStorage.setItem('estados_cuenta_memory', JSON.stringify(stateToSave));
                        
                        // Pasar '' explícitamente para cliente para que no use el estado antiguo
                        await loadOrders('', '', '', orderNumberFilter);
                        // NO recargar tarjetas - se limpiarán automáticamente cuando selectedClient se ponga en ''
                      } else {
                        // Para buscar por fechas, DEBE tener un cliente seleccionado (o "TODOS LOS CLIENTES")
                        if (!selectedClient && searchQuery !== 'TODOS LOS CLIENTES') {
                          alert('Debe seleccionar un cliente antes de buscar por fecha');
                          return;
                        }
                        
                        // Convertir selectores a formato YYYY-MM-DD
                        const startDateFormatted = `${startYear}-${String(parseInt(startMonth) + 1).padStart(2, '0')}-${String(startDay).padStart(2, '0')}`;
                        const endDateFormatted = `${endYear}-${String(parseInt(endMonth) + 1).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;
                        
                        // Actualizar estados de fecha
                        setStartDate(startDateFormatted);
                        setEndDate(endDateFormatted);
                        
                        // Actualizar localStorage inmediatamente con los criterios actuales
                        const stateToSave = {
                          selectedClient,
                          searchQuery,
                          orderNumberFilter: '',
                          startDay,
                          startMonth,
                          startYear,
                          endDay,
                          endMonth,
                          endYear
                        };
                        localStorage.setItem('estados_cuenta_memory', JSON.stringify(stateToSave));
                        
                        // Cargar órdenes con fechas formateadas (startDate, endDate, client, orderNumber)
                        await loadOrders(startDateFormatted, endDateFormatted, selectedClient, '');
                        
                        // NO recargar tarjetas aquí - ya se cargan automáticamente cuando selectedClient cambia
                      }
                    }}
                    disabled={isLoadingOrders || !!dateError || (!orderNumberFilter && (!selectedClient && searchQuery !== 'TODOS LOS CLIENTES') || !startDay || !startMonth || !startYear || !endDay || !endMonth || !endYear)}
                    className="btn-buscar flex items-center space-x-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-medium disabled:bg-gray-400 disabled:cursor-not-allowed"
                    title={dateError || (!orderNumberFilter && (!selectedClient || !startDay || !startMonth || !startYear || !endDay || !endMonth || !endYear) ? 'Debe ingresar un número de orden O seleccionar un cliente y completar todas las fechas' : '')}
                  >
                    {isLoadingOrders ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        <span>Cargando...</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4" />
                        <span>Buscar</span>
                      </>
                    )}
                  </button>
                  <div className="text-sm text-gray-600 font-medium">
                    {editableItems.length} {editableItems.length === 1 ? 'ítem' : 'ítems'} en total
                    {orderNumberFilter && (
                      <span className="ml-2 text-blue-600">
                        • {visibleItems.length} {visibleItems.length === 1 ? 'coincide' : 'coinciden'} con "{orderNumberFilter}"
                      </span>
                    )}
                  </div>
                  {startDay && startMonth && startYear && endDay && endMonth && endYear && !dateError && (
                    <div className="text-xs text-gray-700 bg-green-100 px-4 py-2 rounded-full border-2 border-green-300 font-semibold">
                      <strong>Rango:</strong> {startYear}-{String(parseInt(startMonth) + 1).padStart(2, '0')}-{String(startDay).padStart(2, '0')} 00:00 → {endYear}-{String(parseInt(endMonth) + 1).padStart(2, '0')}-{String(endDay).padStart(2, '0')} 23:59
                    </div>
                  )}
                  {dateError && (
                    <div className="flex items-center space-x-2 bg-gradient-to-r from-red-100 to-orange-100 border-2 border-red-400 rounded-xl px-4 py-3 shadow-md animate-pulse">
                      <div className="flex-shrink-0 bg-red-500 text-white rounded-full w-8 h-8 flex items-center justify-center font-bold text-lg">!</div>
                      <div className="flex-1">
                        <p className="text-red-700 font-bold text-sm">{dateError}</p>
                        <p className="text-red-600 text-xs mt-1">💡 <strong>Sugerencia:</strong> La fecha inicial debe ser anterior o igual a la fecha final. Verifique día, mes y año.</p>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex space-x-2">
                  <button
                    onClick={clearFilters}
                    className="group relative overflow-hidden flex items-center space-x-2 bg-gradient-to-r from-red-600 via-orange-500 to-red-600 text-white px-6 py-3 rounded-xl hover:from-red-700 hover:via-orange-600 hover:to-red-700 transition-all shadow-lg hover:shadow-xl transform hover:scale-105 font-bold text-base uppercase animate-pulse"
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    <XCircle className="w-5 h-5 relative z-10" />
                    <span className="relative z-10">Limpiar Filtros</span>
                  </button>
                  {selectedOrderIds.size > 0 && (
                    <>
                      {selectedOrderIds.size === 1 && (
                        <button
                          onClick={() => {
                            const selectedOrderId = Array.from(selectedOrderIds)[0];
                            navigate(`/orden/nueva?id=${selectedOrderId}`);
                          }}
                          className="group relative overflow-hidden flex items-center space-x-2 bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-600 text-white px-5 py-2.5 rounded-xl hover:from-blue-700 hover:via-blue-600 hover:to-cyan-700 transition-all shadow-lg hover:shadow-xl transform hover:scale-105 font-semibold"
                          title="Editar orden / Imprimir"
                        >
                          <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                          <FileText className="w-5 h-5 relative z-10" />
                          <span className="relative z-10">Editar / Imprimir</span>
                        </button>
                      )}
                      <button
                        onClick={exportToExcel}
                        className="group relative overflow-hidden flex items-center space-x-2 bg-gradient-to-r from-emerald-600 via-green-500 to-teal-600 text-white px-5 py-2.5 rounded-xl hover:from-emerald-700 hover:via-green-600 hover:to-teal-700 transition-all shadow-lg hover:shadow-xl transform hover:scale-105 font-semibold"
                      >
                        <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        <FileSpreadsheet className="w-5 h-5 relative z-10" />
                        <span className="relative z-10">Excel ({selectedOrderIds.size})</span>
                      </button>
                      <button
                        onClick={generatePDF}
                        disabled={isGeneratingPDF}
                        className="btn-pdf group relative overflow-hidden flex items-center space-x-2 bg-gradient-to-r from-red-600 via-orange-500 to-red-600 text-white px-5 py-2.5 rounded-xl hover:from-red-700 hover:via-orange-600 hover:to-red-700 transition-all shadow-lg hover:shadow-xl transform hover:scale-105 font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        {isGeneratingPDF ? (
                          <>
                            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white relative z-10"></div>
                            <span className="relative z-10">CARGANDO...</span>
                          </>
                        ) : (
                          <>
                            <Printer className="w-5 h-5 relative z-10" />
                            <span className="relative z-10">Estado de Cuenta ({selectedOrderIds.size})</span>
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => generateScreenshot(true)}
                        disabled={isGeneratingCapture}
                        className="group relative overflow-hidden flex items-center gap-2.5 bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 text-white px-6 py-3 rounded-2xl hover:from-emerald-600 hover:via-teal-600 hover:to-cyan-600 transition-all duration-300 shadow-lg hover:shadow-2xl hover:shadow-emerald-500/25 transform hover:scale-105 hover:-translate-y-0.5 font-bold border border-white/20 disabled:opacity-60 disabled:cursor-not-allowed disabled:transform-none"
                      >
                        {/* Animated shine effect */}
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700"></div>
                        {/* Glow effect */}
                        <div className="absolute inset-0 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 opacity-0 group-hover:opacity-50 blur-xl transition-opacity duration-300 -z-10"></div>
                        {isGeneratingCapture ? (
                          <>
                            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white relative z-10"></div>
                            <span className="relative z-10 tracking-wide">CARGANDO...</span>
                          </>
                        ) : (
                          <>
                            <Camera className="w-5 h-5 relative z-10 drop-shadow-sm" />
                            <span className="relative z-10 tracking-wide">Captura</span>
                          </>
                        )}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Latest Order Info Card - Visible when client is selected */}
            {selectedClient && (latestOrderGenerated || latestOrderInHistory) && (
              <div className="bg-gradient-to-br from-purple-50 via-blue-50 to-cyan-50 rounded-xl shadow-xl border-2 border-purple-200 p-6 mb-6">
                <div className="flex items-center space-x-3 mb-4">
                  <div className="bg-purple-600 p-2.5 rounded-lg">
                    <FileText className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">Información del Cliente</h3>
                    <p className="text-sm text-purple-700 font-semibold">{selectedClient}</p>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Latest Order in History */}
                  <div className="bg-white rounded-lg shadow-md p-4 border-l-4 border-blue-500 hover:shadow-lg transition-shadow">
                    <div className="flex items-center space-x-2 mb-2">
                      <div className="bg-blue-100 p-2 rounded-lg">
                        <Clock className="w-5 h-5 text-blue-600" />
                      </div>
                      <h4 className="font-bold text-gray-900 text-sm">Última orden en historial</h4>
                    </div>
                    <div className="space-y-1.5">
                      {loadingOrderInHistory ? (
                        <div className="flex items-center justify-center py-4">
                          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                          <span className="ml-2 text-sm text-blue-600">Cargando...</span>
                        </div>
                      ) : latestOrderInHistory ? (
                        <>
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-gray-600">Número:</span>
                            <button
                              onClick={async () => {
                                setOrderNumberFilter(latestOrderInHistory.order_number);
                                setSelectedClient('');
                                setStartDate('');
                                setEndDate('');
                                await loadOrders(undefined, undefined, undefined, latestOrderInHistory.order_number);
                              }}
                              className="text-lg font-bold text-blue-700 hover:text-blue-900 hover:underline transition-colors"
                            >
                              #{latestOrderInHistory.order_number}
                            </button>
                          </div>
                          <div className="flex items-center justify-between bg-blue-50 rounded-lg px-2 py-1.5 mt-1">
                            <span className="text-sm text-blue-600 font-medium">📅 Fecha:</span>
                            <span className="text-base font-bold text-blue-800">{formatDate(latestOrderInHistory.order_date)}</span>
                          </div>
                        </>
                      ) : (
                        <p className="text-sm text-gray-500 text-center py-2">Sin historial</p>
                      )}
                    </div>
                  </div>

                  {/* Next Order After History */}
                  <div className="bg-white rounded-lg shadow-md p-4 border-l-4 border-amber-500 hover:shadow-lg transition-shadow">
                    <div className="flex items-center space-x-2 mb-2">
                      <div className="bg-amber-100 p-2 rounded-lg">
                        <TrendingUp className="w-5 h-5 text-amber-600" />
                      </div>
                      <h4 className="font-bold text-gray-900 text-sm">Próxima Orden</h4>
                    </div>
                    <div className="space-y-1.5">
                      {loadingNextOrder ? (
                        <div className="flex items-center justify-center py-4">
                          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-amber-600"></div>
                          <span className="ml-2 text-sm text-amber-600">Cargando...</span>
                        </div>
                      ) : nextOrderAfterHistory ? (
                        <>
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-gray-600">Número:</span>
                            <button
                              onClick={async () => {
                                setOrderNumberFilter(nextOrderAfterHistory.order_number);
                                setSelectedClient('');
                                setStartDate('');
                                setEndDate('');
                                await loadOrders(undefined, undefined, undefined, nextOrderAfterHistory.order_number);
                              }}
                              className="text-lg font-bold text-amber-700 hover:text-amber-900 hover:underline transition-colors"
                            >
                              #{nextOrderAfterHistory.order_number}
                            </button>
                          </div>
                          <div className="flex items-center justify-between bg-amber-50 rounded-lg px-2 py-1.5 mt-1">
                            <span className="text-sm text-amber-600 font-medium">📅 Fecha:</span>
                            <span className="text-base font-bold text-amber-800">{formatDate(nextOrderAfterHistory.order_date)}</span>
                          </div>
                        </>
                      ) : (
                        <p className="text-sm text-gray-500 text-center py-2 leading-relaxed">
                          No hay órdenes después del historial
                        </p>
                      )}
                    </div>
                  </div>
                  
                  {/* Latest Order Generated */}
                  <div className="bg-white rounded-lg shadow-md p-4 border-l-4 border-green-500 hover:shadow-lg transition-shadow">
                    <div className="flex items-center space-x-2 mb-2">
                      <div className="bg-green-100 p-2 rounded-lg">
                        <FileText className="w-5 h-5 text-green-600" />
                      </div>
                      <h4 className="font-bold text-gray-900 text-sm">Última Orden Creada</h4>
                    </div>
                    <div className="space-y-1.5">
                      {loadingOrderGenerated ? (
                        <div className="flex items-center justify-center py-4">
                          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-green-600"></div>
                          <span className="ml-2 text-sm text-green-600">Cargando...</span>
                        </div>
                      ) : latestOrderGenerated ? (
                        <>
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-gray-600">Número:</span>
                            <button
                              onClick={async () => {
                                setOrderNumberFilter(latestOrderGenerated.order_number);
                                setSelectedClient('');
                                setStartDate('');
                                setEndDate('');
                                await loadOrders(undefined, undefined, undefined, latestOrderGenerated.order_number);
                              }}
                              className="text-lg font-bold text-green-700 hover:text-green-900 hover:underline transition-colors"
                            >
                              #{latestOrderGenerated.order_number}
                            </button>
                          </div>
                          <div className="flex items-center justify-between bg-green-50 rounded-lg px-2 py-1.5 mt-1">
                            <span className="text-sm text-green-600 font-medium">📅 Fecha:</span>
                            <span className="text-base font-bold text-green-800">{formatDate(latestOrderGenerated.order_date)}</span>
                          </div>
                        </>
                      ) : (
                        <p className="text-sm text-gray-500 text-center py-2">Sin órdenes</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Controls for hidden orders and pagination */}
            {editableItems.length > 0 && (
              <div className="bg-white rounded-lg shadow-md p-4 mb-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center space-x-4">
                    {hiddenOrderIds.size > 0 && (
                      <button
                        onClick={() => setShowHiddenOrders(!showHiddenOrders)}
                        className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-medium transition-all ${
                          showHiddenOrders
                            ? 'bg-purple-600 text-white shadow-md'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        <span>{showHiddenOrders ? '👁️ Ocultando órdenes' : `👁️‍🗨️ ${hiddenOrderIds.size} órdenes ocultas`}</span>
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-4">
                    <span className="text-sm text-gray-700">
                      Mostrando <span className="font-semibold">{((currentPage - 1) * itemsPerPage) + 1}</span> - <span className="font-semibold">{Math.min(currentPage * itemsPerPage, visibleItems.length)}</span> de <span className="font-semibold">{visibleItems.length}</span> ítems
                      {hiddenOrderIds.size > 0 && !showHiddenOrders && (
                        <span className="text-gray-500"> ({editableItems.length - visibleItems.length} ocultos)</span>
                      )}
                    </span>
                    <select
                      value={itemsPerPage}
                      onChange={(e) => {
                        setItemsPerPage(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
                    >
                      <option value={25}>25 por página</option>
                      <option value={50}>50 por página</option>
                      <option value={100}>100 por página</option>
                      <option value={200}>200 por página</option>
                    </select>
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

            <div className="bg-white rounded-lg shadow-md p-4">
              {!selectedClient && !orderNumberFilter.trim() && editableItems.length === 0 ? (
                <div className="text-center py-12">
                  <Search className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-xl font-bold text-gray-900 mb-2">
                    Selecciona un cliente para ver sus órdenes
                  </h3>
                  <p className="text-gray-600 mb-4">
                    Usa el buscador de clientes arriba para comenzar
                  </p>
                </div>
              ) : editableItems.length === 0 && orders.length === 0 ? (
                <div className="text-center py-12">
                  <Search className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-xl font-bold text-gray-900 mb-2">
                    Usa los filtros rápidos para comenzar
                  </h3>
                  <p className="text-gray-600 mb-4">
                    Los botones "Hoy", "Esta Semana" o "Este Mes" cargan automáticamente las órdenes del período
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl mx-auto mb-4">
                    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                      <p className="text-sm text-yellow-800">
                        <strong>⚡ Rendimiento optimizado:</strong> La app ahora requiere filtros de fecha para cargar órdenes. Esto garantiza tiempos de respuesta rápidos incluso con miles de registros.
                      </p>
                    </div>
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                      <p className="text-sm text-blue-800">
                        <strong>💡 Sugerencia:</strong> Use los botones rápidos de arriba (Hoy, Esta Semana, Este Mes) para comenzar. Son la forma más rápida y eficiente de trabajar.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto editable-orders-table">
                {(selectedClient || orderNumberFilter.trim() || editableItems.length > 0) && (
                  <div className="bg-purple-100 border-2 border-purple-400 rounded-t-lg px-4 py-3 mb-0">
                    <p className="text-lg font-bold text-purple-900">
                      {orderNumberFilter.trim() ? `BÚSQUEDA: "${orderNumberFilter}"` : selectedClient ? `CLIENTE: ${selectedClient}` : 'TODOS LOS CLIENTES'}
                    </p>
                  </div>
                )}
                <table className="w-full text-sm">
                  <thead className="bg-purple-600 text-white">
                    <tr>
                      <th className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={selectedOrderIds.size === new Set(visibleItems.filter(item => !item.is_cancelled).map(item => item.order_id)).size && visibleItems.filter(item => !item.is_cancelled).length > 0}
                          onChange={() => {
                            const selectableOrderIds = new Set(visibleItems.filter(item => !item.is_cancelled).map(item => item.order_id));
                            if (selectedOrderIds.size === selectableOrderIds.size) {
                              setSelectedOrderIds(new Set());
                            } else {
                              setSelectedOrderIds(selectableOrderIds);
                            }
                          }}
                          className="w-4 h-4 cursor-pointer"
                        />
                      </th>
                      <th className="px-3 py-2 text-center text-xs font-semibold">👁️</th>
                      <th className="px-3 py-2 text-center text-xs font-semibold">❌</th>
                      <th 
                        className="px-3 py-2 text-left text-xs font-semibold cursor-pointer hover:bg-purple-700 transition-colors select-none"
                        onClick={() => setOrderNumberSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                        title="Click para ordenar por número"
                      >
                        <div className="flex items-center space-x-1">
                          <span>Orden</span>
                          {orderNumberSortOrder === 'asc' ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : (
                            <ArrowDown className="w-3 h-3" />
                          )}
                        </div>
                      </th>
                      <th 
                        className="px-3 py-2 text-left text-xs font-semibold cursor-pointer hover:bg-purple-700 transition-colors select-none"
                        onClick={() => setDateSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                        title="Click para ordenar"
                      >
                        <div className="flex items-center space-x-1">
                          <span>Fecha</span>
                          {dateSortOrder === 'asc' ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : (
                            <ArrowDown className="w-3 h-3" />
                          )}
                        </div>
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold">Cliente</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold">Descripción</th>
                      <th className="px-3 py-2 text-center text-xs font-semibold">Cant.</th>
                      <th className="px-3 py-2 text-right text-xs font-semibold">Precio Unit.</th>
                      <th className="px-3 py-2 text-right text-xs font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {paginatedItems.map((item) => {
                      const itemKey = `${item.order_id}-${item.item_number}`;
                      const isEditingPrice = editingItemId === itemKey && editingField === 'price';
                      const isEditingDescription = editingItemId === itemKey && editingField === 'description';
                      const isEditingQuantity = editingItemId === itemKey && editingField === 'quantity';
                      const isEditingClient = editingItemId === itemKey && editingField === 'client';
                      const unitPrice = item.unit_price || 0;
                      const quantity = item.quantity || 0;
                      const total = unitPrice * quantity;
                      const isOrderSelected = selectedOrderIds.has(item.order_id);
                      const orderGroup = orderGroupMap.get(item.order_id) ?? 0;
                      const groupBgClass = orderGroup === 0 ? 'bg-white' : 'bg-amber-50/70';
                      const groupBorderClass = orderGroup === 0 ? 'border-l-4 border-l-purple-400' : 'border-l-4 border-l-amber-400';
                      const isOrderHidden = hiddenOrderIds.has(item.order_id);
                      const isOrderCancelled = item.is_cancelled || false;
                      const isOrderInHistorial = orderIdsInHistorial.has(item.order_id);
                      
                      // Only show visibility toggle for first item of each order
                      const isFirstItemOfOrder = paginatedItems.findIndex(i => i.order_id === item.order_id) === paginatedItems.findIndex(i => i.order_id === item.order_id && i.item_number === item.item_number);
                      
                      // Determine background color based on status
                      let rowBgClass = groupBgClass;
                      if (isOrderCancelled) {
                        rowBgClass = 'bg-red-50/50';
                      } else if (isOrderInHistorial) {
                        rowBgClass = 'bg-green-300';
                      } else if (isOrderSelected) {
                        rowBgClass = 'bg-purple-100';
                      }
                      
                      return (
                        <tr key={`${item.order_id}-${item.item_number}`} className={`${groupBorderClass} ${rowBgClass} hover:bg-purple-50/60 transition-colors ${isOrderHidden && showHiddenOrders ? 'opacity-50' : ''} ${isOrderCancelled ? 'opacity-60' : ''}`}>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={isOrderSelected}
                              onChange={() => toggleOrderSelection(item.order_id, isOrderCancelled)}
                              disabled={isOrderHidden || isOrderCancelled}
                              className={`w-4 h-4 ${isOrderHidden || isOrderCancelled ? 'cursor-not-allowed opacity-30' : 'cursor-pointer'}`}
                              title={isOrderCancelled ? 'No se puede seleccionar una orden cancelada' : isOrderHidden ? 'No se puede seleccionar una orden oculta' : ''}
                            />
                          </td>
                          <td className="px-3 py-2 text-center">
                            {isFirstItemOfOrder && (
                              <button
                                onClick={() => toggleOrderVisibility(item.order_id)}
                                className="p-1 hover:bg-gray-200 rounded transition-colors"
                                title={isOrderHidden ? 'Mostrar orden' : 'Ocultar orden'}
                              >
                                {isOrderHidden ? (
                                  <EyeOff className="w-4 h-4 text-gray-400" />
                                ) : (
                                  <Eye className="w-4 h-4 text-purple-600" />
                                )}
                              </button>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center">
                            {isFirstItemOfOrder && (
                              <button
                                onClick={() => toggleOrderCancelled(item.order_id, isOrderCancelled)}
                                className={`p-1 hover:bg-gray-200 rounded transition-colors ${isOrderCancelled ? 'bg-red-100' : ''}`}
                                title={isOrderCancelled ? 'Orden CANCELADA - Click para reactivar' : 'Marcar orden como CANCELADA'}
                              >
                                {isOrderCancelled ? (
                                  <XCircle className="w-4 h-4 text-red-600" />
                                ) : (
                                  <XCircle className="w-4 h-4 text-gray-400 opacity-30 hover:opacity-100" />
                                )}
                              </button>
                            )}
                          </td>
                          <td className="px-3 py-2 font-semibold text-gray-900">{item.order_number}</td>
                          <td className="px-3 py-2 text-gray-700 whitespace-nowrap">{formatDate(item.order_date)}</td>
                          <td className="px-3 py-2">
                            {isEditingClient ? (
                              <div className="relative">
                                <input
                                  ref={inputRef}
                                  type="text"
                                  value={editingValue}
                                  onChange={(e) => {
                                    setEditingValue(e.target.value);
                                    setShowClientEditDropdown(true);
                                    setSelectedClientIndex(-1);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'ArrowDown') {
                                      e.preventDefault();
                                      setSelectedClientIndex(prev => 
                                        prev < filteredClientsForEdit.length - 1 ? prev + 1 : prev
                                      );
                                    } else if (e.key === 'ArrowUp') {
                                      e.preventDefault();
                                      setSelectedClientIndex(prev => prev > 0 ? prev - 1 : -1);
                                    } else if (e.key === 'Enter') {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      
                                      if (selectedClientIndex >= 0 && selectedClientIndex < filteredClientsForEdit.length) {
                                        // Marcar que estamos seleccionando desde dropdown
                                        setIsSelectingFromDropdown(true);
                                        
                                        // Capturar el nombre del cliente ANTES de limpiar el estado
                                        const selectedClient = filteredClientsForEdit[selectedClientIndex];
                                        const clientName = selectedClient.name;
                                        
                                        // Limpiar estado primero
                                        setShowClientEditDropdown(false);
                                        setEditingItemId(null);
                                        setEditingField(null);
                                        setEditingValue('');
                                        setSelectedClientIndex(-1);
                                        
                                        // Guardar después con el nombre capturado
                                        updateOrderClient(item.order_id, clientName);
                                      } else if (editingValue.trim()) {
                                        // Marcar que estamos seleccionando desde dropdown
                                        setIsSelectingFromDropdown(true);
                                        
                                        // Capturar el valor ANTES de limpiar el estado
                                        const clientName = editingValue.trim();
                                        
                                        // Limpiar estado primero
                                        setShowClientEditDropdown(false);
                                        setEditingItemId(null);
                                        setEditingField(null);
                                        setEditingValue('');
                                        setSelectedClientIndex(-1);
                                        
                                        // Guardar después con el valor capturado
                                        updateOrderClient(item.order_id, clientName);
                                      }
                                    } else if (e.key === 'Escape') {
                                      setEditingItemId(null);
                                      setEditingField(null);
                                      setEditingValue('');
                                      setShowClientEditDropdown(false);
                                      setSelectedClientIndex(-1);
                                    }
                                  }}
                                  onFocus={() => {
                                    setShowClientEditDropdown(true);
                                    setSelectedClientIndex(-1);
                                  }}
                                  onBlur={() => {
                                    setTimeout(() => {
                                      // Si se seleccionó desde el dropdown, no hacer nada aquí
                                      if (isSelectingFromDropdown) {
                                        setIsSelectingFromDropdown(false);
                                        return;
                                      }
                                      
                                      setShowClientEditDropdown(false);
                                      setSelectedClientIndex(-1);
                                      
                                      // Si hay cambios, preguntar antes de guardar
                                      if (editingValue.trim() && editingValue.trim() !== item.client_name) {
                                        const confirmar = window.confirm(
                                          `¿Está seguro de cambiar el cliente de esta orden?\n\n` +
                                          `Cliente Actual: ${item.client_name}\n` +
                                          `Cliente Nuevo: ${editingValue.trim()}\n` +
                                          `Orden: ${item.order_number}\n\n` +
                                          `⚠️⚠️⚠️ ADVERTENCIA ⚠️⚠️⚠️\n\n` +
                                          `ESTE CAMBIO AFECTARÁ TODA LA ORDEN\n\n` +
                                          `✅✅✅ DEBE REIMPRIMIR ✅✅✅`
                                        );
                                        
                                        if (confirmar) {
                                          updateOrderClient(item.order_id, editingValue.trim());
                                        } else {
                                          // Cancelar edición
                                          setEditingItemId(null);
                                          setEditingField(null);
                                          setEditingValue('');
                                        }
                                      } else {
                                        // No hay cambios, simplemente cerrar
                                        setEditingItemId(null);
                                        setEditingField(null);
                                        setEditingValue('');
                                      }
                                    }, 200);
                                  }}
                                  placeholder="Busca cliente (escribe o usa ↑↓)..."
                                  className="w-full px-2 py-1 border-2 border-blue-500 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 font-semibold"
                                  autoFocus
                                />
                                {showClientEditDropdown && (
                                  <div className="absolute z-50 w-full mt-1 bg-white border-2 border-blue-500 rounded-lg shadow-2xl max-h-48 overflow-y-auto">
                                    {filteredClientsForEdit.length > 0 ? (
                                      filteredClientsForEdit.map((client, idx) => (
                                        <button
                                          key={client.id}
                                          type="button"
                                          onMouseDown={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            
                                            const clientName = client.name;
                                            
                                            if (clientName !== item.client_name) {
                                              const confirmar = window.confirm(
                                                `¿Está seguro de cambiar el cliente de esta orden?\n\n` +
                                                `Cliente Actual: ${item.client_name}\n` +
                                                `Cliente Nuevo: ${clientName}\n` +
                                                `Orden: ${item.order_number}\n\n` +
                                                `⚠️⚠️⚠️ ADVERTENCIA ⚠️⚠️⚠️\n\n` +
                                                `ESTE CAMBIO AFECTARÁ TODA LA ORDEN\n\n` +
                                                `✅✅✅ DEBE REIMPRIMIR ✅✅✅`
                                              );
                                              
                                              if (confirmar) {
                                                // Marcar que estamos seleccionando desde dropdown
                                                setIsSelectingFromDropdown(true);
                                                
                                                // Limpiar estado primero
                                                setShowClientEditDropdown(false);
                                                setEditingItemId(null);
                                                setEditingField(null);
                                                setEditingValue('');
                                                setSelectedClientIndex(-1);
                                                
                                                // Guardar después con el nombre capturado
                                                updateOrderClient(item.order_id, clientName);
                                              } else {
                                                // Cancelar - solo limpiar
                                                setShowClientEditDropdown(false);
                                                setEditingItemId(null);
                                                setEditingField(null);
                                                setEditingValue('');
                                                setSelectedClientIndex(-1);
                                              }
                                            }
                                          }}
                                          className={`w-full px-3 py-2 text-left text-sm transition-colors font-semibold border-b border-gray-100 last:border-b-0 ${
                                            idx === selectedClientIndex
                                              ? 'bg-blue-600 text-white'
                                              : 'text-gray-900 hover:bg-blue-50'
                                          }`}
                                        >
                                          <div className="flex items-center justify-between">
                                            <span>{client.name}</span>
                                            <span className={`text-xs ${idx === selectedClientIndex ? 'text-blue-100' : 'text-gray-500'}`}>
                                              {client.nit}
                                            </span>
                                          </div>
                                        </button>
                                      ))
                                    ) : editingValue ? (
                                      <div className="px-3 py-2 text-sm text-gray-500 italic">
                                        No se encontraron clientes. Presiona Enter para usar "{editingValue}"
                                      </div>
                                    ) : (
                                      <div className="px-3 py-2 text-sm text-gray-400 italic">
                                        Escribe para buscar clientes...
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span 
                                onClick={() => {
                                  setEditingItemId(itemKey);
                                  setEditingField('client');
                                  setEditingValue(item.client_name);
                                  setSelectedClientIndex(-1);
                                }}
                                className="cursor-pointer hover:bg-blue-50 px-2 py-1 rounded text-gray-900 font-semibold inline-block w-full border-2 border-transparent hover:border-blue-200 transition-all"
                                title="Click para editar cliente"
                              >
                                {item.client_name}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            {isEditingDescription ? (
                              <div className="relative">
                                <input
                                  ref={inputRef}
                                  type="text"
                                  value={editingValue}
                                  onChange={(e) => {
                                    setEditingValue(e.target.value);
                                    setShowProductEditDropdown(true);
                                    setSelectedProductIndex(-1);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'ArrowDown') {
                                      e.preventDefault();
                                      setSelectedProductIndex(prev => 
                                        prev < filteredProductsForEdit.length - 1 ? prev + 1 : prev
                                      );
                                    } else if (e.key === 'ArrowUp') {
                                      e.preventDefault();
                                      setSelectedProductIndex(prev => prev > 0 ? prev - 1 : -1);
                                    } else if (e.key === 'Enter') {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      if (selectedProductIndex >= 0 && selectedProductIndex < filteredProductsForEdit.length) {
                                        setIsSelectingFromDropdown(true);
                                        const selectedProduct = filteredProductsForEdit[selectedProductIndex];
                                        setShowProductEditDropdown(false);
                                        setSelectedProductIndex(-1);
                                        setEditingItemId(null);
                                        setEditingField(null);
                                        setEditingValue('');
                                        updateItem(item.item_number, item.order_id, { 
                                          description: selectedProduct.name,
                                          product_id: selectedProduct.id 
                                        });
                                      } else if (editingValue.trim()) {
                                        updateItem(item.item_number, item.order_id, { description: editingValue });
                                      }
                                    } else if (e.key === 'Escape') {
                                      setEditingItemId(null);
                                      setEditingField(null);
                                      setEditingValue('');
                                      setShowProductEditDropdown(false);
                                      setSelectedProductIndex(-1);
                                    }
                                  }}
                                  onFocus={() => setShowProductEditDropdown(true)}
                                  onBlur={() => {
                                    setTimeout(() => {
                                      if (isSelectingFromDropdown) {
                                        setIsSelectingFromDropdown(false);
                                        return;
                                      }
                                      setShowProductEditDropdown(false);
                                      if (editingValue.trim() !== (item.description || '').trim()) {
                                        updateItem(item.item_number, item.order_id, { description: editingValue });
                                      } else {
                                        setEditingItemId(null);
                                        setEditingField(null);
                                        setEditingValue('');
                                      }
                                    }, 200);
                                  }}
                                  className="w-full px-2 py-1 border-2 border-purple-500 rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-300"
                                  autoFocus
                                  placeholder="Escribe o selecciona producto..."
                                />
                                {showProductEditDropdown && filteredProductsForEdit.length > 0 && (
                                  <div className="absolute z-50 w-full mt-1 bg-white border-2 border-purple-500 rounded-lg shadow-2xl max-h-48 overflow-y-auto">
                                    {filteredProductsForEdit.slice(0, 10).map((product, idx) => (
                                      <button
                                        key={product.id}
                                        type="button"
                                        onMouseDown={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          
                                          // Marcar que estamos seleccionando desde dropdown
                                          setIsSelectingFromDropdown(true);
                                          
                                          // Capturar el producto ANTES de limpiar el estado
                                          const productName = product.name;
                                          const productId = product.id;
                                          
                                          // Limpiar estado primero
                                          setShowProductEditDropdown(false);
                                          setSelectedProductIndex(-1);
                                          setEditingItemId(null);
                                          setEditingField(null);
                                          setEditingValue('');
                                          
                                          // Guardar después con los valores capturados
                                          updateItem(item.item_number, item.order_id, { 
                                            description: productName,
                                            product_id: productId 
                                          });
                                        }}
                                        className={`w-full text-left px-3 py-2 text-sm transition-colors ${
                                          idx === selectedProductIndex 
                                            ? 'bg-purple-600 text-white' 
                                            : 'text-gray-900 hover:bg-purple-50'
                                        }`}
                                      >
                                        <span className="font-medium">{product.name}</span>
                                        <span className={`ml-2 text-xs ${idx === selectedProductIndex ? 'text-purple-100' : 'text-gray-500'}`}>
                                          {product.code}
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span 
                                onClick={() => {
                                  setEditingItemId(itemKey);
                                  setEditingField('description');
                                  setEditingValue(item.description || '');
                                  setSelectedProductIndex(-1);
                                }}
                                className="cursor-pointer hover:bg-purple-50 px-1 rounded text-gray-700 inline-block w-full"
                                title="Click para editar - escribe o selecciona un producto"
                              >
                                {item.description || '-'}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center">
                            {isEditingQuantity ? (
                              <input
                                ref={inputRef}
                                type="number"
                                value={editingValue}
                                onChange={(e) => setEditingValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    const newQty = parseInt(editingValue);
                                    if (!isNaN(newQty) && newQty >= 0) {
                                      updateItem(item.item_number, item.order_id, { quantity: newQty });
                                    }
                                  }
                                  if (e.key === 'Escape') {
                                    setEditingItemId(null);
                                    setEditingField(null);
                                    setEditingValue('');
                                  }
                                }}
                                onBlur={() => {
                                  const newQty = parseInt(editingValue);
                                  if (!isNaN(newQty) && newQty >= 0 && newQty !== quantity) {
                                    updateItem(item.item_number, item.order_id, { quantity: newQty });
                                  } else {
                                    setEditingItemId(null);
                                    setEditingField(null);
                                    setEditingValue('');
                                  }
                                }}
                                onFocus={(e) => e.target.select()}
                                className="w-16 px-2 py-1 border-2 border-purple-500 rounded text-center focus:ring-2 focus:ring-purple-300 focus:outline-none"
                                autoFocus
                              />
                            ) : (
                              <span 
                                onClick={() => {
                                  setEditingItemId(itemKey);
                                  setEditingField('quantity');
                                  setEditingValue(quantity.toString());
                                }}
                                className="cursor-pointer hover:bg-purple-50 px-2 py-1 rounded font-semibold text-gray-900 inline-block"
                              >
                                {quantity}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {isEditingPrice ? (
                              <input
                                ref={inputRef}
                                type="number"
                                value={editingValue}
                                onChange={(e) => setEditingValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    const newPrice = parseFloat(editingValue);
                                    if (!isNaN(newPrice) && newPrice >= 0) {
                                      updateItem(item.item_number, item.order_id, { unit_price: newPrice });
                                    }
                                  }
                                  if (e.key === 'Escape') {
                                    setEditingItemId(null);
                                    setEditingField(null);
                                    setEditingValue('');
                                  }
                                }}
                                onBlur={() => {
                                  const newPrice = parseFloat(editingValue);
                                  if (!isNaN(newPrice) && newPrice >= 0 && newPrice !== unitPrice) {
                                    updateItem(item.item_number, item.order_id, { unit_price: newPrice });
                                  } else {
                                    setEditingItemId(null);
                                    setEditingField(null);
                                    setEditingValue('');
                                  }
                                }}
                                onFocus={(e) => e.target.select()}
                                className="w-24 px-2 py-1 border-2 border-purple-500 rounded text-right focus:ring-2 focus:ring-purple-300 focus:outline-none"
                                autoFocus
                              />
                            ) : (
                              <span 
                                onClick={() => {
                                  setEditingItemId(itemKey);
                                  setEditingField('price');
                                  setEditingValue(unitPrice.toString());
                                }}
                                className="cursor-pointer hover:bg-purple-50 px-2 py-1 rounded font-semibold text-gray-900 inline-block"
                              >
                                {formatCurrency(unitPrice)}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-green-700">{formatCurrency(total)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* Pagination Controls Above Totals */}
                {totalPages > 1 && (
                  <div className="bg-gray-50 border-t border-b border-gray-300 px-4 py-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-700">
                        Página <span className="font-semibold">{currentPage}</span> de <span className="font-semibold">{totalPages}</span>
                      </span>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => setCurrentPage(1)}
                          disabled={currentPage === 1}
                          className="p-2 rounded-lg hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          title="Primera página"
                        >
                          <ChevronsLeft className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                          disabled={currentPage === 1}
                          className="p-2 rounded-lg hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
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
                                    : 'hover:bg-gray-200 text-gray-700'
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
                          className="p-2 rounded-lg hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          title="Página siguiente"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setCurrentPage(totalPages)}
                          disabled={currentPage === totalPages}
                          className="p-2 rounded-lg hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          title="Última página"
                        >
                          <ChevronsRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <table className="w-full text-sm">
                  <tfoot className="bg-gray-50 border-t-2 border-gray-300">
                    <tr>
                      <td colSpan={7}></td>
                      <td className="px-3 py-3 text-right font-bold text-gray-900">SUBTOTAL:</td>
                      <td className="px-3 py-3 text-center"></td>
                      <td className="px-3 py-3 text-right font-bold text-blue-700">
                        {formatCurrency(selectedItems.reduce((sum, item) => sum + ((item.quantity || 0) * (item.unit_price || 0)), 0))}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={7}></td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          <span className="font-bold text-gray-900">IVA (19%):</span>
                          <button
                            onClick={() => setIvaActivado(!ivaActivado)}
                            className={`text-xs px-2 py-0.5 rounded-full font-medium transition-all ${
                              ivaActivado
                                ? 'bg-green-600 text-white shadow-sm'
                                : 'bg-gray-300 text-gray-700 hover:bg-gray-400'
                            }`}
                          >
                            {ivaActivado ? '✓' : '✗'}
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-center"></td>
                      <td className="px-3 py-2 text-right font-bold text-blue-700">
                        {ivaActivado ? formatCurrency(Math.ceil(selectedItems.reduce((sum, item) => sum + ((item.quantity || 0) * (item.unit_price || 0)), 0) * 0.19)) : formatCurrency(0)}
                      </td>
                    </tr>
                    {abonoActivado && (
                      <tr className="bg-blue-50">
                        <td colSpan={7}></td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end space-x-2">
                            <span className="font-bold text-gray-900">ABONO:</span>
                            <input
                              type="date"
                              value={fechaAbono}
                              onChange={(e) => setFechaAbono(e.target.value)}
                              className="px-2 py-1 border border-gray-300 rounded text-xs w-28"
                              placeholder="Fecha"
                            />
                            <button
                              onClick={() => {
                                setAbonoActivado(false);
                                setValorAbono('');
                                setFechaAbono('');
                              }}
                              className="text-xs text-red-600 hover:text-red-700 font-medium"
                            >
                              ✗
                            </button>
                          </div>
                          <input
                            type="number"
                            value={valorAbono}
                            onChange={(e) => setValorAbono(e.target.value)}
                            className="px-2 py-1 border border-gray-300 rounded text-sm w-full mt-1 text-right"
                            placeholder="Valor del abono..."
                          />
                        </td>
                        <td className="px-3 py-2 text-center"></td>
                        <td className="px-3 py-2 text-right font-bold text-blue-700">
                          -{formatCurrency(parseFloat(valorAbono) || 0)}
                        </td>
                      </tr>
                    )}
                    <tr>
                      <td colSpan={7}></td>
                      <td className="px-3 py-3 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          <span className="font-bold text-gray-900 text-lg">TOTAL:</span>
                          {!abonoActivado && (
                            <button
                              onClick={() => {
                                setAbonoActivado(true);
                                setFechaAbono(new Date().toISOString().split('T')[0]);
                              }}
                              className="text-xs text-blue-600 hover:text-blue-700 font-medium bg-blue-50 px-2 py-0.5 rounded-full hover:bg-blue-100 transition-colors"
                            >
                              + Abono
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center"></td>
                      <td className="px-3 py-3 text-right font-bold text-green-700 text-lg">
                        {formatCurrency(
                          selectedItems.reduce((sum, item) => sum + ((item.quantity || 0) * (item.unit_price || 0)), 0) +
                          (ivaActivado ? Math.ceil(selectedItems.reduce((sum, item) => sum + ((item.quantity || 0) * (item.unit_price || 0)), 0) * 0.19) : 0) -
                          (abonoActivado ? (parseFloat(valorAbono) || 0) : 0)
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
                </div>
              )}
            </div>
          </>
        )}

        {/* WhatsApp Share Modal */}
        {showShareModal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-start justify-center z-50 p-4 pt-8">
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full">
              <div className="bg-gradient-to-r from-green-600 to-emerald-600 p-6 rounded-t-2xl">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="bg-white/20 p-3 rounded-xl">
                      <Share2 className="w-6 h-6 text-white" />
                    </div>
                    <h3 className="text-xl font-bold text-white">Compartir Estado de Cuenta</h3>
                  </div>
                  <button
                    onClick={() => setShowShareModal(false)}
                    className="text-white/80 hover:text-white transition-colors"
                  >
                    <X className="w-6 h-6" />
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <p className="text-gray-600 text-center mb-4">
                  Elige cómo quieres compartir este estado de cuenta
                </p>

                <button
                  onClick={async () => {
                    await generateScreenshot(true);
                    setShowShareModal(false);
                  }}
                  className="w-full group relative overflow-hidden bg-gradient-to-r from-blue-600 to-cyan-600 text-white px-6 py-4 rounded-xl hover:from-blue-700 hover:to-cyan-700 transition-all shadow-lg hover:shadow-xl transform hover:scale-105"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                  <div className="flex items-center justify-between relative z-10">
                    <div className="flex items-center space-x-3">
                      <Camera className="w-6 h-6" />
                      <div className="text-left">
                        <div className="font-bold text-lg">Guardar + Compartir</div>
                        <div className="text-sm text-blue-100">Guarda en historial y genera imagen</div>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5" />
                  </div>
                </button>

                <button
                  onClick={async () => {
                    await generateScreenshot(false);
                    setShowShareModal(false);
                  }}
                  className="w-full group relative overflow-hidden bg-gradient-to-r from-emerald-600 to-green-600 text-white px-6 py-4 rounded-xl hover:from-emerald-700 hover:to-green-700 transition-all shadow-lg hover:shadow-xl transform hover:scale-105"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                  <div className="flex items-center justify-between relative z-10">
                    <div className="flex items-center space-x-3">
                      <Share2 className="w-6 h-6" />
                      <div className="text-left">
                        <div className="font-bold text-lg">Solo Compartir</div>
                        <div className="text-sm text-emerald-100">Genera imagen sin guardar en historial</div>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5" />
                  </div>
                </button>

                <button
                  onClick={() => setShowShareModal(false)}
                  className="w-full px-4 py-2 text-gray-600 hover:text-gray-800 transition-colors font-medium"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Separate component for Historial Estados de Cuenta
function HistorialEstadosCuentaView({ 
  formatCurrency, 
  formatDate,
  clients 
}: { 
  formatCurrency: (amount: number) => string;
  formatDate: (date: string) => string;
  clients: Client[];
}) {
  const [historial, setHistorial] = useState<any[]>([]);
  const [clienteFilter, setClienteFilter] = useState('');
  const [mesFilter, setMesFilter] = useState('');
  const [anioFilter, setAnioFilter] = useState(() => new Date().getFullYear().toString());
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [expandedOrders, setExpandedOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [currentOrdersPage, setCurrentOrdersPage] = useState(1);
  const [ordersPerPage] = useState(10);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [registroToDelete, setRegistroToDelete] = useState<any>(null);
  const [showReimprimirModal, setShowReimprimirModal] = useState(false);
  const [registroToReimprimir, setRegistroToReimprimir] = useState<any>(null);
  const [showAbonoModal, setShowAbonoModal] = useState(false);
  const [registroToAbono, setRegistroToAbono] = useState<any>(null);
  const [abonoMonto, setAbonoMonto] = useState('');
  const [abonoFecha, setAbonoFecha] = useState(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [totalHistorialCount, setTotalHistorialCount] = useState(0);
  const [isLoadingHistorial, setIsLoadingHistorial] = useState(false);


  // Reload historial when page or items per page changes
  useEffect(() => {
    loadHistorial();
  }, [currentPage, itemsPerPage]);

  const loadHistorial = async () => {
    setIsLoadingHistorial(true);
    try {
      const params = new URLSearchParams();
      if (clienteFilter) params.append('cliente', clienteFilter);
      if (mesFilter) params.append('mes', mesFilter);
      if (anioFilter) params.append('anio', anioFilter);
      
      // Add server-side pagination
      params.append('page', currentPage.toString());
      params.append('limit', itemsPerPage.toString());
      
      const response = await fetch(`/api/estado-cuenta-historial?${params.toString()}`);
      if (response.ok) {
        const data = await response.json();
        setHistorial(data);
        
        // Get total count from headers
        const totalCount = response.headers.get('X-Total-Count');
        setTotalHistorialCount(totalCount ? parseInt(totalCount) : 0);
      }
    } catch (error) {
      console.error('Error loading historial:', error);
    } finally {
      setIsLoadingHistorial(false);
    }
  };

  const toggleExpand = async (id: number) => {
    if (expandedId === id) {
      setExpandedId(null);
      setExpandedOrders([]);
      setCurrentOrdersPage(1);
      return;
    }
    
    setExpandedId(id);
    setCurrentOrdersPage(1);
    setLoadingOrders(true);
    
    try {
      const response = await fetch(`/api/estado-cuenta-historial/${id}/ordenes`);
      if (response.ok) {
        const ordenes = await response.json();
        console.log(`Loaded ${ordenes.length} orders for historial ID ${id}`);
        setExpandedOrders(ordenes);
      } else {
        const errorText = await response.text();
        console.error('API error response:', response.status, errorText);
        alert(`Error al cargar órdenes: ${response.status} ${errorText}`);
        setExpandedOrders([]);
      }
    } catch (error) {
      console.error('Error loading orders:', error);
      alert(`Error de conexión: ${error}`);
      setExpandedOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  };

  const handleDelete = async () => {
    if (!registroToDelete) return;

    try {
      const response = await fetch(`/api/estado-cuenta-historial/${registroToDelete.id}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        setShowDeleteModal(false);
        setRegistroToDelete(null);
        loadHistorial();
      } else {
        alert('Error al eliminar el registro');
      }
    } catch (error) {
      console.error('Error deleting historial:', error);
      alert('Error al eliminar');
    }
  };

  const handleSaveAbono = async () => {
    if (!registroToAbono) return;
    
    const montoNum = parseFloat(abonoMonto);
    
    if (!montoNum || montoNum <= 0) {
      alert('Debe ingresar un monto válido mayor a cero');
      return;
    }
    
    const totalActual = registroToAbono.total;
    if (montoNum > totalActual) {
      alert('El abono no puede ser mayor al total del estado de cuenta');
      return;
    }
    
    if (!abonoFecha) {
      alert('Debe seleccionar la fecha del abono');
      return;
    }
    
    try {
      const response = await fetch(`/api/estado-cuenta-historial/${registroToAbono.id}/abono`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          abono: montoNum,
          fecha_abono: abonoFecha
        })
      });
      
      if (response.ok) {
        setShowAbonoModal(false);
        setRegistroToAbono(null);
        setAbonoMonto('');
        setAbonoFecha(new Date().toISOString().split('T')[0]);
        loadHistorial();
      } else {
        const errorData = await response.json();
        alert(errorData.error || 'Error al aplicar el abono');
      }
    } catch (error) {
      console.error('Error aplicando abono:', error);
      alert('Error al aplicar el abono');
    }
  };

  const handleReimprimirPDF = async (registro: any) => {
    try {
      // Cargar las órdenes de este estado de cuenta
      const response = await fetch(`/api/estado-cuenta-historial/${registro.id}/ordenes`);
      if (!response.ok) {
        const errorText = await response.text();
        console.error('API error response:', response.status, errorText);
        alert(`Error al cargar las órdenes: ${response.status}`);
        return;
      }
      
      const ordenes = await response.json();
      console.log(`Loaded ${ordenes.length} orders for PDF generation, historial ID ${registro.id}`);
      
      if (ordenes.length === 0) {
        alert('No se encontraron órdenes para este estado de cuenta');
        return;
      }

      // Importar las dependencias necesarias
      const { default: jsPDF } = await import('jspdf');
      const { default: autoTable } = await import('jspdf-autotable');

      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'letter'
      });
      
      const pageWidth = doc.internal.pageSize.width;
      const margin = 14;
      
      // HEADER SECTION - Empresa (SIN fondo azul)
      // Logo
      const companySettingsRes = await fetch('/api/settings');
      const companySettings = companySettingsRes.ok ? await companySettingsRes.json() : null;
      
      if (companySettings?.logo_url) {
        try {
          const getImageBase64 = async (url: string): Promise<string> => {
            const response = await fetch(url, { mode: 'cors', cache: 'force-cache' });
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            const blob = await response.blob();
            return new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(reader.result as string);
              reader.onerror = () => reject(new Error('Failed to read image'));
              reader.readAsDataURL(blob);
            });
          };
          
          const logoBase64 = await getImageBase64(companySettings.logo_url);
          const format = logoBase64.includes('data:image/png') ? 'PNG' : 'JPEG';
          doc.addImage(logoBase64, format, margin, 8, 30, 30);
        } catch (error) {
          console.error('Failed to load logo:', error);
        }
      }
      
      const companyName = companySettings?.company_name || 'PUNTOGRAF DIGITAL SAS';
      const companyNit = companySettings?.nit || '901.033.034-7';
      const companyPhone = companySettings?.phone || '3212007033';
      
      // Información de la empresa - texto NEGRO NEGRILLA
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text(companyName, margin + 35, 15);
      
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.text(`NIT: ${companyNit}`, margin + 35, 22);
      doc.text(`Tel: ${companyPhone}`, margin + 35, 28);
      
      // Título ESTADO DE CUENTA - derecha del header
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text('ESTADO DE CUENTA', pageWidth - margin, 20, { align: 'right' });
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      const fechaDoc = formatDate(registro.fecha_generacion);
      doc.text(`Fecha: ${fechaDoc}`, pageWidth - margin, 28, { align: 'right' });
      
      // INFORMACIÓN DEL CLIENTE - Caja con borde
      const clientBoxY = 52;
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.3);
      doc.roundedRect(margin, clientBoxY, pageWidth - (margin * 2), 28, 2, 2);
      
      // Fondo gris claro para la caja del cliente
      doc.setFillColor(248, 249, 250);
      doc.roundedRect(margin, clientBoxY, pageWidth - (margin * 2), 28, 2, 2, 'FD');
      
      const clientName = registro.cliente_nombre;
      const clientNit = registro.cliente_nit || '';
      
      const dateRange = registro.fecha_inicio && registro.fecha_fin 
        ? `${formatDate(registro.fecha_inicio)} - ${formatDate(registro.fecha_fin)}`
        : formatDate(registro.fecha_generacion);
      
      // Contenido de la caja del cliente
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(60, 60, 60);
      doc.text('CLIENTE:', margin + 4, clientBoxY + 8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(0, 0, 0);
      doc.text(clientName, margin + 26, clientBoxY + 8);
      
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(60, 60, 60);
      doc.text('NIT:', margin + 4, clientBoxY + 15);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(0, 0, 0);
      doc.text(clientNit || 'N/A', margin + 26, clientBoxY + 15);
      
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(60, 60, 60);
      doc.text('PERÍODO:', margin + 4, clientBoxY + 22);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(0, 0, 0);
      doc.text(dateRange, margin + 26, clientBoxY + 22);

      const tableData: any[] = [];
      let itemNumber = 1;

      ordenes.forEach((order: any) => {
        if (order.items && Array.isArray(order.items)) {
          order.items.forEach((item: any) => {
            const qty = item.quantity || 0;
            const unitPrice = item.unit_price || 0;
            const totalPrice = qty * unitPrice;
            
            tableData.push([
              itemNumber,
              formatDate(order.order_date),
              order.order_number,
              qty.toLocaleString('es-CO'),
              item.description || '',
              unitPrice.toLocaleString('es-CO'),
              totalPrice.toLocaleString('es-CO')
            ]);
            
            itemNumber++;
          });
        }
      });

      autoTable(doc, {
        startY: 87,
        head: [['#', 'FECHA', 'ORDEN', 'CANT.', 'DESCRIPCIÓN', 'VALOR UNIT.', 'TOTAL']],
        body: tableData,
        margin: { left: margin, right: margin, top: 10, bottom: 20 },
        headStyles: {
          fillColor: [25, 55, 109],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          fontSize: 9,
          cellPadding: 4,
          lineWidth: 0.1,
          lineColor: [255, 255, 255]
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 12, fontStyle: 'bold', fontSize: 8 },
          1: { halign: 'center', cellWidth: 22, fontStyle: 'normal', fontSize: 8 },
          2: { halign: 'left', cellWidth: 24, fontStyle: 'bold', fontSize: 8 },
          3: { halign: 'center', cellWidth: 16, fontStyle: 'bold', fontSize: 8 },
          4: { halign: 'left', cellWidth: 'auto', fontStyle: 'normal', fontSize: 8 },
          5: { halign: 'right', cellWidth: 30, fontStyle: 'normal', fontSize: 8 },
          6: { halign: 'right', cellWidth: 30, fontStyle: 'bold', fontSize: 9, textColor: [21, 128, 61] }
        },
        styles: {
          fontSize: 8,
          cellPadding: 3,
          overflow: 'linebreak',
          cellWidth: 'wrap',
          lineColor: [220, 220, 220],
          lineWidth: 0.2
        },
        alternateRowStyles: {
          fillColor: [249, 250, 251]
        },
        didDrawPage: (data) => {
          const pageCount = doc.getNumberOfPages();
          
          // Footer con línea superior
          const footerY = doc.internal.pageSize.height - 15;
          doc.setDrawColor(200, 200, 200);
          doc.setLineWidth(0.3);
          doc.line(margin, footerY, pageWidth - margin, footerY);
          
          doc.setFontSize(8);
          doc.setTextColor(120, 120, 120);
          doc.setFont('helvetica', 'normal');
          doc.text(`Página ${data.pageNumber} de ${pageCount}`, pageWidth / 2, doc.internal.pageSize.height - 10, { align: 'center' });
          
          doc.setFont('helvetica', 'italic');
          doc.text(companyName, margin, doc.internal.pageSize.height - 10);
        }
      });

      let currentY = (doc as any).lastAutoTable.finalY + 8;
      
      // Línea divisoria antes de totales
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.5);
      doc.line(pageWidth - margin - 80, currentY, pageWidth - margin, currentY);
      
      currentY += 6;
      
      // Usar valores guardados del registro
      const subtotalReimprimir = registro.subtotal;
      const ivaReimprimir = registro.iva || 0;
      const abonoReimprimir = registro.abono || 0;
      const totalReimprimir = registro.total;
      
      // Caja de totales con diseño profesional
      const totalsBoxX = pageWidth - margin - 80;
      const totalsBoxWidth = 80;
      
      // Fondo suave para la caja de totales
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(totalsBoxX, currentY, totalsBoxWidth, 
        (ivaReimprimir > 0 ? 3 : 2) + (abonoReimprimir > 0 ? 1 : 0) * 8 + 14, 2, 2, 'F');
      
      // Borde de la caja
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.3);
      doc.roundedRect(totalsBoxX, currentY, totalsBoxWidth, 
        (ivaReimprimir > 0 ? 3 : 2) + (abonoReimprimir > 0 ? 1 : 0) * 8 + 14, 2, 2);
      
      let yPos = currentY + 7;
      
      // SUBTOTAL
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(60, 60, 60);
      doc.text('SUBTOTAL', totalsBoxX + 4, yPos);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text(`$${subtotalReimprimir.toLocaleString('es-CO')}`, totalsBoxX + totalsBoxWidth - 4, yPos, { align: 'right' });
      
      yPos += 8;
      
      // IVA si tiene valor
      if (ivaReimprimir > 0) {
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(109, 40, 217);
        doc.text('IVA (19%)', totalsBoxX + 4, yPos);
        doc.setFont('helvetica', 'bold');
        doc.text(`$${ivaReimprimir.toLocaleString('es-CO')}`, totalsBoxX + totalsBoxWidth - 4, yPos, { align: 'right' });
        yPos += 8;
      }
      
      // ABONO si tiene valor
      if (abonoReimprimir > 0) {
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(220, 38, 38);
        doc.text(`ABONO (${formatDate(registro.fecha_abono)})`, totalsBoxX + 4, yPos);
        doc.setFont('helvetica', 'bold');
        doc.text(`-$${abonoReimprimir.toLocaleString('es-CO')}`, totalsBoxX + totalsBoxWidth - 4, yPos, { align: 'right' });
        yPos += 8;
      }
      
      // Línea divisoria antes del total
      doc.setDrawColor(25, 55, 109);
      doc.setLineWidth(0.5);
      doc.line(totalsBoxX + 4, yPos - 2, totalsBoxX + totalsBoxWidth - 4, yPos - 2);
      
      yPos += 6;
      
      // TOTAL - Destacado
      doc.setFillColor(25, 55, 109);
      doc.roundedRect(totalsBoxX + 2, yPos - 5, totalsBoxWidth - 4, 12, 2, 2, 'F');
      
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(255, 255, 255);
      doc.text('TOTAL', totalsBoxX + 6, yPos + 2);
      doc.setFontSize(13);
      doc.setFont('helvetica', 'bold');
      doc.text(`$${totalReimprimir.toLocaleString('es-CO')}`, totalsBoxX + totalsBoxWidth - 6, yPos + 2, { align: 'right' });

      let filename = 'estado_cuenta_';
      if (registro.cliente_nombre) {
        filename += registro.cliente_nombre.replace(/\s+/g, '_') + '_';
      }
      if (registro.fecha_inicio && registro.fecha_fin) {
        filename += `${registro.fecha_inicio}_${registro.fecha_fin}`;
      } else {
        filename += formatDate(registro.fecha_generacion).replace(/\//g, '-');
      }
      filename += '_REIMPRESION.pdf';

      doc.save(filename);
      
    } catch (error) {
      console.error('Error reimprimiendo PDF:', error);
      alert('Error al generar el PDF. Por favor, intenta de nuevo.');
    }
  };

  // No need for client-side pagination anymore - using server-side
  const paginatedHistorial = historial;

  const totalPages = useMemo(() => {
    return Math.ceil(totalHistorialCount / itemsPerPage);
  }, [totalHistorialCount, itemsPerPage]);

  return (
    <div className="space-y-4">
      {/* Reimprimir PDF Confirmation Modal */}
      {showReimprimirModal && registroToReimprimir && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-start justify-center z-50 p-4 backdrop-blur-sm pt-8">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden animate-in">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-600 via-cyan-500 to-blue-600 px-6 py-6">
              <div className="flex items-center space-x-4">
                <div className="bg-white/20 p-3 rounded-xl backdrop-blur-sm">
                  <Printer className="w-8 h-8 text-white" />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-white">Reimprimir Estado de Cuenta</h3>
                  <p className="text-blue-100 text-sm font-medium mt-1">Generar copia del PDF original</p>
                </div>
              </div>
            </div>

            {/* Contenido */}
            <div className="p-6">
              <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4 mb-4">
                <p className="text-blue-900 font-semibold mb-3">
                  Se generará una copia exacta del estado de cuenta:
                </p>
                <div className="bg-white rounded-lg p-4 border border-blue-300 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Cliente:</span>
                    <span className="font-bold text-gray-900">{registroToReimprimir.cliente_nombre}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Fecha original:</span>
                    <span className="font-bold text-gray-900">{formatDate(registroToReimprimir.fecha_generacion)}</span>
                  </div>
                  {registroToReimprimir.fecha_inicio && registroToReimprimir.fecha_fin && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Período:</span>
                      <span className="font-bold text-gray-900">
                        {formatDate(registroToReimprimir.fecha_inicio)} - {formatDate(registroToReimprimir.fecha_fin)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Total:</span>
                    <span className="font-bold text-green-700 text-base">{formatCurrency(registroToReimprimir.total)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Órdenes incluidas:</span>
                    <span className="font-bold text-blue-700">{registroToReimprimir.total_ordenes}</span>
                  </div>
                </div>
              </div>

              <div className="bg-green-50 border-2 border-green-300 rounded-xl p-4">
                <div className="flex items-start space-x-3">
                  <div className="bg-green-600 p-1.5 rounded-lg flex-shrink-0">
                    <CheckCircle className="w-4 h-4 text-white" />
                  </div>
                  <div className="text-sm text-green-900">
                    <p className="font-bold mb-1">El PDF incluirá:</p>
                    <ul className="list-disc list-inside space-y-0.5 text-xs">
                      <li>Todas las órdenes e ítems del registro</li>
                      <li>Subtotal, IVA y Abono (si aplica)</li>
                      <li>Formato idéntico al original</li>
                      <li>Nombre de archivo con "_REIMPRESION"</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer con botones */}
            <div className="bg-gray-50 px-6 py-4 flex justify-end space-x-3 border-t border-gray-200">
              <button
                onClick={() => {
                  setShowReimprimirModal(false);
                  setRegistroToReimprimir(null);
                }}
                className="px-6 py-3 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition-all font-bold shadow-md hover:shadow-lg"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  if (registroToReimprimir) {
                    handleReimprimirPDF(registroToReimprimir);
                    setShowReimprimirModal(false);
                    setRegistroToReimprimir(null);
                  }
                }}
                className="px-6 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 text-white rounded-lg hover:from-blue-700 hover:to-cyan-700 transition-all font-bold shadow-lg hover:shadow-xl transform hover:scale-105 flex items-center space-x-2"
              >
                <Printer className="w-5 h-5" />
                <span>Generar PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && registroToDelete && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-start justify-center z-50 p-4 backdrop-blur-sm pt-8">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden animate-in">
            {/* Header */}
            <div className="bg-gradient-to-r from-red-600 via-red-500 to-red-600 px-6 py-6">
              <div className="flex items-center space-x-4">
                <div className="bg-white/20 p-3 rounded-xl backdrop-blur-sm">
                  <Trash2 className="w-8 h-8 text-white" />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-white">Confirmar Eliminación</h3>
                  <p className="text-red-100 text-sm font-medium mt-1">Esta acción no se puede deshacer</p>
                </div>
              </div>
            </div>

            {/* Contenido */}
            <div className="p-6">
              <div className="bg-gray-50 border-2 border-gray-200 rounded-xl p-4 mb-4">
                <p className="text-gray-900 font-semibold mb-3">
                  ¿Está seguro de eliminar este estado de cuenta del historial?
                </p>
                <div className="bg-white rounded-lg p-4 border border-gray-300 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Cliente:</span>
                    <span className="font-bold text-gray-900">{registroToDelete.cliente_nombre}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Fecha:</span>
                    <span className="font-bold text-gray-900">{formatDate(registroToDelete.fecha_generacion)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Total:</span>
                    <span className="font-bold text-green-700">{formatCurrency(registroToDelete.total)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Órdenes incluidas:</span>
                    <span className="font-bold text-blue-700">{registroToDelete.total_ordenes}</span>
                  </div>
                </div>
              </div>

              <div className="bg-blue-50 border-2 border-blue-300 rounded-xl p-4">
                <div className="flex items-start space-x-3">
                  <div className="bg-blue-600 p-1.5 rounded-lg flex-shrink-0">
                    <AlertTriangle className="w-4 h-4 text-white" />
                  </div>
                  <div className="text-sm text-blue-900">
                    <p className="font-bold mb-1">Importante:</p>
                    <p>Al eliminar este registro del historial, las órdenes quedarán disponibles para generar un nuevo estado de cuenta. Las órdenes originales NO se eliminan.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer con botones */}
            <div className="bg-gray-50 px-6 py-4 flex justify-end space-x-3 border-t border-gray-200">
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setRegistroToDelete(null);
                }}
                className="px-6 py-3 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition-all font-bold shadow-md hover:shadow-lg"
              >
                Cancelar
              </button>
              <button
                onClick={handleDelete}
                className="px-6 py-3 bg-gradient-to-r from-red-600 to-red-700 text-white rounded-lg hover:from-red-700 hover:to-red-800 transition-all font-bold shadow-lg hover:shadow-xl transform hover:scale-105"
              >
                Sí, Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Abono Modal */}
      {showAbonoModal && registroToAbono && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-start justify-center z-50 p-4 backdrop-blur-sm pt-8">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden animate-in">
            {/* Header */}
            <div className="bg-gradient-to-r from-purple-600 via-purple-500 to-purple-600 px-6 py-6">
              <div className="flex items-center space-x-4">
                <div className="bg-white/20 p-3 rounded-xl backdrop-blur-sm">
                  <DollarSign className="w-8 h-8 text-white" />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-white">Aplicar Abono</h3>
                  <p className="text-purple-100 text-sm font-medium mt-1">Registrar pago parcial al estado de cuenta</p>
                </div>
              </div>
            </div>

            {/* Contenido */}
            <div className="p-6">
              <div className="bg-purple-50 border-2 border-purple-200 rounded-xl p-4 mb-4">
                <p className="text-purple-900 font-semibold mb-3">
                  Registro del estado de cuenta:
                </p>
                <div className="bg-white rounded-lg p-4 border border-purple-300 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Cliente:</span>
                    <span className="font-bold text-gray-900">{registroToAbono.cliente_nombre}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Fecha generación:</span>
                    <span className="font-bold text-gray-900">{formatDate(registroToAbono.fecha_generacion)}</span>
                  </div>
                  {registroToAbono.fecha_inicio && registroToAbono.fecha_fin && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Período:</span>
                      <span className="font-bold text-gray-900">
                        {formatDate(registroToAbono.fecha_inicio)} - {formatDate(registroToAbono.fecha_fin)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm pt-2 border-t border-purple-200">
                    <span className="text-gray-600">Total actual:</span>
                    <span className="font-bold text-green-700 text-base">{formatCurrency(registroToAbono.total)}</span>
                  </div>
                  {registroToAbono.abono > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Abono existente:</span>
                      <span className="font-bold text-purple-700">{formatCurrency(registroToAbono.abono)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Formulario de abono */}
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Monto del Abono *</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500 font-bold">$</span>
                    <input
                      type="number"
                      value={abonoMonto}
                      onChange={(e) => setAbonoMonto(e.target.value)}
                      placeholder="0"
                      min="0"
                      step="0.01"
                      className="w-full pl-8 pr-4 py-3 border-2 border-purple-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 font-semibold text-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Fecha del Abono *</label>
                  <input
                    type="date"
                    value={abonoFecha}
                    onChange={(e) => setAbonoFecha(e.target.value)}
                    className="w-full px-4 py-3 border-2 border-purple-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 font-semibold"
                  />
                </div>
              </div>

              <div className="bg-blue-50 border-2 border-blue-300 rounded-xl p-4 mt-4">
                <div className="flex items-start space-x-3">
                  <div className="bg-blue-600 p-1.5 rounded-lg flex-shrink-0">
                    <AlertTriangle className="w-4 h-4 text-white" />
                  </div>
                  <div className="text-sm text-blue-900">
                    <p className="font-bold mb-1">Información:</p>
                    <p>El abono se restará del total del estado de cuenta. El nuevo total se reflejará en futuras reimpresiones del PDF.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer con botones */}
            <div className="bg-gray-50 px-6 py-4 flex justify-end space-x-3 border-t border-gray-200">
              <button
                onClick={() => {
                  setShowAbonoModal(false);
                  setRegistroToAbono(null);
                  setAbonoMonto('');
                  setAbonoFecha(new Date().toISOString().split('T')[0]);
                }}
                className="px-6 py-3 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition-all font-bold shadow-md hover:shadow-lg"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveAbono}
                className="px-6 py-3 bg-gradient-to-r from-purple-600 to-purple-700 text-white rounded-lg hover:from-purple-700 hover:to-purple-800 transition-all font-bold shadow-lg hover:shadow-xl transform hover:scale-105 flex items-center space-x-2"
              >
                <DollarSign className="w-5 h-5" />
                <span>Aplicar Abono</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow-md p-4">
        <h3 className="text-lg font-bold text-gray-900 mb-4">Historial de Estados de Cuenta</h3>
        <p className="text-sm text-gray-600 mb-4">
          {clienteFilter || mesFilter || anioFilter 
            ? 'Mostrando resultados filtrados con paginación.'
            : 'Mostrando los últimos 5 estados de cuenta generados. Usa los filtros para buscar más registros.'}
        </p>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Cliente</label>
            <select
              value={clienteFilter}
              onChange={(e) => {
                setClienteFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Todos los clientes</option>
              {clients.map(c => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Mes</label>
            <select
              value={mesFilter}
              onChange={(e) => {
                setMesFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-2 py-2 text-sm font-bold text-gray-900 bg-white border-2 border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Todos</option>
              <option value="1">Enero</option>
              <option value="2">Febrero</option>
              <option value="3">Marzo</option>
              <option value="4">Abril</option>
              <option value="5">Mayo</option>
              <option value="6">Junio</option>
              <option value="7">Julio</option>
              <option value="8">Agosto</option>
              <option value="9">Septiembre</option>
              <option value="10">Octubre</option>
              <option value="11">Noviembre</option>
              <option value="12">Diciembre</option>
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Año</label>
            <input
              type="number"
              min="2020"
              max="2099"
              placeholder="Año"
              value={anioFilter}
              onChange={(e) => {
                setAnioFilter(e.target.value);
                setCurrentPage(1);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  loadHistorial();
                }
              }}
              className="w-full px-3 py-2 text-sm font-bold text-gray-900 bg-white border-2 border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-center"
            />
          </div>
        </div>
        
        {/* Botones de Buscar y Limpiar - Buscar izquierda, Limpiar derecha */}
        <div className="flex items-center justify-between mt-4">
          <button
            onClick={() => loadHistorial()}
            className="group relative overflow-hidden flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-blue-600 via-cyan-500 to-blue-600 text-white rounded-xl font-bold text-lg shadow-lg hover:shadow-xl transform hover:scale-105 transition-all duration-300"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/30 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700"></div>
            <Search className="w-5 h-5 relative z-10" />
            <span className="relative z-10">BUSCAR</span>
          </button>
          
          <button
            onClick={() => {
              setClienteFilter('');
              setMesFilter('');
              setAnioFilter(String(new Date().getFullYear()));
              setCurrentPage(1);
            }}
            className="group relative overflow-hidden flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-orange-500 via-red-500 to-orange-500 text-white rounded-xl font-bold text-lg shadow-lg hover:shadow-xl transform hover:scale-105 transition-all duration-300"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/30 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700"></div>
            <X className="w-5 h-5 relative z-10" />
            <span className="relative z-10">LIMPIAR FILTROS</span>
          </button>
        </div>
      </div>

      {/* Pagination Top */}
      {totalPages > 1 && historial.length > 0 && (
        <div className="bg-white rounded-lg shadow-md p-4">
          <div className="flex items-center justify-center space-x-2">
            <button
              onClick={() => setCurrentPage(1)}
              disabled={currentPage === 1}
              className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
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
                        ? 'bg-blue-600 text-white'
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
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setCurrentPage(totalPages)}
              disabled={currentPage === totalPages}
              className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {totalHistorialCount > 0 && (
        <div className="bg-white rounded-lg shadow-md p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-700">
              Mostrando <span className="font-semibold">{((currentPage - 1) * itemsPerPage) + 1}</span> - <span className="font-semibold">{Math.min(currentPage * itemsPerPage, totalHistorialCount)}</span> de <span className="font-semibold">{totalHistorialCount}</span> registros
            </span>
            <select
              value={itemsPerPage}
              onChange={(e) => {
                const newLimit = Number(e.target.value);
                setItemsPerPage(newLimit);
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
            >
              <option value={10}>10 por página</option>
              <option value={25}>25 por página</option>
              <option value={50}>50 por página</option>
              <option value={100}>100 por página</option>
            </select>
          </div>
        </div>
      )}

      {isLoadingHistorial ? (
        <div className="bg-white rounded-lg shadow-md p-12 text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-4 border-blue-600 mb-4"></div>
          <p className="text-gray-600 font-semibold">Cargando registros...</p>
        </div>
      ) : historial.length > 0 ? (
        <div className="bg-white rounded-lg shadow-md overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-blue-600 text-white">
              <tr>
                <th className="px-4 py-3 text-center text-xs font-semibold w-12">Ver</th>
                <th className="px-4 py-3 text-left text-xs font-semibold">Fecha</th>
                <th className="px-4 py-3 text-left text-xs font-semibold">Cliente</th>
                <th className="px-4 py-3 text-center text-xs font-semibold">Período</th>
                <th className="px-4 py-3 text-center text-xs font-semibold">Órdenes</th>
                <th className="px-4 py-3 text-center text-xs font-semibold">Ítems</th>
                <th className="px-4 py-3 text-right text-xs font-semibold">Subtotal</th>
                <th className="px-4 py-3 text-right text-xs font-semibold">IVA</th>
                <th className="px-4 py-3 text-right text-xs font-semibold">Total</th>
                <th className="px-4 py-3 text-right text-xs font-semibold">Abono</th>
                <th className="px-4 py-3 text-right text-xs font-semibold">Saldo</th>
                <th className="px-4 py-3 text-center text-xs font-semibold w-32">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {paginatedHistorial.map((registro, idx) => (
                <>
                  <tr 
                    key={registro.id} 
                    className={`hover:bg-gray-50 cursor-pointer ${idx % 2 === 0 ? 'bg-white' : 'bg-blue-50/30'} ${expandedId === registro.id ? 'border-l-4 border-l-blue-600' : ''}`}
                  >
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => toggleExpand(registro.id)}
                        className={`p-2 rounded-lg transition-all ${expandedId === registro.id ? 'bg-blue-600 text-white' : 'hover:bg-gray-200 text-gray-600'}`}
                        title={expandedId === registro.id ? 'Ocultar detalle' : 'Ver detalle'}
                      >
                        {expandedId === registro.id ? <ChevronRight className="w-4 h-4 transform rotate-90" /> : <ChevronRight className="w-4 h-4" />}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      <div className="font-semibold text-gray-900">{(() => {
                        const parts = registro.fecha_generacion.split('-');
                        if (parts.length === 3) {
                          const [year, month, day] = parts;
                          const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
                          const monthName = months[parseInt(month) - 1];
                          return `${parseInt(day)} de ${monthName} de ${year}`;
                        }
                        return formatDate(registro.fecha_generacion);
                      })()}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-gray-900">{registro.cliente_nombre}</div>
                      <div className="text-xs text-gray-600">{registro.cliente_nit || 'Sin NIT'}</div>
                    </td>
                    <td className="px-4 py-3 text-center text-gray-700 text-xs">
                      {registro.fecha_inicio && registro.fecha_fin ? (
                        <div>
                          <div>{formatDate(registro.fecha_inicio)}</div>
                          <div>→</div>
                          <div>{formatDate(registro.fecha_fin)}</div>
                        </div>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-block px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-semibold">{registro.total_ordenes}</span>
                    </td>
                    <td className="px-4 py-3 text-center text-gray-700">{registro.total_items}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-semibold text-gray-900">{formatCurrency(registro.subtotal)}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-semibold text-purple-700">{formatCurrency(registro.iva || 0)}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-semibold text-gray-900">{formatCurrency(registro.subtotal + (registro.iva || 0))}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-semibold text-blue-700">{registro.abono ? formatCurrency(registro.abono) : '-'}</div>
                      {registro.fecha_abono && (
                        <div className="text-xs text-gray-500">{formatDate(registro.fecha_abono)}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-bold text-green-700 text-base">{formatCurrency(registro.total)}</div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex flex-col items-center justify-center space-y-1.5 w-full">
                        <button
                          onClick={() => {
                            setRegistroToAbono(registro);
                            setShowAbonoModal(true);
                          }}
                          className="group relative overflow-hidden flex items-center space-x-1 px-3 py-2 w-full bg-gradient-to-r from-purple-500 to-purple-600 text-white rounded-lg hover:from-purple-600 hover:to-purple-700 transition-all shadow-md hover:shadow-lg transform hover:scale-105"
                          title="Aplicar abono"
                        >
                          <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                          <DollarSign className="w-4 h-4 relative z-10" />
                          <span className="text-xs font-semibold relative z-10">ABONO</span>
                        </button>
                        <button
                          onClick={() => {
                            setRegistroToReimprimir(registro);
                            setShowReimprimirModal(true);
                          }}
                          className="group relative overflow-hidden flex items-center space-x-1 px-3 py-2 w-full bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-lg hover:from-blue-600 hover:to-blue-700 transition-all shadow-md hover:shadow-lg transform hover:scale-105"
                          title="Reimprimir PDF"
                        >
                          <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                          <Printer className="w-4 h-4 relative z-10" />
                          <span className="text-xs font-semibold relative z-10">PDF</span>
                        </button>
                        <button
                          onClick={() => {
                            setRegistroToDelete(registro);
                            setShowDeleteModal(true);
                          }}
                          className="group relative overflow-hidden flex items-center space-x-1 px-3 py-2 w-full bg-gradient-to-r from-red-500 to-red-600 text-white rounded-lg hover:from-red-600 hover:to-red-700 transition-all shadow-md hover:shadow-lg transform hover:scale-105"
                          title="Eliminar del historial"
                        >
                          <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                          <Trash2 className="w-4 h-4 relative z-10" />
                          <span className="text-xs font-semibold relative z-10">Borrar</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                  {expandedId === registro.id && (
                    <tr key={`${registro.id}-detail`}>
                      <td colSpan={8} className="px-4 py-4 bg-gradient-to-r from-blue-50 to-blue-100 border-t-2 border-blue-200">
                        {loadingOrders ? (
                          <div className="flex items-center justify-center py-8">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                            <span className="ml-3 text-gray-600">Cargando órdenes...</span>
                          </div>
                        ) : expandedOrders.length > 0 ? (
                          <div className="bg-white rounded-lg border-2 border-blue-300 overflow-hidden">
                            <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-4 py-3">
                              <h4 className="font-bold text-white flex items-center space-x-2">
                                <FileSpreadsheet className="w-5 h-5" />
                                <span>Detalle Completo de Órdenes e Ítems — Solo Lectura ({expandedOrders.length} órdenes)</span>
                              </h4>
                            </div>
                            <div className="overflow-x-auto">
                              <table className="w-full text-sm">
                                <thead className="bg-blue-100 border-b-2 border-blue-300">
                                  <tr>
                                    <th className="px-4 py-3 text-left font-bold text-blue-900 border-r border-blue-200">No. Orden</th>
                                    <th className="px-4 py-3 text-center font-bold text-blue-900 border-r border-blue-200">Fecha</th>
                                    <th className="px-4 py-3 text-center font-bold text-blue-900 border-r border-blue-200">Cant.</th>
                                    <th className="px-4 py-3 text-left font-bold text-blue-900 border-r border-blue-200">Descripción</th>
                                    <th className="px-4 py-3 text-right font-bold text-blue-900 border-r border-blue-200">Valor Unitario</th>
                                    <th className="px-4 py-3 text-right font-bold text-blue-900">Total</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200">
                                  {(() => {
                                    const startIdx = (currentOrdersPage - 1) * ordersPerPage;
                                    const endIdx = startIdx + ordersPerPage;
                                    const paginatedOrders = expandedOrders.slice(startIdx, endIdx);
                                    
                                    return paginatedOrders.map((order, orderIdx) => (
                                      order.items && order.items.map((item: OrderItem, itemIdx: number) => {
                                        const isFirstItemOfOrder = itemIdx === 0;
                                        const actualOrderIdx = startIdx + orderIdx;
                                        const rowBgClass = actualOrderIdx % 2 === 0 ? 'bg-white' : 'bg-blue-50/30';
                                        
                                        return (
                                          <tr key={`${order.id}-${itemIdx}`} className={`${rowBgClass} hover:bg-blue-50 transition-colors`}>
                                            <td className={`px-4 py-2.5 font-semibold text-gray-900 border-r border-gray-200 ${isFirstItemOfOrder ? 'border-l-4 border-l-blue-600' : 'border-l-4 border-l-transparent'}`}>
                                              {isFirstItemOfOrder ? order.order_number : ''}
                                            </td>
                                            <td className="px-4 py-2.5 text-center text-gray-700 border-r border-gray-200 whitespace-nowrap">
                                              {isFirstItemOfOrder ? formatDate(order.order_date) : ''}
                                            </td>
                                            <td className="px-4 py-2.5 text-center font-bold text-gray-900 border-r border-gray-200">
                                              {item.quantity || 0}
                                            </td>
                                            <td className="px-4 py-2.5 text-gray-700 border-r border-gray-200">
                                              {item.description || '-'}
                                            </td>
                                            <td className="px-4 py-2.5 text-right text-gray-900 border-r border-gray-200">
                                              {formatCurrency(item.unit_price || 0)}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-bold text-green-700">
                                              {formatCurrency((item.quantity || 0) * (item.unit_price || 0))}
                                            </td>
                                          </tr>
                                        );
                                      })
                                    ));
                                  })()}
                                </tbody>
                              </table>
                            </div>
                            {/* Orders Pagination */}
                            {expandedOrders.length > ordersPerPage && (
                              <div className="bg-blue-50 px-4 py-3 border-t-2 border-blue-300">
                                <div className="flex items-center justify-center space-x-2">
                                  <button
                                    onClick={() => setCurrentOrdersPage(1)}
                                    disabled={currentOrdersPage === 1}
                                    className="p-2 rounded-lg hover:bg-blue-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                    title="Primera página"
                                  >
                                    <ChevronsLeft className="w-4 h-4 text-blue-700" />
                                  </button>
                                  <button
                                    onClick={() => setCurrentOrdersPage(p => Math.max(1, p - 1))}
                                    disabled={currentOrdersPage === 1}
                                    className="p-2 rounded-lg hover:bg-blue-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                    title="Página anterior"
                                  >
                                    <ChevronLeft className="w-4 h-4 text-blue-700" />
                                  </button>
                                  
                                  <div className="flex items-center space-x-1">
                                    {(() => {
                                      const totalOrderPages = Math.ceil(expandedOrders.length / ordersPerPage);
                                      return Array.from({ length: Math.min(5, totalOrderPages) }, (_, i) => {
                                        let pageNum;
                                        if (totalOrderPages <= 5) {
                                          pageNum = i + 1;
                                        } else if (currentOrdersPage <= 3) {
                                          pageNum = i + 1;
                                        } else if (currentOrdersPage >= totalOrderPages - 2) {
                                          pageNum = totalOrderPages - 4 + i;
                                        } else {
                                          pageNum = currentOrdersPage - 2 + i;
                                        }
                                        
                                        return (
                                          <button
                                            key={pageNum}
                                            onClick={() => setCurrentOrdersPage(pageNum)}
                                            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                                              currentOrdersPage === pageNum
                                                ? 'bg-blue-600 text-white'
                                                : 'hover:bg-blue-100 text-blue-900'
                                            }`}
                                          >
                                            {pageNum}
                                          </button>
                                        );
                                      });
                                    })()}
                                  </div>
                                  
                                  <button
                                    onClick={() => {
                                      const totalOrderPages = Math.ceil(expandedOrders.length / ordersPerPage);
                                      setCurrentOrdersPage(p => Math.min(totalOrderPages, p + 1));
                                    }}
                                    disabled={currentOrdersPage >= Math.ceil(expandedOrders.length / ordersPerPage)}
                                    className="p-2 rounded-lg hover:bg-blue-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                    title="Página siguiente"
                                  >
                                    <ChevronRight className="w-4 h-4 text-blue-700" />
                                  </button>
                                  <button
                                    onClick={() => {
                                      const totalOrderPages = Math.ceil(expandedOrders.length / ordersPerPage);
                                      setCurrentOrdersPage(totalOrderPages);
                                    }}
                                    disabled={currentOrdersPage >= Math.ceil(expandedOrders.length / ordersPerPage)}
                                    className="p-2 rounded-lg hover:bg-blue-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                    title="Última página"
                                  >
                                    <ChevronsRight className="w-4 h-4 text-blue-700" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-center py-4 text-gray-500">
                            No se encontraron órdenes asociadas
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow-md p-12 text-center">
          <Clock className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-gray-900 mb-2">No hay estados de cuenta generados</h3>
          <p className="text-gray-600">Los estados de cuenta que generes se guardarán automáticamente aquí</p>
        </div>
      )}

      {/* Pagination Bottom */}
      {totalPages > 1 && historial.length > 0 && (
        <div className="bg-white rounded-lg shadow-md p-4">
          <div className="flex items-center justify-start space-x-2">
            <button
              onClick={() => setCurrentPage(1)}
              disabled={currentPage === 1}
              className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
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
                        ? 'bg-blue-600 text-white'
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
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setCurrentPage(totalPages)}
              disabled={currentPage === totalPages}
              className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Separate component for Reporte Financiero Metrics
function ReporteFinancieroMetrics({ 
  formatCurrency,
  getColombiaDate,
  formatDateForFilter
}: { 
  formatCurrency: (amount: number) => string;
  getColombiaDate: () => Date;
  formatDateForFilter: (date: Date) => string;
}) {
  // Estados independientes para cada métrica
  const [hoyMetrics, setHoyMetrics] = useState({ subtotal: 0, iva: 0, total: 0, ordenes: 0 });
  const [diaAnteriorMetrics, setDiaAnteriorMetrics] = useState({ subtotal: 0, iva: 0, total: 0, ordenes: 0 });
  const [semanaMetrics, setSemanaMetrics] = useState({ subtotal: 0, iva: 0, total: 0, ordenes: 0 });
  const [mesMetrics, setMesMetrics] = useState({ subtotal: 0, iva: 0, total: 0, ordenes: 0 });
  const [anioMetrics, setAnioMetrics] = useState({ subtotal: 0, iva: 0, total: 0, ordenes: 0 });
  
  // Estados de carga independientes
  const [loadingHoy, setLoadingHoy] = useState(false);
  const [loadingDiaAnterior, setLoadingDiaAnterior] = useState(false);
  const [loadingSemana, setLoadingSemana] = useState(false);
  const [loadingMes, setLoadingMes] = useState(false);
  const [loadingAnio, setLoadingAnio] = useState(false);
  
  // Estados para "Este Mes" personalizado - inicializados con fecha actual
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth().toString());
  const [selectedYearForMonth, setSelectedYearForMonth] = useState(() => new Date().getFullYear().toString());
  
  // Estado para "Este Año" personalizado - inicializado con año actual
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear().toString());
  
  const months = [
    { value: '0', label: 'Enero' },
    { value: '1', label: 'Febrero' },
    { value: '2', label: 'Marzo' },
    { value: '3', label: 'Abril' },
    { value: '4', label: 'Mayo' },
    { value: '5', label: 'Junio' },
    { value: '6', label: 'Julio' },
    { value: '7', label: 'Agosto' },
    { value: '8', label: 'Septiembre' },
    { value: '9', label: 'Octubre' },
    { value: '10', label: 'Noviembre' },
    { value: '11', label: 'Diciembre' }
  ];
  
  // Función para cargar órdenes y calcular métricas
  const loadAndCalculateMetrics = async (startDate: string, endDate: string, setMetrics: (m: any) => void, setLoading: (l: boolean) => void) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/orders?start_date=${startDate}&end_date=${endDate}&limit=999999`);
      if (!response.ok) throw new Error('Error loading orders');
      
      const orders: Order[] = await response.json();
      
      let subtotal = 0;
      orders.forEach(order => {
        order.items?.forEach(item => {
          const unitPrice = item.unit_price || 0;
          const quantity = item.quantity || 0;
          subtotal += unitPrice * quantity;
        });
      });
      
      const iva = Math.ceil(subtotal * 0.19);
      const total = subtotal + iva;
      
      setMetrics({
        subtotal,
        iva,
        total,
        ordenes: orders.length
      });
    } catch (error) {
      console.error('Error:', error);
      alert('Error al cargar las órdenes');
    } finally {
      setLoading(false);
    }
  };
  
  return (
    <div className="space-y-6">
      {/* Header profesional para el reporte - Mejorado */}
      <div className="relative overflow-hidden bg-gradient-to-br from-blue-600 via-cyan-600 to-sky-700 rounded-2xl shadow-2xl">
        <div className="absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-black/10"></div>
        <div className="absolute -top-24 -right-24 w-64 h-64 bg-white/5 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-16 -left-16 w-48 h-48 bg-cyan-400/10 rounded-full blur-2xl"></div>
        <div className="relative p-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-3xl font-black mb-2 flex items-center space-x-3 text-white drop-shadow-lg">
                <div className="bg-white/20 p-3 rounded-xl backdrop-blur-sm">
                  <TrendingUp className="w-8 h-8" />
                </div>
                <span>Resumen Financiero</span>
              </h2>
              <p className="text-blue-100 text-base font-medium ml-16">
                Consulta métricas en tiempo real de tus períodos de interés
              </p>
            </div>
            <div className="hidden lg:flex items-center space-x-2 bg-white/10 backdrop-blur-md px-4 py-2 rounded-full border border-white/20">
              <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
              <span className="text-sm font-semibold text-white">Sistema Activo</span>
            </div>
          </div>
        </div>
      </div>
      
      {/* Grid de métricas - Mejorado con diseño moderno - En dos filas */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Hoy - Diseño Premium */}
        <div className="group relative bg-gradient-to-br from-white to-green-50 rounded-2xl shadow-xl border border-green-100 overflow-hidden hover:shadow-2xl hover:scale-[1.02] transition-all duration-300">
          <div className="absolute inset-0 bg-gradient-to-br from-green-500/5 to-emerald-500/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
          <div className="absolute -top-12 -right-12 w-32 h-32 bg-green-400/10 rounded-full blur-2xl"></div>
          
          <div className="relative bg-gradient-to-br from-green-500 via-emerald-600 to-teal-600 px-5 py-4">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center space-x-2">
                <div className="bg-white/20 p-2 rounded-lg backdrop-blur-sm">
                  <Calendar className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-base font-black text-white tracking-wide">HOY</h3>
              </div>
              <div className="flex items-center space-x-1 bg-white/15 backdrop-blur-sm px-2 py-1 rounded-full">
                <div className="w-1.5 h-1.5 bg-white rounded-full animate-pulse"></div>
                <span className="text-[10px] text-white font-bold">{new Date().toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })}</span>
              </div>
            </div>
            <button
              onClick={async () => {
                const colombiaToday = getColombiaDate();
                const todayStr = formatDateForFilter(colombiaToday);
                await loadAndCalculateMetrics(todayStr, todayStr, setHoyMetrics, setLoadingHoy);
              }}
              disabled={loadingHoy}
              className="w-full mt-2 text-xs bg-white/20 backdrop-blur-md text-white px-4 py-2 rounded-lg font-bold hover:bg-white/30 transition-all disabled:opacity-50 shadow-lg hover:shadow-xl"
            >
              {loadingHoy ? (
                <div className="flex items-center justify-center space-x-2">
                  <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent"></div>
                  <span>Cargando...</span>
                </div>
              ) : (
                '⚡ Consultar'
              )}
            </button>
          </div>
          
          <div className="relative p-5 bg-white">
            <div className="text-center mb-4 pb-3 border-b-2 border-green-100">
              <div className="inline-flex items-center space-x-2 bg-green-50 px-3 py-1.5 rounded-full">
                <ShoppingCart className="w-3.5 h-3.5 text-green-600" />
                <span className="text-xs font-bold text-green-700">
                  {hoyMetrics.ordenes} {hoyMetrics.ordenes === 1 ? 'orden' : 'órdenes'}
                </span>
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between items-center py-2 px-3 rounded-lg hover:bg-gray-50 transition-colors">
                <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Subtotal</span>
                <span className="text-base font-bold text-gray-900">{formatCurrency(hoyMetrics.subtotal)}</span>
              </div>
              <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-purple-50 border border-purple-100">
                <span className="text-xs font-semibold text-purple-700 uppercase tracking-wide">IVA 19%</span>
                <span className="text-base font-bold text-purple-800">{formatCurrency(hoyMetrics.iva)}</span>
              </div>
              <div className="flex justify-between items-center pt-3 px-3 mt-2 border-t-2 border-green-200 bg-gradient-to-r from-green-50 to-emerald-50 rounded-lg py-3">
                <span className="text-sm font-black text-green-900 uppercase tracking-wide">Total</span>
                <span className="text-3xl font-black text-green-700 drop-shadow-sm">{formatCurrency(hoyMetrics.total)}</span>
              </div>
            </div>
          </div>
        </div>
        
        {/* Día Anterior - Diseño Premium */}
        <div className="group relative bg-gradient-to-br from-white to-slate-50 rounded-2xl shadow-xl border border-slate-100 overflow-hidden hover:shadow-2xl hover:scale-[1.02] transition-all duration-300">
          <div className="absolute inset-0 bg-gradient-to-br from-slate-500/5 to-gray-500/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
          <div className="absolute -top-12 -right-12 w-32 h-32 bg-slate-400/10 rounded-full blur-2xl"></div>
          
          <div className="relative bg-gradient-to-br from-slate-500 via-gray-600 to-zinc-600 px-5 py-4">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center space-x-2">
                <div className="bg-white/20 p-2 rounded-lg backdrop-blur-sm">
                  <Calendar className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-base font-black text-white tracking-wide">DÍA ANTERIOR</h3>
              </div>
              <div className="flex items-center space-x-1 bg-white/15 backdrop-blur-sm px-2 py-1 rounded-full">
                <div className="w-1.5 h-1.5 bg-white rounded-full animate-pulse"></div>
                <span className="text-[10px] text-white font-bold">
                  {(() => {
                    const yesterday = new Date(getColombiaDate());
                    yesterday.setDate(yesterday.getDate() - 1);
                    return yesterday.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
                  })()}
                </span>
              </div>
            </div>
            <button
              onClick={async () => {
                const colombiaToday = getColombiaDate();
                const yesterday = new Date(colombiaToday);
                yesterday.setDate(yesterday.getDate() - 1);
                const yesterdayStr = formatDateForFilter(yesterday);
                await loadAndCalculateMetrics(yesterdayStr, yesterdayStr, setDiaAnteriorMetrics, setLoadingDiaAnterior);
              }}
              disabled={loadingDiaAnterior}
              className="w-full mt-2 text-xs bg-white/20 backdrop-blur-md text-white px-4 py-2 rounded-lg font-bold hover:bg-white/30 transition-all disabled:opacity-50 shadow-lg hover:shadow-xl"
            >
              {loadingDiaAnterior ? (
                <div className="flex items-center justify-center space-x-2">
                  <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent"></div>
                  <span>Cargando...</span>
                </div>
              ) : (
                '⚡ Consultar'
              )}
            </button>
          </div>
          
          <div className="relative p-5 bg-white">
            <div className="text-center mb-4 pb-3 border-b-2 border-slate-100">
              <div className="inline-flex items-center space-x-2 bg-slate-50 px-3 py-1.5 rounded-full">
                <ShoppingCart className="w-3.5 h-3.5 text-slate-600" />
                <span className="text-xs font-bold text-slate-700">
                  {diaAnteriorMetrics.ordenes} {diaAnteriorMetrics.ordenes === 1 ? 'orden' : 'órdenes'}
                </span>
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between items-center py-2 px-3 rounded-lg hover:bg-gray-50 transition-colors">
                <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Subtotal</span>
                <span className="text-base font-bold text-gray-900">{formatCurrency(diaAnteriorMetrics.subtotal)}</span>
              </div>
              <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-purple-50 border border-purple-100">
                <span className="text-xs font-semibold text-purple-700 uppercase tracking-wide">IVA 19%</span>
                <span className="text-base font-bold text-purple-800">{formatCurrency(diaAnteriorMetrics.iva)}</span>
              </div>
              <div className="flex justify-between items-center pt-3 px-3 mt-2 border-t-2 border-slate-200 bg-gradient-to-r from-slate-50 to-gray-50 rounded-lg py-3">
                <span className="text-sm font-black text-slate-900 uppercase tracking-wide">Total</span>
                <span className="text-3xl font-black text-slate-700 drop-shadow-sm">{formatCurrency(diaAnteriorMetrics.total)}</span>
              </div>
            </div>
          </div>
        </div>
        
        {/* Esta Semana - Diseño Premium */}
        <div className="group relative bg-gradient-to-br from-white to-blue-50 rounded-2xl shadow-xl border border-blue-100 overflow-hidden hover:shadow-2xl hover:scale-[1.02] transition-all duration-300">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-cyan-500/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
          <div className="absolute -top-12 -right-12 w-32 h-32 bg-blue-400/10 rounded-full blur-2xl"></div>
          
          <div className="relative bg-gradient-to-br from-blue-500 via-cyan-600 to-sky-600 px-5 py-4">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center space-x-2">
                <div className="bg-white/20 p-2 rounded-lg backdrop-blur-sm">
                  <CalendarRange className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-base font-black text-white tracking-wide">ESTA SEMANA</h3>
              </div>
              <div className="flex items-center space-x-1 bg-white/15 backdrop-blur-sm px-2 py-1 rounded-full">
                <div className="w-1.5 h-1.5 bg-white rounded-full animate-pulse"></div>
                <span className="text-[10px] text-white font-bold">7 días</span>
              </div>
            </div>
            <button
              onClick={async () => {
                const colombiaToday = getColombiaDate();
                const day = colombiaToday.getDay();
                const diff = day === 0 ? -6 : 1 - day;
                const weekStart = new Date(colombiaToday);
                weekStart.setDate(colombiaToday.getDate() + diff);
                const weekStartStr = formatDateForFilter(weekStart);
                
                const weekEnd = new Date(weekStart);
                weekEnd.setDate(weekStart.getDate() + 6);
                const weekEndStr = formatDateForFilter(weekEnd);
                
                await loadAndCalculateMetrics(weekStartStr, weekEndStr, setSemanaMetrics, setLoadingSemana);
              }}
              disabled={loadingSemana}
              className="w-full mt-2 text-xs bg-white/20 backdrop-blur-md text-white px-4 py-2 rounded-lg font-bold hover:bg-white/30 transition-all disabled:opacity-50 shadow-lg hover:shadow-xl"
            >
              {loadingSemana ? (
                <div className="flex items-center justify-center space-x-2">
                  <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent"></div>
                  <span>Cargando...</span>
                </div>
              ) : (
                '⚡ Consultar'
              )}
            </button>
          </div>
          
          <div className="relative p-5 bg-white">
            <div className="text-center mb-4 pb-3 border-b-2 border-blue-100">
              <div className="inline-flex items-center space-x-2 bg-blue-50 px-3 py-1.5 rounded-full">
                <ShoppingCart className="w-3.5 h-3.5 text-blue-600" />
                <span className="text-xs font-bold text-blue-700">
                  {semanaMetrics.ordenes} {semanaMetrics.ordenes === 1 ? 'orden' : 'órdenes'}
                </span>
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between items-center py-2 px-3 rounded-lg hover:bg-gray-50 transition-colors">
                <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Subtotal</span>
                <span className="text-base font-bold text-gray-900">{formatCurrency(semanaMetrics.subtotal)}</span>
              </div>
              <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-purple-50 border border-purple-100">
                <span className="text-xs font-semibold text-purple-700 uppercase tracking-wide">IVA 19%</span>
                <span className="text-base font-bold text-purple-800">{formatCurrency(semanaMetrics.iva)}</span>
              </div>
              <div className="flex justify-between items-center pt-3 px-3 mt-2 border-t-2 border-blue-200 bg-gradient-to-r from-blue-50 to-cyan-50 rounded-lg py-3">
                <span className="text-sm font-black text-blue-900 uppercase tracking-wide">Total</span>
                <span className="text-3xl font-black text-blue-700 drop-shadow-sm">{formatCurrency(semanaMetrics.total)}</span>
              </div>
            </div>
          </div>
        </div>
        
        {/* Este Mes - Diseño Premium con Selectores */}
        <div className="group relative bg-gradient-to-br from-white to-orange-50 rounded-2xl shadow-xl border border-orange-100 overflow-hidden hover:shadow-2xl hover:scale-[1.02] transition-all duration-300">
          <div className="absolute inset-0 bg-gradient-to-br from-orange-500/5 to-amber-500/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
          <div className="absolute -top-12 -right-12 w-32 h-32 bg-orange-400/10 rounded-full blur-2xl"></div>
          
          <div className="relative bg-gradient-to-br from-orange-500 via-amber-600 to-yellow-600 px-5 py-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <div className="bg-white/20 p-2 rounded-lg backdrop-blur-sm">
                  <FileSpreadsheet className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-base font-black text-white tracking-wide">BUSCAR MES</h3>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 mb-3">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-2 rounded-lg text-xs font-bold text-gray-900 bg-white border-0 focus:ring-2 focus:ring-white shadow-md hover:shadow-lg transition-all"
              >
                {months.map(m => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
              <input
                type="number"
                value={selectedYearForMonth}
                onChange={(e) => setSelectedYearForMonth(e.target.value)}
                min="2020"
                max="2099"
                className="px-3 py-2 rounded-lg text-xs font-bold text-gray-900 bg-white border-0 focus:ring-2 focus:ring-white text-center shadow-md hover:shadow-lg transition-all"
              />
            </div>
            <button
              onClick={async () => {
                if (!selectedMonth || !selectedYearForMonth) {
                  alert('Selecciona mes y año');
                  return;
                }
                const year = parseInt(selectedYearForMonth);
                const month = parseInt(selectedMonth);
                const monthStart = new Date(year, month, 1);
                const monthStartStr = formatDateForFilter(monthStart);
                
                const monthEnd = new Date(year, month + 1, 0);
                const monthEndStr = formatDateForFilter(monthEnd);
                
                await loadAndCalculateMetrics(monthStartStr, monthEndStr, setMesMetrics, setLoadingMes);
              }}
              disabled={!selectedMonth || !selectedYearForMonth || loadingMes}
              className="w-full text-xs bg-white/20 backdrop-blur-md text-white px-4 py-2 rounded-lg font-bold hover:bg-white/30 transition-all disabled:opacity-50 shadow-lg hover:shadow-xl"
            >
              {loadingMes ? (
                <div className="flex items-center justify-center space-x-2">
                  <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent"></div>
                  <span>Cargando...</span>
                </div>
              ) : (
                '⚡ Consultar'
              )}
            </button>
          </div>
          
          <div className="relative p-5 bg-white">
            <div className="text-center mb-4 pb-3 border-b-2 border-orange-100">
              <div className="inline-flex items-center space-x-2 bg-orange-50 px-3 py-1.5 rounded-full">
                <ShoppingCart className="w-3.5 h-3.5 text-orange-600" />
                <span className="text-xs font-bold text-orange-700">
                  {mesMetrics.ordenes} {mesMetrics.ordenes === 1 ? 'orden' : 'órdenes'}
                </span>
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between items-center py-2 px-3 rounded-lg hover:bg-gray-50 transition-colors">
                <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Subtotal</span>
                <span className="text-base font-bold text-gray-900">{formatCurrency(mesMetrics.subtotal)}</span>
              </div>
              <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-purple-50 border border-purple-100">
                <span className="text-xs font-semibold text-purple-700 uppercase tracking-wide">IVA 19%</span>
                <span className="text-base font-bold text-purple-800">{formatCurrency(mesMetrics.iva)}</span>
              </div>
              <div className="flex justify-between items-center pt-3 px-3 mt-2 border-t-2 border-orange-200 bg-gradient-to-r from-orange-50 to-amber-50 rounded-lg py-3">
                <span className="text-sm font-black text-orange-900 uppercase tracking-wide">Total</span>
                <span className="text-3xl font-black text-orange-700 drop-shadow-sm">{formatCurrency(mesMetrics.total)}</span>
              </div>
            </div>
          </div>
        </div>
        
        {/* Este Año - Diseño Premium con Selector */}
        <div className="group relative bg-gradient-to-br from-white to-purple-50 rounded-2xl shadow-xl border border-purple-100 overflow-hidden hover:shadow-2xl hover:scale-[1.02] transition-all duration-300">
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-indigo-500/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
          <div className="absolute -top-12 -right-12 w-32 h-32 bg-purple-400/10 rounded-full blur-2xl"></div>
          
          <div className="relative bg-gradient-to-br from-purple-500 via-violet-600 to-indigo-600 px-5 py-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <div className="bg-white/20 p-2 rounded-lg backdrop-blur-sm">
                  <TrendingUp className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-base font-black text-white tracking-wide">BUSCAR AÑO</h3>
              </div>
            </div>
            <input
              type="number"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              min="2020"
              max="2099"
              className="w-full px-4 py-3 rounded-lg text-base font-black text-gray-900 bg-white border-0 focus:ring-2 focus:ring-white mb-3 text-center shadow-md hover:shadow-lg transition-all"
            />
            <button
              onClick={async () => {
                if (!selectedYear) {
                  alert('Selecciona un año');
                  return;
                }
                const year = parseInt(selectedYear);
                const yearStart = new Date(year, 0, 1);
                const yearStartStr = formatDateForFilter(yearStart);
                
                const yearEnd = new Date(year, 11, 31);
                const yearEndStr = formatDateForFilter(yearEnd);
                
                await loadAndCalculateMetrics(yearStartStr, yearEndStr, setAnioMetrics, setLoadingAnio);
              }}
              disabled={!selectedYear || loadingAnio}
              className="w-full text-xs bg-white/20 backdrop-blur-md text-white px-4 py-2 rounded-lg font-bold hover:bg-white/30 transition-all disabled:opacity-50 shadow-lg hover:shadow-xl"
            >
              {loadingAnio ? (
                <div className="flex items-center justify-center space-x-2">
                  <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent"></div>
                  <span>Cargando...</span>
                </div>
              ) : (
                '⚡ Consultar'
              )}
            </button>
          </div>
          
          <div className="relative p-5 bg-white">
            <div className="text-center mb-4 pb-3 border-b-2 border-purple-100">
              <div className="inline-flex items-center space-x-2 bg-purple-50 px-3 py-1.5 rounded-full">
                <ShoppingCart className="w-3.5 h-3.5 text-purple-600" />
                <span className="text-xs font-bold text-purple-700">
                  {anioMetrics.ordenes} {anioMetrics.ordenes === 1 ? 'orden' : 'órdenes'}
                </span>
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between items-center py-2 px-3 rounded-lg hover:bg-gray-50 transition-colors">
                <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Subtotal</span>
                <span className="text-base font-bold text-gray-900">{formatCurrency(anioMetrics.subtotal)}</span>
              </div>
              <div className="flex justify-between items-center py-2 px-3 rounded-lg bg-purple-50 border border-purple-100">
                <span className="text-xs font-semibold text-purple-700 uppercase tracking-wide">IVA 19%</span>
                <span className="text-base font-bold text-purple-800">{formatCurrency(anioMetrics.iva)}</span>
              </div>
              <div className="flex justify-between items-center pt-3 px-3 mt-2 border-t-2 border-purple-200 bg-gradient-to-r from-purple-50 to-indigo-50 rounded-lg py-3">
                <span className="text-sm font-black text-purple-900 uppercase tracking-wide">Total</span>
                <span className="text-3xl font-black text-purple-700 drop-shadow-sm">{formatCurrency(anioMetrics.total)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Nueva Sección - Productos por Referencia */}
      <div className="group relative bg-gradient-to-br from-white to-teal-50 rounded-2xl shadow-xl border border-teal-100 overflow-hidden hover:shadow-2xl hover:scale-[1.02] transition-all duration-300">
        <div className="absolute inset-0 bg-gradient-to-br from-teal-500/5 to-cyan-500/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-teal-400/10 rounded-full blur-2xl"></div>
        
        <div className="relative bg-gradient-to-br from-teal-500 via-cyan-600 to-sky-600 px-5 py-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-2">
              <div className="bg-white/20 p-2 rounded-lg backdrop-blur-sm">
                <Package className="w-5 h-5 text-white" />
              </div>
              <h3 className="text-base font-black text-white tracking-wide">PRODUCTOS VENDIDOS</h3>
            </div>
          </div>
          <ProductsByReferenceCard 
            formatDateForFilter={formatDateForFilter}
          />
        </div>
      </div>


    </div>
  );
}

// Component for Products Sold
function ProductsByReferenceCard({
  formatDateForFilter
}: {
  formatDateForFilter: (date: Date) => string;
}) {
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear().toString());
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<Array<{ producto: string; cantidad: number; productId: number }>>([]);

  const months = [
    { value: 'all', label: 'Todos los meses' },
    { value: '0', label: 'Enero' }, { value: '1', label: 'Febrero' }, { value: '2', label: 'Marzo' },
    { value: '3', label: 'Abril' }, { value: '4', label: 'Mayo' }, { value: '5', label: 'Junio' },
    { value: '6', label: 'Julio' }, { value: '7', label: 'Agosto' }, { value: '8', label: 'Septiembre' },
    { value: '9', label: 'Octubre' }, { value: '10', label: 'Noviembre' }, { value: '11', label: 'Diciembre' }
  ];

  const loadProductsByReference = async () => {
    setLoading(true);
    try {
      const year = parseInt(selectedYear);
      let monthStartStr: string;
      let monthEndStr: string;

      if (selectedMonth === 'all') {
        // All months of the year
        const yearStart = new Date(year, 0, 1);
        monthStartStr = formatDateForFilter(yearStart);
        const yearEnd = new Date(year, 11, 31);
        monthEndStr = formatDateForFilter(yearEnd);
      } else {
        const month = parseInt(selectedMonth);
        const monthStart = new Date(year, month, 1);
        monthStartStr = formatDateForFilter(monthStart);
        const monthEnd = new Date(year, month + 1, 0);
        monthEndStr = formatDateForFilter(monthEnd);
      }

      // Load all products from inventory
      const productsResponse = await fetch('/api/products');
      if (!productsResponse.ok) throw new Error('Error loading products');
      const allProducts: Array<{ id: number; name: string }> = await productsResponse.json();

      // Load orders for the period
      const ordersResponse = await fetch(`/api/orders?start_date=${monthStartStr}&end_date=${monthEndStr}&limit=999999`);
      if (!ordersResponse.ok) throw new Error('Error loading orders');
      const orders: Order[] = await ordersResponse.json();
      
      // Aggregate sales by product_id
      const salesMap = new Map<number, number>();
      orders.forEach(order => {
        order.items?.forEach(item => {
          if (item.product_id) {
            const qty = item.quantity || 0;
            salesMap.set(item.product_id, (salesMap.get(item.product_id) || 0) + qty);
          }
        });
      });

      // Combine inventory products with sales data
      const productsArray = allProducts.map(product => ({
        productId: product.id,
        producto: product.name,
        cantidad: salesMap.get(product.id) || 0
      }))
      .sort((a, b) => b.cantidad - a.cantidad);

      setProducts(productsArray);
    } catch (error) {
      console.error('Error:', error);
      alert('Error al cargar productos');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-2 gap-2 mb-3">
        <select
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="px-3 py-2 rounded-lg text-xs font-bold text-gray-900 bg-white border-0 focus:ring-2 focus:ring-white shadow-md hover:shadow-lg transition-all"
        >
          {months.map(m => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>
        <input
          type="number"
          value={selectedYear}
          onChange={(e) => setSelectedYear(e.target.value)}
          min="2020"
          max="2099"
          className="px-3 py-2 rounded-lg text-xs font-bold text-gray-900 bg-white border-0 focus:ring-2 focus:ring-white text-center shadow-md hover:shadow-lg transition-all"
        />
      </div>
      <button
        onClick={loadProductsByReference}
        disabled={loading}
        className="w-full text-xs bg-white/20 backdrop-blur-md text-white px-4 py-2 rounded-lg font-bold hover:bg-white/30 transition-all disabled:opacity-50 shadow-lg hover:shadow-xl"
      >
        {loading ? (
          <div className="flex items-center justify-center space-x-2">
            <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent"></div>
            <span>Cargando...</span>
          </div>
        ) : (
          '⚡ Consultar'
        )}
      </button>

      <div className="mt-4 bg-white rounded-lg p-4 max-h-96 overflow-y-auto">
        {products.length === 0 ? (
          <div className="text-center text-gray-500 py-8">
            <Package className="w-12 h-12 mx-auto mb-2 opacity-30" />
            <p className="text-sm">Selecciona un período y presiona Consultar</p>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-center mb-3 pb-2 border-b-2 border-teal-100">
              <span className="text-xs font-bold text-teal-700">
                {products.length} Productos Vendidos
              </span>
            </div>
            {products.map((product, index) => {
              const isTop10 = index < 10;
              const isTop1 = index === 0;
              const isTop3 = index < 3;
              
              return (
                <div 
                  key={index} 
                  className={`flex justify-between items-center py-2 px-3 rounded-lg transition-colors border ${
                    isTop1 
                      ? 'bg-gradient-to-r from-amber-100 to-yellow-100 border-amber-300 hover:from-amber-200 hover:to-yellow-200' 
                      : isTop3
                      ? 'bg-gradient-to-r from-orange-50 to-amber-50 border-orange-200 hover:from-orange-100 hover:to-amber-100'
                      : isTop10 
                      ? 'bg-teal-50 border-teal-200 hover:bg-teal-100' 
                      : 'border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center space-x-2 flex-1 min-w-0">
                    <span className={`text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${
                      isTop1
                        ? 'bg-gradient-to-br from-amber-500 to-yellow-600 text-white shadow-md'
                        : isTop3
                        ? 'bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm'
                        : isTop10
                        ? 'text-teal-700 bg-teal-200'
                        : 'text-gray-600 bg-gray-200'
                    }`}>
                      {index + 1}
                    </span>
                    <span className={`text-sm font-semibold truncate ${
                      isTop10 ? 'text-gray-900' : 'text-gray-700'
                    }`}>
                      {product.producto}
                    </span>
                    {isTop10 && (
                      <span className="text-[10px] font-bold text-teal-600 bg-teal-100 px-1.5 py-0.5 rounded-full flex-shrink-0">
                        TOP 10
                      </span>
                    )}
                  </div>
                  <span className={`text-base font-bold ml-2 flex-shrink-0 ${
                    isTop1
                      ? 'text-amber-700'
                      : isTop3
                      ? 'text-orange-700'
                      : isTop10 
                      ? 'text-teal-700' 
                      : 'text-gray-700'
                  }`}>
                    {product.cantidad}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

// Component for Top Operators
// Separate component for Retenciones view
function RetencionesView({ formatCurrency }: { formatCurrency: (amount: number) => string }) {
  const [tipo, setTipo] = useState<'suministro' | 'suministro_servicio' | 'servicio'>('suministro');
  const [subtotal, setSubtotal] = useState<string>('');
  const [ivaPercent, setIvaPercent] = useState<string>('19');
  const [retencionPercent, setRetencionPercent] = useState<string>('2.5');
  const [reteicaPercent, setReteicaPercent] = useState<string>('9.66');
  const [isCalculating, setIsCalculating] = useState(false);

  // Efecto de animación cuando cambia el subtotal
  useEffect(() => {
    if (subtotal) {
      setIsCalculating(true);
      const timer = setTimeout(() => {
        setIsCalculating(false);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [subtotal, ivaPercent, retencionPercent, reteicaPercent]);

  const calcularValores = () => {
    const sub = parseFloat(subtotal) || 0;
    // IVA: porcentaje normal (19% = 0.19)
    const iva = Math.round(sub * (parseFloat(ivaPercent) / 100));
    // Retención: porcentaje normal (2.5% = 0.025)
    const retencion = Math.round(sub * (parseFloat(retencionPercent) / 100));
    // ReteICA: POR MIL (9.66‰ = 0.00966)
    const reteica = Math.round(sub * (parseFloat(reteicaPercent) / 1000));
    const total = Math.round(sub + iva - retencion - reteica);
    
    return { sub, iva, retencion, reteica, total };
  };

  const valores = calcularValores();

  const presets = {
    suministro: { retencion: '2.5', reteica: '9.66' },
    suministro_servicio: { retencion: '4', reteica: '9.66' },
    servicio: { retencion: '4', reteica: '11.04' }
  };

  const aplicarPreset = (tipoPreset: 'suministro' | 'suministro_servicio' | 'servicio') => {
    setTipo(tipoPreset);
    setRetencionPercent(presets[tipoPreset].retencion);
    setReteicaPercent(presets[tipoPreset].reteica);
  };

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-purple-50 to-indigo-50 rounded-lg shadow-md p-6 border-2 border-purple-200">
        <h3 className="text-xl font-bold text-purple-900 mb-4">Calculadora de Retenciones</h3>
        <p className="text-sm text-purple-700 mb-4">
          Calcula retención en la fuente y ReteICA para tus facturas. Selecciona un tipo predefinido o personaliza los porcentajes.
        </p>

        {/* Tipo de cálculo */}
        <div className="mb-6">
          <label className="block text-sm font-bold text-gray-900 mb-3">Tipo de Factura</label>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              onClick={() => aplicarPreset('suministro')}
              className={`px-4 py-3 rounded-lg font-semibold transition-all ${
                tipo === 'suministro'
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'bg-white text-gray-700 border-2 border-gray-300 hover:border-blue-400'
              }`}
            >
              📦 SUMINISTRO
              <div className="text-xs mt-1 opacity-90">Ret: 2.5% | ReteICA: 9.66‰</div>
            </button>
            <button
              onClick={() => aplicarPreset('suministro_servicio')}
              className={`px-4 py-3 rounded-lg font-semibold transition-all ${
                tipo === 'suministro_servicio'
                  ? 'bg-purple-600 text-white shadow-md'
                  : 'bg-white text-gray-700 border-2 border-gray-300 hover:border-purple-400'
              }`}
            >
              📦➡️🔧 SUMINISTRO
              <div className="text-xs mt-1 opacity-90">como Servicio</div>
              <div className="text-xs opacity-90">Ret: 4% | ReteICA: 9.66‰</div>
            </button>
            <button
              onClick={() => aplicarPreset('servicio')}
              className={`px-4 py-3 rounded-lg font-semibold transition-all ${
                tipo === 'servicio'
                  ? 'bg-green-600 text-white shadow-md'
                  : 'bg-white text-gray-700 border-2 border-gray-300 hover:border-green-400'
              }`}
            >
              🔧 SERVICIO
              <div className="text-xs mt-1 opacity-90">Ret: 4% | ReteICA: 11.04‰</div>
            </button>
          </div>
        </div>

        {/* Formulario de entrada - Limpio y Profesional */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          <div className="col-span-2">
            <label className="block text-sm font-bold text-gray-900 mb-2">
              SUBTOTAL (Valor base)
            </label>
            <div className="relative">
              <input
                type="number"
                value={subtotal}
                onChange={(e) => setSubtotal(e.target.value)}
                placeholder="Ingrese el valor base..."
                className={`w-full px-4 py-4 text-xl font-bold border-2 rounded-xl focus:outline-none transition-all duration-300 ${
                  subtotal 
                    ? 'border-purple-500 bg-gradient-to-r from-purple-50 to-indigo-50 text-purple-900 shadow-lg shadow-purple-200/50' 
                    : 'border-purple-300 bg-white text-gray-700'
                } focus:ring-4 focus:ring-purple-300 focus:border-purple-600`}
              />
              {subtotal && !isCalculating && (
                <div className="absolute right-4 top-1/2 transform -translate-y-1/2">
                  <CheckCircle className="w-6 h-6 text-green-500" />
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-900 mb-2">
              IVA (%)
            </label>
            <div className="relative">
              <input
                type="number"
                step="0.01"
                value={ivaPercent}
                onChange={(e) => setIvaPercent(e.target.value)}
                className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-600 focus:outline-none transition-all"
              />
              <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500 font-bold">%</span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-900 mb-2">
              RETENCIÓN (%)
            </label>
            <div className="relative">
              <input
                type="number"
                step="0.01"
                value={retencionPercent}
                onChange={(e) => setRetencionPercent(e.target.value)}
                className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:outline-none transition-all"
              />
              <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500 font-bold">%</span>
            </div>
          </div>

          <div className="col-span-2">
            <label className="block text-sm font-bold text-gray-900 mb-2">
              RETEICA (‰ por mil)
            </label>
            <div className="relative">
              <input
                type="number"
                step="0.01"
                value={reteicaPercent}
                onChange={(e) => setReteicaPercent(e.target.value)}
                className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:outline-none transition-all"
              />
              <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500 font-bold">‰</span>
            </div>
          </div>
        </div>

        {/* Tabla de resultados */}
        <div className="bg-white rounded-lg shadow-lg overflow-hidden border-2 border-gray-300">
          <div className={`px-4 py-2 text-white font-bold text-center ${
            tipo === 'suministro' ? 'bg-blue-600' : tipo === 'suministro_servicio' ? 'bg-purple-600' : 'bg-green-600'
          }`}>
            {tipo === 'suministro' ? '📦 SUMINISTRO' : tipo === 'suministro_servicio' ? '📦➡️🔧 SUMINISTRO tratado como SERVICIO' : '🔧 SERVICIO'}
          </div>
          <table className="w-full">
            <thead className="bg-yellow-100">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-bold text-gray-900 border-b-2 border-gray-300">CONCEPTO</th>
                <th className="px-4 py-3 text-center text-sm font-bold text-gray-900 border-b-2 border-gray-300">PORCENTAJE</th>
                <th className="px-4 py-3 text-right text-sm font-bold text-gray-900 border-b-2 border-gray-300">VALOR</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-white hover:bg-gray-50">
                <td className="px-4 py-3 font-semibold text-gray-900 border-b border-gray-200">SUBTOTAL</td>
                <td className="px-4 py-3 text-center text-gray-600 border-b border-gray-200">-</td>
                <td className="px-4 py-3 text-right font-bold text-lg text-blue-700 border-b border-gray-200">
                  {formatCurrency(valores.sub)}
                </td>
              </tr>
              <tr className="bg-gray-50 hover:bg-gray-100">
                <td className="px-4 py-3 font-semibold text-gray-900 border-b border-gray-200">IVA</td>
                <td className="px-4 py-3 text-center text-purple-700 font-semibold border-b border-gray-200">{ivaPercent}%</td>
                <td className="px-4 py-3 text-right font-bold text-lg text-purple-700 border-b border-gray-200">
                  {formatCurrency(valores.iva)}
                </td>
              </tr>
              <tr className="bg-white hover:bg-gray-50">
                <td className="px-4 py-3 font-semibold text-red-700 border-b border-gray-200">RETENCIÓN</td>
                <td className="px-4 py-3 text-center text-red-700 font-semibold border-b border-gray-200">{retencionPercent}%</td>
                <td className="px-4 py-3 text-right font-bold text-lg text-red-700 border-b border-gray-200">
                  -{formatCurrency(valores.retencion)}
                </td>
              </tr>
              <tr className="bg-gray-50 hover:bg-gray-100">
                <td className="px-4 py-3 font-semibold text-red-700 border-b-2 border-gray-300">RETEICA</td>
                <td className="px-4 py-3 text-center text-red-700 font-semibold border-b-2 border-gray-300">{reteicaPercent}‰</td>
                <td className="px-4 py-3 text-right font-bold text-lg text-red-700 border-b-2 border-gray-300">
                  -{formatCurrency(valores.reteica)}
                </td>
              </tr>
              <tr className="bg-gradient-to-r from-green-50 to-emerald-50">
                <td className="px-4 py-4 font-bold text-lg text-gray-900">TOTAL</td>
                <td className="px-4 py-4 text-center text-gray-600">-</td>
                <td className="px-4 py-4 text-right font-bold text-2xl text-green-700">
                  {formatCurrency(valores.total)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

      </div>
    </div>
  );
}

// Separate component for Cuentas por Pagar view
function CuentasPorPagarView({ 
  cuentasPorPagar,
  estadisticasVencimiento,
  proveedores, 
  onReload,
  cuentaFilter,
  setCuentaFilter,
  proveedorFilter,
  setProveedorFilter,
  proveedorSearchText,
  setProveedorSearchText,
  vencimientoFilter,
  setVencimientoFilter,
  formatCurrency,
  formatDate,
  showProveedorList,
  setShowProveedorList,
  showCuentasPersonales,
  setShowCuentasPersonales,
  cuentasPage,
  setCuentasPage,
  cuentasPerPage,
  setCuentasPerPage,
  proveedoresPage,
  setProveedoresPage,
  proveedoresPerPage,
  setProveedoresPerPage,
  showProveedorDropdown,
  setShowProveedorDropdown,
  selectedProveedorIndex,
  setSelectedProveedorIndex,
  totalValueFiltered,
  showTotalValue,
  setShowTotalValue,
  cuentasTotalPages,
  loadCuentasPorPagar,
  isLoadingCuentas,
  showNomina,
  setShowNomina
}: {
  cuentasPorPagar: CuentaPorPagar[];
  estadisticasVencimiento: { vencidas: number; porVencer: number; pendientes: number; pagadas: number };
  proveedores: Proveedor[];
  onReload: () => void;
  cuentaFilter: 'todas' | 'pendiente' | 'pagada';
  setCuentaFilter: (filter: 'todas' | 'pendiente' | 'pagada') => void;
  proveedorFilter: string;
  setProveedorFilter: (filter: string) => void;
  proveedorSearchText: string;
  setProveedorSearchText: (text: string) => void;
  vencimientoFilter: 'todas' | 'vencidas' | 'por_vencer' | 'pendientes' | 'pagadas';
  setVencimientoFilter: (filter: 'todas' | 'vencidas' | 'por_vencer' | 'pendientes' | 'pagadas') => void;
  formatCurrency: (amount: number) => string;
  formatDate: (date: string) => string;
  showProveedorList: boolean;
  setShowProveedorList: (show: boolean) => void;
  showCuentasPersonales: boolean;
  setShowCuentasPersonales: (show: boolean) => void;
  cuentasPage: number;
  setCuentasPage: (page: number) => void;
  cuentasPerPage: number;
  setCuentasPerPage: (perPage: number) => void;
  proveedoresPage: number;
  setProveedoresPage: (page: number) => void;
  proveedoresPerPage: number;
  setProveedoresPerPage: (perPage: number) => void;
  showProveedorDropdown: boolean;
  setShowProveedorDropdown: React.Dispatch<React.SetStateAction<boolean>>;
  selectedProveedorIndex: number;
  setSelectedProveedorIndex: React.Dispatch<React.SetStateAction<number>>;
  totalValueFiltered: number;
  showTotalValue: boolean;
  setShowTotalValue: (show: boolean) => void;
  cuentasTotalPages: number;
  loadCuentasPorPagar: () => Promise<void>;
  isLoadingCuentas: boolean;
  showNomina: boolean;
  setShowNomina: (show: boolean) => void;
}) {
  const [showProveedorForm, setShowProveedorForm] = useState(false);
  const [showCuentaForm, setShowCuentaForm] = useState(false);
  const [showAbonoForm, setShowAbonoForm] = useState(false);
  const [isExportingCuentas, setIsExportingCuentas] = useState(false);

  // Export function for Cuentas por Pagar module only
  const exportCuentasPorPagar = async () => {
    setIsExportingCuentas(true);
    try {
      const [cuentasRes, proveedoresRes] = await Promise.all([
        fetch('/api/cuentas-por-pagar'),
        fetch('/api/proveedores')
      ]);
      
      const cuentasData = cuentasRes.ok ? await cuentasRes.json() : [];
      const proveedoresData = proveedoresRes.ok ? await proveedoresRes.json() : [];

      // Helper to convert array to CSV
      const arrayToCSV = (data: any[], columns: { key: string; header: string }[]) => {
        const headers = columns.map(c => c.header).join(',');
        const rows = data.map(item => 
          columns.map(c => {
            const val = item[c.key];
            if (val === null || val === undefined) return '';
            const str = String(val).replace(/"/g, '""');
            return str.includes(',') || str.includes('"') || str.includes('\n') ? `"${str}"` : str;
          }).join(',')
        );
        return [headers, ...rows].join('\n');
      };

      // Helper to download CSV
      const downloadCSV = (csv: string, filename: string) => {
        const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      };

      // Export Proveedores
      const proveedoresArray = Array.isArray(proveedoresData) ? proveedoresData : (proveedoresData.proveedores || []);
      if (proveedoresArray.length > 0) {
        const proveedoresCSV = arrayToCSV(proveedoresArray, [
          { key: 'id', header: 'ID' },
          { key: 'nombre', header: 'Nombre' },
          { key: 'nit', header: 'NIT' },
          { key: 'telefono', header: 'Teléfono' },
          { key: 'email', header: 'Email' },
          { key: 'direccion', header: 'Dirección' },
          { key: 'tipo', header: 'Tipo' },
          { key: 'categoria', header: 'Categoría' },
          { key: 'observaciones', header: 'Observaciones' },
          { key: 'created_at', header: 'Creado' }
        ]);
        downloadCSV(proveedoresCSV, 'proveedores.csv');
      }

      // Export Cuentas por Pagar
      const cuentasArray = Array.isArray(cuentasData) ? cuentasData : (cuentasData.cuentas || []);
      if (cuentasArray.length > 0) {
        const cuentasCSV = arrayToCSV(cuentasArray, [
          { key: 'id', header: 'ID' },
          { key: 'proveedor_id', header: 'ID Proveedor' },
          { key: 'proveedor_nombre', header: 'Proveedor' },
          { key: 'fecha_registro', header: 'Fecha Registro' },
          { key: 'numero_factura', header: 'Número Factura' },
          { key: 'concepto', header: 'Concepto' },
          { key: 'valor_total', header: 'Valor Total' },
          { key: 'monto_abonado', header: 'Monto Abonado' },
          { key: 'forma_pago', header: 'Forma Pago' },
          { key: 'fecha_vencimiento', header: 'Fecha Vencimiento' },
          { key: 'estado', header: 'Estado' },
          { key: 'fecha_pago', header: 'Fecha Pago' },
          { key: 'created_at', header: 'Creado' }
        ]);
        downloadCSV(cuentasCSV, 'cuentas_por_pagar.csv');
      }

      alert('✅ Datos exportados:\n- proveedores.csv\n- cuentas_por_pagar.csv');
    } catch (error) {
      console.error('Error exporting:', error);
      alert('Error al exportar los datos');
    } finally {
      setIsExportingCuentas(false);
    }
  };
  const [editingCuenta, setEditingCuenta] = useState<CuentaPorPagar | null>(null);
  const [editingProveedor, setEditingProveedor] = useState<Proveedor | null>(null);
  const [abonoFormData, setAbonoFormData] = useState({
    cuentaId: 0,
    montoAbono: ''
  });

  const [formData, setFormData] = useState({
    proveedor_id: '',
    fecha_registro: new Date().toISOString().split('T')[0],
    numero_factura: '',
    concepto: '',
    valor_total: '',
    monto_abonado: '',
    forma_pago: '30',
    fecha_vencimiento: '',
    estado: 'pendiente' as 'pendiente' | 'pagada',
    fecha_pago: '',
    es_recurrente: false,
    frecuencia_dias: 30,
    recordatorio_dias: 7
  });
  
  const [manualVencimiento, setManualVencimiento] = useState(false);
  const [valorTotalDisplay, setValorTotalDisplay] = useState('');
  const [duplicateError, setDuplicateError] = useState(false);

  const [proveedorFormData, setProveedorFormData] = useState({
    nombre: '',
    nit: '',
    telefono: '',
    email: '',
    direccion: '',
    observaciones: '',
    tipo: 'proveedor',
    categoria: ''
  });

  useEffect(() => {
    // Solo calcular automáticamente si no está en modo manual
    if (!manualVencimiento && formData.fecha_registro && formData.forma_pago) {
      try {
        const fecha = new Date(formData.fecha_registro + 'T00:00:00');
        
        // Validar que la fecha sea válida
        if (isNaN(fecha.getTime())) {
          console.error('Fecha de registro inválida');
          return;
        }
        
        let dias = 0;
        
        // Contado = mismo día (0 días), otros plazos = número de días
        if (formData.forma_pago === 'Contado') {
          dias = 0;
        } else {
          const parsedDias = parseInt(formData.forma_pago);
          if (!isNaN(parsedDias)) {
            dias = parsedDias;
          }
        }
        
        fecha.setDate(fecha.getDate() + dias);
        
        // Validar que la nueva fecha sea válida
        if (!isNaN(fecha.getTime())) {
          setFormData(prev => ({ ...prev, fecha_vencimiento: fecha.toISOString().split('T')[0] }));
        }
      } catch (error) {
        console.error('Error calculando fecha de vencimiento:', error);
      }
    }
  }, [formData.fecha_registro, formData.forma_pago, manualVencimiento]);

  const handleSaveCuenta = async () => {
    try {
      // Si es una nueva factura (no editando), verificar duplicados
      if (!editingCuenta) {
        const checkResponse = await fetch('/api/cuentas-por-pagar?limit=10000');
        if (checkResponse.ok) {
          const allCuentas = await checkResponse.json();
          const duplicada = allCuentas.find((c: any) => 
            c.proveedor_id === parseInt(formData.proveedor_id) && 
            c.numero_factura?.trim() === formData.numero_factura?.trim()
          );
          
          if (duplicada) {
            setDuplicateError(true);
            return;
          }
        }
      }
      
      const url = editingCuenta ? `/api/cuentas-por-pagar/${editingCuenta.id}` : '/api/cuentas-por-pagar';
      const method = editingCuenta ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          valor_total: parseFloat(formData.valor_total),
          monto_abonado: parseFloat(formData.monto_abonado || '0'),
          proveedor_id: parseInt(formData.proveedor_id)
        })
      });

      if (response.ok) {
        alert(editingCuenta ? 'Cuenta actualizada' : 'Cuenta registrada');
        setShowCuentaForm(false);
        setEditingCuenta(null);
        setValorTotalDisplay('');
        setDuplicateError(false);
        setFormData({
          proveedor_id: '',
          fecha_registro: new Date().toISOString().split('T')[0],
          numero_factura: '',
          concepto: '',
          valor_total: '',
          monto_abonado: '',
          forma_pago: '30',
          fecha_vencimiento: '',
          estado: 'pendiente',
          fecha_pago: '',
          es_recurrente: false,
          frecuencia_dias: 30,
          recordatorio_dias: 7
        });
        onReload();
      } else {
        const error = await response.json();
        alert(`Error: ${error.error}`);
      }
    } catch (error) {
      console.error('Error saving cuenta:', error);
      alert('Error al guardar');
    }
  };

  const handleSaveProveedor = async () => {
    try {
      const url = editingProveedor ? `/api/proveedores/${editingProveedor.id}` : '/api/proveedores';
      const method = editingProveedor ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(proveedorFormData)
      });

      if (response.ok) {
        alert(editingProveedor ? 'Proveedor actualizado' : 'Proveedor creado');
        setShowProveedorForm(false);
        setEditingProveedor(null);
        setProveedorFormData({
          nombre: '',
          nit: '',
          telefono: '',
          email: '',
          direccion: '',
          observaciones: '',
          tipo: 'proveedor',
          categoria: ''
        });
        onReload();
      } else {
        const error = await response.json();
        alert(`Error: ${error.error}`);
      }
    } catch (error) {
      console.error('Error saving proveedor:', error);
      alert('Error al guardar');
    }
  };

  const handleMarcarPagada = async (id: number) => {
    if (!confirm('¿Marcar esta factura como pagada?')) return;

    const cuenta = cuentasPorPagar.find(c => c.id === id);
    if (!cuenta) return;

    try {
      const response = await fetch(`/api/cuentas-por-pagar/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          proveedor_id: cuenta.proveedor_id,
          fecha_registro: cuenta.fecha_registro,
          numero_factura: cuenta.numero_factura,
          concepto: cuenta.concepto,
          valor_total: cuenta.valor_total,
          monto_abonado: cuenta.valor_total,
          forma_pago: cuenta.forma_pago,
          fecha_vencimiento: cuenta.fecha_vencimiento,
          estado: 'pagada',
          fecha_pago: new Date().toISOString().split('T')[0],
          es_recurrente: cuenta.es_recurrente || false,
          frecuencia_dias: cuenta.frecuencia_dias || 30,
          recordatorio_dias: cuenta.recordatorio_dias || 7
        })
      });

      if (response.ok) {
        alert('Cuenta marcada como pagada');
        onReload();
      } else {
        const error = await response.json();
        alert(`Error: ${error.error}`);
      }
    } catch (error) {
      console.error('Error updating cuenta:', error);
      alert('Error al actualizar');
    }
  };



  const handleDeleteCuenta = async (id: number) => {
    const cuenta = cuentasPorPagar.find(c => c.id === id);
    if (!cuenta) return;

    const proveedor = proveedores.find(p => p.id === cuenta.proveedor_id);
    const confirmMsg = `¿Eliminar la factura ${cuenta.numero_factura} del proveedor ${proveedor?.nombre || 'N/A'}?\n\nEsta acción no se puede deshacer.`;
    
    if (!confirm(confirmMsg)) return;

    try {
      const response = await fetch(`/api/cuentas-por-pagar/${id}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        alert('Factura eliminada correctamente');
        onReload();
      } else {
        const error = await response.json();
        alert(`Error: ${error.error}`);
      }
    } catch (error) {
      console.error('Error deleting cuenta:', error);
      alert('Error al eliminar la factura');
    }
  };

  const handleSaveAbono = async () => {
    if (!abonoFormData.montoAbono || parseFloat(abonoFormData.montoAbono) <= 0) {
      alert('Ingrese un monto válido');
      return;
    }

    const cuenta = cuentasPorPagar.find(c => c.id === abonoFormData.cuentaId);
    if (!cuenta) return;

    const nuevoMontoAbonado = (cuenta.monto_abonado || 0) + parseFloat(abonoFormData.montoAbono);
    const saldoRestante = cuenta.valor_total - nuevoMontoAbonado;

    if (nuevoMontoAbonado > cuenta.valor_total) {
      alert('El abono no puede ser mayor al saldo pendiente');
      return;
    }

    try {
      const response = await fetch(`/api/cuentas-por-pagar/${abonoFormData.cuentaId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          proveedor_id: cuenta.proveedor_id,
          fecha_registro: cuenta.fecha_registro,
          numero_factura: cuenta.numero_factura,
          concepto: cuenta.concepto,
          valor_total: cuenta.valor_total,
          monto_abonado: nuevoMontoAbonado,
          forma_pago: cuenta.forma_pago,
          fecha_vencimiento: cuenta.fecha_vencimiento,
          estado: saldoRestante === 0 ? 'pagada' : 'pendiente',
          fecha_pago: saldoRestante === 0 ? new Date().toISOString().split('T')[0] : cuenta.fecha_pago,
          es_recurrente: cuenta.es_recurrente || false,
          frecuencia_dias: cuenta.frecuencia_dias || 30,
          recordatorio_dias: cuenta.recordatorio_dias || 7
        })
      });

      if (response.ok) {
        alert(saldoRestante === 0 ? 'Cuenta pagada completamente' : 'Abono registrado');
        setShowAbonoForm(false);
        setAbonoFormData({ cuentaId: 0, montoAbono: '' });
        onReload();
      } else {
        const error = await response.json();
        alert(`Error: ${error.error}`);
      }
    } catch (error) {
      console.error('Error saving abono:', error);
      alert('Error al guardar abono');
    }
  };

  const handleDeleteProveedor = async (id: number) => {
    if (!confirm('¿Está seguro de eliminar este proveedor?')) return;

    try {
      const response = await fetch(`/api/proveedores/${id}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        alert('Proveedor eliminado');
        onReload();
      } else {
        const error = await response.json();
        alert(`Error: ${error.error}`);
      }
    } catch (error) {
      console.error('Error deleting proveedor:', error);
      alert('Error al eliminar');
    }
  };

  // Filter proveedores for search dropdown
  const filteredProveedoresForSearch = useMemo(() => {
    if (!proveedorSearchText.trim()) return proveedores;
    
    const searchLower = proveedorSearchText.toLowerCase();
    return proveedores.filter(p => {
      const nombreLower = p.nombre.toLowerCase();
      // Match if starts with search text OR contains it anywhere
      return nombreLower.startsWith(searchLower) || nombreLower.includes(searchLower);
    }).sort((a, b) => {
      const aLower = a.nombre.toLowerCase();
      const bLower = b.nombre.toLowerCase();
      const searchLower = proveedorSearchText.toLowerCase();
      
      // Prioritize matches that start with search text
      const aStarts = aLower.startsWith(searchLower);
      const bStarts = bLower.startsWith(searchLower);
      
      if (aStarts && !bStarts) return -1;
      if (!aStarts && bStarts) return 1;
      
      // Then alphabetical
      return a.nombre.localeCompare(b.nombre);
    });
  }, [proveedores, proveedorSearchText]);

  // Recargar cuando cambien filtros o página
  useEffect(() => {
    if (!showProveedorList) {
      onReload();
    }
  }, [cuentaFilter, vencimientoFilter, proveedorFilter, proveedorSearchText, cuentasPage, cuentasPerPage, showProveedorList]);

  // Paginated cuentas and proveedores
  // Backend already does pagination, so just use the data directly
  const paginatedCuentas = useMemo(() => {
    return cuentasPorPagar;
  }, [cuentasPorPagar]);

  const paginatedProveedores = useMemo(() => {
    const startIndex = (proveedoresPage - 1) * proveedoresPerPage;
    const endIndex = startIndex + proveedoresPerPage;
    return proveedores.slice(startIndex, endIndex);
  }, [proveedores, proveedoresPage, proveedoresPerPage]);

  const proveedoresTotalPages = useMemo(() => {
    return Math.ceil(proveedores.length / proveedoresPerPage);
  }, [proveedores.length, proveedoresPerPage]);

  // Pagination component
  const PaginationControls = ({ 
    currentPage, 
    totalPages, 
    totalItems,
    itemsPerPage,
    onPageChange, 
    onItemsPerPageChange 
  }: { 
    currentPage: number; 
    totalPages: number;
    totalItems: number;
    itemsPerPage: number;
    onPageChange: (page: number) => void;
    onItemsPerPageChange: (perPage: number) => void;
  }) => {
    if (totalItems === 0) return null;
    
    return (
      <div className="bg-white rounded-lg shadow-md p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <span className="text-sm text-gray-700">
              Mostrando <span className="font-semibold">{((currentPage - 1) * itemsPerPage) + 1}</span> - <span className="font-semibold">{Math.min(currentPage * itemsPerPage, totalItems)}</span> de <span className="font-semibold">{totalItems}</span> registros
            </span>
            <select
              value={itemsPerPage}
              onChange={(e) => {
                onItemsPerPageChange(Number(e.target.value));
                onPageChange(1);
              }}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
            >
              <option value={10}>10 por página</option>
              <option value={25}>25 por página</option>
              <option value={50}>50 por página</option>
              <option value={100}>100 por página</option>
            </select>
          </div>
          
          <div className="flex items-center space-x-2">
            <button
              onClick={() => onPageChange(1)}
              disabled={currentPage === 1}
              className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Primera página"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => onPageChange(Math.max(1, currentPage - 1))}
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
                    onClick={() => onPageChange(pageNum)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      currentPage === pageNum
                        ? 'bg-orange-600 text-white'
                        : 'hover:bg-gray-100 text-gray-700'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>
            
            <button
              onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage === totalPages}
              className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Página siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onPageChange(totalPages)}
              disabled={currentPage === totalPages}
              className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Última página"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  // If showing Nomina, hide CuentasPorPagar view (NominaView is rendered by parent)
  if (showNomina) {
    return null;
  }

  return (
    <div className="space-y-4">
      {/* Header with actions */}
      <div className="bg-white rounded-lg shadow-md p-4 w-[80%] mx-auto">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900">
            {showProveedorList ? 'Proveedores' : showCuentasPersonales ? 'Cuentas Personales' : 'Cuentas por Pagar'}
          </h3>
          <div className="flex space-x-2">
            {/* Nómina Button */}
            <button 
              onClick={() => setShowNomina(true)}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-colors ${
                showNomina 
                  ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-lg' 
                  : 'bg-teal-100 text-teal-700 hover:bg-teal-200'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Nómina</span>
            </button>
            {showProveedorList ? (
              <button 
                onClick={() => {
                  setEditingProveedor(null);
                  setProveedorFormData({
                    nombre: '',
                    nit: '',
                    telefono: '',
                    email: '',
                    direccion: '',
                    observaciones: '',
                    tipo: 'proveedor',
                    categoria: ''
                  });
                  setShowProveedorForm(true);
                }}
                className="flex items-center space-x-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Nuevo Proveedor/Servicio</span>
              </button>
            ) : (
              <button 
                onClick={() => setShowCuentaForm(true)}
                className="flex items-center space-x-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar Factura</span>
              </button>
            )}
            {/* Export Button */}
            <button 
              onClick={exportCuentasPorPagar}
              disabled={isExportingCuentas}
              className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
            >
              {isExportingCuentas ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Exportar</span>
            </button>
          </div>
        </div>

      </div>

      {/* Filters - only show for facturas view */}
      {!showProveedorList && !showCuentasPersonales && (
        <div className="bg-white rounded-lg shadow-md p-4 w-[80%] mx-auto space-y-4">
            {/* Resumen de Estado de Vencimiento */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-blue-50 border-2 border-blue-200 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-blue-700">VENCIDAS</span>
                  <XCircle className="w-4 h-4 text-blue-600" />
                </div>
                <p className="text-2xl font-black text-blue-700 mt-1">{estadisticasVencimiento.vencidas}</p>
              </div>
              <div className="bg-cyan-50 border-2 border-cyan-200 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-cyan-700">POR VENCER</span>
                  <Clock className="w-4 h-4 text-cyan-600" />
                </div>
                <p className="text-2xl font-black text-cyan-700 mt-1">{estadisticasVencimiento.porVencer}</p>
                <p className="text-[10px] text-cyan-600 font-semibold">próximos 7 días</p>
              </div>
              <div className="bg-teal-50 border-2 border-teal-200 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-teal-700">PENDIENTES</span>
                  <FileText className="w-4 h-4 text-teal-600" />
                </div>
                <p className="text-2xl font-black text-teal-700 mt-1">{estadisticasVencimiento.pendientes}</p>
                <p className="text-[10px] text-teal-600 font-semibold">con tiempo</p>
              </div>
              <div className="bg-green-50 border-2 border-green-200 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-green-700">PAGADAS</span>
                  <CheckCircle className="w-4 h-4 text-green-600" />
                </div>
                <p className="text-2xl font-black text-green-700 mt-1">{estadisticasVencimiento.pagadas}</p>
                <p className="text-[10px] text-green-600 font-semibold">al día</p>
              </div>
            </div>

            {/* Total Value Card - always shown */}
            <div className="bg-gradient-to-r from-purple-600 to-indigo-600 rounded-xl shadow-lg p-4 text-white">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold opacity-90">TOTAL SELECCIONADO</p>
                    <button
                      onClick={() => setShowTotalValue(!showTotalValue)}
                      className="ml-2 p-1.5 hover:bg-white/20 rounded-lg transition-colors"
                      title={showTotalValue ? "Ocultar valor" : "Mostrar valor"}
                    >
                      {showTotalValue ? <Eye className="w-5 h-5" /> : <EyeOff className="w-5 h-5" />}
                    </button>
                  </div>
                  <p className="text-xs opacity-75 mt-0.5">
                    {vencimientoFilter === 'todas' && 'Todas las facturas'}
                    {vencimientoFilter === 'vencidas' && 'Facturas vencidas'}
                    {vencimientoFilter === 'por_vencer' && 'Por vencer (próximos 7 días)'}
                    {vencimientoFilter === 'pendientes' && 'Pendientes con tiempo'}
                    {vencimientoFilter === 'pagadas' && 'Facturas pagadas'}
                  </p>
                  <p className="text-3xl font-black mt-2">
                    {showTotalValue ? formatCurrency(totalValueFiltered) : '••••••'}
                  </p>
                </div>
                <div className="text-right ml-4">
                  <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center">
                    <DollarSign className="w-8 h-8" />
                  </div>
                </div>
              </div>
            </div>

            {/* Filtros principales - diseño visual y profesional */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gradient-to-br from-blue-50 to-blue-100 border-2 border-blue-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow">
                <label className="block text-sm font-bold text-blue-900 mb-2 flex items-center space-x-2">
                  <Clock className="w-4 h-4" />
                  <span>Estado de Vencimiento</span>
                </label>
                <select
                  value={vencimientoFilter}
                  onChange={(e) => setVencimientoFilter(e.target.value as any)}
                  className="w-full px-4 py-2.5 border-2 border-blue-300 rounded-lg focus:ring-2 focus:ring-blue-500 font-semibold bg-white"
                >
                  <option value="todas">📊 Todas las facturas</option>
                  <option value="vencidas">🔴 Vencidas</option>
                  <option value="por_vencer">🟡 Por vencer (7 días)</option>
                  <option value="pendientes">🟣 Pendientes</option>
                  <option value="pagadas">🟢 Pagadas</option>
                </select>
              </div>
              <div className="bg-gradient-to-br from-cyan-50 to-cyan-100 border-2 border-cyan-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow relative">
                <label className="block text-sm font-bold text-cyan-900 mb-2 flex items-center space-x-2">
                  <Search className="w-4 h-4" />
                  <span>Buscar Proveedor</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={proveedorSearchText}
                    onChange={(e) => {
                      setProveedorSearchText(e.target.value);
                      setShowProveedorDropdown(true);
                      setSelectedProveedorIndex(-1);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (selectedProveedorIndex >= 0 && selectedProveedorIndex < filteredProveedoresForSearch.length) {
                          const proveedor = filteredProveedoresForSearch[selectedProveedorIndex];
                          setProveedorSearchText(proveedor.nombre);
                          setProveedorFilter(proveedor.id.toString());
                          setShowProveedorDropdown(false);
                        }
                      } else if (e.key === 'Escape') {
                        setShowProveedorDropdown(false);
                        setSelectedProveedorIndex(-1);
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setShowProveedorDropdown(true);
                        setSelectedProveedorIndex((prev: number) => 
                          prev < filteredProveedoresForSearch.length - 1 ? prev + 1 : prev
                        );
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setSelectedProveedorIndex((prev: number) => Math.max(-1, prev - 1));
                      }
                    }}
                    onFocus={() => {
                      if (proveedorSearchText) {
                        setShowProveedorDropdown(true);
                      }
                    }}
                    onBlur={() => {
                      setTimeout(() => {
                        setShowProveedorDropdown(false);
                        setSelectedProveedorIndex(-1);
                      }, 200);
                    }}
                    placeholder="Nombre del proveedor..."
                    className="w-full px-4 py-2.5 border-2 border-cyan-300 rounded-lg focus:ring-2 focus:ring-cyan-500 font-medium bg-white"
                  />
                  
                  {/* Dropdown de proveedores */}
                  {showProveedorDropdown && filteredProveedoresForSearch.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-white border-2 border-cyan-300 rounded-lg shadow-xl max-h-60 overflow-y-auto">
                      {filteredProveedoresForSearch.map((proveedor, index) => (
                        <div
                          key={proveedor.id}
                          onClick={() => {
                            setProveedorSearchText(proveedor.nombre);
                            setProveedorFilter(proveedor.id.toString());
                            setShowProveedorDropdown(false);
                          }}
                          className={`px-4 py-2.5 cursor-pointer transition-colors ${
                            index === selectedProveedorIndex 
                              ? 'bg-cyan-100 text-cyan-900 font-semibold' 
                              : 'hover:bg-cyan-50 text-gray-700'
                          }`}
                        >
                          {proveedor.nombre}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="bg-gradient-to-br from-teal-50 to-teal-100 border-2 border-teal-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow">
                <label className="block text-sm font-bold text-teal-900 mb-2 flex items-center space-x-2">
                  <Building2 className="w-4 h-4" />
                  <span>Seleccionar Proveedor</span>
                </label>
                <select
                  value={proveedorFilter}
                  onChange={(e) => setProveedorFilter(e.target.value)}
                  className="w-full px-4 py-2.5 border-2 border-teal-300 rounded-lg focus:ring-2 focus:ring-teal-500 font-semibold bg-white"
                >
                  <option value="">🏢 Todos los proveedores</option>
                  {proveedores.map(p => (
                    <option key={p.id} value={p.id.toString()}>{p.nombre}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Botones de búsqueda y limpiar filtros */}
            <div className="flex justify-end gap-3">
              <button
                onClick={loadCuentasPorPagar}
                disabled={isLoadingCuentas}
                className={`group relative overflow-hidden flex items-center space-x-3 px-8 py-3.5 bg-gradient-to-r from-blue-500 via-cyan-500 to-blue-600 text-white rounded-xl hover:from-blue-600 hover:via-cyan-600 hover:to-blue-700 transition-all shadow-lg hover:shadow-2xl transform hover:scale-105 font-bold text-lg border-2 border-white/30 ${isLoadingCuentas ? 'opacity-75 cursor-not-allowed' : ''}`}
              >
                <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/30 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                {isLoadingCuentas ? (
                  <>
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white relative z-10"></div>
                    <span className="relative z-10">BUSCANDO...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-6 h-6 relative z-10" />
                    <span className="relative z-10">BUSCAR</span>
                  </>
                )}
              </button>
              
              {(vencimientoFilter !== 'todas' || proveedorFilter || proveedorSearchText || cuentaFilter !== 'todas') && (
                <button
                  onClick={() => {
                    setCuentaFilter('todas');
                    setVencimientoFilter('todas');
                    setProveedorFilter('');
                    setProveedorSearchText('');
                    loadCuentasPorPagar();
                  }}
                  className="group relative overflow-hidden flex items-center space-x-3 px-8 py-3.5 bg-gradient-to-r from-red-500 via-orange-500 to-red-600 text-white rounded-xl hover:from-red-600 hover:via-orange-600 hover:to-red-700 transition-all shadow-lg hover:shadow-2xl transform hover:scale-105 font-bold text-lg border-2 border-white/30"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/30 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                  <XCircle className="w-6 h-6 relative z-10" />
                  <span className="relative z-10">LIMPIAR FILTROS</span>
                </button>
              )}
            </div>
        </div>
      )}

      {/* Sub-tabs for Cuentas por Pagar - Professional Dynamic Design */}
      <div className="mb-4 w-[80%] mx-auto">
        <div className="grid grid-cols-3 gap-3">
          {/* Facturas por Pagar Tab */}
          <button
            onClick={() => {
              setShowProveedorList(false);
              setShowCuentasPersonales(false);
            }}
            className={`group relative overflow-hidden rounded-xl p-4 transition-all duration-300 transform hover:scale-[1.02] ${
              !showProveedorList && !showCuentasPersonales
                ? 'bg-gradient-to-br from-blue-500 via-cyan-500 to-teal-600 text-white shadow-lg shadow-blue-500/30 ring-2 ring-blue-400/50'
                : 'bg-white hover:bg-gradient-to-br hover:from-blue-50 hover:to-cyan-50 text-gray-600 hover:text-blue-700 shadow-md hover:shadow-lg border border-gray-200 hover:border-blue-300'
            }`}
          >
            <div className={`absolute inset-0 bg-gradient-to-r from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${!showProveedorList ? 'opacity-30' : ''}`}></div>
            <div className="relative flex flex-col items-center space-y-2">
              <div className={`p-2 rounded-lg ${!showProveedorList ? 'bg-white/20' : 'bg-blue-100 group-hover:bg-blue-200'} transition-colors`}>
                <FileText className={`w-5 h-5 ${!showProveedorList ? 'text-white' : 'text-blue-600'}`} />
              </div>
              <span className="font-semibold text-sm text-center leading-tight">Facturas por Pagar</span>
              {!showProveedorList && (
                <div className="absolute -bottom-1 left-1/2 transform -translate-x-1/2 w-8 h-1 bg-white/60 rounded-full"></div>
              )}
            </div>
          </button>

          {/* Proveedores Tab */}
          <button
            onClick={() => {
              setShowProveedorList(true);
              setShowCuentasPersonales(false);
            }}
            className={`group relative overflow-hidden rounded-xl p-4 transition-all duration-300 transform hover:scale-[1.02] ${
              showProveedorList
                ? 'bg-gradient-to-br from-green-500 via-emerald-500 to-teal-600 text-white shadow-lg shadow-green-500/30 ring-2 ring-green-400/50'
                : 'bg-white hover:bg-gradient-to-br hover:from-green-50 hover:to-emerald-50 text-gray-600 hover:text-green-700 shadow-md hover:shadow-lg border border-gray-200 hover:border-green-300'
            }`}
          >
            <div className={`absolute inset-0 bg-gradient-to-r from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${showProveedorList ? 'opacity-30' : ''}`}></div>
            <div className="relative flex flex-col items-center space-y-2">
              <div className={`p-2 rounded-lg ${showProveedorList ? 'bg-white/20' : 'bg-green-100 group-hover:bg-green-200'} transition-colors`}>
                <Building2 className={`w-5 h-5 ${showProveedorList ? 'text-white' : 'text-green-600'}`} />
              </div>
              <span className="font-semibold text-sm text-center leading-tight">Proveedores</span>
              {showProveedorList && (
                <div className="absolute -bottom-1 left-1/2 transform -translate-x-1/2 w-8 h-1 bg-white/60 rounded-full"></div>
              )}
            </div>
          </button>

          {/* Cuentas Personales Tab */}
          <button
            onClick={() => setShowCuentasPersonales(true)}
            className={`group relative overflow-hidden rounded-xl p-4 transition-all duration-300 transform hover:scale-[1.02] ${
              showCuentasPersonales
                ? 'bg-gradient-to-br from-cyan-500 via-blue-500 to-indigo-600 text-white shadow-lg shadow-cyan-500/30 ring-2 ring-cyan-400/50'
                : 'bg-white hover:bg-gradient-to-br hover:from-cyan-50 hover:to-blue-50 text-gray-600 hover:text-cyan-700 shadow-md hover:shadow-lg border border-gray-200 hover:border-cyan-300'
            }`}
          >
            <div className={`absolute inset-0 bg-gradient-to-r from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${showCuentasPersonales ? 'opacity-30' : ''}`}></div>
            <div className="relative flex flex-col items-center space-y-2">
              <div className={`p-2 rounded-lg ${showCuentasPersonales ? 'bg-white/20' : 'bg-cyan-100 group-hover:bg-cyan-200'} transition-colors`}>
                <Wallet className={`w-5 h-5 ${showCuentasPersonales ? 'text-white' : 'text-cyan-600'}`} />
              </div>
              <span className="font-semibold text-sm text-center leading-tight">Cuentas Personales</span>
              {showCuentasPersonales && (
                <div className="absolute -bottom-1 left-1/2 transform -translate-x-1/2 w-8 h-1 bg-white/60 rounded-full"></div>
              )}
            </div>
          </button>
        </div>
      </div>

      {/* Cuentas Personales View */}
      {showCuentasPersonales ? (
        <CuentasPersonales onBack={() => setShowCuentasPersonales(false)} />
      ) : (
        <>
      {/* Resultado de filtros */}
      {!showProveedorList && cuentasPorPagar.length > 0 && (
        <div className="bg-white rounded-lg shadow-md p-4 w-[80%] mx-auto">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Filter className="w-4 h-4 text-gray-600" />
              <span className="text-sm font-semibold text-gray-900">
                Mostrando {cuentasPorPagar.length} {cuentasPorPagar.length === 1 ? 'factura' : 'facturas'}
              </span>
            </div>
            {(vencimientoFilter !== 'todas' || cuentaFilter !== 'todas' || proveedorFilter || proveedorSearchText) && (
              <div className="flex items-center space-x-2">
                <span className="text-xs text-gray-600">Filtros activos:</span>
                {cuentaFilter !== 'todas' && (
                  <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-semibold">
                    {cuentaFilter === 'pendiente' ? 'Pendientes' : 'Pagadas'}
                  </span>
                )}
                {vencimientoFilter !== 'todas' && (
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                    vencimientoFilter === 'vencidas' ? 'bg-red-100 text-red-700' :
                    vencimientoFilter === 'por_vencer' ? 'bg-yellow-100 text-yellow-700' :
                    vencimientoFilter === 'pendientes' ? 'bg-purple-100 text-purple-700' :
                    'bg-green-100 text-green-700'
                  }`}>
                    {vencimientoFilter === 'vencidas' ? '🔴 Vencidas' :
                     vencimientoFilter === 'por_vencer' ? '🟡 Por vencer' :
                     vencimientoFilter === 'pendientes' ? '🟣 Pendientes' :
                     '🟢 Pagadas'}
                  </span>
                )}
                {proveedorSearchText && (
                  <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded-full text-xs font-semibold">
                    🔍 "{proveedorSearchText}"
                  </span>
                )}
                {proveedorFilter && (
                  <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded-full text-xs font-semibold">
                    {proveedores.find(p => p.id.toString() === proveedorFilter)?.nombre}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Proveedores pagination */}
      {showProveedorList && proveedores.length > 0 && (
        <div className="w-[80%] mx-auto">
        <PaginationControls
          currentPage={proveedoresPage}
          totalPages={proveedoresTotalPages}
          totalItems={proveedores.length}
          itemsPerPage={proveedoresPerPage}
          onPageChange={setProveedoresPage}
          onItemsPerPageChange={setProveedoresPerPage}
        />
        </div>
      )}

      {/* Proveedores List */}
      {showProveedorList && (
        proveedores.length > 0 ? (
          <div className="bg-white rounded-lg shadow-md overflow-hidden w-[80%] mx-auto">
            <table className="w-full">
              <thead className="bg-purple-600 text-white">
                <tr>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Tipo</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Nombre / Razón Social</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">NIT</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Teléfono</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Email</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {paginatedProveedores.map(proveedor => (
                  <tr key={proveedor.id} className={`hover:bg-gray-50 ${proveedor.tipo === 'servicio_publico' ? 'bg-blue-50' : ''}`}>
                    <td className="px-4 py-3">
                      {proveedor.tipo === 'servicio_publico' ? (
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800">
                          ⚡ Servicio
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">
                          🏢 Proveedor
                        </span>
                      )}
                      {proveedor.categoria && (
                        <div className="text-xs text-gray-600 mt-1">{proveedor.categoria}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-gray-900">{proveedor.nombre}</td>
                    <td className="px-4 py-3 text-gray-700">{proveedor.nit || '-'}</td>
                    <td className="px-4 py-3 text-gray-700">{proveedor.telefono || '-'}</td>
                    <td className="px-4 py-3 text-gray-700">{proveedor.email || '-'}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center space-x-2">
                        <button
                          onClick={() => {
                            setEditingProveedor(proveedor);
                            setProveedorFormData({
                              nombre: proveedor.nombre,
                              nit: proveedor.nit || '',
                              telefono: proveedor.telefono || '',
                              email: proveedor.email || '',
                              direccion: proveedor.direccion || '',
                              observaciones: proveedor.observaciones || '',
                              tipo: proveedor.tipo || 'proveedor',
                              categoria: proveedor.categoria || ''
                            });
                            setShowProveedorForm(true);
                          }}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Editar"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteProveedor(proveedor.id)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Eliminar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-md p-12 text-center w-[80%] mx-auto">
            <Building2 className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-gray-900 mb-2">No hay proveedores registrados</h3>
            <p className="text-gray-600">Crea tu primer proveedor para comenzar</p>
          </div>
        )
      )}

      {/* Cuentas pagination */}
      {!showProveedorList && cuentasPorPagar.length > 0 && (
        <div className="w-[80%] mx-auto">
          <PaginationControls
            currentPage={cuentasPage}
            totalPages={cuentasTotalPages}
            totalItems={cuentasPorPagar.length}
            itemsPerPage={cuentasPerPage}
            onPageChange={setCuentasPage}
            onItemsPerPageChange={setCuentasPerPage}
          />
        </div>
      )}

      {/* Cuentas table */}
      {!showProveedorList && cuentasPorPagar.length > 0 ? (
        <div className="bg-white rounded-lg shadow-md overflow-x-auto w-[80%] mx-auto">
          <table className="w-full">
            <thead className="bg-orange-600 text-white">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-semibold">Fecha</th>
                <th className="px-4 py-3 text-left text-sm font-semibold">Proveedor</th>
                <th className="px-4 py-3 text-left text-sm font-semibold">No. Factura</th>
                <th className="px-4 py-3 text-left text-sm font-semibold">Concepto</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">Valor</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">Abonado</th>
                <th className="px-4 py-3 text-right text-sm font-semibold">Saldo</th>
                <th className="px-4 py-3 text-center text-sm font-semibold">Plazo</th>
                <th className="px-4 py-3 text-center text-sm font-semibold">Días Restantes</th>
                <th className="px-4 py-3 text-center text-sm font-semibold">Vencimiento</th>
                <th className="px-4 py-3 text-center text-sm font-semibold">Estado</th>
                <th className="px-4 py-3 text-center text-sm font-semibold w-32">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {paginatedCuentas.map(cuenta => {
                const proveedor = proveedores.find(p => p.id === cuenta.proveedor_id);
                const diasVencimiento = Math.ceil((new Date(cuenta.fecha_vencimiento).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
                const vencida = diasVencimiento < 0 && cuenta.estado === 'pendiente';
                const proximaVencer = diasVencimiento <= 7 && diasVencimiento >= 0 && cuenta.estado === 'pendiente';

                return (
                  <tr key={cuenta.id} className={`hover:bg-gray-50 ${vencida ? 'bg-red-50' : proximaVencer ? 'bg-yellow-50' : ''}`}>
                    <td className="px-4 py-3 text-gray-700">{formatDate(cuenta.fecha_registro)}</td>
                    <td className="px-4 py-3 text-gray-900">{proveedor?.nombre || 'N/A'}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-gray-700">{cuenta.numero_factura}</td>
                    <td className="px-4 py-3 text-gray-700">{cuenta.concepto}</td>
                    <td className="px-4 py-3 text-right font-bold text-green-700">{formatCurrency(cuenta.valor_total)}</td>
                    <td className="px-4 py-3 text-right text-blue-600">{formatCurrency(cuenta.monto_abonado || 0)}</td>
                    <td className="px-4 py-3 text-right font-bold text-purple-700">{formatCurrency((cuenta.valor_total || 0) - (cuenta.monto_abonado || 0))}</td>
                    <td className="px-4 py-3 text-center text-gray-600">{cuenta.forma_pago} días</td>
                    <td className="px-4 py-3 text-center">
                      {cuenta.estado === 'pagada' ? (
                        <span className="text-gray-400 font-medium">-</span>
                      ) : diasVencimiento < 0 ? (
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-bold bg-red-100 text-red-700">
                          Vencida {Math.abs(diasVencimiento)} días
                        </span>
                      ) : (
                        <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-bold ${
                          diasVencimiento <= 7 
                            ? 'bg-yellow-100 text-yellow-700' 
                            : 'bg-blue-100 text-blue-700'
                        }`}>
                          Faltan {diasVencimiento} días
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`${vencida ? 'text-red-600 font-bold' : proximaVencer ? 'text-yellow-600 font-semibold' : 'text-gray-700'}`}>
                        {formatDate(cuenta.fecha_vencimiento)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {cuenta.estado === 'pagada' ? (
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700">
                          <CheckCircle className="w-3 h-3 mr-1" />
                          Pagada
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-yellow-100 text-yellow-700">
                          <XCircle className="w-3 h-3 mr-1" />
                          Pendiente
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 w-32">
                      <div className="flex flex-col items-center justify-center space-y-1 w-full">
                        {cuenta.estado === 'pendiente' && (
                          <>
                            <button
                              onClick={() => handleMarcarPagada(cuenta.id)}
                              className="w-full px-3 py-1.5 text-xs font-semibold text-white bg-green-600 hover:bg-green-700 rounded-lg transition-colors shadow-sm"
                              title="Cancelar"
                            >
                              CANCELAR
                            </button>
                            <button
                              onClick={() => {
                                setAbonoFormData({ cuentaId: cuenta.id, montoAbono: '' });
                                setShowAbonoForm(true);
                              }}
                              className="w-full px-3 py-1.5 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-lg transition-colors shadow-sm"
                              title="Agregar abono"
                            >
                              ABONO
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => {
                            setEditingCuenta(cuenta);
                            setFormData({
                              proveedor_id: cuenta.proveedor_id.toString(),
                              fecha_registro: cuenta.fecha_registro,
                              numero_factura: cuenta.numero_factura,
                              concepto: cuenta.concepto,
                              valor_total: cuenta.valor_total.toString(),
                              monto_abonado: cuenta.monto_abonado?.toString() || '0',
                              forma_pago: cuenta.forma_pago,
                              fecha_vencimiento: cuenta.fecha_vencimiento,
                              estado: cuenta.estado,
                              fecha_pago: cuenta.fecha_pago || '',
                              es_recurrente: cuenta.es_recurrente || false,
                              frecuencia_dias: cuenta.frecuencia_dias || 30,
                              recordatorio_dias: cuenta.recordatorio_dias || 7
                            });
                            setValorTotalDisplay(cuenta.valor_total.toLocaleString('es-CO'));
                            setManualVencimiento(false);
                            setShowCuentaForm(true);
                          }}
                          className="w-full px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-sm"
                          title="Editar"
                        >
                          EDITAR
                        </button>
                        <button
                          onClick={() => handleDeleteCuenta(cuenta.id)}
                          className="w-full px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors shadow-sm"
                          title="Eliminar"
                        >
                          ELIMINAR
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : !showProveedorList && (
        <div className="bg-white rounded-lg shadow-md p-12 text-center w-[80%] mx-auto">
          <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-gray-900 mb-2">No hay cuentas por pagar</h3>
          <p className="text-gray-600">Registra tu primera factura para comenzar</p>
        </div>
      )}

      {/* Cuenta Form Modal */}
      {showCuentaForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 p-4 pt-8">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-4">
                {editingCuenta ? 'Editar Cuenta' : 'Registrar Factura'}
              </h3>
              
              {duplicateError && (
                <div className="mb-4 p-4 bg-red-50 border-2 border-red-500 rounded-lg animate-pulse">
                  <div className="flex items-center space-x-3">
                    <div className="flex-shrink-0">
                      <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                    </div>
                    <div className="flex-1">
                      <h4 className="text-lg font-bold text-red-900">⚠️ ESTA FACTURA YA EXISTE</h4>
                      <p className="text-sm text-red-800 mt-1">Este proveedor ya tiene una factura registrada con el mismo número</p>
                    </div>
                    <button
                      onClick={() => setDuplicateError(false)}
                      className="flex-shrink-0 text-red-600 hover:text-red-800 transition-colors"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </div>
              )}
              
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Fecha de Registro</label>
                    <input
                      type="date"
                      value={formData.fecha_registro}
                      onChange={(e) => setFormData({ ...formData, fecha_registro: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Proveedor</label>
                    <select
                      value={formData.proveedor_id}
                      onChange={(e) => setFormData({ ...formData, proveedor_id: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                      required
                    >
                      <option value="">Seleccione...</option>
                      {proveedores.map(p => (
                        <option key={p.id} value={p.id}>{p.nombre}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Número de Factura</label>
                    <input
                      type="text"
                      value={formData.numero_factura}
                      onChange={(e) => setFormData({ ...formData, numero_factura: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                      required
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Valor Total</label>
                    <input
                      type="text"
                      value={valorTotalDisplay}
                      onChange={(e) => {
                        const value = e.target.value.replace(/\D/g, '');
                        setFormData({ ...formData, valor_total: value });
                        const formatted = value ? parseInt(value).toLocaleString('es-CO') : '';
                        setValorTotalDisplay(formatted);
                      }}
                      onBlur={(e) => {
                        const value = e.target.value.replace(/\D/g, '');
                        const formatted = value ? parseInt(value).toLocaleString('es-CO') : '';
                        setValorTotalDisplay(formatted);
                      }}
                      placeholder="Ej: 20.000"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Monto Abonado</label>
                    <input
                      type="text"
                      value={formData.monto_abonado ? parseInt(formData.monto_abonado).toLocaleString('es-CO') : ''}
                      onChange={(e) => {
                        const value = e.target.value.replace(/\D/g, '');
                        setFormData({ ...formData, monto_abonado: value });
                      }}
                      placeholder="Ej: 10.000"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Concepto / Descripción</label>
                  <input
                    type="text"
                    value={formData.concepto}
                    onChange={(e) => setFormData({ ...formData, concepto: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Forma de Pago / Plazo</label>
                  <select
                    value={formData.forma_pago}
                    onChange={(e) => {
                      setFormData({ ...formData, forma_pago: e.target.value });
                      // Al cambiar el plazo, desactivar modo manual para recalcular
                      setManualVencimiento(false);
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                  >
                    <option value="Contado">Contado</option>
                    <option value="30">30 días</option>
                    <option value="60">60 días</option>
                    <option value="90">90 días</option>
                  </select>
                </div>

                {/* Modo de cálculo de vencimiento */}
                <div className="border-2 border-orange-200 rounded-lg p-4 bg-orange-50">
                  <label className="block text-sm font-bold text-gray-900 mb-3">
                    Cálculo de Fecha de Vencimiento
                  </label>
                  
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <button
                      type="button"
                      onClick={() => setManualVencimiento(false)}
                      className={`px-4 py-3 rounded-lg font-medium transition-all ${
                        !manualVencimiento
                          ? 'bg-orange-600 text-white shadow-md'
                          : 'bg-white text-gray-700 border-2 border-gray-300 hover:border-orange-400'
                      }`}
                    >
                      <div className="flex items-center justify-center space-x-2">
                        <Clock className="w-4 h-4" />
                        <span>Automático</span>
                      </div>
                      {!manualVencimiento && (
                        <p className="text-xs mt-1 opacity-90">Activo</p>
                      )}
                    </button>
                    
                    <button
                      type="button"
                      onClick={() => setManualVencimiento(true)}
                      className={`px-4 py-3 rounded-lg font-medium transition-all ${
                        manualVencimiento
                          ? 'bg-purple-600 text-white shadow-md'
                          : 'bg-white text-gray-700 border-2 border-gray-300 hover:border-purple-400'
                      }`}
                    >
                      <div className="flex items-center justify-center space-x-2">
                        <Calendar className="w-4 h-4" />
                        <span>Manual</span>
                      </div>
                      {manualVencimiento && (
                        <p className="text-xs mt-1 opacity-90">Activo</p>
                      )}
                    </button>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Fecha de Vencimiento
                    </label>
                    <input
                      type="date"
                      value={formData.fecha_vencimiento || ''}
                      onChange={(e) => setFormData({ ...formData, fecha_vencimiento: e.target.value })}
                      readOnly={!manualVencimiento}
                      disabled={!manualVencimiento}
                      className={`w-full px-3 py-2 border-2 rounded-lg focus:ring-2 transition-colors ${
                        manualVencimiento 
                          ? 'bg-white text-gray-900 cursor-text border-purple-300 focus:ring-purple-500 focus:border-purple-500' 
                          : 'bg-gray-100 text-gray-600 cursor-not-allowed border-gray-200'
                      }`}
                    />
                    
                    {!manualVencimiento ? (
                      <div className="mt-2 p-2 bg-blue-50 border border-blue-200 rounded text-xs text-blue-800">
                        <strong>Automático:</strong> Se calcula sumando el plazo ({formData.forma_pago === 'Contado' ? '0' : formData.forma_pago} días) a la fecha de registro
                      </div>
                    ) : (
                      <div className="mt-2 p-2 bg-purple-50 border border-purple-200 rounded text-xs text-purple-800">
                        <strong>Manual:</strong> Puede editar la fecha libremente según sus necesidades
                      </div>
                    )}
                  </div>
                </div>

                {editingCuenta && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Estado</label>
                      <select
                        value={formData.estado}
                        onChange={(e) => setFormData({ ...formData, estado: e.target.value as any })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                      >
                        <option value="pendiente">Pendiente</option>
                        <option value="pagada">Pagada</option>
                      </select>
                    </div>
                    
                    {formData.estado === 'pagada' && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Fecha de Pago</label>
                        <input
                          type="date"
                          value={formData.fecha_pago}
                          onChange={(e) => setFormData({ ...formData, fecha_pago: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={() => {
                    setShowCuentaForm(false);
                    setEditingCuenta(null);
                    setManualVencimiento(false);
                    setValorTotalDisplay('');
                    setDuplicateError(false);
                    setFormData({
                      proveedor_id: '',
                      fecha_registro: new Date().toISOString().split('T')[0],
                      numero_factura: '',
                      concepto: '',
                      valor_total: '',
                      monto_abonado: '',
                      forma_pago: '30',
                      fecha_vencimiento: '',
                      estado: 'pendiente',
                      fecha_pago: '',
                      es_recurrente: false,
                      frecuencia_dias: 30,
                      recordatorio_dias: 7
                    });
                  }}
                  className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSaveCuenta}
                  className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                >
                  {editingCuenta ? 'Actualizar' : 'Guardar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Abono Form Modal */}
      {showAbonoForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 p-4 pt-8">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <h3 className="text-xl font-bold text-purple-900 mb-4">Agregar Abono</h3>
              
              {(() => {
                const cuenta = cuentasPorPagar.find(c => c.id === abonoFormData.cuentaId);
                if (!cuenta) return null;
                
                const saldoPendiente = cuenta.valor_total - (cuenta.monto_abonado || 0);
                
                return (
                  <div className="space-y-4">
                    <div className="p-4 bg-purple-50 border border-purple-200 rounded-lg">
                      <div className="text-sm text-purple-800 space-y-2">
                        <div className="flex justify-between">
                          <span className="font-medium">Proveedor:</span>
                          <span>{cuenta.proveedor_nombre}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-medium">Concepto:</span>
                          <span>{cuenta.concepto}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-medium">Valor Total:</span>
                          <span className="font-bold">{formatCurrency(cuenta.valor_total)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-medium">Abonado:</span>
                          <span>{formatCurrency(cuenta.monto_abonado || 0)}</span>
                        </div>
                        <div className="flex justify-between border-t border-purple-300 pt-2 mt-2">
                          <span className="font-bold">Saldo Pendiente:</span>
                          <span className="font-bold text-purple-900">{formatCurrency(saldoPendiente)}</span>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Monto del Abono
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={abonoFormData.montoAbono}
                        onChange={(e) => setAbonoFormData({ ...abonoFormData, montoAbono: e.target.value })}
                        placeholder="0.00"
                        className="w-full px-3 py-2 border-2 border-purple-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                      />
                      <p className="mt-1 text-xs text-gray-500">
                        Máximo: {formatCurrency(saldoPendiente)}
                      </p>
                    </div>

                    <div className="flex justify-end space-x-3 mt-6">
                      <button
                        onClick={() => {
                          setShowAbonoForm(false);
                          setAbonoFormData({ cuentaId: 0, montoAbono: '' });
                        }}
                        className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                      >
                        Cancelar
                      </button>
                      <button
                        onClick={handleSaveAbono}
                        className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
                      >
                        Guardar Abono
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Proveedor Form Modal */}
      {showProveedorForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 p-4 pt-8">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full">
            <div className="p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-4">
                {editingProveedor ? 'Editar Proveedor/Servicio' : 'Nuevo Proveedor/Servicio'}
              </h3>
              
              <div className="space-y-4">
                {/* Tipo y Categoría */}
                <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-300 rounded-lg p-4">
                  <h4 className="text-sm font-bold text-blue-900 mb-3">Tipo de Registro</h4>
                  <div className="grid grid-cols-2 gap-4 mb-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Tipo</label>
                      <select
                        value={proveedorFormData.tipo}
                        onChange={(e) => {
                          setProveedorFormData({ ...proveedorFormData, tipo: e.target.value, categoria: '' });
                        }}
                        className="w-full px-3 py-2 border-2 border-blue-400 rounded-lg focus:ring-2 focus:ring-blue-500 font-semibold"
                      >
                        <option value="proveedor">🏢 Proveedor Regular</option>
                        <option value="servicio_publico">⚡ Servicio Público</option>
                        <option value="personal">👤 Cuenta Personal</option>
                      </select>
                    </div>
                    
                    {proveedorFormData.tipo === 'servicio_publico' && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Categoría</label>
                        <select
                          value={proveedorFormData.categoria}
                          onChange={(e) => {
                            const categoria = e.target.value;
                            setProveedorFormData({ 
                              ...proveedorFormData, 
                              categoria,
                              nombre: categoria || proveedorFormData.nombre
                            });
                          }}
                          className="w-full px-3 py-2 border-2 border-blue-400 rounded-lg focus:ring-2 focus:ring-blue-500 font-semibold"
                        >
                          <option value="">Seleccione categoría...</option>
                          <option value="💡 Energía Eléctrica">💡 Energía Eléctrica</option>
                          <option value="💧 Acueducto">💧 Acueducto</option>
                          <option value="🔥 Gas Natural">🔥 Gas Natural</option>
                          <option value="📡 Internet">📡 Internet</option>
                          <option value="📱 Telefonía">📱 Telefonía</option>
                          <option value="📺 Televisión">📺 Televisión</option>
                          <option value="🏠 Arriendo">🏠 Arriendo</option>
                          <option value="🏫 Educación">🏫 Educación</option>
                          <option value="🚗 Transporte">🚗 Transporte</option>
                          <option value="📋 Otro Servicio">📋 Otro Servicio</option>
                        </select>
                      </div>
                    )}
                    
                    {proveedorFormData.tipo === 'personal' && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Categoría</label>
                        <select
                          value={proveedorFormData.categoria}
                          onChange={(e) => {
                            const categoria = e.target.value;
                            setProveedorFormData({ 
                              ...proveedorFormData, 
                              categoria,
                              nombre: categoria || proveedorFormData.nombre
                            });
                          }}
                          className="w-full px-3 py-2 border-2 border-blue-400 rounded-lg focus:ring-2 focus:ring-blue-500 font-semibold"
                        >
                          <option value="">Seleccione categoría...</option>
                          <option value="💳 Tarjeta de Crédito">💳 Tarjeta de Crédito</option>
                          <option value="💰 Préstamo Personal">💰 Préstamo Personal</option>
                          <option value="🏥 Gastos Médicos">🏥 Gastos Médicos</option>
                          <option value="🎓 Educación Personal">🎓 Educación Personal</option>
                          <option value="🏋️ Gimnasio/Deporte">🏋️ Gimnasio/Deporte</option>
                          <option value="🚗 Vehículo Personal">🚗 Vehículo Personal</option>
                          <option value="🏡 Hipoteca">🏡 Hipoteca</option>
                          <option value="📱 Celular Personal">📱 Celular Personal</option>
                          <option value="👤 Otro Gasto Personal">👤 Otro Gasto Personal</option>
                        </select>
                      </div>
                    )}
                  </div>
                  
                  {proveedorFormData.tipo === 'servicio_publico' && (
                    <div className="bg-yellow-50 border border-yellow-300 rounded p-2 text-xs text-yellow-800">
                      <strong>💡 Sugerencia:</strong> Los servicios públicos son ideales para facturas recurrentes mensuales. 
                      La categoría se usará automáticamente como nombre si no especifica otro.
                    </div>
                  )}
                  
                  {proveedorFormData.tipo === 'personal' && (
                    <div className="bg-blue-50 border border-blue-300 rounded p-2 text-xs text-blue-800">
                      <strong>👤 Cuentas Personales:</strong> Use este tipo para gestionar gastos y obligaciones personales separadas de las cuentas comerciales. 
                      La categoría se usará automáticamente como nombre si no especifica otro.
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Nombre / Razón Social {(proveedorFormData.tipo === 'servicio_publico' || proveedorFormData.tipo === 'personal') ? '(opcional)' : '*'}
                    </label>
                    <input
                      type="text"
                      value={proveedorFormData.nombre}
                      onChange={(e) => setProveedorFormData({ ...proveedorFormData, nombre: e.target.value })}
                      placeholder={proveedorFormData.categoria || (proveedorFormData.tipo === 'personal' ? 'Ej: Banco, EPS, Tarjeta...' : 'Ej: EPM, Claro, Gas Natural...')}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      required={(proveedorFormData.tipo !== 'servicio_publico' && proveedorFormData.tipo !== 'personal') || !proveedorFormData.categoria}
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">NIT / CC</label>
                    <input
                      type="text"
                      value={proveedorFormData.nit}
                      onChange={(e) => setProveedorFormData({ ...proveedorFormData, nit: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Teléfono</label>
                    <input
                      type="tel"
                      value={proveedorFormData.telefono}
                      onChange={(e) => setProveedorFormData({ ...proveedorFormData, telefono: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                    <input
                      type="email"
                      value={proveedorFormData.email}
                      onChange={(e) => setProveedorFormData({ ...proveedorFormData, email: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Dirección</label>
                  <input
                    type="text"
                    value={proveedorFormData.direccion}
                    onChange={(e) => setProveedorFormData({ ...proveedorFormData, direccion: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Observaciones</label>
                  <textarea
                    value={proveedorFormData.observaciones}
                    onChange={(e) => setProveedorFormData({ ...proveedorFormData, observaciones: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                    rows={3}
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={() => {
                    setShowProveedorForm(false);
                    setEditingProveedor(null);
                    setProveedorFormData({
                      nombre: '',
                      nit: '',
                      telefono: '',
                      email: '',
                      direccion: '',
                      observaciones: '',
                      tipo: 'proveedor',
                      categoria: ''
                    });
                  }}
                  className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSaveProveedor}
                  disabled={proveedorFormData.tipo === 'servicio_publico' ? (!proveedorFormData.nombre && !proveedorFormData.categoria) : !proveedorFormData.nombre}
                  className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
                >
                  {editingProveedor ? 'Actualizar' : 'Guardar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}

// NominaView Component
function NominaView({ formatCurrency }: { formatCurrency: (amount: number) => string }) {
  const [users, setUsers] = useState<{ id: number; name: string; phone?: string; cedula?: string; is_admin?: boolean; is_active?: boolean; salario_mensual?: number; auxilio_transporte?: number; bonificacion?: number; banco?: string; tipo_cuenta?: string; numero_cuenta?: string; mostrar_en_nomina?: boolean }[]>([]);
  const [showHiddenUsers, setShowHiddenUsers] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState<'current' | 'previous'>('current');
  const [editingUser, setEditingUser] = useState<{ id: number; name: string; phone?: string; cedula?: string; is_admin?: boolean; is_active?: boolean; salario_mensual?: number; auxilio_transporte?: number; bonificacion?: number; banco?: string; tipo_cuenta?: string; numero_cuenta?: string } | null>(null);
  const [editForm, setEditForm] = useState({ salario_mensual: '', auxilio_transporte: '', bonificacion: '', banco: '', tipo_cuenta: '', numero_cuenta: '' });
  const [saving, setSaving] = useState(false);
  const [extrasData, setExtrasData] = useState<Record<number, { extraDayHours: number; extraNightHours: number; valorExtraDiurnas: number; valorExtraNocturnas: number; totalExtras: number }>>({});
  const [generatingPdfFor, setGeneratingPdfFor] = useState<number | null>(null);
  const [loadingExtras, setLoadingExtras] = useState(false);
  const [recalculatingExtras, setRecalculatingExtras] = useState(false);
  const [saludPorcentaje, setSaludPorcentaje] = useState(4);
  const [pensionPorcentaje, setPensionPorcentaje] = useState(4);
  
  // Get Colombia date
  const getColombiaDate = (): Date => {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const parts = formatter.formatToParts(new Date());
    const getPart = (type: string) => parts.find(p => p.type === type)?.value || '0';
    return new Date(
      parseInt(getPart('year')),
      parseInt(getPart('month')) - 1,
      parseInt(getPart('day')),
      parseInt(getPart('hour')),
      parseInt(getPart('minute')),
      parseInt(getPart('second'))
    );
  };

  // Calculate fortnight dates
  const getFortnightDates = (period: 'current' | 'previous') => {
    const today = getColombiaDate();
    const day = today.getDate();
    let startDate: Date, endDate: Date;
    
    if (period === 'current') {
      if (day <= 15) {
        startDate = new Date(today.getFullYear(), today.getMonth(), 1);
        endDate = new Date(today.getFullYear(), today.getMonth(), 15);
      } else {
        startDate = new Date(today.getFullYear(), today.getMonth(), 16);
        endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      }
    } else {
      if (day <= 15) {
        const prevMonth = new Date(today.getFullYear(), today.getMonth() - 1, 16);
        startDate = prevMonth;
        endDate = new Date(today.getFullYear(), today.getMonth(), 0);
      } else {
        startDate = new Date(today.getFullYear(), today.getMonth(), 1);
        endDate = new Date(today.getFullYear(), today.getMonth(), 15);
      }
    }
    
    return { startDate, endDate };
  };

  const formatDateForApi = (d: Date) => d.toISOString().split('T')[0];

  useEffect(() => {
    loadUsers();
    loadNominaSettings();
  }, []);
  
  // Separate effect to handle auto-refresh when switching to Nómina view
  useEffect(() => {
    // Solo LEER los datos que Jornada Laboral ya guardó automáticamente
    // NO recalcular nada aquí
    const timer = setTimeout(() => {
      if (users.length > 0) {
        loadExtrasData();
      }
    }, 100);
    
    return () => clearTimeout(timer);
  }, [selectedPeriod]);
  
  const loadNominaSettings = async () => {
    try {
      const response = await fetch('/api/settings');
      if (response.ok) {
        const data = await response.json();
        setSaludPorcentaje(data.salud_porcentaje ?? 4);
        setPensionPorcentaje(data.pension_porcentaje ?? 4);
      }
    } catch (error) {
      console.error('Error loading nomina settings:', error);
    }
  };
  
  useEffect(() => {
    if (users.length > 0) {
      loadExtrasData();
    }
  }, [selectedPeriod, users]);

  const loadUsers = async () => {
    try {
      const response = await fetch('/api/users');
      if (response.ok) {
        let data = await response.json();
        data = data.filter((u: any) => u.is_active);
        
        // Check if Operario CTP has jornadas and add them to the list
        const ctpCheckResponse = await fetch('/api/nomina/check-operario-ctp');
        if (ctpCheckResponse.ok) {
          const ctpData = await ctpCheckResponse.json();
          if (ctpData.hasJornadas) {
            // Add Operario CTP to the users list
            data.push({
              id: -1,
              name: ctpData.name || 'Operario CTP',
              cedula: 'N/A',
              is_active: true,
              is_admin: false,
              salario_mensual: 0,
              auxilio_transporte: 0,
              bonificacion: 0,
              mostrar_en_nomina: true
            });
          }
        }
        
        setUsers(data);
      }
    } catch (error) {
      console.error('Error loading users:', error);
    } finally {
      setLoading(false);
    }
  };

  const visibleUsers = showHiddenUsers 
    ? users 
    : users.filter(u => u.mostrar_en_nomina !== false);

  const hiddenUsersCount = users.filter(u => u.mostrar_en_nomina === false).length;
  
  // Format hours as "Xh Ym" (matches JornadaLaboral format)
  const formatHoursDisplay = (hours: number): string => {
    if (hours === 0) return '-';
    const isNegative = hours < 0;
    const absHours = Math.abs(hours);
    const h = Math.floor(absHours);
    const m = Math.round((absHours - h) * 60);
    const sign = isNegative ? '-' : '';
    if (m === 0) return `${sign}${h}h`;
    return `${sign}${h}h ${m}m`;
  };

  const toggleUserVisibility = async (userId: number, currentValue: boolean) => {
    try {
      const response = await fetch(`/api/users/${userId}/nomina-visibility`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mostrar_en_nomina: !currentValue })
      });
      if (response.ok) {
        setUsers(users.map(u => u.id === userId ? { ...u, mostrar_en_nomina: !currentValue } : u));
      }
    } catch (error) {
      console.error('Error toggling visibility:', error);
    }
  };

  const recalcularExtras = async () => {
    setRecalculatingExtras(true);
    try {
      const { startDate, endDate } = getFortnightDates(selectedPeriod);
      
      const response = await fetch('/api/nomina/recalcular-extras', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDate: formatDateForApi(startDate),
          endDate: formatDateForApi(endDate)
        })
      });

      if (response.ok) {
        const result = await response.json();
        // Recargar los datos de extras después de recalcular
        await loadExtrasData();
        alert(`✅ ${result.message || 'Extras recalculadas correctamente'}`);
      } else {
        alert('❌ Error al recalcular extras');
      }
    } catch (error) {
      console.error('Error recalculando extras:', error);
      alert('❌ Error al recalcular extras');
    } finally {
      setRecalculatingExtras(false);
    }
  };

  const limpiarLiquidacion = async () => {
    if (!confirm('¿Está seguro de que desea limpiar la liquidación de esta quincena? Esta acción eliminará todos los datos guardados.')) {
      return;
    }
    
    setRecalculatingExtras(true);
    try {
      const { startDate, endDate } = getFortnightDates(selectedPeriod);
      
      const response = await fetch('/api/nomina/limpiar-liquidacion', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDate: formatDateForApi(startDate),
          endDate: formatDateForApi(endDate)
        })
      });

      if (response.ok) {
        const result = await response.json();
        // Recargar los datos de extras después de limpiar
        await loadExtrasData();
        alert(`✅ ${result.message || 'Liquidación limpiada correctamente'}`);
      } else {
        alert('❌ Error al limpiar liquidación');
      }
    } catch (error) {
      console.error('Error limpiando liquidación:', error);
      alert('❌ Error al limpiar liquidación');
    } finally {
      setRecalculatingExtras(false);
    }
  };
  
  const loadExtrasData = async () => {
    setLoadingExtras(true);
    try {
      const { startDate, endDate } = getFortnightDates(selectedPeriod);
      
      // Solo obtener las liquidaciones que ya fueron guardadas automáticamente desde Jornada Laboral
      const response = await fetch(`/api/nomina/extras?startDate=${formatDateForApi(startDate)}&endDate=${formatDateForApi(endDate)}`);
      if (response.ok) {
        const data = await response.json();
        const extrasMap: Record<number, any> = {};
        for (const item of data) {
          extrasMap[item.userId] = {
            extraDayHours: item.extraDayHours,
            extraNightHours: item.extraNightHours,
            valorExtraDiurnas: item.valorExtraDiurnas,
            valorExtraNocturnas: item.valorExtraNocturnas,
            totalExtras: item.totalExtras
          };
        }
        setExtrasData(extrasMap);
      }
    } catch (error) {
      console.error('Error loading extras:', error);
    } finally {
      setLoadingExtras(false);
    }
  };

  const handleEditUser = (user: typeof users[0]) => {
    setEditingUser(user);
    setEditForm({
      salario_mensual: user.salario_mensual?.toString() || '1750905',
      auxilio_transporte: user.auxilio_transporte?.toString() || '249095',
      bonificacion: user.bonificacion?.toString() || '0',
      banco: user.banco || '',
      tipo_cuenta: user.tipo_cuenta || '',
      numero_cuenta: user.numero_cuenta || ''
    });
  };

  const handleSaveUser = async () => {
    if (!editingUser) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/users/${editingUser.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editingUser.name,
          phone: editingUser.phone || '',
          cedula: editingUser.cedula || '',
          is_admin: editingUser.is_admin || false,
          is_active: editingUser.is_active !== undefined ? editingUser.is_active : true,
          salario_mensual: editForm.salario_mensual ? parseFloat(editForm.salario_mensual) : 1750905,
          auxilio_transporte: editForm.auxilio_transporte ? parseFloat(editForm.auxilio_transporte) : 249095,
          bonificacion: editForm.bonificacion ? parseFloat(editForm.bonificacion) : 0,
          banco: editForm.banco || null,
          tipo_cuenta: editForm.tipo_cuenta || null,
          numero_cuenta: editForm.numero_cuenta || null
        })
      });
      if (response.ok) {
        await loadUsers();
        setEditingUser(null);
      } else {
        const errorData = await response.json();
        console.error('Error saving user:', errorData.error);
      }
    } catch (error) {
      console.error('Error saving user:', error);
    } finally {
      setSaving(false);
    }
  };

  const { startDate, endDate } = getFortnightDates(selectedPeriod);
  const formatDate = (d: Date) => d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });

  // Generate PDF for a specific employee - Using Jornada Laboral format
  const generateNominaPDF = async (userId: number) => {
    if (generatingPdfFor) return;
    setGeneratingPdfFor(userId);
    
    try {
      const response = await fetch(`/api/nomina/pdf-data/${userId}?startDate=${formatDateForApi(startDate)}&endDate=${formatDateForApi(endDate)}`);
      if (!response.ok) {
        const errorText = await response.text();
        console.error('API Error:', response.status, errorText);
        throw new Error(`Error ${response.status}: ${errorText}`);
      }
      const data = await response.json();
      console.log('PDF Data received:', data);
      
      const { default: jsPDF } = await import('jspdf');
      const { default: autoTable } = await import('jspdf-autotable');
      
      const doc = new jsPDF('p', 'mm', 'letter');
      const pageWidth = doc.internal.pageSize.width;
      const pageHeight = doc.internal.pageSize.height;
      const margin = 12;
      const primaryColor: [number, number, number] = [41, 98, 255]; // Azul institucional (igual a Jornada)
      const darkText: [number, number, number] = [33, 33, 33];
      
      // Helper functions - matches JornadaLaboral format
      const formatHours = (h: number): string => {
        if (h === 0) return '-';
        const absHours = Math.abs(h);
        const hours = Math.floor(absHours);
        const mins = Math.round((absHours - hours) * 60);
        if (mins === 0) return `${hours}h`;
        return `${hours}h ${mins}m`;
      };
      const formatMoney = (v: number) => '$' + v.toLocaleString('es-CO');
      const formatTime12h = (timeStr: string | null) => {
        if (!timeStr) return '-';
        try {
          const date = new Date(timeStr);
          if (isNaN(date.getTime())) return '-';
          const h = date.getHours();
          const m = date.getMinutes();
          const ampm = h >= 12 ? 'PM' : 'AM';
          const h12 = h % 12 || 12;
          return `${h12}:${m.toString().padStart(2, '0')} ${ampm}`;
        } catch { return '-'; }
      };
      const getDayName = (dateStr: string) => {
        const d = new Date(dateStr + 'T12:00:00');
        const days = ['Dom', 'Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab'];
        return days[d.getDay()];
      };
      const formatDateShort = (dateStr: string) => {
        const d = new Date(dateStr + 'T12:00:00');
        return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
      };
      
      // ========================================
      // 1) ENCABEZADO PROFESIONAL (igual a Jornada)
      // ========================================
      
      // Logo
      if (data.company.logoUrl) {
        try {
          const logoResponse = await fetch(data.company.logoUrl);
          const blob = await logoResponse.blob();
          const reader = new FileReader();
          const logoBase64 = await new Promise<string>((resolve) => {
            reader.onload = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
          });
          const format = logoBase64.includes('data:image/png') ? 'PNG' : 'JPEG';
          doc.addImage(logoBase64, format, margin, 8, 18, 18);
        } catch (e) {
          console.error('Logo error:', e);
        }
      }
      
      // Empresa y título
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...darkText);
      doc.text(data.company.name || 'PUNTOGRAF', margin + 22, 14);
      
      doc.setFontSize(14);
      doc.setTextColor(...primaryColor);
      doc.text('NOMINA QUINCENAL', margin + 22, 22);
      
      // Info derecha: Empleado, Cédula, Período, Generado
      doc.setFontSize(8);
      doc.setTextColor(...darkText);
      doc.setFont('helvetica', 'bold');
      doc.text('Empleado:', pageWidth - margin - 70, 10);
      doc.setFont('helvetica', 'normal');
      doc.text(data.user.name, pageWidth - margin - 45, 10);
      
      doc.setFont('helvetica', 'bold');
      doc.text('Cedula:', pageWidth - margin - 70, 15);
      doc.setFont('helvetica', 'normal');
      doc.text(data.user.cedula || 'N/A', pageWidth - margin - 45, 15);
      
      doc.setFont('helvetica', 'bold');
      doc.text('Periodo:', pageWidth - margin - 70, 20);
      doc.setFont('helvetica', 'normal');
      doc.text(`${formatDate(startDate)} - ${formatDate(endDate)}`, pageWidth - margin - 45, 20);
      
      doc.setFont('helvetica', 'bold');
      doc.text('Generado:', pageWidth - margin - 70, 25);
      doc.setFont('helvetica', 'normal');
      doc.text(new Date().toLocaleDateString('es-CO'), pageWidth - margin - 45, 25);
      
      // Línea separadora
      doc.setDrawColor(...primaryColor);
      doc.setLineWidth(0.5);
      doc.line(margin, 30, pageWidth - margin, 30);
      
      // ========================================
      // 2) HORAS LEGALES Y RESUMEN PRINCIPAL
      // ========================================
      
      let currentY = 35;
      
      // Caja de horas legales
      doc.setFillColor(255, 250, 235);
      doc.setDrawColor(220, 190, 120);
      doc.setLineWidth(0.3);
      doc.roundedRect(margin, currentY, pageWidth - margin * 2, 12, 1, 1, 'FD');
      
      doc.setFontSize(7);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(100, 80, 0);
      doc.text('JORNADA LEGAL:', margin + 4, currentY + 5);
      doc.setFont('helvetica', 'normal');
      doc.text('44 horas/semana máximo según ley colombiana', margin + 28, currentY + 5);
      
      doc.setFont('helvetica', 'bold');
      doc.text('TOTAL QUINCENAL:', margin + 4, currentY + 9);
      doc.setFont('helvetica', 'normal');
      doc.text('88 horas (2 semanas × 44 hrs)', margin + 32, currentY + 9);
      
      currentY += 15;
      
      // Fondo del resumen
      doc.setFillColor(245, 247, 250);
      doc.roundedRect(margin, currentY, pageWidth - margin * 2, 28, 2, 2, 'F');
      
      // Título del resumen
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...primaryColor);
      doc.text('RESUMEN DEL PERIODO', margin + 4, currentY + 5);
      
      // Calcular anchos de columnas para el resumen (6 columnas como Jornada)
      const summaryWidth = (pageWidth - margin * 2 - 8) / 6;
      const summaryStartX = margin + 4;
      const summaryValueY = currentY + 14;
      const summaryLabelY = currentY + 22;
      
      // Datos del resumen
      const summaryData = [
        { value: formatHours(data.totals.workedHours), label: 'Total Laborado', color: darkText },
        { value: formatHours(data.totals.extraDayHours), label: 'Extra Diurna', color: [180, 130, 0] as [number, number, number] },
        { value: formatHours(data.totals.extraNightHours), label: 'Extra Nocturna', color: [75, 0, 130] as [number, number, number] },
        { value: formatMoney(data.totals.valorExtraDiurnas), label: '$ Extra Diur', color: [180, 130, 0] as [number, number, number] },
        { value: formatMoney(data.totals.valorExtraNocturnas), label: '$ Extra Noct', color: [75, 0, 130] as [number, number, number] },
        { value: formatMoney(data.totals.totalExtras), label: 'TOTAL EXTRAS', color: [0, 128, 0] as [number, number, number] }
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
      // 3) TABLA DE JORNADA PRINCIPAL
      // ========================================
      
      if (data.entries.length > 0) {
        const tableData: any[] = [];
        
        for (const entry of data.entries) {
          // Get first break (lunch) times
          const firstBreak = entry.breaks && entry.breaks.length > 0 ? entry.breaks[0] : null;
          const lunchOut = firstBreak ? formatTime12h(firstBreak.start) : '-';
          const lunchIn = firstBreak && firstBreak.end ? formatTime12h(firstBreak.end) : '-';
          
          // Detectar si es domingo
          const entryDate = new Date(entry.date + 'T12:00:00');
          const isDominical = entryDate.getDay() === 0;
          
          // Si es domingo, marcar visualmente
          const dateCell = isDominical 
            ? { content: `${formatDateShort(entry.date)} ${getDayName(entry.date).toUpperCase()} ⚠️ DOMINGO`, styles: { fillColor: [255, 240, 240], fontStyle: 'bold', textColor: [180, 0, 0] } }
            : `${formatDateShort(entry.date)} ${getDayName(entry.date).toUpperCase()}`;
          
          const rowStyles = isDominical ? { fillColor: [255, 250, 250] } : {};
          
          tableData.push([
            dateCell,
            { content: formatTime12h(entry.clockIn), styles: rowStyles },
            { content: lunchOut, styles: rowStyles },
            { content: lunchIn, styles: rowStyles },
            { content: formatTime12h(entry.clockOut), styles: rowStyles },
            { content: entry.totalHours > 0 ? formatHours(entry.totalHours) : '-', styles: { ...rowStyles, fontStyle: 'bold' } },
            { content: entry.dayHours > 0 ? formatHours(entry.dayHours) : '-', styles: rowStyles },
            { content: entry.nightHours > 0 ? formatHours(entry.nightHours) : '-', styles: rowStyles },
            { content: entry.extraDayHours > 0 ? formatHours(entry.extraDayHours) : '-', styles: rowStyles },
            { content: entry.extraNightHours > 0 ? formatHours(entry.extraNightHours) : '-', styles: rowStyles },
            { content: entry.observations || '', styles: rowStyles }
          ]);
        }
        
        // Fila de totales
        tableData.push([
          { content: 'TOTALES', styles: { fillColor: [230, 240, 255], fontStyle: 'bold', fontSize: 7 } },
          { content: '', styles: { fillColor: [230, 240, 255] } },
          { content: '', styles: { fillColor: [230, 240, 255] } },
          { content: '', styles: { fillColor: [230, 240, 255] } },
          { content: '', styles: { fillColor: [230, 240, 255] } },
          { content: formatHours(data.totals.workedHours), styles: { fillColor: [230, 240, 255], fontStyle: 'bold', fontSize: 7 } },
          { content: formatHours(data.totals.dayHours), styles: { fillColor: [255, 250, 200], fontStyle: 'bold', fontSize: 7 } },
          { content: formatHours(data.totals.nightHours), styles: { fillColor: [200, 200, 240], fontStyle: 'bold', fontSize: 7 } },
          { content: formatHours(data.totals.extraDayHours), styles: { fillColor: [255, 250, 230], fontStyle: 'bold', fontSize: 7 } },
          { content: formatHours(data.totals.extraNightHours), styles: { fillColor: [240, 230, 255], fontStyle: 'bold', fontSize: 7 } },
          { content: '', styles: { fillColor: [230, 240, 255] } }
        ]);
        
        autoTable(doc, {
          startY: currentY,
          head: [['Fecha/Dia', 'Entrada', 'S.Almuerzo', 'E.Almuerzo', 'Salida', 'Hrs Trab.', 'Hrs Diur', 'Hrs Noct', 'Ext.Diur', 'Ext.Noct', 'Obs.']],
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
            0: { halign: 'left', cellWidth: 20 },
            1: { halign: 'center', cellWidth: 14 },
            2: { halign: 'center', cellWidth: 12 },
            3: { halign: 'center', cellWidth: 12 },
            4: { halign: 'center', cellWidth: 14 },
            5: { halign: 'right', cellWidth: 13, fontStyle: 'bold' },
            6: { halign: 'right', cellWidth: 12 },
            7: { halign: 'right', cellWidth: 12 },
            8: { halign: 'right', cellWidth: 12 },
            9: { halign: 'right', cellWidth: 12 },
            10: { halign: 'left', cellWidth: 33 }
          },
          styles: {
            fontSize: 6.5,
            cellPadding: 1.5,
            textColor: darkText,
            lineColor: [200, 200, 200],
            lineWidth: 0.1
          },
          margin: { left: margin, right: margin },
          didDrawPage: (d) => {
            // Pie de página
            doc.setFontSize(7);
            doc.setTextColor(120, 120, 120);
            doc.text(`${data.company.name || 'PUNTOGRAF'} - Nomina Quincenal - ${data.user.name}`, margin, pageHeight - 8);
            doc.text(`Pagina ${d.pageNumber}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
          }
        });
        
        currentY = ((doc as any).lastAutoTable?.finalY || currentY + 50) + 5;
      }
      
      // ========================================
      // 4) DESGLOSE DIARIO DE EXTRAS
      // ========================================
      
      // Check if we need a new page
      if (currentY > pageHeight - 100) {
        doc.addPage();
        currentY = 20;
      }
      
      // Build day-by-day breakdown for extras
      const extrasDiurnasRows: any[] = [];
      const extrasNocturnasRows: any[] = [];
      
      for (const entry of data.entries) {
        if (entry.extraDayHours > 0) {
          extrasDiurnasRows.push([
            `${formatDateShort(entry.date)} ${getDayName(entry.date)}`,
            formatHours(entry.extraDayHours),
            formatMoney(data.rates.extraDayRate),
            formatMoney(Math.round(entry.extraDayHours * data.rates.extraDayRate))
          ]);
        }
        if (entry.extraNightHours > 0) {
          extrasNocturnasRows.push([
            `${formatDateShort(entry.date)} ${getDayName(entry.date)}`,
            formatHours(entry.extraNightHours),
            formatMoney(data.rates.extraNightRate),
            formatMoney(Math.round(entry.extraNightHours * data.rates.extraNightRate))
          ]);
        }
      }
      
      // Only show extras sections if there are extras
      if (extrasDiurnasRows.length > 0 || extrasNocturnasRows.length > 0) {
        // Title for extras breakdown
        doc.setFillColor(180, 130, 0);
        doc.roundedRect(margin, currentY, pageWidth - margin * 2, 8, 1, 1, 'F');
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(255, 255, 255);
        doc.text('DESGLOSE DIARIO - HORAS EXTRAS', pageWidth / 2, currentY + 5.5, { align: 'center' });
        
        currentY += 10;
        
        // EXTRAS DIURNAS breakdown
        if (extrasDiurnasRows.length > 0) {
          // Add total row
          extrasDiurnasRows.push([
            { content: 'TOTAL EXTRAS DIURNAS', styles: { fontStyle: 'bold', fillColor: [255, 250, 230] } },
            { content: formatHours(data.totals.extraDayHours), styles: { fontStyle: 'bold', fillColor: [255, 250, 230] } },
            { content: '', styles: { fillColor: [255, 250, 230] } },
            { content: formatMoney(data.totals.valorExtraDiurnas), styles: { fontStyle: 'bold', fillColor: [255, 250, 230], halign: 'right' } }
          ]);
          
          autoTable(doc, {
            startY: currentY,
            head: [['EXTRAS DIURNAS (+25%)', 'Horas', 'Tarifa/Hora', 'Valor']],
            body: extrasDiurnasRows,
            headStyles: {
              fillColor: [180, 130, 0],
              textColor: [255, 255, 255],
              fontStyle: 'bold',
              halign: 'center',
              fontSize: 7.5
            },
            columnStyles: {
              0: { halign: 'left', cellWidth: 45 },
              1: { halign: 'center', cellWidth: 25 },
              2: { halign: 'right', cellWidth: 35 },
              3: { halign: 'right', cellWidth: 35 }
            },
            styles: {
              fontSize: 7.5,
              cellPadding: 2,
              textColor: darkText
            },
            margin: { left: margin + 10, right: margin + 10 }
          });
          
          currentY = ((doc as any).lastAutoTable?.finalY || currentY + 30) + 3;
        }
        
        // EXTRAS NOCTURNAS breakdown
        if (extrasNocturnasRows.length > 0) {
          // Check if we need a new page
          if (currentY > pageHeight - 80) {
            doc.addPage();
            currentY = 20;
          }
          
          // Add total row
          extrasNocturnasRows.push([
            { content: 'TOTAL EXTRAS NOCTURNAS', styles: { fontStyle: 'bold', fillColor: [240, 230, 255] } },
            { content: formatHours(data.totals.extraNightHours), styles: { fontStyle: 'bold', fillColor: [240, 230, 255] } },
            { content: '', styles: { fillColor: [240, 230, 255] } },
            { content: formatMoney(data.totals.valorExtraNocturnas), styles: { fontStyle: 'bold', fillColor: [240, 230, 255], halign: 'right' } }
          ]);
          
          autoTable(doc, {
            startY: currentY,
            head: [['EXTRAS NOCTURNAS (+75%)', 'Horas', 'Tarifa/Hora', 'Valor']],
            body: extrasNocturnasRows,
            headStyles: {
              fillColor: [75, 0, 130],
              textColor: [255, 255, 255],
              fontStyle: 'bold',
              halign: 'center',
              fontSize: 7.5
            },
            columnStyles: {
              0: { halign: 'left', cellWidth: 45 },
              1: { halign: 'center', cellWidth: 25 },
              2: { halign: 'right', cellWidth: 35 },
              3: { halign: 'right', cellWidth: 35 }
            },
            styles: {
              fontSize: 7.5,
              cellPadding: 2,
              textColor: darkText
            },
            margin: { left: margin + 10, right: margin + 10 }
          });
          
          currentY = ((doc as any).lastAutoTable?.finalY || currentY + 30) + 3;
        }
      }
      
      // ========================================
      // 5) VERIFICAR ESPACIO Y AGREGAR LIQUIDACIÓN
      // ========================================
      
      if (currentY > pageHeight - 90) {
        doc.addPage();
        currentY = 20;
      }
      
      let liquidY = currentY;
      
      // ========================================
      // 6) LIQUIDACIÓN DE QUINCENA
      // ========================================
      
      // Título
      doc.setFillColor(0, 100, 80);
      doc.roundedRect(margin, liquidY, pageWidth - margin * 2, 8, 1, 1, 'F');
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(255, 255, 255);
      doc.text('LIQUIDACION QUINCENAL', pageWidth / 2, liquidY + 5.5, { align: 'center' });
      
      liquidY += 10;
      
      // Tabla de liquidación quincenal organizada en secciones
      const liquidacionRows: any[] = [
        // SECCIÓN 1: SALARIO BASE
        [{ content: 'SALARIO BASE', styles: { fillColor: [230, 240, 255], fontStyle: 'bold' } }, ''],
        ['  Salario Mensual', formatMoney(data.payroll.salarioMensual)],
        ['  (÷) 2 Quincenas', formatMoney(data.payroll.salarioMensual / 2)],
        
        // SECCIÓN 2: AUXILIO DE TRANSPORTE
        [{ content: 'AUXILIO DE TRANSPORTE', styles: { fillColor: [230, 255, 240], fontStyle: 'bold' } }, ''],
        ['  Auxilio Mensual', formatMoney(data.payroll.auxilioTransporte)],
        ['  (÷) 2 Quincenas', formatMoney(data.payroll.auxilioQuincenal)],
        
        // SECCIÓN 3: SUBTOTAL ANTES DE DEDUCCIONES
        ['', ''],
        [{ content: 'Subtotal (Salario + Auxilio)', styles: { fontStyle: 'bold', fillColor: [250, 250, 250] } }, 
         { content: formatMoney((data.payroll.salarioMensual / 2) + data.payroll.auxilioQuincenal), styles: { fontStyle: 'bold', fillColor: [250, 250, 250] } }],
        
        // SECCIÓN 4: DEDUCCIONES
        [{ content: 'DEDUCCIONES DE LEY', styles: { fillColor: [255, 240, 240], fontStyle: 'bold' } }, ''],
        [`  (-) Salud ${data.payroll.saludPorcentaje}%`, { content: formatMoney(data.payroll.descuentoSalud), styles: { textColor: [180, 0, 0] } }],
        [`  (-) Pensión ${data.payroll.pensionPorcentaje}%`, { content: formatMoney(data.payroll.descuentoPension), styles: { textColor: [180, 0, 0] } }],
        ['  Total Deducciones', { content: formatMoney(data.payroll.totalDescuentos), styles: { textColor: [180, 0, 0], fontStyle: 'bold' } }],
        
        // SECCIÓN 5: SUBTOTAL DESPUÉS DE DEDUCCIONES
        ['', ''],
        [{ content: 'Subtotal Neto (Base + Aux - Deduc)', styles: { fontStyle: 'bold', fillColor: [250, 250, 250] } }, 
         { content: formatMoney(data.payroll.salarioQuincenal + data.payroll.auxilioQuincenal), styles: { fontStyle: 'bold', fillColor: [250, 250, 250] } }],
        
        // SECCIÓN 6: HORAS EXTRAS
        [{ content: 'HORAS EXTRAS', styles: { fillColor: [255, 250, 230], fontStyle: 'bold' } }, ''],
        [`  (+) Extras Diurnas (${formatHours(data.totals.extraDayHours)} hrs)`, { content: formatMoney(data.totals.valorExtraDiurnas), styles: { textColor: [180, 130, 0] } }],
        [`  (+) Extras Nocturnas (${formatHours(data.totals.extraNightHours)} hrs)`, { content: formatMoney(data.totals.valorExtraNocturnas), styles: { textColor: [75, 0, 130] } }],
        ['  Total Horas Extras', { content: formatMoney(data.payroll.totalExtras), styles: { fontStyle: 'bold', textColor: [0, 100, 0] } }]
      ];
      
      // Add bonificacion section if there's a bonus
      if (data.payroll.bonificacion > 0) {
        liquidacionRows.push(
          [{ content: 'BONIFICACIÓN', styles: { fillColor: [255, 240, 255], fontStyle: 'bold' } }, ''],
          ['  (+) Bonificación del período', { content: formatMoney(data.payroll.bonificacion), styles: { textColor: [180, 0, 180] } }]
        );
      }
      
      // Add Prima de Servicios section if applicable
      if (data.payroll.primaServicios > 0) {
        liquidacionRows.push(
          [{ content: 'PRIMA DE SERVICIOS', styles: { fillColor: [240, 255, 240], fontStyle: 'bold' } }, ''],
          ['  (+) Prima (50% Salario Mensual)', { content: formatMoney(data.payroll.primaServicios), styles: { textColor: [0, 128, 0], fontStyle: 'bold' } }]
        );
      }
      
      autoTable(doc, {
        startY: liquidY,
        head: [['Concepto', 'Valor']],
        body: liquidacionRows,
        headStyles: {
          fillColor: [80, 80, 80],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          fontSize: 8
        },
        columnStyles: {
          0: { halign: 'left', cellWidth: 100 },
          1: { halign: 'right', cellWidth: 60 }
        },
        styles: {
          fontSize: 8,
          cellPadding: 3,
          textColor: darkText
        },
        margin: { left: margin + 10, right: margin + 10 }
      });
      
      const finalY = ((doc as any).lastAutoTable?.finalY || liquidY + 40) + 2;
      
      // Total grande destacado (igual a Jornada)
      doc.setFillColor(0, 100, 0);
      doc.roundedRect(pageWidth / 2 - 50, finalY, 100, 14, 2, 2, 'F');
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(255, 255, 255);
      doc.text('NETO A RECIBIR', pageWidth / 2, finalY + 5, { align: 'center' });
      doc.setFontSize(12);
      doc.text(formatMoney(data.payroll.netoQuincenal), pageWidth / 2, finalY + 11, { align: 'center' });
      
      // Información bancaria
      if (data.user.banco) {
        const bankY = finalY + 20;
        doc.setFontSize(8);
        doc.setTextColor(...darkText);
        doc.setFont('helvetica', 'bold');
        doc.text('Datos Bancarios:', margin, bankY);
        doc.setFont('helvetica', 'normal');
        doc.text(`${data.user.banco} - ${data.user.tipoCuenta || 'Cuenta'} No. ${data.user.numeroCuenta || 'N/A'}`, margin + 30, bankY);
      }
      
      // Guardar PDF
      const fortnight = `${formatDateForApi(startDate)}_${formatDateForApi(endDate)}`;
      const filename = `Nomina_${data.user.name.replace(/\s+/g, '_')}_${fortnight}.pdf`;
      doc.save(filename);
      
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Error al generar el PDF');
    } finally {
      setGeneratingPdfFor(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-teal-500 to-emerald-600 rounded-xl shadow-lg p-6 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="bg-white/20 p-3 rounded-lg">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">Nómina</h2>
              <p className="text-teal-100">Gestión de pagos y liquidación quincenal</p>
            </div>
          </div>
          
          <div className="flex items-center space-x-3">
            {/* Period selector */}
            <div className="flex items-center space-x-2 bg-white/10 rounded-lg p-1">
              <button
                onClick={() => setSelectedPeriod('current')}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                  selectedPeriod === 'current' ? 'bg-white text-teal-600' : 'text-white hover:bg-white/20'
                }`}
              >
                Quincena Actual
              </button>
              <button
                onClick={() => setSelectedPeriod('previous')}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                  selectedPeriod === 'previous' ? 'bg-white text-teal-600' : 'text-white hover:bg-white/20'
                }`}
              >
                Quincena Anterior
              </button>
            </div>
            
            {/* Liquidar button */}
            <button
              onClick={recalcularExtras}
              disabled={recalculatingExtras}
              className="bg-white hover:bg-emerald-50 disabled:bg-gray-100 text-emerald-700 px-6 py-2.5 rounded-lg transition-colors font-bold shadow-lg"
              title="Liquidar nómina del período seleccionado"
            >
              {recalculatingExtras ? 'Guardando...' : 'LIQUIDAR'}
            </button>
            
            {/* Limpiar Liquidación button */}
            <button
              onClick={limpiarLiquidacion}
              disabled={recalculatingExtras}
              className="bg-white hover:bg-red-50 disabled:bg-gray-100 text-red-600 px-6 py-2.5 rounded-lg transition-colors font-bold shadow-lg"
              title="Limpiar liquidación del período seleccionado"
            >
              {recalculatingExtras ? 'Procesando...' : 'LIMPIAR LIQUIDACIÓN'}
            </button>
          </div>
        </div>
        
        <div className="mt-4 bg-white/10 rounded-lg p-3 inline-block">
          <span className="text-sm">Período: </span>
          <span className="font-bold">{formatDate(startDate)} - {formatDate(endDate)}</span>
        </div>
      </div>

      {/* Employee list */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-gray-900 flex items-center space-x-2">
            <Users className="w-5 h-5 text-teal-600" />
            <span>Empleados ({visibleUsers.length})</span>
          </h3>
          <div className="flex items-center space-x-2">
            {hiddenUsersCount > 0 && (
              <button
                onClick={() => setShowHiddenUsers(!showHiddenUsers)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center space-x-1 ${
                  showHiddenUsers 
                    ? 'bg-orange-100 text-orange-700 hover:bg-orange-200' 
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {showHiddenUsers ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span>{showHiddenUsers ? 'Ocultar' : 'Mostrar'} ocultos ({hiddenUsersCount})</span>
              </button>
            )}
          </div>
        </div>
        
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-teal-50 text-teal-800">
                  <th className="px-2 py-2 text-left font-bold">Empleado</th>
                  <th className="px-2 py-2 text-right font-bold">Sal. Mensual</th>
                  <th className="px-2 py-2 text-right font-bold text-cyan-700">Aux. Transp.</th>
                  <th className="px-2 py-2 text-right font-bold text-red-600">(-) Salud {saludPorcentaje}%</th>
                  <th className="px-2 py-2 text-right font-bold text-red-600">(-) Pensión {pensionPorcentaje}%</th>
                  <th className="px-2 py-2 text-right font-bold text-red-700">Desc. Mes</th>
                  <th className="px-2 py-2 text-right font-bold text-amber-700">H. Extra D</th>
                  <th className="px-2 py-2 text-right font-bold text-purple-700">H. Extra N</th>
                  <th className="px-2 py-2 text-right font-bold text-orange-700">$ Extras</th>
                  <th className="px-2 py-2 text-right font-bold text-pink-700">Bonif.</th>
                  <th className="px-2 py-2 text-right font-bold text-green-700">Quincena Neto</th>
                  <th className="px-2 py-2 text-center font-bold">Banco</th>
                  <th className="px-2 py-2 text-center font-bold">Acc.</th>
                </tr>
              </thead>
              <tbody>
                {visibleUsers.map((user) => {
                  const salarioMensual = user.salario_mensual || 1750905;
                  const auxilioTransporte = user.auxilio_transporte || 249095;
                  const bonificacion = user.bonificacion || 0;
                  // Descuentos calculados sobre el salario mensual (no sobre auxilio)
                  const descuentoSaludMes = salarioMensual * (saludPorcentaje / 100);
                  const descuentoPensionMes = salarioMensual * (pensionPorcentaje / 100);
                  const totalDescuentosMes = descuentoSaludMes + descuentoPensionMes;
                  // Extras de jornada laboral
                  const extras = extrasData[user.id] || { extraDayHours: 0, extraNightHours: 0, totalExtras: 0 };
                  // Neto quincenal = (Salario mensual - descuentos mes) / 2 + auxilio/2 + bonificación + extras del período
                  const auxilioQuincenal = auxilioTransporte / 2;
                  const netoQuincena = ((salarioMensual - totalDescuentosMes) / 2) + auxilioQuincenal + bonificacion + extras.totalExtras;
                  
                  return (
                    <tr key={user.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-2 py-2 font-medium text-gray-900">
                        <div>{user.name}</div>
                        {user.cedula && <div className="text-[10px] text-gray-400">{user.cedula}</div>}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-gray-900">
                        {formatCurrency(salarioMensual)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-cyan-600">
                        {formatCurrency(auxilioTransporte)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-red-500">
                        -{formatCurrency(descuentoSaludMes)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-red-500">
                        -{formatCurrency(descuentoPensionMes)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-red-600 font-semibold">
                        {formatCurrency(totalDescuentosMes)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-amber-600">
                        {loadingExtras ? '...' : formatHoursDisplay(extras.extraDayHours)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-purple-600">
                        {loadingExtras ? '...' : formatHoursDisplay(extras.extraNightHours)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-orange-600 font-semibold">
                        {loadingExtras ? '...' : extras.totalExtras > 0 ? formatCurrency(extras.totalExtras) : '-'}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-pink-600 font-semibold">
                        {bonificacion > 0 ? formatCurrency(bonificacion) : '-'}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-green-600 font-bold">
                        {formatCurrency(netoQuincena)}
                      </td>
                      <td className="px-2 py-2 text-center text-gray-600 text-[10px]">
                        {user.banco ? (
                          <div>
                            <div className="font-medium">{user.banco}</div>
                            {user.numero_cuenta && <div className="font-mono">{user.numero_cuenta}</div>}
                          </div>
                        ) : '-'}
                      </td>
                      <td className="px-2 py-2 text-center">
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            onClick={() => generateNominaPDF(user.id)}
                            disabled={generatingPdfFor === user.id || (user.salario_mensual || 0) === 0}
                            className="px-2 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200 transition-colors text-[10px] font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-1"
                            title="Generar PDF de nómina"
                          >
                            {generatingPdfFor === user.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <FileText className="w-3 h-3" />
                            )}
                            <span>PDF</span>
                          </button>
                          <button
                            onClick={() => handleEditUser(user)}
                            className="px-2 py-1 bg-teal-100 text-teal-700 rounded hover:bg-teal-200 transition-colors text-[10px] font-medium"
                          >
                            Editar
                          </button>
                          <button
                            onClick={() => toggleUserVisibility(user.id, user.mostrar_en_nomina ?? true)}
                            className={`px-2 py-1 rounded transition-colors text-[10px] font-medium flex items-center space-x-1 ${
                              user.mostrar_en_nomina === false 
                                ? 'bg-orange-100 text-orange-700 hover:bg-orange-200' 
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                            }`}
                            title={user.mostrar_en_nomina === false ? 'Mostrar en nómina' : 'Ocultar de nómina'}
                          >
                            {user.mostrar_en_nomina === false ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {/* Totals row */}
                {visibleUsers.length > 0 && (() => {
                  const totalSalMensual = visibleUsers.reduce((sum, u) => sum + (u.salario_mensual || 1750905), 0);
                  const totalAuxilio = visibleUsers.reduce((sum, u) => sum + (u.auxilio_transporte || 249095), 0);
                  const totalBonificacion = visibleUsers.reduce((sum, u) => sum + (u.bonificacion || 0), 0);
                  const totalSalud = totalSalMensual * (saludPorcentaje / 100);
                  const totalPension = totalSalMensual * (pensionPorcentaje / 100);
                  const totalDescMes = totalSalud + totalPension;
                  const totalExtraDayH = visibleUsers.reduce((sum, u) => sum + (extrasData[u.id]?.extraDayHours || 0), 0);
                  const totalExtraNightH = visibleUsers.reduce((sum, u) => sum + (extrasData[u.id]?.extraNightHours || 0), 0);
                  const totalExtrasVal = visibleUsers.reduce((sum, u) => sum + (extrasData[u.id]?.totalExtras || 0), 0);
                  const totalNetoQuincena = ((totalSalMensual - totalDescMes) / 2) + (totalAuxilio / 2) + totalBonificacion + totalExtrasVal;
                  return (
                    <tr className="bg-gradient-to-r from-teal-100 to-emerald-100 font-bold text-xs">
                    <td className="px-2 py-2 text-teal-800">TOTALES</td>
                    <td className="px-2 py-2 text-right font-mono text-teal-800">
                      {formatCurrency(totalSalMensual)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-cyan-700">
                      {formatCurrency(totalAuxilio)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-red-600">
                      -{formatCurrency(totalSalud)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-red-600">
                      -{formatCurrency(totalPension)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-red-700">
                      {formatCurrency(totalDescMes)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-amber-700">
                      {formatHoursDisplay(totalExtraDayH)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-purple-700">
                      {formatHoursDisplay(totalExtraNightH)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-orange-700">
                      {formatCurrency(totalExtrasVal)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-pink-700">
                      {totalBonificacion > 0 ? formatCurrency(totalBonificacion) : '-'}
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-green-700">
                      {formatCurrency(totalNetoQuincena)}
                    </td>
                    <td colSpan={2}></td>
                  </tr>
                  );
                })()}
              </tbody>
            </table>
          </div>
        )}
        
      </div>

      {/* Edit Modal */}
      {editingUser && (
        <div className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 pt-8">
          <div className="bg-white rounded-xl shadow-2xl p-6 w-full max-w-md mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              Configurar Nómina - {editingUser.name}
            </h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Salario Mensual
                </label>
                <input
                  type="number"
                  value={editForm.salario_mensual}
                  onChange={(e) => setEditForm({ ...editForm, salario_mensual: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveUser()}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                  placeholder="Ej: 1750905"
                />
                <p className="text-xs text-gray-500 mt-1">Salario mínimo 2025: $1,750,905</p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Auxilio de Transporte
                </label>
                <input
                  type="number"
                  value={editForm.auxilio_transporte}
                  onChange={(e) => setEditForm({ ...editForm, auxilio_transporte: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveUser()}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                  placeholder="Ej: 249095"
                />
                <p className="text-xs text-gray-500 mt-1">Auxilio transporte 2025: $249,095</p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Bonificación (Quincenal)
                </label>
                <input
                  type="number"
                  value={editForm.bonificacion}
                  onChange={(e) => setEditForm({ ...editForm, bonificacion: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveUser()}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                  placeholder="Ej: 50000"
                />
                <p className="text-xs text-gray-500 mt-1">Bonificación adicional por quincena</p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Banco
                </label>
                <select
                  value={editForm.banco}
                  onChange={(e) => setEditForm({ ...editForm, banco: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                >
                  <option value="">Seleccionar banco...</option>
                  <option value="Bancolombia">Bancolombia</option>
                  <option value="Davivienda">Davivienda</option>
                  <option value="BBVA">BBVA</option>
                  <option value="Banco de Bogotá">Banco de Bogotá</option>
                  <option value="Banco de Occidente">Banco de Occidente</option>
                  <option value="Banco Popular">Banco Popular</option>
                  <option value="Banco Caja Social">Banco Caja Social</option>
                  <option value="Nequi">Nequi</option>
                  <option value="Daviplata">Daviplata</option>
                  <option value="Efectivo">Efectivo</option>
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tipo de Cuenta
                </label>
                <select
                  value={editForm.tipo_cuenta}
                  onChange={(e) => setEditForm({ ...editForm, tipo_cuenta: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                >
                  <option value="">Seleccionar tipo...</option>
                  <option value="Ahorros">Ahorros</option>
                  <option value="Corriente">Corriente</option>
                  <option value="Billetera Digital">Billetera Digital</option>
                  <option value="N/A">N/A (Efectivo)</option>
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Número de Cuenta
                </label>
                <input
                  type="text"
                  value={editForm.numero_cuenta}
                  onChange={(e) => setEditForm({ ...editForm, numero_cuenta: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveUser()}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                  placeholder="Número de cuenta"
                />
              </div>
            </div>
            
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 text-gray-600 hover:text-gray-800 font-medium"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveUser}
                disabled={saving}
                className="px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-50 font-medium flex items-center space-x-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{saving ? 'Guardando...' : 'Guardar'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
