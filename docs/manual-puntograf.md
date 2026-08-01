# Manual del Sistema Puntograf
## Sistema de Gestión de Órdenes de Pedido

---

## 1. Descripción General

Puntograf es un sistema integral para la gestión de órdenes de pedido, control de jornada laboral, contabilidad, cotizaciones y administración de clientes. Está diseñado para empresas del sector gráfico y de impresión.

---

## 2. Módulos del Sistema

| Módulo | Archivo | Descripción |
|--------|---------|-------------|
| Home (Órdenes) | Home.tsx | Lista de órdenes y control de jornada |
| Nueva Orden | NewOrder.tsx | Crear/editar órdenes de pedido |
| Jornada Laboral | JornadaLaboral.tsx | Control de tiempo de empleados |
| Contabilidad | Contabilidad.tsx | Gestión financiera y proveedores |
| Cotizaciones | Cotizaciones.tsx | Crear y gestionar cotizaciones |
| Catálogos | Catalogos.tsx | Administrar productos, pinzas, lineaturas |
| Clientes | Clientes.tsx | Base de datos de clientes |
| Configuración | Settings.tsx | Ajustes del sistema |
| Nómina | Nomina.tsx | Gestión de nómina |
| Operario CTP | OperarioCTP.tsx | Interfaz para operarios |

---

## 3. Módulo de Órdenes (Home)

### 3.1 Vista Principal

La página principal muestra las órdenes de pedido con:

- **Pestañas de filtro**:
  - **Recientes**: Últimas 5 órdenes
  - **Esta Semana**: Órdenes de lunes a domingo actual

- **Barra de búsqueda**: Busca por cliente, vendedor o número de orden
- **Filtros desplegables**: Por cliente y por vendedor

### 3.2 Tabla de Órdenes

| Columna | Descripción |
|---------|-------------|
| ☐ | Checkbox para selección múltiple |
| Orden | Número único de orden (ej: OP-0001) |
| Cliente | Nombre del cliente |
| Vendedor | Nombre del vendedor/usuario |
| Fecha | Fecha de la orden |
| Acciones | Editar / Eliminar |

### 3.3 Control de Jornada (Botones superiores)

| Botón | Acción | Endpoint |
|-------|--------|----------|
| **Iniciar Jornada** | Registra entrada | POST /api/time-entries |
| **Almuerzo** | Inicia pausa | POST /api/time-breaks |
| **Fin descanso** | Termina pausa | PUT /api/time-breaks/:id/end |
| **Finalizar Jornada** | Registra salida y cierra sesión | PUT /api/time-entries/:id/clock-out |

### 3.4 Paginación

Para la pestaña "Esta Semana":
- 25, 50 o 100 órdenes por página
- Navegación: Primera, Anterior, Números, Siguiente, Última

### 3.5 Impresión Múltiple

1. Seleccionar órdenes con checkbox
2. Click en "Imprimir PDF"
3. Se genera PDF con todas las órdenes seleccionadas

---

## 4. Crear/Editar Orden (NewOrder)

### 4.1 Estructura del Formulario

**Encabezado:**
- Número de orden (auto-generado o existente)
- Fecha y hora
- Vendedor (usuario actual)

**Datos del Cliente:**
- Búsqueda de cliente existente (dropdown con autocompletado)
- O crear nuevo cliente
- Campos: Nombre, NIT, Teléfono, Dirección, Ciudad, Email

**Ítems de la Orden:**

| Campo | Descripción |
|-------|-------------|
| # | Número de ítem (1, 2, 3...) |
| Cantidad | Número de unidades |
| Descripción | Texto del producto/servicio |
| Referencia | Código de referencia |
| Pinza | Selección de catálogo |
| Lineatura | Selección de catálogo |
| Colores | DQ, C, M, Y, K, Escala grises, Pantone |
| Precio Unit. | Precio por unidad |
| Total | Cantidad × Precio (calculado) |

**Totales:**
- Subtotal
- IVA (configurable %)
- Total

**Observaciones:**
- Campo de texto libre

### 4.2 Funcionalidades Especiales

- **Multi-pestañas**: Abrir varias órdenes simultáneamente
- **Autoguardado**: Las órdenes se guardan automáticamente
- **Configuración de impresión**: Cada usuario tiene sus propios ajustes de PDF
- **Gestión de inventario**: Muestra stock disponible si el producto tiene inventario

### 4.3 Endpoints de Órdenes

| Endpoint | Método | Descripción |
|----------|--------|-------------|
| /api/orders | GET | Listar órdenes |
| /api/orders | POST | Crear/actualizar orden |
| /api/orders/:id | GET | Obtener una orden |
| /api/orders/:id | DELETE | Eliminar orden |
| /api/orders/reserve | POST | Reservar número de orden |
| /api/orders/:orderId/items/:itemNumber | PATCH | Actualizar ítem |

