import { FileText, Users, Package, LogOut, Settings, FileSpreadsheet, Shield, Clock, Wrench } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '@/react-app/contexts/AuthContext';

export default function Header() {
  const location = useLocation();
  const { user, logout, isAdmin, isOperarioCTP } = useAuth();
  
  const handleLogout = () => {
    if (!confirm('¿Está seguro de cerrar sesión?')) {
      return;
    }
    logout();
    window.location.href = '/login';
  };
  
  // Full navigation items
  const allNavItems = [
    { path: isOperarioCTP ? '/operario' : '/', label: isOperarioCTP ? 'Inicio' : 'Órdenes', icon: isOperarioCTP ? Wrench : FileText, roles: ['admin', 'vendedor', 'operario_ctp'] },
    { path: '/clientes', label: 'Clientes', icon: Users, roles: ['admin', 'vendedor'] },
    { path: '/catalogo', label: 'Stock/Inventario', icon: Package, roles: ['admin', 'vendedor', 'operario_ctp'] },
    { path: '/cotizaciones', label: 'Cotizaciones', icon: FileText, roles: ['admin', 'vendedor'] },
    { path: '/catalogos', label: 'Pinzas/Lineaturas', icon: Package, roles: ['admin', 'vendedor'] },
    { path: '/contabilidad', label: 'Contabilidad', icon: FileSpreadsheet, roles: ['admin'] },
    { path: '/jornada-laboral', label: 'Jornada Laboral', icon: Clock, roles: ['admin', 'vendedor', 'operario_ctp'] },
    { path: '/configuracion', label: 'Configuración', icon: Settings, roles: ['admin'] },
  ];

  // Get user's effective role
  const userRole = user?.role || (isAdmin ? 'admin' : 'vendedor');

  // Filter nav items based on user role
  const visibleNavItems = allNavItems.filter(item => item.roles.includes(userRole));

  return (
    <header className="bg-gradient-to-r from-blue-600 to-blue-700 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center space-x-8">
            <div className="flex items-center">
              <h1 className="text-white text-xl font-bold tracking-wide">PUNTOGRAF DIGITAL</h1>
            </div>
            <nav className="flex space-x-2 items-center">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`flex items-center justify-center space-x-2 px-4 py-2.5 rounded-lg text-sm font-medium w-44 h-10 transition-all duration-200 ease-out ${
                      isActive
                        ? 'bg-blue-800 text-white shadow-md'
                        : 'text-blue-100 hover:bg-blue-500/90 hover:text-white hover:font-semibold hover:shadow-lg hover:shadow-blue-900/30 hover:-translate-y-0.5 hover:scale-[1.02]'
                    }`}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="flex items-center space-x-4">
            <div className="text-white text-sm flex items-center gap-2">
              {isAdmin && (
                <span className="bg-amber-500 text-white px-2 py-0.5 rounded text-xs font-semibold flex items-center gap-1">
                  <Shield className="w-3 h-3" />
                  Admin
                </span>
              )}
              {isOperarioCTP && (
                <span className="bg-cyan-500 text-white px-2 py-0.5 rounded text-xs font-semibold flex items-center gap-1">
                  <Wrench className="w-3 h-3" />
                  Operario
                </span>
              )}
              <span className="font-semibold">{user?.name || 'Usuario'}</span>
            </div>
            <button 
              onClick={handleLogout}
              className="flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-medium text-white hover:bg-blue-500/90 hover:shadow-lg hover:shadow-blue-900/30 hover:-translate-y-0.5 transition-all duration-200 ease-out"
            >
              <LogOut className="w-4 h-4" />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
