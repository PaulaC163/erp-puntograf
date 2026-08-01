import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router";
import { AuthProvider, useAuth } from "@/react-app/contexts/AuthContext";
import { OrderTabsProvider } from "@/react-app/contexts/OrderTabsContext";
import Header from "@/react-app/components/Header";
import LoginPage from "@/react-app/pages/Login";
import FirstSetupPage from "@/react-app/pages/FirstSetup";
import HomePage from "@/react-app/pages/Home";
import ClientesPage from "@/react-app/pages/Clientes";
import CatalogoPage from "@/react-app/pages/Catalogo";
import CatalogosPage from "@/react-app/pages/Catalogos";
import CotizacionesPage from "@/react-app/pages/Cotizaciones";
import ContabilidadPage from "@/react-app/pages/Contabilidad";
import NewOrderPage from "@/react-app/pages/NewOrder";
import SettingsPage from "@/react-app/pages/Settings";
import JornadaLaboralPage from "@/react-app/pages/JornadaLaboral";
import OperarioCTPPage from "@/react-app/pages/OperarioCTP";
import MobileCuentasPersonalesPage from "@/react-app/pages/MobileCuentasPersonales";
import AIAssistant from "@/react-app/components/AIAssistant";

function ProtectedRoute({ 
  children, 
  adminOnly = false,
  allowedRoles = []
}: { 
  children: React.ReactNode; 
  adminOnly?: boolean;
  allowedRoles?: string[];
}) {
  const { user, isAdmin, isOperarioCTP } = useAuth();
  
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  
  // Get user's effective role
  const userRole = user.role || (isAdmin ? 'admin' : 'vendedor');
  
  // If specific roles are required, check them
  if (allowedRoles.length > 0) {
    if (!allowedRoles.includes(userRole)) {
      // Redirect operario_ctp to their home page
      if (isOperarioCTP) {
        return <Navigate to="/operario" replace />;
      }
      return <Navigate to="/" replace />;
    }
  }
  
  // Legacy adminOnly check
  if (adminOnly && !isAdmin) {
    if (isOperarioCTP) {
      return <Navigate to="/operario" replace />;
    }
    return <Navigate to="/" replace />;
  }
  
  return <>{children}</>;
}

function AppRoutes() {
  const { user, login, isOperarioCTP } = useAuth();

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage onLogin={login} />} />
        <Route path="/first-setup" element={<FirstSetupPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  // Operario CTP has a special home page (no tiene acceso a crear órdenes)
  if (isOperarioCTP) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <Routes>
          <Route path="/" element={<Navigate to="/operario" replace />} />
          <Route path="/operario" element={<OperarioCTPPage />} />
          <Route path="/catalogo" element={<CatalogoPage />} />
          <Route path="/jornada-laboral" element={<JornadaLaboralPage />} />
          <Route path="/login" element={<Navigate to="/operario" replace />} />
          <Route path="*" element={<Navigate to="/operario" replace />} />
        </Routes>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/clientes" element={<ClientesPage />} />
        <Route path="/catalogo" element={<CatalogoPage />} />
        <Route path="/cotizaciones" element={<CotizacionesPage />} />
        <Route path="/catalogos" element={<CatalogosPage />} />
        <Route path="/contabilidad" element={
          <ProtectedRoute adminOnly>
            <ContabilidadPage />
          </ProtectedRoute>
        } />
        <Route path="/jornada-laboral" element={<JornadaLaboralPage />} />
        <Route path="/orden/nueva" element={
            <OrderTabsProvider>
              <NewOrderPage />
            </OrderTabsProvider>
          } />
        <Route path="/orden/:id" element={
            <OrderTabsProvider>
              <NewOrderPage />
            </OrderTabsProvider>
          } />
        <Route 
          path="/configuracion" 
          element={
            <ProtectedRoute adminOnly>
              <SettingsPage />
            </ProtectedRoute>
          } 
        />

        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      
      {/* Asistente IA para contabilidad */}
      <AIAssistant />
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <Routes>
        {/* Mobile route - outside auth provider, standalone app */}
        <Route path="/movil" element={<MobileCuentasPersonalesPage />} />
        {/* Main app with auth */}
        <Route path="/*" element={
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        } />
      </Routes>
    </Router>
  );
}
