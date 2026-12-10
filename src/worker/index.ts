import { Hono } from "hono";
import {
  CATEGORY_LABELS,
  formatCurrency,
  type AdminSummary,
  type AssistantResponse,
  type AssistantSuggestedItem,
  type CreateOrderPayload,
  type Order,
  type OrderItem,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type Product,
  type ProductCategory,
  type ProductInput,
} from "../shared/types";

type AppContext = {
  Bindings: Env;
};

const app = new Hono<AppContext>();

const VALID_CATEGORIES = new Set<string>(Object.keys(CATEGORY_LABELS));
const VALID_PAYMENT_METHODS = new Set<string>(["efectivo", "yape_plin", "tarjeta"]);
const VALID_ORDER_STATUSES = new Set<string>(["nuevo", "preparando", "listo", "entregado", "cancelado"]);
const VALID_PAYMENT_STATUSES = new Set<string>(["pendiente", "pagado", "fallido", "reembolsado"]);

function logEvent(level: "info" | "error", event: string, data: Record<string, unknown> = {}) {
  const payload = JSON.stringify({
    level,
    event,
    timestamp: new Date().toISOString(),
    ...data,
  });
  if (level === "error") {
    console.error(payload);
  } else {
    console.log(payload);
  }
}

async function hmacSign(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function constantTimeEqual(secret: string, a: string, b: string): Promise<boolean> {
  // Compare fixed-length SHA-256 HMAC digests so lengths never leak
  const [da, db] = await Promise.all([hmacSign(secret, a), hmacSign(secret, b)]);
  let diff = 0;
  for (let i = 0; i < da.length; i++) {
    diff |= da.charCodeAt(i) ^ db.charCodeAt(i);
  }
  return diff === 0;
}

async function createAdminToken(secret: string): Promise<string> {
  const exp = Date.now() + 1000 * 60 * 60 * 12; // 12 horas
  const nonceBytes = new Uint8Array(12);
  crypto.getRandomValues(nonceBytes);
  const nonce = Array.from(nonceBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const payload = `${exp}.${nonce}`;
  const sig = await hmacSign(secret, payload);
  return `${payload}.${sig}`;
}

async function verifyAdminToken(secret: string, token: string): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expStr, nonce, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const expectedSig = await hmacSign(secret, `${expStr}.${nonce}`);
  return constantTimeEqual(secret, sig, expectedSig);
}

function getSecretKey(env: Env): string | null {
  const secret = env.SESSION_SECRET || env.ADMIN_PIN;
  return secret && secret.length > 0 ? secret : null;
}

async function requireAdmin(env: Env, authHeader: string | undefined): Promise<{ ok: true } | { ok: false; status: 401 | 503; error: string }> {
  if (!env.ADMIN_PIN) {
    return {
      ok: false,
      status: 503,
      error: "ADMIN_PIN no configurado. Configura .dev.vars en local o `wrangler secret put ADMIN_PIN` en producción.",
    };
  }
  const secret = getSecretKey(env);
  if (!secret) {
    return { ok: false, status: 503, error: "SESSION_SECRET no configurado." };
  }
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return { ok: false, status: 401, error: "Se requiere sesión de administrador." };
  }
  const token = authHeader.slice("Bearer ".length).trim();
  const valid = await verifyAdminToken(secret, token);
  if (!valid) {
    return { ok: false, status: 401, error: "Sesión de administrador inválida o expirada." };
  }
  return { ok: true };
}

function generateOrderCode(): string {
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  return `KCH-${hex}`;
}

