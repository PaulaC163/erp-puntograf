import { useState, useEffect } from 'react';
import { Save, Building2, ArrowLeft, Upload, Monitor, Download, Users, UserPlus, Edit2, Trash2, X, Check, Phone, Lock, Shield, Database, Zap, Eye, EyeOff, BookOpen, ChevronDown, ChevronUp, Smartphone, ExternalLink } from 'lucide-react';
import { Link } from 'react-router';

interface User {
  id: number;
  name: string;
  phone: string;
  cedula: string;
  is_admin: number;
  is_active: number;
  created_at: string;
}

export default function Settings() {
  const [companyName, setCompanyName] = useState('');
  const [nit, setNit] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoSize, setLogoSize] = useState('medium');
  
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('Colombia');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [printFontSize, setPrintFontSize] = useState('normal');
  const [printRowHeight, setPrintRowHeight] = useState(4.1);
  const [printHeaderSize, setPrintHeaderSize] = useState(1.0);
  const [printOrderBoxSize, setPrintOrderBoxSize] = useState(1.0);
  const [printTableHeight, setPrintTableHeight] = useState(68);
  const [printTotalsSize, setPrintTotalsSize] = useState(1.0);
  const [printClienteVerticalOffset, setPrintClienteVerticalOffset] = useState(0);
  
  const [nextOrderNumber, setNextOrderNumber] = useState(1);
  const [currentMaxOrderNumber, setCurrentMaxOrderNumber] = useState(0);
  const [bankInfoBusiness, setBankInfoBusiness] = useState('');
  const [bankInfoPersonal, setBankInfoPersonal] = useState('');
  const [operarioCtpUser, setOperarioCtpUser] = useState('3122032774');
  const [operarioCtpPin, setOperarioCtpPin] = useState('1234');
  const [operarioCtpName, setOperarioCtpName] = useState('Operario CTP');
  const [showOperarioPin, setShowOperarioPin] = useState(false);
  const [saludPorcentaje, setSaludPorcentaje] = useState(4);
  const [pensionPorcentaje, setPensionPorcentaje] = useState(4);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [message, setMessage] = useState('');
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallInstructions, setShowInstallInstructions] = useState(false);
  
  // User management state
  const [users, setUsers] = useState<User[]>([]);
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userForm, setUserForm] = useState({ name: '', phone: '', cedula: '', pin: '', is_admin: false });
  const [userMessage, setUserMessage] = useState('');
  const [isSavingUser, setIsSavingUser] = useState(false);
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [isExportingClientes, setIsExportingClientes] = useState(false);
  const [isExportingStock, setIsExportingStock] = useState(false);
  const [isExportingCotizaciones, setIsExportingCotizaciones] = useState(false);
  const [isExportingPinzas, setIsExportingPinzas] = useState(false);
  const [isExportingLineaturas, setIsExportingLineaturas] = useState(false);
  const [isDownloadingCode, setIsDownloadingCode] = useState(false);
  const [isDownloadingJornada, setIsDownloadingJornada] = useState(false);
  const [isDownloadingCotizaciones, setIsDownloadingCotizaciones] = useState(false);
  const [isDownloadingHome, setIsDownloadingHome] = useState(false);
  const [isDownloadingCatalogos, setIsDownloadingCatalogos] = useState(false);
  const [isDownloadingRetenciones, setIsDownloadingRetenciones] = useState(false);
  const [isDownloadingLogin, setIsDownloadingLogin] = useState(false);
  const [isDownloadingContabilidad, setIsDownloadingContabilidad] = useState(false);
  const [isDownloadingOrdenes, setIsDownloadingOrdenes] = useState(false);
  const [isDownloadingBotonesJornada, setIsDownloadingBotonesJornada] = useState(false);
  const [isDownloadingClientes, setIsDownloadingClientes] = useState(false);
  const [isDownloadingFormatoImpresion, setIsDownloadingFormatoImpresion] = useState(false);
  const [isDownloadingInventario, setIsDownloadingInventario] = useState(false);
  const [isDownloadingPinzaLineatura, setIsDownloadingPinzaLineatura] = useState(false);
  const [showPinInModal, setShowPinInModal] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['general']));
  
  // Mobile users state
  const [mobileUsers, setMobileUsers] = useState<{id: number; username: string; is_active: number}[]>([]);
  const [mobileUsername, setMobileUsername] = useState('');
  const [mobilePassword, setMobilePassword] = useState('');
  const [editingMobileUserId, setEditingMobileUserId] = useState<number | null>(null);
  const [showMobilePassword, setShowMobilePassword] = useState(false);
  const [mobileUserMessage, setMobileUserMessage] = useState('');
  
  // CTP operators state
  const [ctpOperators, setCtpOperators] = useState<{user_id: number; username: string; nombre: string; is_active: number}[]>([]);
  const [ctpUsername, setCtpUsername] = useState('');
  const [ctpPin, setCtpPin] = useState('');
  const [ctpNombre, setCtpNombre] = useState('');
  const [editingCtpUserId, setEditingCtpUserId] = useState<number | null>(null);
  const [showCtpPin, setShowCtpPin] = useState(false);
  const [ctpMessage, setCtpMessage] = useState('');

  const loadMobileUsers = async () => {
    try {
      const res = await fetch('/api/mobile-auth/users');
      if (res.ok) {
        const data = await res.json();
        setMobileUsers(data);
      }
    } catch (error) {
      console.error('Error loading mobile users:', error);
    }
  };

  const saveMobileUser = async () => {
    if (!mobileUsername) return;
    
    try {
      if (editingMobileUserId) {
        await fetch(`/api/mobile-auth/users/${editingMobileUserId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: mobileUsername, password: mobilePassword || undefined })
        });
        setMobileUserMessage('Usuario actualizado');
      } else {
        if (!mobilePassword) {
          setMobileUserMessage('La contraseña es requerida');
          return;
        }
        await fetch('/api/mobile-auth/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: mobileUsername, password: mobilePassword })
        });
        setMobileUserMessage('Usuario creado');
      }
      loadMobileUsers();
      setMobileUsername('');
      setMobilePassword('');
      setEditingMobileUserId(null);
      setTimeout(() => setMobileUserMessage(''), 3000);
    } catch (error) {
      setMobileUserMessage('Error al guardar');
    }
  };

  const deleteMobileUser = async (id: number) => {
    if (!confirm('¿Eliminar este usuario móvil?')) return;
    try {
      await fetch(`/api/mobile-auth/users/${id}`, { method: 'DELETE' });
      loadMobileUsers();
    } catch (error) {
      console.error('Error deleting mobile user:', error);
    }
  };
  
  // CTP operators functions
  const loadCtpOperators = async () => {
    try {
      const res = await fetch('/api/operarios-ctp');
      if (res.ok) {
        const data = await res.json();
        setCtpOperators(data);
      }
    } catch (error) {
      console.error('Error loading CTP operators:', error);
    }
  };
  
  const saveCtpOperator = async () => {
    if (!ctpUsername || !ctpNombre) {
      setCtpMessage('Usuario y nombre son requeridos');
      setTimeout(() => setCtpMessage(''), 3000);
      return;
    }
    
    if (!editingCtpUserId && !ctpPin) {
      setCtpMessage('El PIN es requerido');
      setTimeout(() => setCtpMessage(''), 3000);
      return;
    }
    
    if (ctpPin && ctpPin.length !== 4) {
      setCtpMessage('El PIN debe tener 4 dígitos');
      setTimeout(() => setCtpMessage(''), 3000);
      return;
    }
    
    try {
      const body: any = { username: ctpUsername, nombre: ctpNombre };
      if (ctpPin) body.pin = ctpPin;
      
      if (editingCtpUserId) {
        const res = await fetch(`/api/operarios-ctp/${editingCtpUserId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const data = await res.json();
        if (!res.ok) {
          setCtpMessage(data.error || 'Error al actualizar');
          setTimeout(() => setCtpMessage(''), 3000);
          return;
        }
        setCtpMessage('Operario actualizado');
      } else {
        const res = await fetch('/api/operarios-ctp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const data = await res.json();
        if (!res.ok) {
          setCtpMessage(data.error || 'Error al crear');
          setTimeout(() => setCtpMessage(''), 3000);
          return;
        }
        setCtpMessage('Operario creado');
      }
      
      await loadCtpOperators();
      setCtpUsername('');
      setCtpPin('');
      setCtpNombre('');
      setEditingCtpUserId(null);
      setTimeout(() => setCtpMessage(''), 3000);
    } catch (error) {
      setCtpMessage('Error de conexión');
      setTimeout(() => setCtpMessage(''), 3000);
    }
  };
  
  const toggleCtpOperator = async (userId: number) => {
    try {
      await fetch(`/api/operarios-ctp/${userId}/toggle`, { method: 'PATCH' });
      await loadCtpOperators();
    } catch (error) {
      console.error('Error toggling CTP operator:', error);
    }
  };
  
  const deleteCtpOperator = async (userId: number) => {
    if (!confirm('¿Eliminar este operario CTP? Esta acción no se puede deshacer.')) return;
    try {
      const res = await fetch(`/api/operarios-ctp/${userId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Error al eliminar');
        return;
      }
      await loadCtpOperators();
    } catch (error) {
      console.error('Error deleting CTP operator:', error);
    }
  };
  
  const editCtpOperator = (op: {user_id: number; username: string; nombre: string}) => {
    setEditingCtpUserId(op.user_id);
    setCtpUsername(op.username);
    setCtpNombre(op.nombre);
    setCtpPin('');
    setCtpMessage('');
  };
  
  const cancelCtpEdit = () => {
    setEditingCtpUserId(null);
    setCtpUsername('');
    setCtpPin('');
    setCtpNombre('');
    setCtpMessage('');
  };

  useEffect(() => {
    loadSettings();
    loadUsers();
    loadMobileUsers();
    loadCtpOperators();
    
    // Listen for the beforeinstallprompt event
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const loadUsers = async () => {
    try {
      const res = await fetch('/api/users');
      if (res.ok) {
        const data = await res.json();
        setUsers(data);
      }
    } catch (error) {
      console.error('Error loading users:', error);
    }
  };

  const openNewUserModal = () => {
    setEditingUser(null);
    setUserForm({ name: '', phone: '', cedula: '', pin: '', is_admin: false });
    setUserMessage('');
    setShowPinInModal(false);
    setShowUserModal(true);
  };

  const openEditUserModal = (user: User) => {
    setEditingUser(user);
    setUserForm({
      name: user.name,
      phone: user.phone || '',
      cedula: user.cedula || '',
      pin: '', // Leave empty - only fill if changing
      is_admin: user.is_admin === 1
    });
    setUserMessage('');
    setShowPinInModal(false);
    setShowUserModal(true);
  };

  const handleSaveUser = async () => {
    if (!userForm.name.trim()) {
      setUserMessage('El nombre es requerido');
      return;
    }
    if (!userForm.phone.trim() && !userForm.cedula.trim()) {
      setUserMessage('Debe ingresar teléfono o cédula');
      return;
    }
    if (!editingUser && (!userForm.pin || userForm.pin.length !== 4)) {
      setUserMessage('El PIN debe tener 4 dígitos');
      return;
    }
    if (editingUser && userForm.pin && userForm.pin.length !== 4) {
      setUserMessage('El PIN debe tener 4 dígitos');
      return;
    }

    setIsSavingUser(true);
    setUserMessage('');

    try {
      const url = editingUser ? `/api/users/${editingUser.id}` : '/api/users';
      const method = editingUser ? 'PUT' : 'POST';
      
      const body: any = {
        name: userForm.name.trim(),
        phone: userForm.phone.trim() || null,
        cedula: userForm.cedula.trim() || null,
        is_admin: userForm.is_admin
      };
      
      if (userForm.pin) {
        body.pin = userForm.pin;
      }
      
      if (editingUser) {
        body.is_active = editingUser.is_active;
      }

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      const data = await res.json();

      if (res.ok) {
        await loadUsers();
        setShowUserModal(false);
        setMessage(editingUser ? 'Usuario actualizado' : 'Usuario creado');
        setTimeout(() => setMessage(''), 3000);
      } else {
        setUserMessage(data.error || 'Error al guardar usuario');
      }
    } catch (error) {
      setUserMessage('Error de conexión');
    } finally {
      setIsSavingUser(false);
    }
  };

  const handleToggleUserActive = async (user: User) => {
    try {
      const res = await fetch(`/api/users/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: user.name,
          phone: user.phone,
          cedula: user.cedula,
          is_admin: user.is_admin === 1,
          is_active: user.is_active === 1 ? false : true
        })
      });

      if (res.ok) {
        await loadUsers();
        setMessage(user.is_active === 1 ? 'Usuario desactivado' : 'Usuario activado');
        setTimeout(() => setMessage(''), 3000);
      }
    } catch (error) {
      console.error('Error toggling user:', error);
    }
  };

  const handleDeleteUser = async (user: User) => {
    if (!confirm(`¿Eliminar al usuario "${user.name}"? Esta acción no se puede deshacer.`)) {
      return;
    }

    try {
      const res = await fetch(`/api/users/${user.id}`, { method: 'DELETE' });
      if (res.ok) {
        await loadUsers();
        setMessage('Usuario eliminado');
        setTimeout(() => setMessage(''), 3000);
      }
    } catch (error) {
      console.error('Error deleting user:', error);
    }
  };

  const loadSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const data = await res.json();
        setCompanyName(data.company_name || '');
        setNit(data.nit || '');
        setPhone(data.phone || '');
        setAddress(data.address || '');
        setCity(data.city || '');
        setCountry(data.country || 'Colombia');
        setEmail(data.email || '');
        setWhatsapp(data.whatsapp || '');
        setLogoUrl(data.logo_url || '');
        setLogoSize(data.logo_size || 'medium');
        
        setPrintFontSize(data.print_font_size || 'normal');
        setPrintRowHeight(data.print_row_height || 4.1);
        setPrintHeaderSize(data.print_header_size || 1.0);
        setPrintOrderBoxSize(data.print_order_box_size || 1.0);
        setPrintTableHeight(data.print_table_height || 68);
        setPrintTotalsSize(data.print_totals_size || 1.0);
        setPrintClienteVerticalOffset(data.print_cliente_vertical_offset || 0);
        
        setNextOrderNumber(data.next_order_number || 1);
        setCurrentMaxOrderNumber(data.current_max_order || 0);
        setBankInfoBusiness(data.bank_info_business || '');
        setBankInfoPersonal(data.bank_info_personal || '');
        setOperarioCtpUser(data.operario_ctp_user || '3122032774');
        setOperarioCtpPin(data.operario_ctp_pin || '1234');
        setOperarioCtpName(data.operario_ctp_name || 'Operario CTP');
        setSaludPorcentaje(data.salud_porcentaje ?? 4);
        setPensionPorcentaje(data.pension_porcentaje ?? 4);
      }
    } catch (error) {
      console.error('Error loading settings:', error);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setMessage('Tipo de archivo no permitido. Use PNG, JPG, GIF o WebP');
      return;
    }

    // Validate file size (2MB max)
    if (file.size > 2 * 1024 * 1024) {
      setMessage('El archivo es muy grande. Máximo 2MB');
      return;
    }

    setIsUploadingLogo(true);
    setMessage('');

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/upload-logo', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();

      if (res.ok) {
        setLogoUrl(data.url);
        setMessage('Logo subido exitosamente. Recuerda guardar la configuración.');
        setTimeout(() => setMessage(''), 5000);
      } else {
        setMessage(data.error || 'Error al subir el logo');
      }
    } catch (error) {
      console.error('Error uploading logo:', error);
      setMessage('Error al subir el logo');
    } finally {
      setIsUploadingLogo(false);
      // Reset the input
      e.target.value = '';
    }
  };

  const handleSave = async () => {
    // Validate next order number
    if (nextOrderNumber < 1) {
      setMessage('El número consecutivo debe ser mayor a 0');
      return;
    }
    
    if (nextOrderNumber <= currentMaxOrderNumber) {
      setMessage(`El número consecutivo debe ser mayor a ${currentMaxOrderNumber} (último número usado)`);
      return;
    }
    
    setIsSaving(true);
    setMessage('');
    
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_name: companyName,
          nit,
          phone,
          address,
          city,
          country,
          email,
          whatsapp,
          logo_url: logoUrl,
          logo_size: logoSize,
          
          print_font_size: printFontSize,
          print_row_height: printRowHeight,
          print_header_size: printHeaderSize,
          print_order_box_size: printOrderBoxSize,
          print_table_height: printTableHeight,
          print_totals_size: printTotalsSize,
          print_cliente_vertical_offset: printClienteVerticalOffset,
          
          next_order_number: nextOrderNumber,
          bank_info_business: bankInfoBusiness,
          bank_info_personal: bankInfoPersonal,
          operario_ctp_user: operarioCtpUser,
          operario_ctp_pin: operarioCtpPin,
          operario_ctp_name: operarioCtpName,
          salud_porcentaje: saludPorcentaje,
          pension_porcentaje: pensionPorcentaje,
        }),
      });

      if (res.ok) {
        setMessage('Configuración guardada exitosamente');
        await loadSettings();
        setTimeout(() => setMessage(''), 3000);
      } else {
        setMessage('Error al guardar la configuración');
      }
    } catch (error) {
      console.error('Error saving settings:', error);
      setMessage('Error al guardar la configuración');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="mb-6">
          <Link
            to="/"
            className="inline-flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-4"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Volver</span>
          </Link>
          <div className="flex items-center space-x-3">
            <div className="bg-blue-600 p-3 rounded-lg">
              <Building2 className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="text-3xl font-bold text-gray-900">Configuración de Empresa</h2>
              <p className="text-gray-600 mt-1">Solo accesible para administradores</p>
            </div>
          </div>
        </div>

        {message && (
          <div className={`mb-6 p-4 rounded-lg ${
            message.includes('exitosa') ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'
          }`}>
            {message}
          </div>
        )}

        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Nombre de la Empresa
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="PUNTOGRAF"
              />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  NIT
                </label>
                <input
                  type="text"
                  value={nit}
                  onChange={(e) => setNit(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="900.xxx.xxx-x"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Dirección
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Calle XX #XX-XX"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Teléfono
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="(601) XXX-XXXX"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Ciudad
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Ej: Bogotá"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  País
                </label>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Ej: Colombia"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Email de Contacto
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="info@empresa.com"
                />
              </div>
              
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  WhatsApp
                </label>
                <input
                  type="text"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="3212070033"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Logo de la Empresa
              </label>
              
              <div className="flex gap-3 mb-3">
                <label className={`flex items-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg cursor-pointer hover:bg-blue-700 transition-colors ${isUploadingLogo ? 'opacity-50 cursor-not-allowed' : ''}`}>
                  <Upload className="w-5 h-5" />
                  <span>{isUploadingLogo ? 'Subiendo...' : 'Subir Logo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/gif,image/webp"
                    onChange={handleLogoUpload}
                    disabled={isUploadingLogo}
                    className="hidden"
                  />
                </label>
                <span className="text-gray-500 self-center text-sm">o pegar URL:</span>
              </div>
              
              <input
                type="text"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="https://..."
              />
              <p className="text-xs text-gray-500 mt-1">Formatos permitidos: PNG, JPG, GIF, WebP (máximo 2MB)</p>
              
              {logoUrl && (
                <div className="mt-3 bg-gray-50 p-4 rounded-lg border border-gray-200">
                  <p className="text-xs text-gray-600 mb-2">Vista previa:</p>
                  <img 
                    src={logoUrl} 
                    alt="Logo preview" 
                    className="max-h-20 max-w-48 object-contain"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                </div>
              )}
            </div>

            <div className="pt-6 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Zap className="w-5 h-5" />
                Optimización y Rendimiento
              </h3>
              
              <p className="text-sm text-gray-600 mb-4">
                Si nota que la aplicación está lenta o tiene problemas, puede limpiar la memoria caché del navegador. 
                Esto eliminará datos temporales y recargará todo desde cero.
              </p>
              
              <button
                onClick={() => {
                  if (confirm('¿Desea limpiar la caché del navegador y recargar la aplicación?\n\nEsto solo eliminará archivos temporales (imágenes, scripts en caché).\nTodas sus configuraciones, sesión, zoom, y ajustes se mantendrán guardados.')) {
                    // Limpiar service workers si existen
                    if ('serviceWorker' in navigator) {
                      navigator.serviceWorker.getRegistrations().then(registrations => {
                        registrations.forEach(registration => registration.unregister());
                      });
                    }
                    
                    // Limpiar solo el caché del navegador (no localStorage)
                    // usando hard reload que fuerza recarga desde el servidor
                    if ('caches' in window) {
                      caches.keys().then(names => {
                        names.forEach(name => {
                          caches.delete(name);
                        });
                      });
                    }
                    
                    // Hard reload - limpia caché del navegador pero mantiene localStorage
                    setTimeout(() => {
                      window.location.reload();
                    }, 500);
                  }
                }}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-orange-600 to-red-600 text-white rounded-lg hover:from-orange-700 hover:to-red-700 transition-all font-medium shadow-lg"
              >
                <Zap className="w-5 h-5" />
                Limpiar Caché del Navegador
              </button>
              
              <div className="mt-3 bg-green-50 border border-green-200 rounded-lg p-3">
                <p className="text-xs text-green-800">
                  <strong>✅ Qué se limpia:</strong> Solo archivos temporales en caché del navegador (imágenes, scripts).
                </p>
                <p className="text-xs text-green-800 mt-1">
                  <strong>✅ Qué NO se afecta:</strong> Su sesión, configuraciones de zoom, ajustes de impresora, tarifas, horas programadas, y todas las demás configuraciones permanecen guardadas.
                </p>
              </div>
            </div>

            <div className="pt-6 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Monitor className="w-5 h-5" />
                Botón para crear App
              </h3>
              
              <button
                onClick={async () => {
                  if (deferredPrompt) {
                    deferredPrompt.prompt();
                    await deferredPrompt.userChoice;
                    setDeferredPrompt(null);
                  } else {
                    setShowInstallInstructions(true);
                  }
                }}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-lg hover:from-purple-700 hover:to-blue-700 transition-all font-medium shadow-lg"
              >
                <Download className="w-5 h-5" />
                Instalar Puntograf como App de Escritorio
              </button>
              
              {showInstallInstructions && !deferredPrompt && (
                <div className="mt-4 bg-purple-50 border border-purple-200 rounded-lg p-4">
                  <p className="text-purple-800 font-medium mb-3">Sigue estos pasos para instalar:</p>
                  <ol className="text-sm text-purple-900 space-y-2 list-decimal list-inside">
                    <li><strong>En Edge:</strong> Clic en el menú (⋯) → Aplicaciones → Instalar este sitio como aplicación</li>
                    <li><strong>En Chrome:</strong> Clic en el menú (⋮) → Guardar y compartir → Instalar página como aplicación</li>
                  </ol>
                  <p className="text-xs text-purple-700 mt-3 bg-purple-100 p-2 rounded">
                    ✨ La app aparecerá en tu menú Inicio y podrás anclarla a la barra de tareas.
                  </p>
                </div>
              )}
            </div>

            <div className="pt-6 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Users className="w-5 h-5" />
                Gestión de Usuarios (Vendedores)
              </h3>
              
              <button
                onClick={openNewUserModal}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 mb-4"
              >
                <UserPlus className="w-4 h-4" />
                Crear Usuario
              </button>
              
              <div className="space-y-2">
                {users.length === 0 ? (
                  <p className="text-gray-500 text-sm">No hay usuarios registrados</p>
                ) : (
                  users.map((user) => (
                    <div
                      key={user.id}
                      className={`flex items-center justify-between p-3 rounded-lg border ${
                        user.is_active === 1 ? 'bg-white border-gray-200' : 'bg-gray-100 border-gray-300'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-2 h-2 rounded-full ${user.is_active === 1 ? 'bg-green-500' : 'bg-gray-400'}`} />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className={`font-medium ${user.is_active !== 1 ? 'text-gray-500' : ''}`}>
                              {user.name}
                            </span>
                            {user.is_admin === 1 && (
                              <span className="flex items-center gap-1 text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">
                                <Shield className="w-3 h-3" />
                                Admin
                              </span>
                            )}
                          </div>
                          <span className="text-sm text-gray-500 flex items-center gap-1">
                            {user.phone && (
                              <>
                                <Phone className="w-3 h-3" />
                                {user.phone}
                              </>
                            )}
                            {user.phone && user.cedula && <span className="mx-1">|</span>}
                            {user.cedula && (
                              <>
                                CC: {user.cedula}
                              </>
                            )}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEditUserModal(user)}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"
                          title="Editar / Cambiar PIN"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleToggleUserActive(user)}
                          className={`p-2 rounded-lg ${
                            user.is_active === 1
                              ? 'text-amber-600 hover:bg-amber-50'
                              : 'text-green-600 hover:bg-green-50'
                          }`}
                          title={user.is_active === 1 ? 'Desactivar' : 'Activar'}
                        >
                          {user.is_active === 1 ? <X className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => handleDeleteUser(user)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                          title="Eliminar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
              
              <p className="text-xs text-gray-500 mt-3">
                💡 Cuando un usuario olvide su PIN, edítalo aquí para cambiar su PIN.
              </p>
            </div>

            <div className="pt-6 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Shield className="w-5 h-5 text-orange-600" />
                Credenciales Operario CTP
              </h3>
              
              <p className="text-sm text-gray-600 mb-4">
                Configure el nombre y las credenciales de acceso para el operario CTP. Este usuario solo puede ver Inicio, Productos y Jornada Laboral.
              </p>
              
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Nombre del Operario
                </label>
                <input
                  type="text"
                  value={operarioCtpName}
                  onChange={(e) => setOperarioCtpName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Operario CTP"
                />
                <p className="text-xs text-gray-500 mt-1">Este nombre aparecerá en los registros de jornada laboral</p>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Phone className="w-4 h-4 inline mr-1" />
                    Usuario (Teléfono)
                  </label>
                  <input
                    type="text"
                    value={operarioCtpUser}
                    onChange={(e) => setOperarioCtpUser(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="3122032774"
                    maxLength={15}
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Lock className="w-4 h-4 inline mr-1" />
                    PIN (4 dígitos)
                  </label>
                  <div className="relative">
                    <input
                      type={showOperarioPin ? "text" : "password"}
                      value={operarioCtpPin}
                      onChange={(e) => setOperarioCtpPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 tracking-widest"
                      placeholder="1234"
                      maxLength={4}
                      inputMode="numeric"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOperarioPin(!showOperarioPin)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-700 transition-colors"
                      title={showOperarioPin ? 'Ocultar PIN' : 'Mostrar PIN'}
                    >
                      {showOperarioPin ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
              
              <div className="mt-3 bg-orange-50 border border-orange-200 rounded-lg p-3">
                <p className="text-xs text-orange-800">
                  <strong>💡 Nota:</strong> Recuerda guardar la configuración después de modificar estas credenciales.
                </p>
              </div>
            </div>

            {/* Payroll Deductions Section */}
            <div className="pt-6 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Database className="w-5 h-5 text-green-600" />
                Descuentos de Nómina
              </h3>
              
              <p className="text-sm text-gray-600 mb-4">
                Configure los porcentajes de deducciones de seguridad social para el cálculo de nómina.
              </p>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Salud (%)
                  </label>
                  <input
                    type="number"
                    value={saludPorcentaje}
                    onChange={(e) => setSaludPorcentaje(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                    placeholder="4"
                    min="0"
                    max="100"
                    step="0.5"
                  />
                  <p className="text-xs text-gray-500 mt-1">Porcentaje de deducción para salud</p>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Pensión (%)
                  </label>
                  <input
                    type="number"
                    value={pensionPorcentaje}
                    onChange={(e) => setPensionPorcentaje(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                    placeholder="4"
                    min="0"
                    max="100"
                    step="0.5"
                  />
                  <p className="text-xs text-gray-500 mt-1">Porcentaje de deducción para pensión</p>
                </div>
              </div>
              
              <div className="mt-3 bg-green-50 border border-green-200 rounded-lg p-3">
                <p className="text-xs text-green-800">
                  <strong>💡 Nota:</strong> Estos porcentajes se aplicarán al salario mensual en el módulo de Nómina.
                </p>
              </div>
            </div>

            {/* Mobile Users Section */}
            <div className="pt-6 border-t border-gray-200">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-blue-600" />
                  Acceso Móvil - Cuentas Personales
                </h3>
                <a
                  href="/movil"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-cyan-600 text-white rounded-lg hover:from-blue-700 hover:to-cyan-700 transition-all text-sm font-medium shadow-lg"
                >
                  <ExternalLink className="w-4 h-4" />
                  Ir a Edición Móvil
                </a>
              </div>
              
              <p className="text-sm text-gray-600 mb-4">
                Configura usuarios para acceder a la edición móvil de Cuentas Personales desde <strong>/movil</strong>
              </p>
              
              <div className="space-y-3 mb-4">
                {mobileUsers.map((user) => (
                  <div key={user.id} className="flex items-center justify-between p-3 bg-blue-50 rounded-lg border border-blue-100">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center">
                        <span className="text-white font-bold text-sm">{user.username.charAt(0).toUpperCase()}</span>
                      </div>
                      <div>
                        <span className="font-medium text-gray-900">{user.username}</span>
                        <div className="text-xs text-gray-500">
                          {user.is_active ? '✓ Activo' : '✗ Inactivo'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setEditingMobileUserId(user.id);
                          setMobileUsername(user.username);
                          setMobilePassword('');
                        }}
                        className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => deleteMobileUser(user.id)}
                        className="p-2 text-red-600 hover:bg-red-100 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
                {mobileUsers.length === 0 && (
                  <div className="text-center py-4 text-gray-500 text-sm">
                    No hay usuarios móviles configurados
                  </div>
                )}
              </div>
              
              <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                <h4 className="text-sm font-medium text-gray-900 mb-3">
                  {editingMobileUserId ? 'Editar Usuario' : 'Nuevo Usuario'}
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Usuario</label>
                    <input
                      type="text"
                      value={mobileUsername}
                      onChange={(e) => setMobileUsername(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                      placeholder="usuario"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Contraseña {editingMobileUserId && '(dejar vacío para no cambiar)'}
                    </label>
                    <div className="relative">
                      <input
                        type={showMobilePassword ? "text" : "password"}
                        value={mobilePassword}
                        onChange={(e) => setMobilePassword(e.target.value)}
                        className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                        placeholder="contraseña"
                      />
                      <button
                        type="button"
                        onClick={() => setShowMobilePassword(!showMobilePassword)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-700 transition-colors"
                      >
                        {showMobilePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-3">
                  <div className="text-sm text-green-600">{mobileUserMessage}</div>
                  <div className="flex gap-2">
                    {editingMobileUserId && (
                      <button
                        onClick={() => {
                          setEditingMobileUserId(null);
                          setMobileUsername('');
                          setMobilePassword('');
                        }}
                        className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-200 rounded-lg transition-colors"
                      >
                        Cancelar
                      </button>
                    )}
                    <button
                      onClick={saveMobileUser}
                      className="px-4 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1"
                    >
                      <Save className="w-4 h-4" />
                      {editingMobileUserId ? 'Actualizar' : 'Crear'}
                    </button>
                  </div>
                </div>
              </div>
              
              <div className="mt-3 bg-blue-50 border border-blue-200 rounded-lg p-3">
                <p className="text-xs text-blue-800">
                  <strong>📱 Acceso:</strong> Los usuarios pueden acceder desde <code className="bg-blue-100 px-1 rounded">/movil</code> para ver y gestionar Cuentas Personales desde su celular.
                </p>
              </div>
            </div>
            
            {/* CTP Operators Section */}
            <div className="pt-6 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Shield className="w-5 h-5 text-orange-600" />
                Operarios CTP
              </h3>
              
              <p className="text-sm text-gray-600 mb-4">
                Gestiona múltiples operarios CTP. Cada operario puede registrar jornadas y ver módulos básicos (Inicio, Productos, Jornada Laboral).
              </p>
              
              <div className="space-y-3 mb-4">
                {ctpOperators.map((op) => (
                  <div key={op.user_id} className="flex items-center justify-between p-3 bg-orange-50 rounded-lg border border-orange-100">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-orange-600 rounded-full flex items-center justify-center">
                        <span className="text-white font-bold text-sm">{op.nombre.charAt(0).toUpperCase()}</span>
                      </div>
                      <div>
                        <div className="font-medium text-gray-900">{op.nombre}</div>
                        <div className="text-xs text-gray-600">Usuario: {op.username}</div>
                        <div className="text-xs text-gray-500">
                          {op.is_active ? '✓ Activo' : '✗ Inactivo'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => editCtpOperator(op)}
                        className="p-2 text-orange-600 hover:bg-orange-100 rounded-lg transition-colors"
                        title="Editar"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => toggleCtpOperator(op.user_id)}
                        className={`p-2 ${op.is_active ? 'text-gray-600 hover:bg-gray-100' : 'text-green-600 hover:bg-green-100'} rounded-lg transition-colors`}
                        title={op.is_active ? 'Desactivar' : 'Activar'}
                      >
                        {op.is_active ? <X className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={() => deleteCtpOperator(op.user_id)}
                        className="p-2 text-red-600 hover:bg-red-100 rounded-lg transition-colors"
                        title="Eliminar"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
                {ctpOperators.length === 0 && (
                  <div className="text-center py-4 text-gray-500 text-sm">
                    No hay operarios CTP configurados
                  </div>
                )}
              </div>
              
              <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-medium text-gray-900">
                    {editingCtpUserId ? 'Editar Operario' : 'Nuevo Operario CTP'}
                  </h4>
                  {editingCtpUserId && (
                    <button
                      onClick={cancelCtpEdit}
                      className="text-xs text-gray-600 hover:text-gray-800"
                    >
                      Cancelar edición
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Usuario (Teléfono)</label>
                    <input
                      type="text"
                      value={ctpUsername}
                      onChange={(e) => setCtpUsername(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm"
                      placeholder="3001234567"
                      maxLength={15}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      PIN (4 dígitos) {editingCtpUserId && '(vacío = no cambiar)'}
                    </label>
                    <div className="relative">
                      <input
                        type={showCtpPin ? "text" : "password"}
                        value={ctpPin}
                        onChange={(e) => setCtpPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm tracking-widest text-center"
                        placeholder={editingCtpUserId ? '••••' : '1234'}
                        maxLength={4}
                        inputMode="numeric"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCtpPin(!showCtpPin)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-700 transition-colors"
                      >
                        {showCtpPin ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Nombre</label>
                    <input
                      type="text"
                      value={ctpNombre}
                      onChange={(e) => setCtpNombre(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm"
                      placeholder="Operario CTP"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-3 mt-3">
                  <button
                    onClick={saveCtpOperator}
                    className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-sm font-medium"
                  >
                    {editingCtpUserId ? 'Actualizar' : 'Crear Operario'}
                  </button>
                  {ctpMessage && (
                    <div className={`text-sm font-medium ${ctpMessage.includes('Error') || ctpMessage.includes('requerido') ? 'text-red-600' : 'text-green-600'}`}>
                      {ctpMessage}
                    </div>
                  )}
                </div>
                <div className="mt-3 bg-orange-50 border border-orange-200 rounded-lg p-3">
                  <p className="text-xs text-orange-800">
                    <strong>💡 Nota:</strong> Los operarios CTP solo pueden ver Inicio, Productos y Jornada Laboral. Cada operario puede registrar sus propias jornadas y generar nómina independiente.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Database className="w-5 h-5" />
                Respaldo de Datos (Backup)
              </h3>
              
              <p className="text-sm text-gray-600 mb-4">
                Descarga una copia completa de todos los datos de tu aplicación: clientes, órdenes, productos, usuarios y configuraciones. 
                Este archivo JSON puede ser usado para migrar a otra aplicación o como respaldo de seguridad.
              </p>
              
              <button
                onClick={async () => {
                  setIsExportingBackup(true);
                  try {
                    const res = await fetch('/api/backup');
                    if (res.ok) {
                      const data = await res.json();
                      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `backup-puntograf-${new Date().toISOString().split('T')[0]}.json`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                      setMessage('Backup descargado exitosamente');
                      setTimeout(() => setMessage(''), 3000);
                    } else {
                      setMessage('Error al generar el backup');
                    }
                  } catch (error) {
                    console.error('Error exporting backup:', error);
                    setMessage('Error al generar el backup');
                  } finally {
                    setIsExportingBackup(false);
                  }
                }}
                disabled={isExportingBackup}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-lg hover:from-emerald-700 hover:to-teal-700 transition-all font-medium shadow-lg disabled:opacity-50"
              >
                <Download className="w-5 h-5" />
                {isExportingBackup ? 'Generando backup...' : 'Descargar Backup Completo'}
              </button>
              
              <button
                onClick={async () => {
                  setIsExportingClientes(true);
                  try {
                    const res = await fetch('/api/clients?limit=100000');
                    if (res.ok) {
                      const data = await res.json();
                      const backup = {
                        exportDate: new Date().toISOString(),
                        totalClientes: data.length,
                        clientes: data
                      };
                      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `backup-clientes-${new Date().toISOString().split('T')[0]}.json`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                      setMessage('Backup de clientes descargado');
                      setTimeout(() => setMessage(''), 3000);
                    } else {
                      setMessage('Error al generar el backup');
                    }
                  } catch (error) {
                    console.error('Error exporting clients:', error);
                    setMessage('Error al generar el backup');
                  } finally {
                    setIsExportingClientes(false);
                  }
                }}
                disabled={isExportingClientes}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all font-medium shadow-lg disabled:opacity-50"
              >
                <Download className="w-5 h-5" />
                {isExportingClientes ? 'Descargando...' : 'Backup Clientes'}
              </button>
              
              <button
                onClick={async () => {
                  setIsExportingStock(true);
                  try {
                    const res = await fetch('/api/products');
                    if (res.ok) {
                      const data = await res.json();
                      const backup = {
                        exportDate: new Date().toISOString(),
                        totalProductos: data.length,
                        productos: data
                      };
                      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `backup-inventario-${new Date().toISOString().split('T')[0]}.json`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                      setMessage('Backup de inventario descargado');
                      setTimeout(() => setMessage(''), 3000);
                    } else {
                      setMessage('Error al generar el backup');
                    }
                  } catch (error) {
                    console.error('Error exporting stock:', error);
                    setMessage('Error al generar el backup');
                  } finally {
                    setIsExportingStock(false);
                  }
                }}
                disabled={isExportingStock}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-amber-600 to-orange-600 text-white rounded-lg hover:from-amber-700 hover:to-orange-700 transition-all font-medium shadow-lg disabled:opacity-50"
              >
                <Download className="w-5 h-5" />
                {isExportingStock ? 'Descargando...' : 'Backup Inventario'}
              </button>
              
              <button
                onClick={async () => {
                  setIsExportingCotizaciones(true);
                  try {
                    const [quotationsRes, itemsRes] = await Promise.all([
                      fetch('/api/quotations'),
                      fetch('/api/quotations/items-all')
                    ]);
                    if (quotationsRes.ok) {
                      const quotations = await quotationsRes.json();
                      const items = itemsRes.ok ? await itemsRes.json() : [];
                      const backup = {
                        exportDate: new Date().toISOString(),
                        totalCotizaciones: quotations.data?.length || quotations.length,
                        cotizaciones: quotations.data || quotations,
                        items: items
                      };
                      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `backup-cotizaciones-${new Date().toISOString().split('T')[0]}.json`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                      setMessage('Backup de cotizaciones descargado');
                      setTimeout(() => setMessage(''), 3000);
                    } else {
                      setMessage('Error al generar el backup');
                    }
                  } catch (error) {
                    console.error('Error exporting quotations:', error);
                    setMessage('Error al generar el backup');
                  } finally {
                    setIsExportingCotizaciones(false);
                  }
                }}
                disabled={isExportingCotizaciones}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg hover:from-purple-700 hover:to-pink-700 transition-all font-medium shadow-lg disabled:opacity-50"
              >
                <Download className="w-5 h-5" />
                {isExportingCotizaciones ? 'Descargando...' : 'Backup Cotizaciones'}
              </button>
              
              <button
                onClick={async () => {
                  setIsExportingPinzas(true);
                  try {
                    const res = await fetch('/api/pinzas');
                    if (res.ok) {
                      const data = await res.json();
                      const backup = {
                        exportDate: new Date().toISOString(),
                        totalPinzas: data.length,
                        pinzas: data
                      };
                      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `backup-pinzas-${new Date().toISOString().split('T')[0]}.json`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                      setMessage('Backup de pinzas descargado');
                      setTimeout(() => setMessage(''), 3000);
                    } else {
                      setMessage('Error al generar el backup');
                    }
                  } catch (error) {
                    console.error('Error exporting pinzas:', error);
                    setMessage('Error al generar el backup');
                  } finally {
                    setIsExportingPinzas(false);
                  }
                }}
                disabled={isExportingPinzas}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-teal-600 to-cyan-600 text-white rounded-lg hover:from-teal-700 hover:to-cyan-700 transition-all font-medium shadow-lg disabled:opacity-50"
              >
                <Download className="w-5 h-5" />
                {isExportingPinzas ? 'Descargando...' : 'Backup Pinzas'}
              </button>
              
              <button
                onClick={async () => {
                  setIsExportingLineaturas(true);
                  try {
                    const res = await fetch('/api/lineaturas');
                    if (res.ok) {
                      const data = await res.json();
                      const backup = {
                        exportDate: new Date().toISOString(),
                        totalLineaturas: data.length,
                        lineaturas: data
                      };
                      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `backup-lineaturas-${new Date().toISOString().split('T')[0]}.json`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                      setMessage('Backup de lineaturas descargado');
                      setTimeout(() => setMessage(''), 3000);
                    } else {
                      setMessage('Error al generar el backup');
                    }
                  } catch (error) {
                    console.error('Error exporting lineaturas:', error);
                    setMessage('Error al generar el backup');
                  } finally {
                    setIsExportingLineaturas(false);
                  }
                }}
                disabled={isExportingLineaturas}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-rose-600 to-red-600 text-white rounded-lg hover:from-rose-700 hover:to-red-700 transition-all font-medium shadow-lg disabled:opacity-50"
              >
                <Download className="w-5 h-5" />
                {isExportingLineaturas ? 'Descargando...' : 'Backup Lineaturas'}
              </button>
              
              <div className="mt-3 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                <p className="text-xs text-emerald-800">
                  <strong>💡 Recomendación:</strong> Descarga un backup periódicamente y guárdalo en un lugar seguro (Google Drive, OneDrive, USB, etc.)
                </p>
              </div>
            </div>

            {/* Download Code Section */}
            <div className="pt-6 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Download className="w-5 h-5 text-purple-600" />
                Descargar Código Fuente
              </h3>
              
              <p className="text-sm text-gray-600 mb-4">
                Descarga el código fuente del módulo de Cuentas por Pagar para usar en otros proyectos.
              </p>
              
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={async () => {
                    setIsDownloadingCode(true);
                    try {
                      const res = await fetch('/api/source-code/cuentas-por-pagar');
                      if (res.ok) {
                        const code = await res.text();
                        const blob = new Blob([code], { type: 'text/typescript' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'CuentasPorPagar.tsx';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        setMessage('Código descargado exitosamente');
                        setTimeout(() => setMessage(''), 3000);
                      } else {
                        setMessage('Error al descargar el código');
                      }
                    } catch (error) {
                      console.error('Error downloading code:', error);
                      setMessage('Error al descargar el código');
                    } finally {
                      setIsDownloadingCode(false);
                    }
                  }}
                  disabled={isDownloadingCode}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 transition-all font-medium shadow-lg disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingCode ? 'Descargando...' : 'Cuentas por Pagar'}
                </button>
                
                <button
                  onClick={async () => {
                    setIsDownloadingJornada(true);
                    try {
                      const res = await fetch('/api/source-code/jornada-laboral');
                      if (res.ok) {
                        const code = await res.text();
                        const blob = new Blob([code], { type: 'text/typescript' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'JornadaLaboral.tsx';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        setMessage('Código descargado exitosamente');
                        setTimeout(() => setMessage(''), 3000);
                      } else {
                        setMessage('Error al descargar el código');
                      }
                    } catch (error) {
                      console.error('Error downloading code:', error);
                      setMessage('Error al descargar el código');
                    } finally {
                      setIsDownloadingJornada(false);
                    }
                  }}
                  disabled={isDownloadingJornada}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-lg hover:from-green-700 hover:to-emerald-700 transition-all font-medium shadow-lg disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingJornada ? 'Descargando...' : 'Jornada Laboral'}
                </button>
                
                <button
                  onClick={async () => {
                    setIsDownloadingCotizaciones(true);
                    try {
                      const res = await fetch('/api/source-code/cotizaciones');
                      if (res.ok) {
                        const code = await res.text();
                        const blob = new Blob([code], { type: 'text/typescript' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'Cotizaciones.tsx';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        setMessage('Código descargado exitosamente');
                        setTimeout(() => setMessage(''), 3000);
                      } else {
                        setMessage('Error al descargar el código');
                      }
                    } catch (error) {
                      console.error('Error downloading code:', error);
                      setMessage('Error al descargar el código');
                    } finally {
                      setIsDownloadingCotizaciones(false);
                    }
                  }}
                  disabled={isDownloadingCotizaciones}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-orange-600 to-amber-600 text-white rounded-lg hover:from-orange-700 hover:to-amber-700 transition-all font-medium shadow-lg disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingCotizaciones ? 'Descargando...' : 'Cotizaciones'}
                </button>
                
                <button
                  onClick={async () => {
                    setIsDownloadingHome(true);
                    try {
                      const res = await fetch('/api/source-code/home');
                      if (res.ok) {
                        const code = await res.text();
                        const blob = new Blob([code], { type: 'text/typescript' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'Home.tsx';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        setMessage('Código descargado exitosamente');
                        setTimeout(() => setMessage(''), 3000);
                      } else {
                        setMessage('Error al descargar el código');
                      }
                    } catch (error) {
                      console.error('Error downloading code:', error);
                      setMessage('Error al descargar el código');
                    } finally {
                      setIsDownloadingHome(false);
                    }
                  }}
                  disabled={isDownloadingHome}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-blue-600 to-cyan-600 text-white rounded-lg hover:from-blue-700 hover:to-cyan-700 transition-all font-medium shadow-lg disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingHome ? 'Descargando...' : 'Home'}
                </button>
                
                <button
                  onClick={async () => {
                    setIsDownloadingCatalogos(true);
                    try {
                      const res = await fetch('/api/source-code/catalogos');
                      if (res.ok) {
                        const code = await res.text();
                        const blob = new Blob([code], { type: 'text/typescript' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'Catalogos.tsx';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        setMessage('Código descargado exitosamente');
                        setTimeout(() => setMessage(''), 3000);
                      } else {
                        setMessage('Error al descargar el código');
                      }
                    } catch (error) {
                      console.error('Error downloading code:', error);
                      setMessage('Error al descargar el código');
                    } finally {
                      setIsDownloadingCatalogos(false);
                    }
                  }}
                  disabled={isDownloadingCatalogos}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-teal-600 to-emerald-600 text-white rounded-lg hover:from-teal-700 hover:to-emerald-700 transition-all font-medium shadow-lg disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingCatalogos ? 'Descargando...' : 'Catálogos'}
                </button>
                
                <button
                  onClick={async () => {
                    setIsDownloadingRetenciones(true);
                    try {
                      const res = await fetch('/api/source-code/retenciones');
                      if (res.ok) {
                        const code = await res.text();
                        const blob = new Blob([code], { type: 'text/typescript' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'Contabilidad.tsx';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        setMessage('Código descargado exitosamente');
                        setTimeout(() => setMessage(''), 3000);
                      } else {
                        setMessage('Error al descargar el código');
                      }
                    } catch (error) {
                      console.error('Error downloading code:', error);
                      setMessage('Error al descargar el código');
                    } finally {
                      setIsDownloadingRetenciones(false);
                    }
                  }}
                  disabled={isDownloadingRetenciones}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-rose-600 to-pink-600 text-white rounded-lg hover:from-rose-700 hover:to-pink-700 transition-all font-medium shadow-lg disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingRetenciones ? 'Descargando...' : 'Retenciones'}
                </button>
                <button
                  onClick={async () => {
                    setIsDownloadingLogin(true);
                    try {
                      const response = await fetch('/api/source-code/login');
                      if (response.ok) {
                        const code = await response.text();
                        const blob = new Blob([code], { type: 'text/plain' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'Login.tsx';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        setMessage('Código de Login descargado');
                        setTimeout(() => setMessage(''), 3000);
                      } else {
                        setMessage('Error al descargar el código');
                      }
                    } catch (error) {
                      console.error('Error downloading code:', error);
                      setMessage('Error al descargar el código');
                    } finally {
                      setIsDownloadingLogin(false);
                    }
                  }}
                  disabled={isDownloadingLogin}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-lg hover:from-indigo-700 hover:to-violet-700 transition-all font-medium shadow-lg disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingLogin ? 'Descargando...' : 'Login'}
                </button>
                <button
                  onClick={async () => {
                    setIsDownloadingContabilidad(true);
                    try {
                      const response = await fetch('/api/source-code/contabilidad');
                      if (response.ok) {
                        const code = await response.text();
                        const blob = new Blob([code], { type: 'text/plain' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'Contabilidad.tsx';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        setMessage('Código de Contabilidad descargado');
                        setTimeout(() => setMessage(''), 3000);
                      } else {
                        setMessage('Error al descargar el código');
                      }
                    } catch (error) {
                      console.error('Error downloading code:', error);
                      setMessage('Error al descargar el código');
                    } finally {
                      setIsDownloadingContabilidad(false);
                    }
                  }}
                  disabled={isDownloadingContabilidad}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-yellow-600 to-orange-600 text-white rounded-lg hover:from-yellow-700 hover:to-orange-700 transition-all font-medium shadow-lg disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingContabilidad ? 'Descargando...' : 'Contabilidad'}
                </button>
                
                <button
                  onClick={async () => {
                    setIsDownloadingOrdenes(true);
                    try {
                      const res = await fetch('/api/source-code/ordenes');
                      if (res.ok) {
                        const code = await res.text();
                        const blob = new Blob([code], { type: 'text/typescript' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'NewOrder.tsx';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        setMessage('Código de Órdenes descargado');
                        setTimeout(() => setMessage(''), 3000);
                      } else {
                        setMessage('Error al descargar el código');
                      }
                    } catch (error) {
                      console.error('Error downloading code:', error);
                      setMessage('Error al descargar el código');
                    } finally {
                      setIsDownloadingOrdenes(false);
                    }
                  }}
                  disabled={isDownloadingOrdenes}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-green-600 text-white rounded-lg hover:from-emerald-700 hover:to-green-700 transition-all font-medium shadow-lg disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingOrdenes ? 'Descargando...' : 'Órdenes'}
                </button>
                
                <button
                  onClick={async () => {
                    setIsDownloadingBotonesJornada(true);
                    try {
                      const res = await fetch('/api/source-code/botones-jornada');
                      if (res.ok) {
                        const code = await res.text();
                        const blob = new Blob([code], { type: 'text/typescript' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'BotonesJornada.tsx';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        setMessage('Código de Botones Jornada descargado');
                        setTimeout(() => setMessage(''), 3000);
                      } else {
                        setMessage('Error al descargar el código');
                      }
                    } catch (error) {
                      console.error('Error downloading code:', error);
                      setMessage('Error al descargar el código');
                    } finally {
                      setIsDownloadingBotonesJornada(false);
                    }
                  }}
                  disabled={isDownloadingBotonesJornada}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-cyan-600 to-sky-600 text-white rounded-lg hover:from-cyan-700 hover:to-sky-700 transition-all font-medium shadow-lg disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingBotonesJornada ? 'Descargando...' : 'Botones Jornada'}
                </button>
                
                <button
                  onClick={async () => {
                    setIsDownloadingClientes(true);
                    try {
                      const res = await fetch('/api/source-code/clientes');
                      if (res.ok) {
                        const code = await res.text();
                        const blob = new Blob([code], { type: 'text/typescript' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'Clientes.tsx';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        setMessage('Código de Clientes descargado');
                        setTimeout(() => setMessage(''), 3000);
                      } else {
                        setMessage('Error al descargar el código');
                      }
                    } catch (error) {
                      console.error('Error downloading code:', error);
                      setMessage('Error al descargar el código');
                    } finally {
                      setIsDownloadingClientes(false);
                    }
                  }}
                  disabled={isDownloadingClientes}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-pink-600 to-rose-600 text-white rounded-lg hover:from-pink-700 hover:to-rose-700 transition-all font-medium shadow-lg disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingClientes ? 'Descargando...' : 'Clientes'}
                </button>
                
                <button
                  onClick={async () => {
                    setIsDownloadingFormatoImpresion(true);
                    try {
                      const res = await fetch('/api/source-code/formato-impresion');
                      if (res.ok) {
                        const code = await res.text();
                        const blob = new Blob([code], { type: 'text/typescript' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'FormatoImpresion.tsx';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        setMessage('Código de Formato de Impresión descargado');
                        setTimeout(() => setMessage(''), 3000);
                      } else {
                        setMessage('Error al descargar el código');
                      }
                    } catch (error) {
                      console.error('Error downloading code:', error);
                      setMessage('Error al descargar el código');
                    } finally {
                      setIsDownloadingFormatoImpresion(false);
                    }
                  }}
                  disabled={isDownloadingFormatoImpresion}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-red-600 to-orange-600 text-white rounded-lg hover:from-red-700 hover:to-orange-700 transition-all font-medium shadow-lg disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingFormatoImpresion ? 'Descargando...' : 'Formato Impresión'}
                </button>
                
                <button
                  onClick={async () => {
                    setIsDownloadingInventario(true);
                    try {
                      const response = await fetch('/api/source-code/inventario');
                      if (response.ok) {
                        const text = await response.text();
                        const blob = new Blob([text], { type: 'text/plain' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'Inventario.tsx';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                      }
                    } catch (error) {
                      console.error('Error downloading:', error);
                    } finally {
                      setIsDownloadingInventario(false);
                    }
                  }}
                  disabled={isDownloadingInventario}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-600 to-yellow-600 text-white rounded-lg hover:from-amber-700 hover:to-yellow-700 transition-all font-medium shadow-lg disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingInventario ? 'Descargando...' : 'Inventario'}
                </button>
                
                <button
                  onClick={async () => {
                    setIsDownloadingPinzaLineatura(true);
                    try {
                      const response = await fetch('/api/source-code/pinza-lineatura');
                      if (response.ok) {
                        const text = await response.text();
                        const blob = new Blob([text], { type: 'text/plain' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'PinzaLineatura.tsx';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                      }
                    } catch (error) {
                      console.error('Error downloading:', error);
                    } finally {
                      setIsDownloadingPinzaLineatura(false);
                    }
                  }}
                  disabled={isDownloadingPinzaLineatura}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-violet-600 to-purple-600 text-white rounded-lg hover:from-violet-700 hover:to-purple-700 transition-all font-medium shadow-lg disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingPinzaLineatura ? 'Descargando...' : 'Pinza/Lineatura'}
                </button>
              </div>
              
              <div className="mt-3 grid gap-2">
                <div className="bg-purple-50 border border-purple-200 rounded-lg p-2">
                  <p className="text-xs text-purple-800">
                    <strong>📄 Cuentas por Pagar:</strong> Proveedores, facturas, abonos, estadísticas de vencimiento
                  </p>
                </div>
                <div className="bg-green-50 border border-green-200 rounded-lg p-2">
                  <p className="text-xs text-green-800">
                    <strong>⏰ Jornada Laboral:</strong> Control de tiempo completo (3,540 líneas) - entrada/salida, descansos, horas extras, ausencias, liquidación
                  </p>
                </div>
                <div className="bg-orange-50 border border-orange-200 rounded-lg p-2">
                  <p className="text-xs text-orange-800">
                    <strong>📋 Cotizaciones:</strong> Sistema completo (1,438 líneas) - formulario y página principal con generación de PDF
                  </p>
                </div>
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-2">
                  <p className="text-xs text-blue-800">
                    <strong>🏠 Home:</strong> Panel principal (1,485 líneas) - órdenes, jornada activa, monitoreo de conexión
                  </p>
                </div>
                <div className="bg-teal-50 border border-teal-200 rounded-lg p-2">
                  <p className="text-xs text-teal-800">
                    <strong>📦 Catálogos:</strong> Pinza, Lineatura, Stock (1,225 líneas) - gestión de catálogos de productos
                  </p>
                </div>
                <div className="bg-rose-50 border border-rose-200 rounded-lg p-2">
                  <p className="text-xs text-rose-800">
                    <strong>💰 Retenciones:</strong> Contabilidad completa - clientes, estados de cuenta, historial, exportación
                  </p>
                </div>
                <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-2">
                  <p className="text-xs text-indigo-800">
                    <strong>🔐 Login:</strong> Autenticación - página de login y contexto de autenticación
                  </p>
                </div>
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-2">
                  <p className="text-xs text-yellow-800">
                    <strong>📊 Contabilidad:</strong> Módulo completo - clientes, estados de cuenta, historial, retenciones, exportación de datos
                  </p>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2">
                  <p className="text-xs text-emerald-800">
                    <strong>📝 Órdenes:</strong> Formulario de creación/edición de órdenes - productos, clientes, precios, impresión PDF
                  </p>
                </div>
                <div className="bg-cyan-50 border border-cyan-200 rounded-lg p-2">
                  <p className="text-xs text-cyan-800">
                    <strong>🕐 Botones Jornada:</strong> Código extraído de Home - reloj diurno/nocturno, botones entrada/salida/almuerzo, hexágono tiempo trabajado
                  </p>
                </div>
                <div className="bg-pink-50 border border-pink-200 rounded-lg p-2">
                  <p className="text-xs text-pink-800">
                    <strong>👥 Clientes:</strong> Gestión de clientes - CRUD, búsqueda, paginación, validación de datos
                  </p>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-lg p-2">
                  <p className="text-xs text-red-800">
                    <strong>🖨️ Formato Impresión:</strong> Generación de PDF Estado de Cuenta - jsPDF + autoTable, header con logo, tabla de ítems, totales con IVA/abono
                  </p>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-2">
                  <p className="text-xs text-amber-800">
                    <strong>📦 Inventario:</strong> Gestión de productos - CRUD, stock, precios, categorías
                  </p>
                </div>
                <div className="bg-violet-50 border border-violet-200 rounded-lg p-2">
                  <p className="text-xs text-violet-800">
                    <strong>🔧 Pinza/Lineatura:</strong> Catálogos de pinzas y lineaturas - crear, editar, eliminar, búsqueda
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-indigo-600" />
                Manual del Sistema
              </h3>
              
              <p className="text-sm text-gray-600 mb-4">
                Consulta la documentación completa del sistema Puntograf: módulos, funcionalidades, base de datos y más.
              </p>
              
              <button
                onClick={() => setShowManual(true)}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-lg hover:from-indigo-700 hover:to-purple-700 transition-all font-medium shadow-lg"
              >
                <BookOpen className="w-5 h-5" />
                Abrir Manual del Sistema
              </button>
            </div>

            <div className="pt-6 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Datos Bancarios para Cotizaciones</h3>
              <p className="text-sm text-gray-600 mb-4">
                Estos datos se mostrarán en las cotizaciones cuando selecciones el tipo de cuenta.
              </p>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Cuenta Empresarial
                  </label>
                  <textarea
                    value={bankInfoBusiness}
                    onChange={(e) => setBankInfoBusiness(e.target.value)}
                    rows={5}
                    placeholder="Ej: Banco: Bancolombia&#10;Tipo: Cuenta Corriente&#10;No. Cuenta: XXXX-XXXX-XXXX&#10;Titular: EMPRESA SAS&#10;NIT: 900.XXX.XXX-X"
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-mono"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Cuenta Personal
                  </label>
                  <textarea
                    value={bankInfoPersonal}
                    onChange={(e) => setBankInfoPersonal(e.target.value)}
                    rows={5}
                    placeholder="Ej: Banco: Bancolombia&#10;Tipo: Cuenta de Ahorros&#10;No. Cuenta: XXXX-XXXX-XXXX&#10;Titular: Nombre Completo&#10;C.C.: XXX.XXX.XXX"
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Ajuste de Posición - Texto Cliente</h3>
              
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Posición Vertical del Texto "Cliente" (mm)
                </label>
                <div className="flex items-center gap-4">
                  <input
                    type="range"
                    min="-5"
                    max="5"
                    step="0.5"
                    value={printClienteVerticalOffset}
                    onChange={(e) => setPrintClienteVerticalOffset(parseFloat(e.target.value))}
                    className="flex-1"
                  />
                  <span className="text-sm font-medium text-gray-700 w-16 text-right">
                    {printClienteVerticalOffset > 0 ? '+' : ''}{printClienteVerticalOffset} mm
                  </span>
                  <button
                    onClick={() => setPrintClienteVerticalOffset(0)}
                    className="px-3 py-1 text-xs bg-gray-200 hover:bg-gray-300 rounded"
                  >
                    Reset
                  </button>
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  Valores negativos suben el texto, valores positivos lo bajan. Ajusta al gusto y luego guarda la configuración.
                </p>
              </div>
            </div>

            <div className="pt-6 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Consecutivo de Órdenes</h3>
              
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Siguiente Número de Orden
                </label>
                <input
                  type="number"
                  min="1"
                  value={nextOrderNumber}
                  onChange={(e) => setNextOrderNumber(parseInt(e.target.value) || 1)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="mt-2 space-y-1">
                  <p className="text-sm text-gray-600">
                    La próxima orden creada será: <strong>OP-{String(nextOrderNumber).padStart(6, '0')}</strong>
                  </p>
                  {currentMaxOrderNumber > 0 && (
                    <p className="text-sm text-gray-600">
                      Último número usado: <strong>OP-{String(currentMaxOrderNumber).padStart(6, '0')}</strong>
                    </p>
                  )}
                  <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded p-2 mt-2">
                    <strong>⚠️ Importante:</strong> El número debe ser mayor a {currentMaxOrderNumber} para evitar duplicados.
                    Úsalo para reiniciar la numeración o ajustar el consecutivo.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-gray-200">
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="w-full flex items-center justify-center space-x-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-6 py-3 rounded-lg hover:from-blue-700 hover:to-blue-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium"
              >
                <Save className="w-5 h-5" />
                <span>{isSaving ? 'Guardando...' : 'Guardar Configuración'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
          <p className="text-sm text-blue-900">
            <strong>Nota:</strong> Esta configuración se mostrará automáticamente en todas las órdenes de pedido 
            y documentos de remisión que se generen en el sistema.
          </p>
        </div>
      </div>

      {/* User Modal */}
      {showUserModal && (
        <div className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 p-4 pt-8">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold">
                {editingUser ? 'Editar Usuario' : 'Crear Usuario'}
              </h3>
              <button
                onClick={() => setShowUserModal(false)}
                className="p-1 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-4 space-y-4">
              {userMessage && (
                <div className="p-3 bg-red-50 text-red-700 rounded-lg text-sm">
                  {userMessage}
                </div>
              )}
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Nombre Completo
                </label>
                <input
                  type="text"
                  value={userForm.name}
                  onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Ej: Juan Pérez"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  <Phone className="w-4 h-4 inline mr-1" />
                  Teléfono
                </label>
                <input
                  type="tel"
                  value={userForm.phone}
                  onChange={(e) => setUserForm({ ...userForm, phone: e.target.value.replace(/\D/g, '') })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="3001234567"
                  maxLength={15}
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Cédula
                </label>
                <input
                  type="text"
                  value={userForm.cedula}
                  onChange={(e) => setUserForm({ ...userForm, cedula: e.target.value.replace(/\D/g, '') })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="1234567890"
                  maxLength={15}
                />
                <p className="text-xs text-gray-500 mt-1">Ingresa teléfono o cédula (o ambos)</p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  <Lock className="w-4 h-4 inline mr-1" />
                  PIN (4 dígitos)
                  {editingUser && <span className="text-gray-400 font-normal"> - dejar vacío para no cambiar</span>}
                </label>
                <div className="relative">
                  <input
                    type={showPinInModal ? "text" : "password"}
                    value={userForm.pin}
                    onChange={(e) => setUserForm({ ...userForm, pin: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                    className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 tracking-widest text-center"
                    placeholder={editingUser ? '••••' : '1234'}
                    maxLength={4}
                    inputMode="numeric"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPinInModal(!showPinInModal)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-700 transition-colors"
                    title={showPinInModal ? 'Ocultar PIN' : 'Mostrar PIN'}
                  >
                    {showPinInModal ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="is_admin"
                  checked={userForm.is_admin}
                  onChange={(e) => setUserForm({ ...userForm, is_admin: e.target.checked })}
                  className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                />
                <label htmlFor="is_admin" className="text-sm text-gray-700 flex items-center gap-1">
                  <Shield className="w-4 h-4 text-purple-600" />
                  Es Administrador (acceso a Configuración)
                </label>
              </div>
            </div>
            
            <div className="flex justify-end gap-2 p-4 border-t bg-gray-50 rounded-b-xl">
              <button
                onClick={() => setShowUserModal(false)}
                className="px-4 py-2 text-gray-700 hover:bg-gray-200 rounded-lg"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveUser}
                disabled={isSavingUser}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
              >
                {isSavingUser ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Guardando...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    {editingUser ? 'Guardar Cambios' : 'Crear Usuario'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Modal */}
      {showManual && (
        <div className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 p-4 pt-8">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between p-4 border-b bg-gradient-to-r from-indigo-600 to-purple-600 rounded-t-xl">
              <h3 className="text-xl font-bold text-white flex items-center gap-2">
                <BookOpen className="w-6 h-6" />
                Manual del Sistema Puntograf
              </h3>
              <button
                onClick={() => setShowManual(false)}
                className="p-2 hover:bg-white/20 rounded-lg text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6">
              {/* Sección 1: Descripción General */}
              <div className="mb-4 border border-gray-200 rounded-lg overflow-hidden">
                <button
                  onClick={() => {
                    const newSet = new Set(expandedSections);
                    newSet.has('general') ? newSet.delete('general') : newSet.add('general');
                    setExpandedSections(newSet);
                  }}
                  className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  <span className="font-semibold text-gray-900">1. Descripción General</span>
                  {expandedSections.has('general') ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </button>
                {expandedSections.has('general') && (
                  <div className="p-4 text-sm text-gray-700 space-y-2">
                    <p>Puntograf es un sistema integral para la gestión de órdenes de pedido, control de jornada laboral, contabilidad, cotizaciones y administración de clientes.</p>
                    <p>Está diseñado para empresas del sector gráfico y de impresión.</p>
                  </div>
                )}
              </div>

              {/* Sección 2: Módulos */}
              <div className="mb-4 border border-gray-200 rounded-lg overflow-hidden">
                <button
                  onClick={() => {
                    const newSet = new Set(expandedSections);
                    newSet.has('modulos') ? newSet.delete('modulos') : newSet.add('modulos');
                    setExpandedSections(newSet);
                  }}
                  className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  <span className="font-semibold text-gray-900">2. Módulos del Sistema</span>
                  {expandedSections.has('modulos') ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </button>
                {expandedSections.has('modulos') && (
                  <div className="p-4">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-100">
                        <tr>
                          <th className="p-2 text-left">Módulo</th>
                          <th className="p-2 text-left">Descripción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        <tr><td className="p-2 font-medium">Home (Órdenes)</td><td className="p-2">Lista de órdenes y control de jornada</td></tr>
                        <tr><td className="p-2 font-medium">Nueva Orden</td><td className="p-2">Crear/editar órdenes de pedido</td></tr>
                        <tr><td className="p-2 font-medium">Jornada Laboral</td><td className="p-2">Control de tiempo de empleados</td></tr>
                        <tr><td className="p-2 font-medium">Contabilidad</td><td className="p-2">Gestión financiera y proveedores</td></tr>
                        <tr><td className="p-2 font-medium">Cotizaciones</td><td className="p-2">Crear y gestionar cotizaciones</td></tr>
                        <tr><td className="p-2 font-medium">Catálogos</td><td className="p-2">Administrar productos, pinzas, lineaturas</td></tr>
                        <tr><td className="p-2 font-medium">Clientes</td><td className="p-2">Base de datos de clientes</td></tr>
                        <tr><td className="p-2 font-medium">Configuración</td><td className="p-2">Ajustes del sistema</td></tr>
                        <tr><td className="p-2 font-medium">Nómina</td><td className="p-2">Gestión de nómina</td></tr>
                        <tr><td className="p-2 font-medium">Operario CTP</td><td className="p-2">Interfaz para operarios</td></tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Sección 3: Órdenes */}
              <div className="mb-4 border border-gray-200 rounded-lg overflow-hidden">
                <button
                  onClick={() => {
                    const newSet = new Set(expandedSections);
                    newSet.has('ordenes') ? newSet.delete('ordenes') : newSet.add('ordenes');
                    setExpandedSections(newSet);
                  }}
                  className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  <span className="font-semibold text-gray-900">3. Módulo de Órdenes</span>
                  {expandedSections.has('ordenes') ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </button>
                {expandedSections.has('ordenes') && (
                  <div className="p-4 text-sm text-gray-700 space-y-4">
                    <div>
                      <h4 className="font-semibold mb-2">Vista Principal</h4>
                      <ul className="list-disc list-inside space-y-1">
                        <li><strong>Recientes:</strong> Últimas 5 órdenes</li>
                        <li><strong>Esta Semana:</strong> Órdenes de lunes a domingo actual</li>
                        <li>Búsqueda por cliente, vendedor o número de orden</li>
                        <li>Filtros desplegables por cliente y vendedor</li>
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Control de Jornada</h4>
                      <ul className="list-disc list-inside space-y-1">
                        <li><strong>Iniciar Jornada:</strong> Registra entrada</li>
                        <li><strong>Almuerzo:</strong> Inicia pausa de almuerzo</li>
                        <li><strong>Fin descanso:</strong> Termina pausa</li>
                        <li><strong>Finalizar Jornada:</strong> Registra salida y cierra sesión</li>
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Impresión Múltiple</h4>
                      <ol className="list-decimal list-inside space-y-1">
                        <li>Seleccionar órdenes con checkbox</li>
                        <li>Click en "Imprimir PDF"</li>
                        <li>Se genera PDF con todas las órdenes seleccionadas</li>
                      </ol>
                    </div>
                  </div>
                )}
              </div>

              {/* Sección 4: Nueva Orden */}
              <div className="mb-4 border border-gray-200 rounded-lg overflow-hidden">
                <button
                  onClick={() => {
                    const newSet = new Set(expandedSections);
                    newSet.has('nuevaOrden') ? newSet.delete('nuevaOrden') : newSet.add('nuevaOrden');
                    setExpandedSections(newSet);
                  }}
                  className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  <span className="font-semibold text-gray-900">4. Crear/Editar Orden</span>
                  {expandedSections.has('nuevaOrden') ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </button>
                {expandedSections.has('nuevaOrden') && (
                  <div className="p-4 text-sm text-gray-700 space-y-4">
                    <div>
                      <h4 className="font-semibold mb-2">Estructura del Formulario</h4>
                      <ul className="list-disc list-inside space-y-1">
                        <li><strong>Encabezado:</strong> Número de orden, fecha, hora, vendedor</li>
                        <li><strong>Cliente:</strong> Búsqueda o crear nuevo (Nombre, NIT, Teléfono, Dirección, Ciudad, Email)</li>
                        <li><strong>Ítems:</strong> Cantidad, Descripción, Referencia, Pinza, Lineatura, Colores, Precio</li>
                        <li><strong>Totales:</strong> Subtotal, IVA, Total</li>
                        <li><strong>Observaciones:</strong> Campo de texto libre</li>
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Colores disponibles</h4>
                      <p>DQ, C (Cian), M (Magenta), Y (Amarillo), K (Negro), Escala grises, Pantone</p>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Funcionalidades</h4>
                      <ul className="list-disc list-inside space-y-1">
                        <li>Multi-pestañas: Abrir varias órdenes simultáneamente</li>
                        <li>Autoguardado de órdenes</li>
                        <li>Configuración de impresión por usuario</li>
                        <li>Gestión de inventario (muestra stock disponible)</li>
                      </ul>
                    </div>
                  </div>
                )}
              </div>

              {/* Sección 5: Jornada Laboral */}
              <div className="mb-4 border border-gray-200 rounded-lg overflow-hidden">
                <button
                  onClick={() => {
                    const newSet = new Set(expandedSections);
                    newSet.has('jornada') ? newSet.delete('jornada') : newSet.add('jornada');
                    setExpandedSections(newSet);
                  }}
                  className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  <span className="font-semibold text-gray-900">5. Jornada Laboral</span>
                  {expandedSections.has('jornada') ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </button>
                {expandedSections.has('jornada') && (
                  <div className="p-4 text-sm text-gray-700 space-y-4">
                    <div>
                      <h4 className="font-semibold mb-2">Columnas de la tabla</h4>
                      <p>Fecha, Día, Entrada, Sal. Almuerzo, Reg. Almuerzo, Salida, H Extra Diurna, H Extra Nocturna, Total, Extra, H. Dominical, Novedad</p>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Tipos de Novedad</h4>
                      <ul className="list-disc list-inside space-y-1">
                        <li><strong>Normal:</strong> Día de trabajo regular</li>
                        <li><strong>Festivo:</strong> Día festivo (auto +8 horas)</li>
                        <li><strong>Ausencia remunerada:</strong> Ausencia con pago (+8h L-V, +4h Sáb)</li>
                        <li><strong>Ausencia no remunerada:</strong> Descuenta horas (-8h L-V, -4h Sáb)</li>
                        <li><strong>Incapacidad:</strong> Incapacidad médica</li>
                        <li><strong>Permiso:</strong> Permiso autorizado</li>
                        <li><strong>Vacaciones:</strong> Período de vacaciones</li>
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Horas Dominicales/Festivas</h4>
                      <p>Las horas trabajadas en domingos o festivos tienen recargo del 75% y se muestran en columna H. Dominical</p>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Edición Manual</h4>
                      <p>Clic en el ícono de lápiz para abrir modal de edición donde puede modificar entrada, salida, almuerzo, novedad y observaciones.</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Sección 6: Base de Datos */}
              <div className="mb-4 border border-gray-200 rounded-lg overflow-hidden">
                <button
                  onClick={() => {
                    const newSet = new Set(expandedSections);
                    newSet.has('database') ? newSet.delete('database') : newSet.add('database');
                    setExpandedSections(newSet);
                  }}
                  className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  <span className="font-semibold text-gray-900">6. Base de Datos</span>
                  {expandedSections.has('database') ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </button>
                {expandedSections.has('database') && (
                  <div className="p-4 text-sm text-gray-700 space-y-4">
                    <div>
                      <h4 className="font-semibold mb-2">Tablas principales</h4>
                      <ul className="list-disc list-inside space-y-1">
                        <li><strong>orders:</strong> Órdenes de pedido</li>
                        <li><strong>order_items:</strong> Ítems de cada orden</li>
                        <li><strong>clients:</strong> Clientes (nombre, NIT, teléfono, dirección, ciudad, email)</li>
                        <li><strong>products:</strong> Productos con precios e inventario</li>
                        <li><strong>users:</strong> Usuarios/vendedores</li>
                        <li><strong>time_entries:</strong> Registros de jornada laboral</li>
                        <li><strong>time_breaks:</strong> Pausas de almuerzo</li>
                        <li><strong>absences:</strong> Ausencias y novedades</li>
                        <li><strong>holidays:</strong> Días festivos de Colombia</li>
                        <li><strong>quotations:</strong> Cotizaciones</li>
                        <li><strong>proveedores:</strong> Proveedores</li>
                        <li><strong>cuentas_por_pagar:</strong> Cuentas por pagar</li>
                        <li><strong>company_settings:</strong> Configuración de empresa</li>
                      </ul>
                    </div>
                  </div>
                )}
              </div>

              {/* Sección 7: Flujo de Trabajo */}
              <div className="mb-4 border border-gray-200 rounded-lg overflow-hidden">
                <button
                  onClick={() => {
                    const newSet = new Set(expandedSections);
                    newSet.has('flujo') ? newSet.delete('flujo') : newSet.add('flujo');
                    setExpandedSections(newSet);
                  }}
                  className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  <span className="font-semibold text-gray-900">7. Flujo de Trabajo Típico</span>
                  {expandedSections.has('flujo') ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </button>
                {expandedSections.has('flujo') && (
                  <div className="p-4 text-sm text-gray-700 space-y-4">
                    <div>
                      <h4 className="font-semibold mb-2">Inicio de Jornada</h4>
                      <ol className="list-decimal list-inside space-y-1">
                        <li>Empleado inicia sesión con teléfono/cédula y PIN</li>
                        <li>Sistema crea automáticamente registro de entrada</li>
                        <li>Botón "Iniciar Jornada" si no se creó automáticamente</li>
                      </ol>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Crear Orden</h4>
                      <ol className="list-decimal list-inside space-y-1">
                        <li>Click en "Nueva Orden"</li>
                        <li>Seleccionar cliente o crear nuevo</li>
                        <li>Agregar ítems con descripción, cantidad, precios</li>
                        <li>Seleccionar pinza, lineatura y colores</li>
                        <li>Agregar observaciones</li>
                        <li>Guardar o imprimir</li>
                      </ol>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Almuerzo</h4>
                      <ol className="list-decimal list-inside space-y-1">
                        <li>Click en "Almuerzo" - inicia pausa</li>
                        <li>Click en "Fin descanso" - termina pausa</li>
                        <li>El tiempo de almuerzo se descuenta del total trabajado</li>
                      </ol>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Fin de Jornada</h4>
                      <ol className="list-decimal list-inside space-y-1">
                        <li>Click en "Finalizar Jornada"</li>
                        <li>Sistema registra hora de salida</li>
                        <li>Cierra sesión automáticamente</li>
                      </ol>
                    </div>
                  </div>
                )}
              </div>

              {/* Sección 8: Troubleshooting */}
              <div className="mb-4 border border-gray-200 rounded-lg overflow-hidden">
                <button
                  onClick={() => {
                    const newSet = new Set(expandedSections);
                    newSet.has('troubleshooting') ? newSet.delete('troubleshooting') : newSet.add('troubleshooting');
                    setExpandedSections(newSet);
                  }}
                  className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  <span className="font-semibold text-gray-900">8. Solución de Problemas</span>
                  {expandedSections.has('troubleshooting') ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </button>
                {expandedSections.has('troubleshooting') && (
                  <div className="p-4 text-sm text-gray-700 space-y-4">
                    <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                      <h4 className="font-semibold text-red-800 mb-2">La orden no se guarda</h4>
                      <ul className="list-disc list-inside text-red-700 space-y-1">
                        <li>Verificar conexión a internet</li>
                        <li>Revisar que todos los campos obligatorios estén llenos</li>
                        <li>Ver consola del navegador por errores (F12)</li>
                      </ul>
                    </div>
                    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                      <h4 className="font-semibold text-yellow-800 mb-2">El PDF no se genera correctamente</h4>
                      <ul className="list-disc list-inside text-yellow-700 space-y-1">
                        <li>Verificar configuración de impresión en Settings</li>
                        <li>Ajustar escalas si el contenido se corta</li>
                        <li>Probar con diferentes navegadores</li>
                      </ul>
                    </div>
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                      <h4 className="font-semibold text-blue-800 mb-2">La jornada no se registra</h4>
                      <ul className="list-disc list-inside text-blue-700 space-y-1">
                        <li>Verificar que el usuario esté logueado</li>
                        <li>Revisar que no haya jornada ya activa</li>
                        <li>Contactar administrador si persiste</li>
                      </ul>
                    </div>
                    <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
                      <h4 className="font-semibold text-orange-800 mb-2">Las órdenes cargan lento</h4>
                      <ul className="list-disc list-inside text-orange-700 space-y-1">
                        <li>Usar pestaña "Recientes" para cargar menos datos</li>
                        <li>Configurar límite en Contabilidad → Settings</li>
                        <li>Verificar conexión a internet</li>
                        <li>Usar botón "Limpiar Caché del Navegador"</li>
                      </ul>
                    </div>
                  </div>
                )}
              </div>

              {/* Sección 9: Configuración */}
              <div className="mb-4 border border-gray-200 rounded-lg overflow-hidden">
                <button
                  onClick={() => {
                    const newSet = new Set(expandedSections);
                    newSet.has('config') ? newSet.delete('config') : newSet.add('config');
                    setExpandedSections(newSet);
                  }}
                  className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  <span className="font-semibold text-gray-900">9. Configuración del Sistema</span>
                  {expandedSections.has('config') ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </button>
                {expandedSections.has('config') && (
                  <div className="p-4 text-sm text-gray-700 space-y-4">
                    <div>
                      <h4 className="font-semibold mb-2">Datos de Empresa</h4>
                      <p>Nombre, NIT, Teléfono, WhatsApp, Dirección, Ciudad, Email, Logo</p>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Gestión de Usuarios</h4>
                      <p>Crear, editar, activar/desactivar usuarios. Cada usuario tiene nombre, teléfono, cédula, PIN y rol (admin o vendedor).</p>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Operario CTP</h4>
                      <p>Usuario especial con acceso limitado a Inicio, Productos y Jornada Laboral.</p>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Tarifas por Hora (en Nómina)</h4>
                      <ul className="list-disc list-inside space-y-1">
                        <li>Hora diurna: $7,959</li>
                        <li>Hora nocturna: $10,745</li>
                        <li>Hora extra diurna: $9,948</li>
                        <li>Hora extra nocturna: $13,928</li>
                        <li>Hora festiva/dominical: $14,925 (recargo 75%)</li>
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Horarios Programados (en Nómina)</h4>
                      <ul className="list-disc list-inside space-y-1">
                        <li>Lunes a Viernes: 8 horas</li>
                        <li>Sábado: 4 horas</li>
                        <li>Domingo: 0 horas</li>
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            </div>
            
            <div className="p-4 border-t bg-gray-50 rounded-b-xl flex justify-between items-center">
              <p className="text-xs text-gray-500">Sistema Puntograf v1.0</p>
              <button
                onClick={() => setShowManual(false)}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
              >
                Cerrar Manual
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
