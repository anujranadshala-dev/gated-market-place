import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API } from './api';
import {
  AdminUser,
  Analytics,
  Credentials,
  Customer,
  CustomerTier,
  Order,
  OrderStatus,
  Product,
  ProductInput,
  Store,
  StorePlan,
  StoreStatus,
} from './models';

function params(values: Record<string, string | undefined | null>): HttpParams {
  let p = new HttpParams();
  for (const [k, v] of Object.entries(values)) if (v) p = p.set(k, v);
  return p;
}

/** Typed, promise-based wrapper around every admin API endpoint. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  private get<T>(url: string, query: Record<string, string | undefined | null> = {}) {
    return firstValueFrom(this.http.get<T>(`${API}${url}`, { params: params(query) }));
  }
  private post<T>(url: string, body: unknown = {}) {
    return firstValueFrom(this.http.post<T>(`${API}${url}`, body));
  }
  private put<T>(url: string, body: unknown = {}) {
    return firstValueFrom(this.http.put<T>(`${API}${url}`, body));
  }
  private patch<T>(url: string, body: unknown = {}) {
    return firstValueFrom(this.http.patch<T>(`${API}${url}`, body));
  }
  private del<T>(url: string) {
    return firstValueFrom(this.http.delete<T>(`${API}${url}`));
  }

  // Account
  register(body: { name: string; email: string; password: string }) {
    return this.post<{ message: string; requiresVerification: boolean; emailSent: boolean }>('/register', body);
  }
  verifyEmail(email: string, token: string) {
    return this.post<{ message: string }>('/verify-email', { email, token });
  }
  resendVerification(email: string) {
    return this.post<{ message: string }>('/resend-verification', { email });
  }
  updateProfile(body: { name?: string }) {
    return this.put<{ user: AdminUser }>('/me', body);
  }
  changePassword(currentPassword: string, newPassword: string) {
    return this.put<{ message: string }>('/me/password', { currentPassword, newPassword });
  }

  // Dashboard
  analytics(storeId?: string) {
    return this.get<Analytics>('/analytics', { storeId });
  }

  // Stores
  stores() {
    return this.get<{ stores: Store[] }>('/stores').then((r) => r.stores);
  }
  createStore(body: {
    name: string;
    description?: string;
    category?: string;
    tier?: StorePlan;
    ownerEmail: string;
    ownerName?: string;
    logoUrl?: string;
    bannerUrl?: string;
    accentColor?: string;
  }) {
    return this.post<{ message: string; store: Store; ownerCredentials?: { email: string; temporaryPassword: string }; emailSent: boolean }>('/stores', body);
  }
  updateStore(id: string, body: Partial<Pick<Store, 'name' | 'description' | 'category' | 'logoUrl' | 'bannerUrl' | 'accentColor'>> & { status?: StoreStatus; tier?: StorePlan }) {
    return this.put<{ message: string; store: Store }>(`/stores/${id}`, body);
  }
  deleteStore(id: string) {
    return this.del<{ message: string }>(`/stores/${id}`);
  }

  // Products
  products(storeId?: string) {
    return this.get<{ products: Product[] }>('/products', { storeId }).then((r) => r.products);
  }
  createProduct(body: ProductInput) {
    return this.post<{ message: string; product: Product }>('/products', body);
  }
  updateProduct(id: string, body: Partial<ProductInput>) {
    return this.put<{ message: string; product: Product }>(`/products/${id}`, body);
  }
  deleteProduct(id: string) {
    return this.del<{ message: string }>(`/products/${id}`);
  }

  // Orders
  orders(storeId?: string) {
    return this.get<{ orders: Order[] }>('/orders', { storeId }).then((r) => r.orders);
  }
  setOrderStatus(
    id: string,
    status: Extract<OrderStatus, 'Packed' | 'Out_for_Delivery' | 'Delivered' | 'Cancelled'>,
    extra: { note?: string; logistics?: { carrierName?: string; trackingNumber?: string; driverName?: string; driverPhone?: string; estimatedDeliveryDate?: string } } = {},
  ) {
    return this.patch<{ message: string; order: Order }>(`/orders/${id}/status`, { status, ...extra });
  }

  // Customers
  customers(storeId?: string) {
    return this.get<{ clientUsers: Customer[] }>('/admin/clients', { storeId }).then((r) => r.clientUsers);
  }
  inviteCustomer(body: { email: string; fullName: string; username?: string; assignedTier: CustomerTier; storeId?: string }) {
    return this.post<{ message: string; clientUser: Customer; credentials?: Credentials; emailSent: boolean; existingAccount?: boolean }>('/admin/clients', body);
  }
  updateCustomer(id: string, body: { fullName?: string; assignedTier?: CustomerTier; status?: 'Active' | 'Revoked' }) {
    return this.put<{ message: string; clientUser: Customer }>(`/admin/clients/${id}`, body);
  }
  resetCustomerPassword(id: string) {
    return this.post<{ message: string; credentials: Credentials; emailSent: boolean }>(`/admin/clients/${id}/reset-password`);
  }
  removeCustomer(id: string) {
    return this.del<{ message: string }>(`/admin/clients/${id}`);
  }

  // Accounts (super admin)
  allUsers() {
    return this.get<{ admins: AdminUser[]; clients: Customer[] }>('/admin/users');
  }
  setAdminPassword(email: string, newPassword: string) {
    return this.put<{ message: string; emailSent: boolean }>('/admins/change-password', { email, newPassword });
  }
}
