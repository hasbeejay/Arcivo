import { create } from 'zustand';
import { api, apiErrorMessage, tokenStore } from '../lib/api';
import type {
  RegisterInput,
  UpdateProfileInput,
  User,
  UsernameAvailability,
} from '../types';

interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
  isNewUser?: boolean;
}

const welcomeStorageKey = (userId: string) => `arcivo.welcome-pending.${userId}`;

function hasPendingWelcome(userId: string): boolean {
  try {
    return localStorage.getItem(welcomeStorageKey(userId)) === '1';
  } catch {
    return false;
  }
}

function setPendingWelcome(userId: string, pending: boolean): void {
  try {
    if (pending) localStorage.setItem(welcomeStorageKey(userId), '1');
    else localStorage.removeItem(welcomeStorageKey(userId));
  } catch {
    // Storage can be unavailable in private browsing; the tour still works in memory.
  }
}

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthState {
  user: User | null;
  status: AuthStatus;
  busy: boolean;
  error: string | null;
  welcomePending: boolean;
  bootstrap: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  loginWithGoogle: (credential: string) => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<void>;
  changePassword: (currentPassword: string | undefined, newPassword: string) => Promise<void>;
  requestAccountDeletion: (password: string) => Promise<void>;
  cancelAccountDeletion: () => Promise<void>;
  dismissWelcome: () => void;
  logout: () => void;
  clearError: () => void;
}

export async function checkUsernameAvailability(username: string): Promise<UsernameAvailability> {
  const { data } = await api.get<UsernameAvailability>('/auth/username-availability', {
    params: { username },
  });
  return data;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  status: 'loading',
  busy: false,
  error: null,
  welcomePending: false,

  bootstrap: async () => {
    if (!tokenStore.getAccess() && !tokenStore.getRefresh()) {
      set({ user: null, status: 'unauthenticated', welcomePending: false });
      return;
    }

    try {
      const { data } = await api.get<User>('/auth/me');
      set({
        user: data,
        status: 'authenticated',
        welcomePending: hasPendingWelcome(data.id),
      });
    } catch {
      tokenStore.clear();
      set({ user: null, status: 'unauthenticated', welcomePending: false });
    }
  },

  login: async (identifier, password) => {
    set({ busy: true, error: null });
    try {
      const { data } = await api.post<AuthResponse>('/auth/login', { [identifier.includes('@') ? 'email' : 'username']: identifier, password });
      tokenStore.set(data.accessToken, data.refreshToken);
      set({
        user: data.user,
        status: 'authenticated',
        busy: false,
        error: null,
        welcomePending: hasPendingWelcome(data.user.id),
      });
    } catch (error) {
      set({ busy: false, error: apiErrorMessage(error) });
    }
  },

  register: async (input) => {
    set({ busy: true, error: null });
    try {
      const { data } = await api.post<AuthResponse>('/auth/register', input);
      tokenStore.set(data.accessToken, data.refreshToken);
      setPendingWelcome(data.user.id, true);
      set({ user: data.user, status: 'authenticated', busy: false, error: null, welcomePending: true });
    } catch (error) {
      set({ busy: false, error: apiErrorMessage(error) });
    }
  },

  loginWithGoogle: async (credential) => {
    set({ busy: true, error: null });
    try {
      const { data } = await api.post<AuthResponse>('/auth/google', { credential });
      tokenStore.set(data.accessToken, data.refreshToken);
      if (data.isNewUser) setPendingWelcome(data.user.id, true);
      set({
        user: data.user,
        status: 'authenticated',
        busy: false,
        error: null,
        welcomePending: Boolean(data.isNewUser) || hasPendingWelcome(data.user.id),
      });
    } catch (error) {
      set({ busy: false, error: apiErrorMessage(error) });
    }
  },

  updateProfile: async (input) => {
    const { data } = await api.patch<User>('/auth/profile', input);
    set({ user: data });
  },

  changePassword: async (currentPassword, newPassword) => {
    await api.patch('/auth/password', {
      ...(currentPassword ? { currentPassword } : {}),
      newPassword,
    });
  },

  requestAccountDeletion: async (password) => {
    try {
      await api.post<User>('/auth/delete-account', { password });
      get().logout();
    } catch (error) {
      throw new Error(apiErrorMessage(error));
    }
  },

  cancelAccountDeletion: async () => {
    try {
      const { data } = await api.post<User>('/auth/cancel-deletion');
      set({ user: data });
    } catch (error) {
      throw new Error(apiErrorMessage(error));
    }
  },

  dismissWelcome: () => {
    const user = get().user;
    if (user) setPendingWelcome(user.id, false);
    set({ welcomePending: false });
  },

  logout: () => {
    tokenStore.clear();
    set({ user: null, status: 'unauthenticated', busy: false, error: null, welcomePending: false });
  },

  clearError: () => set({ error: null }),
}));