function sanitizeProductInput(raw: Partial<ProductInput>): { data?: ProductInput; error?: string } {
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (name.length < 2 || name.length > 80) {
    return { error: "El nombre del producto debe tener entre 2 y 80 caracteres." };
  }
  const description = typeof raw.description === "string" ? raw.description.trim().slice(0, 240) : "";
  const category = typeof raw.category === "string" && VALID_CATEGORIES.has(raw.category)
    ? (raw.category as ProductCategory)
    : null;
  if (!category) {
    return { error: "Categoría inválida." };
  }
  const price_cents = Number(raw.price_cents);
  if (!Number.isInteger(price_cents) || price_cents < 0 || price_cents > 1_000_000) {
    return { error: "El precio en céntimos debe ser un entero positivo." };
  }
  const stock = Number(raw.stock);
  if (!Number.isInteger(stock) || stock < 0 || stock > 100_000) {
    return { error: "El stock debe ser un entero mayor o igual a 0." };
  }
  const min_stock = Number(raw.min_stock ?? 5);
  if (!Number.isInteger(min_stock) || min_stock < 0 || min_stock > 10_000) {
    return { error: "El stock mínimo debe ser un entero mayor o igual a 0." };
  }
  const emoji = typeof raw.emoji === "string" && raw.emoji.trim().length > 0
    ? raw.emoji.trim().slice(0, 8)
    : "🍬";
  const image_url = typeof raw.image_url === "string" ? raw.image_url.trim().slice(0, 300) : "";
  const active = raw.active === undefined ? true : Boolean(raw.active);

  return {
    data: {
      name,
      description,
      category,
      price_cents,
      stock,
      min_stock,
      emoji,
      image_url,
      active,
    },
  };
}

