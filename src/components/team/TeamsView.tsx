import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Team, User } from '../../types';
import { TeamModal } from './TeamModal';
import {
  Users2,
  Plus,
  Search,
  Edit2,
  Trash2,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ArrowRight,
  Layers,
  Briefcase,
  X,
  Users,
} from 'lucide-react';

interface TeamsViewProps {
  onSwitchToEmployees?: () => void;
}

const COLOR_CLASSES: Record<string, { badge: string; border: string; bg: string; dot: string }> = {
  blue: {
    badge: 'bg-blue-50 text-blue-700 border-blue-200/80',
    border: 'hover:border-blue-300',
    bg: 'bg-blue-500',
    dot: 'bg-blue-500',
  },
  indigo: {
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    border: 'hover:border-indigo-300',
    bg: 'bg-indigo-500',
    dot: 'bg-indigo-500',
  },
  emerald: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    border: 'hover:border-emerald-300',
    bg: 'bg-emerald-500',
    dot: 'bg-emerald-500',
  },
  violet: {
    badge: 'bg-violet-50 text-violet-700 border-violet-200/80',
    border: 'hover:border-violet-300',
    bg: 'bg-violet-500',
    dot: 'bg-violet-500',
  },
  amber: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200/80',
    border: 'hover:border-amber-300',
    bg: 'bg-amber-500',
    dot: 'bg-amber-500',
  },
  rose: {
    badge: 'bg-rose-50 text-rose-700 border-rose-200/80',
    border: 'hover:border-rose-300',
    bg: 'bg-rose-500',
    dot: 'bg-rose-500',
  },
  cyan: {
    badge: 'bg-cyan-50 text-cyan-700 border-cyan-200/80',
    border: 'hover:border-cyan-300',
    bg: 'bg-cyan-500',
    dot: 'bg-cyan-500',
  },
};

