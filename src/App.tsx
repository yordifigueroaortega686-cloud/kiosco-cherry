import { useCallback, useEffect, useMemo, useState } from "react";
import { ShieldCheck, ShoppingCart, Store } from "lucide-react";
import { api } from "./api";
import { AdminPanel } from "./components/AdminPanel";
import { AssistantWidget } from "./components/AssistantWidget";
import { CartDrawer, type CartEntry } from "./components/CartDrawer";
import { Storefront } from "./components/Storefront";
import type { Order, Product } from "./shared/types";

export function App() {
  const [view, setView] = useState<"store" | "admin">("store");
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState("todas");
  const [searchQuery, setSearchQuery] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [cartMap, setCartMap] = useState<Record<string, number>>({});
  const [lastOrder, setLastOrder] = useState<Order | null>(null);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { products: list } = await api.getProducts(selectedCategory, searchQuery);
      setProducts(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error cargando el catálogo.");
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, searchQuery]);

  useEffect(() => {
    void fetchProducts();
  }, [fetchProducts]);

  // Mantener un índice de todos los productos vistos para el carrito
  const [catalogIndex, setCatalogIndex] = useState<Record<string, Product>>({});
  useEffect(() => {
    setCatalogIndex((prev) => {
      const next = { ...prev };
      for (const p of products) {
        next[p.id] = p;
      }
      return next;
    });
  }, [products]);

  const cartItems: CartEntry[] = useMemo(() => {
    return Object.entries(cartMap)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const product = catalogIndex[id];
        return product ? { product, quantity: qty } : null;
      })
      .filter((x): x is CartEntry => x !== null);
  }, [cartMap, catalogIndex]);

  const totalUnits = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  function addToCart(product: Product, quantity = 1) {
    setCartMap((prev) => {
      const current = prev[product.id] ?? 0;
      const next = Math.min(current + quantity, product.stock);
      if (next <= current) return prev;
      return { ...prev, [product.id]: next };
    });
  }

  function decrementFromCart(productId: string) {
    setCartMap((prev) => {
      const current = prev[productId] ?? 0;
      if (current <= 1) {
        const next = { ...prev };
        delete next[productId];
        return next;
      }
      return { ...prev, [productId]: current - 1 };
    });
  }

  function removeFromCart(productId: string) {
    setCartMap((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  }

  function handleOrderCompleted(order: Order) {
    setCartMap({});
    setLastOrder(order);
    void fetchProducts();
  }

  return (
    <div className="min-h-screen bg-rose-50/40 text-slate-900">
      <header className="sticky top-0 z-40 border-b border-rose-100 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setView("store")}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-600 text-xl shadow-xs">
              🍒
            </span>
            <div>
              <span className="block text-base font-extrabold tracking-tight text-slate-900">
                Kiosco Cherry
              </span>
              <span className="block text-[11px] font-medium text-rose-600">
                Golosinas & Alimentos Online
              </span>
            </div>
          </button>

          <nav className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setView("store")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                view === "store"
                  ? "bg-rose-100 text-rose-800"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Store className="h-4 w-4" />
              Tienda
            </button>

            <button
              type="button"
              onClick={() => setView("admin")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                view === "admin"
                  ? "bg-rose-100 text-rose-800"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              Admin
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative inline-flex items-center gap-2 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700"
            >
              <ShoppingCart className="h-4 w-4" />
              <span className="hidden sm:inline">Carrito</span>
              {totalUnits > 0 && (
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[11px] font-extrabold text-rose-700">
                  {totalUnits}
                </span>
              )}
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {lastOrder && view === "store" && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
            <span>
              Último pedido registrado: <strong>{lastOrder.order_code}</strong> (
              {lastOrder.customer_name}).
            </span>
            <button
              type="button"
              onClick={() => setLastOrder(null)}
              className="font-bold text-emerald-900 underline"
            >
              Ocultar
            </button>
          </div>
        )}

        {view === "store" ? (
          <Storefront
            products={products}
            loading={loading}
            error={error}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            cartQuantities={cartMap}
            onAddToCart={addToCart}
            onDecrementFromCart={decrementFromCart}
          />
        ) : (
          <AdminPanel onCatalogChanged={() => void fetchProducts()} />
        )}
      </main>

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cartItems}
        onAdd={addToCart}
        onDecrement={decrementFromCart}
        onRemove={removeFromCart}
        onOrderCompleted={handleOrderCompleted}
      />

      {view === "store" && (
        <AssistantWidget productsById={catalogIndex} onAddProduct={addToCart} />
      )}
    </div>
  );
}

export default App;
