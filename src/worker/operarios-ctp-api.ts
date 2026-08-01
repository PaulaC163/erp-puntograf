import { Hono } from 'hono';
import type { Env } from './env';

const app = new Hono<{ Bindings: Env }>();

// Get all CTP operators
app.get("/", async (c) => {
  const db = c.env.DB;
  try {
    const { results } = await db.prepare(
      "SELECT user_id, username, nombre, is_active FROM operarios_ctp ORDER BY user_id DESC"
    ).all();
    return c.json(results);
  } catch (error) {
    console.error("Error fetching CTP operators:", error);
    return c.json({ error: "Error al cargar operarios CTP" }, 500);
  }
});

// Create new CTP operator
app.post("/", async (c) => {
  const db = c.env.DB;
  try {
    const { username, pin, nombre } = await c.req.json();
    
    if (!username || !pin || !nombre) {
      return c.json({ error: "Todos los campos son requeridos" }, 400);
    }
    
    if (pin.length !== 4) {
      return c.json({ error: "El PIN debe tener 4 dígitos" }, 400);
    }
    
    // Check if username already exists
    const existing = await db.prepare(
      "SELECT user_id FROM operarios_ctp WHERE username = ?"
    ).bind(username).first();
    
    if (existing) {
      return c.json({ error: "Este usuario ya existe" }, 400);
    }
    
    // Get the lowest negative user_id available
    const lowestId = await db.prepare(
      "SELECT MIN(user_id) as min_id FROM operarios_ctp"
    ).first() as any;
    
    const newUserId = (lowestId?.min_id || 0) - 1;
    
    await db.prepare(
      "INSERT INTO operarios_ctp (user_id, username, pin, nombre, is_active) VALUES (?, ?, ?, ?, 1)"
    ).bind(newUserId, username, pin, nombre).run();
    
    return c.json({ success: true, user_id: newUserId });
  } catch (error) {
    console.error("Error creating CTP operator:", error);
    return c.json({ error: "Error al crear operario CTP" }, 500);
  }
});

// Update CTP operator
app.put("/:userId", async (c) => {
  const db = c.env.DB;
  const userId = parseInt(c.req.param("userId"));
  
  try {
    const { username, pin, nombre } = await c.req.json();
    
    if (!username || !nombre) {
      return c.json({ error: "Usuario y nombre son requeridos" }, 400);
    }
    
    // Check if username exists for a different user
    const existing = await db.prepare(
      "SELECT user_id FROM operarios_ctp WHERE username = ? AND user_id != ?"
    ).bind(username, userId).first();
    
    if (existing) {
      return c.json({ error: "Este usuario ya existe" }, 400);
    }
    
    if (pin) {
      if (pin.length !== 4) {
        return c.json({ error: "El PIN debe tener 4 dígitos" }, 400);
      }
      await db.prepare(
        "UPDATE operarios_ctp SET username = ?, pin = ?, nombre = ? WHERE user_id = ?"
      ).bind(username, pin, nombre, userId).run();
    } else {
      await db.prepare(
        "UPDATE operarios_ctp SET username = ?, nombre = ? WHERE user_id = ?"
      ).bind(username, nombre, userId).run();
    }
    
    return c.json({ success: true });
  } catch (error) {
    console.error("Error updating CTP operator:", error);
    return c.json({ error: "Error al actualizar operario CTP" }, 500);
  }
});

// Toggle active status
app.patch("/:userId/toggle", async (c) => {
  const db = c.env.DB;
  const userId = parseInt(c.req.param("userId"));
  
  try {
    await db.prepare(
      "UPDATE operarios_ctp SET is_active = CASE WHEN is_active = 1 THEN 0 ELSE 1 END WHERE user_id = ?"
    ).bind(userId).run();
    
    return c.json({ success: true });
  } catch (error) {
    console.error("Error toggling CTP operator:", error);
    return c.json({ error: "Error al cambiar estado" }, 500);
  }
});

// Delete CTP operator
app.delete("/:userId", async (c) => {
  const db = c.env.DB;
  const userId = parseInt(c.req.param("userId"));
  
  try {
    // Check if operator has any time entries
    const hasEntries = await db.prepare(
      "SELECT COUNT(*) as count FROM time_entries WHERE user_id = ?"
    ).bind(userId).first() as any;
    
    if (hasEntries && hasEntries.count > 0) {
      return c.json({ error: "No se puede eliminar: el operario tiene registros de jornada" }, 400);
    }
    
    await db.prepare(
      "DELETE FROM operarios_ctp WHERE user_id = ?"
    ).bind(userId).run();
    
    return c.json({ success: true });
  } catch (error) {
    console.error("Error deleting CTP operator:", error);
    return c.json({ error: "Error al eliminar operario CTP" }, 500);
  }
});

export default app;
