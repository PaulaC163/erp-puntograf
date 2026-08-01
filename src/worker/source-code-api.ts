import { Hono } from "hono";

// Import source files as raw text using Vite's ?raw query
import jornadaLaboralCode from "../react-app/pages/JornadaLaboral.tsx?raw";
import cotizacionesCode from "../react-app/pages/Cotizaciones.tsx?raw";
import quotationFormCode from "../react-app/components/QuotationForm.tsx?raw";
import homeCode from "../react-app/pages/Home.tsx?raw";
import catalogosCode from "../react-app/pages/Catalogos.tsx?raw";
import catalogoCode from "../react-app/pages/Catalogo.tsx?raw";
import contabilidadCode from "../react-app/pages/Contabilidad.tsx?raw";
import loginCode from "../react-app/pages/Login.tsx?raw";
import authContextCode from "../react-app/contexts/AuthContext.tsx?raw";
import newOrderCode from "../react-app/pages/NewOrder.tsx?raw";
import clientesCode from "../react-app/pages/Clientes.tsx?raw";

const app = new Hono<{ Bindings: Env }>();

// Endpoint to serve the Jornada Laboral source code
app.get("/jornada-laboral", async () => {
  const header = `// =====================================================
// MÓDULO JORNADA LABORAL - PUNTOGRAF
// =====================================================
// Sistema completo de control de tiempo y asistencia
// Incluye: entrada/salida, descansos, horas extras, ausencias
// =====================================================

`;
  return new Response(header + jornadaLaboralCode, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="JornadaLaboral.tsx"'
    }
  });
});

// Endpoint to serve the Cotizaciones source code (both files combined)
app.get("/cotizaciones", async () => {
  const header = `// =====================================================
// MÓDULO COTIZACIONES - PUNTOGRAF
// =====================================================
// Sistema de cotizaciones con generación de PDF
// Incluye: formulario de cotización y página de listado
// =====================================================

// =====================================================
// ARCHIVO 1: Cotizaciones.tsx (Página principal)
// =====================================================

`;

  const separator = `

// =====================================================
// ARCHIVO 2: QuotationForm.tsx (Componente de formulario)
// =====================================================

`;

  return new Response(header + cotizacionesCode + separator + quotationFormCode, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="Cotizaciones.tsx"'
    }
  });
});

