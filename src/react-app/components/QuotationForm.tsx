import { useState, useEffect, useRef } from 'react';
import { Plus, Trash2, X, FileText, Download, Save, User, Hash, Search, Package } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import ClientSearchDropdown from '@/react-app/components/ClientSearchDropdown';
import AddClientModal from '@/react-app/components/AddClientModal';
import { useAuth } from '@/react-app/contexts/AuthContext';

interface QuotationItem {
  item_number: number;
  quantity: number;
  description: string;
  unit_price: number;
  total_price: number;
}

interface Product {
  id: number;
  name: string;
  price: number;
  stock_quantity: number;
}

// Utilidad para parsear números desde texto (maneja formato colombiano)
const parseNumericValue = (value: string): number => {
  if (!value || value.trim() === '') return 0;
  const cleaned = value.toString().replace(/\./g, '').replace(/,/g, '.').replace(/\s/g, '');
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? 0 : parsed;
};

// Formatear número para mostrar en input (sin símbolo de moneda)
const formatForInput = (value: number): string => {
  if (value === 0) return '0';
  return Math.round(value).toLocaleString('es-CO');
};

// Formatear número para display con símbolo de moneda
const formatCurrency = (value: number): string => {
  return `$${Math.round(value).toLocaleString('es-CO')}`;
};

interface Client {
  id: number;
  name: string;
  nit: string;
  phone?: string;
  address?: string;
  city?: string;
}

interface QuotationFormProps {
  onClose: () => void;
  onSave: () => void;
  editingQuotation?: any;
}

