import React, { useState } from 'react';
import { X, Check } from 'lucide-react';

interface ActionModalProps {
  isOpen: boolean;
  title: string;
  actionType: 'ACKNOWLEDGE' | 'RESOLVE';
  onClose: () => void;
  onSubmit: (note: string) => void;
}

export const ActionModal: React.FC<ActionModalProps> = ({
  isOpen,
  title,
  actionType,
  onClose,
  onSubmit,
}) => {
  const [note, setNote] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    onSubmit(note.trim());
    setNote('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden border border-slate-200">
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
          <h3 className="font-bold text-slate-800 text-sm">{title}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Ghi chú xử lý kỹ thuật viên <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                actionType === 'ACKNOWLEDGE'
                  ? 'Ví dụ: Đã tiếp nhận cảnh báo, đang đến kiểm tra dàn lạnh buồng đông...'
                  : 'Ví dụ: Đã kiểm tra và đóng kín cửa kho, nhiệt độ hạ về mức an toàn.'
              }
              className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Hủy
            </button>
            <button
              type="submit"
              className={`px-4 py-1.5 text-xs font-semibold text-white rounded-lg inline-flex items-center space-x-1 shadow-sm ${
                actionType === 'ACKNOWLEDGE' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              <span>Xác nhận lưu</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
