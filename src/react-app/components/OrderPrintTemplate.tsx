import '../styles/print.css';

interface OrderItem {
  itemNumber: number;
  quantity: number;
  description: string;
  pinza: string;
  lineatura: string;
  hasDQ: boolean;
  hasC: boolean;
  hasM: boolean;
  hasY: boolean;
  hasK: boolean;
  hasGrayscale: boolean;
  hasPantone: boolean;
  pantoneCode: string;
  unitPrice: number;
  totalPrice: number;
}

interface PrintSettings {
  rowHeight: number;
  headerSize: number;
  orderBoxSize: number;
  tableHeight: number;
  totalsSize: number;
  globalScale: number;
  verticalScale: number;
  marginTop: number;
  marginLeft: number;
  marginRight: number;
  gapHeaderTable: number;
  gapTableFooter: number;
  logoHeight: number;
  companyTextScale: number;
  direccionScale: number;
  telefonoScale: number;
  whatsappScale: number;
  clienteScale: number;
  ordenTituloScale: number;
  ordenNumeroScale: number;
  fechaVendedorScale: number;
  tableHeaderScale: number;
  itemCantScale: number;
  descriptionFontScale: number;
  productColScale: number;
  priceColScale: number;
  observacionesScale: number;
  totalsLabelScale: number;
  totalsValueScale: number;
  emailScale: number;
  unitPriceScale: number;
  totalPriceScale: number;
}

interface CompanyInfo {
  companyName: string;
  nit: string;
  address: string;
  phone: string;
  whatsapp: string;
  email: string;
  logoUrl: string;
}

interface OrderData {
  orderNumber: string;
  clientName: string;
  clientNit: string;
  clientPhone: string;
  clientAddress: string;
  vendorName: string;
  items: OrderItem[];
  subtotal: number;
  ivaPercentage: number;
  ivaAmount: number;
  total: number;
  observations: string;
  originalOrderDate: string | null;
  originalOrderTime: string | null;
  originalVendorName: string | null;
}

interface OrderPrintTemplateProps {
  settings: PrintSettings;
  company: CompanyInfo;
  order: OrderData;
}