// Endpoint to serve the Cuentas por Pagar source code
app.get("/cuentas-por-pagar", async () => {
  const code = `// =====================================================
// MÓDULO CUENTAS POR PAGAR - PUNTOGRAF
// =====================================================
// Este módulo gestiona proveedores, facturas, abonos y vencimientos
// Extraído de Contabilidad.tsx para uso externo
// =====================================================

// INTERFACES
interface Proveedor {
  id: number;
  nombre: string;
  nit: string;
  telefono: string;
  email: string;
  direccion: string;
  observaciones: string;
  tipo: 'proveedor' | 'servicio';
  categoria: string;
  created_at: string;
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
  created_at: string;
}

// =====================================================
// API ENDPOINTS REQUERIDOS
// =====================================================

// GET /api/cuentas-por-pagar
// Query params: estado, proveedor_id, vencimiento, page, limit
// Returns: { cuentas: CuentaPorPagar[], total: number, totalPages: number, estadisticas: {...}, totalPendiente: number }

// POST /api/cuentas-por-pagar
// Body: { proveedor_id, fecha_registro, numero_factura, concepto, valor_total, monto_abonado, forma_pago, fecha_vencimiento, estado }
// Validates unique proveedor_id + numero_factura

// PUT /api/cuentas-por-pagar/:id
// Body: same as POST

// DELETE /api/cuentas-por-pagar/:id

// GET /api/proveedores
// Query params: page, limit, search
// Returns: { proveedores: Proveedor[], total: number, totalPages: number }

// POST /api/proveedores
// Body: { nombre, nit, telefono, email, direccion, observaciones, tipo, categoria }

// PUT /api/proveedores/:id

// DELETE /api/proveedores/:id

// =====================================================
// ESQUEMA DE BASE DE DATOS
// =====================================================

/*
CREATE TABLE proveedores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  nit TEXT,
  telefono TEXT,
  email TEXT,
  direccion TEXT,
  observaciones TEXT,
  tipo TEXT DEFAULT 'proveedor',
  categoria TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE cuentas_por_pagar (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proveedor_id INTEGER NOT NULL,
  fecha_registro DATE NOT NULL,
  numero_factura TEXT,
  concepto TEXT,
  valor_total REAL NOT NULL DEFAULT 0,
  monto_abonado REAL NOT NULL DEFAULT 0,
  forma_pago TEXT,
  fecha_vencimiento DATE,
  estado TEXT DEFAULT 'pendiente',
  fecha_pago DATE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_cuentas_proveedor ON cuentas_por_pagar(proveedor_id);
CREATE INDEX idx_cuentas_estado ON cuentas_por_pagar(estado);
CREATE INDEX idx_cuentas_vencimiento ON cuentas_por_pagar(fecha_vencimiento);
*/

// =====================================================
// FUNCIONALIDADES PRINCIPALES
// =====================================================

// 1. GESTIÓN DE PROVEEDORES
// - Crear/editar/eliminar proveedores
// - Tipos: proveedor o servicio
// - Categorías personalizables
// - Búsqueda por nombre/NIT

// 2. GESTIÓN DE FACTURAS
// - Registrar facturas con fecha, número, concepto, valor
// - Forma de pago (30, 60, 90 días, contado)
// - Fecha de vencimiento automática según forma de pago
// - Estado: pendiente/pagada

// 3. SISTEMA DE ABONOS
// - Registrar abonos parciales
// - Historial de abonos por factura
// - Cálculo automático de saldo pendiente

// 4. ESTADÍSTICAS DE VENCIMIENTO
// - Facturas vencidas (fecha pasada, estado pendiente)
// - Por vencer (próximos 7 días)
// - Pendientes (con tiempo)
// - Pagadas

// 5. FILTROS Y BÚSQUEDA
// - Por estado (todas, pendiente, pagada)
// - Por proveedor
// - Por vencimiento (vencidas, por_vencer, pendientes, pagadas)
// - Búsqueda de proveedor con dropdown

// 6. CÁLCULO DE DÍAS RESTANTES
// diasRestantes = fechaVencimiento - hoy
// Muestra: "X días" o "VENCIDA" con colores

// 7. TARJETA DE TOTAL
// Suma de (valor_total - monto_abonado) para facturas filtradas

// 8. EXPORTACIÓN
// Botón para exportar proveedores.csv y cuentas_por_pagar.csv

// =====================================================
// EJEMPLO DE COMPONENTE REACT
// =====================================================

/*
import { useState, useEffect } from 'react';
import { Plus, Download, Search, Edit2, Trash2, Check, X, Clock, FileText, CheckCircle, XCircle, DollarSign } from 'lucide-react';

function CuentasPorPagarView({ proveedores, cuentasPorPagar, onReload, formatCurrency, formatDate }) {
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    proveedor_id: '',
    fecha_registro: new Date().toISOString().split('T')[0],
    numero_factura: '',
    concepto: '',
    valor_total: '',
    monto_abonado: '0',
    forma_pago: '30',
    fecha_vencimiento: '',
    estado: 'pendiente'
  });

  // Calcular fecha vencimiento basado en forma de pago
  useEffect(() => {
    if (formData.fecha_registro && formData.forma_pago) {
      const fecha = new Date(formData.fecha_registro);
      const dias = parseInt(formData.forma_pago) || 0;
      fecha.setDate(fecha.getDate() + dias);
      setFormData(prev => ({ ...prev, fecha_vencimiento: fecha.toISOString().split('T')[0] }));
    }
  }, [formData.fecha_registro, formData.forma_pago]);

  const handleSave = async () => {
    // Validar campos requeridos
    if (!formData.proveedor_id || !formData.valor_total) {
      alert('Proveedor y valor son requeridos');
      return;
    }

    const res = await fetch('/api/cuentas-por-pagar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...formData,
        valor_total: parseFloat(formData.valor_total),
        monto_abonado: parseFloat(formData.monto_abonado) || 0
      })
    });

    if (res.ok) {
      setShowForm(false);
      onReload();
    }
  };

  const calcularDiasRestantes = (fechaVencimiento: string) => {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const venc = new Date(fechaVencimiento);
    venc.setHours(0, 0, 0, 0);
    const diff = Math.ceil((venc.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));
    return diff;
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-bold">Cuentas por Pagar</h3>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Registrar Factura
        </button>
      </div>

      {/* Estadísticas */}
      <div className="grid grid-cols-4 gap-3">
        <div className="bg-red-50 p-3 rounded-lg">
          <span className="text-xs text-red-700">VENCIDAS</span>
          <p className="text-2xl font-bold text-red-700">
            {cuentasPorPagar.filter(c => calcularDiasRestantes(c.fecha_vencimiento) < 0 && c.estado === 'pendiente').length}
          </p>
        </div>
      </div>

      {/* Tabla */}
      <table className="w-full">
        <thead>
          <tr>
            <th>Proveedor</th>
            <th>Factura</th>
            <th>Concepto</th>
            <th>Valor</th>
            <th>Abonado</th>
            <th>Saldo</th>
            <th>Vencimiento</th>
            <th>Días</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {cuentasPorPagar.map(cuenta => (
            <tr key={cuenta.id}>
              <td>{cuenta.proveedor_nombre}</td>
              <td>{cuenta.numero_factura}</td>
              <td>{cuenta.concepto}</td>
              <td>{formatCurrency(cuenta.valor_total)}</td>
              <td>{formatCurrency(cuenta.monto_abonado)}</td>
              <td>{formatCurrency(cuenta.valor_total - cuenta.monto_abonado)}</td>
              <td>{formatDate(cuenta.fecha_vencimiento)}</td>
              <td>
                {calcularDiasRestantes(cuenta.fecha_vencimiento) < 0 
                  ? <span className="text-red-600">VENCIDA</span>
                  : <span>{calcularDiasRestantes(cuenta.fecha_vencimiento)} días</span>
                }
              </td>
              <td>{cuenta.estado}</td>
              <td>
                <button onClick={() => handleAbono(cuenta)}>Abono</button>
                <button onClick={() => handleEdit(cuenta)}>Editar</button>
                <button onClick={() => handleDelete(cuenta.id)}>Eliminar</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
*/

// =====================================================
// PARA USAR ESTE CÓDIGO:
// =====================================================
// 1. Crea las tablas en tu base de datos (SQLite/D1)
// 2. Implementa los endpoints de API en tu backend
// 3. Crea el componente React basado en el ejemplo
// 4. Ajusta los estilos según tu diseño (Tailwind CSS)
// 5. Integra con tu sistema de autenticación

export default {};
`;

  return new Response(code, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="CuentasPorPagar.tsx"'
    }
  });
});