---

## 5. Base de Datos

### 5.1 Tabla `orders`

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INTEGER | ID único |
| order_number | TEXT | Número de orden (ej: OP-0001) |
| client_id | INTEGER | ID del cliente |
| client_name | TEXT | Nombre del cliente |
| client_nit | TEXT | NIT del cliente |
| client_phone | TEXT | Teléfono |
| client_address | TEXT | Dirección |
| client_city | TEXT | Ciudad |
| user_id | INTEGER | ID del vendedor |
| vendor_name | TEXT | Nombre del vendedor |
| subtotal | REAL | Subtotal |
| iva_percentage | REAL | Porcentaje de IVA |
| iva_amount | REAL | Valor del IVA |
| total | REAL | Total |
| observations | TEXT | Observaciones |
| order_date | DATE | Fecha de la orden |
| order_time | TEXT | Hora de la orden |

### 5.2 Tabla `order_items`

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INTEGER | ID único |
| order_id | INTEGER | ID de la orden |
| item_number | INTEGER | Número de ítem |
| quantity | INTEGER | Cantidad |
| description | TEXT | Descripción |
| referencia | TEXT | Referencia/código |
| pinza | TEXT | Pinza seleccionada |
| lineatura | TEXT | Lineatura seleccionada |
| has_sq | BOOLEAN | Color DQ |
| has_c | BOOLEAN | Color Cian |
| has_m | BOOLEAN | Color Magenta |
| has_y | BOOLEAN | Color Amarillo |
| has_k | BOOLEAN | Color Negro |
| has_grayscale | BOOLEAN | Escala de grises |
| has_pantone | BOOLEAN | Color Pantone |
| pantone_code | TEXT | Código Pantone |
| unit_price | REAL | Precio unitario |
| total_price | REAL | Precio total |
| product_id | INTEGER | ID del producto |

### 5.3 Tabla `clients`

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INTEGER | ID único |
| name | TEXT | Nombre/Razón social |
| nit | TEXT | NIT |
| phone | TEXT | Teléfono |
| address | TEXT | Dirección |
| city | TEXT | Ciudad |
| email | TEXT | Email |

### 5.4 Tabla `products`

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INTEGER | ID único |
| name | TEXT | Nombre del producto |
| price | REAL | Precio |
| has_inventory | BOOLEAN | Controla inventario |
| stock_quantity | INTEGER | Cantidad en stock |
| stock_minimum | INTEGER | Stock mínimo |
| display_order | INTEGER | Orden de visualización |

---

## 6. Catálogos

### 6.1 Productos
Lista de productos/servicios con precios y control de inventario opcional.

### 6.2 Pinzas
Catálogo de tipos de pinza para selección en ítems.

### 6.3 Lineaturas
Catálogo de lineaturas para selección en ítems.

---

## 7. Configuración (Settings)

### 7.1 Datos de la Empresa
- Nombre de la empresa
- NIT
- Teléfono
- WhatsApp
- Dirección
- Ciudad
- Email
- Logo (URL)

### 7.2 Configuración de Impresión
Ajustes por usuario para personalizar el PDF:
- Escalas globales y verticales
- Márgenes
- Tamaño de fuente
- Altura de filas
- Escalas por elemento (cliente, precios, totales, etc.)

### 7.3 Numeración
- Siguiente número de orden
- Siguiente número de cotización

### 7.4 Información Bancaria
- Cuenta empresarial
- Cuenta personal

### 7.5 Tarifas por Hora
Configuración de tarifas para jornada laboral:
- Hora diurna
- Hora nocturna
- Hora extra diurna
- Hora extra nocturna
- Hora festiva/dominical

### 7.6 Horarios Programados
Horas de trabajo por día:
- Lunes a Viernes: 8 horas
- Sábado: 4 horas
- Domingo: 0 horas

---

## 8. Usuarios y Roles

### 8.1 Campos de Usuario

| Campo | Descripción |
|-------|-------------|
| email | Correo electrónico (login) |
| name | Nombre completo |
| role | Rol (admin, vendedor, etc.) |
| is_admin | Si tiene permisos de administrador |
| whatsapp | Número de WhatsApp |
| cedula | Número de cédula |
| phone | Teléfono |
| pin | PIN de acceso rápido |
| is_active | Estado activo/inactivo |

### 8.2 Tarifas por Usuario
Cada usuario puede tener tarifas personalizadas en la tabla `user_hourly_rates`.

### 8.3 Configuración de Impresión por Usuario
Cada usuario tiene sus ajustes de impresión en `user_print_settings`.

---

## 9. Flujo de Trabajo Típico

