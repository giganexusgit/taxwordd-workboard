import React, { useState, useRef, useEffect } from 'react';
import {
  Plus,
  CheckSquare,
  UserPlus,
  PackagePlus,
  FilePlus2,
  ListPlus,
  SlidersHorizontal,
} from 'lucide-react';

export interface QuickActionsFABProps {
  onCreateTask?: () => void;
  onAddCustomer: () => void;
  onAddProduct: () => void;
  onCreateInvoice: () => void;
  onAddAnotherItem: () => void;
  onCustomizeFields: () => void;
}

export const QuickActionsFAB: React.FC<QuickActionsFABProps> = ({
  onCreateTask,
  onAddCustomer,
  onAddProduct,
  onCreateInvoice,
  onAddAnotherItem,
  onCustomizeFields,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const actions = [
    ...(onCreateTask
      ? [
          {
            id: 'quick-create-task',
            title: 'Create Task',
            subtitle: 'Assign a new deliverable to a team member',
            icon: CheckSquare,
            iconBg: 'bg-sky-50 text-sky-600',
            onClick: onCreateTask,
          },
        ]
      : []),
    {
      id: 'quick-add-customer',
      title: 'Add Customer',
      subtitle: 'Create a new party / client account',
      icon: UserPlus,
      iconBg: 'bg-blue-50 text-blue-600',
      onClick: onAddCustomer,
    },
    {
      id: 'quick-add-product',
      title: 'Add Product',
      subtitle: 'Add a service or product with HSN & GST',
      icon: PackagePlus,
      iconBg: 'bg-emerald-50 text-emerald-600',
      onClick: onAddProduct,
    },
    {
      id: 'quick-create-invoice',
      title: 'Create New Invoice',
      subtitle: 'Start a new tax invoice with auto-number',
      icon: FilePlus2,
      iconBg: 'bg-indigo-50 text-indigo-600',
      onClick: onCreateInvoice,
    },
    {
      id: 'quick-add-item',
      title: 'Add Another Item',
      subtitle: 'Append a new line item row to invoice',
      icon: ListPlus,
      iconBg: 'bg-amber-50 text-amber-600',
      onClick: onAddAnotherItem,
    },
    {
      id: 'quick-customize-fields',
      title: 'Customize Fields',
      subtitle: 'Configure dynamic custom invoice fields',
      icon: SlidersHorizontal,
      iconBg: 'bg-violet-50 text-violet-600',
      onClick: onCustomizeFields,
    },
  ];

  return (
    <div
      ref={containerRef}
      className="fixed bottom-5 right-5 z-50 flex flex-col items-end pointer-events-none"
    >
      {/* Quick Actions Menu */}
      {isOpen && (
        <div
          role="menu"
          aria-label="Quick Actions"
          className="mb-3 w-[calc(100vw-2.5rem)] max-w-xs sm:w-80 rounded-2xl bg-white border border-slate-200/90 shadow-2xl overflow-hidden transition-all duration-200 origin-bottom-right pointer-events-auto animate-in fade-in zoom-in-95"
        >
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Quick Actions
            </p>
          </div>
          <div className="p-1.5 divide-y divide-slate-100/70">
            {actions.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  id={item.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsOpen(false);
                    item.onClick();
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer group"
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.iconBg}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{item.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Floating Blue + Action Button */}
      <button
        id="quick-actions-fab"
        type="button"
        aria-label={isOpen ? 'Close quick actions menu' : 'Open quick actions menu'}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        onClick={() => setIsOpen((prev) => !prev)}
        className="pointer-events-auto w-14 h-14 rounded-full bg-blue-600 hover:bg-blue-700 active:scale-95 text-white shadow-xl shadow-blue-600/30 flex items-center justify-center transition-all duration-200 cursor-pointer focus:outline-hidden focus:ring-4 focus:ring-blue-500/30"
      >
        <Plus
          className={`w-6 h-6 transition-transform duration-200 ${
            isOpen ? 'rotate-45' : 'rotate-0'
          }`}
        />
      </button>
    </div>
  );
};