// Endpoint to serve the Home source code
app.get("/home", async () => {
  const header = `// =====================================================
// MÓDULO HOME - PUNTOGRAF
// =====================================================
// Panel principal de órdenes con monitoreo en tiempo real
// Incluye: listado de órdenes, conexión, jornada laboral activa
// =====================================================

`;
  return new Response(header + homeCode, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="Home.tsx"'
    }
  });
});

// Endpoint to serve the Catalogos source code (Pinza, Lineatura, Stock)
app.get("/catalogos", async () => {
  const header = `// =====================================================
// MÓDULO CATÁLOGOS - PUNTOGRAF
// =====================================================
// Gestión de catálogos: Pinzas, Lineaturas, Stock
// Incluye: CRUD de catálogos y página de detalle
// =====================================================

// =====================================================
// ARCHIVO 1: Catalogos.tsx (Página de listado)
// =====================================================

`;

  const separator = `

// =====================================================
// ARCHIVO 2: Catalogo.tsx (Página de detalle con productos)
// =====================================================

`;

  return new Response(header + catalogosCode + separator + catalogoCode, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="Catalogos.tsx"'
    }
  });
});

// Endpoint to serve the Retenciones source code
app.get("/retenciones", async () => {
  const header = `// =====================================================
// MÓDULO RETENCIONES - PUNTOGRAF
// =====================================================
// Sistema de retenciones integrado en Contabilidad
// Este es el código completo de Contabilidad.tsx
// Busca "showRetenciones" para encontrar la lógica de retenciones
// =====================================================

`;
  return new Response(header + contabilidadCode, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="Contabilidad.tsx"'
    }
  });
});

