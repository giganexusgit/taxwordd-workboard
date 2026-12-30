import React from 'react';
import { Project, Task } from '../../types';
import { ProjectStatusBadge } from '../ui/StatusBadge';
import {
  X,
  FolderKanban,
  Briefcase,
  MessageCircle,
  MapPin,
  FileText,
  Mail,
  ArrowRight,
  Edit2,
} from 'lucide-react';

interface ProjectDetailModalProps {
  project: Project | null;
  tasks: Task[];
  canManage: boolean;
  onClose: () => void;
  onEdit: (project: Project) => void;
  onViewDeliverables: (project: Project) => void;
}

export const ProjectDetailModal: React.FC<ProjectDetailModalProps> = ({
  project,
  tasks,
  canManage,
  onClose,
  onEdit,
  onViewDeliverables,
}) => {
  if (!project) return null;

  const projTasks = tasks.filter((t) => t.projectId === project.id);
  const total = projTasks.length;
  const completed = projTasks.filter((t) => t.status === 'DONE').length;
  const active = total - completed;
  const blocked = projTasks.filter((t) => t.status === 'BLOCKED').length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        id="modal-project-detail"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-slate-900 truncate">
                  {project.projectName}
                </h2>
                <ProjectStatusBadge status={project.status} />
              </div>
              {project.companyName && project.companyName !== project.projectName && (
                <p className="text-xs text-slate-500 truncate mt-0.5">{project.companyName}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 text-xs overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Client / Group
              </p>
              <p className="font-semibold text-slate-800 mt-1 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{project.clientName}</span>
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                GSTIN
              </p>
              <p className="font-semibold text-slate-800 mt-1 font-mono">
                {project.gstin || <span className="text-slate-400 font-sans italic">Not provided</span>}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                WhatsApp / Contact
              </p>
              <p className="font-semibold text-slate-800 mt-1 flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  {project.whatsappNumber || project.contactNumber || (
                    <span className="text-slate-400 italic font-normal">Not provided</span>
                  )}
                </span>
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                State
              </p>
              <p className="font-semibold text-slate-800 mt-1 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  {project.state || (
                    <span className="text-slate-400 italic font-normal">Not specified</span>
                  )}
                </span>
              </p>
            </div>
          </div>

          {project.email && (
            <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Email Address
              </p>
              <p className="font-semibold text-slate-800 mt-1 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{project.email}</span>
              </p>
            </div>
          )}

          {project.billingAddress && (
            <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Billing Address
              </p>
              <p className="text-slate-700 mt-1 leading-relaxed">{project.billingAddress}</p>
            </div>
          )}

          <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-100">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <FileText className="w-3 h-3" />
              <span>Scope / Description</span>
            </p>
            <p className="text-slate-700 mt-1 leading-relaxed">
              {project.description || (
                <span className="text-slate-400 italic">No description provided</span>
              )}
            </p>
          </div>

          {/* Deliverables Summary */}
          <div className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-100 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">Deliverables Progress</span>
              <span className="font-bold text-blue-700">
                {pct}% ({completed}/{total})
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white overflow-hidden border border-blue-100">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center gap-4 text-[11px] text-slate-600 pt-0.5">
              <span>
                Active: <strong className="text-slate-900">{active}</strong>
              </span>
              <span>
                Completed: <strong className="text-emerald-700">{completed}</strong>
              </span>
              <span>
                Blocked: <strong className="text-orange-600">{blocked}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onViewDeliverables(project);
            }}
            className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <span>View Deliverables ({total})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-2">
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(project);
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
