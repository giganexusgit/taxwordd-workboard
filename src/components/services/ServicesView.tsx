import React, { useState } from 'react';
import { Service } from '../../types';
import { useApp } from '../../context/AppContext';
import { BentoKpiCard } from '../dashboard/BentoKpiCard';
import { ServiceIcon } from './ServiceIcon';
import { ServiceModal } from './ServiceModal';
import { ServiceDetailModal } from './ServiceDetailModal';
import {
  Layers,
  CheckCircle2,
  PauseCircle,
  Search,
  Plus,
  Edit2,
  Trash2,
  Eye,
  Tag,
  RotateCcw,
  X,
  AlertTriangle,
} from 'lucide-react';

export const ServicesView: React.FC = () => {
  const { services, deleteService, currentUser } = useApp();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [viewingService, setViewingService] = useState<Service | null>(null);
  const [deletingService, setDeletingService] = useState<Service | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const canManageServices = currentUser?.role === 'ADMIN';

  // Dynamic summary metrics
  const totalServices = services.length;
  const activeServices = services.filter((s) => s.status === 'ACTIVE').length;
  const inactiveServices = services.filter((s) => s.status === 'INACTIVE').length;

  // Dynamic categories for dropdown
  const categories = Array.from(
    new Set(services.map((s) => s.category).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  // Filtered services
  const filteredServices = services.filter((s) => {
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      const matchName = s.name.toLowerCase().includes(q);
      const matchDesc = s.description && s.description.toLowerCase().includes(q);
      if (!matchName && !matchDesc) return false;
    }
    if (categoryFilter !== 'ALL' && s.category !== categoryFilter) return false;
    if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
    return true;
  });

  const hasActiveFilters =
    search.trim() !== '' || categoryFilter !== 'ALL' || statusFilter !== 'ALL';

  const handleResetFilters = () => {
    setSearch('');
    setCategoryFilter('ALL');
    setStatusFilter('ALL');
  };

  const handleOpenCreate = () => {
    setEditingService(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (service: Service) => {
    setEditingService(service);
    setIsModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingService) return;
    setIsDeleting(true);
    await deleteService(deletingService.id);
    setIsDeleting(false);
    setDeletingService(null);
  };

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <BentoKpiCard
          id="kpi-total-services"
          label="Total Services"
          value={totalServices}
          subtext="Configured service offerings"
          icon={Layers}
          colorScheme="blue"
          onClick={() => setStatusFilter('ALL')}
        />
        <BentoKpiCard
          id="kpi-active-services"
          label="Active Services"
          value={activeServices}
          subtext="Currently offered to clients"
          icon={CheckCircle2}
          colorScheme="emerald"
          onClick={() => setStatusFilter('ACTIVE')}
        />
        <BentoKpiCard
          id="kpi-inactive-services"
          label="Inactive Services"
          value={inactiveServices}
          subtext="Paused or archived services"
          icon={PauseCircle}
          colorScheme="slate"
          onClick={() => setStatusFilter('INACTIVE')}
        />
      </div>

      {/* Search, Filters & Add Service Bar */}
      <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="input-service-search"
            type="text"
            placeholder="Search services by name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-8 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50/50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium text-slate-800 placeholder-slate-400"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Category Dropdown Filter */}
          <select
            id="select-service-category-filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer"
          >
            <option value="ALL">All Categories ({services.length})</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat} ({services.filter((s) => s.category === cat).length})
              </option>
            ))}
          </select>

          {/* Status Dropdown Filter */}
          <select
            id="select-service-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer"
          >
            <option value="ALL">Status: All ({totalServices})</option>
            <option value="ACTIVE">Active ({activeServices})</option>
            <option value="INACTIVE">Inactive ({inactiveServices})</option>
          </select>

          {/* Reset Filters */}
          {hasActiveFilters && (
            <button
              id="btn-reset-service-filters"
              type="button"
              onClick={handleResetFilters}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}

          {/* Add Service Button */}
          {canManageServices && (
            <button
              id="btn-add-service"
              type="button"
              onClick={handleOpenCreate}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-semibold text-xs shadow-xs transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Service</span>
            </button>
          )}
        </div>
      </div>

      {/* Services 3-Column Grid or Empty State */}
      {filteredServices.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-slate-200/80 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
            <Layers className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-800 mb-1">No services found</h3>
          <p className="text-xs text-slate-500 max-w-sm mb-4">
            {hasActiveFilters
              ? 'No services match your active search and filters.'
              : 'Get started by adding your first service offering.'}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          ) : canManageServices ? (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Service</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Service Name</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Description</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-center">Sub-services</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredServices.map((srv) => {
                  const isActive = srv.status === 'ACTIVE';
                  const subCount = srv.subServices.length;

                  return (
                    <tr key={srv.id} className="hover:bg-slate-50/70 transition-colors group">
                      {/* Service Name */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5 min-w-[180px]">
                          <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                            <ServiceIcon icon={srv.icon} className="w-4 h-4" />
                          </div>
                          <span className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors truncate max-w-[220px]">
                            {srv.name}
                          </span>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                          <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{srv.category}</span>
                        </span>
                      </td>

                      {/* Description */}
                      <td className="py-3 px-3 max-w-[280px]">
                        {srv.description ? (
                          <p className="text-xs text-slate-600 truncate" title={srv.description}>
                            {srv.description}
                          </p>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">
                            No description provided
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full border ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isActive ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      {/* Sub-services Count */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                          {subCount} {subCount === 1 ? 'sub-service' : 'sub-services'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingService(srv)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                            title="View Service"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>

                          {canManageServices && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(srv)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                title="Edit Service"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => setDeletingService(srv)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Delete Service"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Service Modal */}
      <ServiceModal
        service={editingService}
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingService(null);
        }}
      />

      {/* View Service Detail Modal */}
      <ServiceDetailModal
        service={viewingService}
        isOpen={!!viewingService}
        onClose={() => setViewingService(null)}
        onEdit={(srv) => handleOpenEdit(srv)}
      />

      {/* Delete Service Confirmation Modal */}
      {deletingService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div
            id="modal-delete-service"
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Delete Service</h2>
              <button
                type="button"
                onClick={() => setDeletingService(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200/70 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Are you sure you want to delete this service?
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    This action cannot be undone.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <ServiceIcon icon={deletingService.icon} className="w-4 h-4" />
                </div>
                <span className="font-bold text-slate-800 truncate">
                  {deletingService.name}
                </span>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setDeletingService(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="btn-confirm-delete-service"
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDelete}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  {isDeleting ? 'Deleting...' : 'Delete Service'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

