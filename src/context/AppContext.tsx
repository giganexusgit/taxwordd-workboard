import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { User, Task, Project, Team, Service, CustomFieldConfig, Invoice, InvoicePayment, InvoiceFollowUp, InvoiceSettings, TaskActivity, Notification, TaskStatus, TaskPriority, ProjectStatus, UserRole, QuickFilterType } from '../types';
import { formatLocalDateDisplay, getLocalDateString } from '../utils/dateUtils';
import { storageService } from '../services/storageService';
import { authService, LoginResult } from '../services/authService';
import { supabase, isSupabaseConfigured } from '../services/supabaseClient';
import { taskService } from '../services/taskService';
import { userService } from '../services/userService';
import { projectService } from '../services/projectService';
import { teamService, CreateTeamPayload } from '../services/teamService';
import { serviceService, CreateServicePayload } from '../services/serviceService';
import { customFieldService } from '../services/customFieldService';
import {
  invoiceService,
  CreateInvoicePayload,
  RecordPaymentPayload,
  CreateFollowUpPayload,
} from '../services/invoiceService';
import { notificationService } from '../services/notificationService';
import {
  mapUserRowToUser,
  mapProjectRowToProject,
  mapTaskRowToTask,
  mapNotificationRowToNotification,
  mapActivityRowToActivity,
} from '../services/supabaseDb';
import { invoiceApi } from '../services/invoiceApi';
import {
  normalizeTaskAssignment,
  mergeTaskWithTimestamp,
  isTaskAssignedToUser,
} from '../utils/identityUtils';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
}

interface AppContextType {
  currentUser: User | null;
  users: User[];
  projects: Project[];
  teams: Team[];
  services: Service[];
  customFieldConfigs: CustomFieldConfig[];
  invoices: Invoice[];
  invoicePayments: InvoicePayment[];
  invoiceFollowUps: InvoiceFollowUp[];
  invoiceSettings: InvoiceSettings;
  tasks: Task[];
  activities: TaskActivity[];
  notifications: Notification[];
  unreadNotificationCount: number;
  toasts: ToastMessage[];
  activeRoute: string;
  selectedTaskId: string | null;
  taskFilterState: {
    status?: TaskStatus | 'ALL';
    priority?: TaskPriority | 'ALL';
    employeeId?: string;
    projectId?: string;
    quickFilter?: QuickFilterType;
    search?: string;
    dueDate?: string;
    invoiceTab?: string;
    invoiceId?: string;
  };

  // Database Connection Health
  dbStatus: 'CHECKING' | 'CONNECTED' | 'SCHEMA_PENDING' | 'DISCONNECTED' | 'OFFLINE_MODE';
  dbStatusMessage?: string;
  refreshDbStatus: () => Promise<void>;

  // Actions
  login: (userId: string, pin: string) => Promise<LoginResult>;
  signInWithEmail: (email: string, password: string) => Promise<LoginResult>;
  signUpWithEmail: (data: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    department?: string;
  }) => Promise<LoginResult>;
  logout: () => Promise<void>;
  switchUser: (userId: string) => Promise<void>;
  navigateTo: (route: string, filterParams?: Record<string, any>) => void;
  openTaskDetail: (taskId: string) => void;
  closeTaskDetail: () => void;
  setTaskFilterState: React.Dispatch<React.SetStateAction<any>>;
  showToast: (
    title: string,
    message?: string,
    type?: 'success' | 'error' | 'info' | 'warning',
    action?: { label: string; onClick: () => void },
    duration?: number
  ) => void;
  dismissToast: (id: string) => void;

  // Task Actions
  createTask: (data: {
    title: string;
    description?: string;
    projectId?: string;
    assignedEmployeeId?: string;
    priority?: TaskPriority;
    dueDate?: string;
    nextAction?: string;
    notes?: string;
    referenceLink?: string;
    estimatedEffort?: string;
    expectedCompletionDate?: string;
    attachments?: any[];
  }) => Promise<{ success: boolean; message: string; task?: Task }>;

  employeeUpdateTask: (
    taskId: string,
    updates: {
      status?: TaskStatus;
      progress?: number;
      blocker?: string;
      nextAction?: string;
      notes?: string;
      expectedCompletionDate?: string;
    }
  ) => Promise<{ success: boolean; message: string; task?: Task }>;

  updateTaskMetadata: (
    taskId: string,
    updates: Partial<Omit<Task, 'id' | 'createdAt'>>
  ) => Promise<{ success: boolean; message: string; task?: Task }>;

  deleteTask: (taskId: string) => Promise<{ success: boolean; message: string }>;

  // User Actions
  createUser: (data: {
    name: string;
    email: string;
    role: UserRole;
    pin: string;
    department?: string;
    active?: boolean;
  }) => Promise<{ success: boolean; message?: string }>;

  updateUser: (
    userId: string,
    updates: Partial<Omit<User, 'id' | 'createdAt'>>
  ) => Promise<{ success: boolean; message: string; user?: User }>;
  toggleUserActive: (userId: string) => Promise<{ success: boolean; message: string }>;
  resetUserPin: (userId: string, newPin: string) => Promise<{ success: boolean; message: string }>;
  changeUserRole: (userId: string, newRole: UserRole) => Promise<{ success: boolean; message: string; user?: User }>;
  deleteUser: (userId: string) => Promise<{ success: boolean; message: string }>;

  // Project Actions
  createProject: (data: {
    projectName: string;
    clientName: string;
    status: ProjectStatus;
    description?: string;
    companyName?: string;
    billingAddress?: string;
    gstin?: string;
    state?: string;
    whatsappNumber?: string;
  }) => Promise<{ success: boolean; message: string; project?: Project }>;

  updateProject: (
    id: string,
    updates: Partial<Omit<Project, 'id' | 'createdAt'>>
  ) => Promise<{ success: boolean; message: string }>;

  deleteProject: (id: string) => Promise<{ success: boolean; message: string }>;

  // Team Actions
  createTeam: (data: CreateTeamPayload) => Promise<{ success: boolean; message: string; team?: Team }>;
  updateTeam: (id: string, updates: Partial<Team>) => Promise<{ success: boolean; message: string }>;
  deleteTeam: (id: string) => Promise<{ success: boolean; message: string }>;

  // Service Actions
  createService: (data: CreateServicePayload) => Promise<{ success: boolean; message: string; service?: Service }>;
  updateService: (id: string, updates: Partial<Service>) => Promise<{ success: boolean; message: string }>;
  deleteService: (id: string) => Promise<{ success: boolean; message: string }>;

  // Invoice Actions
  createInvoice: (data: CreateInvoicePayload) => Promise<{ success: boolean; message: string; data?: Invoice }>;
  updateInvoice: (id: string, data: CreateInvoicePayload) => Promise<{ success: boolean; message: string; data?: Invoice }>;
  cancelInvoice: (id: string) => Promise<{ success: boolean; message: string }>;
  recordInvoicePayment: (data: RecordPaymentPayload) => Promise<{ success: boolean; message: string; data?: InvoicePayment }>;
  createInvoiceFollowUp: (data: CreateFollowUpPayload) => Promise<{ success: boolean; message: string; data?: InvoiceFollowUp }>;
  updateInvoiceFollowUp: (id: string, updates: Partial<InvoiceFollowUp>) => Promise<{ success: boolean; message: string }>;
  deleteInvoiceFollowUp: (id: string) => Promise<{ success: boolean; message: string }>;
  saveInvoiceSettings: (settings: InvoiceSettings) => Promise<{ success: boolean; message: string }>;

  saveCustomFieldConfigs: (
    configs: CustomFieldConfig[]
  ) => Promise<{ success: boolean; message: string; configs?: CustomFieldConfig[] }>;

  // Notification Actions
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  clearNotifications: (readOnly?: boolean) => Promise<void>;

  // System Actions
  resetToDemoData: () => void;
}

