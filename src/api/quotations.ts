import { Hono } from 'hono';
import { z } from 'zod';

const app = new Hono<{ Bindings: Env }>();

const QuotationItemSchema = z.object({
  item_number: z.number(),
  quantity: z.number(),
  description: z.string(),
  unit_price: z.number(),
  total_price: z.number()
});

const CreateQuotationSchema = z.object({
  quotation_number: z.string(),
  job_name: z.string().nullable().optional(),
  client_id: z.number(),
  client_name: z.string(),
  client_nit: z.string().nullable().optional(),
  client_phone: z.string().nullable().optional(),
  client_address: z.string().nullable().optional(),
  client_city: z.string().nullable().optional(),
  vendor_name: z.string().nullable().optional(),
  subtotal: z.number(),
  iva_percentage: z.number(),
  iva_amount: z.number(),
  total: z.number(),
  observations: z.string().nullable().optional(),
  quotation_date: z.string(),
  valid_until: z.string().nullable().optional(),
  status: z.enum(['guardada', 'pdf']).optional(),
  items: z.array(QuotationItemSchema)
});

// Get all quotations
app.get('/', async (c) => {
  try {
    const result = await c.env.DB.prepare(`
      SELECT * FROM quotations 
      ORDER BY created_at DESC
    `).all();

    return c.json(result.results || []);
  } catch (error) {
    console.error('Error fetching quotations:', error);
    return c.json({ error: 'Failed to fetch quotations' }, 500);
  }
});

// Get all quotation items (for backup)
app.get('/items-all', async (c) => {
  try {
    const result = await c.env.DB.prepare(`
      SELECT * FROM quotation_items 
      ORDER BY quotation_id, item_number
    `).all();

    return c.json(result.results || []);
  } catch (error) {
    console.error('Error fetching quotation items:', error);
    return c.json({ error: 'Failed to fetch quotation items' }, 500);
  }
});

// Get quotation by ID with items
app.get('/:id', async (c) => {
  const id = parseInt(c.req.param('id'));

  try {
    const quotation = await c.env.DB.prepare(`
      SELECT * FROM quotations WHERE id = ?
    `).bind(id).first();

    if (!quotation) {
      return c.json({ error: 'Quotation not found' }, 404);
    }

    const items = await c.env.DB.prepare(`
      SELECT * FROM quotation_items 
      WHERE quotation_id = ?
      ORDER BY item_number
    `).bind(id).all();

    return c.json({
      ...quotation,
      items: items.results || []
    });
  } catch (error) {
    console.error('Error fetching quotation:', error);
    return c.json({ error: 'Failed to fetch quotation' }, 500);
  }
});