export const TeamsView: React.FC<TeamsViewProps> = ({ onSwitchToEmployees }) => {
  const { teams, users, tasks, currentUser, deleteTeam, navigateTo } = useApp();

  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const canManage = currentUser?.role === 'ADMIN' || currentUser?.role === 'MANAGER';
  const targetTasksRoute = currentUser?.role === 'ADMIN' ? '/admin/tasks' : '/manager/tasks';
  const targetTeamRoute = currentUser?.role === 'ADMIN' ? '/admin/team' : '/manager/team';

  // Unique departments for filter
  const departments = Array.from(
    new Set(teams.map((t) => t.department).filter(Boolean) as string[])
  );

  // Filtered teams
  const filteredTeams = teams.filter((t) => {
    if (departmentFilter !== 'ALL' && t.department !== departmentFilter) {
      return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      const matchName = t.name.toLowerCase().includes(q);
      const matchDept = t.department && t.department.toLowerCase().includes(q);
      const matchLead = t.leadName && t.leadName.toLowerCase().includes(q);
      const matchDesc = t.description && t.description.toLowerCase().includes(q);
      // match member names
      const matchMembers = t.memberIds.some((mid) => {
        const u = users.find((user) => user.id === mid);
        return u && u.name.toLowerCase().includes(q);
      });
      if (!matchName && !matchDept && !matchLead && !matchDesc && !matchMembers) {
        return false;
      }
    }
    return true;
  });

  // Calculate summary metrics
  const totalTeams = teams.length;
  const uniqueMembersInTeams = new Set(teams.flatMap((t) => t.memberIds)).size;

  const handleOpenCreate = () => {
    setEditingTeam(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (team: Team) => {
    setEditingTeam(team);
    setIsModalOpen(true);
  };

  const handleDeleteTeam = async (id: string) => {
    await deleteTeam(id);
    setConfirmDeleteId(null);
  };

  return (
    <div className="space-y-4">
      {/* Tab Navigation: Employees vs Teams */}
      <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100/90 border border-slate-200/60">
          <button
            onClick={() => {
              if (onSwitchToEmployees) {
                onSwitchToEmployees();
              } else {
                navigateTo(targetTeamRoute);
              }
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/50 transition-all cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-slate-500" />
            <span>All Staff ({users.length})</span>
          </button>

          <button
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-blue-700 shadow-xs transition-all cursor-default"
          >
            <Users2 className="w-3.5 h-3.5 text-blue-600" />
            <span>Teams & Pods ({totalTeams})</span>
          </button>
        </div>

        {canManage && (
          <button
            id="btn-create-team-top"
            onClick={handleOpenCreate}
            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-semibold text-xs shadow-xs transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Team</span>
          </button>
        )}
      </div>

      {/* Search, Filter & Actions Toolbar */}
      <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="input-team-filter-search"
            type="text"
            placeholder="Search teams by name, lead, member, or department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-8 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50/50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium text-slate-800 placeholder-slate-400"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {departments.length > 0 && (
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer"
            >
              <option value="ALL">All Departments ({totalTeams})</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          )}

          <div className="text-xs text-slate-500 font-medium px-2 py-1 bg-slate-50 rounded-xl border border-slate-100">
            <strong>{uniqueMembersInTeams}</strong> staff in teams
          </div>
        </div>
      </div>

      {/* Teams Grid or Empty State */}
      {filteredTeams.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-slate-200/80 text-center flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
            <Users2 className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900 mb-1">
            {teams.length === 0 ? 'No functional teams created yet' : 'No teams match your search'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mb-5 leading-relaxed">
            {teams.length === 0
              ? 'Organize your staff into specialized client pods or functional departments (e.g., GST Team, Direct Tax Pod, Audit & Assurance, Accounting) to streamline ownership and workloads.'
              : 'Try clearing your search keyword or department filter to see all teams.'}
          </p>

          {teams.length === 0 ? (
            canManage && (
              <button
                onClick={handleOpenCreate}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create First Team</span>
              </button>
            )
          ) : (
            <button
              onClick={() => {
                setSearch('');
                setDepartmentFilter('ALL');
              }}
              className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4 whitespace-nowrap">Team Name</th>
                  <th className="py-3 px-3 whitespace-nowrap">Department &amp; Members</th>
                  <th className="py-3 px-3 whitespace-nowrap">Description</th>
                  <th className="py-3 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3 px-3 whitespace-nowrap min-w-[120px]">Progress</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Active Tasks</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Deliverables</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTeams.map((team) => {
                  const colorMeta = COLOR_CLASSES[team.color || 'blue'] || COLOR_CLASSES.blue;

                  const memberUsers = team.memberIds
                    .map((id) => users.find((u) => u.id === id))
                    .filter(Boolean) as User[];

                  const leadUser = team.leadId
                    ? users.find((u) => u.id === team.leadId)
                    : null;

                  const teamMemberIds = new Set(team.memberIds);
                  const teamTasks = tasks.filter((t) => t.assignedEmployeeId && teamMemberIds.has(t.assignedEmployeeId));
                  const totalTeamTasks = teamTasks.length;
                  const activeTasks = teamTasks.filter((t) => t.status !== 'DONE').length;
                  const completedTasks = teamTasks.filter((t) => t.status === 'DONE').length;
                  const blockedTasks = teamTasks.filter((t) => t.status === 'BLOCKED').length;
                  const pct = totalTeamTasks > 0 ? Math.round((completedTasks / totalTeamTasks) * 100) : 0;

                  return (
                    <tr key={team.id} className="hover:bg-slate-50/70 transition-colors group">
                      {/* Team Name & Lead */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5 min-w-[140px]">
                          <span className={`w-2.5 h-2.5 rounded-full ${colorMeta.dot} shrink-0`} />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors truncate">
                              {team.name}
                            </p>
                            <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                              <ShieldCheck className="w-3 h-3 text-blue-600 shrink-0" />
                              <span>{leadUser ? `Lead: ${leadUser.name}` : 'No designated lead'}</span>
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Department & Members */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1.5">
                          {team.department ? (
                            <span
                              className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-md text-[10px] font-bold border ${colorMeta.badge}`}
                            >
                              {team.department}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">General</span>
                          )}
                          <div className="flex items-center gap-1.5">
                            {memberUsers.length === 0 ? (
                              <span className="text-[11px] text-slate-400 italic">No members</span>
                            ) : (
                              <>
                                <div className="flex items-center -space-x-1.5">
                                  {memberUsers.slice(0, 4).map((m) => (
                                    <div
                                      key={m.id}
                                      title={`${m.name} (${m.role})`}
                                      className="w-6 h-6 rounded-full bg-slate-200 border-2 border-white flex items-center justify-center text-[10px] font-bold text-slate-700 shadow-2xs"
                                    >
                                      {m.initials || m.name.slice(0, 2).toUpperCase()}
                                    </div>
                                  ))}
                                  {memberUsers.length > 4 && (
                                    <div className="w-6 h-6 rounded-full bg-slate-100 border-2 border-white flex items-center justify-center text-[9px] font-bold text-slate-600 shadow-2xs">
                                      +{memberUsers.length - 4}
                                    </div>
                                  )}
                                </div>
                                <span className="text-[11px] font-medium text-slate-500">
                                  ({memberUsers.length})
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Description */}
                      <td className="py-3 px-3 max-w-[180px]">
                        {team.description ? (
                          <p className="text-xs text-slate-600 truncate" title={team.description}>
                            {team.description}
                          </p>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">
                            Specialized functional pod for client deliverables
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                            memberUsers.length > 0
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                              : 'bg-slate-100 text-slate-600 border-slate-200/80'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              memberUsers.length > 0 ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                          {memberUsers.length > 0 ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      {/* Progress */}
                      <td className="py-3 px-3">
                        <div className="w-32">
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <span className="font-bold text-slate-900">{pct}%</span>
                            <span className="text-slate-400">({completedTasks}/{totalTeamTasks})</span>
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
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold text-[11px]">
                            {activeTasks}
                          </span>
                          {blockedTasks > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 font-bold text-[10px] border border-orange-200/80">
                              {blockedTasks} blocked
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Deliverables Count */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <button
                          onClick={() => navigateTo(targetTasksRoute, { search: team.name })}
                          className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                          title="View Team Tasks"
                        >
                          <span>{totalTeamTasks}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            onClick={() => navigateTo(targetTasksRoute, { search: team.name })}
                            className="px-2 py-1 rounded-lg text-[11px] font-bold text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                            title="View Team Tasks"
                          >
                            View
                          </button>

                          {canManage && (
                            <>
                              <button
                                onClick={() => handleOpenEdit(team)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                title="Edit Team"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>

                              {confirmDeleteId === team.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    onClick={() => handleDeleteTeam(team.id)}
                                    className="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] shadow-xs cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-1.5 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] cursor-pointer"
                                  >
                                    ✕
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteId(team.id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Delete Team"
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

      {/* Team Create / Edit Modal */}
      <TeamModal
        isOpen={isModalOpen}
        team={editingTeam}
        onClose={() => {
          setIsModalOpen(false);
          setEditingTeam(null);
        }}
      />
    </div>
  );
};