const getInitialRoute = (): string => {
  try {
    if (typeof window !== 'undefined') {
      if (window.location.hash && window.location.hash.startsWith('#/')) {
        return window.location.hash.substring(1);
      }
      const saved = localStorage.getItem('gnt_active_route');
      if (saved && saved.startsWith('/')) {
        return saved;
      }
    }
  } catch (e) {
    console.warn('Failed reading initial route', e);
  }
  return '/login';
};

const getDefaultRouteForRole = (role: UserRole): string => {
  if (role === 'ADMIN') return '/admin/dashboard';
  if (role === 'MANAGER') return '/manager/dashboard';
  return '/employee/tasks';
};

const getAuthorizedRoute = (route: string, user: User | null): string => {
  if (!user) return '/login';
  if (!route || route === '/login') return getDefaultRouteForRole(user.role);

  // Validate role-based routes
  if (user.role === 'EMPLOYEE') {
    if (route.startsWith('/admin') || route.startsWith('/manager')) {
      return '/employee/tasks';
    }
  } else if (user.role === 'MANAGER') {
    if (route.startsWith('/admin')) {
      return '/manager/dashboard';
    }
  }
  return route;
};

const AppContext = createContext<AppContextType | null>(null);

// Maps notification type → toast style
const getToastTypeForNotifType = (
  type: string
): 'success' | 'error' | 'info' | 'warning' => {
  if (type === 'COMPLETED') return 'success';
  if (type === 'BLOCKED') return 'error';
  if (type === 'OVERDUE' || type === 'DUE_TODAY' || type === 'PERIOD_CLOSING') return 'warning';
  return 'info';
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  // Initialize from localStorage cache for instant first render,
  // then immediately overridden by Supabase sync on mount.
  const [users, setUsers] = useState<User[]>(() => storageService.getUsers());
  const [projects, setProjects] = useState<Project[]>(() => storageService.getProjects());
  const [teams, setTeams] = useState<Team[]>(() => storageService.getTeams());
  const [services, setServices] = useState<Service[]>(() => storageService.getServices());
  const [customFieldConfigs, setCustomFieldConfigs] = useState<CustomFieldConfig[]>(() => storageService.getCustomFieldConfigs());
  const [invoices, setInvoices] = useState<Invoice[]>(() => storageService.getInvoices());
  const [invoicePayments, setInvoicePayments] = useState<InvoicePayment[]>(() => storageService.getInvoicePayments());
  const [invoiceFollowUps, setInvoiceFollowUps] = useState<InvoiceFollowUp[]>(() => storageService.getInvoiceFollowUps());
  const [invoiceSettings, setInvoiceSettings] = useState<InvoiceSettings>(() => storageService.getInvoiceSettings());
  const [tasks, setTasks] = useState<Task[]>(() => storageService.getTasks());
  const [activities, setActivities] = useState<TaskActivity[]>(() => storageService.getActivities());
  const [notifications, setNotifications] = useState<Notification[]>(() => storageService.getNotifications());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [activeRoute, setActiveRoute] = useState<string>(() => getInitialRoute());
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskFilterState, setTaskFilterState] = useState<any>(() => ({
    status: 'ALL',
    priority: 'ALL',
    quickFilter: 'all',
    search: '',
    dueDate: '',
  }));

  // Database Connection State
  const [dbStatus, setDbStatus] = useState<'CHECKING' | 'CONNECTED' | 'SCHEMA_PENDING' | 'DISCONNECTED' | 'OFFLINE_MODE'>(
    () => (!isSupabaseConfigured ? 'OFFLINE_MODE' : 'CHECKING')
  );
  const [dbStatusMessage, setDbStatusMessage] = useState<string>('');

  const refreshDbStatus = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setDbStatus('OFFLINE_MODE');
      setDbStatusMessage('Running in offline / local storage mode');
      return;
    }
    try {
      const { testSupabaseConnection } = await import('../services/supabaseClient');
      const res = await testSupabaseConnection();
      if (
        res.error?.includes('schema') ||
        res.error?.includes('table') ||
        res.error?.includes('42P01') ||
        res.error?.includes('PGRST205') ||
        res.error?.includes('does not exist') ||
        res.error?.includes('schema cache')
      ) {
        setDbStatus('SCHEMA_PENDING');
        setDbStatusMessage('Connected to Supabase, but database tables need to be created using supabase_schema.sql.');
      } else if (res.connected) {
        setDbStatus('CONNECTED');
        setDbStatusMessage('Connected to Supabase cloud database.');
      } else {
        setDbStatus('DISCONNECTED');
        setDbStatusMessage(res.error || 'Cannot connect to Supabase database.');
      }
    } catch (e: any) {
      setDbStatus('DISCONNECTED');
      setDbStatusMessage(e?.message || 'Connection check failed');
    }
  }, []);

  // Tracks notification IDs already seen by the current user to detect new ones
  const prevNotifIdsRef = useRef<Set<string>>(new Set());
  const prevUserIdRef = useRef<string | null>(null);
  const currentUserRef = useRef<User | null>(null);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const updateRoute = useCallback((newRoute: string) => {
    setActiveRoute(newRoute);
    try {
      localStorage.setItem('gnt_active_route', newRoute);
      if (typeof window !== 'undefined' && window.location.hash !== `#${newRoute}`) {
        window.history.replaceState(null, '', `#${newRoute}`);
      }
    } catch { }
  }, []);

  const refreshAllState = useCallback(async () => {
    await notificationService.syncOverdueNotifications();
    const allUsers = storageService.getUsers();
    const allProjects = storageService.getProjects();
    const allTeams = storageService.getTeams();
    const allServices = storageService.getServices();
    const allCustomFieldConfigs = storageService.getCustomFieldConfigs();
    const allInvoices = storageService.getInvoices();
    const allInvoicePayments = storageService.getInvoicePayments();
    const allInvoiceFollowUps = storageService.getInvoiceFollowUps();
    const currInvoiceSettings = storageService.getInvoiceSettings();
    const allTasks = storageService.getTasks();
    const allActivities = storageService.getActivities();
    const allNotifs = storageService.getNotifications();
    const curr = await authService.getCurrentUser();

    setUsers(allUsers);
    setProjects(allProjects);
    setTeams(allTeams);
    setServices(allServices);
    setCustomFieldConfigs(allCustomFieldConfigs);
    setInvoices(allInvoices);
    setInvoicePayments(allInvoicePayments);
    setInvoiceFollowUps(allInvoiceFollowUps);
    setInvoiceSettings(currInvoiceSettings);
    setTasks(allTasks);
    setActivities(allActivities);
    setNotifications(allNotifs);
    setCurrentUser(curr);
    currentUserRef.current = curr;

    // If Admin is already logged in on a new tab without a sessionStorage invoice token,
    // authenticate via Supabase Auth JWT (if present) or request token from sibling tab.
    if (isSupabaseConfigured && curr?.role === 'ADMIN' && !invoiceApi.hasValidToken()) {
      invoiceApi.authenticate(curr.id).then((ok) => {
        if (ok) {
          storageService.syncWithSupabase();
        } else if (typeof BroadcastChannel !== 'undefined') {
          const bc = new BroadcastChannel('ledgerline:invoice-token-sync');
          bc.postMessage({ type: 'REQUEST_TOKEN', userId: curr.id });
          bc.close();
        }
      });
    }

    // ── Live popup toast for new notifications ──────────────────────────────
    if (curr) {
      const userNotifs = allNotifs.filter((n) => n.userId === curr.id && !n.read);
      const isSameUser = prevUserIdRef.current === curr.id;
      const prevIds = prevNotifIdsRef.current;

      if (isSameUser && prevIds.size > 0) {
        // Find notifications that weren't in the previous snapshot
        const newOnes = userNotifs.filter((n) => !prevIds.has(n.id));
        if (newOnes.length > 0) {
          setToasts((prev) => {
            const additions: ToastMessage[] = newOnes.map((n) => ({
              id: `toast-notif-${n.id}`,
              type: getToastTypeForNotifType(n.type),
              title: n.title,
              message: n.message,
              duration: 7000,
            }));
            // Deduplicate: skip if toast for this notif already queued
            const existingIds = new Set(prev.map((t) => t.id));
            return [...prev, ...additions.filter((a) => !existingIds.has(a.id))];
          });
        }
      }

      prevUserIdRef.current = curr.id;
      prevNotifIdsRef.current = new Set(userNotifs.map((n) => n.id));
    } else {
      prevUserIdRef.current = null;
      prevNotifIdsRef.current = new Set();
    }
    // ────────────────────────────────────────────────────────────────────────

    if (curr) {
      setActiveRoute((prev) => {
        const target = prev && prev !== '/login' ? prev : getInitialRoute();
        const authorized = getAuthorizedRoute(target, curr);
        try {
          localStorage.setItem('gnt_active_route', authorized);
          if (typeof window !== 'undefined' && window.location.hash !== `#${authorized}`) {
            window.history.replaceState(null, '', `#${authorized}`);
          }
        } catch { }
        return authorized;
      });
    } else {
      setActiveRoute('/login');
      try {
        localStorage.setItem('gnt_active_route', '/login');
        if (typeof window !== 'undefined' && window.location.hash !== '#/login') {
          window.history.replaceState(null, '', '#/login');
        }
      } catch { }
    }
  }, []);

  useEffect(() => {
    refreshAllState();
    refreshDbStatus();

    // Trigger initial cloud sync with Supabase if configured
    if (isSupabaseConfigured) {
      storageService.syncWithSupabase().then(() => {
        refreshAllState();
        refreshDbStatus();
      });
    }

    const unsubscribe = storageService.subscribe(() => {
      refreshAllState();
    });

    // Handle browser back/forward or hash changes
    const handleHashChange = () => {
      if (typeof window !== 'undefined' && window.location.hash && window.location.hash.startsWith('#/')) {
        const hashRoute = window.location.hash.substring(1);
        setActiveRoute((prev) => {
          if (prev !== hashRoute) {
            try {
              localStorage.setItem('gnt_active_route', hashRoute);
            } catch { }
            return hashRoute;
          }
          return prev;
        });
      }
    };

    window.addEventListener('hashchange', handleHashChange);

    // Fine-grained Real-time Supabase postgres_changes listener
    const channel = isSupabaseConfigured
      ? supabase
          .channel('public:db-sync-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'tasks' }, (payload) => {
        if (!payload.new) return;
        const rawTask = mapTaskRowToTask(payload.new);
        const currentUsers = storageService.getUsers();
        const normalizedTask = normalizeTaskAssignment(rawTask, currentUsers);

        setTasks((prev) => {
          const exists = prev.some((t) => t.id === normalizedTask.id);
          if (exists) {
            return prev.map((t) => (t.id === normalizedTask.id ? mergeTaskWithTimestamp(t, normalizedTask) : t));
          }
          return [normalizedTask, ...prev];
        });

        const stored = storageService.getTasks();
        const idx = stored.findIndex((t) => t.id === normalizedTask.id);
        if (idx >= 0) stored[idx] = mergeTaskWithTimestamp(stored[idx], normalizedTask);
        else stored.unshift(normalizedTask);
        storageService.setTasks(stored, false);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tasks' }, (payload) => {
        if (!payload.new) return;
        const rawTask = mapTaskRowToTask(payload.new);
        const currentUsers = storageService.getUsers();
        const normalizedTask = normalizeTaskAssignment(rawTask, currentUsers);

        setTasks((prev) => {
          const existing = prev.find((t) => t.id === normalizedTask.id);
          if (!existing) return [normalizedTask, ...prev];
          const merged = mergeTaskWithTimestamp(existing, normalizedTask);

          // If status changed by someone else and relevant to current user
          if (existing.status !== normalizedTask.status && currentUserRef.current) {
            const me = currentUserRef.current;
            const isActor = normalizedTask.completedBy === me.name;
            if (!isActor && (me.role === 'ADMIN' || me.role === 'MANAGER' || isTaskAssignedToUser(normalizedTask, me))) {
              showToast(
                `Task Status Updated`,
                `"${normalizedTask.title}" is now ${normalizedTask.status.replace('_', ' ')}`,
                'info',
                {
                  label: 'View',
                  onClick: () => setSelectedTaskId(normalizedTask.id),
                },
                4000
              );
            }
          }
          return prev.map((t) => (t.id === normalizedTask.id ? merged : t));
        });

        const stored = storageService.getTasks();
        const idx = stored.findIndex((t) => t.id === normalizedTask.id);
        if (idx >= 0) {
          stored[idx] = mergeTaskWithTimestamp(stored[idx], normalizedTask);
          storageService.setTasks(stored, false);
        }
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'tasks' }, (payload) => {
        const deletedId = (payload.old as any)?.id;
        if (deletedId) {
          setTasks((prev) => prev.filter((t) => t.id !== deletedId));
          const stored = storageService.getTasks().filter((t) => t.id !== deletedId);
          storageService.setTasks(stored, false);
          setSelectedTaskId((currId) => (currId === deletedId ? null : currId));
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, (payload) => {
        if (payload.eventType === 'DELETE') {
          const deletedId = (payload.old as any)?.id;
          if (deletedId) {
            setUsers((prev) => prev.filter((u) => u.id !== deletedId));
          }
        } else if (payload.new) {
          const user = mapUserRowToUser(payload.new);
          setUsers((prev) => {
            const idx = prev.findIndex((u) => u.id === user.id);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = user;
              return next;
            }
            return [...prev, user];
          });
          if (currentUserRef.current?.id === user.id) {
            setCurrentUser(user);
          }
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, (payload) => {
        if (payload.eventType === 'DELETE') {
          const deletedId = (payload.old as any)?.id;
          if (deletedId) {
            setProjects((prev) => prev.filter((p) => p.id !== deletedId));
          }
        } else if (payload.new) {
          const proj = mapProjectRowToProject(payload.new);
          setProjects((prev) => {
            const idx = prev.findIndex((p) => p.id === proj.id);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = proj;
              return next;
            }
            return [...prev, proj];
          });
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, (payload) => {
        if (payload.eventType === 'DELETE') {
          const deletedId = (payload.old as any)?.id;
          if (deletedId) {
            setNotifications((prev) => prev.filter((n) => n.id !== deletedId));
          }
        } else if (payload.new) {
          const notif = mapNotificationRowToNotification(payload.new);
          setNotifications((prev) => {
            const idx = prev.findIndex((n) => n.id === notif.id);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = notif;
              return next;
            }
            return [notif, ...prev];
          });
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'activities' }, (payload) => {
        if (payload.new) {
          const act = mapActivityRowToActivity(payload.new);
          setActivities((prev) => {
            if (prev.some((a) => a.id === act.id)) return prev;
            return [act, ...prev].slice(0, 200);
          });
        }
      })
      .subscribe()
      : null;

    // Content-free Broadcast listener for cross-browser invoice synchronization
    const invoiceSyncChannel = isSupabaseConfigured
      ? supabase
          .channel('ledgerline:invoice-sync')
          .on('broadcast', { event: 'sync_required' }, () => {
            if (invoiceApi.hasValidToken()) {
              storageService.syncWithSupabase();
            }
          })
          .subscribe()
      : null;

    // Same-origin tab-to-tab token sync (keeps token in sessionStorage, never localStorage)
    const tokenBc =
      isSupabaseConfigured && typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel('ledgerline:invoice-token-sync')
        : null;
    if (tokenBc) {
      tokenBc.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'REQUEST_TOKEN') {
          const active = currentUserRef.current;
          const payload = invoiceApi.getTokenWithExpiry();
          if (active?.role === 'ADMIN' && active.id === msg.userId && payload) {
            tokenBc.postMessage({
              type: 'TOKEN_RESPONSE',
              userId: active.id,
              token: payload.token,
              expiresAt: payload.expiresAt,
            });
          }
        } else if (msg.type === 'TOKEN_RESPONSE') {
          const active = currentUserRef.current;
          if (active?.role === 'ADMIN' && active.id === msg.userId && !invoiceApi.hasValidToken() && msg.token) {
            invoiceApi.setToken(msg.token, msg.expiresAt);
            storageService.syncWithSupabase();
          }
        } else if (msg.type === 'CLEAR_TOKEN') {
          invoiceApi.clearToken();
        }
      };
    }

    // Fast sync when window gains focus or tab becomes visible
    const handleVisibilityOrFocus = () => {
      if (isSupabaseConfigured && typeof document !== 'undefined' && document.visibilityState === 'visible') {
        storageService.syncWithSupabase();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    // Periodic polling heartbeat (every 5 seconds) to guarantee multi-device state consistency
    const pollInterval = isSupabaseConfigured
      ? setInterval(() => {
          storageService.syncWithSupabase();
        }, 5000)
      : null;

    return () => {
      if (pollInterval) clearInterval(pollInterval);
      unsubscribe();
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      if (channel) {
        supabase.removeChannel(channel);
      }
      if (invoiceSyncChannel) {
        supabase.removeChannel(invoiceSyncChannel);
      }
      if (tokenBc) {
        tokenBc.close();
      }
    };
  }, [refreshAllState]);

  const showToast = useCallback(
    (
      title: string,
      message?: string,
      type: 'success' | 'error' | 'info' | 'warning' = 'info',
      action?: { label: string; onClick: () => void },
      duration: number = 4500
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
      setToasts((prev) => [...prev, { id, title, message, type, action, duration }]);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const signInWithEmail = async (email: string, password: string): Promise<LoginResult> => {
    setToasts([]);
    const res = await authService.signInWithEmail(email, password);
    if (res.success && res.user) {
      setCurrentUser(res.user);
      if (res.user.role === 'ADMIN') {
        invoiceApi.authenticate(res.user.id, password).then((ok) => {
          if (ok) storageService.syncWithSupabase();
        });
      }
      updateRoute(getDefaultRouteForRole(res.user.role));
    } else {
      showToast('Authentication Failed', res.errorMessage || 'Invalid email or password', 'error');
    }
    return res;
  };

  const signUpWithEmail = async (data: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    department?: string;
  }): Promise<LoginResult> => {
    setToasts([]);
    const res = await authService.signUpWithEmail(data);
    if (res.success && res.user) {
      setCurrentUser(res.user);
      showToast(
        'Account Created Successfully',
        `Welcome to TAX WORLDD, ${res.user.name}!`,
        'success'
      );
      updateRoute(getDefaultRouteForRole(res.user.role));
    } else {
      showToast('Registration Failed', res.errorMessage || 'Unable to create account', 'error');
    }
    return res;
  };

  const login = async (userId: string, pin: string): Promise<LoginResult> => {
    setToasts([]);
    const res = await authService.login(userId, pin);
    if (res.success && res.user) {
      setCurrentUser(res.user);
      if (res.user.role === 'ADMIN') {
        invoiceApi.authenticate(res.user.id, pin).then((ok) => {
          if (ok) storageService.syncWithSupabase();
        });
      }
      updateRoute(getDefaultRouteForRole(res.user.role));
    } else {
      showToast('Authentication Failed', res.errorMessage || 'Invalid credentials or PIN entered', 'error');
    }
    return res;
  };

  const logout = async () => {
    setToasts([]);
    invoiceApi.clearToken();
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('ledgerline:invoice-token-sync');
      bc.postMessage({ type: 'CLEAR_TOKEN' });
      bc.close();
    }
    await authService.logout();
    setCurrentUser(null);
    updateRoute('/login');
    showToast('Signed Out Successfully', 'Your secure session has ended', 'info');
  };

  const switchUser = async (userId: string) => {
    setToasts([]);
    invoiceApi.clearToken();
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('ledgerline:invoice-token-sync');
      bc.postMessage({ type: 'CLEAR_TOKEN' });
      bc.close();
    }
    const user = await authService.switchUser(userId);
    if (user) {
      setCurrentUser(user);
      showToast(
        'Workspace Role Switched',
        `Now operating as ${user.name} (${user.role})`,
        'info'
      );
      updateRoute(getDefaultRouteForRole(user.role));
    }
  };

  const navigateTo = (route: string, filterParams?: Record<string, any>) => {
    if (filterParams) {
      setTaskFilterState((prev: any) => ({ ...prev, ...filterParams }));
    }
    updateRoute(route);
  };

  const openTaskDetail = (taskId: string) => {
    setSelectedTaskId(taskId);
    if (activeRoute === '/notifications') {
      const defaultTasksRoute = currentUser
        ? getDefaultRouteForRole(currentUser.role)
        : '/employee/tasks';
      updateRoute(defaultTasksRoute);
    }
  };

  const closeTaskDetail = () => {
    setSelectedTaskId(null);
  };

  // Task Actions
  const createTask = async (data: any) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await taskService.createTask(data, currentUser);
    if (res.success && res.task) {
      const created = res.task;
      setTasks((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
      await refreshAllState();
      showToast(
        'Task Created Successfully',
        `"${created.title}" assigned to ${created.assignedEmployeeName}`,
        'success',
        {
          label: 'View Task',
          onClick: () => setSelectedTaskId(created.id),
        }
      );
    } else if (res.success) {
      await refreshAllState();
      showToast('Task Created Successfully', res.message, 'success');
    } else {
      showToast('Task Creation Failed', res.message, 'error');
    }
    return res;
  };

  const employeeUpdateTask = async (taskId: string, updates: any) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };

    const previousTasks = [...tasks];
    const previousTask = tasks.find((t) => t.id === taskId);
    if (!previousTask) return { success: false, message: 'Task not found' };

    // Calculate optimistic updated task
    const todayStr = getLocalDateString();
    const newStatus = updates.status || previousTask.status;
    let newProgress = updates.progress !== undefined ? updates.progress : previousTask.progress;
    let completedAt = previousTask.completedAt;
    let completedBy = previousTask.completedBy;
    let wasOverdue = previousTask.wasOverdue;

    if (newStatus === 'DONE') {
      newProgress = 100;
      if (!completedAt) {
        completedAt = new Date().toISOString();
        completedBy = currentUser.name;
      }
      if (previousTask.dueDate && previousTask.dueDate < todayStr) {
        wasOverdue = true;
      }
    } else if (previousTask.status === 'DONE') {
      completedAt = undefined;
      completedBy = undefined;
      wasOverdue = undefined;
    }

    const optimisticTask: Task = {
      ...previousTask,
      ...updates,
      status: newStatus,
      progress: newProgress,
      blocker: newStatus === 'BLOCKED' ? (updates.blocker ?? previousTask.blocker)?.trim() : undefined,
      nextAction: updates.nextAction !== undefined ? updates.nextAction.trim() : previousTask.nextAction,
      notes: updates.notes !== undefined ? updates.notes.trim() : previousTask.notes,
      expectedCompletionDate: updates.expectedCompletionDate ?? previousTask.expectedCompletionDate,
      completedAt,
      completedBy,
      wasOverdue,
      updatedAt: new Date().toISOString(),
    };

    // Optimistically update local state immediately
    setTasks((prev) => prev.map((t) => (t.id === taskId ? optimisticTask : t)));

    const res = await taskService.employeeUpdateTask(taskId, updates, currentUser);
    if (res.success && res.task) {
      const updated = res.task;
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      if (updated.status === 'DONE' && previousTask.status !== 'DONE') {
        showToast(
          'Deliverable Completed! 🎉',
          `"${updated.title}" marked as Done and ready for review.`,
          'success',
          {
            label: 'View in Delivered',
            onClick: () => {
              setTaskFilterState((prev: any) => ({ ...prev, quickFilter: 'completed' }));
            },
          }
        );
      } else {
        showToast(
          'Task Progress Updated',
          `"${updated.title}" marked as ${updated.status.replace('_', ' ')} (${updated.progress}%)`,
          'success',
          {
            label: 'View Task',
            onClick: () => setSelectedTaskId(updated.id),
          }
        );
      }
    } else {
      // Rollback on failure
      setTasks(previousTasks);
      showToast('Update Failed', res.message || 'Unable to save task updates', 'error');
    }
    return res;
  };

  const updateTaskMetadata = async (taskId: string, updates: any) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };

    const previousTasks = [...tasks];
    const previousTask = tasks.find((t) => t.id === taskId);
    if (!previousTask) return { success: false, message: 'Task not found' };

    const optimisticTask: Task = {
      ...previousTask,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    setTasks((prev) => prev.map((t) => (t.id === taskId ? optimisticTask : t)));

    const res = await taskService.updateTaskMetadata(taskId, updates, currentUser);
    if (res.success && res.task) {
      const updated = res.task;
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      showToast(
        'Task Updated Successfully',
        `Saved modifications to "${updated.title}"`,
        'success',
        {
          label: 'View Task',
          onClick: () => setSelectedTaskId(updated.id),
        }
      );
    } else {
      // Rollback on failure
      setTasks(previousTasks);
      showToast('Update Failed', res.message || 'Unable to save configuration', 'error');
    }
    return res;
  };

  const deleteTask = async (taskId: string) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const targetTask = tasks.find((t) => t.id === taskId);
    const res = await taskService.deleteTask(taskId, currentUser);
    if (res.success) {
      await refreshAllState();
      showToast(
        'Task Deleted Successfully',
        targetTask ? `"${targetTask.title}" was permanently removed from project` : res.message,
        'info'
      );
      if (selectedTaskId === taskId) setSelectedTaskId(null);
    } else {
      showToast('Delete Failed', res.message, 'error');
    }
    return res;
  };

  // User Actions
  const createUser = async (data: any) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await userService.createUser(data, currentUser);
    if (res.success && res.user) {
      showToast(
        'Team Member Added Successfully',
        `Account created for ${res.user.name} with ${res.user.role} role`,
        'success'
      );
    } else if (res.success) {
      showToast('Team Member Added', res.message, 'success');
    } else {
      showToast('Account Creation Failed', res.message, 'error');
    }
    return res;
  };

  const updateUser = async (
    userId: string,
    updates: Partial<Omit<User, 'id' | 'createdAt'>>
  ) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await userService.updateUser(userId, updates, currentUser);
    if (res.success && res.user) {
      showToast('Employee Updated Successfully', res.message, 'success');
      if (currentUser.id === userId) {
        setCurrentUser(res.user);
      }
    } else {
      showToast('Update Failed', res.message, 'error');
    }
    return res;
  };

  const toggleUserActive = async (userId: string) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const targetUser = users.find((u) => u.id === userId);
    const res = await userService.toggleUserActive(userId, currentUser);
    if (res.success) {
      showToast(
        'Account Status Changed',
        targetUser ? `${targetUser.name} is now ${targetUser.active ? 'deactivated' : 'activated'}` : res.message,
        'info'
      );
    } else {
      showToast('Action Prohibited', res.message, 'error');
    }
    return res;
  };

  const resetUserPin = async (userId: string, newPin: string) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const targetUser = users.find((u) => u.id === userId);
    const res = await userService.resetPin(userId, newPin, currentUser);
    if (res.success) {
      await refreshAllState();
      showToast(
        'Security PIN Reset Successfully',
        targetUser ? `PIN updated for ${targetUser.name}` : res.message,
        'success'
      );
    } else {
      showToast('PIN Reset Failed', res.message, 'error');
    }
    return res;
  };

  const changeUserRole = async (userId: string, newRole: UserRole) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await userService.changeUserRole(userId, newRole, currentUser);
    if (res.success) {
      showToast('Role Updated', res.message, 'success');
      // If current user modified their own role, update currentUser state
      if (currentUser.id === userId && res.user) {
        setCurrentUser(res.user);
      }
    } else {
      showToast('Action Prohibited', res.message, 'error');
    }
    return res;
  };

  const deleteUser = async (userId: string) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await userService.deleteUser(userId, currentUser);
    if (res.success) {
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      setTasks(storageService.getTasks());
      showToast('Employee Deleted', res.message, 'success');
      await refreshAllState();
    } else {
      showToast('Delete Failed', res.message, 'error');
    }
    return res;
  };

  // Project Actions
  const createProject = async (data: any) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await projectService.createProject(data, currentUser);
    if (res.success) {
      showToast(
        'Project Created Successfully',
        `"${data.projectName}" registered for client "${data.clientName}"`,
        'success'
      );
    } else {
      showToast('Project Creation Failed', res.message, 'error');
    }
    return res;
  };

  const updateProject = async (id: string, updates: any) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await projectService.updateProject(id, updates, currentUser);
    if (res.success) {
      showToast(
        'Project Updated Successfully',
        res.message || 'Project specifications and timeline saved',
        'success'
      );
    } else {
      showToast('Update Failed', res.message, 'error');
    }
    return res;
  };

  const deleteProject = async (id: string) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const proj = projects.find((p) => p.id === id);
    const res = await projectService.deleteProject(id, currentUser);
    if (res.success) {
      showToast(
        'Project Removed Successfully',
        proj ? `"${proj.projectName}" was deleted` : res.message,
        'info'
      );
    } else {
      showToast('Action Prohibited', res.message, 'warning');
    }
    return res;
  };

  // Team Actions
  const createTeam = async (data: CreateTeamPayload) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await teamService.createTeam(data, currentUser);
    if (res.success) {
      showToast('Team Created Successfully', `"${res.team?.name}" has been established`, 'success');
      setTeams(storageService.getTeams());
    } else {
      showToast('Team Creation Failed', res.message, 'error');
    }
    return res;
  };

  const updateTeam = async (id: string, updates: Partial<Team>) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await teamService.updateTeam(id, updates, currentUser);
    if (res.success) {
      showToast('Team Updated Successfully', res.message, 'success');
      setTeams(storageService.getTeams());
    } else {
      showToast('Update Failed', res.message, 'error');
    }
    return res;
  };

  const deleteTeam = async (id: string) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const target = teams.find((t) => t.id === id);
    const res = await teamService.deleteTeam(id, currentUser);
    if (res.success) {
      showToast('Team Removed Successfully', target ? `"${target.name}" was removed` : res.message, 'info');
      setTeams(storageService.getTeams());
    } else {
      showToast('Action Prohibited', res.message, 'warning');
    }
    return res;
  };

  // Service Actions
  const createService = async (data: CreateServicePayload) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await serviceService.createService(data, currentUser);
    if (res.success) {
      showToast('Service Created Successfully', `"${res.service?.name}" has been added`, 'success');
      setServices(storageService.getServices());
    } else {
      showToast('Service Creation Failed', res.message, 'error');
    }
    return res;
  };

  const updateService = async (id: string, updates: Partial<Service>) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await serviceService.updateService(id, updates, currentUser);
    if (res.success) {
      showToast('Service Updated Successfully', res.message, 'success');
      setServices(storageService.getServices());
    } else {
      showToast('Update Failed', res.message, 'error');
    }
    return res;
  };

  const deleteService = async (id: string) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const target = services.find((s) => s.id === id);
    const res = await serviceService.deleteService(id, currentUser);
    if (res.success) {
      showToast('Service Deleted', target ? `"${target.name}" was removed` : res.message, 'info');
      setServices(storageService.getServices());
    } else {
      showToast('Action Prohibited', res.message, 'warning');
    }
    return res;
  };

  // Invoice Actions
  const refreshInvoiceState = () => {
    setInvoices(storageService.getInvoices());
    setInvoicePayments(storageService.getInvoicePayments());
    setInvoiceFollowUps(storageService.getInvoiceFollowUps());
    setInvoiceSettings(storageService.getInvoiceSettings());
    setServices(storageService.getServices());
    setCustomFieldConfigs(storageService.getCustomFieldConfigs());
  };

  const saveCustomFieldConfigs = async (configs: CustomFieldConfig[]) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await customFieldService.saveConfigs(configs, currentUser);
    if (res.success && res.configs) {
      setCustomFieldConfigs(res.configs);
      showToast('Fields Updated', res.message, 'success');
    } else {
      showToast('Save Failed', res.message, 'error');
    }
    return res;
  };

  const createInvoice = async (data: CreateInvoicePayload) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await invoiceService.createInvoice(data, currentUser);
    if (res.success) {
      showToast('Invoice Created', res.message, 'success');
      refreshInvoiceState();
    } else {
      showToast('Invoice Creation Failed', res.message, 'error');
    }
    return res;
  };

  const updateInvoice = async (id: string, data: CreateInvoicePayload) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await invoiceService.updateInvoice(id, data, currentUser);
    if (res.success) {
      showToast('Invoice Updated', res.message, 'success');
      refreshInvoiceState();
    } else {
      showToast('Update Failed', res.message, 'error');
    }
    return res;
  };

  const cancelInvoice = async (id: string) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await invoiceService.cancelInvoice(id, currentUser);
    if (res.success) {
      showToast('Invoice Cancelled', res.message, 'info');
      refreshInvoiceState();
    } else {
      showToast('Cannot Cancel Invoice', res.message, 'warning');
    }
    return res;
  };

  const recordInvoicePayment = async (data: RecordPaymentPayload) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await invoiceService.recordPayment(data, currentUser);
    if (res.success) {
      showToast('Payment Recorded', res.message, 'success');
      refreshInvoiceState();
    } else {
      showToast('Payment Failed', res.message, 'error');
    }
    return res;
  };

  const createInvoiceFollowUp = async (data: CreateFollowUpPayload) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await invoiceService.createFollowUp(data, currentUser);
    if (res.success) {
      showToast('Follow-up Scheduled', res.message, 'success');
      refreshInvoiceState();
    } else {
      showToast('Failed to Schedule', res.message, 'error');
    }
    return res;
  };

  const updateInvoiceFollowUp = async (id: string, updates: Partial<InvoiceFollowUp>) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await invoiceService.updateFollowUp(id, updates, currentUser);
    if (res.success) {
      showToast('Follow-up Updated', res.message, 'success');
      refreshInvoiceState();
    } else {
      showToast('Update Failed', res.message, 'error');
    }
    return res;
  };

  const deleteInvoiceFollowUp = async (id: string) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await invoiceService.deleteFollowUp(id, currentUser);
    if (res.success) {
      showToast('Follow-up Deleted', res.message, 'info');
      refreshInvoiceState();
    } else {
      showToast('Delete Failed', res.message, 'error');
    }
    return res;
  };

  const saveInvoiceSettings = async (settings: InvoiceSettings) => {
    if (!currentUser) return { success: false, message: 'User not authenticated' };
    const res = await invoiceService.saveSettings(settings, currentUser);
    if (res.success) {
      showToast('Settings Saved', res.message, 'success');
      refreshInvoiceState();
    } else {
      showToast('Save Failed', res.message, 'error');
    }
    return res;
  };

  // Notification Actions
  const markNotificationRead = async (id: string) => {
    await notificationService.markAsRead(id);
    refreshAllState();
  };

  const markAllNotificationsRead = async () => {
    if (currentUser) {
      const count = unreadNotificationCount;
      await notificationService.markAllAsRead(currentUser.id);
      showToast(
        'All Notifications Read',
        `${count} notice${count === 1 ? '' : 's'} marked as read`,
        'info'
      );
      refreshAllState();
    }
  };

  const deleteNotification = async (id: string) => {
    await notificationService.deleteNotification(id);
    refreshAllState();
  };

  const clearNotifications = async (readOnly: boolean = false) => {
    if (currentUser) {
      await notificationService.clearNotifications(currentUser.id, readOnly);
      showToast(
        'Notifications Cleared',
        readOnly ? 'Cleared read notifications' : 'Cleared all notifications',
        'info'
      );
      refreshAllState();
    }
  };

  const resetToDemoData = () => {
    storageService.resetToSeedData();
    showToast('Demo Environment Restored', 'All initial GNT enterprise demo data loaded', 'success');
    updateRoute('/login');
  };

  const unreadNotificationCount = currentUser
    ? notifications.filter((n) => n.userId === currentUser.id && !n.read).length
    : 0;

  return (
    <AppContext.Provider
      value={{
        currentUser,
        users,
        projects,
        teams,
        services,
        customFieldConfigs,
        invoices,
        invoicePayments,
        invoiceFollowUps,
        invoiceSettings,
        tasks,
        activities,
        notifications,
        unreadNotificationCount,
        toasts,
        activeRoute,
        selectedTaskId,
        taskFilterState,
        login,
        signInWithEmail,
        signUpWithEmail,
        logout,
        switchUser,
        navigateTo,
        openTaskDetail,
        closeTaskDetail,
        setTaskFilterState,
        showToast,
        dismissToast,
        createTask,
        employeeUpdateTask,
        updateTaskMetadata,
        deleteTask,
        createUser,
        updateUser,
        toggleUserActive,
        resetUserPin,
        changeUserRole,
        deleteUser,
        createProject,
        updateProject,
        deleteProject,
        createTeam,
        updateTeam,
        deleteTeam,
        createService,
        updateService,
        deleteService,
        createInvoice,
        updateInvoice,
        cancelInvoice,
        recordInvoicePayment,
        createInvoiceFollowUp,
        updateInvoiceFollowUp,
        deleteInvoiceFollowUp,
        saveInvoiceSettings,
        saveCustomFieldConfigs,
        markNotificationRead,
        markAllNotificationsRead,
        deleteNotification,
        clearNotifications,
        resetToDemoData,
        dbStatus,
        dbStatusMessage,
        refreshDbStatus,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within an AppProvider');
  return context;
};