export default function QuotationForm({ onClose, onSave, editingQuotation }: QuotationFormProps) {
  const { user } = useAuth();
  const [clients, setClients] = useState<Client[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [jobName, setJobName] = useState('');
  const [clientNit, setClientNit] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [quotationNumber, setQuotationNumber] = useState('');
  const [quotationDate, setQuotationDate] = useState(new Date().toISOString().split('T')[0]);
  const [validUntil, setValidUntil] = useState('');
  const [observations, setObservations] = useState('');
  const [items, setItems] = useState<QuotationItem[]>([
    { item_number: 1, quantity: 0, description: '', unit_price: 0, total_price: 0 },
    { item_number: 2, quantity: 0, description: '', unit_price: 0, total_price: 0 },
    { item_number: 3, quantity: 0, description: '', unit_price: 0, total_price: 0 },
    { item_number: 4, quantity: 0, description: '', unit_price: 0, total_price: 0 },
    { item_number: 5, quantity: 0, description: '', unit_price: 0, total_price: 0 },
    { item_number: 6, quantity: 0, description: '', unit_price: 0, total_price: 0 },
    { item_number: 7, quantity: 0, description: '', unit_price: 0, total_price: 0 },
    { item_number: 8, quantity: 0, description: '', unit_price: 0, total_price: 0 }
  ]);
  const [companySettings, setCompanySettings] = useState<any>(null);
  const [ivaEnabled, setIvaEnabled] = useState(true);
  const [ivaPercentage, setIvaPercentage] = useState(19);
  const [showAddClientModal, setShowAddClientModal] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [accountType, setAccountType] = useState<'none' | 'business' | 'personal'>('business');
  const [bankInfoBusiness, setBankInfoBusiness] = useState('');
  const [bankInfoPersonal, setBankInfoPersonal] = useState('');
  const [itemInputs, setItemInputs] = useState<Record<string, { quantity: string; unit_price: string }>>({});
  
  // Estado para búsqueda de productos
  const [activeProductSearch, setActiveProductSearch] = useState<number | null>(null);
  const productSearchRef = useRef<HTMLDivElement>(null);

  const isEditing = !!editingQuotation;

  useEffect(() => {
    loadData();
  }, []);

  // Cerrar dropdown de productos al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (productSearchRef.current && !productSearchRef.current.contains(event.target as Node)) {
        setActiveProductSearch(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Cargar datos de cotización existente DESPUÉS de cargar settings
  useEffect(() => {
    if (editingQuotation) {
      setQuotationNumber(editingQuotation.quotation_number);
      setJobName(editingQuotation.job_name || '');
      setQuotationDate(editingQuotation.quotation_date);
      setValidUntil(editingQuotation.valid_until);
      setObservations(editingQuotation.observations || '');
      const editIva = editingQuotation.iva_percentage || 0;
      setIvaPercentage(editIva > 0 ? editIva : 19);
      setIvaEnabled(editIva > 0);
      setClientNit(editingQuotation.client_nit || '');
      setClientPhone(editingQuotation.client_phone || '');
      setClientAddress(editingQuotation.client_address || '');
      
      const client = {
        id: editingQuotation.client_id,
        name: editingQuotation.client_name,
        nit: editingQuotation.client_nit || '',
        phone: editingQuotation.client_phone,
        address: editingQuotation.client_address,
        city: editingQuotation.client_city
      };
      setSelectedClient(client);
      
      if (editingQuotation.items && editingQuotation.items.length > 0) {
        const normalizedItems = editingQuotation.items.map((item: any) => ({
          item_number: Number(item.item_number) || 1,
          quantity: Math.round(Number(item.quantity) || 0),
          description: item.description || '',
          unit_price: Math.round(Number(item.unit_price) || 0),
          total_price: Math.round(Number(item.total_price) || 0)
        }));
        setItems(normalizedItems);
      }
    }
  }, [editingQuotation]);

  useEffect(() => {
    if (quotationDate && !isEditing) {
      const date = new Date(quotationDate);
      date.setDate(date.getDate() + 30);
      setValidUntil(date.toISOString().split('T')[0]);
    }
  }, [quotationDate, isEditing]);

  const loadData = async () => {
    try {
      const [clientsRes, settingsRes, productsRes] = await Promise.all([
        fetch('/api/clients'),
        fetch('/api/settings'),
        fetch('/api/products')
      ]);

      if (clientsRes.ok) {
        const clientsData = await clientsRes.json();
        setClients(clientsData);
      }

      if (productsRes.ok) {
        const productsData = await productsRes.json();
        setProducts(productsData);
      }

      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        setCompanySettings(settingsData);
        setBankInfoBusiness(settingsData.bank_info_business || '');
        setBankInfoPersonal(settingsData.bank_info_personal || '');
        
        if (!editingQuotation) {
          const nextNumber = settingsData.next_quotation_number || 1000;
          setQuotationNumber(`COT-${nextNumber}`);
        }
      }
    } catch (error) {
      console.error('Error loading data:', error);
    }
  };

  const addItem = () => {
    const newItemNumber = items.length > 0 ? Math.max(...items.map(i => i.item_number)) + 1 : 1;
    setItems([...items, {
      item_number: newItemNumber,
      quantity: 0,
      description: '',
      unit_price: 0,
      total_price: 0
    }]);
    setItemInputs(prev => ({
      ...prev,
      [newItemNumber]: { quantity: '', unit_price: '' }
    }));
  };
  
  const getInputValue = (itemNumber: number, field: 'quantity' | 'unit_price'): string => {
    if (itemInputs[itemNumber]?.[field] !== undefined) {
      return itemInputs[itemNumber][field];
    }
    const item = items.find(i => i.item_number === itemNumber);
    if (!item) return '';
    // Show empty for quantity=0, but show "0" for price=0
    if (field === 'quantity' && item[field] === 0) return '';
    return formatForInput(item[field]);
  };
  
  const handleInputChange = (itemNumber: number, field: 'quantity' | 'unit_price', value: string) => {
    const cleaned = value.replace(/[^\d.,]/g, '');
    setItemInputs(prev => ({
      ...prev,
      [itemNumber]: {
        ...prev[itemNumber],
        [field]: cleaned
      }
    }));
  };
  
  const handleInputBlur = (itemNumber: number, field: 'quantity' | 'unit_price') => {
    const inputValue = itemInputs[itemNumber]?.[field];
    if (inputValue !== undefined) {
      const numValue = parseNumericValue(inputValue);
      updateItem(itemNumber, field, numValue);
      setItemInputs(prev => {
        const newInputs = { ...prev };
        if (newInputs[itemNumber]) {
          delete newInputs[itemNumber][field];
          if (Object.keys(newInputs[itemNumber]).length === 0) {
            delete newInputs[itemNumber];
          }
        }
        return newInputs;
      });
    }
  };

  const removeItem = (itemNumber: number) => {
    if (items.length > 1) {
      setItems(items.filter(i => i.item_number !== itemNumber));
    }
  };

  const updateItem = (itemNumber: number, field: keyof QuotationItem, value: any) => {
    setItems(items.map(item => {
      if (item.item_number === itemNumber) {
        const updated = { ...item, [field]: value };
        if (field === 'quantity' || field === 'unit_price') {
          const qty = Math.round(Number(updated.quantity) || 0);
          const price = Math.round(Number(updated.unit_price) || 0);
          updated.quantity = qty;
          updated.unit_price = price;
          updated.total_price = qty * price;
        }
        return updated;
      }
      return item;
    }));
  };

  // Seleccionar producto del dropdown
  const selectProduct = (itemNumber: number, product: Product) => {
    setItems(items.map(item => {
      if (item.item_number === itemNumber) {
        const qty = item.quantity || 1;
        const price = Math.round(product.price);
        return {
          ...item,
          description: product.name,
          unit_price: price,
          total_price: qty * price
        };
      }
      return item;
    }));
    setActiveProductSearch(null);
  };

  // Filtrar productos por búsqueda
  const getFilteredProducts = (searchTerm: string) => {
    if (!searchTerm.trim()) return products.slice(0, 10);
    const term = searchTerm.toLowerCase();
    return products.filter(p => p.name.toLowerCase().includes(term)).slice(0, 10);
  };

  const calculateTotals = () => {
    const subtotal = items.reduce((sum, item) => sum + item.total_price, 0);
    const effectiveIva = ivaEnabled ? ivaPercentage : 0;
    const ivaAmount = Math.round(subtotal * (effectiveIva / 100));
    const total = subtotal + ivaAmount;
    return { subtotal, ivaAmount, total };
  };

  const getImageBase64 = async (url: string): Promise<string> => {
    try {
      const response = await fetch(url, { mode: 'cors', cache: 'force-cache' });
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      const blob = await response.blob();
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      console.error('Error loading image:', error);
      throw error;
    }
  };

  const generatePDF = async () => {
    if (!selectedClient) {
      alert('Seleccione un cliente');
      return;
    }
    
    // Filter to only items with content (has description, quantity > 0, or price > 0)
    const filledItems = items.filter(item => 
      item.description.trim() || item.quantity > 0 || item.unit_price > 0
    );
    
    if (filledItems.length === 0) {
      alert('Agregue al menos un ítem a la cotización');
      return;
    }
    
    // Check that filled items have descriptions
    const incompleteItems = filledItems.filter(item => !item.description.trim());
    if (incompleteItems.length > 0) {
      alert('Complete la descripción de los ítems que tienen cantidad o precio');
      return;
    }

    const doc = new jsPDF('p', 'mm', 'letter');
    const { subtotal, ivaAmount, total } = calculateTotals();
    const effectiveIva = ivaEnabled ? ivaPercentage : 0;

    if (companySettings?.logo_url) {
      try {
        let logoUrl = companySettings.logo_url;
        if (logoUrl.startsWith('/api/logo/')) {
          logoUrl = `${window.location.origin}${logoUrl}`;
        }
        const logoBase64 = await getImageBase64(logoUrl);
        const format = logoBase64.includes('data:image/png') ? 'PNG' : 'JPEG';
        doc.addImage(logoBase64, format, 14, 10, 25, 25);
      } catch (error) {
        console.error('Failed to load logo:', error);
      }
    }

    const companyName = companySettings?.company_name || 'PUNTOGRAF DIGITAL SAS';
    const companyNit = companySettings?.nit || '901.033.034-7';
    const companyPhone = companySettings?.phone || '3212007033';
    const companyAddress = companySettings?.address || 'Bogotá, Colombia';

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(companyName, 42, 16);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`NIT: ${companyNit}`, 42, 22);
    doc.text(`Tel: ${companyPhone}`, 42, 27);
    doc.text(companyAddress, 42, 32);

    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('COTIZACIÓN', 105, 48, { align: 'center' });

    // Job name if provided
    if (jobName.trim()) {
      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      doc.text(jobName, 105, 54, { align: 'center' });
    }

    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('No. Cotización:', 130, 16);
    doc.setFont('helvetica', 'normal');
    doc.text(quotationNumber, 168, 16);

    doc.setFont('helvetica', 'bold');
    doc.text('Fecha:', 130, 22);
    doc.setFont('helvetica', 'normal');
    doc.text(new Date(quotationDate).toLocaleDateString('es-CO'), 168, 22);

    doc.setFont('helvetica', 'bold');
    doc.text('Válida hasta:', 130, 28);
    doc.setFont('helvetica', 'normal');
    doc.text(new Date(validUntil).toLocaleDateString('es-CO'), 168, 28);

    const vendorName = user?.name || '';
    if (vendorName) {
      doc.setFont('helvetica', 'bold');
      doc.text('Vendedor:', 130, 34);
      doc.setFont('helvetica', 'normal');
      doc.text(vendorName, 168, 34);
    }

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('CLIENTE:', 14, 64);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(selectedClient.name, 14, 70);
    doc.text(`NIT: ${clientNit}`, 14, 76);
    if (clientPhone) doc.text(`Tel: ${clientPhone}`, 14, 82);
    if (clientAddress) doc.text(clientAddress, 14, 88);

    const tableData = filledItems.map((item, index) => [
      index + 1,
      item.description,
      item.quantity.toLocaleString('es-CO'),
      item.unit_price.toLocaleString('es-CO'),
      item.total_price.toLocaleString('es-CO')
    ]);

    autoTable(doc, {
      startY: 96,
      head: [['No.', 'DESCRIPCIÓN', 'CANTIDAD', 'VALOR UNITARIO', 'VALOR TOTAL']],
      body: tableData,
      headStyles: {
        fillColor: [68, 114, 196],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center'
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 12 },
        1: { halign: 'left', cellWidth: 80 },
        2: { halign: 'right', cellWidth: 25 },
        3: { halign: 'right', cellWidth: 35 },
        4: { halign: 'right', cellWidth: 35 }
      },
      styles: { fontSize: 9, cellPadding: 3 }
    });

    const finalY = (doc as any).lastAutoTable.finalY + 10;

    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('SUBTOTAL:', 140, finalY);
    doc.setFont('helvetica', 'normal');
    doc.text(`$${subtotal.toLocaleString('es-CO')}`, 190, finalY, { align: 'right' });

    if (ivaEnabled) {
      doc.setFont('helvetica', 'bold');
      doc.text(`IVA (${effectiveIva}%):`, 140, finalY + 6);
      doc.setFont('helvetica', 'normal');
      doc.text(`$${ivaAmount.toLocaleString('es-CO')}`, 190, finalY + 6, { align: 'right' });
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('TOTAL:', 140, finalY + (ivaEnabled ? 14 : 8));
    doc.text(`$${total.toLocaleString('es-CO')}`, 190, finalY + (ivaEnabled ? 14 : 8), { align: 'right' });

    let currentY = finalY + (ivaEnabled ? 24 : 18);

    if (accountType !== 'none') {
      const bankText = accountType === 'business' ? bankInfoBusiness : bankInfoPersonal;
      if (bankText) {
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.text('INFORMACIÓN DE PAGO:', 14, currentY);
        doc.setFont('helvetica', 'normal');
        const bankLines = bankText.split('\n');
        bankLines.forEach((line, index) => {
          doc.text(line, 14, currentY + 6 + (index * 4));
        });
        currentY += 6 + (bankLines.length * 4) + 6;
      }
    }

    if (observations) {
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.text('OBSERVACIONES:', 14, currentY);
      doc.setFont('helvetica', 'normal');
      const splitText = doc.splitTextToSize(observations, 180);
      doc.text(splitText, 14, currentY + 6);
    }

    doc.setFontSize(8);
    doc.setFont('helvetica', 'italic');
    const quotationDateObj = new Date(quotationDate);
    const validUntilDateObj = new Date(validUntil);
    const diffTime = validUntilDateObj.getTime() - quotationDateObj.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const validityText = diffDays > 0 
      ? `Esta cotización es válida por ${diffDays} días desde la fecha de emisión`
      : 'Esta cotización es válida hasta la fecha indicada';
    doc.text(validityText, 105, 260, { align: 'center' });

    doc.save(`${quotationNumber}_${selectedClient.name.replace(/\s+/g, '_')}.pdf`);
    await saveQuotationToDatabase(true, 'pdf');
  };

  const saveQuotationToDatabase = async (closeAfterSave: boolean = true, status: 'guardada' | 'pdf' = 'guardada') => {
    if (!selectedClient) {
      if (closeAfterSave) alert('Seleccione un cliente');
      return;
    }
    
    // Filter to only items with content
    const filledItems = items.filter(item => 
      item.description.trim() || item.quantity > 0 || item.unit_price > 0
    );
    
    if (filledItems.length === 0) {
      if (closeAfterSave) alert('Agregue al menos un ítem a la cotización');
      return;
    }
    
    // Check that filled items have descriptions
    const incompleteItems = filledItems.filter(item => !item.description.trim());
    if (incompleteItems.length > 0) {
      if (closeAfterSave) alert('Complete la descripción de los ítems que tienen cantidad o precio');
      return;
    }

    const { subtotal, ivaAmount, total } = calculateTotals();
    const effectiveIva = ivaEnabled ? ivaPercentage : 0;

    try {
      const url = isEditing ? `/api/quotations/${editingQuotation.id}` : '/api/quotations';
      const method = isEditing ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quotation_number: quotationNumber,
          job_name: jobName.trim() || null,
          client_id: selectedClient.id,
          client_name: selectedClient.name,
          client_nit: clientNit,
          client_phone: clientPhone,
          client_address: clientAddress,
          client_city: selectedClient.city,
          vendor_name: user?.name || '',
          subtotal,
          iva_percentage: effectiveIva,
          iva_amount: ivaAmount,
          total,
          observations,
          quotation_date: quotationDate,
          valid_until: validUntil,
          status,
          items: filledItems
        })
      });

      if (response.ok) {
        // Siempre actualizar la lista de cotizaciones
        onSave();
        
        if (closeAfterSave) {
          alert(isEditing ? 'Cotización actualizada exitosamente' : 'Cotización guardada exitosamente');
          onClose();
        }
      } else {
        const error = await response.json();
        alert(`Error al guardar: ${error.error}`);
      }
    } catch (error) {
      console.error('Error saving quotation:', error);
      alert('Error de conexión al guardar la cotización');
    }
  };

  const handleClientAdded = (client: Client) => {
    setSelectedClient(client);
    setClientNit(client.nit);
    setClientPhone(client.phone || '');
    setClientAddress(client.address || '');
    setClients([...clients, client]);
    setEditingClient(null);
  };

  const handleClientSelect = (client: Client) => {
    setSelectedClient(client);
    setClientNit(client.nit);
    setClientPhone(client.phone || '');
    setClientAddress(client.address || '');
  };

  const { subtotal, ivaAmount, total } = calculateTotals();

  return (
    <>
      <AddClientModal
        isOpen={showAddClientModal}
        onClose={() => {
          setShowAddClientModal(false);
          setEditingClient(null);
        }}
        onSuccess={handleClientAdded}
        editingClient={editingClient}
      />
      
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-start justify-center z-50 p-4 pt-8">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[95vh] flex flex-col">
          
          {/* Header del modal */}
          <div className="bg-gradient-to-r from-orange-600 to-orange-500 text-white px-6 py-4 rounded-t-2xl flex items-center justify-between flex-shrink-0">
            <div className="flex items-center space-x-3">
              <FileText className="w-6 h-6" />
              <h2 className="text-xl font-bold">{isEditing ? 'Editar Cotización' : 'Nueva Cotización'}</h2>
              {isEditing && (
                <span className="bg-white/20 px-3 py-1 rounded-full text-sm font-mono">
                  {quotationNumber}
                </span>
              )}
            </div>
            <button onClick={onClose} className="text-white hover:bg-white/20 rounded-lg p-2 transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Contenido scrolleable */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            
            {/* A. NOMBRE DEL TRABAJO */}
            <div className="bg-purple-50 rounded-xl p-4 border-2 border-purple-200">
              <div className="flex items-center gap-2 mb-3">
                <FileText className="w-4 h-4 text-purple-600" />
                <span className="text-sm font-semibold text-purple-800 uppercase tracking-wide">Nombre del Trabajo a Cotizar</span>
              </div>
              <input
                type="text"
                value={jobName}
                onChange={(e) => setJobName(e.target.value)}
                placeholder="Ej: Diseño e impresión de tarjetas de presentación"
                className="w-full px-4 py-3 border-2 border-purple-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 text-lg font-medium"
              />
            </div>

            {/* B. ENCABEZADO */}
            <div className="bg-gray-50 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <Hash className="w-4 h-4 text-gray-500" />
                <span className="text-sm font-semibold text-gray-600 uppercase tracking-wide">Datos de la Cotización</span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">No. Cotización</label>
                  <input
                    type="text"
                    value={quotationNumber}
                    readOnly
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-gray-100 font-mono font-bold text-orange-600 text-center"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Fecha</label>
                  <input
                    type="date"
                    value={quotationDate}
                    onChange={(e) => setQuotationDate(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Válida hasta</label>
                  <input
                    type="date"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Vendedor</label>
                  <div className="flex items-center gap-2 px-3 py-2.5 bg-gray-100 border border-gray-200 rounded-lg">
                    <User className="w-4 h-4 text-gray-400" />
                    <span className="text-gray-700 truncate">{user?.name || '-'}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* C. CLIENTE */}
            <div className="bg-blue-50 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <User className="w-4 h-4 text-blue-600" />
                <span className="text-sm font-semibold text-blue-800 uppercase tracking-wide">Cliente</span>
              </div>
              <div className="space-y-3">
                <ClientSearchDropdown
                  value={selectedClient?.name || ''}
                  onSelect={handleClientSelect}
                  onAddNew={() => setShowAddClientModal(true)}
                  onEdit={(client) => {
                    setEditingClient(client);
                    setShowAddClientModal(true);
                  }}
                />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1">NIT / CC</label>
                    <input
                      type="text"
                      placeholder="NIT o Cédula"
                      value={clientNit}
                      onChange={(e) => setClientNit(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                      className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1">Teléfono</label>
                    <input
                      type="text"
                      placeholder="Teléfono"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                      className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1">Dirección</label>
                    <input
                      type="text"
                      placeholder="Dirección"
                      value={clientAddress}
                      onChange={(e) => setClientAddress(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                      className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* D. ÍTEMS - Tabla estilo Nueva Orden */}
            <div className="bg-white border-2 border-orange-200 rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <Package className="w-5 h-5 text-orange-600" />
                  Ítems de la Cotización
                </h3>
                <button
                  onClick={addItem}
                  className="flex items-center gap-2 px-3 py-1.5 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-sm font-medium"
                >
                  <Plus className="w-4 h-4" />
                  Agregar
                </button>
              </div>

              {/* Tabla de ítems */}
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-gray-100 border-b-2 border-gray-300">
                      <th className="px-2 py-2 text-center text-xs font-semibold text-gray-600 uppercase w-12">No.</th>
                      <th className="px-2 py-2 text-center text-xs font-semibold text-gray-600 uppercase w-24">Cant.</th>
                      <th className="px-2 py-2 text-left text-xs font-semibold text-gray-600 uppercase min-w-[350px]">Descripción / Producto</th>
                      <th className="px-2 py-2 text-right text-xs font-semibold text-gray-600 uppercase w-36">V. Unitario</th>
                      <th className="px-2 py-2 text-right text-xs font-semibold text-gray-600 uppercase w-36">V. Total</th>
                      <th className="px-2 py-2 text-center text-xs font-semibold text-gray-600 uppercase w-16"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, index) => (
                      <tr key={item.item_number} className="border-b border-gray-200 hover:bg-orange-50">
                        <td className="px-2 py-2 text-center font-medium text-gray-700">
                          {index + 1}
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={getInputValue(item.item_number, 'quantity')}
                            onChange={(e) => handleInputChange(item.item_number, 'quantity', e.target.value)}
                            onBlur={() => handleInputBlur(item.item_number, 'quantity')}
                            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                            className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-orange-500 text-right font-medium"
                            placeholder="0"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <div className="relative" ref={activeProductSearch === item.item_number ? productSearchRef : null}>
                            <div className="relative">
                              <input
                                type="text"
                                value={item.description}
                                onChange={(e) => {
                                  updateItem(item.item_number, 'description', e.target.value);
                                  setActiveProductSearch(item.item_number);
                                }}
                                onFocus={() => setActiveProductSearch(item.item_number)}
                                onBlur={() => setTimeout(() => setActiveProductSearch(null), 200)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    setActiveProductSearch(null);
                                    (e.target as HTMLInputElement).blur();
                                  }
                                }}
                                placeholder="Buscar producto o escribir descripción..."
                                className="w-full px-3 py-1 pr-8 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-orange-500"
                              />
                              <Search className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                            </div>
                            
                            {/* Dropdown de productos */}
                            {activeProductSearch === item.item_number && getFilteredProducts(item.description).length > 0 && (
                              <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-xl max-h-60 overflow-y-auto">
                                <div className="px-3 py-2 bg-gray-50 border-b text-xs font-semibold text-gray-500 flex items-center gap-2">
                                  <Package className="w-3 h-3" />
                                  Productos del Stock
                                </div>
                                {getFilteredProducts(item.description).map(product => (
                                  <button
                                    key={product.id}
                                    onClick={() => selectProduct(item.item_number, product)}
                                    className="w-full px-3 py-2 text-left hover:bg-orange-50 flex items-center justify-between gap-2 border-b last:border-b-0"
                                  >
                                    <span className="font-medium text-gray-800 text-sm truncate">{product.name}</span>
                                    <span className="text-sm text-green-600 font-semibold whitespace-nowrap">
                                      {formatCurrency(product.price)}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={getInputValue(item.item_number, 'unit_price')}
                            onChange={(e) => handleInputChange(item.item_number, 'unit_price', e.target.value)}
                            onBlur={() => handleInputBlur(item.item_number, 'unit_price')}
                            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                            className="w-full px-3 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-orange-500 text-right font-medium"
                            placeholder="$0"
                          />
                        </td>
                        <td className="px-2 py-2 text-right font-semibold text-gray-900">
                          {formatCurrency(item.total_price)}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            onClick={() => removeItem(item.item_number)}
                            disabled={items.length === 1}
                            className="p-1.5 bg-red-50 text-red-600 rounded hover:bg-red-100 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                            title="Eliminar ítem"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* E. TOTALES - Con toggle de IVA y total en verde */}
            <div className="bg-gradient-to-r from-emerald-600 to-green-600 rounded-xl p-4 text-white">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-6">
                  <div>
                    <span className="text-xs text-emerald-100 uppercase">Subtotal</span>
                    <p className="text-lg font-bold">{formatCurrency(subtotal)}</p>
                  </div>
                  
                  {/* Toggle IVA */}
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <div className="relative">
                        <input
                          type="checkbox"
                          checked={ivaEnabled}
                          onChange={(e) => setIvaEnabled(e.target.checked)}
                          className="sr-only"
                        />
                        <div className={`w-10 h-5 rounded-full transition-colors ${ivaEnabled ? 'bg-white' : 'bg-emerald-800'}`}>
                          <div className={`w-4 h-4 rounded-full bg-emerald-600 absolute top-0.5 transition-transform ${ivaEnabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
                        </div>
                      </div>
                      <span className="text-sm font-medium">IVA</span>
                    </label>
                    
                    {ivaEnabled && (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          value={ivaPercentage}
                          onChange={(e) => setIvaPercentage(parseFloat(e.target.value) || 0)}
                          min="0"
                          max="100"
                          className="w-14 px-2 py-1 bg-emerald-700 border border-emerald-500 rounded text-center text-sm text-white"
                        />
                        <span className="text-emerald-100">%</span>
                        <span className="text-yellow-300 font-semibold ml-2">{formatCurrency(ivaAmount)}</span>
                      </div>
                    )}
                    {!ivaEnabled && (
                      <span className="text-emerald-200 text-sm">(Sin IVA)</span>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-emerald-100 uppercase">Total</span>
                  <p className="text-3xl font-bold text-white">{formatCurrency(total)}</p>
                </div>
              </div>
            </div>

            {/* F. OPCIONES PDF + OBSERVACIONES */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Info de pago */}
              <div className="bg-gray-50 rounded-xl p-4">
                <label className="block text-sm font-semibold text-gray-700 mb-3">
                  Información de pago en el PDF
                </label>
                <div className="space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg hover:bg-white transition-colors">
                    <input
                      type="radio"
                      name="accountType"
                      checked={accountType === 'none'}
                      onChange={() => setAccountType('none')}
                      className="w-4 h-4 text-orange-600 focus:ring-orange-500"
                    />
                    <span className="text-sm text-gray-700">Sin datos bancarios</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg hover:bg-white transition-colors">
                    <input
                      type="radio"
                      name="accountType"
                      checked={accountType === 'business'}
                      onChange={() => setAccountType('business')}
                      className="w-4 h-4 text-orange-600 focus:ring-orange-500"
                    />
                    <span className="text-sm text-gray-700">Cuenta Empresarial</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg hover:bg-white transition-colors">
                    <input
                      type="radio"
                      name="accountType"
                      checked={accountType === 'personal'}
                      onChange={() => setAccountType('personal')}
                      className="w-4 h-4 text-orange-600 focus:ring-orange-500"
                    />
                    <span className="text-sm text-gray-700">Cuenta Personal</span>
                  </label>
                </div>
                {accountType !== 'none' && (accountType === 'business' ? bankInfoBusiness : bankInfoPersonal) && (
                  <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-gray-700 whitespace-pre-line">
                    {accountType === 'business' ? bankInfoBusiness : bankInfoPersonal}
                  </div>
                )}
                {accountType !== 'none' && !(accountType === 'business' ? bankInfoBusiness : bankInfoPersonal) && (
                  <div className="mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-xs text-yellow-700">
                    ⚠️ No hay datos bancarios configurados. Ve a Ajustes.
                  </div>
                )}
              </div>

              {/* Observaciones */}
              <div className="bg-gray-50 rounded-xl p-4">
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Observaciones
                </label>
                <textarea
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                  rows={5}
                  placeholder="Condiciones, notas adicionales, instrucciones de entrega..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 resize-none text-sm"
                />
              </div>
            </div>
          </div>

          {/* G. ACCIONES - Footer sticky */}
          <div className="bg-gray-100 px-6 py-4 rounded-b-2xl flex items-center justify-between border-t border-gray-200 flex-shrink-0">
            <button
              onClick={onClose}
              className="px-5 py-2.5 text-gray-600 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              Cancelar
            </button>
            <div className="flex items-center gap-3">
              <button
                onClick={generatePDF}
                className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
              >
                <Download className="w-4 h-4" />
                Descargar PDF
              </button>
              <button
                onClick={() => saveQuotationToDatabase(true)}
                className="flex items-center gap-2 px-6 py-2.5 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors font-semibold"
              >
                <Save className="w-4 h-4" />
                {isEditing ? 'Actualizar' : 'Guardar y cerrar'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
