import type {
  AdminSummary,
  AssistantResponse,
  CreateOrderPayload,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductInput,
} from "./shared/types";

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Error HTTP ${res.status}`);
  }
  return data;
}

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

export const api = {
  getProducts: (category?: string, q?: string) => {
    const params = new URLSearchParams();
    if (category && category !== "todas") params.set("category", category);
    if (q && q.trim()) params.set("q", q.trim());
    const qs = params.toString();
    return requestJson<{ products: Product[] }>(`/api/products${qs ? `?${qs}` : ""}`);
  },

  createOrder: (payload: CreateOrderPayload) =>
    requestJson<{ order: Order }>("/api/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  askAssistant: (message: string) =>
    requestJson<AssistantResponse>("/api/assistant", {
      method: "POST",
      body: JSON.stringify({ message }),
    }),

  adminLogin: (pin: string) =>
    requestJson<{ token: string }>("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ pin }),
    }),

  getAdminSummary: (token: string) =>
    requestJson<{ summary: AdminSummary }>("/api/admin/summary", {
      headers: authHeaders(token),
    }),

  getAdminProducts: (token: string) =>
    requestJson<{ products: Product[] }>("/api/admin/products", {
      headers: authHeaders(token),
    }),

  createProduct: (token: string, input: ProductInput) =>
    requestJson<{ product: Product }>("/api/admin/products", {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(input),
    }),

  updateProduct: (token: string, id: string, input: ProductInput) =>
    requestJson<{ product: Product }>(`/api/admin/products/${id}`, {
      method: "PUT",
      headers: authHeaders(token),
      body: JSON.stringify(input),
    }),

  adjustStock: (token: string, id: string, body: { delta?: number; stock?: number }) =>
    requestJson<{ product: Product }>(`/api/admin/products/${id}/stock`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(body),
    }),

  deleteProduct: (token: string, id: string) =>
    requestJson<{ deleted?: boolean; archived?: boolean }>(`/api/admin/products/${id}`, {
      method: "DELETE",
      headers: authHeaders(token),
    }),

  getAdminOrders: (token: string) =>
    requestJson<{ orders: Order[] }>("/api/admin/orders", {
      headers: authHeaders(token),
    }),

  updateOrderStatus: (
    token: string,
    id: string,
    body: { order_status?: OrderStatus; payment_status?: PaymentStatus }
  ) =>
    requestJson<{ order: Order }>(`/api/admin/orders/${id}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(body),
    }),
};
