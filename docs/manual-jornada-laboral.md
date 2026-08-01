# Manual del Sistema de Jornada Laboral

## Descripción General

El módulo de Jornada Laboral permite registrar y gestionar el tiempo de trabajo de los empleados, incluyendo entradas, salidas, descansos de almuerzo, horas extras, ausencias y días festivos.

---

## 1. Estructura de Datos

### Base de Datos

#### Tabla `time_entries`
Almacena los registros de entrada y salida diarios.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INTEGER | Identificador único |
| user_id | TEXT | ID del usuario |
| user_name | TEXT | Nombre del usuario |
| clock_in_at | DATETIME | Hora de entrada |
| clock_out_at | DATETIME | Hora de salida |
| total_hours | REAL | Total de horas trabajadas |
| date | DATE | Fecha del registro |
| observations | TEXT | Observaciones |
| novelty_type | TEXT | Tipo de novedad (Normal, Festivo, etc.) |
| is_ctp_operator | BOOLEAN | Si es operador CTP |

#### Tabla `time_breaks`
Almacena los descansos de almuerzo.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INTEGER | Identificador único |
| time_entry_id | INTEGER | ID del registro de tiempo relacionado |
| break_start_at | DATETIME | Inicio del descanso |
| break_end_at | DATETIME | Fin del descanso |
| break_type | TEXT | Tipo de descanso (lunch, short_break) |

#### Tabla `absences`
Almacena las ausencias y novedades.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INTEGER | Identificador único |
| user_id | TEXT | ID del usuario |
| absence_date | DATE | Fecha de la ausencia |
| reason | TEXT | Razón de la ausencia |
| is_justified | BOOLEAN | Si está justificada (1) o no (0) |
| deducts_hours | BOOLEAN | Si deduce horas (0 = NO, 1 = SÍ) |
| hours_to_deduct | REAL | Horas a deducir/agregar |

---

## 2. Tipos de Novedad

| Tipo | Comportamiento | Horas |
|------|----------------|-------|
| **Normal** | Día de trabajo regular | Según horario |
| **Festivo** | Día festivo trabajado | +8h con recargo 75% |
| **Ausencia remunerada** | Ausencia pagada | +8h (L-V) / +4h (sábado) |
| **Ausencia no remunerada** | Ausencia sin pago | -8h (L-V) / -4h (sábado) |
| **Incapacidad** | Incapacidad médica | +8h (remunerada) |
| **Permiso** | Permiso autorizado | +8h (remunerada) |
| **Vacaciones** | Período vacacional | +8h por día (15 días hábiles) |

### Lógica de Ausencias

```typescript
// En generateDayRecords()
const workedHours = absence.deducts_hours === 0 
  ? absence.hours_to_deduct  // Remunerada: SUMA horas
  : -absence.hours_to_deduct; // NO remunerada: RESTA horas
```

**Ausencia NO remunerada**: Muestra `-8h` en la columna Total y resta del total de horas trabajadas y extras.

---

## 3. Cálculo de Horas

### Horas Trabajadas
```
workedHours = (clock_out - clock_in) - lunchTime
```

### Horas Diurnas vs Nocturnas
- **Diurnas**: 6:00 AM - 9:00 PM
- **Nocturnas**: 9:00 PM - 6:00 AM (recargo adicional)

### Horas Extra
```
extraHours = workedHours - scheduledHours (si > 0)
```

### Horas Dominicales/Festivas
Cuando se trabaja en domingo o día festivo:
```
dominicalHours = workedHours (recargo 75%)
extraHours = 0 (no se calculan extras, solo dominicales)
```

---

## 4. Horarios Configurados

```typescript
const scheduledHours = {
  lunes: 8,
  martes: 8,
  miércoles: 8,
  jueves: 8,
  viernes: 8,
  sábado: 4,
  domingo: 0
};
```

---

## 5. Tarifas por Hora

```typescript
const DEFAULT_HOURLY_RATES = {
  dayRate: 7463,           // Hora diurna normal
  nightRate: 7463,         // Hora nocturna normal
  extraDayRate: 9329,      // Hora extra diurna (+25%)
  extraNightRate: 13081,   // Hora extra nocturna (+75%)
  holidayRate: 14925,      // Hora dominical/festiva (+75%)
  nightSurcharge: 1866     // Recargo nocturno
};
```

---

## 6. Endpoints del Backend

### Control de Jornada (Botones)

| Endpoint | Método | Descripción |
|----------|--------|-------------|
| `/api/time-entries` | POST | Crear entrada/salida |
| `/api/time-entries/:id` | PUT | Actualizar entrada |
| `/api/time-breaks` | POST | Crear descanso almuerzo |
| `/api/time-breaks/:id` | PUT | Finalizar descanso |

