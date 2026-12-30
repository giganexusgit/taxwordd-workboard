import React, { useState, useRef } from 'react';
import { Project, ProjectStatus } from '../../types';
import { useApp } from '../../context/AppContext';
import { ProjectStatusBadge } from '../ui/StatusBadge';
import { ProjectDetailModal } from './ProjectDetailModal';
import { projectService } from '../../services/projectService';
import { downloadCsvFile, parseCsvText } from '../../utils/csvUtils';
import {
  FolderKanban,
  Plus,
  Edit2,
  Trash2,
  Search,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Briefcase,
  Layers,
  ArrowRight,
  X,
  MessageCircle,
  Download,
  Upload,
} from 'lucide-react';
import { getLocalDateString } from '../../utils/dateUtils';

interface ProjectListProps {
  onOpenCreateProject: () => void;
  onOpenEditProject: (project: Project) => void;
}

export const ProjectList: React.FC<ProjectListProps> = ({
  onOpenCreateProject,
  onOpenEditProject,
}) => {
  const { projects, tasks, deleteProject, navigateTo, currentUser, showToast } = useApp();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [viewingProject, setViewingProject] = useState<Project | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number | 'ALL'>(12);

  const todayStr = getLocalDateString();
  const canManageProjects = currentUser?.role === 'ADMIN';

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      showToast('Nothing to Export', 'No parties match the current filters.', 'info');
      return;
    }

    const headers = [
      'Party Name',
      'Client / Group',
      'Status',
      'Company Name',
      'GSTIN',
      'State',
      'Billing Address',
      'WhatsApp Number',
      'Description',
    ];

    const rows = filtered.map((p) => [
      p.projectName,
      p.clientName,
      p.status,
      p.companyName || '',
      p.gstin || '',
      p.state || '',
      p.billingAddress || '',
      p.whatsappNumber || '',
      p.description || '',
    ]);

    downloadCsvFile(`taxworldd-parties-${todayStr}.csv`, headers, rows);
    showToast('CSV Exported', `Exported ${filtered.length} ${filtered.length === 1 ? 'party' : 'parties'} to CSV.`, 'success');
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !currentUser) return;

    setImportingCsv(true);
    try {
      const text = await file.text();
      const parsed = parseCsvText(text);
      if (parsed.length < 2) {
        showToast('Import Failed', 'CSV file must include a header row and at least one party row.', 'error');
        return;
      }

      const normalizeHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');
      const headerKeys = parsed[0].map(normalizeHeader);

      const findCol = (candidates: string[]) =>
        headerKeys.findIndex((h) => candidates.includes(h));

      const nameIdx = findCol(['partyname', 'projectname', 'name', 'party']);
      if (nameIdx === -1) {
        showToast('Import Failed', 'CSV must contain a "Party Name" column.', 'error');
        return;
      }

      const groupIdx = findCol(['clientgroup', 'clientname', 'group', 'client']);
      const statusIdx = findCol(['status']);
      const companyIdx = findCol(['companyname', 'company']);
      const gstinIdx = findCol(['gstin', 'gst']);
      const stateIdx = findCol(['state']);
      const addressIdx = findCol(['billingaddress', 'address']);
      const phoneIdx = findCol(['whatsappnumber', 'whatsapp', 'contactnumber', 'phone', 'mobile']);
      const descIdx = findCol(['description', 'desc', 'notes']);

      const validStatuses: ProjectStatus[] = ['ACTIVE', 'COMPLETED', 'ON_HOLD', 'ARCHIVED'];
      const existingNames = new Set(projects.map((p) => p.projectName.trim().toLowerCase()));

      let createdCount = 0;
      let skippedCount = 0;
      let failedCount = 0;

      for (let i = 1; i < parsed.length; i++) {
        const row = parsed[i];
        const partyName = (row[nameIdx] || '').trim();
        if (!partyName) {
          skippedCount++;
          continue;
        }

        if (existingNames.has(partyName.toLowerCase())) {
          skippedCount++;
          continue;
        }

        const rawStatus = statusIdx >= 0 ? (row[statusIdx] || '').trim().toUpperCase() : 'ACTIVE';
        const status: ProjectStatus = validStatuses.includes(rawStatus as ProjectStatus)
          ? (rawStatus as ProjectStatus)
          : 'ACTIVE';

        const clientName = (groupIdx >= 0 ? row[groupIdx] : '')?.trim() || 'Group A';

        const res = await projectService.createProject(
          {
            projectName: partyName,
            clientName,
            status,
            companyName: companyIdx >= 0 ? row[companyIdx]?.trim() : undefined,
            gstin: gstinIdx >= 0 ? row[gstinIdx]?.trim() : undefined,
            state: stateIdx >= 0 ? row[stateIdx]?.trim() : undefined,
            billingAddress: addressIdx >= 0 ? row[addressIdx]?.trim() : undefined,
            whatsappNumber: phoneIdx >= 0 ? row[phoneIdx]?.trim() : undefined,
            description: descIdx >= 0 ? row[descIdx]?.trim() : undefined,
          },
          currentUser
        );

        if (res.success) {
          existingNames.add(partyName.toLowerCase());
          createdCount++;
        } else {
          failedCount++;
        }
      }

      if (createdCount > 0) {
        const details = [
          `${createdCount} imported`,
          skippedCount > 0 ? `${skippedCount} skipped` : '',
          failedCount > 0 ? `${failedCount} failed` : '',
        ]
          .filter(Boolean)
          .join(', ');
        showToast('CSV Import Complete', details, 'success');
      } else {
        showToast(
          'No Parties Imported',
          skippedCount > 0
            ? `${skippedCount} row(s) skipped (blank or already exist).`
            : 'Failed to import parties from CSV.',
          failedCount > 0 ? 'error' : 'info'
        );
      }
    } catch {
      showToast('Import Failed', 'Unable to read the selected CSV file.', 'error');
    } finally {
      setImportingCsv(false);
    }
  };

  // Filtered projects
  const filtered = projects.filter((p) => {
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      const match =
        p.projectName.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q));
      if (!match) return false;
    }
    if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
    if (groupFilter !== 'ALL' && p.clientName !== groupFilter) return false;
    return true;
  });

  // Calculate pagination
  const totalItems = filtered.length;
  const itemsPerPage = pageSize === 'ALL' ? totalItems || 1 : pageSize;
  const totalPages = pageSize === 'ALL' ? 1 : Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const validPage = Math.min(currentPage, totalPages);
  const startIndex = (validPage - 1) * (pageSize === 'ALL' ? totalItems : pageSize);
  const paginatedProjects = pageSize === 'ALL' ? filtered : filtered.slice(startIndex, startIndex + pageSize);

  // Status counts for quick filters
  const counts = {
    ALL: projects.length,
    ACTIVE: projects.filter((p) => p.status === 'ACTIVE').length,
    COMPLETED: projects.filter((p) => p.status === 'COMPLETED').length,
    ON_HOLD: projects.filter((p) => p.status === 'ON_HOLD').length,
    ARCHIVED: projects.filter((p) => p.status === 'ARCHIVED').length,
  };

  return (
    <div className="space-y-4">
      {/* Search & Actions Bar */}
      <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="input-project-search"
            type="text"
            placeholder="Search parties, clients, or descriptions..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-9 pr-8 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50/50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium text-slate-800 placeholder-slate-400"
          />
          {search && (
            <button
              onClick={() => {
                setSearch('');
                setCurrentPage(1);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Group Dropdown Filter */}
          <div className="flex items-center gap-1.5">
            <select
              id="select-project-group-filter"
              value={groupFilter}
              onChange={(e) => {
                setGroupFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer"
            >
              <option value="ALL">All Groups ({projects.length})</option>
              <option value="Group A">Group A ({projects.filter((p) => p.clientName === 'Group A').length})</option>
              <option value="Group B">Group B ({projects.filter((p) => p.clientName === 'Group B').length})</option>
              <option value="Group C">Group C ({projects.filter((p) => p.clientName === 'Group C').length})</option>
              <option value="Group D">Group D ({projects.filter((p) => p.clientName === 'Group D').length})</option>
            </select>
          </div>

          {/* Status Dropdown */}
          <div className="flex items-center gap-1.5">
            <select
              id="select-project-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer"
            >
              <option value="ALL">All Statuses ({counts.ALL})</option>
              <option value="ACTIVE">Active ({counts.ACTIVE})</option>
              <option value="COMPLETED">Completed ({counts.COMPLETED})</option>
              <option value="ON_HOLD">On Hold ({counts.ON_HOLD})</option>
              <option value="ARCHIVED">Archived ({counts.ARCHIVED})</option>
            </select>
          </div>

          {canManageProjects && (
            <>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleImportCsv}
                className="hidden"
              />
              <button
                id="btn-import-parties-csv"
                type="button"
                disabled={importingCsv}
                onClick={() => csvInputRef.current?.click()}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50 text-slate-700 font-semibold text-xs shadow-xs transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                title="Import parties from a CSV file"
              >
                <Upload className="w-3.5 h-3.5 text-slate-500" />
                <span>{importingCsv ? 'Importing...' : 'Import CSV'}</span>
              </button>
            </>
          )}

          <button
            id="btn-export-parties-csv"
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-700 font-semibold text-xs shadow-xs transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            title="Export filtered parties to CSV"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>

          {canManageProjects && (
            <button
              id="btn-add-project"
              onClick={onOpenCreateProject}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-semibold text-xs shadow-xs transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Party</span>
            </button>
          )}
        </div>
      </div>

      {/* Projects Grid or Empty State */}
      {paginatedProjects.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-slate-200/80 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
            <FolderKanban className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-800 mb-1">No parties found</h3>
          <p className="text-xs text-slate-500 max-w-sm mb-4">
            {search || statusFilter !== 'ALL' || groupFilter !== 'ALL'
              ? 'No parties match your active search and filters.'
              : 'Get started by creating your first party or client account.'}
          </p>
          {(search || statusFilter !== 'ALL' || groupFilter !== 'ALL') ? (
            <button
              onClick={() => {
                setSearch('');
                setStatusFilter('ALL');
                setGroupFilter('ALL');
                setCurrentPage(1);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors"
            >
              Clear Filters
            </button>
          ) : canManageProjects ? (
            <button
              onClick={onOpenCreateProject}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Party</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Party Name</th>
                  <th className="py-3 px-3">Client / Group</th>
                  <th className="py-3 px-3">Description</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 min-w-[140px]">Progress</th>
                  <th className="py-3 px-3 text-center">Active Tasks</th>
                  <th className="py-3 px-3 text-center">Deliverables</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedProjects.map((proj) => {
                  const projTasks = tasks.filter((t) => t.projectId === proj.id);
                  const total = projTasks.length;
                  const completed = projTasks.filter((t) => t.status === 'DONE').length;
                  const overdue = projTasks.filter((t) => t.dueDate && t.dueDate < todayStr && t.status !== 'DONE').length;
                  const dueToday = projTasks.filter((t) => t.dueDate && t.dueDate === todayStr && t.status !== 'DONE').length;
                  const blocked = projTasks.filter((t) => t.status === 'BLOCKED').length;
                  const activeDeliverables = total - completed;
                  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

                  return (
                    <tr key={proj.id} className="hover:bg-slate-50/70 transition-colors group">
                      {/* Party Name */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5 min-w-[180px]">
                          <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                            <FolderKanban className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors truncate max-w-[220px]">
                              {proj.projectName}
                            </p>
                            {proj.whatsappNumber && (
                              <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-0.5">
                                <MessageCircle className="w-3 h-3 text-emerald-600 shrink-0" />
                                <span>{proj.whatsappNumber}</span>
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Client / Group */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                          <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{proj.clientName}</span>
                        </span>
                      </td>

                      {/* Description */}
                      <td className="py-3 px-3 max-w-[240px]">
                        {proj.description ? (
                          <p className="text-xs text-slate-600 truncate" title={proj.description}>
                            {proj.description}
                          </p>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">No description provided</span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <ProjectStatusBadge status={proj.status} />
                      </td>

                      {/* Completion Progress */}
                      <td className="py-3 px-3">
                        <div className="w-32">
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <span className="font-bold text-slate-900">{pct}%</span>
                            <span className="text-slate-400">({completed}/{total})</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                pct === 100
                                  ? 'bg-emerald-500'
                                  : pct >= 50
                                  ? 'bg-blue-600'
                                  : pct > 0
                                  ? 'bg-blue-500'
                                  : 'bg-slate-200'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Active Tasks */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex flex-col items-center gap-1">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                            {activeDeliverables}
                          </span>
                          {(overdue > 0 || dueToday > 0 || blocked > 0) && (
                            <div className="flex items-center gap-1 text-[10px]">
                              {overdue > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 font-bold border border-rose-200/80" title={`${overdue} overdue`}>
                                  {overdue} overdue
                                </span>
                              )}
                              {dueToday > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-bold border border-amber-200/80" title={`${dueToday} due today`}>
                                  {dueToday} today
                                </span>
                              )}
                              {blocked > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 font-bold border border-orange-200/80" title={`${blocked} blocked`}>
                                  {blocked} blocked
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Deliverables Count */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <button
                          onClick={() => {
                            const targetRoute = currentUser?.role === 'ADMIN' ? '/admin/tasks' : '/manager/tasks';
                            navigateTo(targetRoute, { projectId: proj.id, status: 'ALL' });
                          }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                          title="View Deliverables"
                        >
                          <span>{total}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingProject(proj)}
                            className="px-2 py-1 rounded-lg text-[11px] font-bold text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                            title="View Party Details"
                          >
                            View
                          </button>

                          {canManageProjects && (
                            <>
                              <button
                                onClick={() => onOpenEditProject(proj)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                title="Edit Party"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>

                              {confirmDeleteId === proj.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    onClick={async () => {
                                      await deleteProject(proj.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] transition-colors shadow-xs cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] transition-colors cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteId(proj.id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Delete Party"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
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

      {/* Pagination Footer */}
      {filtered.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>Showing</span>
            <span className="font-bold text-slate-900">
              {totalItems === 0 ? 0 : startIndex + 1}–{Math.min(startIndex + (pageSize === 'ALL' ? totalItems : pageSize), totalItems)}
            </span>
            <span>of</span>
            <span className="font-bold text-slate-900">{totalItems}</span>
            <span>parties</span>

            <div className="ml-2 flex items-center gap-1.5">
              <span className="text-slate-300">|</span>
              <span className="text-slate-500 font-medium">Per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  const val = e.target.value === 'ALL' ? 'ALL' : Number(e.target.value);
                  setPageSize(val);
                  setCurrentPage(1);
                }}
                className="px-2 py-0.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500 cursor-pointer"
              >
                <option value={12}>12</option>
                <option value={24}>24</option>
                <option value={48}>48</option>
                <option value={84}>84 (All)</option>
                <option value="ALL">All</option>
              </select>
            </div>
          </div>

          {pageSize !== 'ALL' && totalPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                disabled={validPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600 transition-colors"
                title="Previous Page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2.5 font-semibold text-slate-700">
                Page {validPage} of {totalPages}
              </span>
              <button
                disabled={validPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600 transition-colors"
                title="Next Page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
      {/* Party Detail Popup */}
      <ProjectDetailModal
        project={viewingProject}
        tasks={tasks}
        canManage={canManageProjects}
        onClose={() => setViewingProject(null)}
        onEdit={(proj) => onOpenEditProject(proj)}
        onViewDeliverables={(proj) => {
          const targetRoute = currentUser?.role === 'ADMIN' ? '/admin/tasks' : '/manager/tasks';
          navigateTo(targetRoute, { projectId: proj.id, status: 'ALL' });
        }}
      />
    </div>
  );
};