// Salud del servicio
app.get("/api/health", async (c) => {
  try {
    await c.env.DB.prepare("SELECT 1").first();
    return c.json({
      ok: true,
      app: c.env.APP_NAME ?? "Kiosco Cherry",
      runtime: "cloudflare-workers",
    });
  } catch (err) {
    logEvent("error", "health_check_failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return c.json({ ok: false, error: "Error conectando con Cloudflare D1" }, 500);
  }
});

// Catálogo público (solo productos activos, con filtros opcionales)
app.get("/api/products", async (c) => {
  const category = c.req.query("category");
  const search = (c.req.query("q") ?? "").trim().toLowerCase();

  let query = "SELECT * FROM products WHERE active = 1";
  const params: unknown[] = [];

  if (category && category !== "todas" && VALID_CATEGORIES.has(category)) {
    query += " AND category = ?";
    params.push(category);
  }
  if (search) {
    query += " AND (LOWER(name) LIKE ? OR LOWER(description) LIKE ?)";
    params.push(`%${search}%`, `%${search}%`);
  }
  query += " ORDER BY category ASC, name ASC";

  const result = await c.env.DB.prepare(query).bind(...params).all<Product>();
  return c.json({ products: result.results });
});

function buildFallbackAssistantReply(query: string, available: Product[]): AssistantResponse {
  const normalized = query.toLowerCase();
  const tokens = normalized
    .split(/\s+/)
    .map((t) => t.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((t) => t.length >= 3);

  const scored = available
    .map((p) => {
      const hay = `${p.name} ${p.description} ${p.category}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 2;
      }
      if (normalized.includes("dulce") && (p.category === "golosinas" || p.category === "chocolates")) {
        score += 2;
      }
      if (normalized.includes("salado") && (p.category === "snacks" || p.category === "alimentos")) {
        score += 2;
      }
      if ((normalized.includes("tomar") || normalized.includes("sed") || normalized.includes("bebida")) && p.category === "bebidas") {
        score += 2;
      }
      if (normalized.includes("combo")) {
        score += 1;
      }
      return { p, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const picks = (scored.length > 0 ? scored.map((s) => s.p) : available).slice(0, 3);
  const items: AssistantSuggestedItem[] = picks.map((p) => ({
    product_id: p.id,
    name: p.name,
    emoji: p.emoji,
    price_cents: p.price_cents,
    stock: p.stock,
    quantity: 1,
  }));

  const summaryList = items
    .map((i) => `${i.emoji} ${i.name} (${formatCurrency(i.price_cents)})`)
    .join(", ");

  return {
    reply:
      items.length > 0
        ? `Te recomiendo estas opciones con stock disponible en Kiosco Cherry: ${summaryList}. Puedes agregarlas directo al carrito.`
        : "Por ahora no tenemos productos con stock disponible para esa solicitud.",
    items,
    source: "catalog-fallback",
  };
}

function extractAssistantJson(rawText: string): { reply?: string; items?: Array<{ product_id?: string; quantity?: number }> } | null {
  const cleaned = rawText
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as {
      reply?: string;
      items?: Array<{ product_id?: string; quantity?: number }>;
    };
  } catch {
    return null;
  }
}

// Agente de IA (Cloudflare Workers AI + catálogo en D1)
app.post("/api/assistant", async (c) => {
  let body: { message?: string };
  try {
    body = await c.req.json<{ message?: string }>();
  } catch {
    return c.json({ error: "Cuerpo JSON inválido." }, 400);
  }

  const userMessage = typeof body.message === "string" ? body.message.trim() : "";
  if (userMessage.length < 2 || userMessage.length > 400) {
    return c.json({ error: "Escribe o dicta una consulta entre 2 y 400 caracteres." }, 400);
  }

  const { results: available } = await c.env.DB.prepare(
    "SELECT * FROM products WHERE active = 1 AND stock > 0 ORDER BY category ASC, name ASC"
  ).all<Product>();

  if (available.length === 0) {
    return c.json<AssistantResponse>({
      reply: "En este momento no tenemos productos en stock.",
      items: [],
      source: "catalog-fallback",
    });
  }

  const catalogMap = new Map(available.map((p) => [p.id, p]));
  const catalogContext = available.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    price_soles: Number((p.price_cents / 100).toFixed(2)),
    stock: p.stock,
    description: p.description,
  }));

  try {
    const aiResult = (await c.env.AI.run("@cf/meta/llama-3.1-8b-instruct-fp8", {
      messages: [
        {
          role: "system",
          content:
            "Eres Cherry Bot, asistente amigable de la tienda en línea Kiosco Cherry (moneda: soles S/). " +
            "Responde SIEMPRE en español breve y natural. " +
            "Usa SOLO productos del catálogo JSON provisto (respetando stock y precios exactos). " +
            'Devuelve EXCLUSIVAMENTE un JSON válido con esta forma: {"reply":"texto corto para el cliente","items":[{"product_id":"id-exacto","quantity":1}]}. ' +
            "Sugiere máximo 4 productos relevantes.",
        },
        {
          role: "user",
          content: `Catálogo disponible:\n${JSON.stringify(catalogContext)}\n\nPedido o pregunta del cliente:\n${userMessage}`,
        },
      ],
      max_tokens: 350,
      temperature: 0.2,
    })) as { response?: string };

    const rawText = typeof aiResult?.response === "string" ? aiResult.response : "";
    const parsed = extractAssistantJson(rawText);

    if (parsed && typeof parsed.reply === "string" && parsed.reply.trim().length > 0) {
      const seen = new Set<string>();
      const verifiedItems: AssistantSuggestedItem[] = [];
      for (const item of parsed.items ?? []) {
        if (!item?.product_id || seen.has(item.product_id)) continue;
        const realProduct = catalogMap.get(item.product_id);
        if (!realProduct) continue;
        seen.add(realProduct.id);
        const qty = Number.isInteger(item.quantity) && (item.quantity ?? 0) > 0
          ? Math.min(item.quantity as number, realProduct.stock, 10)
          : 1;
        verifiedItems.push({
          product_id: realProduct.id,
          name: realProduct.name,
          emoji: realProduct.emoji,
          price_cents: realProduct.price_cents,
          stock: realProduct.stock,
          quantity: qty,
        });
      }

      logEvent("info", "assistant_workers_ai_ok", {
        suggestedCount: verifiedItems.length,
      });

      return c.json<AssistantResponse>({
        reply: parsed.reply.trim(),
        items: verifiedItems,
        source: "workers-ai",
      });
    }

    logEvent("info", "assistant_unparsed_fallback", {});
    return c.json<AssistantResponse>(buildFallbackAssistantReply(userMessage, available));
  } catch (err) {
    logEvent("error", "assistant_workers_ai_error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return c.json<AssistantResponse>(buildFallbackAssistantReply(userMessage, available));
  }
});

// Crear pedido online + validar y descontar stock en D1
app.post("/api/orders", async (c) => {
  let body: Partial<CreateOrderPayload>;
  try {
    body = await c.req.json<Partial<CreateOrderPayload>>();
  } catch {
    return c.json({ error: "Cuerpo JSON inválido." }, 400);
  }

  const customerName = typeof body.customer_name === "string" ? body.customer_name.trim() : "";
  if (customerName.length < 2 || customerName.length > 80) {
    return c.json({ error: "Ingresa tu nombre completo (mínimo 2 caracteres)." }, 400);
  }
  const customerContact = typeof body.customer_contact === "string" ? body.customer_contact.trim().slice(0, 80) : "";
  if (customerContact.length < 4) {
    return c.json({ error: "Ingresa un teléfono o correo de contacto válido." }, 400);
  }
  const deliveryNote = typeof body.delivery_note === "string" ? body.delivery_note.trim().slice(0, 200) : "";

  const paymentMethod = typeof body.payment_method === "string" && VALID_PAYMENT_METHODS.has(body.payment_method)
    ? (body.payment_method as PaymentMethod)
    : null;
  if (!paymentMethod) {
    return c.json({ error: "Método de pago no soportado." }, 400);
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return c.json({ error: "Tu carrito está vacío." }, 400);
  }

  // Consolidar cantidades repetidas por product_id
  const qtyByProduct = new Map<string, number>();
  for (const item of body.items) {
    if (!item || typeof item.product_id !== "string" || !Number.isInteger(item.quantity) || item.quantity <= 0 || item.quantity > 99) {
      return c.json({ error: "Ítem de carrito inválido." }, 400);
    }
    qtyByProduct.set(item.product_id, (qtyByProduct.get(item.product_id) ?? 0) + item.quantity);
  }

  const productIds = Array.from(qtyByProduct.keys());
  const placeholders = productIds.map(() => "?").join(",");
  const { results: dbProducts } = await c.env.DB.prepare(
    `SELECT * FROM products WHERE id IN (${placeholders}) AND active = 1`
  )
    .bind(...productIds)
    .all<Product>();

  const productMap = new Map(dbProducts.map((p) => [p.id, p]));
  const preparedItems: Array<{
    product: Product;
    quantity: number;
    subtotal_cents: number;
  }> = [];

  let totalCents = 0;
  for (const [productId, quantity] of qtyByProduct.entries()) {
    const product = productMap.get(productId);
    if (!product) {
      return c.json({ error: `El producto ${productId} ya no está disponible.` }, 400);
    }
    if (product.stock < quantity) {
      return c.json(
        {
          error: `Stock insuficiente para "${product.name}". Disponible: ${product.stock}.`,
        },
        409
      );
    }
    const subtotal_cents = product.price_cents * quantity;
    totalCents += subtotal_cents;
    preparedItems.push({ product, quantity, subtotal_cents });
  }

  const orderId = crypto.randomUUID();
  const orderCode = generateOrderCode();
  const paymentStatus: PaymentStatus = paymentMethod === "efectivo" ? "pendiente" : "pagado";
  const orderStatus: OrderStatus = "nuevo";

  // Descuento atómico por producto (guardando qué productos ya descontaron para revertir si uno falla en concurrencia)
  const deducted: Array<{ id: string; quantity: number }> = [];
  try {
    for (const item of preparedItems) {
      const updateRes = await c.env.DB.prepare(
        "UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ? AND active = 1 AND stock >= ?"
      )
        .bind(item.quantity, item.product.id, item.quantity)
        .run();

      if (!updateRes.meta.changes || updateRes.meta.changes < 1) {
        // Revertir descuentos previos en caso de condición de carrera
        for (const prev of deducted) {
          await c.env.DB.prepare(
            "UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?"
          )
            .bind(prev.quantity, prev.id)
            .run();
        }
        return c.json(
          { error: `Stock insuficiente para "${item.product.name}" por compra simultánea. Intenta de nuevo.` },
          409
        );
      }
      deducted.push({ id: item.product.id, quantity: item.quantity });
    }

    const statements = [
      c.env.DB.prepare(
        `INSERT INTO orders (
          id, order_code, customer_name, customer_contact, delivery_note,
          payment_method, payment_status, order_status, total_cents
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        orderId,
        orderCode,
        customerName,
        customerContact,
        deliveryNote,
        paymentMethod,
        paymentStatus,
        orderStatus,
        totalCents
      ),
      ...preparedItems.map((item) =>
        c.env.DB.prepare(
          `INSERT INTO order_items (
            id, order_id, product_id, product_name, unit_price_cents, quantity, subtotal_cents
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          crypto.randomUUID(),
          orderId,
          item.product.id,
          item.product.name,
          item.product.price_cents,
          item.quantity,
          item.subtotal_cents
        )
      ),
    ];

    await c.env.DB.batch(statements);
  } catch (err) {
    // Revertir stock si falló la creación de la orden
    for (const prev of deducted) {
      await c.env.DB.prepare(
        "UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?"
      )
        .bind(prev.quantity, prev.id)
        .run();
    }
    logEvent("error", "order_creation_failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return c.json({ error: "No se pudo registrar el pedido. Intenta nuevamente." }, 500);
  }

  const createdOrder = await c.env.DB.prepare("SELECT * FROM orders WHERE id = ?")
    .bind(orderId)
    .first<Order>();
  const { results: createdItems } = await c.env.DB.prepare(
    "SELECT * FROM order_items WHERE order_id = ?"
  )
    .bind(orderId)
    .all<OrderItem>();

  logEvent("info", "order_created", {
    orderId,
    orderCode,
    paymentMethod,
    paymentStatus,
    totalCents,
    itemCount: preparedItems.length,
  });

  return c.json(
    {
      order: {
        ...createdOrder,
        items: createdItems,
      },
    },
    201
  );
});

// Login de administrador con PIN (usando comparación en tiempo constante)
app.post("/api/admin/login", async (c) => {
  if (!c.env.ADMIN_PIN) {
    return c.json(
      {
        error: "ADMIN_PIN no configurado. Copia .dev.vars.example a .dev.vars o define el secret en Cloudflare.",
      },
      503
    );
  }
  const secret = getSecretKey(c.env);
  if (!secret) {
    return c.json({ error: "SESSION_SECRET no configurado." }, 503);
  }

  let body: { pin?: string };
  try {
    body = await c.req.json<{ pin?: string }>();
  } catch {
    return c.json({ error: "JSON inválido." }, 400);
  }

  const pin = typeof body.pin === "string" ? body.pin.trim() : "";
  if (!pin) {
    return c.json({ error: "Ingresa el PIN de administración." }, 400);
  }

  const match = await constantTimeEqual(secret, pin, c.env.ADMIN_PIN);
  if (!match) {
    logEvent("info", "admin_login_rejected", {});
    return c.json({ error: "PIN incorrecto." }, 401);
  }

  const token = await createAdminToken(secret);
  logEvent("info", "admin_login_success", {});
  return c.json({ token });
});

// Middleware inline para rutas /api/admin/* (excepto login)
app.use("/api/admin/*", async (c, next) => {
  if (c.req.path === "/api/admin/login") {
    return next();
  }
  const auth = await requireAdmin(c.env, c.req.header("Authorization"));
  if (!auth.ok) {
    return c.json({ error: auth.error }, auth.status);
  }
  return next();
});

// Resumen del panel de administración
app.get("/api/admin/summary", async (c) => {
  const productStats = await c.env.DB.prepare(
    `SELECT
      COUNT(*) AS total_products,
      SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS active_products,
      SUM(CASE WHEN active = 1 AND stock > 0 AND stock <= min_stock THEN 1 ELSE 0 END) AS low_stock_count,
      SUM(CASE WHEN active = 1 AND stock = 0 THEN 1 ELSE 0 END) AS out_of_stock_count
    FROM products`
  ).first<{
    total_products: number;
    active_products: number;
    low_stock_count: number;
    out_of_stock_count: number;
  }>();

  const orderStats = await c.env.DB.prepare(
    `SELECT
      COUNT(*) AS total_orders,
      SUM(CASE WHEN order_status IN ('nuevo', 'preparando', 'listo') THEN 1 ELSE 0 END) AS pending_orders,
      COALESCE(SUM(CASE WHEN order_status != 'cancelado' THEN total_cents ELSE 0 END), 0) AS revenue_cents
    FROM orders`
  ).first<{
    total_orders: number;
    pending_orders: number;
    revenue_cents: number;
  }>();

  const summary: AdminSummary = {
    total_products: productStats?.total_products ?? 0,
    active_products: productStats?.active_products ?? 0,
    low_stock_count: productStats?.low_stock_count ?? 0,
    out_of_stock_count: productStats?.out_of_stock_count ?? 0,
    total_orders: orderStats?.total_orders ?? 0,
    pending_orders: orderStats?.pending_orders ?? 0,
    revenue_cents: orderStats?.revenue_cents ?? 0,
  };

  return c.json({ summary });
});

// Listar todos los productos (incluye inactivos) para admin
app.get("/api/admin/products", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM products ORDER BY active DESC, stock ASC, name ASC"
  ).all<Product>();
  return c.json({ products: results });
});

// Registrar nueva golosina o alimento
app.post("/api/admin/products", async (c) => {
  let body: Partial<ProductInput>;
  try {
    body = await c.req.json<Partial<ProductInput>>();
  } catch {
    return c.json({ error: "JSON inválido." }, 400);
  }

  const parsed = sanitizeProductInput(body);
  if (parsed.error || !parsed.data) {
    return c.json({ error: parsed.error ?? "Datos inválidos." }, 400);
  }

  const id = `prod-${crypto.randomUUID().slice(0, 8)}`;
  const p = parsed.data;
  await c.env.DB.prepare(
    `INSERT INTO products (
      id, name, description, category, price_cents, stock, min_stock, emoji, image_url, active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, p.name, p.description, p.category, p.price_cents, p.stock, p.min_stock, p.emoji, p.image_url ?? "", p.active ? 1 : 0)
    .run();

  const created = await c.env.DB.prepare("SELECT * FROM products WHERE id = ?")
    .bind(id)
    .first<Product>();

  logEvent("info", "product_created", { id, name: p.name, stock: p.stock });
  return c.json({ product: created }, 201);
});

// Editar producto completo
app.put("/api/admin/products/:id", async (c) => {
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare("SELECT * FROM products WHERE id = ?")
    .bind(id)
    .first<Product>();
  if (!existing) {
    return c.json({ error: "Producto no encontrado." }, 404);
  }

  let body: Partial<ProductInput>;
  try {
    body = await c.req.json<Partial<ProductInput>>();
  } catch {
    return c.json({ error: "JSON inválido." }, 400);
  }

  const parsed = sanitizeProductInput(body);
  if (parsed.error || !parsed.data) {
    return c.json({ error: parsed.error ?? "Datos inválidos." }, 400);
  }

  const p = parsed.data;
  await c.env.DB.prepare(
    `UPDATE products
     SET name = ?, description = ?, category = ?, price_cents = ?, stock = ?,
         min_stock = ?, emoji = ?, image_url = ?, active = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(p.name, p.description, p.category, p.price_cents, p.stock, p.min_stock, p.emoji, p.image_url ?? "", p.active ? 1 : 0, id)
    .run();

  const updated = await c.env.DB.prepare("SELECT * FROM products WHERE id = ?")
    .bind(id)
    .first<Product>();

  logEvent("info", "product_updated", { id, stock: p.stock });
  return c.json({ product: updated });
});

// Ajuste rápido de stock (+delta / -delta o valor exacto)
app.patch("/api/admin/products/:id/stock", async (c) => {
  const id = c.req.param("id");
  let body: { delta?: number; stock?: number };
  try {
    body = await c.req.json<{ delta?: number; stock?: number }>();
  } catch {
    return c.json({ error: "JSON inválido." }, 400);
  }

  const existing = await c.env.DB.prepare("SELECT * FROM products WHERE id = ?")
    .bind(id)
    .first<Product>();
  if (!existing) {
    return c.json({ error: "Producto no encontrado." }, 404);
  }

  let nextStock = existing.stock;
  if (typeof body.stock === "number" && Number.isInteger(body.stock)) {
    nextStock = body.stock;
  } else if (typeof body.delta === "number" && Number.isInteger(body.delta)) {
    nextStock = existing.stock + body.delta;
  } else {
    return c.json({ error: "Envía `delta` o `stock` entero." }, 400);
  }

  if (nextStock < 0 || nextStock > 100_000) {
    return c.json({ error: "El stock resultante debe estar entre 0 y 100000." }, 400);
  }

  await c.env.DB.prepare(
    "UPDATE products SET stock = ?, updated_at = datetime('now') WHERE id = ?"
  )
    .bind(nextStock, id)
    .run();

  const updated = await c.env.DB.prepare("SELECT * FROM products WHERE id = ?")
    .bind(id)
    .first<Product>();

  logEvent("info", "stock_adjusted", { id, from: existing.stock, to: nextStock });
  return c.json({ product: updated });
});

// Eliminar producto (o desactivar si ya tiene pedidos asociados)
app.delete("/api/admin/products/:id", async (c) => {
  const id = c.req.param("id");
  const usedInOrder = await c.env.DB.prepare(
    "SELECT 1 FROM order_items WHERE product_id = ? LIMIT 1"
  )
    .bind(id)
    .first();

  if (usedInOrder) {
    await c.env.DB.prepare(
      "UPDATE products SET active = 0, updated_at = datetime('now') WHERE id = ?"
    )
      .bind(id)
      .run();
    return c.json({ archived: true });
  }

  await c.env.DB.prepare("DELETE FROM products WHERE id = ?").bind(id).run();
  return c.json({ deleted: true });
});

// Listar pedidos con sus ítems para admin
app.get("/api/admin/orders", async (c) => {
  const { results: orders } = await c.env.DB.prepare(
    "SELECT * FROM orders ORDER BY created_at DESC LIMIT 100"
  ).all<Order>();

  if (orders.length === 0) {
    return c.json({ orders: [] });
  }

  const orderIds = orders.map((o) => o.id);
  const placeholders = orderIds.map(() => "?").join(",");
  const { results: items } = await c.env.DB.prepare(
    `SELECT * FROM order_items WHERE order_id IN (${placeholders})`
  )
    .bind(...orderIds)
    .all<OrderItem>();

  const itemsByOrder = new Map<string, OrderItem[]>();
  for (const item of items) {
    const list = itemsByOrder.get(item.order_id) ?? [];
    list.push(item);
    itemsByOrder.set(item.order_id, list);
  }

  const enriched = orders.map((o) => ({
    ...o,
    items: itemsByOrder.get(o.id) ?? [],
  }));

  return c.json({ orders: enriched });
});

// Actualizar estado de pedido / pago (si se cancela un pedido activo, repone stock)
app.patch("/api/admin/orders/:id", async (c) => {
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare("SELECT * FROM orders WHERE id = ?")
    .bind(id)
    .first<Order>();
  if (!existing) {
    return c.json({ error: "Pedido no encontrado." }, 404);
  }

  let body: { order_status?: string; payment_status?: string };
  try {
    body = await c.req.json<{ order_status?: string; payment_status?: string }>();
  } catch {
    return c.json({ error: "JSON inválido." }, 400);
  }

  const nextOrderStatus = body.order_status && VALID_ORDER_STATUSES.has(body.order_status)
    ? (body.order_status as OrderStatus)
    : existing.order_status;
  const nextPaymentStatus = body.payment_status && VALID_PAYMENT_STATUSES.has(body.payment_status)
    ? (body.payment_status as PaymentStatus)
    : existing.payment_status;

  // Si pasa a cancelado desde un estado activo, reponer stock automáticamente
  if (existing.order_status !== "cancelado" && nextOrderStatus === "cancelado") {
    const { results: items } = await c.env.DB.prepare(
      "SELECT product_id, quantity FROM order_items WHERE order_id = ?"
    )
      .bind(id)
      .all<{ product_id: string; quantity: number }>();

    for (const item of items) {
      await c.env.DB.prepare(
        "UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?"
      )
        .bind(item.quantity, item.product_id)
        .run();
    }
  }

  await c.env.DB.prepare(
    `UPDATE orders
     SET order_status = ?, payment_status = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(nextOrderStatus, nextPaymentStatus, id)
    .run();

  const updated = await c.env.DB.prepare("SELECT * FROM orders WHERE id = ?")
    .bind(id)
    .first<Order>();
  const { results: items } = await c.env.DB.prepare(
    "SELECT * FROM order_items WHERE order_id = ?"
  )
    .bind(id)
    .all<OrderItem>();

  logEvent("info", "order_updated", {
    id,
    order_status: nextOrderStatus,
    payment_status: nextPaymentStatus,
  });

  return c.json({ order: { ...updated, items } });
});

export default app;
