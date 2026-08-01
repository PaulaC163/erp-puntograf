import { useState, useEffect, useCallback } from 'react';
import { FileText, Plus, Printer, Trash2, Users } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QuotationForm from '@/react-app/components/QuotationForm';
import AddClientModal from '@/react-app/components/AddClientModal';

export default function Cotizaciones() {
  const [quotations, setQuotations] = useState<any[]>([]);
  const [showQuotationForm, setShowQuotationForm] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState<any>(null);
  const [companySettings, setCompanySettings] = useState<any>(null);
  const [showAddClientModal, setShowAddClientModal] = useState(false);

  useEffect(() => {
    loadQuotations();
    loadSettings();
  }, []);

  const loadQuotations = async () => {
    try {
      const response = await fetch('/api/quotations');
      if (response.ok) {
        const data = await response.json();
        setQuotations(data);
      }
    } catch (error) {
      console.error('Error loading quotations:', error);
    }
  };

  const loadSettings = async () => {
    try {
      const response = await fetch('/api/settings');
      if (response.ok) {
        const data = await response.json();
        setCompanySettings(data);
      }
    } catch (error) {
      console.error('Error loading settings:', error);
    }
  };

  const deleteQuotation = async (id: number, quotationNumber: string) => {
    if (!confirm(`¿Está seguro de eliminar la cotización ${quotationNumber}?`)) {
      return;
    }

    try {
      const response = await fetch(`/api/quotations/${id}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        alert('Cotización eliminada exitosamente');
        loadQuotations();
      } else {
        const error = await response.json();
        alert(`Error al eliminar: ${error.error}`);
      }
    } catch (error) {
      console.error('Error deleting quotation:', error);
      alert('Error de conexión al eliminar la cotización');
    }
  };

  const formatDate = useCallback((dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('es-CO', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  }, []);

  const formatCurrency = useCallback((amount: number) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0,
    }).format(amount);
  }, []);

  const getImageBase64 = async (url: string): Promise<string> => {
    try {
      const response = await fetch(url, { 
        mode: 'cors',
        cache: 'force-cache'
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const blob = await response.blob();
      
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = reader.result as string;
          resolve(result);
        };
        reader.onerror = () => {
          reject(new Error('Failed to read image'));
        };
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      console.error('Error loading image:', error);
      throw error;
    }
  };

  const generateQuotationPDF = async (quotationData: any) => {
    const doc = new jsPDF('p', 'mm', 'letter');
    
    // Logo
    if (companySettings?.logo_url) {
      try {
        let logoUrl = companySettings.logo_url;
        if (logoUrl.startsWith('/api/logo/')) {
          logoUrl = `${window.location.origin}${logoUrl}`;
        }
        const logoBase64 = await getImageBase64(logoUrl);
        const format = logoBase64.includes('data:image/png') ? 'PNG' : 'JPEG';
        doc.addImage(logoBase64, format, 14, 10, 25, 25);
      } catch (error) {
        console.error('Failed to load logo:', error);
      }
    }

    // Company info
    const companyName = companySettings?.company_name || 'PUNTOGRAF DIGITAL SAS';
    const companyNit = companySettings?.nit || '901.033.034-7';
    const companyPhone = companySettings?.phone || '3212007033';
    const companyAddress = companySettings?.address || 'Bogotá, Colombia';

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(companyName, 42, 16);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`NIT: ${companyNit}`, 42, 22);
    doc.text(`Tel: ${companyPhone}`, 42, 27);
    doc.text(companyAddress, 42, 32);

    // Title
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('COTIZACIÓN', 105, 48, { align: 'center' });

    // Quotation info - Right side at logo height
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('No. Cotización:', 130, 16);
    doc.setFont('helvetica', 'normal');
    doc.text(quotationData.quotation_number, 168, 16);

    doc.setFont('helvetica', 'bold');
    doc.text('Fecha:', 130, 22);
    doc.setFont('helvetica', 'normal');
    doc.text(new Date(quotationData.quotation_date).toLocaleDateString('es-CO'), 168, 22);

    doc.setFont('helvetica', 'bold');
    doc.text('Válida hasta:', 130, 28);
    doc.setFont('helvetica', 'normal');
    doc.text(new Date(quotationData.valid_until).toLocaleDateString('es-CO'), 168, 28);

    if (quotationData.vendor_name) {
      doc.setFont('helvetica', 'bold');
      doc.text('Vendedor:', 130, 34);
      doc.setFont('helvetica', 'normal');
      doc.text(quotationData.vendor_name, 168, 34);
    }

    // Client info
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('CLIENTE:', 14, 64);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(quotationData.client_name, 14, 70);
    doc.text(`NIT: ${quotationData.client_nit || ''}`, 14, 76);
    if (quotationData.client_phone) {
      doc.text(`Tel: ${quotationData.client_phone}`, 14, 82);
    }
    if (quotationData.client_address) {
      doc.text(quotationData.client_address, 14, 88);
    }

    // Items table
    const tableData = quotationData.items.map((item: any, index: number) => [
      index + 1,
      item.description,
      item.quantity.toLocaleString('es-CO'),
      item.unit_price.toLocaleString('es-CO'),
      item.total_price.toLocaleString('es-CO')
    ]);

    autoTable(doc, {
      startY: 96,
      head: [['No.', 'DESCRIPCIÓN', 'CANTIDAD', 'VALOR UNITARIO', 'VALOR TOTAL']],
      body: tableData,
      headStyles: {
        fillColor: [68, 114, 196],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center'
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 12 },
        1: { halign: 'left', cellWidth: 80 },
        2: { halign: 'right', cellWidth: 25 },
        3: { halign: 'right', cellWidth: 35 },
        4: { halign: 'right', cellWidth: 35 }
      },
      styles: {
        fontSize: 9,
        cellPadding: 3
      }
    });

    const finalY = (doc as any).lastAutoTable.finalY + 10;

    // Totals
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('SUBTOTAL:', 140, finalY);
    doc.setFont('helvetica', 'normal');
    doc.text(`$${quotationData.subtotal.toLocaleString('es-CO')}`, 190, finalY, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.text(`IVA (${quotationData.iva_percentage}%):`, 140, finalY + 6);
    doc.setFont('helvetica', 'normal');
    doc.text(`$${quotationData.iva_amount.toLocaleString('es-CO')}`, 190, finalY + 6, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('TOTAL:', 140, finalY + 14);
    doc.text(`$${quotationData.total.toLocaleString('es-CO')}`, 190, finalY + 14, { align: 'right' });

    // Observations
    if (quotationData.observations) {
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.text('OBSERVACIONES:', 14, finalY + 24);
      doc.setFont('helvetica', 'normal');
      const splitText = doc.splitTextToSize(quotationData.observations, 180);
      doc.text(splitText, 14, finalY + 30);
    }

    // Footer
    doc.setFontSize(8);
    doc.setFont('helvetica', 'italic');
    doc.text('Esta cotización es válida por 30 días desde la fecha de emisión', 105, 260, { align: 'center' });

    doc.save(`${quotationData.quotation_number}_${quotationData.client_name.replace(/\s+/g, '_')}.pdf`);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="bg-orange-600 p-3 rounded-lg">
                <FileText className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-3xl font-bold text-gray-900">Cotizaciones</h2>
                <p className="text-sm text-gray-600">Gestiona cotizaciones para clientes</p>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-lg shadow-md p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">Mis Cotizaciones</h3>
              <div className="flex items-center space-x-3">
                <button 
                  onClick={() => setShowAddClientModal(true)}
                  className="flex items-center space-x-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
                >
                  <Users className="w-5 h-5" />
                  <span>Nuevo Cliente</span>
                </button>
                <button 
                  onClick={() => setShowQuotationForm(true)}
                  className="flex items-center space-x-2 px-6 py-3 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors font-medium"
                >
                  <Plus className="w-5 h-5" />
                  <span>Nueva Cotización</span>
                </button>
              </div>
            </div>
          </div>

          {quotations.length > 0 ? (
            <div className="bg-white rounded-lg shadow-md overflow-hidden">
              <table className="w-full">
                <thead className="bg-orange-600 text-white">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-semibold">No. Cotización</th>
                    <th className="px-4 py-3 text-left text-sm font-semibold">Fecha</th>
                    <th className="px-4 py-3 text-left text-sm font-semibold">Cliente</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">Total</th>
                    <th className="px-4 py-3 text-center text-sm font-semibold">Estado</th>
                    <th className="px-4 py-3 text-center text-sm font-semibold">Válida hasta</th>
                    <th className="px-4 py-3 text-center text-sm font-semibold">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {quotations.map(quotation => (
                    <tr key={quotation.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono font-semibold text-orange-600">{quotation.quotation_number}</td>
                      <td className="px-4 py-3 text-gray-700">{formatDate(quotation.quotation_date)}</td>
                      <td className="px-4 py-3 text-gray-900">{quotation.client_name}</td>
                      <td className="px-4 py-3 text-right font-bold text-green-700">{formatCurrency(quotation.total)}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          quotation.status === 'approved' ? 'bg-green-100 text-green-700' :
                          quotation.status === 'rejected' ? 'bg-red-100 text-red-700' :
                          quotation.status === 'pdf' ? 'bg-blue-100 text-blue-700' :
                          quotation.status === 'guardada' ? 'bg-gray-100 text-gray-700' :
                          'bg-yellow-100 text-yellow-700'
                        }`}>
                          {quotation.status === 'approved' ? 'Aprobada' :
                           quotation.status === 'rejected' ? 'Rechazada' : 
                           quotation.status === 'pdf' ? 'PDF' :
                           quotation.status === 'guardada' ? 'Guardada' : 'Pendiente'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-gray-600">{formatDate(quotation.valid_until)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center space-x-2">
                          <button
                            onClick={async () => {
                              const response = await fetch(`/api/quotations/${quotation.id}`);
                              if (response.ok) {
                                const data = await response.json();
                                setEditingQuotation(data);
                                setShowQuotationForm(true);
                              }
                            }}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Editar"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            onClick={async () => {
                              const response = await fetch(`/api/quotations/${quotation.id}`);
                              if (response.ok) {
                                const data = await response.json();
                                generateQuotationPDF(data);
                              }
                            }}
                            className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                            title="Descargar PDF"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => deleteQuotation(quotation.id, quotation.quotation_number)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Eliminar"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow-md p-12 text-center">
              <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-gray-900 mb-2">No hay cotizaciones</h3>
              <p className="text-gray-600 mb-6">Crea tu primera cotización para comenzar</p>
              <p className="text-sm text-gray-500">El consecutivo inicia en: COT-1000</p>
            </div>
          )}
        </div>

        {/* Add Client Modal */}
        <AddClientModal
          isOpen={showAddClientModal}
          onClose={() => setShowAddClientModal(false)}
          onSuccess={() => {
            setShowAddClientModal(false);
          }}
        />

        {/* Quotation Form Modal */}
        {showQuotationForm && (
          <QuotationForm
            onClose={() => {
              setShowQuotationForm(false);
              setEditingQuotation(null);
            }}
            onSave={() => {
              loadQuotations();
              setShowQuotationForm(false);
              setEditingQuotation(null);
            }}
            editingQuotation={editingQuotation}
          />
        )}
      </div>
    </div>
  );
}
