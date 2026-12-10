import { useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  QrCode,
  ShoppingCart,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { api } from "../api";
import {
  PAYMENT_METHOD_LABELS,
  formatCurrency,
  type Order,
  type PaymentMethod,
  type Product,
} from "../shared/types";

export interface CartEntry {
  product: Product;
  quantity: number;
}

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartEntry[];
  onAdd: (product: Product) => void;
  onDecrement: (productId: string) => void;
  onRemove: (productId: string) => void;
  onOrderCompleted: (order: Order) => void;
}

export function CartDrawer({
  open,
  onClose,
  items,
  onAdd,
  onDecrement,
  onRemove,
  onOrderCompleted,
}: CartDrawerProps) {
  const [customerName, setCustomerName] = useState("");
  const [customerContact, setCustomerContact] = useState("");
  const [deliveryNote, setDeliveryNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("yape_plin");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  if (!open) return null;

  const totalCents = items.reduce(
    (acc, item) => acc + item.product.price_cents * item.quantity,
    0
  );

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { order } = await api.createOrder({
        customer_name: customerName,
        customer_contact: customerContact,
        delivery_note: deliveryNote,
        payment_method: paymentMethod,
        items: items.map((entry) => ({
          product_id: entry.product.id,
          quantity: entry.quantity,
        })),
      });
      setConfirmedOrder(order);
      onOrderCompleted(order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo procesar tu pedido.");
    } finally {
      setSubmitting(false);
    }
  }

  function resetAndClose() {
    setConfirmedOrder(null);
    setError(null);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-rose-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5 text-rose-600" />
            <h2 className="text-lg font-bold text-slate-900">
              {confirmedOrder ? "Pedido Confirmado" : "Tu Carrito"}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Cerrar carrito"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {confirmedOrder ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <h3 className="mt-2 text-lg font-extrabold text-emerald-900">
                  ¡Gracias, {confirmedOrder.customer_name}!
                </h3>
                <p className="mt-1 text-sm text-emerald-800">
                  Código de pedido:{" "}
                  <span className="rounded-md bg-white px-2 py-0.5 font-mono font-bold text-emerald-900">
                    {confirmedOrder.order_code}
                  </span>
                </p>
                <p className="mt-2 text-xs text-emerald-700">
                  Método: {PAYMENT_METHOD_LABELS[confirmedOrder.payment_method]} · Estado del pago:{" "}
                  <strong className="uppercase">{confirmedOrder.payment_status}</strong>
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4">
                <h4 className="text-xs font-bold tracking-wide text-slate-500 uppercase">
                  Resumen del pedido
                </h4>
                <ul className="mt-3 space-y-2 text-sm">
                  {confirmedOrder.items?.map((item) => (
                    <li key={item.id} className="flex justify-between">
                      <span>
                        {item.quantity}x {item.product_name}
                      </span>
                      <span className="font-semibold">
                        {formatCurrency(item.subtotal_cents)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex justify-between border-t border-slate-100 pt-3 text-base font-extrabold text-rose-600">
                  <span>Total</span>
                  <span>{formatCurrency(confirmedOrder.total_cents)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={resetAndClose}
                className="w-full rounded-xl bg-rose-600 py-3 text-sm font-bold text-white hover:bg-rose-700"
              >
                Seguir comprando
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-4xl">🛒</p>
              <p className="mt-3 font-semibold text-slate-800">Tu carrito está vacío</p>
              <p className="mt-1 text-sm text-slate-500">
                Agrega golosinas, snacks o bebidas desde el catálogo.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <ul className="space-y-3">
                {items.map(({ product, quantity }) => (
                  <li
                    key={product.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-rose-100 bg-rose-50/30 p-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-xl shadow-2xs">
                        {product.emoji}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{product.name}</p>
                        <p className="text-xs text-slate-500">
                          {formatCurrency(product.price_cents)} c/u
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="inline-flex items-center rounded-xl border border-rose-200 bg-white px-1.5 py-0.5">
                        <button
                          type="button"
                          onClick={() => onDecrement(product.id)}
                          className="p-1 text-rose-700 hover:bg-rose-50"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-5 text-center text-xs font-bold">{quantity}</span>
                        <button
                          type="button"
                          disabled={quantity >= product.stock}
                          onClick={() => onAdd(product)}
                          className="p-1 text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemove(product.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label="Eliminar producto"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Formulario de pago y entrega */}
              <form id="checkout-form" onSubmit={handleCheckout} className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900">Datos del pedido y pago</h3>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ej. Ana Torres"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    WhatsApp o correo *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    value={customerContact}
                    onChange={(e) => setCustomerContact(e.target.value)}
                    placeholder="Ej. 999 888 777 o correo@ejemplo.com"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nota o punto de entrega (opcional)
                  </label>
                  <input
                    type="text"
                    value={deliveryNote}
                    onChange={(e) => setDeliveryNote(e.target.value)}
                    placeholder="Ej. Recojo en mostrador / Mesa 4"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Método de pago
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {(
                      [
                        { id: "yape_plin", label: "Yape / Plin / QR", icon: QrCode },
                        { id: "tarjeta", label: "Tarjeta (débito / crédito)", icon: CreditCard },
                        { id: "efectivo", label: "Efectivo contra entrega", icon: Wallet },
                      ] as const
                    ).map(({ id, label, icon: Icon }) => {
                      const active = paymentMethod === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setPaymentMethod(id)}
                          className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                            active
                              ? "border-rose-500 bg-rose-50 text-rose-800"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    {error}
                  </div>
                )}
              </form>
            </div>
          )}
        </div>

        {!confirmedOrder && items.length > 0 && (
          <div className="border-t border-rose-100 bg-rose-50/40 p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-600">Total a pagar</span>
              <span className="text-xl font-extrabold text-rose-600">
                {formatCurrency(totalCents)}
              </span>
            </div>
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="w-full rounded-xl bg-rose-600 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-60"
            >
              {submitting ? "Procesando pedido..." : "Confirmar y pagar pedido"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
