-- Kiosco Cherry: Esquema inicial para Cloudflare D1 (SQLite)

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK (category IN ('golosinas', 'chocolates', 'snacks', 'bebidas', 'alimentos')),
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  min_stock INTEGER NOT NULL DEFAULT 5 CHECK (min_stock >= 0),
  emoji TEXT NOT NULL DEFAULT '🍬',
  image_url TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_code TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  customer_contact TEXT NOT NULL DEFAULT '',
  delivery_note TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL CHECK (payment_method IN ('efectivo', 'yape_plin', 'tarjeta')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('pendiente', 'pagado', 'fallido', 'reembolsado')),
  order_status TEXT NOT NULL CHECK (order_status IN ('nuevo', 'preparando', 'listo', 'entregado', 'cancelado')),
  total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  subtotal_cents INTEGER NOT NULL CHECK (subtotal_cents >= 0),
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);

-- Catálogo inicial de prueba para Kiosco Cherry
INSERT OR IGNORE INTO products (id, name, description, category, price_cents, stock, min_stock, emoji, active) VALUES
  ('prod-gomitas-cherry', 'Gomitas Cherry Ácidas', 'Bolsa de 100g con sabor cereza intensa y azúcar ácido.', 'golosinas', 450, 28, 6, '🍒', 1),
  ('prod-choc-avellana', 'Tableta Chocolate & Avellana', 'Chocolate con leche 70g con trozos crocantes de avellana.', 'chocolates', 650, 16, 5, '🍫', 1),
  ('prod-papas-clasicas', 'Papas Fritas Artesanales', 'Bolsa crocante 85g con sal marina.', 'snacks', 500, 22, 6, '🥔', 1),
  ('prod-paleta-fresa', 'Paleta Doble Frutal', 'Caramelo macizo sabor fresa y cereza con centro masticable.', 'golosinas', 200, 45, 10, '🍭', 1),
  ('prod-jugo-durazno', 'Néctar de Durazno 350ml', 'Botella fría lista para llevar, sin conservantes añadidos.', 'bebidas', 400, 18, 5, '🧃', 1),
  ('prod-sandwich-pollo', 'Sándwich Mixto Especial', 'Pan brioche suave con jamón artesanal y queso fundido.', 'alimentos', 950, 10, 4, '🥪', 1),
  ('prod-empanada-carne', 'Empanada Horneada Clásica', 'Masa dorada rellena de carne sazonada al estilo casero.', 'alimentos', 600, 4, 5, '🥟', 1),
  ('prod-agua-gas', 'Agua Mineral con Gas 500ml', 'Botella refrescante bien helada.', 'bebidas', 300, 30, 8, '💧', 1);