### Edición Manual

| Endpoint | Método | Descripción |
|----------|--------|-------------|
| `/api/jornada-laboral/edit-day` | POST | Editar día completo (modal) |

**Parámetros de edit-day:**
```json
{
  "user_id": "string",
  "user_name": "string",
  "date": "YYYY-MM-DD",
  "clock_in_at": "HH:MM" | null,
  "clock_out_at": "HH:MM" | null,
  "lunch_start_at": "HH:MM" | null,
  "lunch_end_at": "HH:MM" | null,
  "observations": "string" | null,
  "novelty_type": "Normal" | "Festivo" | "Ausencia..." | null,
  "hours_to_add": number,
  "deducts_hours": boolean
}
```

### Consulta de Datos

| Endpoint | Método | Descripción |
|----------|--------|-------------|
| `/api/time-entries` | GET | Listar registros de tiempo |
| `/api/time-breaks` | GET | Listar descansos |
| `/api/absences` | GET | Listar ausencias |

---

## 7. Flujo de la Aplicación

### A. Registro de Jornada (Botones)

1. **Iniciar Jornada** → POST `/api/time-entries` con clock_in_at
2. **Almuerzo** → POST `/api/time-breaks` con break_start_at
3. **Fin descanso** → PUT `/api/time-breaks/:id` con break_end_at
4. **Finalizar Jornada** → PUT `/api/time-entries/:id` con clock_out_at

### B. Edición Manual (Modal)

1. Click en icono de lápiz ✏️ en cualquier día
2. Se abre modal con campos de hora
3. Seleccionar tipo de novedad si aplica
4. Guardar → POST `/api/jornada-laboral/edit-day`

### C. Generación de Registros

La función `generateDayRecords()` genera un registro por cada día del período seleccionado:

1. Obtiene datos de `time_entries`, `time_breaks`, `absences`
2. Para cada día del período:
   - Si tiene entrada → calcula horas trabajadas
   - Si tiene ausencia → aplica horas según tipo
   - Si es festivo sin trabajo → marca como festivo
   - Si es domingo → marca como sin programación

---

## 8. Exportaciones

### PDF
- Tabla con todos los registros del período
- Resumen de horas
- Liquidación con valores monetarios

### Excel
- Hoja con registros detallados
- Totales calculados
- Formato para impresión

---

## 9. Festivos de Colombia 2024-2025

El sistema incluye automáticamente los festivos colombianos:
- Año Nuevo (1 enero)
- Reyes Magos
- San José
- Jueves y Viernes Santo
- Día del Trabajo (1 mayo)
- Ascensión
- Corpus Christi
- Sagrado Corazón
- San Pedro y San Pablo
- Independencia (20 julio)
- Batalla de Boyacá (7 agosto)
- Asunción de la Virgen
- Día de la Raza
- Todos los Santos
- Independencia de Cartagena
- Inmaculada Concepción (8 diciembre)
- Navidad (25 diciembre)

---

## 10. Archivos del Código

| Archivo | Descripción |
|---------|-------------|
| `src/react-app/pages/JornadaLaboral.tsx` | Componente principal (~2000 líneas) |
| `src/react-app/components/EditDayModal.tsx` | Modal de edición de día |
| `src/worker/index.ts` | Backend con endpoints |

### Funciones Principales en JornadaLaboral.tsx

| Función | Línea | Descripción |
|---------|-------|-------------|
| `generateDayRecords()` | ~455 | Genera registros diarios |
| `formatHours()` | ~749 | Formatea horas (ej: 8h 30m) |
| `exportToPdf()` | ~875 | Exporta a PDF |
| `exportToExcel()` | ~1070 | Exporta a Excel |
| `handleStartDay()` | ~770 | Inicia jornada |
| `handleStartLunch()` | ~790 | Inicia almuerzo |
| `handleEndLunch()` | ~810 | Termina almuerzo |
| `handleEndDay()` | ~830 | Finaliza jornada |

---

## 11. Troubleshooting

### Las horas no se guardan
- Verificar que el backend responda correctamente
- Revisar la consola del navegador por errores
- Confirmar que la fecha esté en formato correcto

### Ausencia no resta horas
- Verificar que `deducts_hours = 1` para ausencias no remuneradas
- La columna Total debe mostrar valor negativo (ej: -8h)

### Horas dominicales no aparecen
- Solo aplica para trabajo en domingo o festivo
- Verificar que el día esté en la lista de festivos
- Revisar columna "H. Dominical" en la tabla

### Almuerzo no se descuenta
- Verificar que exista registro en `time_breaks`
- El descanso debe tener `break_start_at` y `break_end_at`
