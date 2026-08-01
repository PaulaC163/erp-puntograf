import { useState, useEffect, useRef } from 'react';
import { Save, Printer, ArrowLeft, Mail, Phone, MessageCircle, ChevronDown, ChevronUp, RotateCcw, Settings, Eye, X, ZoomIn, ZoomOut, Loader2 } from 'lucide-react';
import { Link, useSearchParams, useNavigate } from 'react-router';
import OrderItemRow from '@/react-app/components/OrderItemRow';
import ClientSearchDropdown from '@/react-app/components/ClientSearchDropdown';
import AddClientModal from '@/react-app/components/AddClientModal';
import OrderTabs from '@/react-app/components/OrderTabs';
import OrderPrintTemplate from '@/react-app/components/OrderPrintTemplate';
import { useOrderTabs } from '@/react-app/contexts/OrderTabsContext';
import { useAuth } from '@/react-app/contexts/AuthContext';
import { useToast } from '@/react-app/hooks/useToast';
import Toast from '@/react-app/components/Toast';

interface CatalogItem {
  id: number;
  name: string;
}

interface Product {
  id: number;
  name: string;
  price?: number;
  has_inventory?: number;
  stock_quantity?: number;
  stock_minimum?: number;
}

interface Client {
  id: number;
  name: string;
  nit: string;
  phone?: string;
  address?: string;
  city?: string;
  email?: string;
}

interface OrderItem {
  itemNumber: number;
  quantity: number;
  description: string;
  pinza: string;
  lineatura: string;
  hasDQ: boolean;
  hasC: boolean;
  hasM: boolean;
  hasY: boolean;
  hasK: boolean;
  hasGrayscale: boolean;
  hasPantone: boolean;
  pantoneCode: string;
  unitPrice: number;
  totalPrice: number;
  productId?: number;
  hasInventory?: boolean;
  stockQuantity?: number;
}

interface PrintSettings {
  globalScale: number;
  verticalScale: number;
  marginTop: number;
  marginLeft: number;
  marginRight: number;
  fontSize: number;
  rowHeight: number;
  logoHeight: number;
  descriptionScale: number;
  clientScale: number;
  contactScale: number;
  unitPriceScale: number;
  totalPriceScale: number;
  contentBoxScale: number;
  orderNumberScale: number;
  pageSize: 'letter' | 'half-letter';
}

// Default print settings
const DEFAULT_PRINT_SETTINGS: PrintSettings = {
  globalScale: 1.0,
  verticalScale: 1.0,
  marginTop: 3,
  marginLeft: 3,
  marginRight: 3,
  fontSize: 0.9, // Reducido de 1.0 a 0.9 (2 puntos menos para el nombre de la compañía)
  rowHeight: 4.1,
  logoHeight: 16, // Aumentado de 14mm a 16mm (2mm más para el logo)
  descriptionScale: 0.7,
  clientScale: 1.1,
  contactScale: 1.0,
  unitPriceScale: 1.0,
  totalPriceScale: 1.0,
  contentBoxScale: 1.0,
  orderNumberScale: 1.0,
  pageSize: 'letter',
};

// Load saved print settings from database - per user
const loadPrintSettingsFromDatabase = async (userId: number | null): Promise<PrintSettings> => {
  if (!userId) {
    return DEFAULT_PRINT_SETTINGS;
  }
  
  try {
    const res = await fetch(`/api/user-print-settings/${userId}`);
    if (res.ok) {
      const data = await res.json();
      if (data.settings) {
        return {
          globalScale: data.settings.global_scale ?? DEFAULT_PRINT_SETTINGS.globalScale,
          verticalScale: data.settings.vertical_scale ?? DEFAULT_PRINT_SETTINGS.verticalScale,
          marginTop: data.settings.margin_top ?? DEFAULT_PRINT_SETTINGS.marginTop,
          marginLeft: data.settings.margin_left ?? DEFAULT_PRINT_SETTINGS.marginLeft,
          marginRight: data.settings.margin_right ?? DEFAULT_PRINT_SETTINGS.marginRight,
          fontSize: data.settings.font_size ?? DEFAULT_PRINT_SETTINGS.fontSize,
          rowHeight: data.settings.row_height ?? DEFAULT_PRINT_SETTINGS.rowHeight,
          logoHeight: data.settings.logo_height ?? DEFAULT_PRINT_SETTINGS.logoHeight,
          descriptionScale: data.settings.description_scale ?? DEFAULT_PRINT_SETTINGS.descriptionScale,
          clientScale: data.settings.client_scale ?? DEFAULT_PRINT_SETTINGS.clientScale,
          contactScale: data.settings.contact_scale ?? DEFAULT_PRINT_SETTINGS.contactScale,
          unitPriceScale: data.settings.unit_price_scale ?? DEFAULT_PRINT_SETTINGS.unitPriceScale,
          totalPriceScale: data.settings.total_price_scale ?? DEFAULT_PRINT_SETTINGS.totalPriceScale,
          contentBoxScale: data.settings.content_box_scale ?? DEFAULT_PRINT_SETTINGS.contentBoxScale,
          orderNumberScale: data.settings.order_number_scale ?? DEFAULT_PRINT_SETTINGS.orderNumberScale,
          pageSize: (data.settings.page_size as 'letter' | 'half-letter') ?? DEFAULT_PRINT_SETTINGS.pageSize,
        };
      }
    }
  } catch (e) {
    console.error('Error loading user print settings from database:', e);
  }
  return DEFAULT_PRINT_SETTINGS;
};