### 9.1 Inicio de Jornada
1. Empleado inicia sesión
2. Sistema crea automáticamente registro de entrada
3. Botón "Iniciar Jornada" si no se creó automáticamente

### 9.2 Crear Orden
1. Click en "Nueva Orden"
2. Seleccionar cliente o crear nuevo
3. Agregar ítems con descripción, cantidad, precios
4. Seleccionar pinza, lineatura y colores
5. Agregar observaciones
6. Guardar o imprimir

### 9.3 Almuerzo
1. Click en "Almuerzo" - inicia pausa
2. Click en "Fin descanso" - termina pausa
3. El tiempo de almuerzo se descuenta del total trabajado

### 9.4 Fin de Jornada
1. Click en "Finalizar Jornada"
2. Sistema registra hora de salida
3. Cierra sesión automáticamente

---

## 10. Estructura de Archivos

```
src/
├── react-app/
│   ├── pages/
│   │   ├── Home.tsx           # Lista de órdenes
│   │   ├── NewOrder.tsx       # Crear/editar orden
│   │   ├── JornadaLaboral.tsx # Control de tiempo
│   │   ├── Contabilidad.tsx   # Finanzas
│   │   ├── Cotizaciones.tsx   # Cotizaciones
│   │   ├── Catalogos.tsx      # Catálogos
│   │   ├── Clientes.tsx       # Clientes
│   │   ├── Settings.tsx       # Configuración
│   │   ├── Nomina.tsx         # Nómina
│   │   ├── OperarioCTP.tsx    # Interfaz operario
│   │   └── Login.tsx          # Inicio de sesión
│   ├── components/
│   │   ├── OrderItemRow.tsx   # Fila de ítem
│   │   ├── OrderPrintTemplate.tsx # Plantilla PDF
│   │   ├── ClientSearchDropdown.tsx # Buscar cliente
│   │   ├── AddClientModal.tsx # Modal nuevo cliente
│   │   ├── EditDayModal.tsx   # Modal editar día
│   │   └── ...
│   └── contexts/
│       ├── AuthContext.tsx    # Autenticación
│       └── OrderTabsContext.tsx # Pestañas de órdenes
└── worker/
    └── index.ts               # Backend/API
```

---

## 11. Endpoints del API

### 11.1 Órdenes
```
GET    /api/orders              - Listar órdenes
POST   /api/orders              - Crear orden
GET    /api/orders/:id          - Obtener orden
DELETE /api/orders/:id          - Eliminar orden
POST   /api/orders/reserve      - Reservar número
PATCH  /api/orders/:id/items/:n - Actualizar ítem
```

### 11.2 Clientes
```
GET    /api/clients             - Listar clientes
POST   /api/clients             - Crear cliente
PUT    /api/clients/:id         - Actualizar cliente
DELETE /api/clients/:id         - Eliminar cliente
```

### 11.3 Catálogos
```
GET    /api/products            - Listar productos
GET    /api/pinzas              - Listar pinzas
GET    /api/lineaturas          - Listar lineaturas
```

### 11.4 Jornada Laboral
```
POST   /api/time-entries        - Crear entrada
PUT    /api/time-entries/:id/clock-out - Registrar salida
GET    /api/time-entries/today  - Entradas de hoy
POST   /api/time-breaks         - Crear pausa
PUT    /api/time-breaks/:id/end - Finalizar pausa
POST   /api/jornada-laboral/edit-day - Editar día
```

### 11.5 Configuración
```
GET    /api/company-settings    - Obtener configuración
PUT    /api/company-settings    - Actualizar configuración
GET    /api/user-print-settings/:id - Config impresión usuario
PUT    /api/user-print-settings/:id - Guardar config impresión
```

---

## 12. Tecnologías Utilizadas

| Tecnología | Uso |
|------------|-----|
| React | Frontend |
| TypeScript | Lenguaje |
| Tailwind CSS | Estilos |
| React Router | Navegación |
| Hono | Backend/API |
| Cloudflare D1 | Base de datos (SQLite) |
| jsPDF | Generación de PDF |
| Lucide React | Iconos |

---

## 13. Troubleshooting

### La orden no se guarda
- Verificar conexión a internet
- Revisar que todos los campos obligatorios estén llenos
- Ver consola del navegador por errores

### El PDF no se genera correctamente
- Verificar configuración de impresión en Settings
- Ajustar escalas si el contenido se corta
- Probar con diferentes navegadores

### La jornada no se registra
- Verificar que el usuario esté logueado
- Revisar que no haya jornada ya activa
- Contactar administrador si persiste

### Las órdenes cargan lento
- Usar pestaña "Recientes" para cargar menos datos
- Configurar límite en Contabilidad → Settings
- Verificar conexión a internet
