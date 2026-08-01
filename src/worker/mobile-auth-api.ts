import { Hono } from 'hono';

type Bindings = {
  DB: D1Database;
};

const mobileAuthApi = new Hono<{ Bindings: Bindings }>();

// Login for mobile users
mobileAuthApi.post('/login', async (c) => {
  const { username, password } = await c.req.json();
  
  const user = await c.env.DB.prepare(
    'SELECT * FROM mobile_users WHERE username = ? AND password = ? AND is_active = 1'
  ).bind(username, password).first();
  
  if (!user) {
    return c.json({ error: 'Credenciales incorrectas' }, 401);
  }
  
  return c.json({ 
    success: true, 
    user: {
      id: user.id,
      username: user.username,
      module_access: user.module_access
    }
  });
});

// Get all mobile users (for admin)
mobileAuthApi.get('/users', async (c) => {
  const result = await c.env.DB.prepare(
    'SELECT id, username, module_access, is_active, created_at FROM mobile_users ORDER BY created_at DESC'
  ).all();
  
  return c.json(result.results || []);
});

// Update mobile user credentials
mobileAuthApi.put('/users/:id', async (c) => {
  const id = c.req.param('id');
  const { username, password, is_active } = await c.req.json();
  
  const updates: string[] = [];
  const values: (string | number | boolean)[] = [];
  
  if (username !== undefined) {
    updates.push('username = ?');
    values.push(username);
  }
  if (password !== undefined && password !== '') {
    updates.push('password = ?');
    values.push(password);
  }
  if (is_active !== undefined) {
    updates.push('is_active = ?');
    values.push(is_active ? 1 : 0);
  }
  
  if (updates.length === 0) {
    return c.json({ error: 'No hay cambios' }, 400);
  }
  
  updates.push('updated_at = CURRENT_TIMESTAMP');
  values.push(id);
  
  await c.env.DB.prepare(
    `UPDATE mobile_users SET ${updates.join(', ')} WHERE id = ?`
  ).bind(...values).run();
  
  return c.json({ success: true });
});

// Create new mobile user
mobileAuthApi.post('/users', async (c) => {
  const { username, password, module_access } = await c.req.json();
  
  try {
    await c.env.DB.prepare(
      'INSERT INTO mobile_users (username, password, module_access) VALUES (?, ?, ?)'
    ).bind(username, password, module_access || 'cuentas_personales').run();
    
    return c.json({ success: true });
  } catch (error) {
    return c.json({ error: 'El usuario ya existe' }, 400);
  }
});

// Delete mobile user
mobileAuthApi.delete('/users/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare('DELETE FROM mobile_users WHERE id = ?').bind(id).run();
  return c.json({ success: true });
});

export default mobileAuthApi;
