import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface User {
  id: number;
  name: string;
  phone: string;
  cedula: string;
  is_admin: boolean;
  role?: string; // 'admin', 'vendedor', 'operario_ctp'
}

interface AuthContextType {
  user: User | null;
  login: (user: User) => void;
  logout: () => void;
  isAdmin: boolean;
  isOperarioCTP: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    // Simple check for stored user - trust localStorage for speed
    const stored = localStorage.getItem('puntograf_user');
    if (stored) {
      try {
        const userData = JSON.parse(stored);
        setUser(userData);
      } catch (error) {
        console.error('Error loading stored user:', error);
        localStorage.removeItem('puntograf_user');
      }
    }
  }, []);

  const login = (userData: User) => {
    setUser(userData);
    localStorage.setItem('puntograf_user', JSON.stringify(userData));
    
    // La jornada laboral se inicia manualmente con el botón "Iniciar Jornada"
    // ya no se auto-inicia al hacer login
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('puntograf_user');
  };

  const isOperarioCTP = user?.role === 'operario_ctp';

  return (
    <AuthContext.Provider value={{ 
      user, 
      login, 
      logout, 
      isAdmin: user?.is_admin ?? false,
      isOperarioCTP
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
