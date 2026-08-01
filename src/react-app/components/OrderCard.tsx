import { Calendar, User, Edit2, Trash2 } from 'lucide-react';

interface OrderCardProps {
  orderNumber: string;
  clientName: string;
  vendorName: string;
  date: string;
  time: string;
  totalItems: number;
  onEdit: () => void;
  onDelete: () => void;
}

export default function OrderCard({
  orderNumber,
  clientName,
  vendorName,
  date,
  time,
  totalItems,
  onEdit,
  onDelete,
}: OrderCardProps) {
  return (
    <div className="bg-white rounded-lg shadow-md hover:shadow-xl transition-all duration-200 border border-gray-200 hover:border-blue-400 p-5">
      <div className="flex justify-between items-start mb-4">
        <div>
          <h3 className="text-lg font-bold text-gray-900">{orderNumber}</h3>
          <p className="text-gray-600 mt-1">{clientName}</p>
        </div>
        <div className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-sm font-medium">
          {totalItems} {totalItems === 1 ? 'ítem' : 'ítems'}
        </div>
      </div>
      
      <div className="space-y-2 text-sm text-gray-600 mb-4">
        <div className="flex items-center space-x-2">
          <User className="w-4 h-4 text-gray-400" />
          <span>{vendorName}</span>
        </div>
        <div className="flex items-center space-x-2">
          <Calendar className="w-4 h-4 text-gray-400" />
          <span>{date} - {time}</span>
        </div>
      </div>

      <div className="flex space-x-2 pt-3 border-t border-gray-200">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          className="flex-1 flex items-center justify-center space-x-2 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md transition-colors text-sm font-medium"
        >
          <Edit2 className="w-4 h-4" />
          <span>Editar</span>
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="flex-1 flex items-center justify-center space-x-2 px-3 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md transition-colors text-sm font-medium"
        >
          <Trash2 className="w-4 h-4" />
          <span>Eliminar</span>
        </button>
      </div>
    </div>
  );
}