// Endpoint to serve the Login source code
app.get("/login", async () => {
  const header = `// =====================================================
// MÓDULO LOGIN - PUNTOGRAF
// =====================================================
// Sistema de autenticación con página de login y contexto
// Incluye: Login.tsx y AuthContext.tsx
// =====================================================

// =====================================================
// ARCHIVO 1: Login.tsx (Página de login)
// =====================================================

`;

  const separator = `

// =====================================================
// ARCHIVO 2: AuthContext.tsx (Contexto de autenticación)
// =====================================================

`;

  return new Response(header + loginCode + separator + authContextCode, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="Login.tsx"'
    }
  });
});

// Endpoint to serve the Contabilidad source code (complete)
app.get("/contabilidad", async () => {
  const header = `// =====================================================
// MÓDULO CONTABILIDAD COMPLETO - PUNTOGRAF
// =====================================================
// Sistema completo de contabilidad incluyendo:
// - Clientes, Estados de Cuenta, Historial
// - Retenciones, Exportación de datos
// - Cuentas por Pagar integrado
// =====================================================

`;
  return new Response(header + contabilidadCode, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="Contabilidad.tsx"'
    }
  });
});

// Endpoint to serve the Nueva Orden source code
app.get("/ordenes", async () => {
  const header = `// =====================================================
// MÓDULO NUEVA ORDEN - PUNTOGRAF
// =====================================================
// Formulario completo de creación y edición de órdenes
// Incluye: productos, clientes, precios, impresión PDF
// =====================================================

`;
  return new Response(header + newOrderCode, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="NewOrder.tsx"'
    }
  });
});

