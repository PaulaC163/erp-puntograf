// Constantes de configuración de la aplicación

// Jornada nocturna
export const NIGHT_START_HOUR = 19; // 7 PM
export const NIGHT_START_MINUTE = 2; // 7:02 PM (tolerancia)
export const NIGHT_END_HOUR = 6; // 6 AM

// Paginación
export const RECORDS_PER_PAGE_JORNADA = 31; // ~1 mes
export const RECORDS_PER_PAGE_ORDERS = 25;
export const RECORDS_PER_PAGE_CLIENTS = 50;
export const RECORDS_PER_PAGE_USERS = 100;

// Validaciones
export const MIN_HOURLY_RATE = 0;
export const MAX_SCHEDULED_HOURS = 24;
export const MIN_SCHEDULED_HOURS = 0;

// Mensajes de error centralizados
export const ERROR_MESSAGES = {
  // Errores de conexión
  CONNECTION_ERROR: 'No se pudo conectar con el servidor. Verifique su conexión a internet.',
  TIMEOUT_ERROR: 'La operación está tardando demasiado. Intente nuevamente.',
  SERVER_ERROR: 'Error del servidor. Por favor intente más tarde.',
  
  // Errores de autenticación
  AUTH_REQUIRED: 'Debe iniciar sesión para realizar esta acción.',
  AUTH_INVALID: 'Sesión inválida. Por favor, cierre sesión e inicie sesión nuevamente.',
  PERMISSION_DENIED: 'No tiene permisos para realizar esta acción.',
  
  // Errores de datos
  INVALID_DATA: 'Los datos proporcionados son inválidos.',
  INVALID_DATE: 'La fecha proporcionada no es válida.',
  INVALID_HOURS: 'Las horas programadas deben estar entre 0 y 24.',
  INVALID_RATES: 'Las tarifas deben ser mayores a 0.',
  
  // Errores de operaciones
  LOAD_DATA: 'Error al cargar los datos. Intente recargar la página.',
  SAVE_FAILED: 'Error al guardar los cambios. Por favor intente nuevamente.',
  DELETE_FAILED: 'Error al eliminar. Por favor intente nuevamente.',
  
  // Errores de jornada laboral
  NO_USER_SELECTED: 'Debe seleccionar un usuario.',
  NO_RECORDS: 'No hay registros para mostrar en el período seleccionado.',
  NO_RECORD_TO_DELETE: 'No hay registro para eliminar.',
  
  // Errores de exportación
  PDF_GENERATION: 'Error al generar el PDF. Intente nuevamente.',
  EXCEL_GENERATION: 'Error al generar el archivo Excel. Intente nuevamente.',
};

// Mensajes de éxito
export const SUCCESS_MESSAGES = {
  SAVE_SUCCESS: 'Guardado exitosamente.',
  DELETE_SUCCESS: 'Eliminado exitosamente.',
  UPDATE_SUCCESS: 'Actualizado exitosamente.',
};

// Timeouts (en milisegundos)
export const TIMEOUTS = {
  DEFAULT: 10000, // 10 segundos
  LONG: 30000,    // 30 segundos para operaciones pesadas
  SHORT: 5000,    // 5 segundos para operaciones rápidas
};
