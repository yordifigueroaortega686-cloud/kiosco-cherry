export type ProductCategory =
  | "golosinas"
  | "chocolates"
  | "snacks"
  | "bebidas"
  | "alimentos";

export type PaymentMethod = "efectivo" | "yape_plin" | "tarjeta";

export type PaymentStatus = "pendiente" | "pagado" | "fallido" | "reembolsado";

export type OrderStatus =
  | "nuevo"
  | "preparando"
  | "listo"
  | "entregado"
  | "cancelado";

export interface Product {
  id: string;
  name: string;
  description: string;
  category: ProductCategory;
  price_cents: number;
  stock: number;
  min_stock: number;
  emoji: string;
  image_url: string;
  active: number;
  created_at: string;
  updated_at: string;
}

export interface ProductInput {
  name: string;
  description: string;
  category: ProductCategory;
  price_cents: number;
  stock: number;
  min_stock: number;
  emoji: string;
  image_url?: string;
  active?: boolean;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  unit_price_cents: number;
  quantity: number;
  subtotal_cents: number;
}

export interface Order {
  id: string;
  order_code: string;
  customer_name: string;
  customer_contact: string;
  delivery_note: string;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  total_cents: number;
  created_at: string;
  updated_at: string;
  items?: OrderItem[];
}

export interface CreateOrderPayload {
  customer_name: string;
  customer_contact: string;
  delivery_note: string;
  payment_method: PaymentMethod;
  items: Array<{
    product_id: string;
    quantity: number;
  }>;
}

export interface AdminSummary {
  total_products: number;
  active_products: number;
  low_stock_count: number;
  out_of_stock_count: number;
  total_orders: number;
  pending_orders: number;
  revenue_cents: number;
}

export interface AssistantSuggestedItem {
  product_id: string;
  name: string;
  emoji: string;
  price_cents: number;
  stock: number;
  quantity: number;
}

export interface AssistantResponse {
  reply: string;
  items: AssistantSuggestedItem[];
  source: "workers-ai" | "catalog-fallback";
}

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  golosinas: "Golosinas",
  chocolates: "Chocolates",
  snacks: "Snacks",
  bebidas: "Bebidas",
  alimentos: "Alimentos",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  efectivo: "Efectivo contra entrega",
  yape_plin: "Yape / Plin / QR",
  tarjeta: "Tarjeta (crédito / débito)",
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  nuevo: "Nuevo",
  preparando: "Preparando",
  listo: "Listo para entregar",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pendiente: "Pendiente",
  pagado: "Pagado",
  fallido: "Fallido",
  reembolsado: "Reembolsado",
};

export function formatCurrency(cents: number): string {
  return `S/ ${(cents / 100).toFixed(2)}`;
}
