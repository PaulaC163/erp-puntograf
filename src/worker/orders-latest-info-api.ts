import { Context } from "hono";

/**
 * Optimized endpoint to fetch latest order information in a single request
 * Returns: latest generated order, latest in history, and next order after history
 */
export async function handleGetLatestOrderInfo(c: Context) {
  try {
    const db = c.env.DB;
    const clientName = c.req.query("client_name");
    
    if (!clientName) {
      return c.json({ error: "client_name is required" }, 400);
    }

    console.log('🔍 Fetching latest order info for:', clientName);

    // 1. Get latest generated order (highest order number from orders table)
    // Use SQL to get the highest order number directly
    // Extract number after the hyphen to handle any prefix (OP-, ORD-, etc.)
    const latestGeneratedQuery = `
      SELECT order_number, order_date 
      FROM orders 
      WHERE client_name = ?
      ORDER BY CAST(SUBSTR(order_number, INSTR(order_number, '-') + 1) AS INTEGER) DESC
      LIMIT 1
    `;
    const latestGeneratedResult = await db.prepare(latestGeneratedQuery).bind(clientName).first();
    const latestGenerated = latestGeneratedResult || null;

    // 2. Get all order IDs from historial for this client
    const historialQuery = `
      SELECT ordenes_ids 
      FROM estado_cuenta_historial 
      WHERE cliente_nombre = ?
    `;
    const { results: historialResults } = await db.prepare(historialQuery).bind(clientName).all();

    let latestInHistory = null;
    let nextOrderAfterHistory = null;

    if (historialResults && historialResults.length > 0) {
      // Instead of collecting IDs and using IN clause (which has parameter limits),
      // use a subquery that directly queries the orders that match any historial entry
      console.log(`📋 Found ${historialResults.length} historial entries`);

      // Build a query that finds the highest order from all historial entries
      // This avoids the SQLite parameter limit (999) by using a subquery
      const historialOrdersQuery = `
        WITH historial_orders AS (
          SELECT DISTINCT CAST(value AS INTEGER) as order_id
          FROM (
            SELECT ordenes_ids FROM estado_cuenta_historial WHERE cliente_nombre = ?
          ), json_each('["' || REPLACE(ordenes_ids, ',', '","') || '"]')
        )
        SELECT o.order_number, o.order_date
        FROM orders o
        INNER JOIN historial_orders h ON o.id = h.order_id
        ORDER BY CAST(SUBSTR(o.order_number, INSTR(o.order_number, '-') + 1) AS INTEGER) DESC
        LIMIT 1
      `;
      
      console.log(`🔍 Querying highest order from historial using subquery`);
      latestInHistory = await db.prepare(historialOrdersQuery).bind(clientName).first();

      // 3. If we found a latest in history, find the first order after it using SQL
      if (latestInHistory) {
        const historyNum = parseInt((latestInHistory.order_number as string).replace(/\D/g, ''));
        
        const nextOrderQuery = `
          SELECT order_number, order_date
          FROM orders
          WHERE client_name = ?
            AND CAST(SUBSTR(order_number, INSTR(order_number, '-') + 1) AS INTEGER) > ?
          ORDER BY CAST(SUBSTR(order_number, INSTR(order_number, '-') + 1) AS INTEGER) ASC
          LIMIT 1
        `;
        nextOrderAfterHistory = await db.prepare(nextOrderQuery).bind(clientName, historyNum).first() || null;
      }
    }

    return c.json({
      latestGenerated: latestGenerated || null,
      latestInHistory: latestInHistory || null,
      nextOrderAfterHistory: nextOrderAfterHistory || null
    });

  } catch (error) {
    console.error('❌ Error fetching latest order info:', error);
    return c.json({
      error: "Error al cargar información de órdenes",
      details: error instanceof Error ? error.message : String(error)
    }, 500);
  }
}
