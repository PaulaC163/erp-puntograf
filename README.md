# ERP Puntograf

Sistema ERP para la gestión de una empresa de artes gráficas.

Este proyecto contiene la migración y modernización de un ERP existente que dependía de la plataforma Mocha. El sistema fue adaptado para funcionar de forma independiente mediante **Cloudflare Workers** y **Cloudflare D1**.

## Proyecto de migración

Durante la migración se realizaron las siguientes tareas:

- Eliminación de dependencias específicas de Mocha.
- Adaptación del backend a Cloudflare Workers.
- Configuración del framework Hono.
- Migración de la base de datos a Cloudflare D1.
- Configuración de Wrangler.
- Despliegue del sistema en Cloudflare.
- Importación de los datos existentes.
- Validación funcional del ERP en producción.

## Funcionalidades

- Inicio de sesión de usuarios.
- Gestión de órdenes de pedido.
- Creación y edición de órdenes.
- Gestión de clientes.
- Gestión de cotizaciones.
- Gestión de inventario.
- Catálogo de pinzas y lineaturas.
- Contabilidad y estados de cuenta.
- Registro y monitoreo de jornada laboral.
- Impresión de órdenes.
- Generación de documentos PDF.
- Exportación de información.

## Tecnologías utilizadas

### Frontend

- React 19
- TypeScript
- Vite
- React Router
- HTML
- CSS

### Backend

- Cloudflare Workers
- Hono
- TypeScript

### Base de datos

- Cloudflare D1
- SQLite

### Librerías principales

- ExcelJS
- xlsx
- jsPDF
- jsPDF AutoTable
- html2canvas
- Zod
- Lucide React

## Arquitectura

```text
Usuario
   |
   v
Aplicación React
   |
   v
Cloudflare Worker con Hono
   |
   v
Cloudflare D1
```

## Instalación local

### 1. Clonar el repositorio

```bash
git clone URL-DEL-REPOSITORIO
```

### 2. Entrar en la carpeta

```bash
cd erp-puntograf
```

### 3. Instalar las dependencias

```bash
npm install
```

### 4. Ejecutar el proyecto en desarrollo

```bash
npm run dev
```

### 5. Compilar el proyecto

```bash
npm run build
```

## Configuración de Cloudflare

El proyecto utiliza un archivo `wrangler.json` para configurar el Worker y la base de datos D1.

Ejemplo de configuración:

```json
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "puntograf",
  "main": "./src/worker/index.ts",
  "compatibility_date": "2025-06-17",
  "compatibility_flags": ["nodejs_compat"],
  "upload_source_maps": true,
  "assets": {
    "not_found_handling": "single-page-application"
  },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "puntograf-production",
      "database_id": "ID-DE-LA-BASE-DE-DATOS"
    }
  ]
}
```

## Despliegue

### 1. Iniciar sesión en Cloudflare

```bash
npx wrangler login
```

### 2. Comprobar el despliegue

```bash
npx wrangler deploy --dry-run
```

### 3. Compilar el proyecto

```bash
npm run build
```

### 4. Desplegar el Worker

```bash
npx wrangler deploy
```

## Base de datos

La base de datos de producción utiliza Cloudflare D1.

Para importar una copia SQL:

```bash
npx wrangler d1 execute puntograf-production --remote --file="RUTA-DEL-ARCHIVO\d1_dump.sql"
```

Antes de importar datos en producción se recomienda realizar una copia de seguridad.

## Variables y secretos

### DB

Binding obligatorio para conectar el Worker con Cloudflare D1.

### OPENAI_API_KEY

Variable opcional utilizada por el módulo del asistente de inteligencia artificial.

Para configurarla en Cloudflare:

```bash
npx wrangler secret put OPENAI_API_KEY
```

La clave nunca debe escribirse directamente en el repositorio ni subirse a GitHub.

### R2_BUCKET

Binding opcional para almacenamiento de archivos mediante Cloudflare R2.

Actualmente está aplazado y no es necesario para el funcionamiento principal del ERP.

## Funcionalidades verificadas

Las siguientes funciones fueron probadas después del despliegue:

- Inicio de sesión.
- Lectura de usuarios.
- Consulta de órdenes.
- Creación de órdenes.
- Generación automática del número de orden.
- Guardado en Cloudflare D1.
- Edición de órdenes.
- Impresión.
- Gestión de clientes.
- Cotizaciones.
- Pinzas y lineaturas.
- Contabilidad.
- Jornada laboral.
- Consulta de datos históricos.

## Estado del proyecto

### Migración completada

- Proyecto almacenado en GitHub.
- Dependencias de Mocha eliminadas.
- Worker desplegado en Cloudflare.
- Base D1 creada.
- Datos importados.
- ERP funcionando desde una URL pública.
- Lectura y escritura en producción verificadas.

## Pendientes

- Incorporar el logo oficial de Puntograf.
- Configurar `OPENAI_API_KEY` cuando se vaya a utilizar el asistente de IA.
- Configurar Cloudflare R2 si en el futuro se necesita almacenamiento de archivos.
- Preparar una política automática de copias de seguridad.

## Seguridad

- Los archivos `.env` no deben subirse al repositorio.
- Las claves privadas deben configurarse como secretos de Cloudflare.
- Las copias de la base de datos no deben publicarse en GitHub.
- Las credenciales de usuarios no deben aparecer en el README.
- Antes de desplegar cambios se recomienda utilizar `npx wrangler deploy --dry-run`.

## Autora de la migración

**Paula Andrea Cárdenas Mora**

Trabajo realizado:

- Análisis del sistema existente.
- Eliminación de dependencias de Mocha.
- Adaptación a Cloudflare Workers.
- Configuración de Cloudflare D1.
- Migración e importación de la base de datos.
- Despliegue del ERP.
- Pruebas funcionales en producción.
- Documentación técnica.

> El ERP fue desarrollado originalmente para Puntograf Digital. Este repositorio documenta el trabajo de migración, adaptación y despliegue realizado para independizar el sistema de la plataforma anterior.

## Licencia

Este repositorio documenta la migración e infraestructura del ERP Puntograf.

El código pertenece a Puntograf Digital y se publica únicamente con fines de documentación técnica de la migración realizada.