// Endpoint to serve the Botones Jornada (clock/shift buttons) code snippet
app.get("/botones-jornada", async () => {
  const code = `// =====================================================
// BOTONES DE JORNADA Y RELOJ DIURNO/NOCTURNO - PUNTOGRAF
// =====================================================
// Código extraído de Home.tsx
// Incluye: indicador sol/luna, reloj, botones entrada/salida/almuerzo
// =====================================================

// ----- IMPORTS NECESARIOS -----
import { Clock, Coffee, Loader2, Sun, Moon } from 'lucide-react';
import { useMemo, useState, useEffect } from 'react';

// ----- CONSTANTES -----
const NIGHT_START_HOUR = 18; // 6 PM - inicio jornada nocturna
const NIGHT_END_HOUR = 6;    // 6 AM - fin jornada nocturna

// ----- ESTADOS NECESARIOS -----
const [currentDateTime, setCurrentDateTime] = useState(new Date());
const [elapsedTime, setElapsedTime] = useState(0);
const [breakTime, setBreakTime] = useState(0);
const [isStartingJornada, setIsStartingJornada] = useState(false);
const [isClosingJornada, setIsClosingJornada] = useState(false);
const [isProcessingBreak, setIsProcessingBreak] = useState(false);
const [breakUsedInCurrentSession, setBreakUsedInCurrentSession] = useState(false);
const [jornadaStatus, setJornadaStatus] = useState<'IDLE' | 'OPEN' | 'ON_BREAK'>('IDLE');

// ----- CÁLCULO JORNADA DIURNA/NOCTURNA -----
const isDayShift = useMemo(() => {
  const hour = currentDateTime.getHours();
  return hour >= NIGHT_END_HOUR && hour < NIGHT_START_HOUR;
}, [currentDateTime]);

// ----- EFFECT PARA ACTUALIZAR RELOJ -----
useEffect(() => {
  const interval = setInterval(() => {
    setCurrentDateTime(new Date());
  }, 1000);
  return () => clearInterval(interval);
}, []);

// ----- FUNCIÓN FORMATO TIEMPO -----
const formatTime = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return \`\${h.toString().padStart(2, '0')}:\${m.toString().padStart(2, '0')}:\${s.toString().padStart(2, '0')}\`;
};

// =====================================================
// COMPONENTE: INDICADOR SOL/LUNA CON RELOJ
// =====================================================
{/* El cuadro que cambia colores según jornada diurna/nocturna */}
<div className={\`relative px-4 py-2.5 rounded-xl shadow-md border transition-all duration-500 \${
  isDayShift 
    ? 'bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 border-amber-200' 
    : 'bg-gradient-to-r from-indigo-900 via-blue-950 to-purple-900 border-indigo-500'
}\`}>
  <div className="flex items-center gap-4">
    {/* Icono Sol/Luna animado */}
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
    
    {/* Reloj con fecha */}
    <div className="flex flex-col items-center">
      <div className="flex items-baseline gap-1.5">
        <span className={\`text-xl font-bold tracking-tight transition-colors duration-500 \${
          isDayShift ? 'text-gray-900' : 'text-white'
        }\`}>
          {currentDateTime.toLocaleTimeString('es-CO', { 
            hour: '2-digit', 
            minute: '2-digit', 
            second: '2-digit',
            hour12: true 
          }).replace(/\\s[AP]\\.?\\s?M\\.?/i, '')}
        </span>
        <span className={\`text-xs font-semibold transition-colors duration-500 \${
          isDayShift ? 'text-amber-600' : 'text-blue-300'
        }\`}>
          {currentDateTime.getHours() >= 12 ? 'PM' : 'AM'}
        </span>
      </div>
      <span className={\`text-[10px] mt-0.5 font-medium uppercase tracking-wide transition-colors duration-500 \${
        isDayShift ? 'text-amber-600' : 'text-blue-200'
      }\`}>
        {currentDateTime.toLocaleDateString('es-CO', { 
          day: 'numeric', 
          month: 'short' 
        })}
      </span>
    </div>
    
    {/* Texto "Jornada Diurna/Nocturna" */}
    <div className="flex flex-col items-end leading-tight">
      <span className={\`text-[10px] font-semibold uppercase tracking-wide transition-colors duration-500 \${
        isDayShift ? 'text-amber-600' : 'text-blue-200'
      }\`}>
        Jornada
      </span>
      <span className={\`text-sm font-bold transition-colors duration-500 \${
        isDayShift ? 'text-amber-900' : 'text-white'
      }\`}>
        {isDayShift ? 'Diurna' : 'Nocturna'}
      </span>
    </div>
  </div>
</div>

// =====================================================
// BOTÓN: INICIAR JORNADA (verde)
// =====================================================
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

// =====================================================
// BOTÓN: SALIDA ALMUERZO (naranja)
// =====================================================
{jornadaStatus === 'OPEN' && (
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
        🧃 Break completado ✓ - No disponible hasta mañana
        <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1 border-4 border-transparent border-t-orange-600"></div>
      </div>
    )}
  </div>
)}

// =====================================================
// HEXÁGONO: TIEMPO TRABAJADO (tech holográfico)
// =====================================================
{jornadaStatus === 'OPEN' && (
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
)}

// =====================================================
// BOTÓN: REGRESAR DE ALMUERZO (azul)
// =====================================================
{jornadaStatus === 'ON_BREAK' && (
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
  </div>
)}

// =====================================================
// INDICADOR: EN ALMUERZO (naranja claro)
// =====================================================
{jornadaStatus === 'ON_BREAK' && (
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
)}

// =====================================================
// BOTÓN: FINALIZAR JORNADA (rojo)
// =====================================================
{(jornadaStatus === 'OPEN' || jornadaStatus === 'ON_BREAK') && (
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
)}
`;
  return new Response(code, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="BotonesJornada.tsx"'
    }
  });
});