export default function OrderPrintTemplate({ settings, company, order }: OrderPrintTemplateProps) {
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(value);
  };

  const {
    globalScale, verticalScale, marginTop,
    headerSize, logoHeight, companyTextScale, clienteScale,
    tableHeaderScale,
    observacionesScale, direccionScale,
    fechaVendedorScale, ordenTituloScale, ordenNumeroScale,
  } = settings;

  // Fill items to 8 rows
  const displayItems = [...order.items];
  while (displayItems.length < 8) {
    displayItems.push({
      itemNumber: displayItems.length + 1,
      quantity: 0,
      description: '',
      pinza: '',
      lineatura: '',
      hasDQ: false,
      hasC: false,
      hasM: false,
      hasY: false,
      hasK: false,
      hasGrayscale: false,
      hasPantone: false,
      pantoneCode: '',
      unitPrice: 0,
      totalPrice: 0,
    });
  }

  // Check if any item has each color enabled
  const hasAnyC = order.items.some(item => item.hasC);
  const hasAnyM = order.items.some(item => item.hasM);
  const hasAnyY = order.items.some(item => item.hasY);
  const hasAnyPantone = order.items.some(item => item.hasPantone);

  const borderMain = '0.5px solid #BDBDBD';
  const borderLight = '0.25px solid #F0F0F0';

  return (
    <div 
      className="print-container hidden print:block"
      style={{
        width: '216mm',
        height: '140mm',
        padding: `${marginTop}mm 3mm 3mm 3mm`,
        background: 'white',
        fontFamily: 'Arial, sans-serif',
        transform: `scale(${globalScale}, ${globalScale * (verticalScale || 1)})`,
        transformOrigin: 'top left',
        color: '#2c2c2c',
      }}
    >
      {/* Header - Reorganizado */}
      <div style={{ 
        marginBottom: '2mm',
        paddingBottom: '2mm',
        borderBottom: borderMain
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          {/* Left: Logo and Company Info */}
          <div style={{ flex: 1 }}>
            {company.logoUrl && (
              <img 
                src={company.logoUrl} 
                alt="Logo" 
                className="print-logo"
                style={{ height: `${logoHeight + 35}mm`, width: 'auto', objectFit: 'contain', marginBottom: '1.5mm' }} 
              />
            )}
            <h1 style={{ 
              fontSize: `${13 * companyTextScale}pt`, 
              fontWeight: 700, 
              color: '#2c2c2c',
              margin: 0,
              marginBottom: '1mm',
              lineHeight: 1
            }}>
              {company.companyName}
            </h1>
            <p style={{ fontSize: `${7 * companyTextScale}pt`, color: '#666', margin: 0, lineHeight: 1.4, marginBottom: '0.5mm' }}>
              NIT {company.nit}
            </p>
            <div style={{ fontSize: `${7 * direccionScale}pt`, color: '#666', lineHeight: 1.4 }}>
              <div style={{ marginBottom: '0.3mm' }}>
                <strong>Dirección:</strong> {company.address}
              </div>
              <div style={{ marginBottom: '0.3mm' }}>
                <strong>WhatsApp:</strong> {company.whatsapp}
              </div>
              <div style={{ display: 'flex', gap: '3mm', marginTop: '0.3mm' }}>
                <span><strong>Tel:</strong> {company.phone}</span>
                <span><strong>Email:</strong> {company.email}</span>
              </div>
            </div>
          </div>
          
          {/* Right: Order Number */}
          <div style={{ textAlign: 'right' }}>
            <h2 style={{ 
              fontSize: `${11 * ordenTituloScale}pt`, 
              fontWeight: 700,
              margin: 0,
              marginBottom: '2mm',
              color: '#2c2c2c',
              lineHeight: 1
            }}>ORDEN DE PEDIDO</h2>
            <div style={{ 
              border: borderMain,
              padding: '2mm 3mm',
              marginBottom: '2mm'
            }}>
              <p style={{ fontSize: `${7 * headerSize}pt`, color: '#666', margin: 0, lineHeight: 1 }}>N° de Orden</p>
              <p style={{ fontSize: `${14 * ordenNumeroScale}pt`, fontWeight: 700, margin: 0, color: '#dc2626', lineHeight: 1.2, marginTop: '0.5mm' }}>
                {order.orderNumber || '---'}
              </p>
            </div>
            <div style={{ fontSize: `${9 * fechaVendedorScale}pt`, color: '#666', lineHeight: 1.4 }}>
              <div><strong>Fecha:</strong> {order.originalOrderDate ? new Date(order.originalOrderDate + 'T12:00:00').toLocaleDateString('es-CO') : new Date().toLocaleDateString('es-CO')}</div>
              <div><strong>Hora:</strong> {order.originalOrderTime || new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}</div>
              <div><strong>Vendedor:</strong> {order.originalVendorName || order.vendorName}</div>
            </div>
          </div>
        </div>

        {/* Client Information - Compacto */}
        <div style={{ 
          marginTop: '2mm',
          padding: '1.5mm 2mm',
          border: borderLight
        }}>
          <div style={{ display: 'flex', gap: '5mm', alignItems: 'baseline', flexWrap: 'wrap' }}>
            <span style={{ fontSize: `${10 * clienteScale}pt`, fontWeight: 700, color: '#2c2c2c' }}>
              {order.clientName || '---'}
            </span>
            <span style={{ fontSize: `${7.5 * clienteScale}pt`, color: '#666' }}>
              <strong>NIT:</strong> {order.clientNit || '---'}
            </span>
            {order.clientAddress && (
              <span style={{ fontSize: `${7.5 * clienteScale}pt`, color: '#666' }}>
                <strong>Dir:</strong> {order.clientAddress}
              </span>
            )}
            {order.clientPhone && (
              <span style={{ fontSize: `${7.5 * clienteScale}pt`, color: '#666' }}>
                <strong>Tel:</strong> {order.clientPhone}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Items Table */}
      <div style={{ marginBottom: '2mm' }}>
        <table style={{ 
          width: '100%', 
          borderCollapse: 'collapse', 
          tableLayout: 'fixed',
          fontSize: `${10 * tableHeaderScale}pt`
        }}>
          <thead>
            <tr>
              {['#', 'Cant', 'Descripción', 'Pinza', 'Lin.', 'DQ', 'G', 'C', 'M', 'Y', 'K', 'Pant.', 'V.U', 'Total'].map((h, i) => (
                <th key={i} style={{ 
                  border: borderMain,
                  borderBottom: borderMain,
                  padding: '1mm 0.5mm', 
                  fontWeight: 700,
                  fontSize: i === 3 || i === 4 || i === 5 || i === 11 ? '6pt' : '9pt',
                  color: i === 7 ? (hasAnyC ? '#0ea5e9' : '#2c2c2c') : 
                         i === 8 ? (hasAnyM ? '#ec4899' : '#2c2c2c') : 
                         i === 9 ? (hasAnyY ? '#eab308' : '#2c2c2c') : 
                         i === 11 ? (hasAnyPantone ? '#f97316' : '#2c2c2c') : 
                         '#2c2c2c',
                  backgroundColor: '#f9f9f9',
                  textAlign: i === 0 || i === 1 || (i >= 2 && i <= 11) ? 'center' : 'right',
                  width: i === 0 ? '5mm' : 
                        i === 1 ? '8mm' : 
                        i === 2 ? '100mm' : 
                        i <= 4 ? '6mm' : 
                        i <= 6 ? '4.5mm' : 
                        i <= 10 ? '4mm' : 
                        i === 11 ? '6mm' : 
                        i === 12 ? '13mm' : '17mm'
                }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayItems.map((item, idx) => (
              <tr key={idx}>
                <td style={{ 
                  border: borderLight,
                  padding: '0.5mm', 
                  textAlign: 'center',
                  fontSize: '7pt',
                  color: '#666'
                }}>{idx + 1}</td>
                <td style={{ 
                  border: borderLight,
                  padding: '0.5mm', 
                  textAlign: 'center',
                  fontSize: '10pt',
                  fontWeight: 600
                }}>{item.quantity > 0 ? item.quantity : ''}</td>
                <td style={{ 
                  border: borderLight,
                  padding: '0.5mm 1.5mm', 
                  fontSize: '8pt',
                  fontWeight: 400,
                  textAlign: 'justify',
                  lineHeight: 1.2
                }}>{item.description}</td>
                <td style={{ 
                  border: borderLight,
                  padding: '0.5mm', 
                  textAlign: 'center',
                  fontSize: '7pt'
                }}>{item.pinza}</td>
                <td style={{ 
                  border: borderLight,
                  padding: '0.5mm', 
                  textAlign: 'center',
                  fontSize: '7pt'
                }}>{item.lineatura}</td>
                <td style={{ 
                  border: borderLight,
                  padding: '0.5mm', 
                  textAlign: 'center',
                  fontSize: '10pt',
                  color: '#7c3aed',
                  fontWeight: 700
                }}>{item.hasDQ ? '✓' : ''}</td>
                <td style={{ 
                  border: borderLight,
                  padding: '0.5mm', 
                  textAlign: 'center',
                  fontSize: '10pt',
                  color: '#666',
                  fontWeight: 700
                }}>{item.hasGrayscale ? '✓' : ''}</td>
                <td style={{ 
                  border: borderLight,
                  padding: '0.5mm', 
                  textAlign: 'center',
                  fontSize: '10pt',
                  color: '#0ea5e9',
                  fontWeight: 700
                }}>{item.hasC ? '✓' : ''}</td>
                <td style={{ 
                  border: borderLight,
                  padding: '0.5mm', 
                  textAlign: 'center',
                  fontSize: '10pt',
                  color: '#ec4899',
                  fontWeight: 700
                }}>{item.hasM ? '✓' : ''}</td>
                <td style={{ 
                  border: borderLight,
                  padding: '0.5mm', 
                  textAlign: 'center',
                  fontSize: '10pt',
                  color: '#eab308',
                  fontWeight: 700
                }}>{item.hasY ? '✓' : ''}</td>
                <td style={{ 
                  border: borderLight,
                  padding: '0.5mm', 
                  textAlign: 'center',
                  fontSize: '10pt',
                  color: '#000',
                  fontWeight: 700
                }}>{item.hasK ? '✓' : ''}</td>
                <td style={{ 
                  border: borderLight,
                  padding: '0.5mm', 
                  textAlign: 'center',
                  fontSize: item.hasPantone ? '10pt' : '7pt',
                  fontWeight: item.hasPantone ? 700 : 600,
                  color: item.hasPantone ? '#f97316' : '#2c2c2c'
                }}>{item.hasPantone ? '✓' : (item.pantoneCode || '')}</td>
                <td style={{ 
                  border: borderLight,
                  padding: '0.5mm 1mm', 
                  textAlign: 'right',
                  fontSize: '9pt'
                }}>{item.unitPrice > 0 ? `$${item.unitPrice.toLocaleString()}` : ''}</td>
                <td style={{ 
                  border: borderLight,
                  padding: '0.5mm 1mm', 
                  textAlign: 'right',
                  fontSize: '9pt',
                  fontWeight: 600
                }}>{item.totalPrice > 0 ? `$${item.totalPrice.toLocaleString()}` : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Warning Note */}
      <div style={{ 
        fontSize: `${6.5 * observacionesScale}pt`, 
        padding: '1mm 1.5mm',
        border: '0.5px solid #fca5a5',
        marginBottom: '2mm',
        color: '#991b1b',
        lineHeight: 1.3
      }}>
        <strong>Nota importante:</strong> Revise montaje, tamaño, sangrados, guías y textos antes de imprimir. 
        Puntograf Digital SAS solo responde por planchas si el error es de la empresa.
      </div>

      {/* Footer Section */}
      <div style={{ display: 'flex', gap: '2mm' }}>
        {/* Left: Observations */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <label style={{ 
            display: 'block', 
            fontWeight: 600, 
            marginBottom: '0.5mm',
            fontSize: `${8 * observacionesScale}pt`,
            color: '#2c2c2c'
          }}>Observaciones</label>
          <div style={{ 
            border: borderMain,
            height: '16mm',
            padding: '1mm',
            fontSize: '12pt',
            fontWeight: 700,
            color: '#dc2626',
            lineHeight: 1.4,
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            wordBreak: 'break-word',
            overflowWrap: 'break-word'
          }}>
            {order.observations}
          </div>
        </div>
        
        {/* Center: Recibido por */}
        <div style={{ width: '50mm' }}>
          <label style={{ 
            display: 'block',
            fontWeight: 600, 
            marginBottom: '0.5mm',
            fontSize: `${8 * observacionesScale}pt`,
            color: '#2c2c2c'
          }}>Recibido por</label>
          <div style={{ 
            border: borderMain,
            height: '16mm',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '1mm'
          }}>
            <div style={{ flex: 1 }}></div>
            <div style={{ 
              borderTop: '0.5px solid #999',
              paddingTop: '1mm',
              fontSize: `${6.5 * observacionesScale}pt`,
              color: '#666',
              textAlign: 'center'
            }}>Firma</div>
          </div>
        </div>

        {/* Right: Totals - alineado con columna Total de la tabla */}
        <div style={{ width: '51mm' }}>
          <div style={{ 
            border: borderMain
          }}>
            <div style={{ 
              padding: '1.5mm',
              borderBottom: borderLight
            }}>
              <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1.5mm',
                gap: '1mm'
              }}>
                <span style={{ fontSize: `${13 * observacionesScale}pt`, fontWeight: 700, color: '#2c2c2c', whiteSpace: 'nowrap' }}>SUBTOTAL:</span>
                <span style={{ 
                  fontSize: `${13 * observacionesScale}pt`, 
                  fontWeight: 700, 
                  color: '#2c2c2c',
                  whiteSpace: 'nowrap',
                  textAlign: 'right'
                }}>{formatCurrency(order.subtotal)}</span>
              </div>
              <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between',
                fontSize: `${8 * observacionesScale}pt`,
                marginBottom: '0.3mm',
                gap: '1mm'
              }}>
                <span style={{ fontWeight: 600, color: '#404040', whiteSpace: 'nowrap' }}>IVA ({order.ivaPercentage}%):</span>
                <span style={{ 
                  fontWeight: 600, 
                  color: '#404040',
                  whiteSpace: 'nowrap',
                  textAlign: 'right'
                }}>{formatCurrency(order.ivaAmount)}</span>
              </div>
            </div>
            <div style={{ 
              padding: '1.2mm 1.5mm',
              borderTop: borderLight,
              backgroundColor: '#f9f9f9'
            }}>
              <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '1mm'
              }}>
                <span style={{ fontSize: `${8 * observacionesScale}pt`, fontWeight: 600, color: '#404040', whiteSpace: 'nowrap' }}>TOTAL:</span>
                <span style={{ 
                  fontSize: `${8 * observacionesScale}pt`, 
                  fontWeight: 600, 
                  color: '#404040',
                  whiteSpace: 'nowrap',
                  textAlign: 'right'
                }}>{formatCurrency(order.total)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
