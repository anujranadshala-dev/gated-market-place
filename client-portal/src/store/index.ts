import { configureStore, createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import { api, setSessionExpiredHandler } from '../lib/api';
import type { PlatformMeta, Product, User } from '../lib/types';

/* ------------------------------------------------------------------ auth */

interface AuthState {
  user: User | null;
  /** 'idle' until the first /me check finishes, so routes don't flash the login page. */
  status: 'idle' | 'ready';
  meta: PlatformMeta | null;
}

export const restoreSession = createAsyncThunk('auth/restore', async () => {
  try {
    return (await api.me()).user;
  } catch {
    return null;
  }
});

export const loadMeta = createAsyncThunk('auth/meta', async () => {
  try {
    return await api.meta();
  } catch {
    return null;
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState: { user: null, status: 'idle', meta: null } as AuthState,
  reducers: {
    setUser(state, action: PayloadAction<User>) {
      state.user = action.payload;
      state.status = 'ready';
    },
    signedOut(state) {
      state.user = null;
      state.status = 'ready';
    },
  },
  extraReducers: (b) => {
    b.addCase(restoreSession.fulfilled, (state, action) => {
      state.user = action.payload;
      state.status = 'ready';
    });
    b.addCase(loadMeta.fulfilled, (state, action) => {
      state.meta = action.payload;
    });
  },
});

/* ------------------------------------------------------------------ cart */

export interface CartItem {
  productId: string;
  storeId: string;
  storeName: string;
  name: string;
  imageUrl: string;
  price: number;
  memberPrice: number;
  stock: number;
  quantity: number;
}

interface CartState {
  ownerId: string | null;
  items: CartItem[];
  open: boolean;
}

const CART_KEY = 'gp-cart';

function loadCart(): Pick<CartState, 'ownerId' | 'items'> {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY) || 'null');
    if (saved && Array.isArray(saved.items)) return { ownerId: saved.ownerId ?? null, items: saved.items };
  } catch {
    // Corrupt or unavailable storage: start with an empty cart.
  }
  return { ownerId: null, items: [] };
}

const cartSlice = createSlice({
  name: 'cart',
  initialState: { ...loadCart(), open: false } as CartState,
  reducers: {
    addToCart(state, action: PayloadAction<{ product: Product; quantity?: number }>) {
      const { product, quantity = 1 } = action.payload;
      const existing = state.items.find((i) => i.productId === product.id);
      if (existing) {
        existing.quantity = Math.min(product.stock, existing.quantity + quantity);
        existing.stock = product.stock;
      } else {
        state.items.push({
          productId: product.id,
          storeId: product.storeId,
          storeName: product.storeName,
          name: product.name,
          imageUrl: product.imageUrl,
          price: product.price,
          memberPrice: product.memberPrice,
          stock: product.stock,
          quantity: Math.min(product.stock, quantity),
        });
      }
    },
    setQuantity(state, action: PayloadAction<{ productId: string; quantity: number }>) {
      const item = state.items.find((i) => i.productId === action.payload.productId);
      if (!item) return;
      if (action.payload.quantity <= 0) state.items = state.items.filter((i) => i !== item);
      else item.quantity = Math.min(item.stock, action.payload.quantity);
    },
    removeFromCart(state, action: PayloadAction<string>) {
      state.items = state.items.filter((i) => i.productId !== action.payload);
    },
    clearCart(state) {
      state.items = [];
    },
    setCartOpen(state, action: PayloadAction<boolean>) {
      state.open = action.payload;
    },
  },
  extraReducers: (b) => {
    // A cart belongs to one shopper: switching accounts on a shared device starts fresh.
    const claim = (state: CartState, user: User | null) => {
      if (!user) return;
      if (state.ownerId && state.ownerId !== user.id) state.items = [];
      state.ownerId = user.id;
    };
    b.addCase(restoreSession.fulfilled, (state, action) => claim(state, action.payload));
    b.addCase(authSlice.actions.setUser, (state, action) => claim(state, action.payload));
    b.addCase(authSlice.actions.signedOut, (state) => {
      state.open = false;
    });
  },
});

/* ------------------------------------------------------------------ ui */

export interface Toast {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
}

const THEME_KEY = 'gp-shop-theme';

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    toasts: [] as Toast[],
    dark: typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  },
  reducers: {
    pushToast(state, action: PayloadAction<Toast>) {
      state.toasts = [...state.toasts.slice(-2), action.payload];
    },
    dismissToast(state, action: PayloadAction<number>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
    toggleTheme(state) {
      state.dark = !state.dark;
    },
  },
});

/* ------------------------------------------------------------------ store */

export const store = configureStore({
  reducer: { auth: authSlice.reducer, cart: cartSlice.reducer, ui: uiSlice.reducer },
});

let lastCart = '';
let lastDark: boolean | null = null;
store.subscribe(() => {
  const { cart, ui } = store.getState();
  const serialized = JSON.stringify({ ownerId: cart.ownerId, items: cart.items });
  if (serialized !== lastCart) {
    lastCart = serialized;
    try {
      localStorage.setItem(CART_KEY, serialized);
    } catch {
      // Storage full or disabled — the cart still works for this visit.
    }
  }
  if (ui.dark !== lastDark) {
    lastDark = ui.dark;
    document.documentElement.classList.toggle('dark', ui.dark);
    try {
      localStorage.setItem(THEME_KEY, ui.dark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }
});

let toastId = 1;
export const toast = {
  success: (message: string) => notify('success', message),
  error: (message: string) => notify('error', message),
  info: (message: string) => notify('info', message),
};
function notify(kind: Toast['kind'], message: string) {
  const id = toastId++;
  store.dispatch(uiSlice.actions.pushToast({ id, kind, message }));
  setTimeout(() => store.dispatch(uiSlice.actions.dismissToast(id)), kind === 'error' ? 6000 : 3500);
}

setSessionExpiredHandler(() => {
  if (store.getState().auth.user) {
    store.dispatch(authSlice.actions.signedOut());
    toast.error('Your session expired. Please sign in again.');
  }
});

export const { setUser, signedOut } = authSlice.actions;
export const { addToCart, setQuantity, removeFromCart, clearCart, setCartOpen } = cartSlice.actions;
export const { dismissToast, toggleTheme } = uiSlice.actions;

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();

export const selectCartCount = (s: RootState) => s.cart.items.reduce((n, i) => n + i.quantity, 0);
export const selectCartSubtotal = (s: RootState) => s.cart.items.reduce((n, i) => n + i.memberPrice * i.quantity, 0);