// Endpoint to serve the Clientes source code
app.get("/clientes", async () => {
  const header = `// =====================================================
// MÓDULO CLIENTES - PUNTOGRAF
// =====================================================
// Sistema de gestión de clientes
// Incluye: CRUD de clientes, búsqueda, paginación
// =====================================================

`;
  return new Response(header + clientesCode, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="Clientes.tsx"'
    }
  });
});

// Endpoint to serve the Estado de Cuenta PDF format code
app.get("/formato-impresion", async () => {
  const code = `// =====================================================
// FORMATO DE IMPRESIÓN - ESTADO DE CUENTA PDF - PUNTOGRAF
// =====================================================
// Código de generación de PDF con jsPDF y autoTable
// Incluye: header con logo, información de cliente, tabla de ítems, totales
// =====================================================

// ----- IMPORTS NECESARIOS -----
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

// npm install jspdf jspdf-autotable

// ----- INTERFACES -----
interface Order {
  id: number;
  order_number: string;
  order_date: string;
  items: OrderItem[];
  total: number;
  vendor_name?: string;
  client_nit?: string;
}

interface OrderItem {
  id: number;
  description: string;
  quantity: number;
  unit_price: number;
}

interface CompanySettings {
  logo_url?: string;
  company_name?: string;
  nit?: string;
  phone?: string;
}

// ----- FUNCIÓN PARA CONVERTIR IMAGEN A BASE64 -----
const getImageBase64 = async (url: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(img, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = reject;
    img.src = url;
  });
};

// ----- FUNCIÓN PARA FORMATEAR FECHA -----
const formatDate = (dateString: string) => {
  const date = new Date(dateString);
  return date.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
};

// =====================================================
// FUNCIÓN PRINCIPAL: GENERAR PDF ESTADO DE CUENTA
// =====================================================
const generateEstadoCuentaPDF = async (
  ordersToExport: Order[],
  companySettings: CompanySettings,
  selectedClient: string,
  clientNit: string,
  startDate: string,
  endDate: string,
  ivaActivado: boolean,
  abonoActivado: boolean,
  valorAbono: number,
  fechaAbono: string
) => {
  // Ordenar de menor a mayor por número de orden
  ordersToExport = ordersToExport.sort((a, b) => {
    const numA = parseInt(a.order_number.replace(/\\D/g, ''));
    const numB = parseInt(b.order_number.replace(/\\D/g, ''));
    return numA - numB;
  });
  
  if (ordersToExport.length === 0) {
    alert('No hay órdenes para exportar');
    return;
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter'
  });
  
  const pageWidth = doc.internal.pageSize.width;
  const margin = 10;
  
  // =====================================================
  // HEADER SECTION - COMPACTO
  // =====================================================
  
  // Logo (22x22mm en esquina superior izquierda)
  if (companySettings?.logo_url) {
    try {
      const logoBase64 = await getImageBase64(companySettings.logo_url);
      const format = logoBase64.includes('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoBase64, format, margin, 5, 22, 22);
    } catch (error) {
      console.error('Failed to load logo:', error);
    }
  }
  
  const companyName = companySettings?.company_name || 'EMPRESA SAS';
  const companyNit = companySettings?.nit || '900.000.000-0';
  const companyPhone = companySettings?.phone || '3001234567';
  
  // Información de la empresa
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(companyName, margin + 26, 10);
  
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text(\`NIT: \${companyNit}\`, margin + 26, 15);
  doc.text(\`Tel: \${companyPhone}\`, margin + 26, 19);
  
  // Título ESTADO DE CUENTA - derecha
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('ESTADO DE CUENTA', pageWidth - margin, 12, { align: 'right' });
  doc.setFontSize(7.5);
  const fechaDoc = new Date().toLocaleDateString('es-CO');
  doc.text(\`Fecha: \${fechaDoc}\`, pageWidth - margin, 18, { align: 'right' });
  
  // =====================================================
  // INFORMACIÓN DEL CLIENTE - Caja
  // =====================================================
  const clientBoxY = 32;
  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, clientBoxY, pageWidth - (margin * 2), 18, 2, 2);
  
  // Fondo gris claro
  doc.setFillColor(248, 249, 250);
  doc.roundedRect(margin, clientBoxY, pageWidth - (margin * 2), 18, 2, 2, 'FD');
  
  const dateRange = startDate && endDate 
    ? \`\${formatDate(startDate)} - \${formatDate(endDate)}\`
    : formatDate(new Date().toISOString());
  
  // Contenido de la caja
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(60, 60, 60);
  doc.text('CLIENTE:', margin + 2, clientBoxY + 5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(0, 0, 0);
  doc.text(selectedClient, margin + 20, clientBoxY + 5);
  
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

  // =====================================================
  // PREPARAR DATOS DE LA TABLA
  // =====================================================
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

  // =====================================================
  // CALCULAR TOTALES
  // =====================================================
  const subtotal = ordersToExport.reduce((sum, order) => 
    sum + (order.items && Array.isArray(order.items) 
      ? order.items.reduce((itemSum, item) => itemSum + ((item.quantity || 0) * (item.unit_price || 0)), 0) 
      : 0), 0);
  const iva = ivaActivado ? Math.ceil(subtotal * 0.19) : 0;
  const abono = abonoActivado ? valorAbono : 0;
  const total = subtotal + iva - abono;

  // =====================================================
  // TABLA CON autoTable
  // =====================================================
  autoTable(doc, {
    startY: 54,
    head: [['#', 'FECHA', 'ORDEN', 'CANT.', 'DESCRIPCIÓN', 'V. UNIT.', 'TOTAL']],
    body: tableData,
    margin: { left: margin, right: margin, top: 6, bottom: 15 },
    headStyles: {
      fillColor: [25, 55, 109],  // Azul oscuro profesional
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
      fillColor: [249, 250, 251]  // Gris muy claro alternado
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
      doc.text(\`Página \${data.pageNumber} de \${pageCount}\`, pageWidth / 2, doc.internal.pageSize.height - 10, { align: 'center' });
      
      doc.setFont('helvetica', 'italic');
      doc.text(companyName, margin, doc.internal.pageSize.height - 10);
    }
  });

  // =====================================================
  // SECCIÓN DE TOTALES
  // =====================================================
  let currentY = (doc as any).lastAutoTable.finalY + 8;
  
  // Verificar si hay espacio para totales, si no, nueva página
  const pageHeight = doc.internal.pageSize.height;
  const bottomMargin = 15;
  const totalsHeight = 65;
  
  if (currentY + totalsHeight > pageHeight - bottomMargin) {
    doc.addPage();
    currentY = 20;
    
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
  
  // Caja de totales
  const totalsBoxX = pageWidth - margin - 80;
  const totalsBoxWidth = 80;
  
  // Fondo suave
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(totalsBoxX, currentY, totalsBoxWidth, 
    (ivaActivado ? 3 : 2) + (abonoActivado && abono > 0 ? 1 : 0) * 8 + 14, 2, 2, 'F');
  
  // Borde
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
  doc.setTextColor(0, 0, 0);
  doc.text(\`$\${subtotal.toLocaleString('es-CO')}\`, totalsBoxX + totalsBoxWidth - 4, yPos, { align: 'right' });
  
  yPos += 8;
  
  // IVA si está activado
  if (ivaActivado) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(109, 40, 217);  // Morado
    doc.text('IVA (19%)', totalsBoxX + 4, yPos);
    doc.text(\`$\${iva.toLocaleString('es-CO')}\`, totalsBoxX + totalsBoxWidth - 4, yPos, { align: 'right' });
    yPos += 8;
  }
  
  // ABONO si está activado
  if (abonoActivado && abono > 0) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(220, 38, 38);  // Rojo
    doc.text(\`ABONO (\${formatDate(fechaAbono)})\`, totalsBoxX + 4, yPos);
    doc.text(\`-$\${abono.toLocaleString('es-CO')}\`, totalsBoxX + totalsBoxWidth - 4, yPos, { align: 'right' });
    yPos += 8;
  }
  
  // Línea divisoria antes del total
  doc.setDrawColor(25, 55, 109);
  doc.setLineWidth(0.5);
  doc.line(totalsBoxX + 4, yPos - 2, totalsBoxX + totalsBoxWidth - 4, yPos - 2);
  
  yPos += 6;
  
  // TOTAL - Destacado con fondo azul
  doc.setFillColor(25, 55, 109);
  doc.roundedRect(totalsBoxX + 2, yPos - 5, totalsBoxWidth - 4, 12, 2, 2, 'F');
  
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text('TOTAL', totalsBoxX + 6, yPos + 2);
  doc.setFontSize(13);
  doc.text(\`$\${total.toLocaleString('es-CO')}\`, totalsBoxX + totalsBoxWidth - 6, yPos + 2, { align: 'right' });

  // =====================================================
  // GUARDAR PDF
  // =====================================================
  let filename = 'estado_cuenta_';
  if (selectedClient) {
    filename += selectedClient.replace(/\\s+/g, '_') + '_';
  }
  if (startDate && endDate) {
    filename += \`\${startDate}_\${endDate}\`;
  } else {
    filename += new Date().toISOString().split('T')[0];
  }
  filename += '.pdf';

  doc.save(filename);
};

// =====================================================
// EJEMPLO DE USO
// =====================================================
/*
// En tu componente React:
const handleGeneratePDF = async () => {
  await generateEstadoCuentaPDF(
    ordersToExport,          // Array de órdenes con items
    companySettings,         // { logo_url, company_name, nit, phone }
    'CLIENTE EJEMPLO',       // Nombre del cliente
    '900.123.456-7',         // NIT del cliente
    '2024-01-01',            // Fecha inicio
    '2024-12-31',            // Fecha fin
    true,                    // IVA activado
    false,                   // Abono activado
    0,                       // Valor del abono
    ''                       // Fecha del abono
  );
};
*/

export default generateEstadoCuentaPDF;
`;

  return new Response(code, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="FormatoImpresion.tsx"'
    }
  });
});

// Endpoint to serve the Inventario source code
app.get("/inventario", async () => {
  const header = `// =====================================================
// MÓDULO INVENTARIO - PUNTOGRAF
// =====================================================
// Sistema de gestión de productos e inventario
// Incluye: productos, categorías, stock, precios
// =====================================================

`;
  return new Response(header + catalogoCode, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="Inventario.tsx"'
    }
  });
});

// Endpoint to serve the Pinza/Lineatura source code
app.get("/pinza-lineatura", async () => {
  const header = `// =====================================================
// MÓDULO PINZAS Y LINEATURAS - PUNTOGRAF
// =====================================================
// Sistema de gestión de catálogos de pinzas y lineaturas
// Incluye: crear, editar, eliminar, búsqueda
// =====================================================

`;
  return new Response(header + catalogosCode, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="PinzaLineatura.tsx"'
    }
  });
});

export default app;
