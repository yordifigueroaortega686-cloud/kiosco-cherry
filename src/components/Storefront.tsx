import { Mic, MicOff, Minus, Plus, Search, ShoppingBag, Sparkles } from "lucide-react";
import { useVoiceInput } from "../hooks/useVoiceInput";
import {
  CATEGORY_LABELS,
  formatCurrency,
  type Product,
  type ProductCategory,
} from "../shared/types";

interface StorefrontProps {
  products: Product[];
  loading: boolean;
  error: string | null;
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  cartQuantities: Record<string, number>;
  onAddToCart: (product: Product) => void;
  onDecrementFromCart: (productId: string) => void;
}

const CATEGORIES: Array<{ key: "todas" | ProductCategory; label: string }> = [
  { key: "todas", label: "Todo" },
  { key: "golosinas", label: CATEGORY_LABELS.golosinas },
  { key: "chocolates", label: CATEGORY_LABELS.chocolates },
  { key: "snacks", label: CATEGORY_LABELS.snacks },
  { key: "bebidas", label: CATEGORY_LABELS.bebidas },
  { key: "alimentos", label: CATEGORY_LABELS.alimentos },
];

export function Storefront({
  products,
  loading,
  error,
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  cartQuantities,
  onAddToCart,
  onDecrementFromCart,
}: StorefrontProps) {
  const { supported: voiceSupported, listening, voiceError, toggleListening } = useVoiceInput(
    (transcript) => onSearchChange(transcript)
  );

  return (
    <div className="space-y-6">
      {/* Banner Kiosco Cherry */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-rose-600 via-rose-500 to-pink-500 p-6 text-white shadow-lg shadow-rose-200 sm:p-8">
        <div className="relative z-10 max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5" />
            Pedidos en línea al instante
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
            Tus golosinas y antojos favoritos, listos para llevar
          </h1>
          <p className="text-sm text-rose-50 sm:text-base">
            Explora el catálogo con stock en tiempo real, arma tu carrito y elige tu método de pago favorito.
          </p>
        </div>
        <div className="pointer-events-none absolute -right-4 -bottom-4 text-8xl opacity-20 select-none sm:text-9xl">
          🍒
        </div>
      </section>

      {/* Buscador y filtros */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex-1 sm:max-w-sm">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={
                listening ? "Escuchando tu voz..." : "Buscar gomitas, chocolates, bebidas..."
              }
              className={`w-full rounded-xl border border-rose-200 bg-white py-2.5 pl-10 text-sm text-slate-900 shadow-xs transition outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-200 ${
                voiceSupported ? "pr-11" : "pr-4"
              }`}
            />
            {voiceSupported && (
              <button
                type="button"
                onClick={toggleListening}
                title={listening ? "Detener búsqueda por voz" : "Buscar por voz"}
                aria-label={listening ? "Detener búsqueda por voz" : "Buscar por voz"}
                className={`absolute top-1/2 right-2 -translate-y-1/2 rounded-lg p-1.5 transition ${
                  listening
                    ? "animate-pulse bg-rose-600 text-white"
                    : "text-rose-600 hover:bg-rose-50"
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}
          </div>
          {voiceError && (
            <p className="mt-1 text-xs text-red-600">{voiceError}</p>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => onSelectCategory(cat.key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-rose-600 text-white shadow-xs"
                    : "border border-rose-200 bg-white text-slate-700 hover:border-rose-300 hover:bg-rose-50"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-56 animate-pulse rounded-2xl border border-rose-100 bg-white p-4"
            />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-rose-100 bg-white p-10 text-center">
          <p className="text-3xl">🍬</p>
          <p className="mt-2 font-semibold text-slate-800">No hay productos que coincidan</p>
          <p className="text-sm text-slate-500">
            Prueba otra categoría o limpia el filtro de búsqueda.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => {
            const inCart = cartQuantities[product.id] ?? 0;
            const outOfStock = product.stock <= 0;
            const lowStock = product.stock > 0 && product.stock <= product.min_stock;
            const maxReached = inCart >= product.stock;

            return (
              <article
                key={product.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-xs transition hover:shadow-md ${
                  outOfStock ? "border-slate-200 opacity-75" : "border-rose-100"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-rose-50 text-3xl">
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={product.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span>{product.emoji}</span>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                        {CATEGORY_LABELS[product.category]}
                      </span>
                      {outOfStock ? (
                        <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                          Agotado
                        </span>
                      ) : lowStock ? (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          ¡Quedan {product.stock}!
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-emerald-700">
                          Stock: {product.stock}
                        </span>
                      )}
                    </div>
                  </div>

                  <h2 className="mt-3 text-base font-bold text-slate-900">{product.name}</h2>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                    {product.description || "Producto fresco de Kiosco Cherry."}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-rose-50 pt-3">
                  <span className="text-lg font-extrabold text-rose-600">
                    {formatCurrency(product.price_cents)}
                  </span>

                  {inCart === 0 ? (
                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={() => onAddToCart(product)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      {outOfStock ? "Sin stock" : "Agregar"}
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-2 py-1">
                      <button
                        type="button"
                        onClick={() => onDecrementFromCart(product.id)}
                        className="rounded-lg p-1 text-rose-700 hover:bg-rose-100"
                        aria-label="Quitar uno"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-5 text-center text-xs font-bold text-rose-900">
                        {inCart}
                      </span>
                      <button
                        type="button"
                        disabled={maxReached}
                        onClick={() => onAddToCart(product)}
                        className="rounded-lg p-1 text-rose-700 hover:bg-rose-100 disabled:opacity-40"
                        aria-label="Agregar uno"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
