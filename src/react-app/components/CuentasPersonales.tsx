import { useState, useEffect } from 'react';
import { ArrowLeft, Plus, Edit2, Trash2, Save, X, Calendar, AlertCircle, FileText } from 'lucide-react';
import DateDropdownSelector from './DateDropdownSelector';

interface CuentaPersonal {
  id: number;
  categoria: string;
  nombre: string;
  valor_total: number;
  tipo_pago: string;
  numero_cuotas: number | null;
  cuota_actual: number | null;
  valor_cuota: number | null;
  estado: string;
  fecha_vencimiento: string | null;
  fecha_pago: string | null;
  es_recurrente: boolean;
  frecuencia_dias: number | null;
  proxima_fecha: string | null;
  observaciones: string | null;
  dia_pago_recurrente: number | null;
  created_at: string;
  updated_at: string;
}

interface CuentasPersonalesProps {
  onBack: () => void;
}

const categorias = ['Tarjeta', 'Arriendo', 'Crédito', 'Servicios', 'Otros'];
const tiposPago = ['Repetitivo', 'Un solo pago', 'A cuotas'];
const estados = ['Pendiente', 'Por Vencer', 'Pagado'];

export default function CuentasPersonales({ onBack }: CuentasPersonalesProps) {
  const [cuentas, setCuentas] = useState<CuentaPersonal[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingCuenta, setEditingCuenta] = useState<CuentaPersonal | null>(null);
  
  // Form state
  const [formData, setFormData] = useState({
    categoria: 'Tarjeta',
    nombre: '',
    valor_total: '',
    tipo_pago: 'Un solo pago',
    numero_cuotas: '',
    estado: 'Pendiente',
    fecha_vencimiento: '',
    fecha_pago: '',
    es_recurrente: false,
    frecuencia_dias: '',
    observaciones: '',
    dia_pago_recurrente: ''
  });

  useEffect(() => {
    loadCuentas();
  }, []);

  const loadCuentas = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/cuentas-personales');
      if (response.ok) {
        const data = await response.json();
        setCuentas(data);
      }
    } catch (error) {
      console.error('Error loading cuentas personales:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const payload = {
      categoria: formData.categoria,
      nombre: formData.nombre,
      valor_total: parseFloat(formData.valor_total),
      tipo_pago: formData.tipo_pago,
      numero_cuotas: formData.tipo_pago === 'A cuotas' ? parseInt(formData.numero_cuotas) : null,
      estado: formData.estado,
      fecha_vencimiento: formData.tipo_pago !== 'Repetitivo' ? (formData.fecha_vencimiento || null) : null,
      fecha_pago: formData.estado === 'Pagado' ? (formData.fecha_pago || new Date().toISOString().split('T')[0]) : null,
      es_recurrente: formData.tipo_pago === 'Repetitivo',
      frecuencia_dias: formData.tipo_pago === 'Repetitivo' ? 30 : null,
      dia_pago_recurrente: formData.tipo_pago === 'Repetitivo' && formData.dia_pago_recurrente ? parseInt(formData.dia_pago_recurrente) : null,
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
        await loadCuentas();
        setShowForm(false);
        setEditingCuenta(null);
        resetForm();
      }
    } catch (error) {
      console.error('Error saving cuenta:', error);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Está seguro de eliminar esta cuenta?')) return;
    
    try {
      const response = await fetch(`/api/cuentas-personales/${id}`, { method: 'DELETE' });
      if (response.ok) {
        await loadCuentas();
      }
    } catch (error) {
      console.error('Error deleting cuenta:', error);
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
      fecha_vencimiento: '',
      fecha_pago: '',
      es_recurrente: false,
      frecuencia_dias: '',
      observaciones: '',
      dia_pago_recurrente: ''
    });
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
      fecha_vencimiento: cuenta.fecha_vencimiento || '',
      fecha_pago: cuenta.fecha_pago || '',
      es_recurrente: cuenta.es_recurrente,
      frecuencia_dias: cuenta.frecuencia_dias?.toString() || '',
      observaciones: cuenta.observaciones || '',
      dia_pago_recurrente: cuenta.dia_pago_recurrente?.toString() || ''
    });
    setShowForm(true);
  };

  const getEstadoBadge = (estado: string) => {
    switch (estado) {
      case 'Pagado':
        return 'bg-green-100 text-green-800 border border-green-300';
      case 'Por Vencer':
        return 'bg-yellow-100 text-yellow-800 border border-yellow-300';
      case 'Pendiente':
        return 'bg-red-100 text-red-800 border border-red-300';
      default:
        return 'bg-gray-100 text-gray-800 border border-gray-300';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 rounded-xl shadow-lg p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <button
              onClick={onBack}
              className="p-2 bg-white/20 hover:bg-white/30 rounded-lg transition-all backdrop-blur-sm"
            >
              <ArrowLeft className="w-5 h-5 text-white" />
            </button>
            <div>
              <h2 className="text-2xl font-bold text-white">Cuentas Personales</h2>
              <p className="text-sm text-white/80">Gestiona tus pagos y compromisos financieros</p>
            </div>
          </div>
          <button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center space-x-2 px-6 py-3 bg-white text-indigo-600 rounded-lg hover:shadow-lg transition-all transform hover:scale-105 font-semibold"
          >
            {showForm ? (
              <>
                <X className="w-5 h-5" />
                <span>Cancelar</span>
              </>
            ) : (
              <>
                <Plus className="w-5 h-5" />
                <span>Nueva Cuenta</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Form (when visible) */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-lg p-6">
          <h3 className="text-xl font-bold text-gray-900 mb-6 pb-4 border-b-2 border-indigo-100">
            {editingCuenta ? 'Editar Cuenta' : 'Nueva Cuenta'}
          </h3>
          
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Column 1 */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Categoría</label>
                <select
                  value={formData.categoria}
                  onChange={(e) => setFormData({ ...formData, categoria: e.target.value })}
                  className="w-full px-4 py-2.5 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 shadow-sm hover:border-indigo-400 transition-all bg-white cursor-pointer"
                >
                  {categorias.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Nombre de la Cuenta</label>
                <input
                  type="text"
                  value={formData.nombre}
                  onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                  placeholder="Ej: Visa Gold, Arriendo Apartamento, etc."
                  className="w-full px-4 py-2.5 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 shadow-sm hover:border-indigo-400 transition-all"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Valor Total</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.valor_total}
                  onChange={(e) => setFormData({ ...formData, valor_total: e.target.value })}
                  placeholder="0.00"
                  className="w-full px-4 py-2.5 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 shadow-sm hover:border-indigo-400 transition-all"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Tipo de Pago</label>
                <select
                  value={formData.tipo_pago}
                  onChange={(e) => setFormData({ ...formData, tipo_pago: e.target.value })}
                  className="w-full px-4 py-2.5 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 shadow-sm hover:border-indigo-400 transition-all bg-white cursor-pointer"
                >
                  {tiposPago.map(tipo => (
                    <option key={tipo} value={tipo}>{tipo}</option>
                  ))}
                </select>
              </div>

              {formData.tipo_pago === 'A cuotas' && (
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Número de Cuotas</label>
                  <input
                    type="number"
                    value={formData.numero_cuotas}
                    onChange={(e) => setFormData({ ...formData, numero_cuotas: e.target.value })}
                    placeholder="Ej: 12, 24, 36"
                    className="w-full px-4 py-2.5 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 shadow-sm hover:border-indigo-400 transition-all"
                    required
                  />
                </div>
              )}

              {formData.tipo_pago === 'Repetitivo' && (
                <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-4 rounded-lg border-2 border-blue-300">
                  <label className="block text-sm font-bold text-blue-800 mb-2">
                    <Calendar className="inline w-4 h-4 mr-1" />
                    Día del Mes para el Pago
                  </label>
                  <select
                    value={formData.dia_pago_recurrente}
                    onChange={(e) => setFormData({ ...formData, dia_pago_recurrente: e.target.value })}
                    className="w-full px-4 py-2.5 border-2 border-blue-400 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-sm bg-white cursor-pointer font-semibold text-blue-900"
                    required
                  >
                    <option value="">Seleccione el día</option>
                    {Array.from({ length: 31 }, (_, i) => i + 1).map(day => (
                      <option key={day} value={day}>
                        Día {day}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-blue-600 mt-2">
                    El pago se realizará cada mes en el día seleccionado
                  </p>
                </div>
              )}
            </div>

            {/* Column 2 */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Estado</label>
                <select
                  value={formData.estado}
                  onChange={(e) => setFormData({ ...formData, estado: e.target.value })}
                  className="w-full px-4 py-2.5 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 shadow-sm hover:border-indigo-400 transition-all bg-white cursor-pointer"
                >
                  {estados.map(estado => (
                    <option key={estado} value={estado}>{estado}</option>
                  ))}
                </select>
              </div>

              <div>
                <DateDropdownSelector
                  value={formData.fecha_vencimiento}
                  onChange={(value) => setFormData({ ...formData, fecha_vencimiento: value })}
                  label="Fecha de Vencimiento"
                />
              </div>

              {formData.estado === 'Pagado' && (
                <div>
                  <DateDropdownSelector
                    value={formData.fecha_pago}
                    onChange={(value) => setFormData({ ...formData, fecha_pago: value })}
                    label="Fecha de Pago"
                  />
                </div>
              )}



              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Observaciones</label>
                <textarea
                  value={formData.observaciones}
                  onChange={(e) => setFormData({ ...formData, observaciones: e.target.value })}
                  rows={3}
                  placeholder="Notas adicionales..."
                  className="w-full px-4 py-2.5 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 shadow-sm hover:border-indigo-400 transition-all resize-none"
                />
              </div>
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex justify-end space-x-3 mt-6 pt-6 border-t-2 border-gray-100">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingCuenta(null);
                resetForm();
              }}
              className="flex items-center space-x-2 px-6 py-2.5 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors font-semibold"
            >
              <X className="w-4 h-4" />
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              className="flex items-center space-x-2 px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-lg hover:shadow-lg transition-all font-semibold transform hover:scale-105"
            >
              <Save className="w-4 h-4" />
              <span>{editingCuenta ? 'Actualizar' : 'Guardar'}</span>
            </button>
          </div>
        </form>
      )}

      {/* List of accounts */}
      <div className="bg-white rounded-xl shadow-lg overflow-hidden">
        {loading ? (
          <div className="flex justify-center items-center py-16">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
          </div>
        ) : cuentas.length === 0 ? (
          <div className="p-12 text-center">
            <Calendar className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 text-lg mb-2">No hay cuentas personales registradas</p>
            <p className="text-sm text-gray-400">Haz clic en "Nueva Cuenta" para comenzar</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gradient-to-r from-gray-50 to-gray-100 border-b-2 border-gray-200">
                  <th className="px-6 py-4 text-left text-sm font-bold text-gray-700">Categoría</th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-gray-700">Nombre</th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-gray-700">Valor</th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-gray-700">Tipo</th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-gray-700">Estado</th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-gray-700">Vencimiento</th>
                  <th className="px-6 py-4 text-center text-sm font-bold text-gray-700">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {cuentas.map(cuenta => (
                  <tr key={cuenta.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <span className="inline-flex px-3 py-1 rounded-full text-sm font-semibold bg-indigo-100 text-indigo-800">
                        {cuenta.categoria}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-gray-900">{cuenta.nombre}</div>
                      {cuenta.observaciones && (
                        <div className="text-xs text-gray-500 mt-1 truncate max-w-xs">{cuenta.observaciones}</div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-bold text-gray-900">${cuenta.valor_total.toLocaleString()}</div>
                      {cuenta.tipo_pago === 'A cuotas' && cuenta.numero_cuotas && (
                        <div className="text-xs text-gray-500">
                          {cuenta.cuota_actual || 1}/{cuenta.numero_cuotas} cuotas
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm font-medium text-gray-700">{cuenta.tipo_pago}</span>
                      {cuenta.tipo_pago === 'Repetitivo' && cuenta.dia_pago_recurrente && (
                        <div className="text-xs text-blue-600 mt-1 font-semibold">
                          📅 Día {cuenta.dia_pago_recurrente} de cada mes
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex px-3 py-1 rounded-full text-xs font-bold ${getEstadoBadge(cuenta.estado)}`}>
                        {cuenta.estado}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {cuenta.fecha_vencimiento ? (
                        <div className="text-sm font-medium text-gray-700">
                          {new Date(cuenta.fecha_vencimiento).toLocaleDateString('es-CO', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric'
                          })}
                        </div>
                      ) : (
                        <span className="text-sm text-gray-400">-</span>
                      )}
                      {cuenta.fecha_pago && (
                        <div className="text-xs text-green-600 mt-1">
                          Pagado: {new Date(cuenta.fecha_pago).toLocaleDateString('es-CO', { month: 'short', day: 'numeric' })}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-center space-x-2">
                        <button
                          onClick={() => handleEdit(cuenta)}
                          className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                          title="Editar"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(cuenta.id)}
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
        )}
      </div>

      {/* Summary - Por Vencer */}
      {cuentas.length > 0 && (
        <div className="bg-blue-600 rounded-2xl p-8 text-white shadow-2xl border border-blue-400/20 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-6">
            <div>
              <div className="text-lg font-bold opacity-90 mb-2 flex items-center gap-2">
                <AlertCircle className="w-6 h-6" />
                Cuentas Por Vencer
              </div>
              <div className="text-5xl font-black tracking-tight">
                ${cuentas.filter(c => c.estado === 'Por Vencer').reduce((sum, c) => sum + c.valor_total, 0).toLocaleString()}
              </div>
              <div className="text-sm opacity-80 mt-3">
                {cuentas.filter(c => c.estado === 'Por Vencer').length} cuenta(s) próximas a vencer
              </div>
            </div>
            <div className="bg-white/20 backdrop-blur-md rounded-xl p-6 border border-white/30">
              <AlertCircle className="w-16 h-16 opacity-80" />
            </div>
          </div>
          
          {/* List of accounts about to expire */}
          {cuentas.filter(c => c.estado === 'Por Vencer').length > 0 && (
            <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20">
              <div className="text-sm font-semibold mb-3 flex items-center gap-2">
                <FileText className="w-4 h-4" />
                Detalle de cuentas:
              </div>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {cuentas.filter(c => c.estado === 'Por Vencer').map(cuenta => (
                  <div key={cuenta.id} className="flex justify-between items-center bg-white/10 rounded-lg p-3 border border-white/10">
                    <div>
                      <div className="font-semibold text-sm">{cuenta.nombre}</div>
                      <div className="text-xs opacity-80">
                        {cuenta.categoria} • Vence: {cuenta.fecha_vencimiento ? new Date(cuenta.fecha_vencimiento).toLocaleDateString('es-CO') : 'Sin fecha'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-lg">${cuenta.valor_total.toLocaleString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
