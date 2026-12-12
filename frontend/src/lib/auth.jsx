import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, tokenStore } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, business: null, entitlement: null });

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) {
      setState({ loading: false, user: null });
      return null;
    }
    try {
      const me = await api('/auth/me');
      setState({ loading: false, ...me });
      return me;
    } catch {
      tokenStore.clear();
      setState({ loading: false, user: null });
      return null;
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const signIn = async (path, body) => {
    const { token } = await api(path, { method: 'POST', body });
    tokenStore.set(token);
    return refresh();
  };

  const signOut = () => {
    tokenStore.clear();
    setState({ loading: false, user: null });
  };

  return <AuthContext.Provider value={{ ...state, refresh, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

export const homeFor = (role) => ({ admin: '/admin', customer: '/portal' })[role] || '/dashboard';