// Save print settings to database - per user
const savePrintSettingsToDatabase = async (userId: number | null, settings: PrintSettings): Promise<boolean> => {
  if (!userId) {
    return false;
  }
  
  try {
    const saveRes = await fetch(`/api/user-print-settings/${userId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        global_scale: settings.globalScale,
        vertical_scale: settings.verticalScale,
        margin_top: settings.marginTop,
        margin_left: settings.marginLeft,
        margin_right: settings.marginRight,
        font_size: settings.fontSize,
        row_height: settings.rowHeight,
        logo_height: settings.logoHeight,
        description_scale: settings.descriptionScale,
        client_scale: settings.clientScale,
        contact_scale: settings.contactScale,
        unit_price_scale: settings.unitPriceScale,
        total_price_scale: settings.totalPriceScale,
        content_box_scale: settings.contentBoxScale,
        order_number_scale: settings.orderNumberScale,
        page_size: settings.pageSize,
      }),
    });
    
    if (!saveRes.ok) {
      console.error('Error saving user print settings:', await saveRes.text());
      return false;
    }
    
    return true;
  } catch (e) {
    console.error('Error saving user print settings to database:', e);
    return false;
  }
};

const createEmptyItem = (itemNumber: number): OrderItem => ({
  itemNumber,
  quantity: 0,
  description: '',
  pinza: '',
  lineatura: '',
  hasDQ: false,
  hasC: false,
  hasM: false,
  hasY: false,
  hasK: false,
  hasGrayscale: false,
  hasPantone: false,
  pantoneCode: '',
  unitPrice: 0,
  totalPrice: 0,
  productId: undefined,
  hasInventory: false,
  stockQuantity: undefined,
});

export default function NewOrder() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { tabs, activeTabId, updateTab, getActiveTab, closeTab, createTab } = useOrderTabs();
  const { user } = useAuth();
  const { toasts, hideToast, success, error: showError, info } = useToast();
  
  const activeTab = getActiveTab();
  
  // Track previous tab ID to prevent sync-to-context during tab switch
  const prevActiveTabIdRef = useRef(activeTabId);
  
  // Local state for the active tab
  const [items, setItems] = useState<OrderItem[]>(activeTab?.items || Array.from({ length: 8 }, (_, i) => createEmptyItem(i + 1)));
  const [clientName, setClientName] = useState(activeTab?.clientName || '');
  const [clientNit, setClientNit] = useState(activeTab?.clientNit || '');
  const [clientPhone, setClientPhone] = useState(activeTab?.clientPhone || '');
  const [clientAddress, setClientAddress] = useState(activeTab?.clientAddress || '');
  const [clientCity, setClientCity] = useState(activeTab?.clientCity || '');
  const [observations, setObservations] = useState(activeTab?.observations || '');
  const [ivaPercentage, setIvaPercentage] = useState(activeTab?.ivaPercentage || 19);
  const [orderNumber, setOrderNumber] = useState<string>(activeTab?.orderNumber || '');
  const [orderId, setOrderId] = useState<number | null>(activeTab?.orderId || null);
  const [vendorName, setVendorName] = useState<string>(activeTab?.vendorName || user?.name || '');
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [isSaved, setIsSaved] = useState(activeTab?.isSaved || false);
  const [isLoading, setIsLoading] = useState(false);
  
  // Campos inmutables para preservar info original en reimpresiones
  const [originalOrderDate, setOriginalOrderDate] = useState<string | null>(null);
  const [originalOrderTime, setOriginalOrderTime] = useState<string | null>(null);
  const [originalVendorName, setOriginalVendorName] = useState<string | null>(null);
  
  const [products, setProducts] = useState<Product[]>([]);
  const [pinzas, setPinzas] = useState<string[]>([]);
  const [lineaturas, setLineaturas] = useState<string[]>([]);
  
  const [showAddClientModal, setShowAddClientModal] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [showAddPinzaModal, setShowAddPinzaModal] = useState(false);
  const [showAddLineaturaModal, setShowAddLineaturaModal] = useState(false);
  const [newProductName, setNewProductName] = useState('');
  const [newProductPrice, setNewProductPrice] = useState<number>(0);
  const [newPinzaName, setNewPinzaName] = useState('');
  const [newLineaturaName, setNewLineaturaName] = useState('');
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const [isAddingPinza, setIsAddingPinza] = useState(false);
  const [isAddingLineatura, setIsAddingLineatura] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  
  // Print settings panel (inline, not modal)
  const [showPrintSettings, setShowPrintSettings] = useState(false);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);
  const [printSettings, setPrintSettings] = useState<PrintSettings>(DEFAULT_PRINT_SETTINGS);
  const [printSettingsChanged, setPrintSettingsChanged] = useState(false);
  const [savingPrintSettings, setSavingPrintSettings] = useState(false);
  const [printSettingsSaveMessage, setPrintSettingsSaveMessage] = useState('');
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(() => {
    try {
      const saved = localStorage.getItem('puntograf_preview_zoom');
      return saved ? parseFloat(saved) : 1.1;
    } catch {
      return 1.1;
    }
  });
  
  // Observations font size state
  const [observationsFontSize, setObservationsFontSize] = useState(12);
  
  // Zoom level for the interface - load from localStorage
  const [zoomLevel, setZoomLevel] = useState(() => {
    try {
      const saved = localStorage.getItem('puntograf_order_zoom');
      return saved ? parseFloat(saved) : 0.8;
    } catch {
      return 0.8;
    }
  });

  
  // Company contact info for print
  const [companyContact, setCompanyContact] = useState({
    companyName: 'PUNTOGRAF DIGITAL SAS',
    nit: '901858435-1',
    address: 'Carrera 69 P 70-67',
    phone: 'TEL 601 6604511 - 601 5644073',
    whatsapp: '3212070033',
    email: 'ctppuntografdigital@gmail.com',
    logoUrl: '',
  });

  // Save current tab data when switching tabs
  useEffect(() => {
    // Skip sync if we just switched tabs - prevents overwriting new tab with old data
    if (activeTabId !== prevActiveTabIdRef.current) {
      return;
    }
    if (activeTabId) {
      updateTab(activeTabId, {
        items,
        clientName,
        clientNit,
        clientPhone,
        clientAddress,
        clientCity,
        observations,
        ivaPercentage,
        orderNumber,
        orderId,
        vendorName,
        isSaved,
      });
    }
  }, [items, clientName, clientNit, clientPhone, clientAddress, clientCity, observations, ivaPercentage, orderNumber, orderId, vendorName, isSaved, activeTabId]);

  // Load tab data when switching tabs
  useEffect(() => {
    // IMPORTANTE: Guardar datos de la pestaña anterior ANTES de cargar la nueva
    const previousTabId = prevActiveTabIdRef.current;
    if (previousTabId && previousTabId !== activeTabId) {
      // Sincronizar la pestaña anterior con sus datos actuales antes de cambiar
      updateTab(previousTabId, {
        items,
        clientName,
        clientNit,
        clientPhone,
        clientAddress,
        clientCity,
        observations,
        ivaPercentage,
        orderNumber,
        orderId,
        vendorName,
        isSaved,
      });
    }
    
    // Ahora cargar los datos de la nueva pestaña activa
    if (activeTab) {
      setItems(activeTab.items);
      setClientName(activeTab.clientName);
      setClientNit(activeTab.clientNit);
      setClientPhone(activeTab.clientPhone);
      setClientAddress(activeTab.clientAddress);
      setClientCity(activeTab.clientCity);
      setObservations(activeTab.observations);
      setIvaPercentage(activeTab.ivaPercentage);
      setOrderNumber(activeTab.orderNumber);
      setOrderId(activeTab.orderId);
      setVendorName(activeTab.vendorName);
      setIsSaved(activeTab.isSaved);
      setSaveMessage('');
    }
    // Update ref after loading new tab data
    prevActiveTabIdRef.current = activeTabId;
  }, [activeTabId]);

  // Navigate to home when all tabs are closed
  useEffect(() => {
    if (tabs.length === 0) {
      navigate('/');
    }
  }, [tabs.length, navigate]);

  useEffect(() => {
    loadCatalogs();
    loadCompanyInfo();
    loadPrintSettings();
    
    // Check if creating a new order via ?new=true parameter
    const isNewOrder = searchParams.get('new') === 'true';
    if (isNewOrder) {
      // Remove the ?new=true from URL first to prevent creating more tabs on refresh
      const newSearchParams = new URLSearchParams(searchParams);
      newSearchParams.delete('new');
      navigate(newSearchParams.toString() ? `/orden/nueva?${newSearchParams}` : '/orden/nueva', { replace: true });
      
      // Always create a new tab when clicking "Nueva Orden"
      createTab();
      return;
    }
    
    // Check if editing an existing order
    const orderIdParam = searchParams.get('id');
    if (orderIdParam) {
      // Create a new tab for editing (just like creating a new order)
      createTab();
      // Load the order data after a brief delay to ensure the new tab is ready
      // Note: The loadOrder function will sync with the active tab automatically
      setTimeout(() => {
        loadOrder(parseInt(orderIdParam));
      }, 150);
    }
  }, []);
  
  const loadPrintSettings = async () => {
    const settings = await loadPrintSettingsFromDatabase(user?.id || null);
    setPrintSettings(settings);
    setPrintSettingsChanged(false);
  };

  // Reload company info when switching tabs to ensure latest contact info
  useEffect(() => {
    loadCompanyInfo();
  }, [activeTabId]);

  const loadCompanyInfo = async () => {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const data = await res.json();
        
        // Convert relative logo URL to absolute URL
        let logoUrl = data.logo_url || '';
        if (logoUrl && logoUrl.startsWith('/api/logo/')) {
          logoUrl = `${window.location.origin}${logoUrl}`;
        }
        
        setCompanyContact({
          companyName: data.company_name || 'PUNTOGRAF DIGITAL SAS',
          nit: data.nit || '901858435-1',
          address: data.address || 'Carrera 69 P 70-67',
          phone: data.phone || 'TEL 601 6604511 - 601 5644073',
          whatsapp: data.whatsapp || '3212070033',
          email: data.email || 'ctppuntografdigital@gmail.com',
          logoUrl: logoUrl,
        });
      }
    } catch (error) {
      console.error('Error loading company info:', error);
    }
  };



  const loadCatalogs = async () => {
    try {
      const [productsRes, pinzasRes, lineaturasRes] = await Promise.all([
        fetch('/api/products'),
        fetch('/api/pinzas'),
        fetch('/api/lineaturas'),
      ]);

      const productsData: Product[] = await productsRes.json();
      const pinzasData: CatalogItem[] = await pinzasRes.json();
      const lineaturasData: CatalogItem[] = await lineaturasRes.json();

      setProducts(productsData);
      setPinzas(pinzasData.map(p => p.name));
      setLineaturas(lineaturasData.map(l => l.name));
    } catch (error) {
      console.error('Error loading catalogs:', error);
    }
  };

  const loadOrder = async (id: number, targetTabId?: string) => {
    setIsLoading(true);
    setSaveMessage('');
    try {
      console.log('Loading order ID:', id);
      const response = await fetch(`/api/orders/${id}`, {
        signal: AbortSignal.timeout(10000)
      });
      
      console.log('Response status:', response.status);
      
      if (response.ok) {
        const data = await response.json();
        console.log('Order data received:', data);
        
        if (!data || !data.order) {
          setSaveMessage('⚠️ Error: La orden no tiene datos válidos');
          setIsLoading(false);
          return;
        }
        
        const { order, items: orderItems } = data;
        
        // Load order data
        setOrderId(order.id);
        setOrderNumber(order.order_number);
        setClientName(order.client_name || '');
        setClientNit(order.client_nit || '');
        setClientPhone(order.client_phone || '');
        setClientAddress(order.client_address || '');
        setClientCity(order.client_city || '');
        setVendorName(order.vendor_name || '');
        setObservations(order.observations || '');
        setIvaPercentage(order.iva_percentage || 19);
        setIsSaved(true);
        
        // Cargar campos inmutables originales (para reimpresiones fieles)
        setOriginalOrderDate(order.original_order_date || order.order_date || null);
        setOriginalOrderTime(order.original_order_time || order.order_time || null);
        setOriginalVendorName(order.original_vendor_name || order.vendor_name || null);
        
        // Load items with inventory info
        const initialItems = Array.from({ length: 8 }, (_, i) => createEmptyItem(i + 1));
        if (orderItems && Array.isArray(orderItems)) {
          orderItems.forEach((item: any) => {
            const index = item.item_number - 1;
            if (index >= 0 && index < 8) {
              initialItems[index] = {
                itemNumber: item.item_number,
                quantity: item.quantity || 0,
                description: item.description || '',
                pinza: item.pinza || '',
                lineatura: item.lineatura || '',
                hasDQ: item.has_sq === 1,
                hasC: item.has_c === 1,
                hasM: item.has_m === 1,
                hasY: item.has_y === 1,
                hasK: item.has_k === 1,
                hasGrayscale: item.has_grayscale === 1,
                hasPantone: item.has_pantone === 1,
                pantoneCode: item.pantone_code || '',
                unitPrice: item.unit_price || 0,
                totalPrice: item.total_price || 0,
                productId: item.product_id || undefined,
                hasInventory: item.has_inventory === 1,
                stockQuantity: item.stock_quantity,
              };
            }
          });
        }
        setItems(initialItems);
        
        // Sincronizar inmediatamente con el contexto de pestañas para evitar pérdida de datos
        const tabIdToUpdate = targetTabId || activeTabId;
        if (tabIdToUpdate) {
          updateTab(tabIdToUpdate, {
            orderId: order.id,
            orderNumber: order.order_number,
            clientName: order.client_name || '',
            clientNit: order.client_nit || '',
            clientPhone: order.client_phone || '',
            clientAddress: order.client_address || '',
            clientCity: order.client_city || '',
            vendorName: order.vendor_name || '',
            observations: order.observations || '',
            ivaPercentage: order.iva_percentage || 19,
            items: initialItems,
            isSaved: true,
          });
        }
        
        console.log('Order loaded successfully');
      } else {
        const errorText = await response.text();
        console.error('Error response:', response.status, errorText);
        let errorMsg = 'Error al cargar la orden';
        
        if (response.status === 404) {
          errorMsg = '⚠️ Esta orden no existe en esta base de datos. Nota: La vista previa y la app publicada usan bases de datos separadas.';
        } else if (response.status >= 500) {
          errorMsg = '⚠️ Error del servidor al cargar la orden';
        } else {
          try {
            const errorData = JSON.parse(errorText);
            errorMsg = `⚠️ ${errorData.error || errorMsg}`;
          } catch {
            errorMsg = `⚠️ Error ${response.status}: ${errorText.substring(0, 100)}`;
          }
        }
        
        setSaveMessage(errorMsg);
      }
    } catch (error) {
      console.error('Error loading order:', error);
      let errorMsg = 'Error al cargar la orden';
      
      if (error instanceof Error) {
        if (error.name === 'TimeoutError') {
          errorMsg = '⚠️ La carga está tardando mucho. Verifique su conexión.';
        } else if (error.message.includes('fetch')) {
          errorMsg = '⚠️ No se pudo conectar con el servidor.';
        } else {
          errorMsg = `⚠️ Error: ${error.message}`;
        }
      }
      
      setSaveMessage(errorMsg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddProduct = async (name: string, price: number) => {
    if (isAddingProduct) return;
    
    setIsAddingProduct(true);
    info('Agregando producto...');
    
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, price }),
      });

      if (res.ok) {
        const newProduct = await res.json();
        setProducts([...products, newProduct]);
        success(`Producto "${name}" agregado correctamente`);
      } else {
        showError('Error al agregar producto');
      }
    } catch (error) {
      console.error('Error adding product:', error);
      showError('Error al conectar con el servidor');
    } finally {
      setIsAddingProduct(false);
    }
  };

  const handleAddPinza = async (name: string) => {
    if (isAddingPinza) return;
    
    setIsAddingPinza(true);
    info('Agregando pinza...');
    
    try {
      const res = await fetch('/api/pinzas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });

      if (res.ok) {
        setPinzas([...pinzas, name]);
        success(`Pinza "${name}" agregada correctamente`);
      } else {
        showError('Error al agregar pinza');
      }
    } catch (error) {
      console.error('Error adding pinza:', error);
      showError('Error al conectar con el servidor');
    } finally {
      setIsAddingPinza(false);
    }
  };

  const handleAddLineatura = async (name: string) => {
    if (isAddingLineatura) return;
    
    setIsAddingLineatura(true);
    info('Agregando lineatura...');
    
    try {
      const res = await fetch('/api/lineaturas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });

      if (res.ok) {
        setLineaturas([...lineaturas, name]);
        success(`Lineatura "${name}" agregada correctamente`);
      } else {
        showError('Error al agregar lineatura');
      }
    } catch (error) {
      console.error('Error adding lineatura:', error);
      showError('Error al conectar con el servidor');
    } finally {
      setIsAddingLineatura(false);
    }
  };

  const handleClientSelect = (client: Client) => {
    // Si es una orden ya guardada, pedir confirmación antes de cambiar cliente
    if (isSaved && clientName && client.name !== clientName) {
      const confirmed = window.confirm(
        `¿Está seguro de cambiar el cliente de esta orden?\n\n` +
        `Cliente actual: ${clientName}\n` +
        `Nuevo cliente: ${client.name}\n` +
        `Orden: ${orderNumber}\n\n` +
        `⚠️⚠️⚠️ ADVERTENCIA ⚠️⚠️⚠️\n\n` +
        `ESTE CAMBIO AFECTARÁ TODA LA ORDEN\n\n` +
        `✅✅✅ DEBE REIMPRIMIR ✅✅✅`
      );
      
      if (!confirmed) {
        return; // No cambiar si el usuario cancela
      }
    }
    
    setClientName(client.name);
    setClientNit(client.nit);
    setClientPhone(client.phone || '');
    setClientAddress(client.address || '');
    setClientCity(client.city || '');
  };

  const handleClientAdded = (client: Client) => {
    // Update all client fields in the form
    setClientName(client.name);
    setClientNit(client.nit);
    setClientPhone(client.phone || '');
    setClientAddress(client.address || '');
    setClientCity(client.city || '');
    setEditingClient(null);
  };

  const handleItemChange = (index: number, field: string, value: any, additionalFields?: Record<string, any>) => {
    setItems(prevItems => {
      const newItems = [...prevItems];
      let item = { ...newItems[index], [field]: value };
      
      // Apply additional fields if provided
      if (additionalFields) {
        item = { ...item, ...additionalFields };
      }
      
      if (field === 'quantity' || field === 'unitPrice' || additionalFields?.unitPrice !== undefined) {
        item.totalPrice = item.quantity * item.unitPrice;
      }
      
      newItems[index] = item;
      return newItems;
    });
  };

  const subtotal = items.reduce((sum, item) => sum + item.totalPrice, 0);
  const ivaAmount = Math.ceil(subtotal * (ivaPercentage / 100));
  const total = subtotal + ivaAmount;

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const handlePrintSettingChange = (key: keyof PrintSettings, value: number) => {
    const newSettings = { ...printSettings, [key]: value };
    setPrintSettings(newSettings);
    setPrintSettingsChanged(true);
  };

  const handleSavePrintSettings = async () => {
    setSavingPrintSettings(true);
    setPrintSettingsSaveMessage('');
    
    const success = await savePrintSettingsToDatabase(user?.id || null, printSettings);
    
    if (success) {
      setPrintSettingsChanged(false);
      setPrintSettingsSaveMessage('✓ Configuración guardada');
      setTimeout(() => setPrintSettingsSaveMessage(''), 3000);
    } else {
      setPrintSettingsSaveMessage('⚠️ Error al guardar');
      setTimeout(() => setPrintSettingsSaveMessage(''), 3000);
    }
    
    setSavingPrintSettings(false);
  };

  const handleResetPrintSettings = () => {
    setPrintSettings(DEFAULT_PRINT_SETTINGS);
    setPrintSettingsChanged(true);
  };

  // Función de validación centralizada - verifica TODO antes de permitir imprimir
  const validateOrderForPrint = (): { valid: boolean; errors: string[] } => {
    console.log('🔍 EJECUTANDO VALIDACIÓN COMPLETA');
    const errors: string[] = [];

    // 1. VALIDAR CLIENTE (obligatorio)
    const currentClientName = clientName?.trim() || '';
    console.log('Cliente:', currentClientName);
    
    if (!currentClientName) {
      errors.push('❌ FALTA NOMBRE DEL CLIENTE');
    }

    // 2. VALIDAR CADA ÍTEM
    const incompleteItemDetails: string[] = [];
    let completeItemCount = 0;
    
    items.forEach((item, index) => {
      console.log(`\n📋 Validando Ítem ${index + 1}:`, {
        quantity: item.quantity,
        description: item.description,
        unitPrice: item.unitPrice
      });
      
      // Verificar cada campo con validación ULTRA estricta
      const hasQuantity = 
        typeof item.quantity === 'number' && 
        !isNaN(item.quantity) && 
        Number.isFinite(item.quantity) &&
        item.quantity > 0;
      
      const hasDescription = 
        typeof item.description === 'string' &&
        item.description.trim().length > 0;
      
      const hasPrice = 
        typeof item.unitPrice === 'number' && 
        !isNaN(item.unitPrice) && 
        Number.isFinite(item.unitPrice) &&
        item.unitPrice > 0;
      
      // Si tiene CUALQUIER dato, debe tener TODO
      const hasAnyData = hasQuantity || hasDescription || hasPrice;
      const hasAllData = hasQuantity && hasDescription && hasPrice;
      
      if (hasAnyData && !hasAllData) {
        // ÍTEM INCOMPLETO - determinar qué falta
        const missing: string[] = [];
        if (!hasQuantity) missing.push('CANTIDAD');
        if (!hasDescription) missing.push('DESCRIPCIÓN');
        if (!hasPrice) missing.push('VALOR');
        
        const errorMsg = `❌ Ítem ${index + 1}: Falta ${missing.join(', ')}`;
        incompleteItemDetails.push(errorMsg);
        console.error(errorMsg);
      } else if (hasAllData) {
        completeItemCount++;
        console.log(`✅ Ítem ${index + 1} está COMPLETO`);
      } else {
        console.log(`⚪ Ítem ${index + 1} está vacío (OK)`);
      }
    });
    
    // 3. VERIFICAR QUE HAY AL MENOS UN ÍTEM COMPLETO
    if (completeItemCount === 0) {
      errors.push('❌ NO HAY ÍTEMS COMPLETOS - Debe agregar al menos un ítem con cantidad, descripción y valor');
    }
    
    // 4. AGREGAR DETALLES DE ÍTEMS INCOMPLETOS
    if (incompleteItemDetails.length > 0) {
      errors.push(...incompleteItemDetails);
    }
    
    // Resultado final
    const isValid = errors.length === 0;
    console.log(`\n${isValid ? '✅' : '❌'} VALIDACIÓN ${isValid ? 'APROBADA' : 'RECHAZADA'}`);
    if (!isValid) {
      console.error('Errores encontrados:', errors);
    }
    
    return { valid: isValid, errors };
  };

  const handlePrint = async () => {
    if (isPrinting || isSaving) return;
    
    // GUARDAR AJUSTES DE IMPRESIÓN PRIMERO (antes de validar)
    // Esto asegura que los cambios se guarden incluso si la validación falla
    if (printSettingsChanged) {
      console.log('💾 Guardando ajustes de impresión antes de validar...');
      await savePrintSettingsToDatabase(user?.id || null, printSettings);
      setPrintSettingsChanged(false);
    }
    
    // USAR VALIDACIÓN CENTRALIZADA
    console.log('🖨️ BOTÓN IMPRIMIR presionado - Iniciando validación...');
    const validation = validateOrderForPrint();
    
    if (!validation.valid) {
      console.error('❌ IMPRESIÓN BLOQUEADA POR VALIDACIÓN');
      const msg = `❌ IMPRESIÓN BLOQUEADA\n\n${validation.errors.join('\n\n')}\n\n⚠️ REGLA: Si un ítem tiene CUALQUIER dato (cantidad, descripción o valor), DEBE tener los 3 campos completos.\n\n✅ CORRIJA los errores antes de imprimir.`;
      showError('Corrija los errores antes de imprimir');
      alert(msg);
      setSaveMessage(`❌ CORRIJA LOS ERRORES ANTES DE IMPRIMIR`);
      setTimeout(() => setSaveMessage(''), 15000);
      return;
    }
    
    console.log('✅ VALIDACIÓN APROBADA - Procediendo con guardado e impresión');
    
    // 🛡️ PROTECCIÓN ANTI-DUPLICADO: Verificar número de orden ANTES de proceder
    if (!isSaved) {
      // Si es orden nueva, verificamos que NO haya sido asignada previamente
      console.log('🔍 Orden nueva - verificando que no exista número asignado previamente');
      if (orderNumber && orderId) {
        console.warn('⚠️ ADVERTENCIA: Orden nueva pero ya tiene número asignado');
        const confirmReassign = window.confirm(
          `⚠️ ADVERTENCIA DE SEGURIDAD\n\n` +
          `Esta orden tiene el número ${orderNumber} asignado pero marcada como "no guardada".\n\n` +
          `Esto puede indicar:\n` +
          `• Un intento previo de guardado que falló\n` +
          `• Un posible conflicto de número de orden\n\n` +
          `¿Desea verificar el estado de esta orden antes de imprimir?\n\n` +
          `Se recomienda: Cancelar y revisar la lista de órdenes recientes.`
        );
        
        if (!confirmReassign) {
          setIsPrinting(false);
          setSaveMessage('⚠️ Impresión cancelada - Verifique el estado de la orden en la lista de órdenes');
          return;
        }
      }
    } else {
      // Si es orden existente, verificamos que el número y ID sean consistentes
      console.log('🔍 Orden existente - verificando consistencia de número y ID');
      if (!orderNumber || !orderId) {
        console.error('❌ ERROR CRÍTICO: Orden marcada como guardada pero falta número o ID');
        const errorMsg = `❌ ERROR DE CONSISTENCIA\n\n` +
          `La orden está marcada como guardada pero:\n` +
          `• Número de orden: ${orderNumber || 'FALTA'}\n` +
          `• ID de orden: ${orderId || 'FALTA'}\n\n` +
          `NO SE PUEDE IMPRIMIR. Contacte al administrador.`;
        alert(errorMsg);
        setSaveMessage('❌ ERROR: Datos de orden inconsistentes');
        setIsPrinting(false);
        return;
      }
      
      // Verificar en servidor que la orden existe y el número coincide
      try {
        console.log(`🔍 Verificando orden ${orderId} con número ${orderNumber} en servidor...`);
        const verifyResponse = await fetch(`/api/orders/${orderId}`, {
          signal: AbortSignal.timeout(5000)
        });
        
        if (!verifyResponse.ok) {
          console.error(`❌ ERROR: Orden ${orderId} no encontrada en servidor`);
          const errorMsg = `❌ ERROR DE VERIFICACIÓN\n\n` +
            `No se pudo verificar la orden ${orderNumber} en el servidor.\n\n` +
            `Posibles causas:\n` +
            `• La orden fue eliminada\n` +
            `• Problemas de conexión\n\n` +
            `NO SE PUEDE IMPRIMIR hasta verificar.`;
          alert(errorMsg);
          setSaveMessage(`❌ ERROR: Orden ${orderId} no encontrada`);
          setIsPrinting(false);
          return;
        }
        
        const verifyData = await verifyResponse.json();
        const serverOrderNumber = verifyData.order?.order_number;
        
        if (serverOrderNumber !== orderNumber) {
          console.error(`❌ CONFLICTO DE NÚMERO: Local=${orderNumber}, Servidor=${serverOrderNumber}`);
          const errorMsg = `❌ CONFLICTO DETECTADO\n\n` +
            `Número de orden inconsistente:\n` +
            `• En su pantalla: ${orderNumber}\n` +
            `• En el servidor: ${serverOrderNumber}\n\n` +
            `Esto indica un problema de sincronización.\n\n` +
            `ACCIÓN REQUERIDA: Recargue la página y vuelva a intentar.`;
          alert(errorMsg);
          setSaveMessage('❌ CONFLICTO: Número de orden no coincide');
          setIsPrinting(false);
          return;
        }
        
        console.log(`✅ Verificación exitosa: Orden ${orderId} con número ${orderNumber} confirmada`);
      } catch (error) {
        console.error('❌ Error verificando orden en servidor:', error);
        const errorMsg = `❌ ERROR DE CONEXIÓN\n\n` +
          `No se pudo verificar la orden en el servidor.\n\n` +
          `Esto puede deberse a:\n` +
          `• Problemas de conexión a internet\n` +
          `• Servidor temporalmente no disponible\n\n` +
          `NO SE PUEDE IMPRIMIR sin verificar primero.\n\n` +
          `Espere unos segundos y vuelva a intentar.`;
        alert(errorMsg);
        setSaveMessage('❌ ERROR: No se pudo verificar la orden');
        setIsPrinting(false);
        return;
      }
    }
    
    setIsPrinting(true);
    info('Preparando impresión...');
    
    // Hide settings panel
    setShowPrintSettings(false);
    
    // Always save/update before printing
    const saved = await handleSave(true); // true = don't close tab
    
    // If save was successful, print and close
    if (saved) {
      // Preload logo image if present to ensure it's cached before printing
      if (companyContact.logoUrl) {
        const img = new Image();
        img.src = companyContact.logoUrl;
        await new Promise((resolve) => {
          img.onload = resolve;
          img.onerror = resolve; // Continue even if logo fails to load
          // Timeout after 2 seconds
          setTimeout(resolve, 2000);
        });
      }
      
      success('Documento listo para imprimir');
      
      // Set up event listener to close tab after printing completes
      const handleAfterPrint = () => {
        window.removeEventListener('afterprint', handleAfterPrint);
        setIsPrinting(false);
        // Close tab after user finishes printing
        if (activeTabId) {
          closeTab(activeTabId);
        }
      };
      
      window.addEventListener('afterprint', handleAfterPrint);
      
      setTimeout(() => {
        window.print();
      }, 500);
    } else {
      setIsPrinting(false);
    }
  };

  const handleSave = async (dontCloseTab = false): Promise<boolean> => {
    // USAR LA MISMA VALIDACIÓN CENTRALIZADA
    console.log('💾 BOTÓN GUARDAR presionado - Usando validación centralizada...');
    const validation = validateOrderForPrint();
    
    if (!validation.valid) {
      console.error('❌ GUARDADO BLOQUEADO POR VALIDACIÓN');
      const msg = `❌ GUARDADO BLOQUEADO\n\n${validation.errors.join('\n\n')}\n\n⚠️ REGLA: Si un ítem tiene CUALQUIER dato (cantidad, descripción o valor), DEBE tener los 3 campos completos.\n\n✅ CORRIJA los errores antes de guardar.`;
      alert(msg);
      setSaveMessage(`❌ CORRIJA LOS ERRORES ANTES DE GUARDAR`);
      setTimeout(() => setSaveMessage(''), 15000);
      return false;
    }
    
    console.log('✅ VALIDACIÓN APROBADA - Procediendo con guardado');

    // 🛡️ PROTECCIÓN ANTI-DUPLICADO ESTRICTA (IGUAL QUE IMPRIMIR)
    if (!isSaved) {
      // Si es orden nueva, verificamos que NO haya sido asignada previamente
      console.log('🔍 Orden nueva - verificando que no exista número asignado previamente');
      if (orderNumber && orderId) {
        console.warn('⚠️ ADVERTENCIA: Orden nueva pero ya tiene número asignado');
        const confirmReassign = window.confirm(
          `⚠️ ADVERTENCIA DE SEGURIDAD\n\n` +
          `Esta orden tiene el número ${orderNumber} asignado pero marcada como "no guardada".\n\n` +
          `Esto puede indicar:\n` +
          `• Un intento previo de guardado que falló\n` +
          `• Un posible conflicto de número de orden\n\n` +
          `¿Desea verificar el estado de esta orden antes de guardar?\n\n` +
          `Se recomienda: Cancelar y revisar la lista de órdenes recientes.`
        );
        
        if (!confirmReassign) {
          setSaveMessage('⚠️ Guardado cancelado - Verifique el estado de la orden en la lista de órdenes');
          return false;
        }
      }
    } else {
      // Si es orden existente, verificamos que el número y ID sean consistentes
      console.log('🔍 Orden existente - verificando consistencia de número y ID');
      if (!orderNumber || !orderId) {
        console.error('❌ ERROR CRÍTICO: Orden marcada como guardada pero falta número o ID');
        const errorMsg = `❌ ERROR DE CONSISTENCIA\n\n` +
          `La orden está marcada como guardada pero:\n` +
          `• Número de orden: ${orderNumber || 'FALTA'}\n` +
          `• ID de orden: ${orderId || 'FALTA'}\n\n` +
          `NO SE PUEDE GUARDAR. Contacte al administrador.`;
        alert(errorMsg);
        setSaveMessage('❌ ERROR: Datos de orden inconsistentes');
        return false;
      }
      
      // Verificar en servidor que la orden existe y el número coincide
      try {
        console.log(`🔍 Verificando orden ${orderId} con número ${orderNumber} en servidor...`);
        const verifyResponse = await fetch(`/api/orders/${orderId}`, {
          signal: AbortSignal.timeout(5000)
        });
        
        if (!verifyResponse.ok) {
          console.error(`❌ ERROR: Orden ${orderId} no encontrada en servidor`);
          const errorMsg = `❌ ERROR DE VERIFICACIÓN\n\n` +
            `No se pudo verificar la orden ${orderNumber} en el servidor.\n\n` +
            `Posibles causas:\n` +
            `• La orden fue eliminada\n` +
            `• Problemas de conexión\n\n` +
            `NO SE PUEDE GUARDAR hasta verificar.`;
          alert(errorMsg);
          setSaveMessage(`❌ ERROR: Orden ${orderId} no encontrada`);
          return false;
        }
        
        const verifyData = await verifyResponse.json();
        const serverOrderNumber = verifyData.order?.order_number;
        
        if (serverOrderNumber !== orderNumber) {
          console.error(`❌ CONFLICTO DE NÚMERO: Local=${orderNumber}, Servidor=${serverOrderNumber}`);
          const errorMsg = `❌ CONFLICTO DETECTADO\n\n` +
            `Número de orden inconsistente:\n` +
            `• En su pantalla: ${orderNumber}\n` +
            `• En el servidor: ${serverOrderNumber}\n\n` +
            `Esto indica un problema de sincronización.\n\n` +
            `ACCIÓN REQUERIDA: Recargue la página y vuelva a intentar.`;
          alert(errorMsg);
          setSaveMessage('❌ CONFLICTO: Número de orden no coincide');
          return false;
        }
        
        console.log(`✅ Verificación exitosa: Orden ${orderId} con número ${orderNumber} confirmada`);
      } catch (error) {
        console.error('❌ Error verificando orden en servidor:', error);
        const errorMsg = `❌ ERROR DE CONEXIÓN\n\n` +
          `No se pudo verificar la orden en el servidor.\n\n` +
          `Esto puede deberse a:\n` +
          `• Problemas de conexión a internet\n` +
          `• Servidor temporalmente no disponible\n\n` +
          `NO SE PUEDE GUARDAR sin verificar primero.\n\n` +
          `Espere unos segundos y vuelva a intentar.`;
        alert(errorMsg);
        setSaveMessage('❌ ERROR: No se pudo verificar la orden');
        return false;
      }
      
      // Pedir confirmación para actualizar orden existente
      const confirmed = window.confirm(
        `⚠️ IMPORTANTE: Al actualizar la orden ${orderNumber}, es necesario imprimir nuevamente el documento y reemplazar el anterior en contabilidad.\n\n¿Desea continuar con la actualización?`
      );
      
      if (!confirmed) {
        return false;
      }
    }

    setIsSaving(true);
    setSaveMessage('');

    try {
      let saveOrderId = orderId;
      let saveOrderNumber = orderNumber;

      // If not saved yet, reserve a new order number
      if (!isSaved) {
        info('Reservando número de orden...');
        
        try {
          console.log('🔢 INICIANDO RESERVA de número consecutivo...');
          const reserveResponse = await fetch('/api/orders/reserve', {
            method: 'POST',
            signal: AbortSignal.timeout(10000)
          });

          if (!reserveResponse.ok) {
            const errorText = await reserveResponse.text();
            console.error('❌ ERROR en reserva:', errorText);
            const errorMsg = '⚠️ Error al reservar número de orden. Verifique su conexión.';
            showError(errorMsg);
            setSaveMessage(errorMsg);
            setIsSaving(false);
            return false;
          }

          const reserveData = await reserveResponse.json();
          saveOrderId = reserveData.orderId;
          saveOrderNumber = reserveData.orderNumber;
          
          console.log(`✅ NÚMERO RESERVADO: ${saveOrderNumber} (ID: ${saveOrderId})`);
          
          // 🛡️ VERIFICACIÓN INMEDIATA: Confirmar que el número reservado no existe como orden completa
          console.log(`🔍 Verificando que el número ${saveOrderNumber} no esté en uso...`);
          try {
            const checkResponse = await fetch(`/api/orders/${saveOrderId}`, {
              signal: AbortSignal.timeout(5000)
            });
            
            if (checkResponse.ok) {
              const checkData = await checkResponse.json();
              
              // Si la orden existe Y tiene cliente asignado, es un conflicto GRAVE
              if (checkData.order && checkData.order.client_name && checkData.order.client_name !== 'RESERVADO') {
                console.error(`❌ CONFLICTO CRÍTICO: El número ${saveOrderNumber} ya tiene cliente: ${checkData.order.client_name}`);
                const errorMsg = `❌ ERROR CRÍTICO: NÚMERO DUPLICADO\n\n` +
                  `El número ${saveOrderNumber} que se intentó asignar\n` +
                  `YA ESTÁ EN USO por otra orden:\n\n` +
                  `Cliente: ${checkData.order.client_name}\n` +
                  `Vendedor: ${checkData.order.vendor_name}\n\n` +
                  `Esto NO debería ocurrir.\n\n` +
                  `ACCIÓN INMEDIATA: NO GUARDAR.\n` +
                  `Contacte al administrador de inmediato.`;
                alert(errorMsg);
                setSaveMessage(`❌ NÚMERO DUPLICADO: ${saveOrderNumber}`);
                setIsSaving(false);
                return false;
              }
              
              console.log(`✅ Número ${saveOrderNumber} verificado - es placeholder o nuevo`);
            } else {
              console.log(`✅ Número ${saveOrderNumber} no existe aún (esperado para nuevas órdenes)`);
            }
          } catch (verifyError) {
            console.warn('⚠️ No se pudo verificar el número (timeout o conexión), pero continuando...', verifyError);
            // Continuamos porque el timeout puede ser normal en conexiones lentas
          }
          
        } catch (error) {
          console.error('❌ ERROR en fetch de reserva:', error);
          let errorMsg = '⚠️ Error al conectar con el servidor';
          if (error instanceof Error) {
            if (error.name === 'TimeoutError') {
              errorMsg = '⚠️ La conexión está tardando mucho. Verifique su internet.';
            } else if (error.message.includes('fetch')) {
              errorMsg = '⚠️ No se pudo conectar con el servidor. Verifique su conexión.';
            }
          }
          showError(errorMsg);
          setSaveMessage(errorMsg);
          setIsSaving(false);
          return false;
        }
      }

      // Save the order data (create new or update existing)
      console.log(`💾 GUARDANDO orden ${saveOrderNumber} (ID: ${saveOrderId})...`);
      console.log(`📋 Cliente: ${clientName}, Vendedor: ${vendorName || user?.name}, Total: ${formatCurrency(total)}`);
      
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          orderId: saveOrderId,
          orderNumber: saveOrderNumber,
          clientName,
          clientNit,
          clientPhone,
          clientAddress,
          clientCity,
          vendorName: vendorName || user?.name || 'Vendedor',
          subtotal,
          ivaPercentage,
          ivaAmount,
          total,
          observations,
          items,
        }),
        signal: AbortSignal.timeout(15000)
      });

      if (response.ok) {
        const responseData = await response.json();
        console.log(`✅ GUARDADO EXITOSO: ${saveOrderNumber}`);
        
        // 🛡️ VERIFICACIÓN POST-GUARDADO: Confirmar que el número guardado es el correcto
        if (responseData.order && responseData.order.order_number !== saveOrderNumber) {
          console.error(`❌ CONFLICTO POST-GUARDADO: Esperado ${saveOrderNumber}, Recibido ${responseData.order.order_number}`);
          const errorMsg = `❌ ERROR DE VERIFICACIÓN\n\n` +
            `Se intentó guardar con número: ${saveOrderNumber}\n` +
            `Pero el servidor confirmó: ${responseData.order.order_number}\n\n` +
            `Esto indica un problema de sincronización GRAVE.\n\n` +
            `Contacte al administrador INMEDIATAMENTE.`;
          alert(errorMsg);
          setSaveMessage(`❌ CONFLICTO: Número no coincide`);
          setIsSaving(false);
          return false;
        }
        
        const wasUpdate = isSaved;
        setOrderId(saveOrderId);
        setOrderNumber(saveOrderNumber);
        setIsSaved(true);
        
        if (wasUpdate) {
          const msg = `Orden ${saveOrderNumber} actualizada correctamente`;
          success(msg);
          setSaveMessage(`✓ ${msg}`);
          console.log(`📝 ACTUALIZACIÓN de orden existente completada`);
        } else {
          success(`Orden ${saveOrderNumber} guardada exitosamente`);
          setSaveMessage(`✓ Orden ${saveOrderNumber} guardada exitosamente`);
          console.log(`🎉 CREACIÓN de nueva orden completada`);
        }
        
        // CIERRE DE PESTAÑA - Siempre al guardar o actualizar (excepto cuando viene de imprimir)
        if (!dontCloseTab && activeTabId) {
          console.log(`🚪 Cerrando pestaña ${activeTabId} después de ${wasUpdate ? 'actualizar' : 'guardar'}...`);
          // Cerrar pestaña inmediatamente después de mostrar el mensaje
          closeTab(activeTabId);
        }
        
        return true;
      } else {
        const errorText = await response.text();
        console.error('❌ ERROR en respuesta de guardado:', errorText);
        let errorMsg = 'No se pudo guardar la orden';
        try {
          const error = JSON.parse(errorText);
          errorMsg = error.error || errorMsg;
        } catch {
          errorMsg = `Error ${response.status}: ${errorText.substring(0, 50)}`;
        }
        showError(errorMsg);
        setSaveMessage(`⚠️ ${errorMsg}`);
        return false;
      }
    } catch (error) {
      console.error('Error saving order:', error);
      let errorMsg = '⚠️ No se pudo conectar con el servidor';
      
      if (error instanceof Error) {
        if (error.name === 'TimeoutError') {
          errorMsg = '⚠️ El servidor está tardando mucho en responder. Intente de nuevo.';
        } else if (error.message.includes('fetch') || error.message.includes('network')) {
          errorMsg = '⚠️ Error de conexión. Verifique su internet y vuelva a intentar.';
        } else {
          errorMsg = `⚠️ Error: ${error.message}`;
        }
      }
      
      showError(errorMsg);
      setSaveMessage(errorMsg);
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // Block Ctrl+P keyboard shortcut completely
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Detect Ctrl+P (Windows/Linux) or Cmd+P (Mac)
      if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
        e.preventDefault(); // Prevent default browser print dialog
        e.stopPropagation(); // Stop event from bubbling
        e.stopImmediatePropagation(); // Ensure no other handlers run
        
        // Show message to use the green button instead
        alert('Por favor use el botón verde IMPRIMIR en lugar de Control+P');
        return false;
      }
    };

    // Add event listener with capture phase to intercept before browser
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, []);

  // Convert simplified settings to full print template settings
  const getFullPrintSettings = () => ({
    rowHeight: printSettings.rowHeight,
    headerSize: printSettings.fontSize,
    orderBoxSize: printSettings.contentBoxScale,
    tableHeight: 68,
    totalsSize: printSettings.contentBoxScale,
    globalScale: printSettings.globalScale,
    verticalScale: printSettings.verticalScale,
    marginTop: printSettings.marginTop,
    marginLeft: printSettings.marginLeft,
    marginRight: printSettings.marginRight,
    gapHeaderTable: 2,
    gapTableFooter: 2,
    logoHeight: printSettings.logoHeight,
    companyTextScale: printSettings.fontSize,
    clienteScale: printSettings.clientScale,
    ordenTituloScale: printSettings.orderNumberScale,
    ordenNumeroScale: printSettings.orderNumberScale,
    fechaVendedorScale: printSettings.fontSize,
    tableHeaderScale: printSettings.fontSize,
    itemCantScale: printSettings.fontSize,
    descriptionFontScale: printSettings.descriptionScale,
    productColScale: printSettings.fontSize,
    priceColScale: printSettings.fontSize,
    observacionesScale: printSettings.fontSize,
    totalsLabelScale: printSettings.fontSize,
    totalsValueScale: printSettings.fontSize,
    emailScale: printSettings.contactScale,
    unitPriceScale: printSettings.unitPriceScale,
    totalPriceScale: printSettings.totalPriceScale,
    direccionScale: printSettings.contactScale,
    telefonoScale: printSettings.contactScale,
    whatsappScale: printSettings.contactScale,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center">
        <div className="text-center">
          <div className="text-xl text-gray-600">Cargando orden...</div>
        </div>
      </div>
    );
  }

  return (
    <>
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/20 no-print page-enter">
      {/* Toast notifications */}
      {toasts.map((toast, index) => (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onClose={() => hideToast(toast.id)}
          index={index}
        />
      ))}
      
      {/* Tabs Bar */}
      <OrderTabs />
      
      <div className="max-w-[1600px] mx-auto px-6 py-6 print-container" style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'top center' }}>
        <div className="flex justify-between items-center mb-6 no-print">
          <div className="flex items-center space-x-4">
            <Link
              to="/"
              className="flex items-center space-x-2 text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Volver</span>
            </Link>
            <h2 className="text-2xl font-bold text-gray-900">{isSaved ? 'Editar Orden de Pedido' : 'Nueva Orden de Pedido'}</h2>
            {tabs.length > 1 && (
              <span className="text-sm font-medium text-gray-500 bg-gray-100 px-3 py-1 rounded-full">({tabs.length} órdenes abiertas)</span>
            )}
          </div>
          <div className="flex items-center space-x-3">
            {saveMessage && (
              <span className={`text-xs font-semibold ${saveMessage.includes('Error') || saveMessage.includes('⚠️') ? 'text-red-600' : 'text-green-600'}`}>
                {saveMessage}
              </span>
            )}

            <div className="flex items-center space-x-3">
              <div className="flex items-center bg-gray-200 rounded-xl shadow-sm">
                <button
                  onClick={() => {
                    const newZoom = Math.max(0.5, zoomLevel - 0.1);
                    setZoomLevel(newZoom);
                    localStorage.setItem('puntograf_order_zoom', newZoom.toString());
                  }}
                  className="px-2.5 py-2 text-gray-700 hover:bg-gray-300 rounded-l-xl transition-colors"
                  title="Reducir zoom"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="px-3 py-2 text-xs font-semibold text-gray-700 border-x border-gray-300">
                  {Math.round(zoomLevel * 100)}%
                </span>
                <button
                  onClick={() => {
                    const newZoom = Math.min(1.2, zoomLevel + 0.1);
                    setZoomLevel(newZoom);
                    localStorage.setItem('puntograf_order_zoom', newZoom.toString());
                  }}
                  className="px-2.5 py-2 text-gray-700 hover:bg-gray-300 rounded-r-xl transition-colors"
                  title="Aumentar zoom"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
              
              <div className="flex flex-col items-end gap-1">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowPrintPreview(true)}
                    className="flex items-center space-x-2 px-4 py-3 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all shadow-md hover:shadow-lg"
                    title="Vista previa de impresión"
                  >
                    <Eye className="w-5 h-5" />
                    <span>Previsualizar</span>
                  </button>
                  <div className="flex items-center">
                    <button 
                      onClick={handlePrint}
                      disabled={isSaving || isPrinting}
                      className={`btn-imprimir-pdf flex items-center space-x-2 px-5 py-3 text-base font-bold rounded-l-xl transition-all shadow-lg ${
                        isSaving || isPrinting
                          ? 'bg-gray-400 cursor-not-allowed'
                          : 'bg-gradient-to-r from-green-500 to-green-600 text-white hover:from-green-600 hover:to-green-700 hover:shadow-xl hover:scale-105'
                      }`}
                    >
                      {isPrinting ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Printer className="w-5 h-5" />
                      )}
                      <span>{isPrinting ? 'Preparando...' : 'IMPRIMIR'}</span>
                    </button>
                    <button 
                      onClick={() => setShowPrintSettings(!showPrintSettings)}
                      className={`px-3 py-3 text-sm rounded-r-xl border-l border-green-700 transition-all ${
                        showPrintSettings
                          ? 'bg-green-700 text-white shadow-lg'
                          : 'bg-gradient-to-r from-green-500 to-green-600 text-white hover:from-green-600 hover:to-green-700 shadow-lg hover:shadow-xl'
                      }`}
                      title="Ajustes de impresión"
                    >
                      <Settings className="w-5 h-5" />
                    </button>
                  </div>
                </div>
                <span className="text-xs font-semibold text-green-700 bg-green-50 px-2 py-0.5 rounded border border-green-200">
                  ← Use este botón para imprimir
                </span>
              </div>
            </div>
            <button 
              onClick={() => handleSave()}
              disabled={isSaving || isPrinting}
              className={`flex items-center space-x-2 px-4 py-2.5 text-sm font-medium rounded-xl transition-all shadow-md ${
                isSaving || isPrinting
                  ? 'bg-gray-400 cursor-not-allowed'
                  : 'bg-gradient-to-r from-blue-600 to-blue-700 text-white hover:from-blue-700 hover:to-blue-800 hover:shadow-lg'
              }`}
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{isSaving ? 'Guardando...' : (isSaved ? 'Actualizar' : 'Guardar')}</span>
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          {/* Header Section with Client Information */}
          <div className="mb-4 pb-4 border-b-2 border-gray-800 print-header">
            <div className="grid grid-cols-2 gap-6">
              {/* Left: Company Info and Client Info */}
              <div className="space-y-3 company-info">
                {/* Company Header */}
                <div className="mb-3">
                  <div className="flex items-start gap-1.5">
                    {companyContact.logoUrl && (
                      <img 
                        src={companyContact.logoUrl} 
                        alt="Logo" 
                        className="w-auto object-contain print-logo"
                        style={{ height: '56px' }}
                      />
                    )}
                    <div>
                      <h3 className="text-lg font-bold text-gray-900">{companyContact.companyName} NIT {companyContact.nit}</h3>
                      <p className="text-xs text-gray-700 mt-1">{companyContact.address} - <Phone className="contact-icon inline w-2.5 h-2.5" /> {companyContact.phone} - <MessageCircle className="contact-icon inline w-2.5 h-2.5" /> <span className="font-bold">{companyContact.whatsapp}</span></p>
                      <p className="text-xs font-bold text-gray-900 mt-1"><Mail className="contact-icon inline w-3 h-3 mr-1" />{companyContact.email}</p>
                    </div>
                  </div>
                </div>
                
                {/* Client Info */}
                <div className="space-y-2">
                  <div>
                    <label className="block text-sm font-bold text-gray-900 mb-1">Cliente</label>
                    <ClientSearchDropdown
                      value={clientName}
                      onSelect={handleClientSelect}
                      onAddNew={() => setShowAddClientModal(true)}
                      onEdit={(client) => {
                        setEditingClient(client);
                        setShowAddClientModal(true);
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-0.5">NIT</label>
                        <input
                          type="text"
                          placeholder="NIT o CC"
                          value={clientNit}
                          onChange={(e) => setClientNit(e.target.value)}
                          tabIndex={-1}
                          className="w-full px-4 py-2 text-base border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-0.5">Teléfono</label>
                        <input
                          type="text"
                          placeholder="Teléfono"
                          value={clientPhone}
                          onChange={(e) => setClientPhone(e.target.value)}
                          tabIndex={-1}
                          className="w-full px-4 py-2 text-base border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-0.5">Dirección</label>
                        <input
                          type="text"
                          placeholder="Dirección"
                          value={clientAddress}
                          onChange={(e) => setClientAddress(e.target.value)}
                          tabIndex={-1}
                          className="w-full px-4 py-2 text-base border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Right: Date/Order and Time/Vendor */}
              <div className="flex flex-col space-y-2 document-info">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-0.5">Fecha</label>
                    <input
                      type="text"
                      value={new Date().toLocaleDateString('es-CO')}
                      readOnly
                      tabIndex={-1}
                      className="w-full px-2 py-0.5 text-xs border border-gray-300 rounded bg-gray-100"
                    />
                  </div>
                  <div className="flex flex-col items-center justify-center">
                    <h2 className="text-base font-bold text-gray-900 mb-1 text-center">ORDEN DE PEDIDO</h2>
                    <div className="bg-gray-100 border-2 border-gray-800 p-2 text-center w-full max-w-[140px]">
                      <p className="text-xs text-gray-600 mb-0.5">N° Orden</p>
                      <p className="text-base font-bold text-red-600">
                        {orderNumber || '(Sin asignar)'}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-0.5">Hora</label>
                    <input
                      type="text"
                      value={new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
                      readOnly
                      tabIndex={-1}
                      className="w-full px-1.5 py-0.5 text-xs border border-gray-300 rounded bg-gray-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-0.5">Vendedor</label>
                    <input
                      type="text"
                      value={vendorName || user?.name || 'Vendedor'}
                      readOnly
                      tabIndex={-1}
                      className="w-full px-1.5 py-0.5 text-xs border border-gray-300 rounded bg-gray-100 cursor-not-allowed"
                      title="El vendedor no puede modificarse"
                    />
                  </div>
                </div>
                {/* Observaciones - Movido aquí debajo de Hora y Vendedor */}
                <div className="mt-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-gray-700">
                      Observaciones (Instrucciones de Producción)
                    </label>
                    <div className="flex items-center gap-1 no-print">
                      <button
                        onClick={() => setObservationsFontSize(Math.max(8, observationsFontSize - 1))}
                        className="px-1.5 py-0.5 text-xs bg-gray-200 hover:bg-gray-300 rounded transition-colors"
                        title="Reducir tamaño"
                      >
                        A-
                      </button>
                      <span className="text-xs text-gray-600 px-1">{observationsFontSize}pt</span>
                      <button
                        onClick={() => setObservationsFontSize(Math.min(20, observationsFontSize + 1))}
                        className="px-1.5 py-0.5 text-xs bg-gray-200 hover:bg-gray-300 rounded transition-colors"
                        title="Aumentar tamaño"
                      >
                        A+
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={observations}
                    onChange={(e) => setObservations(e.target.value)}
                    className="w-full px-2 py-1.5 border border-red-500 rounded focus:outline-none focus:ring-1 focus:ring-red-500 text-red-600 font-bold"
                    style={{ fontSize: `${observationsFontSize}pt` }}
                    placeholder="Si el cliente solicita llevar material, escribir aquí dirección u otra observación"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Items Table */}
          <div className="overflow-x-auto mb-5 min-h-[600px]">
            <table className="w-full text-sm">
              <thead className="bg-gradient-to-r from-gray-50 to-slate-50 border-b-2 border-gray-300">
                <tr>
                  <th className="px-2 py-1.5 text-center font-semibold text-gray-700 text-xs">Ítem</th>
                  <th className="px-2 py-1.5 text-left font-semibold text-gray-700 text-xs">Cant.</th>
                  <th className="px-2 py-1.5 text-left font-semibold text-gray-700 text-xs">
                    <div className="flex items-center justify-between">
                      <span>Descripción</span>
                      <button
                        onClick={() => setShowAddProductModal(true)}
                        className="ml-2 px-2 py-0.5 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors no-print"
                      >
                        +
                      </button>
                    </div>
                  </th>
                  <th className="px-2 py-1.5 text-left font-semibold text-gray-700 text-xs">
                    <div className="flex items-center justify-between">
                      <span>Pinza</span>
                      <button
                        onClick={() => setShowAddPinzaModal(true)}
                        tabIndex={-1}
                        className="ml-1 px-2 py-0.5 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors no-print"
                      >
                        +
                      </button>
                    </div>
                  </th>
                  <th className="px-2 py-1.5 text-left font-semibold text-gray-700 text-xs">
                    <div className="flex items-center justify-between">
                      <span>Lineatura</span>
                      <button
                        onClick={() => setShowAddLineaturaModal(true)}
                        tabIndex={-1}
                        className="ml-1 px-2 py-0.5 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors no-print"
                      >
                        +
                      </button>
                    </div>
                  </th>
                  <th className="px-2 py-1.5 text-center font-semibold text-gray-700 text-xs">DQ</th>
                  <th className="px-2 py-1.5 text-center font-semibold text-gray-700 text-xs">Grises</th>
                  <th className="px-2 py-1.5 text-center font-semibold text-gray-700 text-xs">C</th>
                  <th className="px-2 py-1.5 text-center font-semibold text-gray-700 text-xs">M</th>
                  <th className="px-2 py-1.5 text-center font-semibold text-gray-700 text-xs">Y</th>
                  <th className="px-2 py-1.5 text-center font-semibold text-gray-700 text-xs">K</th>
                  <th className="px-2 py-1.5 text-center font-semibold text-gray-700 text-xs">Pantone</th>
                  <th className="px-2 py-1.5 text-left font-semibold text-gray-700 text-xs">Valor Unit.</th>
                  <th className="px-2 py-1.5 text-right font-semibold text-gray-700 text-xs">Total</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <OrderItemRow
                    key={item.itemNumber}
                    {...item}
                    productId={item.productId}
                    hasInventory={item.hasInventory}
                    stockQuantity={item.stockQuantity}
                    onFieldChange={(field, value, additionalFields) => handleItemChange(index, field, value, additionalFields)}
                    products={products}
                    pinzas={pinzas}
                    lineaturas={lineaturas}
                  />
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals aligned to right side of table */}
          <div className="flex justify-end mb-2 print-totals-row">
            <div className="w-1/3 print-totals-box">
              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-sm text-gray-700">Subtotal:</span>
                  <span className="text-base font-bold text-gray-900">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-sm text-gray-700">IVA:</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={ivaPercentage}
                      onChange={(e) => setIvaPercentage(parseFloat(e.target.value) || 0)}
                      className="w-14 px-1.5 py-0.5 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="text-xs text-gray-600">%</span>
                  </div>
                  <span className="text-base font-bold text-gray-900">{formatCurrency(ivaAmount)}</span>
                </div>
                <div className="pt-1 border-t border-gray-300">
                  <div className="flex justify-between items-center">
                    <span className="text-lg font-bold text-gray-900">TOTAL:</span>
                    <span className="text-xl font-bold text-blue-600">{formatCurrency(total)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Firma section - Observaciones movido arriba */}
          <div className="grid grid-cols-2 gap-4 print-footer-section">
            <div className="col-span-2">
              {/* Espacio vacío - Observaciones está arriba ahora */}
            </div>
          </div>
        </div>
      </div>

      {/* Print Settings Panel (inline dropdown) */}
      {showPrintSettings && (
        <div className="fixed top-16 right-4 bg-white rounded-lg shadow-xl border border-gray-200 p-4 w-80 z-50">
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-sm font-bold text-gray-900">Ajustes de Impresión</h3>
            <button
              onClick={() => setShowPrintSettings(false)}
              className="text-gray-400 hover:text-gray-600"
            >
              ✕
            </button>
          </div>
          
          {/* Page Size Selector */}
          <div className="mb-3">
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Tamaño de Página
            </label>
            <select
              value={printSettings.pageSize}
              onChange={(e) => {
                const newSettings = { ...printSettings, pageSize: e.target.value as 'letter' | 'half-letter' };
                setPrintSettings(newSettings);
                setPrintSettingsChanged(true);
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-medium"
            >
              <option value="letter">Carta Completa (216mm x 279mm)</option>
              <option value="half-letter">Media Carta (140mm x 216mm)</option>
            </select>
          </div>
          
          {/* Main Scale Slider */}
          <div className="mb-3">
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Escala General: {(printSettings.globalScale * 100).toFixed(0)}%
            </label>
            <input
              type="range"
              min="70"
              max="130"
              step="5"
              value={printSettings.globalScale * 100}
              onChange={(e) => handlePrintSettingChange('globalScale', parseInt(e.target.value) / 100)}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-green-600"
            />
          </div>
          
          {/* Vertical Scale Slider */}
          <div className="mb-3">
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Escala Vertical: {(printSettings.verticalScale * 100).toFixed(0)}%
            </label>
            <input
              type="range"
              min="70"
              max="130"
              step="5"
              value={printSettings.verticalScale * 100}
              onChange={(e) => handlePrintSettingChange('verticalScale', parseInt(e.target.value) / 100)}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-600"
            />
          </div>
          
          {/* Advanced Settings Toggle */}
          <button
            onClick={() => setShowAdvancedSettings(!showAdvancedSettings)}
            className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 mb-3"
          >
            {showAdvancedSettings ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            Ajustes Avanzados
          </button>
          
          {/* Advanced Settings */}
          {showAdvancedSettings && (
            <div className="space-y-3 mb-3 p-3 bg-gray-50 rounded-lg text-xs">
              {/* Margins */}
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Margen Superior: {printSettings.marginTop}mm
                </label>
                <input
                  type="range"
                  min="0"
                  max="10"
                  step="0.5"
                  value={printSettings.marginTop}
                  onChange={(e) => handlePrintSettingChange('marginTop', parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Margen Izq: {printSettings.marginLeft}mm
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    step="0.5"
                    value={printSettings.marginLeft}
                    onChange={(e) => handlePrintSettingChange('marginLeft', parseFloat(e.target.value))}
                    className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Margen Der: {printSettings.marginRight}mm
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    step="0.5"
                    value={printSettings.marginRight}
                    onChange={(e) => handlePrintSettingChange('marginRight', parseFloat(e.target.value))}
                    className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                  />
                </div>
              </div>
              
              {/* Font Size */}
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Tamaño de Letra: {(printSettings.fontSize * 100).toFixed(0)}%
                </label>
                <input
                  type="range"
                  min="70"
                  max="130"
                  step="5"
                  value={printSettings.fontSize * 100}
                  onChange={(e) => handlePrintSettingChange('fontSize', parseInt(e.target.value) / 100)}
                  className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
              
              {/* Description Font Size */}
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Letra Descripción: {(printSettings.descriptionScale * 100).toFixed(0)}%
                </label>
                <input
                  type="range"
                  min="70"
                  max="200"
                  step="5"
                  value={printSettings.descriptionScale * 100}
                  onChange={(e) => handlePrintSettingChange('descriptionScale', parseInt(e.target.value) / 100)}
                  className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
              
              {/* Client Font Size */}
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Letra Cliente: {(printSettings.clientScale * 100).toFixed(0)}%
                </label>
                <input
                  type="range"
                  min="80"
                  max="200"
                  step="5"
                  value={printSettings.clientScale * 100}
                  onChange={(e) => handlePrintSettingChange('clientScale', parseInt(e.target.value) / 100)}
                  className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
              
              {/* Order Number Font Size */}
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Número de Orden: {(printSettings.orderNumberScale * 100).toFixed(0)}%
                </label>
                <input
                  type="range"
                  min="70"
                  max="200"
                  step="5"
                  value={printSettings.orderNumberScale * 100}
                  onChange={(e) => handlePrintSettingChange('orderNumberScale', parseInt(e.target.value) / 100)}
                  className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-red-600"
                />
              </div>
              
              {/* Contact Font Size (dirección, teléfono, WhatsApp, correo) */}
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Pie de Página (Dir, Tel, WhatsApp, Email): {(printSettings.contactScale * 100).toFixed(0)}%
                </label>
                <input
                  type="range"
                  min="70"
                  max="200"
                  step="5"
                  value={printSettings.contactScale * 100}
                  onChange={(e) => handlePrintSettingChange('contactScale', parseInt(e.target.value) / 100)}
                  className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
              
              {/* Unit Price Font Size */}
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Letra V.Unit: {(printSettings.unitPriceScale * 100).toFixed(0)}%
                </label>
                <input
                  type="range"
                  min="70"
                  max="200"
                  step="5"
                  value={printSettings.unitPriceScale * 100}
                  onChange={(e) => handlePrintSettingChange('unitPriceScale', parseInt(e.target.value) / 100)}
                  className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
              
              {/* Total Price Font Size */}
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Letra Total: {(printSettings.totalPriceScale * 100).toFixed(0)}%
                </label>
                <input
                  type="range"
                  min="70"
                  max="200"
                  step="5"
                  value={printSettings.totalPriceScale * 100}
                  onChange={(e) => handlePrintSettingChange('totalPriceScale', parseInt(e.target.value) / 100)}
                  className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
              
              
              
              {/* Row Height */}
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Altura de Filas: {printSettings.rowHeight.toFixed(1)}mm
                </label>
                <input
                  type="range"
                  min="3"
                  max="6"
                  step="0.1"
                  value={printSettings.rowHeight}
                  onChange={(e) => handlePrintSettingChange('rowHeight', parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
              
              {/* Logo Height */}
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Tamaño del Logo: {printSettings.logoHeight}mm
                </label>
                <input
                  type="range"
                  min="8"
                  max="24"
                  step="1"
                  value={printSettings.logoHeight}
                  onChange={(e) => handlePrintSettingChange('logoHeight', parseInt(e.target.value))}
                  className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
              
              {/* Content Box Scale */}
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Tamaño de Cuadros: {Math.round(printSettings.contentBoxScale * 100)}%
                </label>
                <input
                  type="range"
                  min="0.7"
                  max="1.5"
                  step="0.05"
                  value={printSettings.contentBoxScale}
                  onChange={(e) => handlePrintSettingChange('contentBoxScale', parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
              
              {/* Reset Button */}
              <button
                onClick={handleResetPrintSettings}
                className="flex items-center gap-1 text-gray-600 hover:text-gray-800"
              >
                <RotateCcw className="w-3 h-3" />
                Restablecer valores
              </button>
            </div>
          )}
          
          {/* Save and Preview Buttons */}
          <div className="space-y-2">
            <button
              onClick={handleSavePrintSettings}
              disabled={!printSettingsChanged || savingPrintSettings}
              className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg transition-colors text-sm font-medium ${
                printSettingsChanged && !savingPrintSettings
                  ? 'bg-green-600 text-white hover:bg-green-700'
                  : 'bg-gray-300 text-gray-500 cursor-not-allowed'
              }`}
            >
              <Save className="w-4 h-4" />
              {savingPrintSettings ? 'Guardando...' : 'Guardar Cambios'}
            </button>
            
            {printSettingsSaveMessage && (
              <p className={`text-xs text-center ${
                printSettingsSaveMessage.includes('✓') ? 'text-green-600' : 'text-red-600'
              }`}>
                {printSettingsSaveMessage}
              </p>
            )}
            
            <button
              onClick={() => setShowPrintPreview(true)}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
            >
              <Eye className="w-4 h-4" />
              Vista Previa
            </button>
          </div>
          
          <p className="text-xs text-gray-500 text-center mt-2">
            {printSettingsChanged 
              ? '⚠️ Hay cambios sin guardar' 
              : `Configuración personal de ${user?.name}`
            }
          </p>
        </div>
      )}
      
      {/* Print Preview Modal */}
      {showPrintPreview && (
        <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-[100] p-4">
          <div className="bg-white rounded-xl shadow-2xl w-[98vw] h-[98vh] overflow-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-4 py-3 flex justify-between items-center z-10">
              <h3 className="text-lg font-bold text-gray-900">Vista Previa de Impresión</h3>
              <div className="flex items-center gap-3">
                {/* Controles de Zoom */}
                <div className="flex items-center bg-gray-100 rounded-lg shadow-sm border border-gray-300">
                  <button
                    onClick={() => {
                      const newZoom = Math.max(0.3, previewZoom - 0.1);
                      setPreviewZoom(newZoom);
                      localStorage.setItem('puntograf_preview_zoom', newZoom.toString());
                    }}
                    className="px-3 py-2 text-gray-700 hover:bg-gray-200 rounded-l-lg transition-colors"
                    title="Reducir zoom"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="px-4 py-2 text-sm font-bold text-gray-700 border-x border-gray-300 min-w-[70px] text-center">
                    {Math.round(previewZoom * 100)}%
                  </span>
                  <button
                    onClick={() => {
                      const newZoom = Math.min(2.0, previewZoom + 0.1);
                      setPreviewZoom(newZoom);
                      localStorage.setItem('puntograf_preview_zoom', newZoom.toString());
                    }}
                    className="px-3 py-2 text-gray-700 hover:bg-gray-200 rounded-r-lg transition-colors"
                    title="Aumentar zoom"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                </div>
                <span className="text-xs text-gray-500">
                  {printSettings.pageSize === 'letter' ? 'Carta Completa' : 'Media Carta'} | Escala: {(printSettings.globalScale * 100).toFixed(0)}% | Vertical: {(printSettings.verticalScale * 100).toFixed(0)}%
                </span>
                <button
                  onClick={() => setShowPrintPreview(false)}
                  className="p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-6 bg-gray-100">
              <div 
                className="bg-white shadow-lg mx-auto"
                style={{
                  width: printSettings.pageSize === 'letter' ? '816px' : '530px',
                  transform: `scale(${previewZoom})`,
                  transformOrigin: 'top center',
                }}
              >
                {/* Render preview version of print template */}
                <div 
                  style={{
                    width: printSettings.pageSize === 'letter' ? '216mm' : '140mm',
                    height: printSettings.pageSize === 'letter' ? '140mm' : '216mm',
                    padding: `${printSettings.marginTop}mm ${printSettings.marginRight}mm 2mm ${printSettings.marginLeft}mm`,
                    background: 'white',
                    fontFamily: 'Arial, sans-serif',
                    transform: `scale(${printSettings.globalScale}, ${printSettings.globalScale * printSettings.verticalScale})`,
                    transformOrigin: 'top left',
                  }}
                >
                  {/* Header */}
                  <div 
                    style={{ 
                      marginBottom: '2mm',
                      paddingBottom: '1.5mm',
                      borderBottom: '1.5pt solid #000',
                    }}
                  >
                    <div style={{ display: 'grid', gridTemplateColumns: '60% 40%', gap: '3mm' }}>
                      {/* Left: Company Info */}
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '2mm', marginBottom: '0.5mm' }}>
                          {companyContact.logoUrl && (
                            <img src={companyContact.logoUrl} alt="Logo" style={{ height: `${printSettings.logoHeight}mm`, objectFit: 'contain' }} />
                          )}
                          <h3 style={{ 
                            fontSize: `${8 * printSettings.fontSize}pt`, 
                            fontWeight: 700, 
                            color: '#000',
                            lineHeight: 1.1
                          }}>
                            {companyContact.companyName} NIT {companyContact.nit}
                          </h3>
                        </div>
                        <div style={{ fontSize: `${6 * printSettings.clientScale}pt`, textAlign: 'center', marginTop: '1mm' }}>
                          <div style={{ marginBottom: '1px' }}>
                            <span>Cliente: </span>
                            <span>{clientName || '---'}</span>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '3px' }}>
                            <div><span>NIT: </span>{clientNit || '---'}</div>
                            <div><span>Tel: </span>{clientPhone || '---'}</div>
                            <div><span>Dir: </span>{clientAddress || '---'}</div>
                          </div>
                        </div>
                      </div>
                      
                      {/* Right: Order Info */}
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start' }}>
                        <h2 style={{ 
                          fontSize: `${6 * printSettings.fontSize}pt`, 
                          fontWeight: 700,
                          marginBottom: '0.3mm',
                          textAlign: 'center'
                        }}>ORDEN DE PEDIDO</h2>
                        <div style={{ 
                          backgroundColor: '#f0f0f0', 
                          border: '1pt solid #000', 
                          padding: '0.5mm 1mm',
                          textAlign: 'center',
                          minWidth: '25mm',
                          maxWidth: '35mm'
                        }}>
                          <p style={{ fontSize: `${4 * printSettings.fontSize}pt`, color: '#666', lineHeight: 1 }}>N° Orden</p>
                          <p style={{ fontSize: `${6 * printSettings.fontSize}pt`, fontWeight: 700, lineHeight: 1, color: '#dc2626' }}>{orderNumber || '---'}</p>
                        </div>
                        <div style={{ marginTop: '3px', fontSize: `${7 * printSettings.fontSize}pt`, width: '100%', textAlign: 'center' }}>
                          <div style={{ marginBottom: '1px' }}><span style={{ fontWeight: 600 }}>Fecha: </span>{new Date().toLocaleDateString('es-CO')}</div>
                          <div style={{ marginBottom: '1px' }}><span style={{ fontWeight: 600 }}>Hora: </span>{new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}</div>
                          <div><span style={{ fontWeight: 600 }}>Vendedor: </span>{user?.name || 'Vendedor'}</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Items Table */}
                  <div style={{ marginBottom: '2mm', maxHeight: '68mm', overflow: 'hidden' }}>
                    <table style={{ width: '100%', fontSize: '6pt', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#e0e0e0' }}>
                          {['Ítem', 'Cant', 'Descripción', 'Pinza', 'Lin.', 'DQ', 'Gris', 'C', 'M', 'Y', 'K', 'Pant.', 'V.Unit', 'Total'].map((h, i) => (
                            <th key={i} style={{ 
                              border: '1pt solid #000', 
                              padding: '0.5mm', 
                              fontWeight: 600,
                              height: `${printSettings.rowHeight}mm`,
                              width: i === 0 ? '5mm' : i === 1 ? '7mm' : i === 2 ? 'auto' : i <= 4 ? '12mm' : i <= 6 ? '6mm' : i <= 10 ? '4mm' : i === 11 ? '9mm' : i === 12 ? '22mm' : '24mm',
                              fontSize: `${7 * printSettings.fontSize}pt`
                            }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item, idx) => (
                          <tr key={idx}>
                            <td style={{ border: '0.5pt solid #666', padding: '0.5mm', textAlign: 'center', height: `${printSettings.rowHeight}mm`, fontSize: `${6 * printSettings.fontSize}pt` }}>{idx + 1}</td>
                            <td style={{ border: '0.5pt solid #666', padding: '0.5mm', textAlign: 'center', fontSize: `${7 * printSettings.descriptionScale}pt`, fontWeight: 600 }}>{item.quantity > 0 ? item.quantity : ''}</td>
                            <td style={{ border: '0.5pt solid #666', padding: '0.5mm', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: `${7 * printSettings.descriptionScale}pt` }}>{item.description}</td>
                            <td style={{ border: '0.5pt solid #666', padding: '0.5mm', textAlign: 'center', fontSize: `${6 * printSettings.descriptionScale}pt` }}>{item.pinza}</td>
                            <td style={{ border: '0.5pt solid #666', padding: '0.5mm', textAlign: 'center', fontSize: `${6 * printSettings.descriptionScale}pt` }}>{item.lineatura}</td>
                            <td style={{ border: '0.5pt solid #666', padding: '0.5mm', textAlign: 'center', fontSize: `${6 * printSettings.fontSize}pt`, color: '#800080', fontWeight: 'bold' }}>{item.hasDQ ? '✓' : ''}</td>
                            <td style={{ border: '0.5pt solid #666', padding: '0.5mm', textAlign: 'center', fontSize: `${6 * printSettings.fontSize}pt` }}>{item.hasGrayscale ? '✓' : ''}</td>
                            <td style={{ border: '0.5pt solid #666', padding: '0.5mm', textAlign: 'center', fontSize: `${6 * printSettings.fontSize}pt`, color: '#00BFFF', fontWeight: 'bold' }}>{item.hasC ? '✓' : ''}</td>
                            <td style={{ border: '0.5pt solid #666', padding: '0.5mm', textAlign: 'center', fontSize: `${6 * printSettings.fontSize}pt`, color: '#FF00FF', fontWeight: 'bold' }}>{item.hasM ? '✓' : ''}</td>
                            <td style={{ border: '0.5pt solid #666', padding: '0.5mm', textAlign: 'center', fontSize: `${6 * printSettings.fontSize}pt`, color: '#FFD700', fontWeight: 'bold' }}>{item.hasY ? '✓' : ''}</td>
                            <td style={{ border: '0.5pt solid #666', padding: '0.5mm', textAlign: 'center', fontSize: `${6 * printSettings.fontSize}pt`, color: '#000000', fontWeight: 'bold' }}>{item.hasK ? '✓' : ''}</td>
                            <td style={{ border: '0.5pt solid #666', padding: '0.5mm', textAlign: 'center', fontSize: `${6 * printSettings.fontSize}pt` }}>{item.pantoneCode}</td>
                            <td style={{ border: '0.5pt solid #666', padding: '0.5mm', textAlign: 'right', fontSize: `${5 * printSettings.unitPriceScale}pt` }}>{item.unitPrice > 0 ? `$${item.unitPrice.toLocaleString()}` : ''}</td>
                            <td style={{ border: '0.5pt solid #666', padding: '0.5mm', textAlign: 'right', fontSize: `${5 * printSettings.totalPriceScale}pt` }}>{item.totalPrice > 0 ? `$${item.totalPrice.toLocaleString()}` : ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Footer - Totals and Observations */}
                  <div style={{ 
                    display: 'grid', 
                    gridTemplateColumns: '2fr 1fr', 
                    gap: '1.5mm',
                    fontSize: `${5.5 * printSettings.fontSize}pt`
                  }}>
                    {/* Observations */}
                    <div>
                      <div style={{ fontSize: `${4.5 * printSettings.fontSize}pt`, marginBottom: '1mm', fontWeight: 600, color: '#333', background: '#f5f5f5', padding: '0.5mm 1.5mm', borderRadius: '0.5mm', border: '0.3pt solid #ccc' }}>
                        <strong>Estimado cliente:</strong> Revise montaje, tamaño, sangrados, guías y textos antes de imprimir.
                      </div>
                      <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.5mm' }}>Observaciones</label>
                      <div style={{ 
                        border: '0.5pt solid #666', 
                        height: `${7 * printSettings.fontSize}mm`, 
                        padding: '1mm',
                        lineHeight: 1.1,
                        overflow: 'hidden',
                        fontSize: `${observationsFontSize}pt`
                      }}>
                        {observations}
                      </div>
                      <div style={{ marginTop: '2mm', paddingTop: '1mm', borderTop: '0.5pt solid #000' }}>
                        <div style={{ textAlign: 'center' }}>
                          <p style={{ fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: `${5 * printSettings.contactScale}pt` }}>{companyContact.address}</span>
                            <span>-</span>
                            <span style={{ fontSize: `${5 * printSettings.contactScale}pt` }}>📞 {companyContact.phone}</span>
                            <span>-</span>
                            <span style={{ fontSize: `${5 * printSettings.contactScale}pt` }}>💬 {companyContact.whatsapp}</span>
                            <span>-</span>
                            <span style={{ fontSize: `${5 * printSettings.contactScale}pt` }}>✉️ {companyContact.email}</span>
                          </p>
                        </div>
                      </div>
                    </div>
                    
                    {/* Totals */}
                    <div style={{ 
                      padding: '1mm',
                      fontSize: `${5.5 * printSettings.fontSize}pt`
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5mm' }}>
                        <span style={{ fontWeight: 600 }}>Subtotal:</span>
                        <span style={{ fontWeight: 700 }}>{formatCurrency(subtotal)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5mm' }}>
                        <span style={{ fontWeight: 600 }}>IVA {ivaPercentage}%:</span>
                        <span style={{ fontWeight: 700 }}>{formatCurrency(ivaAmount)}</span>
                      </div>
                      <div style={{ 
                        borderTop: '1pt solid #000', 
                        paddingTop: '2mm', 
                        marginTop: '2mm',
                        display: 'flex', 
                        justifyContent: 'space-between'
                      }}>
                        <span style={{ fontSize: `${6 * printSettings.fontSize}pt`, fontWeight: 700 }}>TOTAL:</span>
                        <span style={{ fontSize: `${7 * printSettings.fontSize}pt`, fontWeight: 700 }}>{formatCurrency(total)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <AddClientModal
        isOpen={showAddClientModal}
        onClose={() => {
          setShowAddClientModal(false);
          setEditingClient(null);
        }}
        onSuccess={handleClientAdded}
        editingClient={editingClient}
      />

      {/* Add Product Modal */}
      {showAddProductModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 pt-8">
          <div className="bg-white rounded-lg p-6 w-96 shadow-xl">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Agregar Nuevo Producto</h3>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Nombre
              </label>
              <input
                type="text"
                value={newProductName}
                onChange={(e) => setNewProductName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Nombre del producto"
                autoFocus
              />
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Precio (opcional)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={newProductPrice || ''}
                onChange={(e) => setNewProductPrice(parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="0"
              />
            </div>
            <div className="flex justify-end space-x-2">
              <button
                onClick={() => {
                  setShowAddProductModal(false);
                  setNewProductName('');
                  setNewProductPrice(0);
                }}
                className="px-4 py-2 text-gray-700 bg-gray-200 rounded hover:bg-gray-300 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={async () => {
                  if (newProductName.trim()) {
                    await handleAddProduct(newProductName.trim(), newProductPrice);
                    setShowAddProductModal(false);
                    setNewProductName('');
                    setNewProductPrice(0);
                  }
                }}
                disabled={!newProductName.trim() || isAddingProduct}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {isAddingProduct && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isAddingProduct ? 'Agregando...' : 'Agregar'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Pinza Modal */}
      {showAddPinzaModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 pt-8">
          <div className="bg-white rounded-lg p-6 w-96 shadow-xl">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Agregar Nueva Pinza</h3>
            <input
              type="text"
              value={newPinzaName}
              onChange={(e) => setNewPinzaName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4"
              placeholder="Nombre de la pinza"
              autoFocus
            />
            <div className="flex justify-end space-x-2">
              <button
                onClick={() => {
                  setShowAddPinzaModal(false);
                  setNewPinzaName('');
                }}
                className="px-4 py-2 text-gray-700 bg-gray-200 rounded hover:bg-gray-300 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={async () => {
                  if (newPinzaName.trim()) {
                    await handleAddPinza(newPinzaName.trim());
                    setShowAddPinzaModal(false);
                    setNewPinzaName('');
                  }
                }}
                disabled={!newPinzaName.trim() || isAddingPinza}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {isAddingPinza && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isAddingPinza ? 'Agregando...' : 'Agregar'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Lineatura Modal */}
      {showAddLineaturaModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 pt-8">
          <div className="bg-white rounded-lg p-6 w-96 shadow-xl">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Agregar Nueva Lineatura</h3>
            <input
              type="text"
              value={newLineaturaName}
              onChange={(e) => setNewLineaturaName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4"
              placeholder="Nombre de la lineatura"
              autoFocus
            />
            <div className="flex justify-end space-x-2">
              <button
                onClick={() => {
                  setShowAddLineaturaModal(false);
                  setNewLineaturaName('');
                }}
                className="px-4 py-2 text-gray-700 bg-gray-200 rounded hover:bg-gray-300 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={async () => {
                  if (newLineaturaName.trim()) {
                    await handleAddLineatura(newLineaturaName.trim());
                    setShowAddLineaturaModal(false);
                    setNewLineaturaName('');
                  }
                }}
                disabled={!newLineaturaName.trim() || isAddingLineatura}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {isAddingLineatura && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isAddingLineatura ? 'Agregando...' : 'Agregar'}</span>
              </button>
            </div>
          </div>
        </div>
      )}


    </div>
    {/* Print Template */}
    <div className="hidden print:block">
      <OrderPrintTemplate
        settings={getFullPrintSettings()}
        company={companyContact}
        order={{
          orderNumber,
          clientName,
          clientNit,
          clientPhone,
          clientAddress,
          vendorName: vendorName || user?.name || 'Vendedor',
          items,
          subtotal,
          ivaPercentage,
          ivaAmount,
          total,
          observations,
          originalOrderDate,
          originalOrderTime,
          originalVendorName,
        }}
      />
    </div>
    </>
  );
}
