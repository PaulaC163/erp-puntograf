import { Hono } from "hono";

const app = new Hono<{ Bindings: Env }>();

// GET all cuentas personales with filters and pagination
app.get("/", async (c) => {
  const db = c.env.DB;
  
  // Pagination parameters
  const page = parseInt(c.req.query("page") || "1");
  const limit = parseInt(c.req.query("limit") || "25");
  const offset = (page - 1) * limit;
  
  // Filter parameters
  const categoriaFilter = c.req.query("categoria"); // Tarjeta | Arriendo | Crédito | Servicios | Otros
  const estadoFilter = c.req.query("estado"); // Pagado | Pendiente | Por Vencer
  const tipoFilter = c.req.query("tipo"); // Repetitivo | Un solo pago | A cuotas
  
  // Build WHERE clause dynamically
  const whereClauses: string[] = [];
  const params: any[] = [];
  
  if (categoriaFilter) {
    whereClauses.push("categoria = ?");
    params.push(categoriaFilter);
  }
  
  if (estadoFilter) {
    whereClauses.push("estado = ?");
    params.push(estadoFilter);
  }
  
  if (tipoFilter) {
    whereClauses.push("tipo_pago = ?");
    params.push(tipoFilter);
  }
  
  const whereClause = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
  
  // Count total
  const countQuery = `SELECT COUNT(*) as total FROM cuentas_personales ${whereClause}`;
  const countResult = await db.prepare(countQuery).bind(...params).first();
  const total = (countResult?.total as number) || 0;
  
  // Get paginated records
  const query = `
    SELECT * FROM cuentas_personales
    ${whereClause}
    ORDER BY fecha_vencimiento DESC, created_at DESC
    LIMIT ? OFFSET ?
  `;
  
  const { results } = await db.prepare(query).bind(...params, limit, offset).all();
  
  return c.json(results, 200, {
    'X-Total-Count': total.toString(),
    'X-Page': page.toString(),
    'X-Limit': limit.toString(),
    'X-Total-Pages': Math.ceil(total / limit).toString()
  });
});

// GET single cuenta personal
app.get("/:id", async (c) => {
  const db = c.env.DB;
  const id = c.req.param("id");
  
  const cuenta = await db.prepare(
    "SELECT * FROM cuentas_personales WHERE id = ?"
  ).bind(id).first();
  
  if (!cuenta) {
    return c.json({ error: "Cuenta no encontrada" }, 404);
  }
  
  return c.json(cuenta);
});

// CREATE new cuenta personal
app.post("/", async (c) => {
  const db = c.env.DB;
  const {
    categoria,
    nombre,
    valor_total,
    tipo_pago,
    numero_cuotas,
    estado,
    fecha_vencimiento,
    fecha_pago,
    es_recurrente,
    dia_pago_recurrente,
    frecuencia_dias,
    observaciones
  } = await c.req.json();
  
  if (!categoria || !nombre || !valor_total || !tipo_pago || !estado) {
    return c.json({ error: "Datos incompletos" }, 400);
  }
  
  // Calculate values for installments
  let cuota_actual = null;
  let valor_cuota = null;
  if (tipo_pago === 'A cuotas' && numero_cuotas) {
    cuota_actual = 1;
    valor_cuota = valor_total / numero_cuotas;
  }
  
  // Calculate next date for recurring payments
  let proxima_fecha = null;
  if (es_recurrente && frecuencia_dias && fecha_vencimiento) {
    const fecha = new Date(fecha_vencimiento);
    fecha.setDate(fecha.getDate() + frecuencia_dias);
    proxima_fecha = fecha.toISOString().split('T')[0];
  }
  
  const { success, meta } = await db.prepare(
    `INSERT INTO cuentas_personales (
      categoria, nombre, valor_total, tipo_pago, numero_cuotas,
      cuota_actual, valor_cuota, estado, fecha_vencimiento, fecha_pago,
      es_recurrente, dia_pago_recurrente, frecuencia_dias, proxima_fecha, observaciones
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    categoria,
    nombre.trim(),
    valor_total,
    tipo_pago,
    numero_cuotas || null,
    cuota_actual,
    valor_cuota,
    estado,
    fecha_vencimiento || null,
    fecha_pago || null,
    es_recurrente ? 1 : 0,
    dia_pago_recurrente || null,
    frecuencia_dias || null,
    proxima_fecha,
    observaciones?.trim() || null
  ).run();
  
  if (success) {
    const cuenta = await db.prepare(
      "SELECT * FROM cuentas_personales WHERE id = ?"
    ).bind(meta.last_row_id).first();
    return c.json(cuenta, 201);
  }
  
  return c.json({ error: "Error al crear cuenta personal" }, 500);
});

// UPDATE cuenta personal
app.put("/:id", async (c) => {
  const db = c.env.DB;
  const id = c.req.param("id");
  const {
    categoria,
    nombre,
    valor_total,
    tipo_pago,
    numero_cuotas,
    cuota_actual,
    estado,
    fecha_vencimiento,
    fecha_pago,
    es_recurrente,
    dia_pago_recurrente,
    frecuencia_dias,
    observaciones
  } = await c.req.json();
  
  // Calculate installment values
  let valor_cuota = null;
  if (tipo_pago === 'A cuotas' && numero_cuotas) {
    valor_cuota = valor_total / numero_cuotas;
  }
  
  // Calculate next date for recurring
  let proxima_fecha = null;
  if (es_recurrente && frecuencia_dias && fecha_vencimiento) {
    const fecha = new Date(fecha_vencimiento);
    fecha.setDate(fecha.getDate() + frecuencia_dias);
    proxima_fecha = fecha.toISOString().split('T')[0];
  }
  
  const { success } = await db.prepare(
    `UPDATE cuentas_personales SET
      categoria = ?, nombre = ?, valor_total = ?, tipo_pago = ?,
      numero_cuotas = ?, cuota_actual = ?, valor_cuota = ?, estado = ?,
      fecha_vencimiento = ?, fecha_pago = ?, es_recurrente = ?,
      dia_pago_recurrente = ?, frecuencia_dias = ?, proxima_fecha = ?, observaciones = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?`
  ).bind(
    categoria,
    nombre.trim(),
    valor_total,
    tipo_pago,
    numero_cuotas || null,
    cuota_actual || null,
    valor_cuota,
    estado,
    fecha_vencimiento || null,
    fecha_pago || null,
    es_recurrente ? 1 : 0,
    dia_pago_recurrente || null,
    frecuencia_dias || null,
    proxima_fecha,
    observaciones?.trim() || null,
    id
  ).run();
  
  if (success) {
    const cuenta = await db.prepare(
      "SELECT * FROM cuentas_personales WHERE id = ?"
    ).bind(id).first();
    return c.json(cuenta);
  }
  
  return c.json({ error: "Error al actualizar cuenta personal" }, 500);
});

// DELETE cuenta personal
app.delete("/:id", async (c) => {
  const db = c.env.DB;
  const id = c.req.param("id");
  
  const { success } = await db.prepare(
    "DELETE FROM cuentas_personales WHERE id = ?"
  ).bind(id).run();
  
  if (success) {
    return c.json({ message: "Cuenta eliminada exitosamente" });
  }
  
  return c.json({ error: "Error al eliminar cuenta" }, 500);
});

export default app;
