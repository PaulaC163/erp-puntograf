// API endpoint to toggle order cancelled status
export async function handleToggleOrderCancelled(
  request: Request,
  env: any,
  orderId: string
): Promise<Response> {
  try {
    const body = await request.json() as { is_cancelled: boolean };
    const { is_cancelled } = body;
    
    const stmt = env.DB.prepare(
      `UPDATE orders 
       SET is_cancelled = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE id = ?`
    );
    
    const result = await stmt.bind(is_cancelled ? 1 : 0, orderId).run();
    
    if (result.success) {
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: is_cancelled ? 'Orden marcada como cancelada' : 'Orden reactivada' 
        }),
        { 
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    } else {
      return new Response(
        JSON.stringify({ error: 'Error al actualizar la orden' }),
        { 
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }
  } catch (error) {
    console.error('Error toggling order cancelled:', error);
    return new Response(
      JSON.stringify({ error: 'Error interno del servidor' }),
      { 
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
}

// API endpoint to update order client name
export async function handleUpdateOrderClient(
  request: Request,
  env: any,
  orderId: string
): Promise<Response> {
  try {
    const body = await request.json() as { client_name: string };
    const { client_name } = body;
    
    if (!client_name || client_name.trim() === '') {
      return new Response(
        JSON.stringify({ error: 'El nombre del cliente es requerido' }),
        { 
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }
    
    const stmt = env.DB.prepare(
      `UPDATE orders 
       SET client_name = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE id = ?`
    );
    
    const result = await stmt.bind(client_name.trim(), orderId).run();
    
    if (result.success) {
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'Cliente actualizado correctamente'
        }),
        { 
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    } else {
      return new Response(
        JSON.stringify({ error: 'Error al actualizar el cliente' }),
        { 
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }
  } catch (error) {
    console.error('Error updating order client:', error);
    return new Response(
      JSON.stringify({ error: 'Error interno del servidor' }),
      { 
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
}
