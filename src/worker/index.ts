import { Hono } from "hono";
import { cors } from "hono/cors";
import { getColombianHolidays, isHoliday, isWeekday } from "../shared/holidays";
import quotationsApi from "../api/quotations";
import cuentasPersonalesApi from "./cuentas-personales-api";
import mobileAuthApi from "./mobile-auth-api";
import operariosCtpApi from "./operarios-ctp-api";
import aiAssistantApi from "./ai-assistant-api";
import sourceCodeApi from "./source-code-api";
import { handleUpdateOrderClient } from "./orders-api";
import { handleGetLatestOrderInfo } from "./orders-latest-info-api";

const app = new Hono<{ Bindings: Env }>();

app.use("/*", cors());

// Health check endpoint for connection monitoring
app.get("/api/health", (c) => {
  return c.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Helper function to get Colombia time (UTC-5) using Intl API
function getColombiaDateTime(): { date: string; time: string; iso: string } {
  const now = new Date();
  
  // Usar Intl.DateTimeFormat con zona horaria de Colombia para obtener componentes correctos
  const colombiaFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  
  const parts = colombiaFormatter.formatToParts(now);
  const getPart = (type: string) => parts.find(p => p.type === type)?.value || '00';
  
  const yyyy = getPart('year');
  const mm = getPart('month');
  const dd = getPart('day');
  const hh = getPart('hour');
  const min = getPart('minute');
  const ss = getPart('second');
  const ms = String(now.getMilliseconds()).padStart(3, '0');
  
  return {
    date: `${yyyy}-${mm}-${dd}`,
    time: `${hh}:${min}:${ss}`,
    // NO incluir 'Z' - guardamos hora local de Colombia sin indicador de zona
    iso: `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}.${ms}`
  };
}

// Calcular horas diurnas (6AM-7PM) y nocturnas (7PM-6AM) según ley laboral colombiana
function calculateDayNightHours(clockInIso: string, clockOutIso: string, breakMinutes: number = 0): { dayHours: number; nightHours: number; totalHours: number } {
  const clockIn = new Date(clockInIso);
  const clockOut = new Date(clockOutIso);
  
  let dayMinutes = 0;
  let nightMinutes = 0;
  
  // Iterar minuto a minuto para calcular con precisión
  const current = new Date(clockIn);
  while (current < clockOut) {
    const hour = current.getHours();
    // Diurna: 6:00 (6) a 18:59 (hora 6 a 18 inclusive)
    // Nocturna: 19:00 (19) a 5:59 (hora 19 a 23, y 0 a 5)
    if (hour >= 6 && hour < 19) {
      dayMinutes++;
    } else {
      nightMinutes++;
    }
    current.setMinutes(current.getMinutes() + 1);
  }
  
  const totalMinutesWorked = dayMinutes + nightMinutes;
  
  // Restar breaks proporcionalmente entre día y noche
  if (breakMinutes > 0 && totalMinutesWorked > 0) {
    const dayRatio = dayMinutes / totalMinutesWorked;
    const nightRatio = nightMinutes / totalMinutesWorked;
    dayMinutes = Math.max(0, dayMinutes - (breakMinutes * dayRatio));
    nightMinutes = Math.max(0, nightMinutes - (breakMinutes * nightRatio));
  }
  
  return {
    dayHours: Math.round((dayMinutes / 60) * 100) / 100,
    nightHours: Math.round((nightMinutes / 60) * 100) / 100,
    totalHours: Math.round(((dayMinutes + nightMinutes) / 60) * 100) / 100
  };
}

// Mount quotations API
app.route("/api/quotations", quotationsApi);

// Mount cuentas personales API
app.route("/api/cuentas-personales", cuentasPersonalesApi);

// Mount mobile auth API
app.route("/api/mobile-auth", mobileAuthApi);
app.route("/api/operarios-ctp", operariosCtpApi);

// Mount AI assistant API
app.route("/api/ai-assistant", aiAssistantApi);
app.route("/api/source-code", sourceCodeApi);

// Auth endpoints
app.post("/api/auth/login", async (c) => {
  const db = c.env.DB;
  const { identifier, pin } = await c.req.json();
  
  if (!identifier || !pin) {
    return c.json({ error: "Teléfono/Cédula y PIN son requeridos" }, 400);
  }
  
  // Check for Operario CTP login
  const operarioCtp = await db.prepare(
    "SELECT user_id, nombre FROM operarios_ctp WHERE username = ? AND pin = ? AND is_active = 1"
  ).bind(identifier, pin).first() as any;
  
  if (operarioCtp) {
    return c.json({ 
      user: {
        id: operarioCtp.user_id,
        name: operarioCtp.nombre,
        phone: '',
        cedula: '',
        is_admin: false,
        role: 'operario_ctp'
      }
    });
  }
  
  // Try to find user by phone or cedula
  const user = await db.prepare(
    "SELECT id, name, phone, whatsapp, cedula, is_admin, is_active, role FROM users WHERE (phone = ? OR whatsapp = ? OR cedula = ?) AND pin = ?"
  ).bind(identifier.trim(), identifier.trim(), identifier.trim(), pin.trim()).first();
  
  if (!user) {
    return c.json({ error: "Teléfono/Cédula o PIN incorrectos" }, 401);
  }
  
  if (!user.is_active) {
    return c.json({ error: "Usuario desactivado. Contacta al administrador." }, 403);
  }
  
  return c.json({ 
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone || user.whatsapp,
      cedula: user.cedula,
      is_admin: user.is_admin === 1,
      role: user.role || (user.is_admin === 1 ? 'admin' : 'vendedor')
    }
  });
});

// Users management endpoints (admin only)
app.get("/api/users", async (c) => {
  try {
    const db = c.env.DB;
    const page = parseInt(c.req.query("page") || "1");
    const limit = parseInt(c.req.query("limit") || "100");
    const offset = (page - 1) * limit;
  
  // Get total count for pagination metadata
  const countResult = await db.prepare("SELECT COUNT(*) as total FROM users").first();
  const total = (countResult?.total as number) || 0;
  
  const { results } = await db.prepare(
    "SELECT id, name, phone, cedula, is_admin, is_active, salario_mensual, auxilio_transporte, bonificacion, banco, tipo_cuenta, numero_cuenta, mostrar_en_nomina, created_at FROM users ORDER BY name LIMIT ? OFFSET ?"
  ).bind(limit, offset).all();
  
  // Return array for backward compatibility, with pagination in headers
  return c.json(results, 200, {
    'X-Total-Count': total.toString(),
    'X-Page': page.toString(),
    'X-Limit': limit.toString(),
    'X-Total-Pages': Math.ceil(total / limit).toString()
  });
  } catch (error) {
    console.error("Error fetching users:", error);
    return c.json({ 
      error: "Error al cargar usuarios", 
      details: error instanceof Error ? error.message : String(error)
    }, 500);
  }
});

app.post("/api/users", async (c) => {
  const db = c.env.DB;
  const { name, phone, cedula, pin, is_admin } = await c.req.json();
  
  if (!name || name.trim() === "") {
    return c.json({ error: "El nombre es requerido" }, 400);
  }
  
  if (!phone?.trim() && !cedula?.trim()) {
    return c.json({ error: "Debe ingresar teléfono o cédula" }, 400);
  }
  
  if (!pin || pin.trim().length !== 4) {
    return c.json({ error: "El PIN debe tener 4 dígitos" }, 400);
  }
  
  // Check if phone or cedula already exists
  if (phone?.trim()) {
    const existingPhone = await db.prepare(
      "SELECT id FROM users WHERE phone = ?"
    ).bind(phone.trim()).first();
    
    if (existingPhone) {
      return c.json({ error: "Ya existe un usuario con ese teléfono" }, 400);
    }
  }
  
  if (cedula?.trim()) {
    const existingCedula = await db.prepare(
      "SELECT id FROM users WHERE cedula = ?"
    ).bind(cedula.trim()).first();
    
    if (existingCedula) {
      return c.json({ error: "Ya existe un usuario con esa cédula" }, 400);
    }
  }
  
  const { success, meta } = await db.prepare(
    "INSERT INTO users (name, phone, cedula, pin, is_admin, email, password_hash, role) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(
    name.trim(),
    phone?.trim() || null,
    cedula?.trim() || null,
    pin.trim(),
    is_admin ? 1 : 0,
    (phone?.trim() || cedula?.trim()) + "@temp.com",
    "not_used",
    is_admin ? "admin" : "vendedor"
  ).run();
  
  if (success) {
    return c.json({ 
      id: meta.last_row_id, 
      name: name.trim(),
      phone: phone?.trim() || null,
      cedula: cedula?.trim() || null,
      is_admin: is_admin ? 1 : 0,
      is_active: 1
    }, 201);
  }
  
  return c.json({ error: "Error al crear usuario" }, 500);
});

app.put("/api/users/:id", async (c) => {
  const db = c.env.DB;
  const userId = c.req.param("id");
  const { name, phone, cedula, pin, is_admin, is_active, salario_mensual, auxilio_transporte, bonificacion, banco, tipo_cuenta, numero_cuenta } = await c.req.json();
  
  if (!name || name.trim() === "") {
    return c.json({ error: "El nombre es requerido" }, 400);
  }
  
  if (!phone?.trim() && !cedula?.trim()) {
    return c.json({ error: "Debe ingresar teléfono o cédula" }, 400);
  }
  
  // Check if phone already exists for another user
  if (phone?.trim()) {
    const existingPhone = await db.prepare(
      "SELECT id FROM users WHERE phone = ? AND id != ?"
    ).bind(phone.trim(), userId).first();
    
    if (existingPhone) {
      return c.json({ error: "Ya existe otro usuario con ese teléfono" }, 400);
    }
  }
  
  // Check if cedula already exists for another user
  if (cedula?.trim()) {
    const existingCedula = await db.prepare(
      "SELECT id FROM users WHERE cedula = ? AND id != ?"
    ).bind(cedula.trim(), userId).first();
    
    if (existingCedula) {
      return c.json({ error: "Ya existe otro usuario con esa cédula" }, 400);
    }
  }
  
  let query = "UPDATE users SET name = ?, phone = ?, cedula = ?, is_admin = ?, is_active = ?, salario_mensual = ?, auxilio_transporte = ?, bonificacion = ?, banco = ?, tipo_cuenta = ?, numero_cuenta = ?, updated_at = CURRENT_TIMESTAMP";
  let params: any[] = [name.trim(), phone?.trim() || null, cedula?.trim() || null, is_admin ? 1 : 0, is_active ? 1 : 0, salario_mensual || 1750905, auxilio_transporte || 249095, bonificacion || 0, banco || null, tipo_cuenta || null, numero_cuenta || null];
  
  // Only update PIN if provided
  if (pin && pin.trim().length === 4) {
    query += ", pin = ?";
    params.push(pin.trim());
  }
  
  query += " WHERE id = ?";
  params.push(userId);
  
  try {
    const stmt = db.prepare(query);
    const result = await stmt.bind(...params).run();
    
    if (result.success) {
      const user = await db.prepare(
        "SELECT id, name, phone, cedula, is_admin, is_active, salario_mensual, auxilio_transporte, bonificacion, banco, tipo_cuenta, numero_cuenta FROM users WHERE id = ?"
      ).bind(userId).first();
      return c.json(user);
    }
    return c.json({ error: "Error al actualizar usuario" }, 500);
  } catch (error) {
    console.error("Error updating user:", error);
    return c.json({ error: "Error al actualizar usuario" }, 500);
  }
});

// Toggle user visibility in nomina
app.put("/api/users/:id/nomina-visibility", async (c) => {
  const db = c.env.DB;
  const userId = c.req.param("id");
  const { mostrar_en_nomina } = await c.req.json();
  
  try {
    const result = await db.prepare(
      "UPDATE users SET mostrar_en_nomina = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(mostrar_en_nomina ? 1 : 0, userId).run();
    
    if (result.success) {
      return c.json({ success: true, mostrar_en_nomina });
    }
    return c.json({ error: "Error al actualizar visibilidad" }, 500);
  } catch (error) {
    console.error("Error updating nomina visibility:", error);
    return c.json({ error: "Error al actualizar visibilidad" }, 500);
  }
});

app.delete("/api/users/:id", async (c) => {
  const db = c.env.DB;
  const userId = c.req.param("id");
  
  try {
    const result = await db.prepare("DELETE FROM users WHERE id = ?").bind(userId).run();
    
    if (result.success) {
      return c.json({ success: true });
    }
    return c.json({ error: "Error al eliminar usuario" }, 500);
  } catch (error) {
    console.error("Error deleting user:", error);
    return c.json({ error: "Error al eliminar usuario" }, 500);
  }
});

// Products endpoints
app.get("/api/products", async (c) => {
  const db = c.env.DB;
  const { results } = await db.prepare("SELECT id, name, price, has_inventory, stock_quantity, stock_minimum, display_order FROM products ORDER BY display_order IS NULL, display_order, name").all();
  return c.json(results);
});

// Get products with low stock alerts
app.get("/api/products/low-stock", async (c) => {
  const db = c.env.DB;
  const { results } = await db.prepare(
    "SELECT id, name, price, stock_quantity, stock_minimum FROM products WHERE has_inventory = 1 AND stock_quantity <= stock_minimum ORDER BY stock_quantity ASC"
  ).all();
  return c.json(results);
});

app.post("/api/products", async (c) => {
  const db = c.env.DB;
  const { name, price, force, has_inventory, stock_quantity, stock_minimum } = await c.req.json();
  
  if (!name || name.trim() === "") {
    return c.json({ error: "El nombre es requerido" }, 400);
  }
  
  // Check for exact duplicate
  const existingExact = await db.prepare(
    "SELECT id, name FROM products WHERE LOWER(TRIM(name)) = LOWER(?)"
  ).bind(name.trim()).first();
  
  if (existingExact) {
    return c.json({ error: `Ya existe un producto con ese nombre: "${existingExact.name}"` }, 400);
  }
  
  // Check for similar products (only if not forcing)
  if (!force) {
    const { results: similar } = await db.prepare(
      "SELECT name FROM products WHERE LOWER(name) LIKE LOWER(?) OR LOWER(?) LIKE '%' || LOWER(name) || '%' LIMIT 5"
    ).bind(`%${name.trim()}%`, name.trim()).all();
    
    if (similar && similar.length > 0) {
      const similarNames = similar.map((p: any) => p.name).join(", ");
      return c.json({ 
        error: `Existen productos similares: ${similarNames}. ¿Desea crear uno nuevo de todos modos?`,
        similar: similar,
        canForce: true
      }, 409);
    }
  }
  
  const { success, meta } = await db.prepare(
    "INSERT INTO products (name, price, has_inventory, stock_quantity, stock_minimum) VALUES (?, ?, ?, ?, ?)"
  ).bind(name.trim(), price || 0, has_inventory ? 1 : 0, stock_quantity || 0, stock_minimum || 5).run();
  
  if (success) {
    const newProduct = await db.prepare(
      "SELECT id, name, price, has_inventory, stock_quantity, stock_minimum FROM products WHERE id = ?"
    ).bind(meta.last_row_id).first();
    return c.json(newProduct, 201);
  }
  
  return c.json({ error: "Error al crear producto" }, 500);
});

app.put("/api/products/:id", async (c) => {
  const db = c.env.DB;
  const productId = c.req.param("id");
  const { name, price, has_inventory, stock_quantity, stock_minimum, display_order } = await c.req.json();
  
  if (!name || name.trim() === "") {
    return c.json({ error: "El nombre es requerido" }, 400);
  }

  try {
    const result = await db.prepare(
      "UPDATE products SET name = ?, price = ?, has_inventory = ?, stock_quantity = ?, stock_minimum = ?, display_order = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(name.trim(), price || 0, has_inventory ? 1 : 0, stock_quantity || 0, stock_minimum || 5, display_order ?? null, productId).run();

    if (result.success) {
      const product = await db.prepare(
        "SELECT id, name, price, has_inventory, stock_quantity, stock_minimum, display_order FROM products WHERE id = ?"
      ).bind(productId).first();
      return c.json(product);
    } else {
      return c.json({ error: "Error al actualizar el producto" }, 500);
    }
  } catch (error) {
    console.error("Error updating product:", error);
    return c.json({ error: "Error al actualizar el producto" }, 500);
  }
});

// Update product stock (for order deductions)
app.patch("/api/products/:id/stock", async (c) => {
  const db = c.env.DB;
  const productId = c.req.param("id");
  const { quantity_change } = await c.req.json();
  
  try {
    const product = await db.prepare(
      "SELECT id, name, stock_quantity, has_inventory FROM products WHERE id = ?"
    ).bind(productId).first();
    
    if (!product) {
      return c.json({ error: "Producto no encontrado" }, 404);
    }
    
    if (!product.has_inventory) {
      return c.json({ error: "Este producto no tiene control de inventario" }, 400);
    }
    
    const newQuantity = (product.stock_quantity as number) + quantity_change;
    
    await db.prepare(
      "UPDATE products SET stock_quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(newQuantity, productId).run();
    
    const updatedProduct = await db.prepare(
      "SELECT id, name, price, has_inventory, stock_quantity, stock_minimum FROM products WHERE id = ?"
    ).bind(productId).first();
    
    return c.json(updatedProduct);
  } catch (error) {
    console.error("Error updating product stock:", error);
    return c.json({ error: "Error al actualizar el inventario" }, 500);
  }
});

app.delete("/api/products/:id", async (c) => {
  const db = c.env.DB;
  const productId = c.req.param("id");
  
  try {
    const result = await db.prepare("DELETE FROM products WHERE id = ?").bind(productId).run();
    
    if (result.success) {
      return c.json({ success: true, message: "Producto eliminado exitosamente" });
    } else {
      return c.json({ error: "Error al eliminar el producto" }, 500);
    }
  } catch (error) {
    console.error("Error deleting product:", error);
    return c.json({ error: "Error al eliminar el producto" }, 500);
  }
});

// Pinzas endpoints
app.get("/api/pinzas", async (c) => {
  const db = c.env.DB;
  const { results } = await db.prepare("SELECT * FROM pinzas ORDER BY name").all();
  return c.json(results);
});

app.post("/api/pinzas", async (c) => {
  const db = c.env.DB;
  const { name } = await c.req.json();
  
  if (!name || name.trim() === "") {
    return c.json({ error: "El nombre es requerido" }, 400);
  }
  
  const { success, meta } = await db.prepare(
    "INSERT INTO pinzas (name) VALUES (?)"
  ).bind(name.trim()).run();
  
  if (success) {
    return c.json({ id: meta.last_row_id, name: name.trim() }, 201);
  }
  
  return c.json({ error: "Error al crear pinza" }, 500);
});

app.put("/api/pinzas/:id", async (c) => {
  const db = c.env.DB;
  const pinzaId = c.req.param("id");
  const { name } = await c.req.json();
  
  if (!name || name.trim() === "") {
    return c.json({ error: "El nombre es requerido" }, 400);
  }

  try {
    const result = await db.prepare(
      "UPDATE pinzas SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(name.trim(), pinzaId).run();

    if (result.success) {
      return c.json({ id: parseInt(pinzaId), name: name.trim() });
    } else {
      return c.json({ error: "Error al actualizar la pinza" }, 500);
    }
  } catch (error) {
    console.error("Error updating pinza:", error);
    return c.json({ error: "Error al actualizar la pinza" }, 500);
  }
});

app.delete("/api/pinzas/:id", async (c) => {
  const db = c.env.DB;
  const pinzaId = c.req.param("id");
  
  try {
    const result = await db.prepare("DELETE FROM pinzas WHERE id = ?").bind(pinzaId).run();
    
    if (result.success) {
      return c.json({ success: true, message: "Pinza eliminada exitosamente" });
    } else {
      return c.json({ error: "Error al eliminar la pinza" }, 500);
    }
  } catch (error) {
    console.error("Error deleting pinza:", error);
    return c.json({ error: "Error al eliminar la pinza" }, 500);
  }
});

// Lineaturas endpoints
app.get("/api/lineaturas", async (c) => {
  const db = c.env.DB;
  const { results } = await db.prepare("SELECT * FROM lineaturas ORDER BY name").all();
  return c.json(results);
});

app.post("/api/lineaturas", async (c) => {
  const db = c.env.DB;
  const { name } = await c.req.json();
  
  if (!name || name.trim() === "") {
    return c.json({ error: "El nombre es requerido" }, 400);
  }
  
  const { success, meta } = await db.prepare(
    "INSERT INTO lineaturas (name) VALUES (?)"
  ).bind(name.trim()).run();
  
  if (success) {
    return c.json({ id: meta.last_row_id, name: name.trim() }, 201);
  }
  
  return c.json({ error: "Error al crear lineatura" }, 500);
});

app.put("/api/lineaturas/:id", async (c) => {
  const db = c.env.DB;
  const lineaturaId = c.req.param("id");
  const { name } = await c.req.json();
  
  if (!name || name.trim() === "") {
    return c.json({ error: "El nombre es requerido" }, 400);
  }

  try {
    const result = await db.prepare(
      "UPDATE lineaturas SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(name.trim(), lineaturaId).run();

    if (result.success) {
      return c.json({ id: parseInt(lineaturaId), name: name.trim() });
    } else {
      return c.json({ error: "Error al actualizar la lineatura" }, 500);
    }
  } catch (error) {
    console.error("Error updating lineatura:", error);
    return c.json({ error: "Error al actualizar la lineatura" }, 500);
  }
});

app.delete("/api/lineaturas/:id", async (c) => {
  const db = c.env.DB;
  const lineaturaId = c.req.param("id");
  
  try {
    const result = await db.prepare("DELETE FROM lineaturas WHERE id = ?").bind(lineaturaId).run();
    
    if (result.success) {
      return c.json({ success: true, message: "Lineatura eliminada exitosamente" });
    } else {
      return c.json({ error: "Error al eliminar la lineatura" }, 500);
    }
  } catch (error) {
    console.error("Error deleting lineatura:", error);
    return c.json({ error: "Error al eliminar la lineatura" }, 500);
  }
});

// Clients endpoints
app.get("/api/clients", async (c) => {
  try {
    const db = c.env.DB;
    const page = parseInt(c.req.query("page") || "1");
    const limit = parseInt(c.req.query("limit") || "500");
    const offset = (page - 1) * limit;
    const search = c.req.query("search") || "";
  
  // Si hay búsqueda, buscar en toda la base de datos
  if (search && search.trim()) {
    const query = search.trim();
    
    // Primero buscar los que empiezan con el query
    const { results: startsWithResults } = await db.prepare(
      "SELECT * FROM clients WHERE name LIKE ? OR nit LIKE ? ORDER BY name"
    ).bind(`${query}%`, `${query}%`).all();
    
    if (startsWithResults && startsWithResults.length > 0) {
      return c.json(startsWithResults, 200, {
        'X-Total-Count': startsWithResults.length.toString(),
        'X-Page': '1',
        'X-Limit': startsWithResults.length.toString(),
        'X-Total-Pages': '1'
      });
    }
    
    // Si no hay resultados, buscar en cualquier parte
    const { results } = await db.prepare(
      "SELECT * FROM clients WHERE name LIKE ? OR nit LIKE ? ORDER BY name"
    ).bind(`%${query}%`, `%${query}%`).all();
    
    return c.json(results, 200, {
      'X-Total-Count': results.length.toString(),
      'X-Page': '1',
      'X-Limit': results.length.toString(),
      'X-Total-Pages': '1'
    });
  }
  
  // Sin búsqueda, usar paginación normal
  const countResult = await db.prepare("SELECT COUNT(*) as total FROM clients").first();
  const total = (countResult?.total as number) || 0;
  
  const { results } = await db.prepare(
    "SELECT * FROM clients ORDER BY name LIMIT ? OFFSET ?"
  ).bind(limit, offset).all();
  
  return c.json(results, 200, {
    'X-Total-Count': total.toString(),
    'X-Page': page.toString(),
    'X-Limit': limit.toString(),
    'X-Total-Pages': Math.ceil(total / limit).toString()
  });
  } catch (error) {
    console.error("Error fetching clients:", error);
    return c.json({ 
      error: "Error al cargar clientes", 
      details: error instanceof Error ? error.message : String(error)
    }, 500);
  }
});

app.post("/api/clients", async (c) => {
  try {
    const db = c.env.DB;
    let body;
    try {
      body = await c.req.json();
    } catch (parseError) {
      return c.json({ error: "Error al leer datos del cliente" }, 400);
    }
    
    const { name, nit, phone, address, city, email, force } = body;
    
    if (!name || name.trim() === "") {
      return c.json({ error: "El nombre es requerido" }, 400);
    }
    
    const trimmedName = name.trim();
    if (trimmedName.length > 500) {
      return c.json({ error: "El nombre no puede exceder 500 caracteres" }, 400);
    }
    
    if (!nit || nit.trim() === "") {
      return c.json({ error: "El NIT es requerido" }, 400);
    }
    
    const trimmedNit = nit.trim();
    
    // Check for exact NIT duplicate
    try {
      const existingNit = await db.prepare(
        "SELECT id, name, nit FROM clients WHERE TRIM(nit) = ?"
      ).bind(trimmedNit).first();
      
      if (existingNit) {
        return c.json({ error: `Ya existe un cliente con ese NIT: "${existingNit.name}" (${existingNit.nit})` }, 400);
      }
    } catch (err) {
      console.error("Error checking NIT:", err);
      return c.json({ error: "Error al verificar NIT duplicado" }, 500);
    }
    
    // Check for exact name duplicate
    try {
      const existingName = await db.prepare(
        "SELECT id, name, nit FROM clients WHERE LOWER(TRIM(name)) = LOWER(?)"
      ).bind(trimmedName).first();
      
      if (existingName) {
        return c.json({ error: `Ya existe un cliente con ese nombre: "${existingName.name}" (NIT: ${existingName.nit})` }, 400);
      }
    } catch (err) {
      console.error("Error checking name:", err);
      return c.json({ error: "Error al verificar nombre duplicado" }, 500);
    }
    
    // Check for similar clients (only if not forcing and name is short enough for LIKE search)
    if (!force && trimmedName.length <= 100) {
      try {
        // Escape special LIKE characters
        const escapedName = trimmedName.replace(/[%_]/g, '\\$&');
        const { results: similar } = await db.prepare(
          "SELECT name, nit FROM clients WHERE LOWER(name) LIKE LOWER(?) ESCAPE '\\' LIMIT 5"
        ).bind(`%${escapedName}%`).all();
        
        if (similar && similar.length > 0) {
          const similarNames = similar.map((c: any) => {
            const displayName = c.name.length > 50 ? c.name.substring(0, 47) + "..." : c.name;
            return `${displayName} (${c.nit})`;
          }).join(", ");
          return c.json({ 
            error: `Existen clientes similares: ${similarNames}. ¿Desea crear uno nuevo de todos modos?`,
            similar: similar,
            canForce: true
          }, 409);
        }
      } catch (error) {
        console.error("Error checking similar clients:", error);
        // Continue with creation if similarity check fails
      }
    }
    
    try {
      const { success, meta } = await db.prepare(
        "INSERT INTO clients (name, nit, phone, address, city, email) VALUES (?, ?, ?, ?, ?, ?)"
      ).bind(
        trimmedName,
        trimmedNit,
        phone?.trim() || null,
        address?.trim() || null,
        city?.trim() || null,
        email?.trim() || null
      ).run();
      
      if (success) {
        return c.json({ 
          id: meta.last_row_id, 
          name: trimmedName,
          nit: trimmedNit,
          phone: phone?.trim() || null,
          address: address?.trim() || null,
          city: city?.trim() || null,
          email: email?.trim() || null
        }, 201);
      }
      
      return c.json({ error: "Error al crear cliente - operación no exitosa" }, 500);
    } catch (insertError) {
      console.error("Error inserting client:", insertError);
      const errorMsg = insertError instanceof Error ? insertError.message : String(insertError);
      return c.json({ error: `Error al guardar cliente: ${errorMsg}` }, 500);
    }
  } catch (outerError) {
    console.error("Unexpected error in POST /api/clients:", outerError);
    const errorMsg = outerError instanceof Error ? outerError.message : String(outerError);
    return c.json({ error: `Error inesperado: ${errorMsg}` }, 500);
  }
});

app.get("/api/clients/search", async (c) => {
  const db = c.env.DB;
  const query = c.req.query("q") || "";
  
  // First, try to find clients that START with the query
  const { results: startsWithResults } = await db.prepare(
    "SELECT * FROM clients WHERE name LIKE ? OR nit LIKE ? ORDER BY name LIMIT 20"
  ).bind(`${query}%`, `${query}%`).all();
  
  // If we found results that start with the query, return those
  if (startsWithResults && startsWithResults.length > 0) {
    return c.json(startsWithResults);
  }
  
  // Otherwise, search anywhere in the name or NIT
  const { results } = await db.prepare(
    "SELECT * FROM clients WHERE name LIKE ? OR nit LIKE ? ORDER BY name LIMIT 20"
  ).bind(`%${query}%`, `%${query}%`).all();
  
  return c.json(results);
});

app.put("/api/clients/:id", async (c) => {
  const db = c.env.DB;
  const clientId = c.req.param("id");
  const { name, nit, phone, address, city, email } = await c.req.json();
  
  if (!name || !nit) {
    return c.json({ error: "Nombre y NIT son requeridos" }, 400);
  }

  try {
    const result = await db.prepare(
      "UPDATE clients SET name = ?, nit = ?, phone = ?, address = ?, city = ?, email = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(name, nit, phone, address, city, email, clientId).run();

    if (result.success) {
      const { results } = await db.prepare("SELECT * FROM clients WHERE id = ?").bind(clientId).all();
      return c.json(results[0]);
    } else {
      return c.json({ error: "Error al actualizar el cliente" }, 500);
    }
  } catch (error) {
    console.error("Error updating client:", error);
    return c.json({ error: "Error al actualizar el cliente" }, 500);
  }
});

app.delete("/api/clients/:id", async (c) => {
  const db = c.env.DB;
  const clientId = c.req.param("id");
  
  try {
    const result = await db.prepare("DELETE FROM clients WHERE id = ?").bind(clientId).run();
    
    if (result.success) {
      return c.json({ success: true, message: "Cliente eliminado exitosamente" });
    } else {
      return c.json({ error: "Error al eliminar el cliente" }, 500);
    }
  } catch (error) {
    console.error("Error deleting client:", error);
    return c.json({ error: "Error al eliminar el cliente" }, 500);
  }
});

// Orders endpoints
app.get("/api/orders", async (c) => {
  try {
    const db = c.env.DB;
    const page = parseInt(c.req.query("page") || "1");
    const limit = parseInt(c.req.query("limit") || "100");
    const offset = (page - 1) * limit;
  
  // Get optional filters
  const startDate = c.req.query("start_date");
  const endDate = c.req.query("end_date");
  const clientName = c.req.query("client_name");
  const vendorName = c.req.query("vendor_name");
  const orderNumber = c.req.query("order_number");
  
  // Build WHERE clause dynamically
  const whereClauses: string[] = [];
  const params: any[] = [];
  
  // Si se busca por número de orden, solo aplicar ese filtro
  if (orderNumber) {
    whereClauses.push("order_number LIKE ?");
    params.push(`%${orderNumber}%`);
  } else {
    // Solo aplicar filtros de fecha/cliente/vendedor si NO se está buscando por número
    if (startDate) {
      whereClauses.push("order_date >= ?");
      params.push(startDate);
    }
    
    if (endDate) {
      whereClauses.push("order_date <= ?");
      params.push(endDate);
    }
    
    if (clientName) {
      whereClauses.push("client_name LIKE ?");
      params.push(`%${clientName}%`);
    }
    
    if (vendorName) {
      whereClauses.push("vendor_name LIKE ?");
      params.push(`%${vendorName}%`);
    }
  }
  
  const whereClause = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : '';
  
  // Get total count with filters
  const countQuery = `SELECT COUNT(*) as total FROM orders ${whereClause}`;
  const countResult = await db.prepare(countQuery).bind(...params).first();
  const total = (countResult?.total as number) || 0;
  
  // Fetch orders with filters and pagination
  const ordersQuery = `SELECT * FROM orders ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`;
  const { results: orders } = await db.prepare(ordersQuery).bind(...params, limit, offset).all();
  
  if (orders.length === 0) {
    return c.json([]);
  }
  
  // Fetch items in batches to avoid exceeding parameter limits
  const orderIds = orders.map((o: any) => o.id);
  const batchSize = 50; // Process 50 orders at a time
  const allItems: any[] = [];
  
  for (let i = 0; i < orderIds.length; i += batchSize) {
    const batch = orderIds.slice(i, i + batchSize);
    const placeholders = batch.map(() => '?').join(',');
    const { results: batchItems } = await db.prepare(
      `SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY order_id, item_number`
    ).bind(...batch).all();
    allItems.push(...batchItems);
  }
  
  // Group items by order_id
  const itemsByOrderId = new Map<number, any[]>();
  allItems.forEach((item: any) => {
    const orderId = item.order_id as number;
    if (!itemsByOrderId.has(orderId)) {
      itemsByOrderId.set(orderId, []);
    }
    itemsByOrderId.get(orderId)!.push(item);
  });
  
  // Attach items to orders
  const ordersWithItems = orders.map((order: any) => ({
    ...order,
    items: itemsByOrderId.get(order.id) || []
  }));
  
  return c.json(ordersWithItems, 200, {
    'X-Total-Count': total.toString(),
    'X-Page': page.toString(),
    'X-Limit': limit.toString(),
    'X-Total-Pages': Math.ceil(total / limit).toString()
  });
  } catch (error) {
    console.error("Error fetching orders:", error);
    return c.json({ 
      error: "Error al cargar las órdenes", 
      details: error instanceof Error ? error.message : String(error)
    }, 500);
  }
});

// Get all order items (for export)
app.get("/api/order-items-all", async (c) => {
  try {
    const db = c.env.DB;
    const { results: items } = await db.prepare(
      "SELECT * FROM order_items ORDER BY order_id, item_number"
    ).all();
    return c.json(items);
  } catch (error) {
    console.error("Error fetching all order items:", error);
    return c.json({ error: "Error al cargar items" }, 500);
  }
});

// Get latest order info (optimized)
app.get("/api/orders-latest-info", handleGetLatestOrderInfo);

// Get single order with items
app.get("/api/orders/:id", async (c) => {
  const db = c.env.DB;
  const orderId = c.req.param("id");
  
  console.log(`Loading order ID: ${orderId}`);
  
  try {
    const order = await db.prepare(
      "SELECT * FROM orders WHERE id = ?"
    ).bind(orderId).first();
    
    if (!order) {
      console.log(`Order ${orderId} not found`);
      return c.json({ error: "Orden no encontrada" }, 404);
    }
    
    console.log(`Order ${orderId} found:`, order);
    
    // Get items with product inventory info
    const { results: items } = await db.prepare(
      `SELECT oi.*, p.has_inventory, p.stock_quantity, p.stock_minimum
       FROM order_items oi
       LEFT JOIN products p ON oi.product_id = p.id
       WHERE oi.order_id = ?
       ORDER BY oi.item_number`
    ).bind(orderId).all();
    
    console.log(`Order ${orderId} has ${items.length} items`);
    
    return c.json({ order, items });
  } catch (error) {
    console.error(`Error loading order ${orderId}:`, error);
    return c.json({ 
      error: "Error al cargar la orden", 
      details: error instanceof Error ? error.message : String(error)
    }, 500);
  }
});

// Toggle order cancelled status
app.put("/api/orders/:id/cancel", async (c) => {
  const db = c.env.DB;
  const orderId = c.req.param("id");
  
  try {
    const body = await c.req.json() as { is_cancelled: boolean };
    const { is_cancelled } = body;
    
    const stmt = db.prepare(
      `UPDATE orders 
       SET is_cancelled = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE id = ?`
    );
    
    const result = await stmt.bind(is_cancelled ? 1 : 0, orderId).run();
    
    if (result.success) {
      return c.json({ 
        success: true, 
        message: is_cancelled ? 'Orden marcada como cancelada' : 'Orden reactivada' 
      });
    } else {
      return c.json({ error: 'Error al actualizar la orden' }, 500);
    }
  } catch (error) {
    console.error('Error toggling order cancelled:', error);
    return c.json({ error: 'Error interno del servidor' }, 500);
  }
});

// Update order client name
app.patch("/api/orders/:id/client", async (c) => {
  return handleUpdateOrderClient(c.req.raw, c.env, c.req.param("id"));
});

// Delete order with automatic inventory return (normal + special stock)
app.delete("/api/orders/:id", async (c) => {
  const db = c.env.DB;
  const orderId = c.req.param("id");
  
  try {
    // Get order details first (for client name)
    const order = await db.prepare(
      "SELECT client_name FROM orders WHERE id = ?"
    ).bind(orderId).first();
    
    if (!order) {
      return c.json({ error: "Orden no encontrada" }, 404);
    }
    
    // IMPORTANTE: Limpiar el nombre del cliente para que coincida exactamente
    const clientName = (order.client_name as string)?.trim() || '';
    
    // Get all items to return inventory
    const { results: items } = await db.prepare(
      "SELECT oi.product_id, oi.quantity, p.name, p.has_inventory, p.stock_quantity FROM order_items oi LEFT JOIN products p ON oi.product_id = p.id WHERE oi.order_id = ?"
    ).bind(orderId).all();
    
    // Return inventory for each item with inventory control
    for (const item of items) {
      if (item.product_id && item.has_inventory && item.quantity) {
        // Return NORMAL stock
        const returnedStock = (item.stock_quantity as number) + (item.quantity as number);
        await db.prepare(
          "UPDATE products SET stock_quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
        ).bind(returnedStock, item.product_id).run();
        console.log(`Returned ${item.quantity} units of ${item.name} to stock, new stock: ${returnedStock}`);
        
        // Return SPECIAL stock if exists for this client+product
        // BÚSQUEDA MEJORADA: usar TRIM para evitar problemas con espacios
        const specialStock = await db.prepare(
          "SELECT id, special_stock_used, special_stock_limit FROM client_special_stock WHERE TRIM(client_name) = TRIM(?) AND product_id = ?"
        ).bind(clientName, item.product_id).first();
        
        if (specialStock) {
          const currentUsed = (specialStock.special_stock_used as number) || 0;
          const newUsed = Math.max(0, currentUsed - (item.quantity as number)); // No puede ser negativo
          const specialLimit = (specialStock.special_stock_limit as number) || 0;
          
          await db.prepare(
            "UPDATE client_special_stock SET special_stock_used = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
          ).bind(newUsed, specialStock.id).run();
          
          console.log(`✅ DEVOLUCIÓN STOCK ESPECIAL: ${clientName} - ${item.name}`);
          console.log(`   Antes: ${currentUsed} usado de ${specialLimit}`);
          console.log(`   Devuelto: ${item.quantity} unidades`);
          console.log(`   Después: ${newUsed} usado de ${specialLimit}`);
          console.log(`   Disponible ahora: ${specialLimit - newUsed}`);
        } else {
          console.log(`ℹ️ No hay stock especial asignado para ${clientName} - ${item.name} (productId: ${item.product_id})`);
        }
      }
    }
    
    // Delete order items first (foreign key constraint)
    await db.prepare("DELETE FROM order_items WHERE order_id = ?").bind(orderId).run();
    
    // Delete order
    const result = await db.prepare("DELETE FROM orders WHERE id = ?").bind(orderId).run();
    
    if (result.success) {
      return c.json({ success: true, message: "Orden eliminada e inventario devuelto exitosamente" });
    } else {
      return c.json({ error: "Error al eliminar la orden" }, 500);
    }
  } catch (error) {
    console.error("Error deleting order:", error);
    return c.json({ error: "Error al eliminar la orden" }, 500);
  }
});

// Update order item (price and/or description) with automatic inventory adjustment
app.patch("/api/orders/:orderId/items/:itemNumber", async (c) => {
  const db = c.env.DB;
  const orderId = c.req.param("orderId");
  const itemNumber = c.req.param("itemNumber");
  
  try {
    const body = await c.req.json();
    const { unit_price, description, quantity, product_id } = body;
    
    console.log("Updating item:", { orderId, itemNumber, unit_price, description, quantity, product_id });
    
    // Get the current item with product info
    const item = await db.prepare(
      "SELECT oi.*, p.has_inventory, p.stock_quantity, p.name as product_name FROM order_items oi LEFT JOIN products p ON oi.product_id = p.id WHERE oi.order_id = ? AND oi.item_number = ?"
    ).bind(orderId, itemNumber).first();
    
    if (!item) {
      console.error("Item not found:", { orderId, itemNumber });
      return c.json({ error: "Ítem no encontrado" }, 404);
    }
    
    console.log("Current item:", item);
    
    const oldQuantity = (item.quantity as number) || 0;
    const oldProductId = item.product_id as number | null;
    
    // Handle quantity update
    let newQuantity: number;
    if (quantity !== undefined && quantity !== null) {
      newQuantity = typeof quantity === 'number' ? quantity : parseInt(quantity);
      if (isNaN(newQuantity) || newQuantity < 0) {
        console.error("Invalid quantity:", quantity);
        return c.json({ error: "Cantidad inválida" }, 400);
      }
    } else {
      newQuantity = oldQuantity;
    }
    
    // Handle product_id change
    const newProductId = product_id !== undefined ? (product_id || null) : oldProductId;
    
    // Handle price update
    let newPrice: number;
    if (unit_price !== undefined && unit_price !== null) {
      newPrice = typeof unit_price === 'number' ? unit_price : parseFloat(unit_price);
      if (isNaN(newPrice)) {
        console.error("Invalid price:", unit_price);
        return c.json({ error: "Precio inválido" }, 400);
      }
    } else {
      newPrice = item.unit_price as number || 0;
    }
    
    // Handle description update
    let newDescription: string | null;
    if (description !== undefined) {
      newDescription = description ? String(description).trim() : null;
    } else {
      newDescription = item.description as string | null;
    }
    
    const totalPrice = newQuantity * newPrice;
    
    console.log("Updating with values:", { newPrice, newDescription, totalPrice, newQuantity, newProductId });
    
    // Get order client name for special stock adjustments
    const order = await db.prepare(
      "SELECT client_name FROM orders WHERE id = ?"
    ).bind(orderId).first();
    
    const clientName = order ? (order.client_name as string) : null;
    
    // INVENTORY ADJUSTMENT LOGIC (Normal + Special Stock)
    const stockWarnings: string[] = [];
    
    // Case 1: Product changed
    if (oldProductId !== newProductId) {
      console.log("Product changed from", oldProductId, "to", newProductId);
      
      // Return stock to old product
      if (oldProductId && oldQuantity > 0) {
        const oldProduct = await db.prepare(
          "SELECT id, name, has_inventory, stock_quantity FROM products WHERE id = ?"
        ).bind(oldProductId).first();
        
        if (oldProduct && oldProduct.has_inventory) {
          // Return NORMAL stock
          const returnedStock = (oldProduct.stock_quantity as number) + oldQuantity;
          await db.prepare(
            "UPDATE products SET stock_quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
          ).bind(returnedStock, oldProductId).run();
          console.log(`Returned ${oldQuantity} units to ${oldProduct.name}, new stock: ${returnedStock}`);
          
          // Return SPECIAL stock if exists
          if (clientName) {
            const specialStock = await db.prepare(
              "SELECT id, special_stock_used FROM client_special_stock WHERE client_name = ? AND product_id = ?"
            ).bind(clientName, oldProductId).first();
            
            if (specialStock) {
              const currentUsed = (specialStock.special_stock_used as number) || 0;
              const newUsed = Math.max(0, currentUsed - oldQuantity);
              
              await db.prepare(
                "UPDATE client_special_stock SET special_stock_used = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
              ).bind(newUsed, specialStock.id).run();
              
              console.log(`Returned ${oldQuantity} to special stock: ${currentUsed} → ${newUsed}`);
            }
          }
        }
      }
      
      // Deduct stock from new product
      if (newProductId && newQuantity > 0) {
        const newProduct = await db.prepare(
          "SELECT id, name, has_inventory, stock_quantity FROM products WHERE id = ?"
        ).bind(newProductId).first();
        
        if (newProduct && newProduct.has_inventory) {
          // Deduct NORMAL stock
          const newStock = (newProduct.stock_quantity as number) - newQuantity;
          await db.prepare(
            "UPDATE products SET stock_quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
          ).bind(newStock, newProductId).run();
          console.log(`Deducted ${newQuantity} units from ${newProduct.name}, new stock: ${newStock}`);
          
          if (newStock < 0) {
            stockWarnings.push(`⚠️ ${newProduct.name}: stock insuficiente, quedará en negativo (${newStock})`);
          }
          
          // Deduct SPECIAL stock if exists
          if (clientName) {
            const specialStock = await db.prepare(
              "SELECT id, special_stock_used, special_stock_limit FROM client_special_stock WHERE client_name = ? AND product_id = ?"
            ).bind(clientName, newProductId).first();
            
            if (specialStock) {
              const currentUsed = (specialStock.special_stock_used as number) || 0;
              const newUsed = currentUsed + newQuantity;
              
              await db.prepare(
                "UPDATE client_special_stock SET special_stock_used = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
              ).bind(newUsed, specialStock.id).run();
              
              console.log(`Deducted ${newQuantity} from special stock: ${currentUsed} → ${newUsed}`);
            }
          }
        }
      }
    }
    // Case 2: Quantity changed for same product
    else if (oldProductId && newQuantity !== oldQuantity) {
      console.log("Quantity changed from", oldQuantity, "to", newQuantity);
      
      const product = await db.prepare(
        "SELECT id, name, has_inventory, stock_quantity FROM products WHERE id = ?"
      ).bind(oldProductId).first();
      
      if (product && product.has_inventory) {
        const delta = newQuantity - oldQuantity; // positive = need more stock, negative = return stock
        
        // Adjust NORMAL stock
        const newStock = (product.stock_quantity as number) - delta;
        
        await db.prepare(
          "UPDATE products SET stock_quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
        ).bind(newStock, oldProductId).run();
        
        console.log(`Adjusted ${product.name} stock by ${-delta} (delta: ${delta}), new stock: ${newStock}`);
        
        if (newStock < 0) {
          stockWarnings.push(`⚠️ ${product.name}: stock insuficiente, quedará en negativo (${newStock})`);
        }
        
        // Adjust SPECIAL stock if exists
        if (clientName) {
          const specialStock = await db.prepare(
            "SELECT id, special_stock_used, special_stock_limit FROM client_special_stock WHERE client_name = ? AND product_id = ?"
          ).bind(clientName, oldProductId).first();
          
          if (specialStock) {
            const currentUsed = (specialStock.special_stock_used as number) || 0;
            const newUsed = Math.max(0, currentUsed + delta); // No puede ser negativo
            
            await db.prepare(
              "UPDATE client_special_stock SET special_stock_used = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
            ).bind(newUsed, specialStock.id).run();
            
            console.log(`Adjusted special stock by ${delta}: ${currentUsed} → ${newUsed}`);
          }
        }
      }
    }
    
    // Update item
    const result = await db.prepare(
      "UPDATE order_items SET quantity = ?, unit_price = ?, total_price = ?, description = ?, product_id = ?, updated_at = CURRENT_TIMESTAMP WHERE order_id = ? AND item_number = ?"
    ).bind(newQuantity, newPrice, totalPrice, newDescription, newProductId, orderId, itemNumber).run();
    
    if (!result.success) {
      console.error("Database update failed");
      return c.json({ error: "Error al actualizar el ítem en la base de datos" }, 500);
    }
    
    console.log("Item updated successfully, recalculating order totals");
    
    // Recalculate order totals
    const { results: items } = await db.prepare(
      "SELECT total_price FROM order_items WHERE order_id = ?"
    ).bind(orderId).all();
    
    const subtotal = items.reduce((sum, item: any) => sum + (item.total_price || 0), 0);
    const ivaAmount = Math.round(subtotal * 0.19);
    const total = subtotal + ivaAmount;
    
    console.log("New order totals:", { subtotal, ivaAmount, total });
    
    // Update order totals
    const orderUpdateResult = await db.prepare(
      "UPDATE orders SET subtotal = ?, iva_amount = ?, total = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(subtotal, ivaAmount, total, orderId).run();
    
    if (!orderUpdateResult.success) {
      console.error("Failed to update order totals");
    }
    
    console.log("Update completed successfully");
    return c.json({ 
      success: true, 
      message: "Ítem actualizado exitosamente",
      stockWarnings: stockWarnings.length > 0 ? stockWarnings : undefined
    });
  } catch (error) {
    console.error("Error updating item - exception:", error);
    return c.json({ 
      error: "Error al actualizar el ítem", 
      details: error instanceof Error ? error.message : String(error)
    }, 500);
  }
});

// Reserve a new order number (creates placeholder order)
// PROTECCIÓN ESTRICTA: Garantiza números consecutivos únicos sin duplicados
app.post("/api/orders/reserve", async (c) => {
  const db = c.env.DB;
  
  try {
    // Usar hora de Colombia (UTC-5)
    const colombiaTime = getColombiaDateTime();
    const orderDate = colombiaTime.date;
    const orderTime = colombiaTime.time;
    
    // Sistema de reintentos para garantizar 100% seguridad con concurrencia alta
    const MAX_RETRY_ATTEMPTS = 5;
    
    for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt++) {
      // PASO 1: Incremento atómico del contador
      // Esta operación es atómica - cada usuario obtiene un número único garantizado
      const incrementResult = await db.prepare(
        "UPDATE company_settings SET next_order_number = next_order_number + 1 WHERE id = 1"
      ).run();
      
      if (!incrementResult.success) {
        console.error('❌ Failed to increment order counter');
        continue; // Reintentar
      }
      
      // PASO 2: Leer el valor recién incrementado
      const settings = await db.prepare(
        "SELECT next_order_number FROM company_settings WHERE id = 1"
      ).first();
      
      if (!settings || !settings.next_order_number) {
        console.error('❌ company_settings not found');
        continue; // Reintentar
      }
      
      // El número reservado es el valor recién incrementado menos 1
      const orderId = (settings.next_order_number as number) - 1;
      const orderNumber = `OP-${String(orderId).padStart(6, '0')}`;
      
      console.log(`📝 Attempt ${attempt}: Reserving order ID=${orderId}, Number=${orderNumber}`);
      
      // PASO 3: Intentar crear el placeholder
      // El UNIQUE constraint en order_number previene duplicados automáticamente
      try {
        const orderResult = await db.prepare(
          `INSERT INTO orders (
            id,
            order_number,
            client_name,
            vendor_name,
            subtotal,
            iva_percentage,
            iva_amount,
            total,
            order_date,
            order_time
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          orderId,
          orderNumber,
          'RESERVADO',
          'SISTEMA',
          0,
          0,
          0,
          0,
          orderDate,
          orderTime
        ).run();
        
        if (orderResult.success) {
          // ✅ ÉXITO - Número reservado correctamente
          console.log(`✅ SUCCESS: Order ${orderNumber} reserved (attempt ${attempt})`);
          return c.json({
            orderId,
            orderNumber,
            orderDate,
            orderTime
          });
        } else {
          // Error inesperado en el INSERT
          console.warn(`⚠️ Insert failed for ${orderNumber}, retrying... (attempt ${attempt})`);
          continue; // Reintentar con nuevo número
        }
      } catch (insertError: any) {
        // Si falla por UNIQUE constraint, simplemente reintentamos con el siguiente número
        // Esto puede pasar si hay condición de carrera extrema
        console.warn(`⚠️ Constraint violation for ${orderNumber}, retrying... (attempt ${attempt})`);
        continue; // Reintentar con nuevo número
      }
    }
    
    // Si después de 5 intentos no pudo reservar, error crítico
    console.error('❌ CRITICAL: Failed to reserve order number after 5 attempts');
    return c.json({ error: "Error crítico: no se pudo reservar número de orden. Intente de nuevo." }, 500);
    
  } catch (error: any) {
    console.error("❌ CRITICAL ERROR in order reservation:", error);
    return c.json({ 
      error: "Error crítico al reservar número de orden",
      details: error.message || String(error)
    }, 500);
  }
});

app.post("/api/orders", async (c) => {
  const db = c.env.DB;
  const { 
    orderId,
    orderNumber,
    clientName,
    clientNit,
    clientPhone,
    clientAddress,
    clientCity,
    vendorName,
    subtotal,
    ivaPercentage,
    ivaAmount,
    total,
    observations,
    items 
  } = await c.req.json();
  
  // VALIDACIÓN ESTRICTA: Verificar datos requeridos
  if (!clientName || clientName.trim() === "") {
    return c.json({ error: "El nombre del cliente es requerido" }, 400);
  }
  
  if (!vendorName || vendorName.trim() === "") {
    return c.json({ error: "El nombre del vendedor es requerido" }, 400);
  }

  if (!orderId || !orderNumber) {
    return c.json({ error: "Número de orden inválido" }, 400);
  }
  
  // PROTECCIÓN CRÍTICA: Verificar que esta orden existe y fue reservada
  const existingOrder = await db.prepare(
    "SELECT id, order_number, client_name, vendor_name FROM orders WHERE id = ?"
  ).bind(orderId).first();
  
  if (!existingOrder) {
    console.error(`❌ CRITICAL: Attempt to save non-existent order ID ${orderId}`);
    return c.json({ 
      error: "Esta orden no fue reservada correctamente. Recargue la página e intente de nuevo." 
    }, 400);
  }
  
  // PROTECCIÓN ANTI-DUPLICADO: Verificar que el order_number coincide
  if (existingOrder.order_number !== orderNumber && existingOrder.order_number !== 'TEMP') {
    console.error(`❌ CRITICAL: Order number mismatch! Expected ${existingOrder.order_number}, got ${orderNumber}`);
    return c.json({ 
      error: "El número de orden no coincide. Esta orden puede haber sido modificada por otro usuario." 
    }, 409);
  }
  
  try {
    // Usar hora de Colombia (UTC-5)
    const colombiaTime = getColombiaDateTime();
    const orderDate = colombiaTime.date;
    const orderTime = colombiaTime.time;
    
    // Check if this is an update (order already has items)
    const { results: existingItems } = await db.prepare(
      "SELECT oi.*, p.has_inventory, p.stock_quantity FROM order_items oi LEFT JOIN products p ON oi.product_id = p.id WHERE oi.order_id = ?"
    ).bind(orderId).all();
    
    // If updating, return stock from old items first (NORMAL + SPECIAL)
    if (existingItems.length > 0) {
      console.log("📦 Updating existing order - returning old inventory first (normal + special stock)");
      
      // Get old client name from existing order to return special stock correctly
      const oldClientName = (existingOrder.client_name as string)?.trim() || '';
      
      for (const oldItem of existingItems) {
        if (oldItem.product_id && oldItem.has_inventory && oldItem.quantity) {
          // Return NORMAL stock
          const returnedStock = (oldItem.stock_quantity as number) + (oldItem.quantity as number);
          await db.prepare(
            "UPDATE products SET stock_quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
          ).bind(returnedStock, oldItem.product_id).run();
          console.log(`✅ Returned ${oldItem.quantity} units to normal stock for product ${oldItem.product_id}, new stock: ${returnedStock}`);
          
          // Return SPECIAL stock if exists for this client+product
          const specialStock = await db.prepare(
            "SELECT id, special_stock_used, special_stock_limit FROM client_special_stock WHERE TRIM(client_name) = TRIM(?) AND product_id = ?"
          ).bind(oldClientName, oldItem.product_id).first();
          
          if (specialStock) {
            const currentUsed = (specialStock.special_stock_used as number) || 0;
            const newUsed = Math.max(0, currentUsed - (oldItem.quantity as number));
            const specialLimit = (specialStock.special_stock_limit as number) || 0;
            
            await db.prepare(
              "UPDATE client_special_stock SET special_stock_used = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
            ).bind(newUsed, specialStock.id).run();
            
            console.log(`✅ DEVOLUCIÓN STOCK ESPECIAL (actualización orden): ${oldClientName} - productId ${oldItem.product_id}`);
            console.log(`   Antes: ${currentUsed} usado de ${specialLimit}`);
            console.log(`   Devuelto: ${oldItem.quantity} unidades`);
            console.log(`   Después: ${newUsed} usado de ${specialLimit}`);
            console.log(`   Disponible ahora: ${specialLimit - newUsed}`);
          }
        }
      }
    }
    
    // Update the reserved order with actual data
    // IMPORTANTE: Los campos original_* son INMUTABLES - solo se establecen en la primera guardada
    const isFirstSave = existingItems.length === 0;
    
    let updateResult;
    if (isFirstSave) {
      // Primera guardada: establecer TODOS los campos incluyendo los originales inmutables
      updateResult = await db.prepare(
        `UPDATE orders SET
          client_name = ?,
          client_nit = ?,
          client_phone = ?,
          client_address = ?,
          client_city = ?,
          vendor_name = ?,
          subtotal = ?,
          iva_percentage = ?,
          iva_amount = ?,
          total = ?,
          observations = ?,
          order_date = ?,
          order_time = ?,
          original_order_date = ?,
          original_order_time = ?,
          original_vendor_name = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`
      ).bind(
        clientName.trim(),
        clientNit?.trim() || null,
        clientPhone?.trim() || null,
        clientAddress?.trim() || null,
        clientCity?.trim() || null,
        vendorName.trim(),
        subtotal,
        ivaPercentage,
        ivaAmount,
        total,
        observations?.trim() || null,
        orderDate,
        orderTime,
        orderDate,  // original_order_date = fecha de creación
        orderTime,  // original_order_time = hora de creación
        vendorName.trim(),  // original_vendor_name = vendedor que creó la orden
        orderId
      ).run();
    } else {
      // Actualización: NO modificar vendor_name, order_date, order_time, NI los campos original_*
      updateResult = await db.prepare(
        `UPDATE orders SET
          client_name = ?,
          client_nit = ?,
          client_phone = ?,
          client_address = ?,
          client_city = ?,
          subtotal = ?,
          iva_percentage = ?,
          iva_amount = ?,
          total = ?,
          observations = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`
      ).bind(
        clientName.trim(),
        clientNit?.trim() || null,
        clientPhone?.trim() || null,
        clientAddress?.trim() || null,
        clientCity?.trim() || null,
        subtotal,
        ivaPercentage,
        ivaAmount,
        total,
        observations?.trim() || null,
        orderId
      ).run();
    }
    
    if (!updateResult.success) {
      return c.json({ error: "Error al actualizar la orden" }, 500);
    }
    
    // Delete any existing order items (in case of re-save)
    await db.prepare("DELETE FROM order_items WHERE order_id = ?").bind(orderId).run();
    
    // Insert order items and track inventory deductions
    const inventoryDeductions: { productId: number; quantity: number; productName: string }[] = [];
    
    if (items && Array.isArray(items)) {
      for (const item of items) {
        // Only insert items that have some data
        if (item.quantity > 0 || item.description || item.unitPrice > 0) {
          await db.prepare(
            `INSERT INTO order_items (
              order_id,
              item_number,
              quantity,
              description,
              referencia,
              pinza,
              lineatura,
              has_sq,
              has_c,
              has_m,
              has_y,
              has_k,
              has_grayscale,
              has_pantone,
              pantone_code,
              unit_price,
              total_price,
              product_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            orderId,
            item.itemNumber,
            item.quantity || 0,
            item.description?.trim() || null,
            item.referencia?.trim() || null,
            item.pinza?.trim() || null,
            item.lineatura?.trim() || null,
            item.hasDQ ? 1 : 0,
            item.hasC ? 1 : 0,
            item.hasM ? 1 : 0,
            item.hasY ? 1 : 0,
            item.hasK ? 1 : 0,
            item.hasGrayscale ? 1 : 0,
            item.hasPantone ? 1 : 0,
            item.pantoneCode?.trim() || null,
            item.unitPrice || 0,
            item.totalPrice || 0,
            item.productId || null
          ).run();
          
          // Track inventory deduction if product has inventory control
          if (item.productId && item.quantity > 0) {
            inventoryDeductions.push({
              productId: item.productId,
              quantity: item.quantity,
              productName: item.description || ''
            });
          }
        }
      }
    }
    
    // Deduct inventory for products with inventory control (allow negative stock)
    // AND deduct from special stock if exists for this client+product
    const stockWarnings: string[] = [];
    const specialStockMessages: string[] = [];
    
    for (const deduction of inventoryDeductions) {
      const product = await db.prepare(
        "SELECT id, name, has_inventory, stock_quantity FROM products WHERE id = ?"
      ).bind(deduction.productId).first();
      
      if (product && product.has_inventory) {
        const currentStock = (product.stock_quantity as number) || 0;
        const newStock = currentStock - deduction.quantity;
        
        // Update normal stock (allow negative values with warning)
        await db.prepare(
          "UPDATE products SET stock_quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
        ).bind(newStock, deduction.productId).run();
        
        console.log(`Deducted ${deduction.quantity} units from ${product.name}, new stock: ${newStock}`);
        
        if (newStock < 0) {
          stockWarnings.push(`⚠️ ${product.name}: stock insuficiente, quedará en negativo (${newStock})`);
        }
        
        // Check if there's special stock for this client+product
        const specialStock = await db.prepare(
          "SELECT * FROM client_special_stock WHERE client_name = ? AND product_id = ?"
        ).bind(clientName.trim(), deduction.productId).first();
        
        if (specialStock) {
          // DEDUCT from special stock too (just for control, no blocking)
          const currentSpecialUsed = (specialStock.special_stock_used as number) || 0;
          const newSpecialUsed = currentSpecialUsed + deduction.quantity;
          const specialLimit = (specialStock.special_stock_limit as number) || 0;
          const specialRemaining = specialLimit - newSpecialUsed;
          
          await db.prepare(
            "UPDATE client_special_stock SET special_stock_used = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
          ).bind(newSpecialUsed, specialStock.id).run();
          
          console.log(`Special stock for ${clientName.trim()} - ${product.name}: used ${newSpecialUsed} of ${specialLimit} (remaining: ${specialRemaining})`);
          
          // Generate informative message
          if (specialRemaining >= 0) {
            specialStockMessages.push(
              `ℹ️ Saldo especial ${clientName.trim()} - ${product.name}: ${specialRemaining} de ${specialLimit}`
            );
          } else {
            specialStockMessages.push(
              `⚠️ ${clientName.trim()} se pasó del stock especial de ${product.name} por ${Math.abs(specialRemaining)}. Solo control interno.`
            );
          }
        }
      }
    }
    
    // Fetch and return the complete order
    const order = await db.prepare(
      "SELECT * FROM orders WHERE id = ?"
    ).bind(orderId).first();
    
    // Combine all messages
    const allMessages: string[] = [];
    if (stockWarnings.length > 0) {
      allMessages.push(...stockWarnings);
    }
    if (specialStockMessages.length > 0) {
      allMessages.push(...specialStockMessages);
    }
    
    return c.json({ 
      success: true, 
      order,
      message: `Orden ${orderNumber} ${existingItems.length > 0 ? 'actualizada' : 'creada'} exitosamente`,
      stockWarnings: allMessages.length > 0 ? allMessages : undefined
    }, 201);
    
  } catch (error) {
    console.error("Error creating order:", error);
    return c.json({ error: "Error al crear la orden" }, 500);
  }
});

// Logo upload endpoint
app.post("/api/upload-logo", async (c) => {
  const bucket = c.env.R2_BUCKET;
  
  try {
    const formData = await c.req.formData();
    const file = formData.get("file") as File;
    
    if (!file) {
      return c.json({ error: "No se proporcionó ningún archivo" }, 400);
    }
    
    // Validate file type
    const allowedTypes = ["image/png", "image/jpeg", "image/jpg", "image/gif", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      return c.json({ error: "Tipo de archivo no permitido. Use PNG, JPG, GIF o WebP" }, 400);
    }
    
    // Limit file size (2MB)
    if (file.size > 2 * 1024 * 1024) {
      return c.json({ error: "El archivo es muy grande. Máximo 2MB" }, 400);
    }
    
    const ext = file.name.split('.').pop() || 'png';
    const key = `company-logo.${ext}`;
    
    // Upload to R2
    await bucket.put(key, file.stream(), {
      httpMetadata: {
        contentType: file.type,
      },
    });
    
    return c.json({ 
      success: true, 
      url: `/api/logo/${key}`,
      message: "Logo subido exitosamente"
    });
  } catch (error) {
    console.error("Error uploading logo:", error);
    return c.json({ error: "Error al subir el logo" }, 500);
  }
});

// Serve logo from R2
app.get("/api/logo/:filename", async (c) => {
  const bucket = c.env.R2_BUCKET;
  const filename = c.req.param("filename");
  
  try {
    const object = await bucket.get(filename);
    
    if (!object) {
      return c.json({ error: "Logo no encontrado" }, 404);
    }
    
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("Cache-Control", "public, max-age=31536000");
    
    return new Response(object.body, { headers });
  } catch (error) {
    console.error("Error serving logo:", error);
    return c.json({ error: "Error al obtener el logo" }, 500);
  }
});

// Time tracking endpoints
// Endpoint específico para monitoreo - incluye jornadas de hoy, con breaks activos, o sin cerrar
app.get("/api/time-entries/monitor", async (c) => {
  const db = c.env.DB;
  // Usar fecha de Colombia (UTC-5)
  const colombiaTime = getColombiaDateTime();
  const today = colombiaTime.date;
  
  // Query para obtener: jornadas de hoy O jornadas sin cerrar (abiertas)
  let query = `
    SELECT te.* FROM time_entries te
    WHERE te.entry_date = ? OR te.clock_out_at IS NULL
    ORDER BY te.entry_date DESC, te.clock_in_at DESC
  `;
  
  const { results: entries } = await db.prepare(query).bind(today).all();
  
  if (entries.length === 0) {
    return c.json([]);
  }
  
  // Fetch breaks for all entries
  const entryIds = entries.map((e: any) => e.id);
  const placeholders = entryIds.map(() => '?').join(',');
  const { results: breaks } = await db.prepare(
    `SELECT * FROM time_breaks WHERE time_entry_id IN (${placeholders}) ORDER BY time_entry_id, break_start_at`
  ).bind(...entryIds).all();
  
  // Group breaks by time_entry_id
  const breaksByEntryId = new Map<number, any[]>();
  breaks.forEach((breakItem: any) => {
    const entryId = breakItem.time_entry_id as number;
    if (!breaksByEntryId.has(entryId)) {
      breaksByEntryId.set(entryId, []);
    }
    breaksByEntryId.get(entryId)!.push(breakItem);
  });
  
  // Attach breaks to entries
  const entriesWithBreaks = entries.map((entry: any) => ({
    ...entry,
    breaks: breaksByEntryId.get(entry.id as number) || []
  }));
  
  return c.json(entriesWithBreaks);
});

app.get("/api/time-entries/today", async (c) => {
  const db = c.env.DB;
  // Usar fecha de Colombia (UTC-5)
  const colombiaTime = getColombiaDateTime();
  const today = colombiaTime.date;
  
  const { results: entries } = await db.prepare(
    "SELECT * FROM time_entries WHERE entry_date = ? ORDER BY clock_in_at DESC"
  ).bind(today).all();
  
  if (entries.length === 0) {
    return c.json([]);
  }
  
  // Fetch breaks for all entries
  const entryIds = entries.map((e: any) => e.id);
  const placeholders = entryIds.map(() => '?').join(',');
  const { results: breaks } = await db.prepare(
    `SELECT * FROM time_breaks WHERE time_entry_id IN (${placeholders}) ORDER BY time_entry_id, break_start_at`
  ).bind(...entryIds).all();
  
  // Group breaks by time_entry_id
  const breaksByEntryId = new Map<number, any[]>();
  breaks.forEach((breakItem: any) => {
    const entryId = breakItem.time_entry_id as number;
    if (!breaksByEntryId.has(entryId)) {
      breaksByEntryId.set(entryId, []);
    }
    breaksByEntryId.get(entryId)!.push(breakItem);
  });
  
  // Attach breaks to entries
  const entriesWithBreaks = entries.map((entry: any) => ({
    ...entry,
    breaks: breaksByEntryId.get(entry.id as number) || []
  }));
  
  return c.json(entriesWithBreaks);
});

// Get active time entry for a user (any date) - includes OPEN and ON_BREAK status
app.get("/api/time-entries/active", async (c) => {
  const db = c.env.DB;
  const userId = c.req.query("user_id");
  
  if (!userId) {
    return c.json({ error: "user_id es requerido" }, 400);
  }
  
  try {
    // Buscar CUALQUIER jornada activa del usuario (OPEN o ON_BREAK), sin importar la fecha
    const activeEntry = await db.prepare(
      "SELECT * FROM time_entries WHERE user_id = ? AND status IN ('OPEN', 'ON_BREAK') ORDER BY clock_in_at DESC LIMIT 1"
    ).bind(userId).first();
    
    if (!activeEntry) {
      return c.json({ entry: null, activeBreak: null, status: 'IDLE', hasCompletedBreak: false });
    }
    
    // Si hay jornada activa, buscar si hay break activo
    const activeBreak = await db.prepare(
      "SELECT * FROM time_breaks WHERE time_entry_id = ? AND break_end_at IS NULL ORDER BY break_start_at DESC LIMIT 1"
    ).bind(activeEntry.id).first();
    
    // NUEVO: Verificar si ya existe algún break completado en esta jornada
    const completedBreak = await db.prepare(
      "SELECT * FROM time_breaks WHERE time_entry_id = ? AND break_end_at IS NOT NULL LIMIT 1"
    ).bind(activeEntry.id).first();
    
    return c.json({ 
      entry: activeEntry, 
      activeBreak: activeBreak || null,
      status: activeEntry.status, // OPEN o ON_BREAK
      hasCompletedBreak: !!completedBreak // true si ya se usó el break
    });
  } catch (error) {
    console.error("Error fetching active time entry:", error);
    return c.json({ error: "Error al obtener jornada activa" }, 500);
  }
});

app.get("/api/time-entries", async (c) => {
  try {
    const db = c.env.DB;
    const page = parseInt(c.req.query("page") || "1");
    const limit = parseInt(c.req.query("limit") || "500");
    const offset = (page - 1) * limit;
  
  // Get total count for pagination metadata
  const countResult = await db.prepare("SELECT COUNT(*) as total FROM time_entries").first();
  const total = (countResult?.total as number) || 0;
  
  const { results: entries } = await db.prepare(
    "SELECT * FROM time_entries ORDER BY entry_date DESC, clock_in_at DESC LIMIT ? OFFSET ?"
  ).bind(limit, offset).all();
  
  if (entries.length === 0) {
    return c.json([], 200, {
      'X-Total-Count': '0',
      'X-Page': page.toString(),
      'X-Limit': limit.toString(),
      'X-Total-Pages': '0'
    });
  }
  
  // Fetch ALL breaks in batches to avoid SQLite variable limit (999)
  const entryIds = entries.map((e: any) => e.id);
  const allBreaks: any[] = [];
  const batchSize = 100; // Process 100 entries at a time
  
  for (let i = 0; i < entryIds.length; i += batchSize) {
    const batch = entryIds.slice(i, i + batchSize);
    const placeholders = batch.map(() => '?').join(',');
    const { results: batchBreaks } = await db.prepare(
      `SELECT * FROM time_breaks WHERE time_entry_id IN (${placeholders}) ORDER BY time_entry_id, break_start_at`
    ).bind(...batch).all();
    allBreaks.push(...batchBreaks);
  }
  
  // Group breaks by time_entry_id
  const breaksByEntryId = new Map<number, any[]>();
  allBreaks.forEach((breakItem: any) => {
    const entryId = breakItem.time_entry_id as number;
    if (!breaksByEntryId.has(entryId)) {
      breaksByEntryId.set(entryId, []);
    }
    breaksByEntryId.get(entryId)!.push(breakItem);
  });
  
  // Attach breaks to entries
  const entriesWithBreaks = entries.map((entry: any) => ({
    ...entry,
    breaks: breaksByEntryId.get(entry.id) || []
  }));
  
  return c.json(entriesWithBreaks, 200, {
    'X-Total-Count': total.toString(),
    'X-Page': page.toString(),
    'X-Limit': limit.toString(),
    'X-Total-Pages': Math.ceil(total / limit).toString()
  });
  } catch (error) {
    console.error("Error fetching time entries:", error);
    return c.json({ 
      error: "Error al cargar registros de jornada", 
      details: error instanceof Error ? error.message : String(error)
    }, 500);
  }
});

app.post("/api/time-entries", async (c) => {
  const db = c.env.DB;
  const { user_id, user_name } = await c.req.json();
  
  if (!user_id || !user_name) {
    return c.json({ error: "Usuario requerido" }, 400);
  }
  
  // Usar hora de Colombia (UTC-5) en lugar de UTC
  const colombiaTime = getColombiaDateTime();
  const now = colombiaTime.iso;
  const today = colombiaTime.date;
  
  // PROTECCIÓN DOBLE: Verificar tanto por fecha como por usuario
  // Esto previene crear múltiples entradas si hay clics rápidos
  const activeTodayEntry = await db.prepare(
    "SELECT id, entry_date, clock_in_at, clock_out_at, user_id, status FROM time_entries WHERE user_id = ? AND entry_date = ? AND status = 'OPEN' ORDER BY id DESC LIMIT 1"
  ).bind(user_id, today).first();
  
  if (activeTodayEntry) {
    // Ya existe una jornada activa para este usuario hoy - retornarla sin crear duplicado
    return c.json(activeTodayEntry, 200);
  }
  
  // Verificación adicional: asegurar que no hay ninguna entrada activa sin cerrar del mismo usuario
  const anyActiveEntry = await db.prepare(
    "SELECT id, entry_date, status FROM time_entries WHERE user_id = ? AND status = 'OPEN' ORDER BY id DESC LIMIT 1"
  ).bind(user_id).first();
  
  if (anyActiveEntry && anyActiveEntry.entry_date !== today) {
    // Hay una jornada de otro día sin cerrar - informar al usuario
    return c.json({ 
      error: `Tienes una jornada abierta del ${anyActiveEntry.entry_date}. Por favor, cierra esa jornada primero o contacta al administrador.` 
    }, 400);
  }
  
  // Crear nueva entrada para hoy
  const isCTPOperator = user_id === -1 ? 1 : 0;
  const { success, meta } = await db.prepare(
    "INSERT INTO time_entries (user_id, user_name, clock_in_at, entry_date, is_ctp_operator, status) VALUES (?, ?, ?, ?, ?, 'OPEN')"
  ).bind(user_id, user_name, now, today, isCTPOperator).run();
  
  if (success) {
    const entry = await db.prepare(
      "SELECT * FROM time_entries WHERE id = ?"
    ).bind(meta.last_row_id).first();
    return c.json(entry, 201);
  }
  
  return c.json({ error: "Error al registrar entrada" }, 500);
});

app.put("/api/time-entries/:id/clock-out", async (c) => {
  const db = c.env.DB;
  const entryId = c.req.param("id");
  
  const entry = await db.prepare(
    "SELECT * FROM time_entries WHERE id = ?"
  ).bind(entryId).first();
  
  if (!entry) {
    return c.json({ error: "Entrada no encontrada" }, 404);
  }
  
  if (entry.clock_out_at) {
    return c.json({ error: "Esta entrada ya fue finalizada" }, 400);
  }
  
  // Usar hora de Colombia (UTC-5)
  const colombiaTime = getColombiaDateTime();
  const now = colombiaTime.iso;
  
  // Subtract break time
  const { results: breaks } = await db.prepare(
    "SELECT * FROM time_breaks WHERE time_entry_id = ?"
  ).bind(entryId).all();
  
  let totalBreakMinutes = 0;
  for (const breakEntry of breaks) {
    if (breakEntry.break_duration_minutes) {
      totalBreakMinutes += breakEntry.break_duration_minutes as number;
    }
  }
  
  // Calcular horas diurnas y nocturnas según ley colombiana
  const { dayHours, nightHours, totalHours } = calculateDayNightHours(
    entry.clock_in_at as string,
    now,
    totalBreakMinutes
  );
  
  // NO calcular horas extras aquí - se calculan al nivel del período en la liquidación
  // Solo guardar 0s por ahora, el frontend actualizará estos valores cuando guarde la liquidación
  let extraDayHours = 0;
  let extraNightHours = 0;
  let extraDayValue = 0;
  let extraNightValue = 0;
  let dominicalValue = 0;
  
  const { success } = await db.prepare(
    `UPDATE time_entries 
     SET clock_out_at = ?, total_hours = ?, day_hours = ?, night_hours = ?, 
         extra_day_hours = ?, extra_night_hours = ?, 
         extra_day_value = ?, extra_night_value = ?, dominical_value = ?,
         status = 'CLOSED', updated_at = CURRENT_TIMESTAMP 
     WHERE id = ?`
  ).bind(
    now, totalHours, dayHours, nightHours,
    extraDayHours, extraNightHours,
    extraDayValue, extraNightValue, dominicalValue,
    entryId
  ).run();
  
  if (success) {
    const updatedEntry = await db.prepare(
      "SELECT * FROM time_entries WHERE id = ?"
    ).bind(entryId).first();
    return c.json(updatedEntry);
  }
  
  return c.json({ error: "Error al registrar salida" }, 500);
});

app.get("/api/time-breaks/active", async (c) => {
  const db = c.env.DB;
  const userId = c.req.query("user_id");
  
  if (!userId) {
    return c.json({ break: null });
  }
  
  // Get active break for this specific user
  const activeBreak = await db.prepare(
    `SELECT tb.* FROM time_breaks tb
     JOIN time_entries te ON tb.time_entry_id = te.id
     WHERE te.user_id = ? AND tb.break_end_at IS NULL
     ORDER BY tb.break_start_at DESC LIMIT 1`
  ).bind(userId).first();
  
  return c.json({ break: activeBreak || null });
});

app.post("/api/time-breaks", async (c) => {
  const db = c.env.DB;
  const { time_entry_id, break_type } = await c.req.json();
  
  if (!time_entry_id) {
    return c.json({ error: "ID de entrada requerido" }, 400);
  }
  
  // Check if there's already an active break
  const activeBreak = await db.prepare(
    "SELECT id FROM time_breaks WHERE time_entry_id = ? AND break_end_at IS NULL"
  ).bind(time_entry_id).first();
  
  if (activeBreak) {
    return c.json({ error: "Ya tienes una pausa activa" }, 400);
  }
  
  // Usar hora de Colombia (UTC-5)
  const colombiaTime = getColombiaDateTime();
  const now = colombiaTime.iso;
  
  const { success, meta } = await db.prepare(
    "INSERT INTO time_breaks (time_entry_id, break_start_at, break_type) VALUES (?, ?, ?)"
  ).bind(time_entry_id, now, break_type || 'break').run();
  
  if (success) {
    // Actualizar status de time_entry a ON_BREAK
    await db.prepare(
      "UPDATE time_entries SET status = 'ON_BREAK', updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(time_entry_id).run();
    
    const breakEntry = await db.prepare(
      "SELECT * FROM time_breaks WHERE id = ?"
    ).bind(meta.last_row_id).first();
    return c.json(breakEntry, 201);
  }
  
  return c.json({ error: "Error al iniciar pausa" }, 500);
});

app.put("/api/time-breaks/:id/end", async (c) => {
  const db = c.env.DB;
  const breakId = c.req.param("id");
  
  const breakEntry = await db.prepare(
    "SELECT * FROM time_breaks WHERE id = ?"
  ).bind(breakId).first();
  
  if (!breakEntry) {
    return c.json({ error: "Pausa no encontrada" }, 404);
  }
  
  if (breakEntry.break_end_at) {
    return c.json({ error: "Esta pausa ya fue finalizada" }, 400);
  }
  
  // Usar hora de Colombia (UTC-5)
  const colombiaTime = getColombiaDateTime();
  const now = colombiaTime.iso;
  const breakStart = new Date(breakEntry.break_start_at as string).getTime();
  const breakEnd = new Date(now).getTime();
  
  const breakDurationMinutes = Math.floor((breakEnd - breakStart) / (1000 * 60));
  
  const { success } = await db.prepare(
    "UPDATE time_breaks SET break_end_at = ?, break_duration_minutes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
  ).bind(now, breakDurationMinutes, breakId).run();
  
  if (success) {
    // Actualizar status de time_entry de vuelta a OPEN
    await db.prepare(
      "UPDATE time_entries SET status = 'OPEN', updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(breakEntry.time_entry_id).run();
    
    const updatedBreak = await db.prepare(
      "SELECT * FROM time_breaks WHERE id = ?"
    ).bind(breakId).first();
    return c.json(updatedBreak);
  }
  
  return c.json({ error: "Error al finalizar pausa" }, 500);
});

// Holidays endpoints
app.get("/api/holidays", async (c) => {
  const db = c.env.DB;
  const year = c.req.query("year");
  
  if (year) {
    const { results } = await db.prepare(
      "SELECT * FROM holidays WHERE strftime('%Y', holiday_date) = ? ORDER BY holiday_date"
    ).bind(year).all();
    return c.json(results);
  }
  
  const { results } = await db.prepare(
    "SELECT * FROM holidays ORDER BY holiday_date DESC LIMIT 100"
  ).all();
  return c.json(results);
});

app.post("/api/holidays/seed", async (c) => {
  const db = c.env.DB;
  const { year } = await c.req.json();
  
  if (!year) {
    return c.json({ error: "El año es requerido" }, 400);
  }
  
  try {
    const holidays = getColombianHolidays(parseInt(year));
    
    // Delete existing holidays for this year
    await db.prepare(
      "DELETE FROM holidays WHERE strftime('%Y', holiday_date) = ?"
    ).bind(year.toString()).run();
    
    // Insert new holidays
    for (const holiday of holidays) {
      const dateStr = holiday.date.toISOString().split('T')[0];
      await db.prepare(
        "INSERT INTO holidays (holiday_date, holiday_name, is_monday_law) VALUES (?, ?, ?)"
      ).bind(dateStr, holiday.name, holiday.isMondayLaw ? 1 : 0).run();
    }
    
    return c.json({ 
      success: true, 
      count: holidays.length,
      message: `Se cargaron ${holidays.length} festivos para ${year}`
    });
  } catch (error) {
    console.error("Error seeding holidays:", error);
    return c.json({ error: "Error al cargar festivos" }, 500);
  }
});

// Company Settings endpoints
app.get("/api/settings", async (c) => {
  const db = c.env.DB;
  const settings = await db.prepare(
    "SELECT * FROM company_settings WHERE id = 1"
  ).first();
  
  // Get the current max order ID to show in settings
  const maxOrder = await db.prepare(
    "SELECT MAX(id) as max_id FROM orders"
  ).first();
  
  const currentMaxOrder = (maxOrder?.max_id as number) || 0;
  
  if (!settings) {
    // Return default settings if none exist
    return c.json({
      id: 1,
      company_name: 'PUNTOGRAF',
      nit: '900.xxx.xxx-x',
      phone: '(601) XXX-XXXX',
      address: 'Calle XX #XX-XX',
      logo_url: null,
      next_order_number: currentMaxOrder + 1,
      current_max_order: currentMaxOrder,
      operario_ctp_user: '3122032774',
      operario_ctp_pin: '1234',
      default_day_rate: 7959,
      default_night_rate: 10745,
      default_extra_day_rate: 9948,
      default_extra_night_rate: 13928,
      default_holiday_rate: 14925,
      scheduled_hours_lunes: 8,
      scheduled_hours_martes: 8,
      scheduled_hours_miercoles: 8,
      scheduled_hours_jueves: 8,
      scheduled_hours_viernes: 8,
      scheduled_hours_sabado: 4,
      scheduled_hours_domingo: 0,
      print_vertical_scale: 1.0,
      print_unit_price_scale: 1.0,
      print_total_price_scale: 1.0,
      print_email_scale: 1.0
    });
  }
  
  return c.json({
    ...settings,
    current_max_order: currentMaxOrder,
    operario_ctp_user: settings.operario_ctp_user || '3122032774',
    operario_ctp_pin: settings.operario_ctp_pin || '1234',
    operario_ctp_name: settings.operario_ctp_name || 'Operario CTP',
    default_day_rate: settings.default_day_rate || 7959,
    default_night_rate: settings.default_night_rate || 10745,
    default_extra_day_rate: settings.default_extra_day_rate || 9948,
    default_extra_night_rate: settings.default_extra_night_rate || 13928,
    default_holiday_rate: settings.default_holiday_rate || 14925,
    scheduled_hours_lunes: settings.scheduled_hours_lunes ?? 8,
    scheduled_hours_martes: settings.scheduled_hours_martes ?? 8,
    scheduled_hours_miercoles: settings.scheduled_hours_miercoles ?? 8,
    scheduled_hours_jueves: settings.scheduled_hours_jueves ?? 8,
    scheduled_hours_viernes: settings.scheduled_hours_viernes ?? 8,
    scheduled_hours_sabado: settings.scheduled_hours_sabado ?? 4,
    scheduled_hours_domingo: settings.scheduled_hours_domingo ?? 0,
    print_vertical_scale: settings.print_vertical_scale ?? 1.0,
    print_unit_price_scale: settings.print_unit_price_scale ?? 1.0,
    print_total_price_scale: settings.print_total_price_scale ?? 1.0,
    print_email_scale: settings.print_email_scale ?? 1.0
  });
});

app.put("/api/settings", async (c) => {
  const db = c.env.DB;
  const { company_name, nit, phone, address, city, country, email, whatsapp, logo_url, logo_size, print_font_size, print_row_height, print_header_size, print_order_box_size, print_table_height, print_totals_size, print_margin_top, print_margin_left, print_margin_right, print_gap_header_table, print_gap_table_footer, print_global_scale, print_font_scale, print_logo_height, print_company_text_scale, print_direccion_scale, print_telefono_scale, print_whatsapp_scale, print_cliente_scale, print_orden_titulo_scale, print_orden_numero_scale, print_fecha_vendedor_scale, print_table_header_scale, print_item_cant_scale, print_description_font_scale, print_product_col_scale, print_price_col_scale, print_observaciones_scale, print_totals_label_scale, print_totals_value_scale, print_vertical_scale, print_unit_price_scale, print_total_price_scale, print_email_scale, next_order_number, bank_info_business, bank_info_personal, operario_ctp_user, operario_ctp_pin, operario_ctp_name, default_day_rate, default_night_rate, default_extra_day_rate, default_extra_night_rate, default_holiday_rate, scheduled_hours_lunes, scheduled_hours_martes, scheduled_hours_miercoles, scheduled_hours_jueves, scheduled_hours_viernes, scheduled_hours_sabado, scheduled_hours_domingo, salud_porcentaje, pension_porcentaje } = await c.req.json();
  
  if (!company_name || company_name.trim() === "") {
    return c.json({ error: "El nombre de la empresa es requerido" }, 400);
  }
  
  // Validate next_order_number if provided
  if (next_order_number !== undefined) {
    const maxOrder = await db.prepare(
      "SELECT MAX(id) as max_id FROM orders"
    ).first();
    
    const currentMaxOrder = (maxOrder?.max_id as number) || 0;
    
    if (next_order_number < 1) {
      return c.json({ error: "El número consecutivo debe ser mayor a 0" }, 400);
    }
    
    if (next_order_number <= currentMaxOrder) {
      return c.json({ error: `El número consecutivo debe ser mayor a ${currentMaxOrder}` }, 400);
    }
  }
  
  try {
    await db.prepare(
      `UPDATE company_settings 
       SET company_name = ?, 
           nit = ?, 
           phone = ?, 
           address = ?, 
           city = ?,
           country = ?,
           email = ?,
           whatsapp = ?,
           logo_url = ?,
           logo_size = ?,
           print_font_size = ?,
           print_row_height = ?,
           print_header_size = ?,
           print_order_box_size = ?,
           print_table_height = ?,
           print_totals_size = ?,
           print_margin_top = ?,
           print_margin_left = ?,
           print_margin_right = ?,
           print_gap_header_table = ?,
           print_gap_table_footer = ?,
           print_global_scale = ?,
           print_font_scale = ?,
           print_logo_height = ?,
           print_company_text_scale = ?,
           print_direccion_scale = ?,
           print_telefono_scale = ?,
           print_whatsapp_scale = ?,
           print_cliente_scale = ?,
           print_orden_titulo_scale = ?,
           print_orden_numero_scale = ?,
           print_fecha_vendedor_scale = ?,
           print_table_header_scale = ?,
           print_item_cant_scale = ?,
           print_description_font_scale = ?,
           print_product_col_scale = ?,
           print_price_col_scale = ?,
           print_observaciones_scale = ?,
           print_totals_label_scale = ?,
           print_totals_value_scale = ?,
           print_vertical_scale = ?,
           print_unit_price_scale = ?,
           print_total_price_scale = ?,
           print_email_scale = ?,
           next_order_number = ?,
           bank_info_business = ?,
           bank_info_personal = ?,
           operario_ctp_user = ?,
           operario_ctp_pin = ?,
           operario_ctp_name = ?,
           default_day_rate = ?,
           default_night_rate = ?,
           default_extra_day_rate = ?,
           default_extra_night_rate = ?,
           default_holiday_rate = ?,
           scheduled_hours_lunes = ?,
           scheduled_hours_martes = ?,
           scheduled_hours_miercoles = ?,
           scheduled_hours_jueves = ?,
           scheduled_hours_viernes = ?,
           scheduled_hours_sabado = ?,
           scheduled_hours_domingo = ?,
           salud_porcentaje = ?,
           pension_porcentaje = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 1`
    ).bind(
      company_name.trim(),
      nit?.trim() || null,
      phone?.trim() || null,
      address?.trim() || null,
      city?.trim() || null,
      country?.trim() || 'Colombia',
      email?.trim() || null,
      whatsapp?.trim() || null,
      logo_url?.trim() || null,
      logo_size || 'medium',
      print_font_size || 'normal',
      print_row_height || 4.1,
      print_header_size || 1.0,
      print_order_box_size || 1.0,
      print_table_height || 68,
      print_totals_size || 1.0,
      print_margin_top ?? 3,
      print_margin_left ?? 3,
      print_margin_right ?? 3,
      print_gap_header_table ?? 2,
      print_gap_table_footer ?? 2,
      print_global_scale ?? 1.0,
      print_font_scale ?? 1.0,
      print_logo_height ?? 14,
      print_company_text_scale ?? 1.0,
      print_direccion_scale ?? 1.0,
      print_telefono_scale ?? 1.0,
      print_whatsapp_scale ?? 1.0,
      print_cliente_scale ?? 1.0,
      print_orden_titulo_scale ?? 1.0,
      print_orden_numero_scale ?? 1.0,
      print_fecha_vendedor_scale ?? 1.0,
      print_table_header_scale ?? 1.0,
      print_item_cant_scale ?? 1.0,
      print_description_font_scale ?? 1.0,
      print_product_col_scale ?? 1.0,
      print_price_col_scale ?? 1.0,
      print_observaciones_scale ?? 1.0,
      print_totals_label_scale ?? 1.0,
      print_totals_value_scale ?? 1.0,
      print_vertical_scale ?? 1.0,
      print_unit_price_scale ?? 1.0,
      print_total_price_scale ?? 1.0,
      print_email_scale ?? 1.0,
      next_order_number || 1,
      bank_info_business || null,
      bank_info_personal || null,
      operario_ctp_user?.trim() || '3122032774',
      operario_ctp_pin?.trim() || '1234',
      operario_ctp_name?.trim() || 'Operario CTP',
      default_day_rate ?? 7959,
      default_night_rate ?? 10745,
      default_extra_day_rate ?? 9948,
      default_extra_night_rate ?? 13928,
      default_holiday_rate ?? 14925,
      scheduled_hours_lunes ?? 8,
      scheduled_hours_martes ?? 8,
      scheduled_hours_miercoles ?? 8,
      scheduled_hours_jueves ?? 8,
      scheduled_hours_viernes ?? 8,
      scheduled_hours_sabado ?? 4,
      scheduled_hours_domingo ?? 0,
      salud_porcentaje ?? 4,
      pension_porcentaje ?? 4
    ).run();
    
    const settings = await db.prepare(
      "SELECT * FROM company_settings WHERE id = 1"
    ).first();
    
    return c.json({ success: true, settings });
  } catch (error) {
    console.error("Error updating settings:", error);
    return c.json({ error: "Error al actualizar la configuración" }, 500);
  }
});

// Absence management endpoints
app.get("/api/absences", async (c) => {
  const db = c.env.DB;
  const page = parseInt(c.req.query("page") || "1");
  const limit = parseInt(c.req.query("limit") || "500");
  const offset = (page - 1) * limit;
  
  // Get total count for pagination metadata
  const countResult = await db.prepare("SELECT COUNT(*) as total FROM absences").first();
  const total = (countResult?.total as number) || 0;
  
  const { results } = await db.prepare(
    "SELECT * FROM absences ORDER BY absence_date DESC LIMIT ? OFFSET ?"
  ).bind(limit, offset).all();
  
  return c.json(results, 200, {
    'X-Total-Count': total.toString(),
    'X-Page': page.toString(),
    'X-Limit': limit.toString(),
    'X-Total-Pages': Math.ceil(total / limit).toString()
  });
});

app.get("/api/absences/user/:userId", async (c) => {
  const db = c.env.DB;
  const userId = c.req.param("userId");
  
  const { results } = await db.prepare(
    "SELECT * FROM absences WHERE user_id = ? ORDER BY absence_date DESC"
  ).bind(userId).all();
  return c.json(results);
});

app.post("/api/absences", async (c) => {
  const db = c.env.DB;
  const { user_id, user_name, absence_date, reason, is_justified, deducts_hours, hours_to_deduct } = await c.req.json();
  
  if (!user_id || !user_name || !absence_date) {
    return c.json({ error: "Datos incompletos" }, 400);
  }
  
  const existing = await db.prepare(
    "SELECT id FROM absences WHERE user_id = ? AND absence_date = ?"
  ).bind(user_id, absence_date).first();
  
  if (existing) {
    const { success } = await db.prepare(
      `UPDATE absences SET 
        reason = ?, 
        is_justified = ?, 
        deducts_hours = ?, 
        hours_to_deduct = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`
    ).bind(
      reason || null,
      is_justified ? 1 : 0,
      deducts_hours ? 1 : 0,
      hours_to_deduct || 8,
      existing.id
    ).run();
    
    if (success) {
      const updated = await db.prepare(
        "SELECT * FROM absences WHERE id = ?"
      ).bind(existing.id).first();
      return c.json(updated);
    }
    
    return c.json({ error: "Error al actualizar ausencia" }, 500);
  } else {
    const { success, meta } = await db.prepare(
      `INSERT INTO absences (
        user_id, user_name, absence_date, reason, 
        is_justified, deducts_hours, hours_to_deduct
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      user_id,
      user_name,
      absence_date,
      reason || null,
      is_justified ? 1 : 0,
      deducts_hours ? 1 : 0,
      hours_to_deduct || 8
    ).run();
    
    if (success) {
      const created = await db.prepare(
        "SELECT * FROM absences WHERE id = ?"
      ).bind(meta.last_row_id).first();
      return c.json(created, 201);
    }
    
    return c.json({ error: "Error al crear ausencia" }, 500);
  }
});

app.delete("/api/absences/:id", async (c) => {
  const db = c.env.DB;
  const absenceId = c.req.param("id");
  const userId = c.req.query("user_id");
  
  if (!userId) {
    return c.json({ error: "No autorizado - debe iniciar sesión" }, 401);
  }
  
  try {
    const user = await db.prepare(
      "SELECT id, name, is_admin, is_active FROM users WHERE id = ? AND is_active = 1"
    ).bind(userId).first();
    
    if (!user) {
      return c.json({ 
        error: "Sesión inválida. Por favor, cierra sesión e inicia sesión nuevamente.", 
        shouldLogout: true 
      }, 401);
    }
    
    if (user.is_admin !== 1) {
      return c.json({ error: "Solo los administradores pueden eliminar ausencias" }, 403);
    }
    
    const absence = await db.prepare(
      "SELECT id, user_name, absence_date FROM absences WHERE id = ?"
    ).bind(absenceId).first();
    
    if (!absence) {
      return c.json({ error: "Ausencia no encontrada" }, 404);
    }
    
    const result = await db.prepare(
      "DELETE FROM absences WHERE id = ?"
    ).bind(absenceId).run();
    
    if (result.success) {
      return c.json({ success: true, message: "Ausencia eliminada correctamente" });
    }
    
    return c.json({ error: "Error al eliminar ausencia - operación falló" }, 500);
  } catch (error) {
    console.error("Exception deleting absence:", error);
    return c.json({ 
      error: "Error al eliminar ausencia", 
      details: error instanceof Error ? error.message : String(error)
    }, 500);
  }
});

app.post("/api/absences/detect", async (c) => {
  const db = c.env.DB;
  const { user_id, user_name, start_date, end_date } = await c.req.json();
  
  if (!user_id || !user_name || !start_date || !end_date) {
    return c.json({ error: "Datos incompletos" }, 400);
  }
  
  const startDate = new Date(start_date);
  const endDate = new Date(end_date);
  
  const { results: entries } = await db.prepare(
    "SELECT entry_date FROM time_entries WHERE user_id = ? AND entry_date >= ? AND entry_date <= ?"
  ).bind(user_id, start_date, end_date).all();
  
  const workDates = new Set(entries.map((e: any) => e.entry_date));
  
  const years = new Set<number>();
  for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
    years.add(d.getFullYear());
  }
  
  const allHolidays: any[] = [];
  years.forEach(year => {
    const yearHolidays = getColombianHolidays(year);
    allHolidays.push(...yearHolidays);
  });
  
  const missingDays: string[] = [];
  const holidayDays: { date: string; name: string }[] = [];
  
  for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
    const dateStr = d.toISOString().split('T')[0];
    const dayOfWeek = d.getDay();
    
    if (dayOfWeek === 0) {
      continue;
    }
    
    if (workDates.has(dateStr)) {
      continue;
    }
    
    const holidayInfo = isHoliday(d, allHolidays);
    
    if (holidayInfo && isWeekday(d)) {
      holidayDays.push({
        date: dateStr,
        name: holidayInfo.name
      });
    } else if (dayOfWeek >= 1 && dayOfWeek <= 6) {
      missingDays.push(dateStr);
    }
  }
  
  const { results: existingAbsences } = await db.prepare(
    "SELECT absence_date FROM absences WHERE user_id = ? AND absence_date >= ? AND absence_date <= ?"
  ).bind(user_id, start_date, end_date).all();
  
  const existingDates = new Set(existingAbsences.map((a: any) => a.absence_date));
  
  let created = 0;
  
  for (const holiday of holidayDays) {
    if (!existingDates.has(holiday.date)) {
      await db.prepare(
        `INSERT INTO absences (
          user_id, user_name, absence_date, reason, 
          is_justified, deducts_hours, hours_to_deduct
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        user_id,
        user_name,
        holiday.date,
        `Festivo: ${holiday.name}`,
        1,
        0,
        8
      ).run();
      created++;
    }
  }
  
  for (const date of missingDays) {
    if (!existingDates.has(date)) {
      const dayDate = new Date(date);
      const dayOfWeek = dayDate.getDay();
      const expectedHours = dayOfWeek === 6 ? 4 : 8;
      
      await db.prepare(
        `INSERT INTO absences (
          user_id, user_name, absence_date, reason, 
          is_justified, deducts_hours, hours_to_deduct
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        user_id,
        user_name,
        date,
        null,
        0,
        1,
        expectedHours
      ).run();
      created++;
    }
  }
  
  return c.json({
    success: true,
    created,
    missing_days: missingDays.length,
    holidays: holidayDays.length
  });
});

// Time entry management endpoints
app.put("/api/time-entries/:id", async (c) => {
  const db = c.env.DB;
  const entryId = c.req.param("id");
  const { clock_in_at, clock_out_at, lunch_start_at, lunch_end_at, user_id } = await c.req.json();
  
  if (!user_id) {
    return c.json({ error: "No autorizado" }, 401);
  }
  
  const user = await db.prepare(
    "SELECT is_admin FROM users WHERE id = ?"
  ).bind(user_id).first();
  
  if (!user || user.is_admin !== 1) {
    return c.json({ error: "Solo los administradores pueden editar registros" }, 403);
  }
  
  if (!clock_in_at) {
    return c.json({ error: "La hora de entrada es requerida" }, 400);
  }
  
  try {
    const entry = await db.prepare(
      "SELECT * FROM time_entries WHERE id = ?"
    ).bind(entryId).first();
    
    if (!entry) {
      return c.json({ error: "Entrada no encontrada" }, 404);
    }
    
    const entryDate = new Date(clock_in_at).toISOString().split('T')[0];
    
    let totalHours: number | null = null;
    let dayHours: number | null = null;
    let nightHours: number | null = null;
    
    if (clock_out_at) {
      let breakMinutes = 0;
      if (lunch_start_at && lunch_end_at) {
        const lunchStartTime = new Date(lunch_start_at).getTime();
        const lunchEndTime = new Date(lunch_end_at).getTime();
        breakMinutes = Math.floor((lunchEndTime - lunchStartTime) / (1000 * 60));
      }
      
      const hours = calculateDayNightHours(clock_in_at, clock_out_at, breakMinutes);
      totalHours = hours.totalHours;
      dayHours = hours.dayHours;
      nightHours = hours.nightHours;
    }
    
    await db.prepare(
      "UPDATE time_entries SET clock_in_at = ?, clock_out_at = ?, total_hours = ?, day_hours = ?, night_hours = ?, entry_date = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(clock_in_at, clock_out_at, totalHours, dayHours, nightHours, entryDate, entryId).run();
    
    const lunchBreak = await db.prepare(
      "SELECT id FROM time_breaks WHERE time_entry_id = ? AND break_type = 'lunch'"
    ).bind(entryId).first();
    
    if (lunch_start_at && lunch_end_at) {
      const lunchStartTime = new Date(lunch_start_at).getTime();
      const lunchEndTime = new Date(lunch_end_at).getTime();
      const lunchDurationMinutes = Math.floor((lunchEndTime - lunchStartTime) / (1000 * 60));
      
      if (lunchBreak) {
        await db.prepare(
          "UPDATE time_breaks SET break_start_at = ?, break_end_at = ?, break_duration_minutes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
        ).bind(lunch_start_at, lunch_end_at, lunchDurationMinutes, lunchBreak.id).run();
      } else {
        await db.prepare(
          "INSERT INTO time_breaks (time_entry_id, break_start_at, break_end_at, break_duration_minutes, break_type) VALUES (?, ?, ?, ?, ?)"
        ).bind(entryId, lunch_start_at, lunch_end_at, lunchDurationMinutes, 'lunch').run();
      }
    } else if (lunchBreak) {
      await db.prepare("DELETE FROM time_breaks WHERE id = ?").bind(lunchBreak.id).run();
    }
    
    const updatedEntry = await db.prepare(
      "SELECT * FROM time_entries WHERE id = ?"
    ).bind(entryId).first();
    
    const { results: breaks } = await db.prepare(
      "SELECT * FROM time_breaks WHERE time_entry_id = ?"
    ).bind(entryId).all();
    
    return c.json({
      ...updatedEntry,
      breaks
    });
  } catch (error) {
    console.error("Error updating time entry:", error);
    return c.json({ error: "Error al actualizar la entrada" }, 500);
  }
});

app.delete("/api/time-entries/:id", async (c) => {
  const db = c.env.DB;
  const entryId = c.req.param("id");
  const userId = c.req.query("user_id");
  
  if (!userId) {
    return c.json({ error: "No autorizado" }, 401);
  }
  
  const user = await db.prepare(
    "SELECT is_admin FROM users WHERE id = ?"
  ).bind(userId).first();
  
  if (!user || user.is_admin !== 1) {
    return c.json({ error: "Solo los administradores pueden eliminar registros" }, 403);
  }
  
  try {
    // Get entry info BEFORE deleting to recalculate liquidacion
    const entry = await db.prepare(
      "SELECT user_id, entry_date FROM time_entries WHERE id = ?"
    ).bind(entryId).first() as any;
    
    if (!entry) {
      return c.json({ error: "Entrada no encontrada" }, 404);
    }
    
    const affectedUserId = entry.user_id;
    const entryDate = new Date(entry.entry_date);
    
    // Determine fortnight period for this entry
    const day = entryDate.getDate();
    let periodoInicio: string, periodoFin: string;
    
    if (day <= 15) {
      // Primera quincena
      periodoInicio = `${entryDate.getFullYear()}-${String(entryDate.getMonth() + 1).padStart(2, '0')}-01`;
      periodoFin = `${entryDate.getFullYear()}-${String(entryDate.getMonth() + 1).padStart(2, '0')}-15`;
    } else {
      // Segunda quincena
      const lastDay = new Date(entryDate.getFullYear(), entryDate.getMonth() + 1, 0).getDate();
      periodoInicio = `${entryDate.getFullYear()}-${String(entryDate.getMonth() + 1).padStart(2, '0')}-16`;
      periodoFin = `${entryDate.getFullYear()}-${String(entryDate.getMonth() + 1).padStart(2, '0')}-${lastDay}`;
    }
    
    // Delete time breaks and entry
    await db.prepare("DELETE FROM time_breaks WHERE time_entry_id = ?").bind(entryId).run();
    const result = await db.prepare("DELETE FROM time_entries WHERE id = ?").bind(entryId).run();
    
    if (!result.success) {
      return c.json({ error: "Error al eliminar la entrada" }, 500);
    }
    
    // AUTOMATICALLY RECALCULATE liquidacion for this user/period
    // This ensures nomina shows correct values immediately after deletion
    const companySettings = await db.prepare("SELECT * FROM company_settings WHERE id = 1").first();
    const userRates = await db.prepare("SELECT * FROM user_hourly_rates WHERE user_id = ?").bind(affectedUserId).first();
    
    const extraDayRate = (userRates?.extra_day_rate as number) || (companySettings?.default_extra_day_rate as number) || 9948;
    const extraNightRate = (userRates?.extra_night_rate as number) || (companySettings?.default_extra_night_rate as number) || 13928;
    const holidayRate = (userRates?.holiday_rate as number) || (companySettings?.default_holiday_rate as number) || 14925;
    
    // Get all remaining entries for this user in this period
    const { results: entries } = await db.prepare(
      `SELECT * FROM time_entries 
       WHERE user_id = ? AND entry_date >= ? AND entry_date <= ? 
       AND clock_out_at IS NOT NULL
       ORDER BY entry_date`
    ).bind(affectedUserId, periodoInicio, periodoFin).all();
    
    let totalScheduledInPeriod = 0;
    let totalWorkedNormalDays = 0;
    let totalDominicales = 0;
    
    const dayRecords: any[] = [];
    
    for (const e of entries) {
      const eDate = new Date(e.entry_date as string);
      const dayOfWeek = eDate.getDay();
      const isDominical = dayOfWeek === 0;
      
      const dayNames = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
      const dayName = dayNames[dayOfWeek];
      const scheduledField = `scheduled_hours_${dayName}`;
      
      let scheduledHours: number;
      const userScheduledValue = userRates?.[scheduledField as keyof typeof userRates];
      if (userScheduledValue !== undefined && userScheduledValue !== null && userScheduledValue !== "null") {
        scheduledHours = Number(userScheduledValue);
      } else {
        scheduledHours = (companySettings?.[scheduledField as keyof typeof companySettings] as number) || 0;
      }
      
      const dayHours = (e.day_hours as number) || 0;
      const nightHours = (e.night_hours as number) || 0;
      const totalHours = (e.total_hours as number) || 0;
      const workedHours = dayHours + nightHours;
      const extraHours = Math.max(0, workedHours - scheduledHours);
      
      if (isDominical) {
        totalDominicales += totalHours;
      } else {
        totalScheduledInPeriod += scheduledHours;
        totalWorkedNormalDays += workedHours;
        dayRecords.push({ dayHours, nightHours, scheduledHours, extraHours, isDominical: false });
      }
    }
    
    const hoursBalance = totalWorkedNormalDays - totalScheduledInPeriod;
    let totalExtraDayHours = 0;
    let totalExtraNightHours = 0;
    
    if (hoursBalance > 0) {
      for (const record of dayRecords) {
        if (record.extraHours > 0) {
          if (record.nightHours > 0) {
            const remainingDayHours = Math.max(0, record.dayHours - record.scheduledHours);
            if (remainingDayHours > 0) {
              totalExtraDayHours += remainingDayHours;
              totalExtraNightHours += record.nightHours;
            } else {
              const extraNightFromThis = Math.min(record.nightHours, record.extraHours);
              totalExtraNightHours += extraNightFromThis;
              totalExtraDayHours += record.extraHours - extraNightFromThis;
            }
          } else {
            totalExtraDayHours += record.extraHours;
          }
        }
      }
    }
    
    const valorExtraDiurnas = totalExtraDayHours * extraDayRate;
    const valorExtraNocturnas = totalExtraNightHours * extraNightRate;
    const valorDominicales = totalDominicales * holidayRate;
    const totalExtras = valorExtraDiurnas + valorExtraNocturnas + valorDominicales;
    
    // Update liquidacion
    await db.prepare(
      `INSERT INTO liquidaciones (
        user_id, periodo_inicio, periodo_fin, horas_programadas, horas_trabajadas, 
        horas_balance, horas_extra_diurnas, horas_extra_nocturnas, 
        valor_extra_diurnas, valor_extra_nocturnas, valor_dominicales, total_extras
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, periodo_inicio, periodo_fin) DO UPDATE SET
        horas_programadas = excluded.horas_programadas,
        horas_trabajadas = excluded.horas_trabajadas,
        horas_balance = excluded.horas_balance,
        horas_extra_diurnas = excluded.horas_extra_diurnas,
        horas_extra_nocturnas = excluded.horas_extra_nocturnas,
        valor_extra_diurnas = excluded.valor_extra_diurnas,
        valor_extra_nocturnas = excluded.valor_extra_nocturnas,
        valor_dominicales = excluded.valor_dominicales,
        total_extras = excluded.total_extras,
        updated_at = CURRENT_TIMESTAMP`
    ).bind(
      affectedUserId, periodoInicio, periodoFin, totalScheduledInPeriod, totalWorkedNormalDays,
      hoursBalance, totalExtraDayHours, totalExtraNightHours,
      valorExtraDiurnas, valorExtraNocturnas, valorDominicales, totalExtras
    ).run();
    
    return c.json({ success: true, recalculated: true });
  } catch (error) {
    console.error("Error deleting time entry:", error);
    return c.json({ error: "Error al eliminar la entrada" }, 500);
  }
});

// User hourly rates endpoints
app.get("/api/user-hourly-rates/:userId", async (c) => {
  const db = c.env.DB;
  const userId = c.req.param("userId");
  
  try {
    const rates = await db.prepare(
      "SELECT * FROM user_hourly_rates WHERE user_id = ?"
    ).bind(userId).first();
    
    if (!rates) {
      // Return null to indicate user has no custom rates (will use defaults)
      return c.json({ rates: null });
    }
    
    return c.json({ rates });
  } catch (error) {
    console.error("Error fetching user hourly rates:", error);
    return c.json({ error: "Error al obtener tarifas" }, 500);
  }
});

app.put("/api/user-hourly-rates/:userId", async (c) => {
  const db = c.env.DB;
  const userId = c.req.param("userId");
  const { 
    day_rate, 
    night_rate, 
    extra_day_rate, 
    extra_night_rate, 
    holiday_rate,
    scheduled_hours_lunes,
    scheduled_hours_martes,
    scheduled_hours_miercoles,
    scheduled_hours_jueves,
    scheduled_hours_viernes,
    scheduled_hours_sabado,
    scheduled_hours_domingo
  } = await c.req.json();
  
  try {
    // Convert undefined to null for scheduled hours (optional fields)
    const normalizeValue = (val: any) => val === undefined ? null : val;
    
    // Check if user has existing rates
    const existing = await db.prepare(
      "SELECT id FROM user_hourly_rates WHERE user_id = ?"
    ).bind(userId).first();
    
    if (existing) {
      // Update existing rates
      await db.prepare(
        `UPDATE user_hourly_rates SET 
          day_rate = ?, 
          night_rate = ?, 
          extra_day_rate = ?, 
          extra_night_rate = ?, 
          holiday_rate = ?,
          scheduled_hours_lunes = ?,
          scheduled_hours_martes = ?,
          scheduled_hours_miercoles = ?,
          scheduled_hours_jueves = ?,
          scheduled_hours_viernes = ?,
          scheduled_hours_sabado = ?,
          scheduled_hours_domingo = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?`
      ).bind(
        day_rate,
        night_rate,
        extra_day_rate,
        extra_night_rate,
        holiday_rate,
        normalizeValue(scheduled_hours_lunes),
        normalizeValue(scheduled_hours_martes),
        normalizeValue(scheduled_hours_miercoles),
        normalizeValue(scheduled_hours_jueves),
        normalizeValue(scheduled_hours_viernes),
        normalizeValue(scheduled_hours_sabado),
        normalizeValue(scheduled_hours_domingo),
        userId
      ).run();
    } else {
      // Create new rates
      await db.prepare(
        `INSERT INTO user_hourly_rates (
          user_id, day_rate, night_rate, extra_day_rate, extra_night_rate, holiday_rate,
          scheduled_hours_lunes, scheduled_hours_martes, scheduled_hours_miercoles,
          scheduled_hours_jueves, scheduled_hours_viernes, scheduled_hours_sabado,
          scheduled_hours_domingo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        userId,
        day_rate,
        night_rate,
        extra_day_rate,
        extra_night_rate,
        holiday_rate,
        normalizeValue(scheduled_hours_lunes),
        normalizeValue(scheduled_hours_martes),
        normalizeValue(scheduled_hours_miercoles),
        normalizeValue(scheduled_hours_jueves),
        normalizeValue(scheduled_hours_viernes),
        normalizeValue(scheduled_hours_sabado),
        normalizeValue(scheduled_hours_domingo)
      ).run();
    }
    
    const rates = await db.prepare(
      "SELECT * FROM user_hourly_rates WHERE user_id = ?"
    ).bind(userId).first();
    
    return c.json({ success: true, rates });
  } catch (error) {
    console.error("Error saving user hourly rates:", error);
    return c.json({ error: "Error al guardar tarifas" }, 500);
  }
});

app.delete("/api/user-hourly-rates/:userId", async (c) => {
  const db = c.env.DB;
  const userId = c.req.param("userId");
  
  try {
    await db.prepare(
      "DELETE FROM user_hourly_rates WHERE user_id = ?"
    ).bind(userId).run();
    
    return c.json({ success: true, message: "Tarifas personalizadas eliminadas. Se usarán las tarifas por defecto." });
  } catch (error) {
    console.error("Error deleting user hourly rates:", error);
    return c.json({ error: "Error al eliminar tarifas" }, 500);
  }
});

// Jornada Laboral endpoints

// Obtener jornadas abiertas (sin cerrar) - Solo para administradores
app.get("/api/jornadas/open", async (c) => {
  const db = c.env.DB;
  
  try {
    const { results } = await db.prepare(
      `SELECT id, user_id, user_name, clock_in_at, entry_date, status 
       FROM time_entries 
       WHERE clock_out_at IS NULL 
       ORDER BY clock_in_at ASC`
    ).all();
    
    return c.json(results);
  } catch (error) {
    console.error("Error fetching open sessions:", error);
    return c.json({ error: "Error al cargar sesiones abiertas" }, 500);
  }
});

// Cerrar jornada forzadamente - Solo para administradores
app.post("/api/jornadas/:id/force-close", async (c) => {
  const db = c.env.DB;
  const entryId = c.req.param("id");
  
  try {
    // Verificar que la entrada existe y está abierta
    const entry = await db.prepare(
      "SELECT * FROM time_entries WHERE id = ?"
    ).bind(entryId).first();
    
    if (!entry) {
      return c.json({ error: "Jornada no encontrada" }, 404);
    }
    
    if (entry.clock_out_at) {
      return c.json({ error: "Esta jornada ya está cerrada" }, 400);
    }
    
    // Calcular hora de cierre: usar la hora actual de Colombia
    const clockOutAt = getColombiaDateTime().iso;
    
    // Restar tiempo de break si existe
    const { results: breaks } = await db.prepare(
      "SELECT * FROM time_breaks WHERE time_entry_id = ?"
    ).bind(entryId).all();
    
    let totalBreakMinutes = 0;
    for (const breakEntry of breaks) {
      if (breakEntry.break_duration_minutes) {
        totalBreakMinutes += breakEntry.break_duration_minutes as number;
      } else if (breakEntry.break_start_at && !breakEntry.break_end_at) {
        // Cerrar break abierto también
        const breakEnd = clockOutAt;
        const breakStart = new Date(breakEntry.break_start_at as string).getTime();
        const breakEndTime = new Date(breakEnd).getTime();
        const breakMinutes = Math.floor((breakEndTime - breakStart) / (1000 * 60));
        
        await db.prepare(
          "UPDATE time_breaks SET break_end_at = ?, break_duration_minutes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
        ).bind(breakEnd, breakMinutes, breakEntry.id).run();
        
        totalBreakMinutes += breakMinutes;
      }
    }
    
    // Calcular horas diurnas y nocturnas según normativa colombiana
    const { dayHours, nightHours, totalHours } = calculateDayNightHours(
      entry.clock_in_at as string, 
      clockOutAt, 
      totalBreakMinutes
    );
    
    // Actualizar la entrada
    await db.prepare(
      `UPDATE time_entries SET 
        clock_out_at = ?, 
        total_hours = ?,
        day_hours = ?,
        night_hours = ?,
        status = 'CLOSED',
        observations = COALESCE(observations || ' ', '') || '[Cerrada manualmente]',
        updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?`
    ).bind(clockOutAt, totalHours, dayHours, nightHours, entryId).run();
    
    return c.json({ 
      success: true, 
      message: "Jornada cerrada correctamente",
      clock_out_at: clockOutAt,
      total_hours: totalHours
    });
  } catch (error) {
    console.error("Error force closing session:", error);
    return c.json({ error: "Error al cerrar la jornada" }, 500);
  }
});

// Borrar día de jornada laboral completamente
app.delete("/api/jornada-laboral/delete-day", async (c) => {
  const db = c.env.DB;
  const { user_id, date } = await c.req.json();
  
  if (!user_id || !date) {
    return c.json({ error: "Se requiere user_id y date" }, 400);
  }
  
  try {
    // Borrar entrada de time_entries si existe
    const entry = await db.prepare(
      "SELECT id FROM time_entries WHERE user_id = ? AND entry_date = ?"
    ).bind(user_id, date).first();
    
    if (entry) {
      await db.prepare("DELETE FROM time_breaks WHERE time_entry_id = ?").bind(entry.id).run();
      await db.prepare("DELETE FROM time_entries WHERE id = ?").bind(entry.id).run();
    }
    
    // Borrar ausencia si existe
    const absence = await db.prepare(
      "SELECT id FROM absences WHERE user_id = ? AND absence_date = ?"
    ).bind(user_id, date).first();
    
    if (absence) {
      await db.prepare("DELETE FROM absences WHERE id = ?").bind(absence.id).run();
    }
    
    // RECALCULAR LIQUIDACIÓN AUTOMÁTICAMENTE
    // Determinar quincena de la fecha borrada
    const dateObj = new Date(date + 'T00:00:00');
    const day = dateObj.getDate();
    const year = dateObj.getFullYear();
    const month = dateObj.getMonth();
    
    let startDate: string;
    let endDate: string;
    
    if (day <= 15) {
      // Primera quincena
      startDate = `${year}-${String(month + 1).padStart(2, '0')}-01`;
      endDate = `${year}-${String(month + 1).padStart(2, '0')}-15`;
    } else {
      // Segunda quincena
      startDate = `${year}-${String(month + 1).padStart(2, '0')}-16`;
      const lastDay = new Date(year, month + 1, 0).getDate();
      endDate = `${year}-${String(month + 1).padStart(2, '0')}-${lastDay}`;
    }
    
    // Obtener configuración y tarifas
    const companySettings = await db.prepare(
      "SELECT * FROM company_settings WHERE id = 1"
    ).first();
    
    const userRates = await db.prepare(
      "SELECT * FROM user_hourly_rates WHERE user_id = ?"
    ).bind(user_id).first();
    
    const extraDayRate = (userRates?.extra_day_rate as number) || (companySettings?.default_extra_day_rate as number) || 9948;
    const extraNightRate = (userRates?.extra_night_rate as number) || (companySettings?.default_extra_night_rate as number) || 13928;
    const holidayRate = (userRates?.holiday_rate as number) || (companySettings?.default_holiday_rate as number) || 14925;
    
    // Obtener todas las jornadas del usuario en este periodo
    const { results: userEntries } = await db.prepare(
      `SELECT * FROM time_entries 
       WHERE user_id = ? AND entry_date >= ? AND entry_date <= ? 
       AND clock_out_at IS NOT NULL
       ORDER BY entry_date`
    ).bind(user_id, startDate, endDate).all();
    
    let totalScheduledInPeriod = 0;
    let totalWorkedNormalDays = 0;
    let totalDominicales = 0;
    const dayRecords: any[] = [];
    
    for (const e of userEntries) {
      const eDate = new Date(e.entry_date as string);
      const dayOfWeek = eDate.getDay();
      const isDominical = dayOfWeek === 0;
      
      const dayNames = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
      const dayName = dayNames[dayOfWeek];
      const scheduledField = `scheduled_hours_${dayName}`;
      
      let scheduledHours: number;
      const userScheduledValue = userRates?.[scheduledField as keyof typeof userRates];
      if (userScheduledValue !== undefined && userScheduledValue !== null && userScheduledValue !== "null") {
        scheduledHours = Number(userScheduledValue);
      } else {
        scheduledHours = (companySettings?.[scheduledField as keyof typeof companySettings] as number) || 0;
      }
      
      const dayHours = (e.day_hours as number) || 0;
      const nightHours = (e.night_hours as number) || 0;
      const totalHours = (e.total_hours as number) || 0;
      const workedHours = dayHours + nightHours;
      const extraHours = Math.max(0, workedHours - scheduledHours);
      
      if (isDominical) {
        totalDominicales += totalHours;
      } else {
        totalScheduledInPeriod += scheduledHours;
        totalWorkedNormalDays += workedHours;
        dayRecords.push({ dayHours, nightHours, scheduledHours, extraHours, isDominical: false });
      }
    }
    
    const hoursBalance = totalWorkedNormalDays - totalScheduledInPeriod;
    let totalExtraDayHours = 0;
    let totalExtraNightHours = 0;
    
    if (hoursBalance > 0) {
      for (const record of dayRecords) {
        if (record.extraHours > 0) {
          if (record.nightHours > 0) {
            const remainingDayHours = Math.max(0, record.dayHours - record.scheduledHours);
            if (remainingDayHours > 0) {
              totalExtraDayHours += remainingDayHours;
              totalExtraNightHours += record.nightHours;
            } else {
              const extraNightFromThis = Math.min(record.nightHours, record.extraHours);
              totalExtraNightHours += extraNightFromThis;
              totalExtraDayHours += record.extraHours - extraNightFromThis;
            }
          } else {
            totalExtraDayHours += record.extraHours;
          }
        }
      }
    }
    
    const valorExtraDiurnas = totalExtraDayHours * extraDayRate;
    const valorExtraNocturnas = totalExtraNightHours * extraNightRate;
    const valorDominicales = totalDominicales * holidayRate;
    const totalExtras = valorExtraDiurnas + valorExtraNocturnas + valorDominicales;
    
    // Actualizar liquidación
    await db.prepare(
      `INSERT INTO liquidaciones (
        user_id, periodo_inicio, periodo_fin, horas_programadas, horas_trabajadas, 
        horas_balance, horas_extra_diurnas, horas_extra_nocturnas, 
        valor_extra_diurnas, valor_extra_nocturnas, valor_dominicales, total_extras
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, periodo_inicio, periodo_fin) DO UPDATE SET
        horas_programadas = excluded.horas_programadas,
        horas_trabajadas = excluded.horas_trabajadas,
        horas_balance = excluded.horas_balance,
        horas_extra_diurnas = excluded.horas_extra_diurnas,
        horas_extra_nocturnas = excluded.horas_extra_nocturnas,
        valor_extra_diurnas = excluded.valor_extra_diurnas,
        valor_extra_nocturnas = excluded.valor_extra_nocturnas,
        valor_dominicales = excluded.valor_dominicales,
        total_extras = excluded.total_extras,
        updated_at = CURRENT_TIMESTAMP`
    ).bind(
      user_id, startDate, endDate, totalScheduledInPeriod, totalWorkedNormalDays,
      hoursBalance, totalExtraDayHours, totalExtraNightHours,
      valorExtraDiurnas, valorExtraNocturnas, valorDominicales, totalExtras
    ).run();
    
    return c.json({ success: true, message: "Registro borrado y liquidación actualizada" });
  } catch (error: any) {
    console.error("Error deleting day:", error);
    return c.json({ error: "Error al borrar", details: error.message }, 500);
  }
});

// NUEVO ENDPOINT SIMPLIFICADO - Editar día de jornada laboral
app.post("/api/jornada-laboral/edit-day", async (c) => {
  const db = c.env.DB;
  const body = await c.req.json();
  
  // Extraer y validar datos - convertir todo a null si es undefined/vacío
  const user_id = body.user_id;
  const user_name = body.user_name || null;
  const date = body.date || null;
  const clock_in_at = body.clock_in_at || null;
  const clock_out_at = body.clock_out_at || null;
  const lunch_start_at = body.lunch_start_at || null;
  const lunch_end_at = body.lunch_end_at || null;
  const observations = body.observations || null;
  const novelty_type = body.novelty_type || 'Normal';
  const hours_to_add = body.hours_to_add ?? 8;
  const deducts_hours = body.deducts_hours ?? false;
  
  // Validación básica
  if (user_id === undefined || user_id === null || !date) {
    return c.json({ error: "Se requiere user_id y date" }, 400);
  }
  
  try {
    // Buscar entrada existente
    const existingEntry = await db.prepare(
      "SELECT id FROM time_entries WHERE user_id = ? AND entry_date = ?"
    ).bind(user_id, date).first();
    
    // Buscar ausencia existente
    const existingAbsence = await db.prepare(
      "SELECT id FROM absences WHERE user_id = ? AND absence_date = ?"
    ).bind(user_id, date).first();
    
    // Lista de tipos de ausencia
    const absenceTypes = ['Ausencia remunerada', 'Ausencia no remunerada', 'Incapacidad', 'Permiso', 'Vacaciones'];
    const isAbsenceType = absenceTypes.includes(novelty_type);
    
    // Manejar ausencias
    if (isAbsenceType) {
      // Borrar entrada de time_entries si existe
      if (existingEntry) {
        await db.prepare("DELETE FROM time_breaks WHERE time_entry_id = ?").bind(existingEntry.id).run();
        await db.prepare("DELETE FROM time_entries WHERE id = ?").bind(existingEntry.id).run();
      }
      
      // Crear o actualizar ausencia
      const isJustified = novelty_type !== 'Ausencia no remunerada' ? 1 : 0;
      const shouldDeductHours = deducts_hours ? 1 : 0;
      
      if (existingAbsence) {
        await db.prepare(
          `UPDATE absences SET 
            reason = ?, is_justified = ?, deducts_hours = ?, hours_to_deduct = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?`
        ).bind(observations || novelty_type, isJustified, shouldDeductHours, hours_to_add, existingAbsence.id).run();
      } else {
        await db.prepare(
          `INSERT INTO absences (user_id, user_name, absence_date, reason, is_justified, deducts_hours, hours_to_deduct)
          VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).bind(user_id, user_name, date, observations || novelty_type, isJustified, shouldDeductHours, hours_to_add).run();
      }
      
      return c.json({ success: true, message: `${novelty_type} registrada` });
    }
    
    // Si no es ausencia, borrar cualquier ausencia existente para este día
    if (existingAbsence) {
      await db.prepare("DELETE FROM absences WHERE id = ?").bind(existingAbsence.id).run();
    }
    
    // Manejar festivo sin horarios
    if (novelty_type === 'Festivo' && !clock_in_at && !clock_out_at) {
      // Borrar entrada existente si la hay
      if (existingEntry) {
        await db.prepare("DELETE FROM time_breaks WHERE time_entry_id = ?").bind(existingEntry.id).run();
        await db.prepare("DELETE FROM time_entries WHERE id = ?").bind(existingEntry.id).run();
      }
      
      // Crear entrada con horas de festivo (todas se cuentan como diurnas para festivos)
      const isCTPOperator = user_id === -1 ? 1 : 0;
      await db.prepare(
        `INSERT INTO time_entries (user_id, user_name, clock_in_at, clock_out_at, total_hours, day_hours, night_hours, entry_date, observations, novelty_type, is_ctp_operator, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CLOSED')`
      ).bind(user_id, user_name, null, null, hours_to_add, hours_to_add, 0, date, observations || 'Festivo', 'Festivo', isCTPOperator).run();
      
      return c.json({ success: true, message: `Festivo registrado con ${hours_to_add} horas` });
    }
    
    // Calcular horas trabajadas solo si hay entrada Y salida
    let totalHours: number | null = null;
    if (clock_in_at && clock_out_at) {
      const inTime = new Date(clock_in_at).getTime();
      const outTime = new Date(clock_out_at).getTime();
      if (outTime > inTime) {
        let totalMs = outTime - inTime;
        // Restar almuerzo solo si ambos están presentes
        if (lunch_start_at && lunch_end_at) {
          const lunchStart = new Date(lunch_start_at).getTime();
          const lunchEnd = new Date(lunch_end_at).getTime();
          if (lunchEnd > lunchStart) {
            totalMs -= (lunchEnd - lunchStart);
          }
        }
        totalHours = totalMs / (1000 * 60 * 60);
      }
    }
    
    // Calcular horas diurnas/nocturnas
    let dayHours = 0;
    let nightHours = 0;
    if (clock_in_at && clock_out_at) {
      const lunchMinutes = (lunch_start_at && lunch_end_at) 
        ? Math.round((new Date(lunch_end_at).getTime() - new Date(lunch_start_at).getTime()) / 60000)
        : 0;
      const hours = calculateDayNightHours(clock_in_at, clock_out_at, lunchMinutes);
      dayHours = hours.dayHours;
      nightHours = hours.nightHours;
    }
    
    // Si no hay ningún tiempo y no es novedad especial, borrar entrada existente
    if (!clock_in_at && !clock_out_at && !lunch_start_at && !lunch_end_at && novelty_type === 'Normal') {
      if (existingEntry) {
        await db.prepare("DELETE FROM time_breaks WHERE time_entry_id = ?").bind(existingEntry.id).run();
        await db.prepare("DELETE FROM time_entries WHERE id = ?").bind(existingEntry.id).run();
      }
      return c.json({ success: true, message: "Registro eliminado" });
    }
    
    const isCTPOperator = user_id === -1 ? 1 : 0;
    
    if (existingEntry) {
      // ACTUALIZAR entrada existente
      await db.prepare(
        `UPDATE time_entries SET 
          clock_in_at = ?, 
          clock_out_at = ?, 
          total_hours = ?,
          day_hours = ?,
          night_hours = ?,
          observations = ?,
          novelty_type = ?,
          updated_at = CURRENT_TIMESTAMP 
        WHERE id = ?`
      ).bind(clock_in_at, clock_out_at, totalHours, dayHours, nightHours, observations, novelty_type, existingEntry.id).run();
      
      // Manejar break de almuerzo
      const existingBreak = await db.prepare(
        "SELECT id FROM time_breaks WHERE time_entry_id = ? AND break_type = 'lunch'"
      ).bind(existingEntry.id).first();
      
      if (lunch_start_at || lunch_end_at) {
        // Calcular duración si ambos están presentes
        let duration: number | null = null;
        if (lunch_start_at && lunch_end_at) {
          const lunchMs = new Date(lunch_end_at).getTime() - new Date(lunch_start_at).getTime();
          duration = lunchMs > 0 ? Math.round(lunchMs / (1000 * 60)) : null;
        }
        
        if (existingBreak) {
          await db.prepare(
            `UPDATE time_breaks SET 
              break_start_at = ?, 
              break_end_at = ?, 
              break_duration_minutes = ?,
              updated_at = CURRENT_TIMESTAMP 
            WHERE id = ?`
          ).bind(lunch_start_at, lunch_end_at, duration, existingBreak.id).run();
        } else {
          await db.prepare(
            `INSERT INTO time_breaks (time_entry_id, break_start_at, break_end_at, break_duration_minutes, break_type)
            VALUES (?, ?, ?, ?, 'lunch')`
          ).bind(existingEntry.id, lunch_start_at, lunch_end_at, duration).run();
        }
      } else if (existingBreak) {
        // Borrar break si no hay datos de almuerzo
        await db.prepare("DELETE FROM time_breaks WHERE id = ?").bind(existingBreak.id).run();
      }
      
    } else {
      // CREAR nueva entrada
      const result = await db.prepare(
        `INSERT INTO time_entries (user_id, user_name, clock_in_at, clock_out_at, total_hours, day_hours, night_hours, entry_date, observations, novelty_type, is_ctp_operator, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(user_id, user_name, clock_in_at, clock_out_at, totalHours, dayHours, nightHours, date, observations, novelty_type, isCTPOperator, clock_out_at ? 'CLOSED' : 'OPEN').run();
      
      const newEntryId = result.meta.last_row_id;
      
      // Crear break de almuerzo si hay datos
      if (lunch_start_at || lunch_end_at) {
        let duration: number | null = null;
        if (lunch_start_at && lunch_end_at) {
          const lunchMs = new Date(lunch_end_at).getTime() - new Date(lunch_start_at).getTime();
          duration = lunchMs > 0 ? Math.round(lunchMs / (1000 * 60)) : null;
        }
        
        await db.prepare(
          `INSERT INTO time_breaks (time_entry_id, break_start_at, break_end_at, break_duration_minutes, break_type)
          VALUES (?, ?, ?, ?, 'lunch')`
        ).bind(newEntryId, lunch_start_at, lunch_end_at, duration).run();
      }
    }
    
    return c.json({ success: true, message: "Jornada guardada" });
    
  } catch (error: any) {
    console.error("Error en edit-day:", error);
    return c.json({ error: "Error al guardar", details: error.message }, 500);
  }
});
app.post("/api/jornada-laboral/save-day", async (c) => {
  const db = c.env.DB;
  const body = await c.req.json();
  
  // D1 no acepta undefined - convertir todos a null
  const user_id = body.user_id ?? null;
  const user_name = body.user_name ?? null;
  const date = body.date ?? null;
  const clock_in_at = body.clock_in_at ?? null;
  const lunch_start_at = body.lunch_start_at ?? null;
  const lunch_end_at = body.lunch_end_at ?? null;
  const clock_out_at = body.clock_out_at ?? null;
  const novelty_type = body.novelty_type ?? null;
  const observations = body.observations ?? null;
  
  // Validación mejorada que acepta operario CTP (user_id: -1)
  if (user_id === undefined || user_id === null || !user_name || !date) {
    return c.json({ error: "Datos incompletos: se requiere user_id, user_name y date" }, 400);
  }
  
  // Validar que user_id sea un número válido (incluyendo -1 para operario CTP)
  if (typeof user_id !== 'number' || (user_id !== -1 && user_id <= 0)) {
    return c.json({ error: "ID de usuario inválido" }, 400);
  }
  
  try {
    // Check if there's an existing time entry for this date
    const existingEntry = await db.prepare(
      "SELECT * FROM time_entries WHERE user_id = ? AND entry_date = ?"
    ).bind(user_id, date).first();
    
    // Check if there's an existing absence for this date
    const existingAbsence = await db.prepare(
      "SELECT id FROM absences WHERE user_id = ? AND absence_date = ?"
    ).bind(user_id, date).first();
    
    // Handle special novelty types that don't require time entries
    if (novelty_type !== 'Normal' && novelty_type !== 'Festivo') {
      // Create or update absence record
      const absenceData = {
        user_id,
        user_name,
        absence_date: date,
        reason: observations || novelty_type,
        is_justified: novelty_type === 'Ausencia remunerada' || novelty_type === 'Incapacidad' || novelty_type === 'Permiso' || novelty_type === 'Vacaciones' ? 1 : 0,
        deducts_hours: novelty_type === 'Ausencia no remunerada' ? 1 : 0,
        hours_to_deduct: 8
      };
      
      if (existingAbsence) {
        await db.prepare(
          `UPDATE absences SET 
            reason = ?, 
            is_justified = ?, 
            deducts_hours = ?, 
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?`
        ).bind(
          absenceData.reason,
          absenceData.is_justified,
          absenceData.deducts_hours,
          existingAbsence.id
        ).run();
      } else {
        await db.prepare(
          `INSERT INTO absences (
            user_id, user_name, absence_date, reason, 
            is_justified, deducts_hours, hours_to_deduct
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          absenceData.user_id,
          absenceData.user_name,
          absenceData.absence_date,
          absenceData.reason,
          absenceData.is_justified,
          absenceData.deducts_hours,
          absenceData.hours_to_deduct
        ).run();
      }
      
      // Delete time entry if it exists
      if (existingEntry) {
        await db.prepare("DELETE FROM time_breaks WHERE time_entry_id = ?").bind(existingEntry.id).run();
        await db.prepare("DELETE FROM time_entries WHERE id = ?").bind(existingEntry.id).run();
      }
      
      // Return success immediately without re-fetching
      return c.json({ 
        success: true, 
        message: "Registro guardado exitosamente"
      });
    }
    
    // Si cambiaron de una ausencia a Normal o Festivo, borrar la ausencia
    if ((novelty_type === 'Normal' || novelty_type === 'Festivo') && existingAbsence) {
      await db.prepare("DELETE FROM absences WHERE id = ?").bind(existingAbsence.id).run();
    }
    
    // EDICIÓN MANUAL FLEXIBLE:
    // Permitir editar cualquier campo en cualquier momento
    // Para domingos, festivos, y días normales - sin restricciones
    
    // Si no hay ningún tiempo especificado y no hay novedad, borrar entrada existente
    if (!clock_in_at && !clock_out_at && !lunch_start_at && !lunch_end_at) {
      if (existingEntry) {
        await db.prepare("DELETE FROM time_breaks WHERE time_entry_id = ?").bind(existingEntry.id).run();
        await db.prepare("DELETE FROM time_entries WHERE id = ?").bind(existingEntry.id).run();
      }
      return c.json({ 
        success: true, 
        message: "Día guardado sin registro de tiempo",
        entry: null,
        absence: null
      });
    }
    
    // Determinar valores finales
    // Si existe un registro, preservar valores existentes si el nuevo es null/undefined
    // Si NO existe registro, los valores enviados son los únicos que importan
    // IMPORTANTE: Convertir undefined a null porque D1 no acepta undefined
    // CRÍTICO: D1 no acepta undefined, siempre convertir a null explícitamente
    const rawClockIn = existingEntry 
      ? (clock_in_at ?? existingEntry.clock_in_at ?? null)
      : (clock_in_at ?? null);
    const rawClockOut = existingEntry
      ? (clock_out_at ?? existingEntry.clock_out_at ?? null)
      : (clock_out_at ?? null);
    
    // Doble verificación para asegurar que undefined se convierta a null
    const finalClockIn = rawClockIn === undefined ? null : rawClockIn;
    const finalClockOut = rawClockOut === undefined ? null : rawClockOut;
    
    // NUEVA LÓGICA: Permitir crear registros parciales que se pueden completar después
    // Solo validar que haya AL MENOS un campo de tiempo al crear
    if (!existingEntry) {
      if (!finalClockIn && !finalClockOut && !lunch_start_at && !lunch_end_at) {
        return c.json({ 
          error: "Debe especificar al menos la hora de entrada o salida" 
        }, 400);
      }
    }
    
    // Calcular horas trabajadas solo si tenemos entrada Y salida
    let totalHours: number | null = null;
    let dayHours: number | null = null;
    let nightHours: number | null = null;
    
    if (finalClockIn && finalClockOut) {
      const clockInTime = new Date(finalClockIn as string).getTime();
      const clockOutTime = new Date(finalClockOut as string).getTime();
      
      // Validar que la salida sea posterior a la entrada
      if (clockOutTime > clockInTime) {
        let breakMinutes = 0;
        
        // Solo restar almuerzo si AMBAS horas están presentes
        if (lunch_start_at && lunch_end_at) {
          const lunchStartTime = new Date(lunch_start_at).getTime();
          const lunchEndTime = new Date(lunch_end_at).getTime();
          
          // Validar que el almuerzo sea coherente
          if (lunchEndTime > lunchStartTime) {
            breakMinutes = Math.floor((lunchEndTime - lunchStartTime) / (1000 * 60));
          }
        }
        
        const hours = calculateDayNightHours(finalClockIn as string, finalClockOut as string, breakMinutes);
        totalHours = hours.totalHours;
        dayHours = hours.dayHours;
        nightHours = hours.nightHours;
      }
    }
    
    if (existingEntry) {
      // Update existing entry - permitir actualizar cualquier campo incluyendo observaciones y novedad
      await db.prepare(
        "UPDATE time_entries SET clock_in_at = ?, clock_out_at = ?, total_hours = ?, day_hours = ?, night_hours = ?, observations = ?, novelty_type = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
      ).bind(
        finalClockIn, 
        finalClockOut, 
        totalHours,
        dayHours,
        nightHours,
        observations || null,
        novelty_type || 'Normal',
        existingEntry.id
      ).run();
      
      // Update lunch break - PERMITIR guardar horas de almuerzo parciales (solo una hora)
      const lunchBreak = await db.prepare(
        "SELECT id, break_start_at, break_end_at FROM time_breaks WHERE time_entry_id = ? AND break_type = 'lunch'"
      ).bind(existingEntry.id).first();
      
      // Determinar valores finales de almuerzo
      // Verificar que sea string antes de trim
      const hasLunchStart = lunch_start_at && typeof lunch_start_at === 'string' && lunch_start_at.trim();
      const hasLunchEnd = lunch_end_at && typeof lunch_end_at === 'string' && lunch_end_at.trim();
      
      // Si NO se envió ninguna hora de almuerzo pero existe un break, borrarlo
      if (!hasLunchStart && !hasLunchEnd && lunchBreak) {
        await db.prepare("DELETE FROM time_breaks WHERE id = ?").bind(lunchBreak.id).run();
      }
      // Si se envió AL MENOS una hora de almuerzo
      else if (hasLunchStart || hasLunchEnd) {
        // Usar valores existentes si no se enviaron nuevos - SIEMPRE convertir undefined a null
        // CRÍTICO: D1 no acepta undefined, convertir explícitamente
        const rawLunchStart = hasLunchStart ? lunch_start_at : (lunchBreak?.break_start_at ?? null);
        const rawLunchEnd = hasLunchEnd ? lunch_end_at : (lunchBreak?.break_end_at ?? null);
        const finalLunchStart = rawLunchStart === undefined ? null : rawLunchStart;
        const finalLunchEnd = rawLunchEnd === undefined ? null : rawLunchEnd;
        
        // Calcular duración solo si tenemos AMBAS horas
        let calculatedLunchMinutes = null;
        if (finalLunchStart && finalLunchEnd) {
          const lunchStartTime = new Date(finalLunchStart as string).getTime();
          const lunchEndTime = new Date(finalLunchEnd as string).getTime();
          const lunchMs = lunchEndTime - lunchStartTime;
          calculatedLunchMinutes = Math.floor(lunchMs / (1000 * 60));
        }
        
        if (lunchBreak) {
          // Actualizar break existente
          await db.prepare(
            "UPDATE time_breaks SET break_start_at = ?, break_end_at = ?, break_duration_minutes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
          ).bind(finalLunchStart, finalLunchEnd, calculatedLunchMinutes, lunchBreak.id).run();
        } else {
          // Crear nuevo break (permite valores parciales null)
          await db.prepare(
            "INSERT INTO time_breaks (time_entry_id, break_start_at, break_end_at, break_duration_minutes, break_type) VALUES (?, ?, ?, ?, ?)"
          ).bind(existingEntry.id, finalLunchStart, finalLunchEnd, calculatedLunchMinutes, 'lunch').run();
        }
      }
    } else if (finalClockIn || finalClockOut) {
      // Create new entry - permitir crear con solo entrada o solo salida con observaciones y novedad
      // Marcar como operario CTP si user_id es -1
      const isCTPOperator = user_id === -1 ? 1 : 0;
      const { success, meta } = await db.prepare(
        "INSERT INTO time_entries (user_id, user_name, clock_in_at, clock_out_at, total_hours, entry_date, observations, novelty_type, is_ctp_operator, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(user_id, user_name, finalClockIn, finalClockOut, totalHours, date, observations || null, novelty_type || 'Normal', isCTPOperator, finalClockOut ? 'CLOSED' : 'OPEN').run();
      
      // Crear break de almuerzo si se envió AL MENOS una hora (permite parciales)
      if (success && (lunch_start_at || lunch_end_at)) {
        const hasLunchStart = lunch_start_at && typeof lunch_start_at === 'string' && lunch_start_at.trim();
        const hasLunchEnd = lunch_end_at && typeof lunch_end_at === 'string' && lunch_end_at.trim();
        
        // Calcular duración solo si tenemos ambas
        let calculatedLunchMinutes = null;
        if (hasLunchStart && hasLunchEnd) {
          const lunchStartTime = new Date(lunch_start_at).getTime();
          const lunchEndTime = new Date(lunch_end_at).getTime();
          const lunchMs = lunchEndTime - lunchStartTime;
          calculatedLunchMinutes = Math.floor(lunchMs / (1000 * 60));
        }
        
        // CRÍTICO: usar valores explícitamente convertidos a null
        const lunchStartForInsert = hasLunchStart ? lunch_start_at : null;
        const lunchEndForInsert = hasLunchEnd ? lunch_end_at : null;
        await db.prepare(
          "INSERT INTO time_breaks (time_entry_id, break_start_at, break_end_at, break_duration_minutes, break_type) VALUES (?, ?, ?, ?, ?)"
        ).bind(meta.last_row_id, lunchStartForInsert === undefined ? null : lunchStartForInsert, lunchEndForInsert === undefined ? null : lunchEndForInsert, calculatedLunchMinutes === undefined ? null : calculatedLunchMinutes, 'lunch').run();
      }
    }
    
    // Handle festivo-specific logic
    if (novelty_type === 'Festivo') {
      const existingAbsence = await db.prepare(
        "SELECT id FROM absences WHERE user_id = ? AND absence_date = ?"
      ).bind(user_id, date).first();
      
      if (existingAbsence) {
        await db.prepare(
          `UPDATE absences SET 
            reason = ?, 
            is_justified = 1, 
            deducts_hours = 0,
            hours_to_deduct = 8,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?`
        ).bind(
          observations || 'Festivo',
          existingAbsence.id
        ).run();
      } else {
        await db.prepare(
          `INSERT INTO absences (
            user_id, user_name, absence_date, reason, 
            is_justified, deducts_hours, hours_to_deduct
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          user_id,
          user_name,
          date,
          observations || 'Festivo',
          1,
          0,
          8
        ).run();
      }
    }
    
    // Return success immediately without re-fetching (client will refresh)
    return c.json({ 
      success: true, 
      message: "Jornada guardada exitosamente"
    });
  } catch (error) {
    console.error("Error saving day record:", error);
    return c.json({ 
      error: "Error al guardar la jornada", 
      details: error instanceof Error ? error.message : String(error)
    }, 500);
  }
});

// Proveedores endpoints
app.get("/api/proveedores", async (c) => {
  const db = c.env.DB;
  const { results } = await db.prepare(
    "SELECT * FROM proveedores ORDER BY nombre"
  ).all();
  return c.json(results);
});

app.post("/api/proveedores", async (c) => {
  const db = c.env.DB;
  const { nombre, nit, telefono, email, direccion, observaciones } = await c.req.json();
  
  if (!nombre || nombre.trim() === "") {
    return c.json({ error: "El nombre es requerido" }, 400);
  }
  
  const { success, meta } = await db.prepare(
    "INSERT INTO proveedores (nombre, nit, telefono, email, direccion, observaciones) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(
    nombre.trim(),
    nit?.trim() || null,
    telefono?.trim() || null,
    email?.trim() || null,
    direccion?.trim() || null,
    observaciones?.trim() || null
  ).run();
  
  if (success) {
    const proveedor = await db.prepare(
      "SELECT * FROM proveedores WHERE id = ?"
    ).bind(meta.last_row_id).first();
    return c.json(proveedor, 201);
  }
  
  return c.json({ error: "Error al crear proveedor" }, 500);
});

app.put("/api/proveedores/:id", async (c) => {
  const db = c.env.DB;
  const proveedorId = c.req.param("id");
  const { nombre, nit, telefono, email, direccion, observaciones } = await c.req.json();
  
  if (!nombre || nombre.trim() === "") {
    return c.json({ error: "El nombre es requerido" }, 400);
  }
  
  try {
    const result = await db.prepare(
      "UPDATE proveedores SET nombre = ?, nit = ?, telefono = ?, email = ?, direccion = ?, observaciones = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(
      nombre.trim(),
      nit?.trim() || null,
      telefono?.trim() || null,
      email?.trim() || null,
      direccion?.trim() || null,
      observaciones?.trim() || null,
      proveedorId
    ).run();
    
    if (result.success) {
      const proveedor = await db.prepare(
        "SELECT * FROM proveedores WHERE id = ?"
      ).bind(proveedorId).first();
      return c.json(proveedor);
    }
    
    return c.json({ error: "Error al actualizar proveedor" }, 500);
  } catch (error) {
    console.error("Error updating proveedor:", error);
    return c.json({ error: "Error al actualizar proveedor" }, 500);
  }
});

app.delete("/api/proveedores/:id", async (c) => {
  const db = c.env.DB;
  const proveedorId = c.req.param("id");
  
  try {
    const result = await db.prepare(
      "DELETE FROM proveedores WHERE id = ?"
    ).bind(proveedorId).run();
    
    if (result.success) {
      return c.json({ success: true });
    }
    
    return c.json({ error: "Error al eliminar proveedor" }, 500);
  } catch (error) {
    console.error("Error deleting proveedor:", error);
    return c.json({ error: "Error al eliminar proveedor" }, 500);
  }
});

// Cuentas por pagar endpoints - OPTIMIZADO con paginación y filtros del servidor
app.get("/api/cuentas-por-pagar", async (c) => {
  const db = c.env.DB;
  
  // Parámetros de paginación
  const page = parseInt(c.req.query("page") || "1");
  const limit = parseInt(c.req.query("limit") || "25");
  const offset = (page - 1) * limit;
  
  // Parámetros de filtros
  const estadoFilter = c.req.query("estado"); // todas | pendiente | pagada
  const vencimientoFilter = c.req.query("vencimiento"); // todas | vencidas | por_vencer | pendientes | pagadas
  const proveedorId = c.req.query("proveedor_id");
  const proveedorSearch = c.req.query("proveedor_search");
  
  // Construir WHERE clause dinámicamente
  const whereClauses: string[] = [];
  const params: any[] = [];
  
  // Filtro de estado (pagada/pendiente)
  if (estadoFilter && estadoFilter !== 'todas') {
    whereClauses.push("cpp.estado = ?");
    params.push(estadoFilter);
  }
  
  // Filtro de proveedor por ID
  if (proveedorId) {
    whereClauses.push("cpp.proveedor_id = ?");
    params.push(parseInt(proveedorId));
  }
  
  // Filtro de búsqueda de proveedor por texto
  if (proveedorSearch && proveedorSearch.trim()) {
    whereClauses.push("LOWER(p.nombre) LIKE LOWER(?)");
    params.push(`%${proveedorSearch.trim()}%`);
  }
  
  // Filtro de estado de vencimiento
  if (vencimientoFilter && vencimientoFilter !== 'todas') {
    if (vencimientoFilter === 'pagadas') {
      whereClauses.push("cpp.estado = 'pagada'");
    } else if (vencimientoFilter === 'vencidas') {
      whereClauses.push("cpp.estado = 'pendiente'");
      whereClauses.push("DATE(cpp.fecha_vencimiento) < DATE('now')");
    } else if (vencimientoFilter === 'por_vencer') {
      whereClauses.push("cpp.estado = 'pendiente'");
      whereClauses.push("DATE(cpp.fecha_vencimiento) >= DATE('now')");
      whereClauses.push("DATE(cpp.fecha_vencimiento) <= DATE('now', '+7 days')");
    } else if (vencimientoFilter === 'pendientes') {
      whereClauses.push("cpp.estado = 'pendiente'");
      // No filtrar por fecha - mostrar todas las pendientes (vencidas y no vencidas)
    }
  }
  
  const whereClause = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
  
  // Contar total con filtros (para paginación)
  const countQuery = `SELECT COUNT(*) as total FROM cuentas_por_pagar cpp LEFT JOIN proveedores p ON cpp.proveedor_id = p.id ${whereClause}`;
  const countResult = await db.prepare(countQuery).bind(...params).first();
  const total = (countResult?.total as number) || 0;
  
  // Calcular suma según el filtro:
  // - "todas" o "pagadas": suma valor_total
  // - "vencidas", "por_vencer", "pendientes": suma saldo pendiente (valor_total - monto_abonado)
  let sumExpression = "cpp.valor_total - COALESCE(cpp.monto_abonado, 0)";
  if (!vencimientoFilter || vencimientoFilter === 'todas' || vencimientoFilter === 'pagadas') {
    sumExpression = "cpp.valor_total";
  }
  
  const sumQuery = `SELECT COALESCE(SUM(${sumExpression}), 0) as suma_total FROM cuentas_por_pagar cpp LEFT JOIN proveedores p ON cpp.proveedor_id = p.id ${whereClause}`;
  const sumResult = await db.prepare(sumQuery).bind(...params).first();
  const sumaTotal = (sumResult?.suma_total as number) || 0;
  
  // Obtener registros paginados - IMPORTANTE: el JOIN evita N+1
  const query = `
    SELECT cpp.*, p.nombre as proveedor_nombre 
    FROM cuentas_por_pagar cpp
    LEFT JOIN proveedores p ON cpp.proveedor_id = p.id
    ${whereClause}
    ORDER BY cpp.fecha_registro DESC
    LIMIT ? OFFSET ?
  `;
  
  const { results } = await db.prepare(query).bind(...params, limit, offset).all();
  
  return c.json(results, 200, {
    'X-Total-Count': total.toString(),
    'X-Page': page.toString(),
    'X-Limit': limit.toString(),
    'X-Total-Pages': Math.ceil(total / limit).toString(),
    'X-Total-Value': sumaTotal.toString()
  });
});

app.get("/api/cuentas-por-pagar/:id", async (c) => {
  const db = c.env.DB;
  const cuentaId = c.req.param("id");
  
  const cuenta = await db.prepare(
    `SELECT cpp.*, p.nombre as proveedor_nombre 
     FROM cuentas_por_pagar cpp
     LEFT JOIN proveedores p ON cpp.proveedor_id = p.id
     WHERE cpp.id = ?`
  ).bind(cuentaId).first();
  
  if (!cuenta) {
    return c.json({ error: "Cuenta no encontrada" }, 404);
  }
  
  return c.json(cuenta);
});

app.post("/api/cuentas-por-pagar", async (c) => {
  const db = c.env.DB;
  const {
    proveedor_id,
    fecha_registro,
    numero_factura,
    concepto,
    valor_total,
    monto_abonado,
    forma_pago,
    fecha_vencimiento,
    estado,
    fecha_pago,
    es_recurrente,
    frecuencia_dias,
    recordatorio_dias
  } = await c.req.json();
  
  if (!proveedor_id || !numero_factura || !concepto || !valor_total || !forma_pago) {
    return c.json({ error: "Datos incompletos" }, 400);
  }
  
  // Verificar si ya existe una factura con el mismo proveedor y número
  const existingFactura = await db.prepare(
    `SELECT id FROM cuentas_por_pagar WHERE proveedor_id = ? AND numero_factura = ?`
  ).bind(proveedor_id, numero_factura.trim()).first();
  
  if (existingFactura) {
    return c.json({ error: "Esta factura ya existe - mismo proveedor y mismo número" }, 400);
  }
  
  // Calcular próxima fecha si es recurrente
  let proxima_fecha = null;
  if (es_recurrente && frecuencia_dias) {
    const fechaVenc = new Date(fecha_vencimiento);
    const proxFecha = new Date(fechaVenc);
    proxFecha.setDate(proxFecha.getDate() + frecuencia_dias);
    proxima_fecha = proxFecha.toISOString().split('T')[0];
  }
  
  const { success, meta } = await db.prepare(
    `INSERT INTO cuentas_por_pagar (
      proveedor_id, fecha_registro, numero_factura, concepto,
      valor_total, monto_abonado, forma_pago, fecha_vencimiento, estado,
      fecha_pago, es_recurrente, frecuencia_dias, recordatorio_dias,
      proxima_fecha
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    proveedor_id,
    fecha_registro,
    numero_factura.trim(),
    concepto.trim(),
    valor_total,
    monto_abonado || 0,
    forma_pago,
    fecha_vencimiento,
    estado || 'pendiente',
    fecha_pago || null,
    es_recurrente ? 1 : 0,
    frecuencia_dias || null,
    recordatorio_dias || null,
    proxima_fecha
  ).run();
  
  if (success) {
    const cuenta = await db.prepare(
      `SELECT cpp.*, p.nombre as proveedor_nombre 
       FROM cuentas_por_pagar cpp
       LEFT JOIN proveedores p ON cpp.proveedor_id = p.id
       WHERE cpp.id = ?`
    ).bind(meta.last_row_id).first();
    return c.json(cuenta, 201);
  }
  
  return c.json({ error: "Error al crear cuenta por pagar" }, 500);
});

app.put("/api/cuentas-por-pagar/:id", async (c) => {
  const db = c.env.DB;
  const cuentaId = c.req.param("id");
  const {
    proveedor_id,
    fecha_registro,
    numero_factura,
    concepto,
    valor_total,
    monto_abonado,
    forma_pago,
    fecha_vencimiento,
    estado,
    fecha_pago,
    es_recurrente,
    frecuencia_dias,
    recordatorio_dias
  } = await c.req.json();
  
  try {
    // Si se marca como pagada y es recurrente, generar la próxima cuenta
    if (estado === 'pagada' && es_recurrente && frecuencia_dias) {
      const cuentaActual = await db.prepare(
        "SELECT * FROM cuentas_por_pagar WHERE id = ?"
      ).bind(cuentaId).first();
      
      if (cuentaActual && cuentaActual.es_recurrente) {
        // Calcular fechas para la próxima cuenta
        const fechaVenc = new Date(fecha_vencimiento);
        const nuevaFechaRegistro = new Date(fechaVenc);
        nuevaFechaRegistro.setDate(nuevaFechaRegistro.getDate() + 1);
        
        const nuevaFechaVencimiento = new Date(fechaVenc);
        nuevaFechaVencimiento.setDate(nuevaFechaVencimiento.getDate() + frecuencia_dias);
        
        // Crear la próxima cuenta automáticamente
        await db.prepare(
          `INSERT INTO cuentas_por_pagar (
            proveedor_id, fecha_registro, numero_factura, concepto,
            valor_total, monto_abonado, forma_pago, fecha_vencimiento, estado,
            es_recurrente, frecuencia_dias, recordatorio_dias,
            cuenta_padre_id, proxima_fecha
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          proveedor_id,
          nuevaFechaRegistro.toISOString().split('T')[0],
          numero_factura,
          concepto,
          valor_total,
          0,
          forma_pago,
          nuevaFechaVencimiento.toISOString().split('T')[0],
          'pendiente',
          1,
          frecuencia_dias,
          recordatorio_dias,
          cuentaId,
          null
        ).run();
      }
    }
    
    // Calcular próxima fecha si es recurrente y está pendiente
    let proxima_fecha = null;
    if (es_recurrente && frecuencia_dias && estado === 'pendiente') {
      const fechaVenc = new Date(fecha_vencimiento);
      const proxFecha = new Date(fechaVenc);
      proxFecha.setDate(proxFecha.getDate() + frecuencia_dias);
      proxima_fecha = proxFecha.toISOString().split('T')[0];
    }
    
    const result = await db.prepare(
      `UPDATE cuentas_por_pagar SET
        proveedor_id = ?,
        fecha_registro = ?,
        numero_factura = ?,
        concepto = ?,
        valor_total = ?,
        monto_abonado = ?,
        forma_pago = ?,
        fecha_vencimiento = ?,
        estado = ?,
        fecha_pago = ?,
        es_recurrente = ?,
        frecuencia_dias = ?,
        recordatorio_dias = ?,
        proxima_fecha = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`
    ).bind(
      proveedor_id,
      fecha_registro,
      numero_factura?.trim(),
      concepto?.trim(),
      valor_total,
      monto_abonado || 0,
      forma_pago,
      fecha_vencimiento,
      estado,
      fecha_pago || null,
      es_recurrente ? 1 : 0,
      frecuencia_dias || null,
      recordatorio_dias || null,
      proxima_fecha,
      cuentaId
    ).run();
    
    if (result.success) {
      const cuenta = await db.prepare(
        `SELECT cpp.*, p.nombre as proveedor_nombre 
         FROM cuentas_por_pagar cpp
         LEFT JOIN proveedores p ON cpp.proveedor_id = p.id
         WHERE cpp.id = ?`
      ).bind(cuentaId).first();
      return c.json(cuenta);
    }
    
    return c.json({ error: "Error al actualizar cuenta" }, 500);
  } catch (error) {
    console.error("Error updating cuenta:", error);
    return c.json({ error: "Error al actualizar cuenta" }, 500);
  }
});

app.delete("/api/cuentas-por-pagar/:id", async (c) => {
  const db = c.env.DB;
  const cuentaId = c.req.param("id");
  
  try {
    const result = await db.prepare(
      "DELETE FROM cuentas_por_pagar WHERE id = ?"
    ).bind(cuentaId).run();
    
    if (result.success) {
      return c.json({ success: true });
    }
    
    return c.json({ error: "Error al eliminar cuenta" }, 500);
  } catch (error) {
    console.error("Error deleting cuenta:", error);
    return c.json({ error: "Error al eliminar cuenta" }, 500);
  }
});

// User print settings endpoints
app.get("/api/user-print-settings/:userId", async (c) => {
  try {
    const db = c.env.DB;
    const userId = c.req.param("userId");
    
    const settings = await db.prepare(
      "SELECT * FROM user_print_settings WHERE user_id = ?"
    ).bind(userId).first();
    
    if (!settings) {
      return c.json({ settings: null });
    }
    
    return c.json({ settings });
  } catch (error) {
    console.error("Error fetching user print settings:", error);
    return c.json({ error: "Error al obtener configuraciones de impresión" }, 500);
  }
});

app.put("/api/user-print-settings/:userId", async (c) => {
  try {
    const db = c.env.DB;
    const userId = c.req.param("userId");
    const {
      global_scale,
      vertical_scale,
      margin_top,
      margin_left,
      margin_right,
      font_size,
      row_height,
      logo_height,
      description_scale,
      client_scale,
      contact_scale,
      unit_price_scale,
      total_price_scale,
      content_box_scale,
      order_number_scale,
      page_size
    } = await c.req.json();
  
    const existing = await db.prepare(
      "SELECT id FROM user_print_settings WHERE user_id = ?"
    ).bind(userId).first();
    
    if (existing) {
      await db.prepare(
        `UPDATE user_print_settings SET 
          global_scale = ?,
          vertical_scale = ?,
          margin_top = ?,
          margin_left = ?,
          margin_right = ?,
          font_size = ?,
          row_height = ?,
          logo_height = ?,
          description_scale = ?,
          client_scale = ?,
          contact_scale = ?,
          unit_price_scale = ?,
          total_price_scale = ?,
          content_box_scale = ?,
          order_number_scale = ?,
          page_size = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?`
      ).bind(
        global_scale,
        vertical_scale,
        margin_top,
        margin_left,
        margin_right,
        font_size,
        row_height,
        logo_height,
        description_scale,
        client_scale,
        contact_scale,
        unit_price_scale,
        total_price_scale,
        content_box_scale,
        order_number_scale,
        page_size || 'letter',
        userId
      ).run();
    } else {
      await db.prepare(
        `INSERT INTO user_print_settings (
          user_id, global_scale, vertical_scale, margin_top, margin_left,
          margin_right, font_size, row_height, logo_height, description_scale,
          client_scale, contact_scale, unit_price_scale, total_price_scale, content_box_scale,
          order_number_scale, page_size
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        userId,
        global_scale,
        vertical_scale,
        margin_top,
        margin_left,
        margin_right,
        font_size,
        row_height,
        logo_height,
        description_scale,
        client_scale,
        contact_scale,
        unit_price_scale,
        total_price_scale,
        content_box_scale,
        order_number_scale,
        page_size || 'letter'
      ).run();
    }
    
    const updatedSettings = await db.prepare(
      "SELECT * FROM user_print_settings WHERE user_id = ?"
    ).bind(userId).first();
    
    return c.json({ success: true, settings: updatedSettings });
  } catch (error) {
    console.error("Error saving user print settings:", error);
    return c.json({ error: "Error al guardar configuraciones de impresión" }, 500);
  }
});

app.delete("/api/user-print-settings/:userId", async (c) => {
  const db = c.env.DB;
  const userId = c.req.param("userId");
  
  try {
    await db.prepare(
      "DELETE FROM user_print_settings WHERE user_id = ?"
    ).bind(userId).run();
    
    return c.json({ success: true, message: "Configuraciones eliminadas. Se usarán los valores por defecto." });
  } catch (error) {
    console.error("Error deleting user print settings:", error);
    return c.json({ error: "Error al eliminar configuraciones" }, 500);
  }
});

// Historial de estados de cuenta endpoints - OPTIMIZADO con paginación
app.get("/api/estado-cuenta-historial", async (c) => {
  const db = c.env.DB;
  
  // Parámetros de paginación
  const page = parseInt(c.req.query("page") || "1");
  const limit = parseInt(c.req.query("limit") || "50");
  const offset = (page - 1) * limit;
  
  // Parámetros de filtros
  const clienteFilter = c.req.query("cliente");
  const mesFilter = c.req.query("mes");
  const anioFilter = c.req.query("anio");
  
  const conditions: string[] = [];
  const params: any[] = [];
  
  if (clienteFilter) {
    conditions.push("cliente_nombre = ?");
    params.push(clienteFilter);
  }
  
  if (mesFilter && anioFilter) {
    conditions.push("strftime('%Y-%m', fecha_generacion) = ?");
    params.push(`${anioFilter}-${mesFilter.padStart(2, '0')}`);
  } else if (anioFilter) {
    conditions.push("strftime('%Y', fecha_generacion) = ?");
    params.push(anioFilter);
  }
  
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : "";
  
  try {
    // Contar total con filtros
    const countQuery = `SELECT COUNT(*) as total FROM estado_cuenta_historial ${whereClause}`;
    const countResult = await db.prepare(countQuery).bind(...params).first();
    const total = (countResult?.total as number) || 0;
    
    // Obtener registros paginados con ordenamiento optimizado por fecha e ID
    const query = `
      SELECT h.*
      FROM estado_cuenta_historial h
      ${whereClause}
      ORDER BY h.fecha_generacion DESC, h.id DESC
      LIMIT ? OFFSET ?
    `;
    const { results } = await db.prepare(query).bind(...params, limit, offset).all();
    
    return c.json(results, 200, {
      'X-Total-Count': total.toString(),
      'X-Page': page.toString(),
      'X-Limit': limit.toString(),
      'X-Total-Pages': Math.ceil(total / limit).toString()
    });
  } catch (error) {
    console.error('Error fetching historial:', error);
    return c.json({ error: 'Error al cargar historial' }, 500);
  }
});

// Verificar si hay órdenes duplicadas antes de generar estado de cuenta
app.post("/api/estado-cuenta-historial/verificar-duplicados", async (c) => {
  const db = c.env.DB;
  const { ordenes_ids } = await c.req.json();
  
  if (!ordenes_ids || !Array.isArray(ordenes_ids) || ordenes_ids.length === 0) {
    return c.json({ error: 'Se requiere un array de IDs de órdenes' }, 400);
  }
  
  try {
    // Obtener todos los historiales existentes
    const { results: historiales } = await db.prepare(
      "SELECT id, ordenes_ids, cliente_nombre, fecha_generacion FROM estado_cuenta_historial"
    ).all();
    
    const ordenesDuplicadas: string[] = [];
    const detallesDuplicados: any[] = [];
    
    // Convertir array de IDs a Set para búsqueda rápida
    const ordenesSet = new Set(ordenes_ids.map(id => id.toString()));
    
    // Revisar cada historial existente
    for (const historial of historiales) {
      const ordenesHistorial = (historial as any).ordenes_ids;
      if (!ordenesHistorial) continue;
      
      // Convertir string de IDs a array
      const idsExistentes = ordenesHistorial.split(',').map((id: string) => id.trim());
      
      // Buscar coincidencias
      for (const idExistente of idsExistentes) {
        if (ordenesSet.has(idExistente)) {
          // Encontramos una orden duplicada
          if (!ordenesDuplicadas.includes(idExistente)) {
            ordenesDuplicadas.push(idExistente);
            
            // Buscar el número de orden para mostrar mensaje más claro
            const orden = await db.prepare(
              "SELECT order_number FROM orders WHERE id = ?"
            ).bind(parseInt(idExistente)).first();
            
            detallesDuplicados.push({
              orden_id: idExistente,
              orden_numero: orden ? (orden as any).order_number : `ID ${idExistente}`,
              historial_id: (historial as any).id,
              cliente: (historial as any).cliente_nombre,
              fecha: (historial as any).fecha_generacion
            });
          }
        }
      }
    }
    
    if (ordenesDuplicadas.length > 0) {
      // Crear mensaje detallado con números de orden
      const numerosOrden = detallesDuplicados.map(d => d.orden_numero);
      
      return c.json({
        tiene_duplicados: true,
        ordenes_duplicadas: numerosOrden,
        detalles: detallesDuplicados,
        mensaje: `Las siguientes órdenes ya están en estados de cuenta previos: ${numerosOrden.join(', ')}`
      });
    }
    
    return c.json({
      tiene_duplicados: false,
      ordenes_duplicadas: [],
      mensaje: 'No hay órdenes duplicadas'
    });
  } catch (error) {
    console.error('Error verificando duplicados:', error);
    return c.json({ error: 'Error al verificar duplicados' }, 500);
  }
});

// Obtener detalles de órdenes de un estado de cuenta específico
app.get("/api/estado-cuenta-historial/:id/ordenes", async (c) => {
  const db = c.env.DB;
  const historialId = c.req.param("id");
  
  try {
    // Obtener el registro del historial
    const { results: historialResults } = await db.prepare(
      "SELECT ordenes_ids FROM estado_cuenta_historial WHERE id = ?"
    ).bind(historialId).all();
    
    if (!historialResults || historialResults.length === 0) {
      console.error(`Historial record not found for ID: ${historialId}`);
      return c.json({ error: 'Registro no encontrado' }, 404);
    }
    
    const ordenesIds = (historialResults[0] as any).ordenes_ids;
    if (!ordenesIds) {
      console.log(`No ordenes_ids for historial ID: ${historialId}`);
      return c.json([]);
    }
    
    console.log(`Processing historial ID ${historialId} with ${ordenesIds.length} characters in ordenes_ids`);
    
    // Convertir IDs separados por coma en array
    const idsArray = ordenesIds.split(',').map((id: string) => parseInt(id.trim()));
    console.log(`Total order IDs to fetch: ${idsArray.length}`);
    
    // Estrategia ultra-optimizada con chunks más pequeños
    const CHUNK_SIZE = 100; // Reducido para evitar timeouts
    const ordenesMap = new Map();
    
    console.log(`Starting to process ${idsArray.length} orders in chunks of ${CHUNK_SIZE}`);
    const startTime = Date.now();
    
    // Paso 1: Obtener todas las órdenes en chunks pequeños
    for (let i = 0; i < idsArray.length; i += CHUNK_SIZE) {
      const chunk = idsArray.slice(i, i + CHUNK_SIZE);
      const chunkNum = Math.floor(i/CHUNK_SIZE) + 1;
      console.log(`[${Date.now() - startTime}ms] Fetching orders chunk ${chunkNum}, size: ${chunk.length}`);
      
      const placeholders = chunk.map(() => '?').join(',');
      
      const { results: ordersResults } = await db.prepare(
        `SELECT id, order_number, order_date, client_name
         FROM orders
         WHERE id IN (${placeholders})`
      ).bind(...chunk).all();
      
      console.log(`[${Date.now() - startTime}ms] Got ${ordersResults.length} orders from chunk ${chunkNum}`);
      
      // Inicializar cada orden en el ++
      for (const order of ordersResults) {
        const orderData = order as any;
        ordenesMap.set(orderData.id, {
          id: orderData.id,
          order_number: orderData.order_number,
          order_date: orderData.order_date,
          
          client_name: orderData.client_name,
          items: []
        });
      }
    }
    
    console.log(`[${Date.now() - startTime}ms] Finished loading ${ordenesMap.size} orders, now loading items`);
    
    // Paso 2: Obtener todos los items para estas órdenes en chunks pequeños
    for (let i = 0; i < idsArray.length; i += CHUNK_SIZE) {
      const chunk = idsArray.slice(i, i + CHUNK_SIZE);
      const chunkNum = Math.floor(i/CHUNK_SIZE) + 1;
      console.log(`[${Date.now() - startTime}ms] Fetching items chunk ${chunkNum}, size: ${chunk.length}`);
      
      const placeholders = chunk.map(() => '?').join(',');
      
      const { results: itemsResults } = await db.prepare(
        `SELECT order_id, item_number, quantity, description, unit_price, total_price
         FROM order_items
         WHERE order_id IN (${placeholders})`
      ).bind(...chunk).all();
      
      console.log(`[${Date.now() - startTime}ms] Got ${itemsResults.length} items from chunk ${chunkNum}`);
      
      // Agregar items a sus órdenes correspondientes
      for (const item of itemsResults) {
        const itemData = item as any;
        const orden = ordenesMap.get(itemData.order_id);
        if (orden) {
          orden.items.push({
            item_number: itemData.item_number,
            quantity: itemData.quantity,
            description: itemData.description,
            unit_price: itemData.unit_price,
            total_price: itemData.total_price
          });
        }
      }
    }
    
    console.log(`[${Date.now() - startTime}ms] Finished loading all items`)
    
    // Convertir Map a array y ordenar por order_number
    const ordenes = Array.from(ordenesMap.values()).sort((a, b) => {
      const numA = parseInt(a.order_number);
      const numB = parseInt(b.order_number);
      return numA - numB;
    });
    
    console.log(`Returning ${ordenes.length} orders for historial ID ${historialId}`);
    return c.json(ordenes);
  } catch (error) {
    console.error('Error fetching historial ordenes:', error);
    console.error('Error details:', error instanceof Error ? error.message : String(error));
    console.error('Stack trace:', error instanceof Error ? error.stack : 'N/A');
    
    // Retornar el error específico para debugging
    const errorMessage = error instanceof Error ? error.message : String(error);
    return c.json({ 
      error: 'Error al cargar órdenes',
      details: errorMessage,
      historialId: historialId
    }, 500);
  }
});

app.post("/api/estado-cuenta-historial", async (c) => {
  const db = c.env.DB;
  const {
    cliente_nombre,
    cliente_nit,
    fecha_inicio,
    fecha_fin,
    total_ordenes,
    total_items,
    subtotal,
    iva,
    abono,
    total,
    ordenes_ids,
    generado_por
  } = await c.req.json();
  
  if (!cliente_nombre || !total_ordenes || !ordenes_ids) {
    return c.json({ error: 'Datos incompletos' }, 400);
  }
  
  try {
    // Usar fecha de Colombia
    const colombiaTime = new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' });
    const fecha_generacion = new Date(colombiaTime).toISOString().split('T')[0];
    
    const { success, meta } = await db.prepare(
      `INSERT INTO estado_cuenta_historial (
        cliente_nombre, cliente_nit, fecha_inicio, fecha_fin,
        total_ordenes, total_items, subtotal, iva, abono, total,
        ordenes_ids, fecha_generacion, generado_por
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      cliente_nombre,
      cliente_nit || null,
      fecha_inicio || null,
      fecha_fin || null,
      total_ordenes,
      total_items,
      subtotal,
      iva,
      abono || null,
      total,
      ordenes_ids,
      fecha_generacion,
      generado_por || null
    ).run();
    
    if (success) {
      return c.json({ 
        success: true, 
        id: meta.last_row_id,
        message: 'Estado de cuenta guardado en historial'
      }, 201);
    }
    
    return c.json({ error: 'Error al guardar en historial' }, 500);
  } catch (error) {
    console.error('Error saving historial:', error);
    return c.json({ error: 'Error al guardar en historial' }, 500);
  }
});

app.get("/api/estado-cuenta-historial/all-order-ids", async (c) => {
  const db = c.env.DB;
  
  try {
    const { results } = await db.prepare(
      "SELECT ordenes_ids FROM estado_cuenta_historial"
    ).all();
    
    const allOrderIds = new Set<number>();
    
    for (const row of results) {
      const ordenesIds = (row as any).ordenes_ids;
      if (ordenesIds) {
        const idsArray = ordenesIds.split(',').map((id: string) => parseInt(id.trim()));
        idsArray.forEach((id: number) => allOrderIds.add(id));
      }
    }
    
    return c.json({ orderIds: Array.from(allOrderIds) });
  } catch (error) {
    console.error('Error loading historial order IDs:', error);
    return c.json({ error: 'Error al cargar IDs de órdenes' }, 500);
  }
});

app.delete("/api/estado-cuenta-historial/:id", async (c) => {
  const db = c.env.DB;
  const historialId = c.req.param("id");
  
  try {
    const result = await db.prepare(
      "DELETE FROM estado_cuenta_historial WHERE id = ?"
    ).bind(historialId).run();
    
    if (result.success) {
      return c.json({ success: true, message: 'Registro eliminado del historial' });
    }
    
    return c.json({ error: 'Error al eliminar registro' }, 500);
  } catch (error) {
    console.error('Error deleting historial:', error);
    return c.json({ error: 'Error al eliminar registro' }, 500);
  }
});

// Aplicar abono a historial estado de cuenta
app.put("/api/estado-cuenta-historial/:id/abono", async (c) => {
  const db = c.env.DB;
  const id = parseInt(c.req.param("id"));
  const { abono, fecha_abono } = await c.req.json();
  
  if (!abono || abono <= 0) {
    return c.json({ error: 'El monto del abono debe ser mayor a cero' }, 400);
  }
  
  if (!fecha_abono) {
    return c.json({ error: 'Debe especificar la fecha del abono' }, 400);
  }
  
  try {
    // Obtener el registro actual
    const registro = await db.prepare(
      "SELECT subtotal, iva FROM estado_cuenta_historial WHERE id = ?"
    ).bind(id).first();
    
    if (!registro) {
      return c.json({ error: 'Registro no encontrado' }, 404);
    }
    
    const subtotal = registro.subtotal as number;
    const iva = registro.iva as number;
    const nuevoTotal = subtotal + iva - abono;
    
    if (nuevoTotal < 0) {
      return c.json({ error: 'El abono no puede ser mayor al total' }, 400);
    }
    
    // Actualizar el registro con el abono
    await db.prepare(
      `UPDATE estado_cuenta_historial 
       SET abono = ?, fecha_abono = ?, total = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE id = ?`
    ).bind(abono, fecha_abono, nuevoTotal, id).run();
    
    return c.json({ success: true, nuevoTotal });
  } catch (error) {
    console.error('Error aplicando abono:', error);
    return c.json({ error: 'Error al aplicar abono' }, 500);
  }
});

// Client Special Stock endpoints
app.get("/api/client-special-stock", async (c) => {
  const db = c.env.DB;
  
  try {
    const { results } = await db.prepare(
      `SELECT css.*, p.name as product_name
       FROM client_special_stock css
       LEFT JOIN products p ON css.product_id = p.id
       ORDER BY css.client_name, p.name`
    ).all();
    
    return c.json(results);
  } catch (error) {
    console.error("Error fetching client special stock:", error);
    return c.json({ error: "Error al cargar stock especial" }, 500);
  }
});

app.get("/api/client-special-stock/:clientName/:productId", async (c) => {
  const db = c.env.DB;
  const clientName = c.req.param("clientName");
  const productId = c.req.param("productId");
  
  try {
    const stock = await db.prepare(
      "SELECT * FROM client_special_stock WHERE client_name = ? AND product_id = ?"
    ).bind(clientName, productId).first();
    
    return c.json(stock || null);
  } catch (error) {
    console.error("Error fetching special stock:", error);
    return c.json({ error: "Error al obtener stock especial" }, 500);
  }
});

app.post("/api/client-special-stock", async (c) => {
  const db = c.env.DB;
  const { client_name, product_id, product_name, special_stock_limit, notes } = await c.req.json();
  
  if (!client_name || !product_id || special_stock_limit === undefined) {
    return c.json({ error: "Datos incompletos" }, 400);
  }
  
  try {
    // Check if already exists
    const existing = await db.prepare(
      "SELECT id FROM client_special_stock WHERE client_name = ? AND product_id = ?"
    ).bind(client_name, product_id).first();
    
    if (existing) {
      return c.json({ error: "Ya existe un stock especial para este cliente y producto" }, 400);
    }
    
    const { success, meta } = await db.prepare(
      `INSERT INTO client_special_stock (
        client_name, product_id, product_name, special_stock_limit, 
        special_stock_used, notes
      ) VALUES (?, ?, ?, ?, 0, ?)`
    ).bind(client_name, product_id, product_name, special_stock_limit, notes || null).run();
    
    if (success) {
      const created = await db.prepare(
        "SELECT * FROM client_special_stock WHERE id = ?"
      ).bind(meta.last_row_id).first();
      return c.json(created, 201);
    }
    
    return c.json({ error: "Error al crear stock especial" }, 500);
  } catch (error) {
    console.error("Error creating special stock:", error);
    return c.json({ error: "Error al crear stock especial" }, 500);
  }
});

app.put("/api/client-special-stock/:id", async (c) => {
  const db = c.env.DB;
  const stockId = c.req.param("id");
  const { special_stock_limit, special_stock_used, notes } = await c.req.json();
  
  try {
    // Construir query dinámicamente dependiendo de qué campos se envían
    const updates: string[] = [];
    const params: any[] = [];
    
    if (special_stock_limit !== undefined) {
      updates.push('special_stock_limit = ?');
      params.push(special_stock_limit);
    }
    
    if (special_stock_used !== undefined) {
      updates.push('special_stock_used = ?');
      params.push(Math.max(0, special_stock_used)); // No permitir valores negativos
    }
    
    if (notes !== undefined) {
      updates.push('notes = ?');
      params.push(notes || null);
    }
    
    if (updates.length === 0) {
      return c.json({ error: "No hay cambios para actualizar" }, 400);
    }
    
    updates.push('updated_at = CURRENT_TIMESTAMP');
    params.push(stockId);
    
    const query = `UPDATE client_special_stock SET ${updates.join(', ')} WHERE id = ?`;
    
    const result = await db.prepare(query).bind(...params).run();
    
    if (result.success) {
      const updated = await db.prepare(
        "SELECT * FROM client_special_stock WHERE id = ?"
      ).bind(stockId).first();
      return c.json(updated);
    }
    
    return c.json({ error: "Error al actualizar stock especial" }, 500);
  } catch (error) {
    console.error("Error updating special stock:", error);
    return c.json({ error: "Error al actualizar stock especial" }, 500);
  }
});

app.delete("/api/client-special-stock/:id", async (c) => {
  const db = c.env.DB;
  const stockId = c.req.param("id");
  
  try {
    const result = await db.prepare(
      "DELETE FROM client_special_stock WHERE id = ?"
    ).bind(stockId).run();
    
    if (result.success) {
      return c.json({ success: true });
    }
    
    return c.json({ error: "Error al eliminar stock especial" }, 500);
  } catch (error) {
    console.error("Error deleting special stock:", error);
    return c.json({ error: "Error al eliminar stock especial" }, 500);
  }
});

// Database backup/export endpoint
app.get("/api/backup", async (c) => {
  const db = c.env.DB;
  
  try {
    // Export all tables
    const { results: users } = await db.prepare(
      "SELECT id, name, phone, cedula, is_admin, is_active, created_at FROM users"
    ).all();
    
    const { results: clients } = await db.prepare("SELECT * FROM clients").all();
    const { results: products } = await db.prepare("SELECT * FROM products").all();
    const { results: pinzas } = await db.prepare("SELECT * FROM pinzas").all();
    const { results: lineaturas } = await db.prepare("SELECT * FROM lineaturas").all();
    const { results: orders } = await db.prepare("SELECT * FROM orders").all();
    const { results: orderItems } = await db.prepare("SELECT * FROM order_items").all();
    const { results: timeEntries } = await db.prepare("SELECT * FROM time_entries").all();
    const { results: timeBreaks } = await db.prepare("SELECT * FROM time_breaks").all();
    const { results: holidays } = await db.prepare("SELECT * FROM holidays").all();
    const { results: absences } = await db.prepare("SELECT * FROM absences").all();
    const { results: proveedores } = await db.prepare("SELECT * FROM proveedores").all();
    const { results: cuentasPorPagar } = await db.prepare("SELECT * FROM cuentas_por_pagar").all();
    const { results: quotations } = await db.prepare("SELECT * FROM quotations").all();
    const { results: estadoCuentaHistorial } = await db.prepare("SELECT * FROM estado_cuenta_historial").all();
    
    const settings = await db.prepare(
      "SELECT * FROM company_settings WHERE id = 1"
    ).first();
    
    const backup = {
      exportDate: new Date().toISOString(),
      version: "1.0",
      data: {
        users,
        clients,
        products,
        pinzas,
        lineaturas,
        orders,
        orderItems,
        timeEntries,
        timeBreaks,
        holidays,
        absences,
        proveedores,
        cuentasPorPagar,
        quotations,
        estadoCuentaHistorial,
        companySettings: settings
      }
    };
    
    return c.json(backup);
  } catch (error) {
    console.error("Error creating backup:", error);
    return c.json({ error: "Error al crear el backup" }, 500);
  }
});

// API para guardar liquidación desde Jornada Laboral
app.post("/api/nomina/guardar-liquidacion", async (c) => {
  try {
    const db = c.env.DB;
    const {
      userId,
      startDate,
      endDate,
      horasProgramadas,
      horasTrabajadas,
      horasBalance,
      horasExtraDiurnas,
      horasExtraNocturnas,
      valorExtraDiurnas,
      valorExtraNocturnas,
      valorDominicales
    } = await c.req.json();
    
    if (!userId || !startDate || !endDate) {
      return c.json({ error: "userId, startDate y endDate son requeridos" }, 400);
    }
    
    // Round values before saving to ensure consistency with nomina calculations
    const roundedValorDiurnas = Math.round(valorExtraDiurnas || 0);
    const roundedValorNocturnas = Math.round(valorExtraNocturnas || 0);
    const roundedValorDominicales = Math.round(valorDominicales || 0);
    const roundedTotalExtras = roundedValorDiurnas + roundedValorNocturnas + roundedValorDominicales;
    
    // Guardar o actualizar liquidación
    await db.prepare(
      `INSERT INTO liquidaciones (
        user_id, periodo_inicio, periodo_fin, horas_programadas, horas_trabajadas, 
        horas_balance, horas_extra_diurnas, horas_extra_nocturnas, 
        valor_extra_diurnas, valor_extra_nocturnas, valor_dominicales, total_extras
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, periodo_inicio, periodo_fin) DO UPDATE SET
        horas_programadas = excluded.horas_programadas,
        horas_trabajadas = excluded.horas_trabajadas,
        horas_balance = excluded.horas_balance,
        horas_extra_diurnas = excluded.horas_extra_diurnas,
        horas_extra_nocturnas = excluded.horas_extra_nocturnas,
        valor_extra_diurnas = excluded.valor_extra_diurnas,
        valor_extra_nocturnas = excluded.valor_extra_nocturnas,
        valor_dominicales = excluded.valor_dominicales,
        total_extras = excluded.total_extras,
        updated_at = CURRENT_TIMESTAMP`
    ).bind(
      userId, startDate, endDate, horasProgramadas, horasTrabajadas,
      horasBalance, horasExtraDiurnas, horasExtraNocturnas,
      roundedValorDiurnas, roundedValorNocturnas, roundedValorDominicales, roundedTotalExtras
    ).run();
    
    return c.json({ success: true });
  } catch (error) {
    console.error("Error guardando liquidación:", error);
    return c.json({ error: "Error al guardar liquidación" }, 500);
  }
});

// API para sumar liquidaciones guardadas automáticamente
app.post("/api/nomina/calcular-liquidaciones", async (c) => {
  try {
    const db = c.env.DB;
    const { startDate, endDate } = await c.req.json();
    
    if (!startDate || !endDate) {
      return c.json({ error: "startDate y endDate son requeridos" }, 400);
    }
    
    // Get all active users
    const { results: users } = await db.prepare(
      "SELECT id FROM users WHERE is_active = 1"
    ).all();
    
    for (const user of users) {
      const userId = user.id as number;
      
      // Get company settings and user rates
      const companySettings = await db.prepare(
        "SELECT * FROM company_settings WHERE id = 1"
      ).first();
      
      const userRates = await db.prepare(
        "SELECT * FROM user_hourly_rates WHERE user_id = ?"
      ).bind(userId).first();
      
      const extraDayRate = (userRates?.extra_day_rate as number) || (companySettings?.default_extra_day_rate as number) || 9948;
      const extraNightRate = (userRates?.extra_night_rate as number) || (companySettings?.default_extra_night_rate as number) || 13928;
      const holidayRate = (userRates?.holiday_rate as number) || (companySettings?.default_holiday_rate as number) || 14925;
      
      // Get all time entries for the period
      const { results: entries } = await db.prepare(
        `SELECT entry_date, day_hours, night_hours, total_hours, strftime('%w', entry_date) as day_of_week
         FROM time_entries 
         WHERE user_id = ? AND entry_date >= ? AND entry_date <= ? AND clock_out_at IS NOT NULL
         ORDER BY entry_date ASC`
      ).bind(userId, startDate, endDate).all() as any;
      
      // Calculate scheduled hours and worked hours
      const dayNames = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
      let totalScheduledInPeriod = 0;
      let totalWorkedNormalDays = 0;
      let totalDominicales = 0;
      
      // Build list of day records with scheduled hours
      interface DayRecord {
        date: string;
        dayOfWeek: number;
        scheduledHours: number;
        dayHours: number;
        nightHours: number;
        totalHours: number;
        isDominical: boolean;
        extraHours: number;
      }
      
      const dayRecords: DayRecord[] = [];
      
      for (const entry of entries) {
        const dayOfWeek = parseInt(entry.day_of_week);
        const isDominical = dayOfWeek === 0;
        
        // Get scheduled hours for this day
        let scheduledHours = 0;
        if (!isDominical) {
          const dayName = dayNames[dayOfWeek];
          const scheduledField = `scheduled_hours_${dayName}` as keyof typeof userRates;
          if (userRates && userRates[scheduledField] !== null && userRates[scheduledField] !== undefined) {
            scheduledHours = userRates[scheduledField] as number;
          } else {
            const globalField = `scheduled_hours_${dayName}` as keyof typeof companySettings;
            scheduledHours = (companySettings?.[globalField] as number) || 8;
          }
          totalScheduledInPeriod += scheduledHours;
        }
        
        const totalHours = entry.total_hours || 0;
        const dayHours = entry.day_hours || 0;
        const nightHours = entry.night_hours || 0;
        
        if (isDominical) {
          totalDominicales += totalHours;
        } else {
          totalWorkedNormalDays += totalHours;
        }
        
        dayRecords.push({
          date: entry.entry_date,
          dayOfWeek,
          scheduledHours,
          dayHours,
          nightHours,
          totalHours,
          isDominical,
          extraHours: Math.max(0, totalHours - scheduledHours)
        });
      }
      
      // Calculate balance FIRST
      const hoursBalance = totalWorkedNormalDays - totalScheduledInPeriod;
      
      // CRITICAL: Only calculate extras if balance is POSITIVE
      let totalExtraDayHours = 0;
      let totalExtraNightHours = 0;
      
      if (hoursBalance > 0) {
        // Apply calculateExtraHoursByType logic from JornadaLaboral.tsx
        for (const record of dayRecords) {
          if (record.isDominical) continue; // Skip dominicales
          
          if (record.extraHours > 0) {
            if (record.nightHours > 0) {
              // Hay horas nocturnas trabajadas
              const remainingDayHours = Math.max(0, record.dayHours - record.scheduledHours);
              
              if (remainingDayHours > 0) {
                // Horas diurnas después de las programadas = extras diurnas
                totalExtraDayHours += remainingDayHours;
                // Todas las nocturnas son extras
                totalExtraNightHours += record.nightHours;
              } else {
                // Las programadas cubrieron las diurnas, las extras vienen de nocturnas
                const extraNightFromThis = Math.min(record.nightHours, record.extraHours);
                totalExtraNightHours += extraNightFromThis;
                totalExtraDayHours += record.extraHours - extraNightFromThis;
              }
            } else {
              // No hay nocturnas, todas las extras son diurnas
              totalExtraDayHours += record.extraHours;
            }
          }
        }
      }
      
      // Calculate monetary values
      const valorExtraDiurnas = totalExtraDayHours * extraDayRate;
      const valorExtraNocturnas = totalExtraNightHours * extraNightRate;
      const valorDominicales = totalDominicales * holidayRate;
      const totalExtras = valorExtraDiurnas + valorExtraNocturnas + valorDominicales;
      
      // Guardar o actualizar liquidacion con valores YA CALCULADOS en time_entries
      await db.prepare(
        `INSERT INTO liquidaciones (
          user_id, periodo_inicio, periodo_fin, horas_programadas, horas_trabajadas, 
          horas_balance, horas_extra_diurnas, horas_extra_nocturnas, 
          valor_extra_diurnas, valor_extra_nocturnas, valor_dominicales, total_extras
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, periodo_inicio, periodo_fin) DO UPDATE SET
          horas_programadas = excluded.horas_programadas,
          horas_trabajadas = excluded.horas_trabajadas,
          horas_balance = excluded.horas_balance,
          horas_extra_diurnas = excluded.horas_extra_diurnas,
          horas_extra_nocturnas = excluded.horas_extra_nocturnas,
          valor_extra_diurnas = excluded.valor_extra_diurnas,
          valor_extra_nocturnas = excluded.valor_extra_nocturnas,
          valor_dominicales = excluded.valor_dominicales,
          total_extras = excluded.total_extras,
          updated_at = CURRENT_TIMESTAMP`
      ).bind(
        userId, startDate, endDate, totalScheduledInPeriod, totalWorkedNormalDays,
        hoursBalance, totalExtraDayHours, totalExtraNightHours,
        valorExtraDiurnas, valorExtraNocturnas, valorDominicales, totalExtras
      ).run();
    }
    
    return c.json({ success: true });
  } catch (error) {
    console.error("Error calculando liquidaciones:", error);
    return c.json({ error: "Error al calcular liquidaciones" }, 500);
  }
});

// Nomina endpoints - Recalculate extras for all entries in a period
app.post("/api/nomina/recalcular-extras", async (c) => {
  const db = c.env.DB;
  const { startDate, endDate } = await c.req.json();
  
  if (!startDate || !endDate) {
    return c.json({ error: "Se requieren startDate y endDate" }, 400);
  }

  try {
    // Obtener configuración global
    const companySettings = await db.prepare(
      "SELECT * FROM company_settings WHERE id = 1"
    ).first();

    // PASO 1: Resetear todas las jornadas del periodo a 0 extras
    // El cálculo correcto se hará a nivel de período, no por día individual
    await db.prepare(
      `UPDATE time_entries 
       SET extra_day_hours = 0, 
           extra_night_hours = 0, 
           extra_day_value = 0, 
           extra_night_value = 0, 
           dominical_value = 0
       WHERE entry_date >= ? AND entry_date <= ?`
    ).bind(startDate, endDate).run();

    // PASO 2: Recalcular liquidaciones a nivel de período
    // Obtener TODOS los usuarios visibles en nómina (no solo los que tienen jornadas)
    const { results: userIds } = await db.prepare(
      `SELECT id as user_id FROM users WHERE mostrar_en_nomina = 1`
    ).all();

    // Añadir Operarios CTP si tienen jornadas
    const ctpCount = await db.prepare(
      `SELECT COUNT(*) as count FROM time_entries 
       WHERE user_id < 0 AND entry_date >= ? AND entry_date <= ?`
    ).bind(startDate, endDate).first() as any;

    const allUserIds = [...userIds.map((u: any) => u.user_id)];
    if (ctpCount && ctpCount.count > 0) {
      // Get all CTP operators with jornadas in this period
      const { results: ctpOperators } = await db.prepare(
        `SELECT DISTINCT user_id FROM time_entries 
         WHERE user_id < 0 AND entry_date >= ? AND entry_date <= ?`
      ).bind(startDate, endDate).all();
      allUserIds.push(...(ctpOperators as any[]).map(op => op.user_id));
    }

    let liquidacionesUpdated = 0;

    for (const userId of allUserIds) {
      
      // Obtener tarifas del usuario
      const userRates = await db.prepare(
        "SELECT * FROM user_hourly_rates WHERE user_id = ?"
      ).bind(userId).first();

      const extraDayRate = (userRates?.extra_day_rate as number) || (companySettings?.default_extra_day_rate as number) || 9948;
      const extraNightRate = (userRates?.extra_night_rate as number) || (companySettings?.default_extra_night_rate as number) || 13928;
      const holidayRate = (userRates?.holiday_rate as number) || (companySettings?.default_holiday_rate as number) || 14925;

      // Obtener festivos del periodo
      const { results: holidays } = await db.prepare(
        `SELECT holiday_date FROM holidays 
         WHERE holiday_date >= ? AND holiday_date <= ?`
      ).bind(startDate, endDate).all();
      const holidayDates = new Set(holidays.map((h: any) => h.holiday_date));

      // Obtener ausencias del usuario en este periodo
      const { results: userAbsences } = await db.prepare(
        `SELECT * FROM absences 
         WHERE user_id = ? AND absence_date >= ? AND absence_date <= ?`
      ).bind(userId, startDate, endDate).all();
      const absencesByDate = new Map<string, any>();
      for (const abs of userAbsences) {
        absencesByDate.set(abs.absence_date as string, abs);
      }

      // Obtener todas las jornadas del usuario en este periodo
      const { results: userEntries } = await db.prepare(
        `SELECT * FROM time_entries 
         WHERE user_id = ? AND entry_date >= ? AND entry_date <= ? 
         AND clock_out_at IS NOT NULL
         ORDER BY entry_date`
      ).bind(userId, startDate, endDate).all();
      const entriesByDate = new Map<string, any>();
      for (const entry of userEntries) {
        entriesByDate.set(entry.entry_date as string, entry);
      }

      let totalScheduledInPeriod = 0;
      let totalWorkedNormalDays = 0;
      let totalDominicales = 0;
      const dayRecords: any[] = [];
      
      // Procesar ausencias NO remuneradas que NO tienen jornada
      // Estas suman al scheduledHours pero NO al workedHours (reduce el balance)
      for (const [absenceDate, absence] of absencesByDate) {
        // Solo procesar si NO hay jornada ese día y es ausencia NO remunerada
        if (!entriesByDate.has(absenceDate) && Number(absence.deducts_hours) === 1) {
          const absDate = new Date(absenceDate + 'T12:00:00');
          const dayOfWeek = absDate.getDay();
          const isDominical = dayOfWeek === 0;
          const isHoliday = holidayDates.has(absenceDate);
          
          // Solo afecta días laborables (no domingos ni festivos)
          if (!isDominical && !isHoliday) {
            const dayNames = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
            const dayName = dayNames[dayOfWeek];
            const scheduledField = `scheduled_hours_${dayName}`;
            
            const userScheduledValue = userRates?.[scheduledField as keyof typeof userRates];
            let scheduledHours: number;
            if (userScheduledValue !== undefined && userScheduledValue !== null && userScheduledValue !== "null") {
              scheduledHours = Number(userScheduledValue);
            } else {
              scheduledHours = (companySettings?.[scheduledField as keyof typeof companySettings] as number) || 0;
            }
            
            // Ausencia NO remunerada: suma a programadas, NO suma a trabajadas
            totalScheduledInPeriod += scheduledHours;
            // workedHours = 0 para este día (no suma nada a totalWorkedNormalDays)
          }
        }
      }

      for (const e of userEntries) {
        // Parse date avoiding timezone issues - append T12:00:00 to force local interpretation
        const dateStr = e.entry_date as string;
        const eDate = new Date(dateStr + 'T12:00:00');
        const dayOfWeek = eDate.getDay();
        const isDominical = dayOfWeek === 0;
        const isHoliday = holidayDates.has(dateStr);

        const dayNames = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
        const dayName = dayNames[dayOfWeek];
        const scheduledField = `scheduled_hours_${dayName}`;

        let scheduledHours: number;
        
        // Domingos y festivos siempre tienen 0 horas programadas
        if (isDominical || isHoliday) {
          scheduledHours = 0;
        } else {
          const userScheduledValue = userRates?.[scheduledField as keyof typeof userRates];
          if (userScheduledValue !== undefined && userScheduledValue !== null && userScheduledValue !== "null") {
            scheduledHours = Number(userScheduledValue);
          } else {
            scheduledHours = (companySettings?.[scheduledField as keyof typeof companySettings] as number) || 0;
          }
        }

        const dayHours = (e.day_hours as number) || 0;
        const nightHours = (e.night_hours as number) || 0;
        const totalHours = (e.total_hours as number) || 0;
        const workedHours = dayHours + nightHours;
        const extraHours = Math.max(0, workedHours - scheduledHours);

        if (isDominical || isHoliday) {
          totalDominicales += totalHours;
        } else {
          totalScheduledInPeriod += scheduledHours;
          totalWorkedNormalDays += workedHours;
          dayRecords.push({ dayHours, nightHours, scheduledHours, extraHours, isDominical: false });
        }
      }

      const hoursBalance = totalWorkedNormalDays - totalScheduledInPeriod;
      let totalExtraDayHours = 0;
      let totalExtraNightHours = 0;

      if (hoursBalance > 0) {
        // Primero calcular las extras brutas de cada día
        let rawExtraDayHours = 0;
        let rawExtraNightHours = 0;
        
        for (const record of dayRecords) {
          if (record.extraHours > 0) {
            if (record.nightHours > 0) {
              const remainingDayHours = Math.max(0, record.dayHours - record.scheduledHours);
              if (remainingDayHours > 0) {
                rawExtraDayHours += remainingDayHours;
                rawExtraNightHours += record.nightHours;
              } else {
                const extraNightFromThis = Math.min(record.nightHours, record.extraHours);
                rawExtraNightHours += extraNightFromThis;
                rawExtraDayHours += record.extraHours - extraNightFromThis;
              }
            } else {
              rawExtraDayHours += record.extraHours;
            }
          }
        }
        
        const rawTotalExtras = rawExtraDayHours + rawExtraNightHours;
        
        // CORRECCIÓN: Si las extras brutas exceden el balance real, ajustar
        // Las horas faltantes (por ausencias no remuneradas) se descuentan primero de diurnas
        if (rawTotalExtras <= hoursBalance) {
          // El balance cubre todas las extras - usar las brutas
          totalExtraDayHours = rawExtraDayHours;
          totalExtraNightHours = rawExtraNightHours;
        } else {
          // El balance NO cubre todas las extras - ajustar
          const realExtras = hoursBalance;
          
          // Descontar primero de las extras diurnas
          if (realExtras >= rawExtraNightHours) {
            // Hay suficiente balance para todas las nocturnas + algo de diurnas
            totalExtraNightHours = rawExtraNightHours;
            totalExtraDayHours = realExtras - rawExtraNightHours;
          } else {
            // El balance no cubre ni siquiera todas las nocturnas
            totalExtraNightHours = realExtras;
            totalExtraDayHours = 0;
          }
        }
      }

      const valorExtraDiurnas = Math.round(totalExtraDayHours * extraDayRate);
      const valorExtraNocturnas = Math.round(totalExtraNightHours * extraNightRate);
      // Dominicales solo se pagan si cumplió con las horas programadas
      const valorDominicales = hoursBalance > 0 ? Math.round(totalDominicales * holidayRate) : 0;
      const totalExtras = valorExtraDiurnas + valorExtraNocturnas + valorDominicales;

      // Guardar o actualizar liquidacion
      await db.prepare(
        `INSERT INTO liquidaciones (
          user_id, periodo_inicio, periodo_fin, horas_programadas, horas_trabajadas, 
          horas_balance, horas_extra_diurnas, horas_extra_nocturnas, 
          valor_extra_diurnas, valor_extra_nocturnas, valor_dominicales, total_extras
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, periodo_inicio, periodo_fin) DO UPDATE SET
          horas_programadas = excluded.horas_programadas,
          horas_trabajadas = excluded.horas_trabajadas,
          horas_balance = excluded.horas_balance,
          horas_extra_diurnas = excluded.horas_extra_diurnas,
          horas_extra_nocturnas = excluded.horas_extra_nocturnas,
          valor_extra_diurnas = excluded.valor_extra_diurnas,
          valor_extra_nocturnas = excluded.valor_extra_nocturnas,
          valor_dominicales = excluded.valor_dominicales,
          total_extras = excluded.total_extras,
          updated_at = CURRENT_TIMESTAMP`
      ).bind(
        userId, startDate, endDate, totalScheduledInPeriod, totalWorkedNormalDays,
        hoursBalance, totalExtraDayHours, totalExtraNightHours,
        valorExtraDiurnas, valorExtraNocturnas, valorDominicales, totalExtras
      ).run();
      
      liquidacionesUpdated++;
    }

    return c.json({ 
      success: true, 
      message: `Se actualizaron ${liquidacionesUpdated} liquidaciones exitosamente`,
      liquidacionesUpdated 
    });

  } catch (error) {
    console.error("Error recalculando extras:", error);
    return c.json({ error: "Error al recalcular extras" }, 500);
  }
});

// API to delete/clear liquidacion for a period
app.delete("/api/nomina/limpiar-liquidacion", async (c) => {
  const db = c.env.DB;
  const { startDate, endDate } = await c.req.json();
  
  if (!startDate || !endDate) {
    return c.json({ error: "Se requieren startDate y endDate" }, 400);
  }

  try {
    // Delete all liquidaciones for the period
    await db.prepare(
      `DELETE FROM liquidaciones 
       WHERE periodo_inicio = ? AND periodo_fin = ?`
    ).bind(startDate, endDate).run();

    return c.json({ 
      success: true, 
      message: `Liquidación limpiada correctamente para el período ${startDate} a ${endDate}`
    });
  } catch (error) {
    console.error("Error limpiando liquidación:", error);
    return c.json({ error: "Error al limpiar liquidación" }, 500);
  }
});

// API para verificar si Operario CTP tiene jornadas
app.get("/api/operario-ctp/check", async (c) => {
  try {
    const db = c.env.DB;
    
    const count = await db.prepare(
      "SELECT COUNT(*) as count FROM time_entries WHERE user_id < 0"
    ).first() as any;
    
    return c.json({
      hasJornadas: (count?.count || 0) > 0
    });
  } catch (error) {
    console.error("Error checking Operario CTP:", error);
    return c.json({ hasJornadas: false });
  }
});

// API para obtener horas extras desde liquidaciones guardadas
app.get("/api/nomina/extras", async (c) => {
  try {
    const db = c.env.DB;
    const startDate = c.req.query("startDate");
    const endDate = c.req.query("endDate");
    
    if (!startDate || !endDate) {
      return c.json({ error: "startDate y endDate son requeridos" }, 400);
    }
    
    // Get liquidaciones for regular users
    const { results: liquidaciones } = await db.prepare(
      `SELECT l.*, u.name, u.salario_mensual, u.auxilio_transporte, u.bonificacion
       FROM liquidaciones l
       JOIN users u ON l.user_id = u.id
       WHERE l.periodo_inicio = ? AND l.periodo_fin = ? AND u.is_active = 1
       AND u.mostrar_en_nomina = 1`
    ).bind(startDate, endDate).all();
    
    const result = liquidaciones.map((liq: any) => {
      // Use stored values directly from liquidaciones - no recalculation
      return {
        userId: liq.user_id,
        userName: liq.name,
        salarioMensual: liq.salario_mensual || 0,
        horasNormales: Math.round((liq.horas_trabajadas || 0) * 100) / 100,
        extraDayHours: Math.round((liq.horas_extra_diurnas || 0) * 100) / 100,
        extraNightHours: Math.round((liq.horas_extra_nocturnas || 0) * 100) / 100,
        valorExtraDiurnas: liq.valor_extra_diurnas || 0,
        valorExtraNocturnas: liq.valor_extra_nocturnas || 0,
        valorDominicales: liq.valor_dominicales || 0,
        totalExtras: liq.total_extras || 0,
        auxilioTransporte: liq.auxilio_transporte || 0,
        bonificacion: liq.bonificacion || 0
      };
    });
    
    // Check for Operarios CTP liquidaciones
    const { results: ctpLiquidaciones } = await db.prepare(
      `SELECT l.*, o.nombre FROM liquidaciones l
       JOIN operarios_ctp o ON l.user_id = o.user_id
       WHERE l.periodo_inicio = ? AND l.periodo_fin = ? AND o.is_active = 1`
    ).bind(startDate, endDate).all();
    
    for (const ctpLiq of ctpLiquidaciones as any[]) {
      result.push({
        userId: ctpLiq.user_id,
        userName: ctpLiq.nombre,
        salarioMensual: 0,
        horasNormales: Math.round((ctpLiq.horas_trabajadas || 0) * 100) / 100,
        extraDayHours: Math.round((ctpLiq.horas_extra_diurnas || 0) * 100) / 100,
        extraNightHours: Math.round((ctpLiq.horas_extra_nocturnas || 0) * 100) / 100,
        valorExtraDiurnas: ctpLiq.valor_extra_diurnas || 0,
        valorExtraNocturnas: ctpLiq.valor_extra_nocturnas || 0,
        valorDominicales: ctpLiq.valor_dominicales || 0,
        totalExtras: ctpLiq.total_extras || 0,
        auxilioTransporte: 0,
        bonificacion: 0
      });
    }
    
    return c.json(result);
  } catch (error) {
    console.error("Error fetching nomina extras:", error);
    return c.json({ error: "Error al obtener datos de nómina" }, 500);
  }
});

// API for Nomina PDF - get detailed time entries for a user
app.get("/api/nomina/pdf-data/:userId", async (c) => {
  try {
    const db = c.env.DB;
    const userId = parseInt(c.req.param("userId"));
    const startDate = c.req.query("startDate");
    const endDate = c.req.query("endDate");
    
    if (!startDate || !endDate) {
      return c.json({ error: "startDate y endDate son requeridos" }, 400);
    }
    
    // Get user info - special handling for Operarios CTP (negative IDs)
    let user: any;
    
    if (userId < 0) {
      user = await db.prepare(
        "SELECT user_id as id, nombre as name, user_id as cedula FROM operarios_ctp WHERE user_id = ?"
      ).bind(userId).first() as any;
      
      if (!user) {
        return c.json({ error: "Operario CTP no encontrado" }, 404);
      }
      
      // CTP operators have no salary fields
      user.salario_mensual = 0;
      user.auxilio_transporte = 0;
      user.bonificacion = 0;
      user.banco = null;
      user.tipo_cuenta = null;
      user.numero_cuenta = null;
    } else {
      user = await db.prepare(
        "SELECT id, name, cedula, salario_mensual, auxilio_transporte, bonificacion, banco, tipo_cuenta, numero_cuenta FROM users WHERE id = ?"
      ).bind(userId).first() as any;
      
      if (!user) {
        return c.json({ error: "Usuario no encontrado" }, 404);
      }
    }
    
    // Get company settings
    const settings = await db.prepare(
      "SELECT company_name, logo_url, scheduled_hours_lunes, scheduled_hours_martes, scheduled_hours_miercoles, scheduled_hours_jueves, scheduled_hours_viernes, scheduled_hours_sabado, scheduled_hours_domingo, default_extra_day_rate, default_extra_night_rate, salud_porcentaje, pension_porcentaje FROM company_settings WHERE id = 1"
    ).first() as any || {
      company_name: 'PUNTOGRAF',
      logo_url: null,
      scheduled_hours_lunes: 8,
      scheduled_hours_martes: 8,
      scheduled_hours_miercoles: 8,
      scheduled_hours_jueves: 8,
      scheduled_hours_viernes: 8,
      scheduled_hours_sabado: 4,
      scheduled_hours_domingo: 0,
      default_extra_day_rate: 9948,
      default_extra_night_rate: 13928
    };
    
    const scheduledHoursByDay: Record<number, number> = {
      0: settings.scheduled_hours_domingo || 0,
      1: settings.scheduled_hours_lunes || 8,
      2: settings.scheduled_hours_martes || 8,
      3: settings.scheduled_hours_miercoles || 8,
      4: settings.scheduled_hours_jueves || 8,
      5: settings.scheduled_hours_viernes || 8,
      6: settings.scheduled_hours_sabado || 4
    };
    
    // Get user's hourly rates AND scheduled hours
    const userRates = await db.prepare(
      "SELECT extra_day_rate, extra_night_rate, scheduled_hours_lunes, scheduled_hours_martes, scheduled_hours_miercoles, scheduled_hours_jueves, scheduled_hours_viernes, scheduled_hours_sabado, scheduled_hours_domingo FROM user_hourly_rates WHERE user_id = ?"
    ).bind(userId).first() as any;
    
    const extraDayRate = userRates?.extra_day_rate || settings.default_extra_day_rate || 9948;
    const extraNightRate = userRates?.extra_night_rate || settings.default_extra_night_rate || 13928;
    
    // Build per-user scheduled hours map, falling back to global if not set
    const userScheduledHoursByDay: Record<number, number> = {
      0: userRates?.scheduled_hours_domingo ?? scheduledHoursByDay[0],
      1: userRates?.scheduled_hours_lunes ?? scheduledHoursByDay[1],
      2: userRates?.scheduled_hours_martes ?? scheduledHoursByDay[2],
      3: userRates?.scheduled_hours_miercoles ?? scheduledHoursByDay[3],
      4: userRates?.scheduled_hours_jueves ?? scheduledHoursByDay[4],
      5: userRates?.scheduled_hours_viernes ?? scheduledHoursByDay[5],
      6: userRates?.scheduled_hours_sabado ?? scheduledHoursByDay[6]
    };
    
    // Get detailed time entries with stored extra hours values
    const { results: entries } = await db.prepare(
      "SELECT id, entry_date, clock_in_at, clock_out_at, total_hours, day_hours, night_hours, extra_day_hours, extra_night_hours, extra_day_value, extra_night_value, dominical_value, observations FROM time_entries WHERE user_id = ? AND entry_date >= ? AND entry_date <= ? ORDER BY entry_date ASC"
    ).bind(userId, startDate, endDate).all();
    
    // Get breaks for all entries
    const entryIds = (entries as any[]).map(e => e.id);
    const allBreaks: any[] = [];
    if (entryIds.length > 0) {
      const batchSize = 100;
      for (let i = 0; i < entryIds.length; i += batchSize) {
        const batch = entryIds.slice(i, i + batchSize);
        const placeholders = batch.map(() => '?').join(',');
        const { results: batchBreaks } = await db.prepare(
          `SELECT * FROM time_breaks WHERE time_entry_id IN (${placeholders}) ORDER BY time_entry_id, break_start_at`
        ).bind(...batch).all();
        allBreaks.push(...batchBreaks);
      }
    }
    
    // Group breaks by entry_id
    const breaksByEntryId = new Map<number, any[]>();
    allBreaks.forEach((breakItem: any) => {
      const entryId = breakItem.time_entry_id as number;
      if (!breaksByEntryId.has(entryId)) {
        breaksByEntryId.set(entryId, []);
      }
      breaksByEntryId.get(entryId)!.push(breakItem);
    });
    
    // Get saved liquidacion data instead of recalculating
    const liquidacion = await db.prepare(
      "SELECT * FROM liquidaciones WHERE user_id = ? AND periodo_inicio = ? AND periodo_fin = ?"
    ).bind(userId, startDate, endDate).first() as any;
    
    // Use saved liquidacion values if they exist
    let totalExtraDayHours = 0;
    let totalExtraNightHours = 0;
    let valorExtraDiurnas = 0;
    let valorExtraNocturnas = 0;
    let totalExtras = 0;
    
    if (liquidacion) {
      // Use saved values from liquidacion (what the user sees in Nomina table)
      totalExtraDayHours = liquidacion.horas_extra_diurnas || 0;
      totalExtraNightHours = liquidacion.horas_extra_nocturnas || 0;
      valorExtraDiurnas = Math.round(liquidacion.valor_extra_diurnas || 0);
      valorExtraNocturnas = Math.round(liquidacion.valor_extra_nocturnas || 0);
      totalExtras = Math.round(liquidacion.total_extras || 0);
    }
    
    // Process entries for PDF display - use saved extra hours from time_entries
    const processedEntries: any[] = [];
    let totalWorkedHours = 0;
    let totalDayHours = 0;
    let totalNightHours = 0;
    
    // Check for holidays in the period
    const { results: holidays } = await db.prepare(
      "SELECT holiday_date FROM holidays WHERE holiday_date >= ? AND holiday_date <= ?"
    ).bind(startDate, endDate).all();
    const holidayDates = new Set((holidays as any[]).map(h => h.holiday_date));
    
    for (const entry of entries as any[]) {
      const entryDate = new Date(entry.entry_date + 'T12:00:00');
      const dayOfWeek = entryDate.getDay();
      const scheduledHours = userScheduledHoursByDay[dayOfWeek] || 0;
      const isDominical = dayOfWeek === 0;
      const isHoliday = holidayDates.has(entry.entry_date);
      
      const dayHours = entry.day_hours || 0;
      const nightHours = entry.night_hours || 0;
      const totalHours = entry.total_hours || (dayHours + nightHours);
      
      totalWorkedHours += totalHours;
      totalDayHours += dayHours;
      totalNightHours += nightHours;
      
      // Use the saved extra hours from time_entries (already calculated when jornada was closed)
      const extraDayH = entry.extra_day_hours || 0;
      const extraNightH = entry.extra_night_hours || 0;
      
      // Get breaks for this entry
      const entryBreaks = breaksByEntryId.get(entry.id) || [];
      
      processedEntries.push({
        date: entry.entry_date,
        clockIn: entry.clock_in_at,
        clockOut: entry.clock_out_at,
        totalHours: Math.round(totalHours * 100) / 100,
        dayHours: Math.round(dayHours * 100) / 100,
        nightHours: Math.round(nightHours * 100) / 100,
        extraDayHours: Math.round(extraDayH * 100) / 100,
        extraNightHours: Math.round(extraNightH * 100) / 100,
        scheduledHours,
        observations: entry.observations || '',
        isDominical,
        isHoliday,
        breaks: entryBreaks.map((b: any) => ({
          start: b.break_start_at,
          end: b.break_end_at,
          duration: b.break_duration_minutes
        }))
      });
    }
    
    const salarioMensual = user.salario_mensual || 1750905;
    const auxilioTransporte = user.auxilio_transporte || 249095;
    const bonificacion = user.bonificacion || 0;
    const saludPct = (settings.salud_porcentaje ?? 4) / 100;
    const pensionPct = (settings.pension_porcentaje ?? 4) / 100;
    const descuentoSalud = salarioMensual * saludPct;
    const descuentoPension = salarioMensual * pensionPct;
    const totalDescuentos = descuentoSalud + descuentoPension;
    
    // Use the saved liquidacion values - DO NOT RECALCULATE
    // (valorExtraDiurnas, valorExtraNocturnas, dominicalValue, totalExtras already set from liquidacion above)
    // Auxilio transporte se paga completo en cada quincena (se divide entre 2 como el salario)
    const auxilioQuincenal = auxilioTransporte / 2;
    
    // Prima de Servicios: se paga en primera quincena de junio y diciembre
    // La prima es medio salario mensual
    const startDateObj = new Date(startDate + 'T00:00:00');
    const startMonth = startDateObj.getMonth(); // 0=Jan, 5=Jun, 11=Dec
    const startDay = startDateObj.getDate();
    // Primera quincena: días 1-15 de junio (mes 5) o diciembre (mes 11)
    const esPrimaQuincena = (startMonth === 5 || startMonth === 11) && startDay <= 15;
    const primaServicios = esPrimaQuincena ? salarioMensual / 2 : 0;
    
    // Bonificación se aplica completa cada quincena
    const netoQuincenal = ((salarioMensual - totalDescuentos) / 2) + auxilioQuincenal + bonificacion + totalExtras + primaServicios;
    
    return c.json({
      user: {
        id: user.id,
        name: user.name,
        cedula: user.cedula,
        salarioMensual,
        auxilioTransporte,
        bonificacion,
        banco: user.banco,
        tipoCuenta: user.tipo_cuenta,
        numeroCuenta: user.numero_cuenta
      },
      company: {
        name: settings.company_name,
        logoUrl: settings.logo_url
      },
      rates: {
        extraDayRate,
        extraNightRate
      },
      entries: processedEntries,
      totals: {
        workedHours: Math.round(totalWorkedHours * 100) / 100,
        dayHours: Math.round(totalDayHours * 100) / 100,
        nightHours: Math.round(totalNightHours * 100) / 100,
        extraDayHours: Math.round(totalExtraDayHours * 100) / 100,
        extraNightHours: Math.round(totalExtraNightHours * 100) / 100,
        valorExtraDiurnas,
        valorExtraNocturnas,
        totalExtras
      },
      payroll: {
        salarioMensual,
        auxilioTransporte,
        bonificacion,
        auxilioQuincenal,
        descuentoSalud,
        descuentoPension,
        saludPorcentaje: settings.salud_porcentaje ?? 4,
        pensionPorcentaje: settings.pension_porcentaje ?? 4,
        totalDescuentos,
        salarioQuincenal: (salarioMensual - totalDescuentos) / 2,
        totalExtras,
        primaServicios,
        netoQuincenal
      }
    });
  } catch (error) {
    console.error("Error fetching nomina PDF data:", error);
    return c.json({ error: "Error al obtener datos de nómina" }, 500);
  }
});

export default app;
