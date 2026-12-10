import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ClipboardList,
  Lock,
  LogOut,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import {
  CATEGORY_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  formatCurrency,
  type AdminSummary,
  type Order,
  type OrderStatus,
  type PaymentStatus,
  type Product,
  type ProductCategory,
  type ProductInput,
} from "../shared/types";

interface AdminPanelProps {
  onCatalogChanged: () => void;
}

const TOKEN_STORAGE_KEY = "kiosco_cherry_admin_token";

const EMPTY_FORM: {
  name: string;
  description: string;
  category: ProductCategory;
  priceSoles: string;
  stock: string;
  minStock: string;
  emoji: string;
  imageUrl: string;
  active: boolean;
} = {
  name: "",
  description: "",
  category: "golosinas",
  priceSoles: "5.00",
  stock: "10",
  minStock: "5",
  emoji: "🍬",
  imageUrl: "",
  active: true,
};

export function AdminPanel({ onCatalogChanged }: AdminPanelProps) {
  const [token, setToken] = useState<string | null>(() =>
    sessionStorage.getItem(TOKEN_STORAGE_KEY)
  );
  const [pin, setPin] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<"inventario" | "pedidos">("inventario");
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [savingProduct, setSavingProduct] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleLogout = useCallback(() => {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
  }, []);

  const loadAdminData = useCallback(
    async (activeToken: string) => {
      setLoadingData(true);
      setDataError(null);
      try {
        const [summaryRes, productsRes, ordersRes] = await Promise.all([
          api.getAdminSummary(activeToken),
          api.getAdminProducts(activeToken),
          api.getAdminOrders(activeToken),
        ]);
        setSummary(summaryRes.summary);
        setProducts(productsRes.products);
        setOrders(ordersRes.orders);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Error cargando administración.";
        if (msg.toLowerCase().includes("sesión") || msg.toLowerCase().includes("inválida")) {
          handleLogout();
          setAuthError("Tu sesión expiró. Ingresa el PIN nuevamente.");
        } else {
          setDataError(msg);
        }
      } finally {
        setLoadingData(false);
      }
    },
    [handleLogout]
  );

  useEffect(() => {
    if (token) {
      void loadAdminData(token);
    }
  }, [token, loadAdminData]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setLoggingIn(true);
    try {
      const { token: newToken } = await api.adminLogin(pin);
      sessionStorage.setItem(TOKEN_STORAGE_KEY, newToken);
      setToken(newToken);
      setPin("");
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "No se pudo iniciar sesión.");
    } finally {
      setLoggingIn(false);
    }
  }

  function startEdit(product: Product) {
    setEditingId(product.id);
    setFormError(null);
    setForm({
      name: product.name,
      description: product.description,
      category: product.category,
      priceSoles: (product.price_cents / 100).toFixed(2),
      stock: String(product.stock),
      minStock: String(product.min_stock),
      emoji: product.emoji,
      imageUrl: product.image_url,
      active: product.active === 1,
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setFormError(null);

    const parsedPrice = Number(form.priceSoles.replace(",", "."));
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setFormError("Ingresa un precio válido en soles (ej. 4.50).");
      return;
    }

    const payload: ProductInput = {
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category,
      price_cents: Math.round(parsedPrice * 100),
      stock: Number.parseInt(form.stock, 10) || 0,
      min_stock: Number.parseInt(form.minStock, 10) || 0,
      emoji: form.emoji.trim() || "🍬",
      image_url: form.imageUrl.trim(),
      active: form.active,
    };

    setSavingProduct(true);
    try {
      if (editingId) {
        await api.updateProduct(token, editingId, payload);
      } else {
        await api.createProduct(token, payload);
      }
      cancelEdit();
      await loadAdminData(token);
      onCatalogChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar el producto.");
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleAdjustStock(productId: string, delta: number) {
    if (!token) return;
    try {
      await api.adjustStock(token, productId, { delta });
      await loadAdminData(token);
      onCatalogChanged();
    } catch (err) {
      setDataError(err instanceof Error ? err.message : "Error ajustando stock.");
    }
  }

  async function handleDeleteProduct(product: Product) {
    if (!token) return;
    try {
      await api.deleteProduct(token, product.id);
      if (editingId === product.id) cancelEdit();
      await loadAdminData(token);
      onCatalogChanged();
    } catch (err) {
      setDataError(err instanceof Error ? err.message : "Error eliminando producto.");
    }
  }

  async function handleOrderUpdate(
    orderId: string,
    patch: { order_status?: OrderStatus; payment_status?: PaymentStatus }
  ) {
    if (!token) return;
    try {
      await api.updateOrderStatus(token, orderId, patch);
      await loadAdminData(token);
      onCatalogChanged();
    } catch (err) {
      setDataError(err instanceof Error ? err.message : "Error actualizando pedido.");
    }
  }

  if (!token) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-rose-200 bg-white p-8 shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-center text-xl font-extrabold text-slate-900">
          Control de Administración
        </h1>
        <p className="mt-1 text-center text-sm text-slate-500">
          Ingresa tu PIN de administrador para registrar golosinas, gestionar stock y revisar pedidos.
        </p>

        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              PIN de acceso
            </label>
            <input
              type="password"
              required
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-center text-lg tracking-widest outline-none focus:border-rose-500"
            />
          </div>

          {authError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={loggingIn}
            className="w-full rounded-xl bg-rose-600 py-2.5 text-sm font-bold text-white transition hover:bg-rose-700 disabled:opacity-60"
          >
            {loggingIn ? "Verificando..." : "Entrar al panel"}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-slate-400">
          En desarrollo local el PIN se configura en <code>.dev.vars</code> (por defecto{" "}
          <code>1234</code>).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Panel de Administración — Kiosco Cherry
          </h1>
          <p className="text-sm text-slate-500">
            Registro de golosinas y alimentos, control de stock y seguimiento de pagos.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadAdminData(token)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? "animate-spin" : ""}`} />
            Actualizar
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Salir
          </button>
        </div>
      </div>

      {/* Métricas principales */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-rose-100 bg-white p-4">
            <p className="text-xs font-semibold text-slate-500">Ventas registradas</p>
            <p className="mt-1 text-2xl font-extrabold text-rose-600">
              {formatCurrency(summary.revenue_cents)}
            </p>
            <p className="text-xs text-slate-400">{summary.total_orders} pedidos totales</p>
          </div>
          <div className="rounded-2xl border border-rose-100 bg-white p-4">
            <p className="text-xs font-semibold text-slate-500">Pedidos por atender</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {summary.pending_orders}
            </p>
            <p className="text-xs text-slate-400">Nuevos / en preparación</p>
          </div>
          <div className="rounded-2xl border border-rose-100 bg-white p-4">
            <p className="text-xs font-semibold text-slate-500">Productos activos</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {summary.active_products}
            </p>
            <p className="text-xs text-slate-400">de {summary.total_products} registrados</p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
            <p className="flex items-center gap-1 text-xs font-semibold text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5" />
              Alertas de stock
            </p>
            <p className="mt-1 text-2xl font-extrabold text-amber-900">
              {summary.low_stock_count + summary.out_of_stock_count}
            </p>
            <p className="text-xs text-amber-700">
              {summary.out_of_stock_count} agotados · {summary.low_stock_count} stock bajo
            </p>
          </div>
        </div>
      )}

      {dataError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {dataError}
        </div>
      )}

      {/* Pestañas */}
      <div className="flex gap-2 border-b border-rose-100 pb-2">
        <button
          type="button"
          onClick={() => setTab("inventario")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
            tab === "inventario"
              ? "bg-rose-600 text-white"
              : "bg-white text-slate-600 hover:bg-rose-50"
          }`}
        >
          <Package className="h-4 w-4" />
          Golosinas y Stock ({products.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("pedidos")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
            tab === "pedidos"
              ? "bg-rose-600 text-white"
              : "bg-white text-slate-600 hover:bg-rose-50"
          }`}
        >
          <ClipboardList className="h-4 w-4" />
          Pedidos y Pagos ({orders.length})
        </button>
      </div>

      {tab === "inventario" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Formulario de registro / edición */}
          <form
            onSubmit={handleSaveProduct}
            className="h-fit space-y-3 rounded-2xl border border-rose-100 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingId ? "Editar producto" : "Registrar golosina / alimento"}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="text-xs font-semibold text-rose-600 hover:underline"
                >
                  Cancelar
                </button>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Nombre *</label>
              <input
                type="text"
                required
                minLength={2}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ej. Gomitas de Cereza"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Categoría</label>
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, category: e.target.value as ProductCategory }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-500"
                >
                  {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Emoji</label>
                <input
                  type="text"
                  value={form.emoji}
                  onChange={(e) => setForm((f) => ({ ...f, emoji: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-center text-sm outline-none focus:border-rose-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Precio (S/)
                </label>
                <input
                  type="number"
                  step="0.10"
                  min="0"
                  required
                  value={form.priceSoles}
                  onChange={(e) => setForm((f) => ({ ...f, priceSoles: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Stock</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={form.stock}
                  onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Stock mín.
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={form.minStock}
                  onChange={(e) => setForm((f) => ({ ...f, minStock: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Descripción</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Presentación, peso o sabor..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-500"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                className="rounded text-rose-600"
              />
              Visible en la tienda en línea
            </label>

            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                {formError}
              </div>
            )}

            <button
              type="submit"
              disabled={savingProduct}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {savingProduct
                ? "Guardando..."
                : editingId
                  ? "Guardar cambios"
                  : "Registrar producto"}
            </button>
          </form>

          {/* Tabla de control de stock */}
          <div className="space-y-3 lg:col-span-2">
            {products.map((product) => {
              const isLow = product.stock <= product.min_stock;
              return (
                <div
                  key={product.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border bg-white p-4 sm:flex-row sm:items-center ${
                    product.active === 0 ? "border-slate-200 opacity-60" : "border-rose-100"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-2xl">
                      {product.emoji}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900">{product.name}</h3>
                        {product.active === 0 && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            OCULTO
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {CATEGORY_LABELS[product.category]} · {formatCurrency(product.price_cents)} ·{" "}
                        <span className={isLow ? "font-bold text-amber-700" : "text-emerald-700"}>
                          Stock: {product.stock}
                        </span>{" "}
                        (mín. {product.min_stock})
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={product.stock <= 0}
                      onClick={() => handleAdjustStock(product.id, -1)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      -1
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(product.id, 1)}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(product.id, 5)}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                    >
                      +5
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(product)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                      title="Editar"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(product)}
                      className="rounded-lg border border-red-100 p-1.5 text-red-600 hover:bg-red-50"
                      title="Eliminar o archivar"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <div className="rounded-2xl border border-rose-100 bg-white p-10 text-center text-sm text-slate-500">
              Aún no hay pedidos registrados.
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="rounded-2xl border border-rose-100 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-rose-100 px-2.5 py-1 font-mono text-xs font-bold text-rose-800">
                        {order.order_code}
                      </span>
                      <span className="font-bold text-slate-900">{order.customer_name}</span>
                      <span className="text-xs text-slate-500">{order.customer_contact}</span>
                    </div>
                    {order.delivery_note && (
                      <p className="mt-1 text-xs text-slate-600">Nota: {order.delivery_note}</p>
                    )}
                    <p className="mt-1 text-xs text-slate-400">
                      {PAYMENT_METHOD_LABELS[order.payment_method]} · {order.created_at}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={order.payment_status}
                      onChange={(e) =>
                        handleOrderUpdate(order.id, {
                          payment_status: e.target.value as PaymentStatus,
                        })
                      }
                      className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {Object.entries(PAYMENT_STATUS_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          Pago: {label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={order.order_status}
                      onChange={(e) =>
                        handleOrderUpdate(order.id, {
                          order_status: e.target.value as OrderStatus,
                        })
                      }
                      className="rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-900"
                    >
                      {Object.entries(ORDER_STATUS_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          Estado: {label}
                        </option>
                      ))}
                    </select>

                    <span className="ml-2 text-base font-extrabold text-rose-600">
                      {formatCurrency(order.total_cents)}
                    </span>
                  </div>
                </div>

                {order.items && order.items.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    {order.items.map((item) => (
                      <span
                        key={item.id}
                        className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                      >
                        {item.quantity}x {item.product_name} ({formatCurrency(item.subtotal_cents)})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