// Create new quotation
app.post('/', async (c) => {
  try {
    const body = await c.req.json();
    console.log('Received quotation data:', body);
    const data = CreateQuotationSchema.parse(body);
    console.log('Validated quotation data:', data);

    // Get current next_quotation_number
    const settings = await c.env.DB.prepare(`
      SELECT next_quotation_number FROM company_settings WHERE id = 1
    `).first() as any;

    let nextNumber = settings?.next_quotation_number || 1000;
    
    // If next_quotation_number is null or undefined, initialize it
    if (!nextNumber) {
      nextNumber = 1000;
      await c.env.DB.prepare(`
        UPDATE company_settings 
        SET next_quotation_number = ?
        WHERE id = 1
      `).bind(nextNumber).run();
    }

    console.log('Creating quotation with number:', data.quotation_number);

    // Check if quotation already exists with this number
    const existingQuotation = await c.env.DB.prepare(`
      SELECT id FROM quotations WHERE quotation_number = ?
    `).bind(data.quotation_number).first() as any;

    let quotationId: number;

    if (existingQuotation) {
      // Quotation already exists, update it instead
      console.log('Quotation already exists with ID:', existingQuotation.id, '- updating instead');
      quotationId = existingQuotation.id;
      
      await c.env.DB.prepare(`
        UPDATE quotations SET
          job_name = ?,
          client_id = ?,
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
          quotation_date = ?,
          valid_until = ?,
          status = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(
        data.job_name || null,
        data.client_id,
        data.client_name,
        data.client_nit || null,
        data.client_phone || null,
        data.client_address || null,
        data.client_city || null,
        data.vendor_name || null,
        data.subtotal,
        data.iva_percentage,
        data.iva_amount,
        data.total,
        data.observations || null,
        data.quotation_date,
        data.valid_until || null,
        data.status || 'guardada',
        quotationId
      ).run();

      // Delete existing items
      await c.env.DB.prepare(`
        DELETE FROM quotation_items WHERE quotation_id = ?
      `).bind(quotationId).run();
    } else {
      // Insert new quotation
      const quotationResult = await c.env.DB.prepare(`
        INSERT INTO quotations (
          quotation_number, job_name, client_id, client_name, client_nit, client_phone,
          client_address, client_city, user_id, vendor_name, subtotal,
          iva_percentage, iva_amount, total, observations, quotation_date,
          valid_until, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        data.quotation_number,
        data.job_name || null,
        data.client_id,
        data.client_name,
        data.client_nit || null,
        data.client_phone || null,
        data.client_address || null,
        data.client_city || null,
        null,
        data.vendor_name || null,
        data.subtotal,
        data.iva_percentage,
        data.iva_amount,
        data.total,
        data.observations || null,
        data.quotation_date,
        data.valid_until || null,
        data.status || 'guardada'
      ).run();

      if (!quotationResult.success) {
        console.error('Failed to insert quotation');
        return c.json({ error: 'Failed to insert quotation' }, 500);
      }

      quotationId = quotationResult.meta.last_row_id;
      console.log('Created quotation with ID:', quotationId);

      // Increment next_quotation_number only for new quotations
      await c.env.DB.prepare(`
        UPDATE company_settings 
        SET next_quotation_number = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = 1
      `).bind(nextNumber + 1).run();
    }

    // Insert quotation items
    for (const item of data.items) {
      console.log('Inserting item:', item);
      const itemResult = await c.env.DB.prepare(`
        INSERT INTO quotation_items (
          quotation_id, item_number, quantity, description, unit_price, total_price
        ) VALUES (?, ?, ?, ?, ?, ?)
      `).bind(
        quotationId,
        item.item_number,
        item.quantity,
        item.description,
        item.unit_price,
        item.total_price
      ).run();
      
      if (!itemResult.success) {
        console.error('Failed to insert item:', item);
      }
    }

    console.log('Quotation saved successfully');

    return c.json({
      id: quotationId,
      quotation_number: data.quotation_number,
      message: 'Quotation created successfully'
    }, 201);
  } catch (error) {
    console.error('Error creating quotation - full error:', error);
    if (error instanceof z.ZodError) {
      console.error('Validation errors:', error.errors);
      return c.json({ error: 'Datos inválidos', details: error.errors }, 400);
    }
    const errorMessage = error instanceof Error ? error.message : String(error);
    return c.json({ error: 'Error al crear cotización', details: errorMessage }, 500);
  }
});

// Update quotation (full update for editing)
app.put('/:id', async (c) => {
  const id = parseInt(c.req.param('id'));
  
  try {
    const body = await c.req.json();
    const data = CreateQuotationSchema.parse(body);

    // Verificar que la cotización existe
    const existing = await c.env.DB.prepare(`
      SELECT id FROM quotations WHERE id = ?
    `).bind(id).first();

    if (!existing) {
      return c.json({ error: 'Cotización no encontrada' }, 404);
    }

    // Actualizar la cotización (SIN cambiar el quotation_number)
    await c.env.DB.prepare(`
      UPDATE quotations SET
        job_name = ?,
        client_id = ?,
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
        quotation_date = ?,
        valid_until = ?,
        status = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(
      data.job_name || null,
      data.client_id,
      data.client_name,
      data.client_nit || null,
      data.client_phone || null,
      data.client_address || null,
      data.client_city || null,
      data.vendor_name || null,
      data.subtotal,
      data.iva_percentage,
      data.iva_amount,
      data.total,
      data.observations || null,
      data.quotation_date,
      data.valid_until || null,
      data.status || 'guardada',
      id
    ).run();

    // Eliminar items anteriores
    await c.env.DB.prepare(`
      DELETE FROM quotation_items WHERE quotation_id = ?
    `).bind(id).run();

    // Insertar nuevos items
    for (const item of data.items) {
      await c.env.DB.prepare(`
        INSERT INTO quotation_items (
          quotation_id, item_number, quantity, description, unit_price, total_price
        ) VALUES (?, ?, ?, ?, ?, ?)
      `).bind(
        id,
        item.item_number,
        item.quantity,
        item.description,
        item.unit_price,
        item.total_price
      ).run();
    }

    return c.json({
      id,
      quotation_number: data.quotation_number,
      message: 'Cotización actualizada exitosamente'
    });
  } catch (error) {
    console.error('Error updating quotation:', error);
    if (error instanceof z.ZodError) {
      return c.json({ error: 'Datos inválidos', details: error.errors }, 400);
    }
    const errorMessage = error instanceof Error ? error.message : String(error);
    return c.json({ error: 'Error al actualizar cotización', details: errorMessage }, 500);
  }
});

// Update quotation status
app.patch('/:id/status', async (c) => {
  const id = parseInt(c.req.param('id'));
  const { status } = await c.req.json();

  if (!['pending', 'approved', 'rejected', 'guardada', 'pdf'].includes(status)) {
    return c.json({ error: 'Invalid status' }, 400);
  }

  try {
    await c.env.DB.prepare(`
      UPDATE quotations 
      SET status = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(status, id).run();

    return c.json({ message: 'Status updated successfully' });
  } catch (error) {
    console.error('Error updating quotation status:', error);
    return c.json({ error: 'Failed to update status' }, 500);
  }
});

// Delete quotation
app.delete('/:id', async (c) => {
  const id = parseInt(c.req.param('id'));

  try {
    // Delete items first
    await c.env.DB.prepare(`
      DELETE FROM quotation_items WHERE quotation_id = ?
    `).bind(id).run();

    // Delete quotation
    await c.env.DB.prepare(`
      DELETE FROM quotations WHERE id = ?
    `).bind(id).run();

    return c.json({ message: 'Quotation deleted successfully' });
  } catch (error) {
    console.error('Error deleting quotation:', error);
    return c.json({ error: 'Failed to delete quotation' }, 500);
  }
});

export default app;
