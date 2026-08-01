import { Hono } from "hono";
import OpenAI from "openai";

const app = new Hono<{ Bindings: Env }>();

// Helper to execute SQL queries
async function executeQuery(db: D1Database, query: string): Promise<any> {
  try {
    const { results } = await db.prepare(query).all();
    return results;
  } catch (error) {
    console.error("Query error:", error);
    throw error;
  }
}

// Define available tools for the AI
const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "consultar_cuentas_por_pagar",
      description: "Consulta información sobre cuentas por pagar. Puede filtrar por estado (pendiente/pagada), proveedor, o rango de fechas.",
      parameters: {
        type: "object",
        properties: {
          estado: {
            type: "string",
            enum: ["pendiente", "pagada", "todas"],
            description: "Estado de las cuentas a consultar"
          },
          proveedor: {
            type: "string",
            description: "Nombre del proveedor (opcional)"
          },
          fecha_inicio: {
            type: "string",
            description: "Fecha de inicio en formato YYYY-MM-DD (opcional)"
          },
          fecha_fin: {
            type: "string",
            description: "Fecha de fin en formato YYYY-MM-DD (opcional)"
          }
        },
        required: ["estado"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "consultar_ordenes",
      description: "Consulta órdenes de pedido. Puede filtrar por cliente, fechas, o estado.",
      parameters: {
        type: "object",
        properties: {
          cliente: {
            type: "string",
            description: "Nombre del cliente (opcional)"
          },
          fecha_inicio: {
            type: "string",
            description: "Fecha de inicio en formato YYYY-MM-DD (opcional)"
          },
          fecha_fin: {
            type: "string",
            description: "Fecha de fin en formato YYYY-MM-DD (opcional)"
          },
          canceladas: {
            type: "boolean",
            description: "Incluir órdenes canceladas (default: false)"
          }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "consultar_estados_cuenta",
      description: "Consulta estados de cuenta generados. Puede filtrar por cliente o fechas.",
      parameters: {
        type: "object",
        properties: {
          cliente: {
            type: "string",
            description: "Nombre del cliente (opcional)"
          },
          fecha_inicio: {
            type: "string",
            description: "Fecha de inicio en formato YYYY-MM-DD (opcional)"
          },
          fecha_fin: {
            type: "string",
            description: "Fecha de fin en formato YYYY-MM-DD (opcional)"
          }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "consultar_clientes_deudores",
      description: "Lista los clientes con órdenes pendientes de pago ordenados por monto adeudado.",
      parameters: {
        type: "object",
        properties: {
          limite: {
            type: "integer",
            description: "Número máximo de clientes a retornar (default: 10)"
          }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "resumen_financiero",
      description: "Obtiene un resumen financiero general incluyendo órdenes, cuentas por pagar, y saldos.",
      parameters: {
        type: "object",
        properties: {
          periodo: {
            type: "string",
            enum: ["hoy", "semana", "mes", "año"],
            description: "Período para el resumen"
          }
        },
        required: ["periodo"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "consultar_jornadas",
      description: "Consulta información sobre jornadas laborales de empleados.",
      parameters: {
        type: "object",
        properties: {
          empleado: {
            type: "string",
            description: "Nombre del empleado (opcional)"
          },
          fecha_inicio: {
            type: "string",
            description: "Fecha de inicio en formato YYYY-MM-DD (opcional)"
          },
          fecha_fin: {
            type: "string",
            description: "Fecha de fin en formato YYYY-MM-DD (opcional)"
          }
        }
      }
    }
  }
];

// Tool implementations
async function consultarCuentasPorPagar(db: D1Database, params: any) {
  let query = `
    SELECT cpp.*, p.nombre as proveedor_nombre
    FROM cuentas_por_pagar cpp
    LEFT JOIN proveedores p ON cpp.proveedor_id = p.id
  `;
  
  const conditions: string[] = [];
  if (params.estado !== "todas") {
    conditions.push(`cpp.estado = '${params.estado}'`);
  }
  if (params.proveedor) {
    conditions.push(`p.nombre LIKE '%${params.proveedor}%'`);
  }
  if (params.fecha_inicio) {
    conditions.push(`cpp.fecha_vencimiento >= '${params.fecha_inicio}'`);
  }
  if (params.fecha_fin) {
    conditions.push(`cpp.fecha_vencimiento <= '${params.fecha_fin}'`);
  }
  
  if (conditions.length > 0) {
    query += " WHERE " + conditions.join(" AND ");
  }
  
  query += " ORDER BY cpp.fecha_vencimiento DESC LIMIT 50";
  
  const results = await executeQuery(db, query);
  
  // Calculate totals
  const total = results.reduce((sum: number, c: any) => sum + (c.valor_total || 0), 0);
  
  return {
    cuentas: results,
    total_cuentas: results.length,
    total_monto: total,
    resumen: `Se encontraron ${results.length} cuentas con un total de $${total.toLocaleString('es-CO')}`
  };
}

async function consultarOrdenes(db: D1Database, params: any) {
  let query = "SELECT * FROM orders";
  
  const conditions: string[] = [];
  if (params.cliente) {
    conditions.push(`client_name LIKE '%${params.cliente}%'`);
  }
  if (params.fecha_inicio) {
    conditions.push(`order_date >= '${params.fecha_inicio}'`);
  }
  if (params.fecha_fin) {
    conditions.push(`order_date <= '${params.fecha_fin}'`);
  }
  if (!params.canceladas) {
    conditions.push("(is_cancelled = 0 OR is_cancelled IS NULL)");
  }
  
  if (conditions.length > 0) {
    query += " WHERE " + conditions.join(" AND ");
  }
  
  query += " ORDER BY order_date DESC LIMIT 50";
  
  const results = await executeQuery(db, query);
  
  const total = results.reduce((sum: number, o: any) => sum + (o.total || 0), 0);
  
  return {
    ordenes: results,
    total_ordenes: results.length,
    total_monto: total,
    resumen: `Se encontraron ${results.length} órdenes con un total de $${total.toLocaleString('es-CO')}`
  };
}

async function consultarEstadosCuenta(db: D1Database, params: any) {
  let query = "SELECT * FROM estado_cuenta_historial";
  
  const conditions: string[] = [];
  if (params.cliente) {
    conditions.push(`cliente_nombre LIKE '%${params.cliente}%'`);
  }
  if (params.fecha_inicio) {
    conditions.push(`fecha_generacion >= '${params.fecha_inicio}'`);
  }
  if (params.fecha_fin) {
    conditions.push(`fecha_generacion <= '${params.fecha_fin}'`);
  }
  
  if (conditions.length > 0) {
    query += " WHERE " + conditions.join(" AND ");
  }
  
  query += " ORDER BY fecha_generacion DESC LIMIT 30";
  
  const results = await executeQuery(db, query);
  
  return {
    estados: results,
    total_estados: results.length,
    resumen: `Se encontraron ${results.length} estados de cuenta generados`
  };
}

async function consultarClientesDeudores(db: D1Database, params: any) {
  const limite = params.limite || 10;
  
  const query = `
    SELECT 
      client_name,
      COUNT(*) as total_ordenes,
      SUM(total) as total_adeudado
    FROM orders
    WHERE (is_cancelled = 0 OR is_cancelled IS NULL)
    GROUP BY client_name
    HAVING total_adeudado > 0
    ORDER BY total_adeudado DESC
    LIMIT ${limite}
  `;
  
  const results = await executeQuery(db, query);
  
  const totalGeneral = results.reduce((sum: number, c: any) => sum + (c.total_adeudado || 0), 0);
  
  return {
    clientes: results,
    total_deuda: totalGeneral,
    resumen: `Los ${results.length} clientes principales deben un total de $${totalGeneral.toLocaleString('es-CO')}`
  };
}

async function resumenFinanciero(db: D1Database, params: any) {
  const { periodo } = params;
  
  // Calculate date range based on period
  const now = new Date();
  let fechaInicio: string;
  
  switch (periodo) {
    case "hoy":
      fechaInicio = now.toISOString().split('T')[0];
      break;
    case "semana":
      const semanaAtras = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      fechaInicio = semanaAtras.toISOString().split('T')[0];
      break;
    case "mes":
      const mesAtras = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
      fechaInicio = mesAtras.toISOString().split('T')[0];
      break;
    case "año":
      fechaInicio = `${now.getFullYear()}-01-01`;
      break;
    default:
      fechaInicio = now.toISOString().split('T')[0];
  }
  
  // Query orders
  const ordenesQuery = `
    SELECT COUNT(*) as total, SUM(total) as monto_total
    FROM orders
    WHERE order_date >= '${fechaInicio}'
    AND (is_cancelled = 0 OR is_cancelled IS NULL)
  `;
  const ordenesResult = await executeQuery(db, ordenesQuery);
  
  // Query cuentas por pagar pendientes
  const cuentasQuery = `
    SELECT COUNT(*) as total, SUM(valor_total) as monto_total
    FROM cuentas_por_pagar
    WHERE estado = 'pendiente'
    AND fecha_vencimiento >= '${fechaInicio}'
  `;
  const cuentasResult = await executeQuery(db, cuentasQuery);
  
  // Query cuentas vencidas
  const hoy = now.toISOString().split('T')[0];
  const vencidasQuery = `
    SELECT COUNT(*) as total, SUM(valor_total) as monto_total
    FROM cuentas_por_pagar
    WHERE estado = 'pendiente'
    AND fecha_vencimiento < '${hoy}'
  `;
  const vencidasResult = await executeQuery(db, vencidasQuery);
  
  return {
    periodo,
    ordenes: {
      cantidad: ordenesResult[0]?.total || 0,
      monto: ordenesResult[0]?.monto_total || 0
    },
    cuentas_pendientes: {
      cantidad: cuentasResult[0]?.total || 0,
      monto: cuentasResult[0]?.monto_total || 0
    },
    cuentas_vencidas: {
      cantidad: vencidasResult[0]?.total || 0,
      monto: vencidasResult[0]?.monto_total || 0
    },
    resumen: `Período: ${periodo}. Órdenes: ${ordenesResult[0]?.total || 0} ($${(ordenesResult[0]?.monto_total || 0).toLocaleString('es-CO')}). Cuentas pendientes: ${cuentasResult[0]?.total || 0} ($${(cuentasResult[0]?.monto_total || 0).toLocaleString('es-CO')}). Vencidas: ${vencidasResult[0]?.total || 0}`
  };
}

async function consultarJornadas(db: D1Database, params: any) {
  let query = "SELECT * FROM time_entries";
  
  const conditions: string[] = [];
  if (params.empleado) {
    conditions.push(`user_name LIKE '%${params.empleado}%'`);
  }
  if (params.fecha_inicio) {
    conditions.push(`entry_date >= '${params.fecha_inicio}'`);
  }
  if (params.fecha_fin) {
    conditions.push(`entry_date <= '${params.fecha_fin}'`);
  }
  
  if (conditions.length > 0) {
    query += " WHERE " + conditions.join(" AND ");
  }
  
  query += " ORDER BY entry_date DESC LIMIT 50";
  
  const results = await executeQuery(db, query);
  
  const totalHoras = results.reduce((sum: number, j: any) => sum + (j.total_hours || 0), 0);
  
  return {
    jornadas: results,
    total_jornadas: results.length,
    total_horas: totalHoras,
    resumen: `Se encontraron ${results.length} jornadas con un total de ${totalHoras.toFixed(2)} horas trabajadas`
  };
}

// Main chat endpoint
app.post("/chat", async (c) => {
  const { message, conversationHistory = [] } = await c.req.json();
  
  if (!message || message.trim() === "") {
    return c.json({ error: "Mensaje vacío" }, 400);
  }
  
  const apiKey = c.env.OPENAI_API_KEY;
  if (!apiKey) {
    return c.json({ 
      error: "API key de OpenAI no configurada. Por favor, agrega OPENAI_API_KEY en la configuración de secretos." 
    }, 500);
  }
  
  try {
    const client = new OpenAI({ apiKey });
    
    // Build messages array
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      {
        role: "system",
        content: `Eres un asistente contable experto para Puntograf. Tu función es ayudar con consultas sobre:
- Órdenes de pedido y ventas
- Cuentas por pagar a proveedores
- Estados de cuenta de clientes
- Análisis financiero y reportes
- Jornadas laborales de empleados

Responde en español de forma clara, profesional y concisa. Cuando proporciones cifras, usa formato colombiano (ejemplo: $1.234.567).
Si necesitas consultar información, usa las herramientas disponibles. Si no tienes información suficiente, pide más detalles al usuario.`
      },
      ...conversationHistory,
      {
        role: "user",
        content: message
      }
    ];
    
    // First API call to get tool calls
    let response = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages,
      tools,
      tool_choice: "auto",
      temperature: 0.7,
      max_tokens: 1500
    });
    
    let assistantMessage = response.choices[0].message;
    
    // Handle tool calls
    if (assistantMessage.tool_calls && assistantMessage.tool_calls.length > 0) {
      // Add assistant message with tool calls to conversation
      messages.push(assistantMessage);
      
      // Execute each tool call
      for (const toolCall of assistantMessage.tool_calls) {
        if (toolCall.type !== 'function') continue;
        
        const functionName = toolCall.function.name;
        const functionArgs = JSON.parse(toolCall.function.arguments);
        
        let functionResult: any;
        
        try {
          switch (functionName) {
            case "consultar_cuentas_por_pagar":
              functionResult = await consultarCuentasPorPagar(c.env.DB, functionArgs);
              break;
            case "consultar_ordenes":
              functionResult = await consultarOrdenes(c.env.DB, functionArgs);
              break;
            case "consultar_estados_cuenta":
              functionResult = await consultarEstadosCuenta(c.env.DB, functionArgs);
              break;
            case "consultar_clientes_deudores":
              functionResult = await consultarClientesDeudores(c.env.DB, functionArgs);
              break;
            case "resumen_financiero":
              functionResult = await resumenFinanciero(c.env.DB, functionArgs);
              break;
            case "consultar_jornadas":
              functionResult = await consultarJornadas(c.env.DB, functionArgs);
              break;
            default:
              functionResult = { error: "Función no reconocida" };
          }
        } catch (error) {
          console.error(`Error executing ${functionName}:`, error);
          functionResult = { error: "Error al ejecutar la consulta" };
        }
        
        // Add function result to messages
        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify(functionResult)
        });
      }
      
      // Second API call to get final response with tool results
      response = await client.chat.completions.create({
        model: "gpt-4o-mini",
        messages,
        temperature: 0.7,
        max_tokens: 1500
      });
      
      assistantMessage = response.choices[0].message;
    }
    
    return c.json({
      message: assistantMessage.content,
      conversationHistory: [
        ...conversationHistory,
        { role: "user", content: message },
        { role: "assistant", content: assistantMessage.content }
      ]
    });
    
  } catch (error: any) {
    console.error("OpenAI API error:", error);
    
    if (error.status === 401) {
      return c.json({ 
        error: "API key inválida. Verifica tu clave de OpenAI en la configuración." 
      }, 401);
    }
    
    return c.json({ 
      error: "Error al procesar tu mensaje. Intenta de nuevo.",
      details: error.message 
    }, 500);
  }
});

export default app;
