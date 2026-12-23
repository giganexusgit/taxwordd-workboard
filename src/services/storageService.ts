import { User, Project, Team, Service, CustomFieldConfig, Invoice, InvoicePayment, InvoiceFollowUp, InvoiceSettings, Task, TaskActivity, Notification, SystemStats } from '../types';
import { SEED_USERS, SEED_PROJECTS, SEED_TEAMS, SEED_TASKS, SEED_ACTIVITIES, SEED_NOTIFICATIONS } from '../data/seedData';
import { SEED_SERVICES } from '../data/seedServices';
import { DEFAULT_INVOICE_SETTINGS } from '../data/seedInvoices';
import { supabaseDb } from './supabaseDb';
import { isSupabaseConfigured } from './supabaseClient';

export const STORAGE_KEYS = {
  USERS: 'taxworldd_users',
  PROJECTS: 'taxworldd_projects',
  TASKS: 'taxworldd_tasks',
  ACTIVITIES: 'taxworldd_task_activity',
  NOTIFICATIONS: 'taxworldd_notifications',
  CLEARED_OVERDUE: 'taxworldd_cleared_overdue_notifs',
  SESSION: 'taxworldd_session',
  SETTINGS: 'taxworldd_settings',
  TEAMS: 'taxworldd_teams',
  SERVICES: 'taxworldd_services',
  CUSTOM_FIELD_CONFIGS: 'taxworldd_custom_field_configs',
  INVOICES: 'taxworldd_invoices',
  INVOICE_PAYMENTS: 'taxworldd_invoice_payments',
  INVOICE_FOLLOWUPS: 'taxworldd_invoice_followups',
  INVOICE_SETTINGS: 'taxworldd_invoice_settings',
  INITIALIZED: 'taxworldd_parties_groups_v5',
};

class StorageService {
  private listeners: Set<() => void> = new Set();
  private isInitialized = false;

  constructor() {
    this.ensureInitialized();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((listener) => {
      try {
        listener();
      } catch (e) {
        console.error('Storage listener error', e);
      }
    });
  }

  public ensureInitialized(): void {
    try {
      if (isSupabaseConfigured) {
        // When Supabase is configured, PostgreSQL is the primary database.
        // Purge all mock seed data (users, teams, projects, tasks, etc.) from localStorage
        const cleanCloudKey = 'taxworldd_clean_all_v7';
        if (!localStorage.getItem(cleanCloudKey)) {
          localStorage.removeItem(STORAGE_KEYS.USERS);
          localStorage.removeItem(STORAGE_KEYS.TEAMS);
          localStorage.removeItem(STORAGE_KEYS.PROJECTS);
          localStorage.removeItem(STORAGE_KEYS.TASKS);
          localStorage.removeItem(STORAGE_KEYS.ACTIVITIES);
          localStorage.removeItem(STORAGE_KEYS.NOTIFICATIONS);
          localStorage.removeItem(STORAGE_KEYS.INITIALIZED);
          localStorage.setItem(cleanCloudKey, 'true');
        }
        this.isInitialized = true;
        return;
      }

      const isInit = localStorage.getItem(STORAGE_KEYS.INITIALIZED);
      if (isInit !== 'true') {
        // Automatically purge any old demo cache keys from user's browser
        try {
          const keysToPurge: string[] = [];
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && (k.startsWith('gnt_') || k.startsWith('taxworldd_'))) {
              keysToPurge.push(k);
            }
          }
          keysToPurge.forEach((k) => localStorage.removeItem(k));
        } catch { }

        this.resetToSeedData();
      }
      this.isInitialized = true;
    } catch (e) {
      console.error('Failed checking initialization', e);
    }
  }

  public resetToSeedData(): void {
    try {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(SEED_USERS || []));
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(SEED_PROJECTS || []));
      localStorage.setItem(STORAGE_KEYS.TEAMS, JSON.stringify(SEED_TEAMS || []));
      localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(SEED_TASKS || []));
      localStorage.setItem(STORAGE_KEYS.ACTIVITIES, JSON.stringify(SEED_ACTIVITIES || []));
      localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(SEED_NOTIFICATIONS || []));
      localStorage.removeItem(STORAGE_KEYS.SESSION);
      localStorage.setItem(
        STORAGE_KEYS.SETTINGS,
        JSON.stringify({
          systemName: 'TAX WORLDD',
          version: '1.0-FRESH',
          deployedEnvironment: 'Internal Operations',
          updatedAt: new Date().toISOString(),
        })
      );
      localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
      this.notify();

      // Also push seed data to Supabase if tables are newly initialized
      supabaseDb.upsertUsers(SEED_USERS).catch(() => {});
      supabaseDb.upsertProjects(SEED_PROJECTS).catch(() => {});
      supabaseDb.upsertTasks(SEED_TASKS).catch(() => {});
    } catch (e) {
      console.error('Failed to reset to seed data', e);
    }
  }

  // Safe Generic Getters / Setters
  public getItem<T>(key: string, defaultValue: T): T {
    try {
      const raw = localStorage.getItem(key);
      if (!raw || raw === 'undefined' || raw === 'null') return defaultValue;
      const parsed = JSON.parse(raw) as T;
      if (parsed === undefined || parsed === null) return defaultValue;
      return parsed;
    } catch (err) {
      console.warn(`Failed to parse storage key ${key}, falling back to default`, err);
      return defaultValue;
    }
  }

  public setItem<T>(key: string, value: T): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      this.notify();
    } catch (err: any) {
      console.warn(`Storage setItem warning for key "${key}":`, err);
      // QuotaExceededError recovery: if tasks collection exceeds quota due to attachments,
      // strip dataUrl binaries from local cache while preserving metadata
      if (key === STORAGE_KEYS.TASKS && Array.isArray(value)) {
        try {
          const sanitizedTasks = (value as Task[]).map((t) => ({
            ...t,
            attachments: (t.attachments || []).map((att) => ({
              ...att,
              dataUrl: undefined, // remove heavy base64 from local cache to prevent quota crash
            })),
          }));
          localStorage.setItem(key, JSON.stringify(sanitizedTasks));
          this.notify();
          return;
        } catch (recoveryErr) {
          console.error('Failed recovery storage setItem after quota error', recoveryErr);
        }
      }
    }
  }

  // ==================== USERS ====================
  public getUsers(): User[] {
    return this.getItem<User[]>(STORAGE_KEYS.USERS, isSupabaseConfigured ? [] : (SEED_USERS || []));
  }

  public async setUsers(users: User[], syncCloud = true): Promise<void> {
    this.setItem(STORAGE_KEYS.USERS, users);
    if (syncCloud) {
      try {
        await supabaseDb.upsertUsers(users);
      } catch (e) {
        console.warn('Supabase sync users error:', e);
      }
    }
  }

  public async saveUser(user: User): Promise<boolean> {
    // PRIMARY: Write to Supabase first (source of truth)
    let syncedToCloud = false;
    try {
      syncedToCloud = await supabaseDb.upsertUser(user);
    } catch (e) {
      console.error('[Storage] Supabase save user exception:', e);
    }

    if (syncedToCloud) {
      // CACHE: Update localStorage for instant reads
      const users = this.getUsers();
      const idx = users.findIndex((u) => u.id === user.id || u.email.toLowerCase() === user.email.toLowerCase());
      if (idx >= 0) {
        users[idx] = user;
      } else {
        users.push(user);
      }
      this.setItem(STORAGE_KEYS.USERS, users);
    }
    return syncedToCloud;
  }

  public async deleteUser(userId: string): Promise<boolean> {
    // PRIMARY: Delete from Supabase first
    let deleted = false;
    try {
      deleted = await supabaseDb.deleteUser(userId);
    } catch (e) {
      console.warn('Supabase delete user error (removing locally):', e);
    }
    // CACHE: Remove from localStorage
    const users = this.getUsers().filter((u) => u.id !== userId);
    this.setItem(STORAGE_KEYS.USERS, users);
    return deleted;
  }

  // ==================== PROJECTS ====================
  public getProjects(): Project[] {
    return this.getItem<Project[]>(STORAGE_KEYS.PROJECTS, isSupabaseConfigured ? [] : (SEED_PROJECTS || []));
  }

  public setProjects(projects: Project[], syncCloud = true): void {
    this.setItem(STORAGE_KEYS.PROJECTS, projects);
    if (syncCloud) {
      supabaseDb.upsertProjects(projects).catch((e) => console.warn('Supabase sync projects error:', e));
    }
  }

  public async saveProject(project: Project): Promise<boolean> {
    // PRIMARY: Write to Supabase first (source of truth)
    let syncedToCloud = false;
    try {
      syncedToCloud = await supabaseDb.upsertProject(project);
    } catch (e) {
      console.error('[Storage] Supabase save project exception:', e);
    }

    if (syncedToCloud) {
      // CACHE: Update localStorage for instant reads
      const projects = this.getProjects();
      const idx = projects.findIndex((p) => p.id === project.id);
      if (idx >= 0) {
        projects[idx] = project;
      } else {
        projects.unshift(project);
      }
      this.setItem(STORAGE_KEYS.PROJECTS, projects);
    }
    return syncedToCloud;
  }

  public async deleteProject(projectId: string): Promise<boolean> {
    // PRIMARY: Delete from Supabase first
    let deleted = false;
    try {
      deleted = await supabaseDb.deleteProject(projectId);
    } catch (e) {
      console.warn('Supabase delete project error (removing locally):', e);
    }
    // CACHE: Remove from localStorage
    const projects = this.getProjects().filter((p) => p.id !== projectId);
    this.setItem(STORAGE_KEYS.PROJECTS, projects);
    return deleted;
  }

  // ==================== TEAMS ====================
  public getTeams(): Team[] {
    return this.getItem<Team[]>(STORAGE_KEYS.TEAMS, isSupabaseConfigured ? [] : (SEED_TEAMS || []));
  }

  public setTeams(teams: Team[]): void {
    this.setItem(STORAGE_KEYS.TEAMS, teams);
  }

  public async saveTeam(team: Team): Promise<boolean> {
    let synced = false;
    try {
      synced = await supabaseDb.upsertTeam(team);
    } catch (e) {
      console.warn('Supabase save team error:', e);
    }
    const teams = this.getTeams();
    const idx = teams.findIndex((t) => t.id === team.id);
    if (idx >= 0) {
      teams[idx] = team;
    } else {
      teams.unshift(team);
    }
    this.setItem(STORAGE_KEYS.TEAMS, teams);
    return synced;
  }

  public async deleteTeam(teamId: string): Promise<boolean> {
    let deleted = false;
    try {
      deleted = await supabaseDb.deleteTeam(teamId);
    } catch (e) {
      console.warn('Supabase delete team error:', e);
    }
    const teams = this.getTeams().filter((t) => t.id !== teamId);
    this.setItem(STORAGE_KEYS.TEAMS, teams);
    return deleted;
  }

  // ==================== SERVICES ====================
  public getServices(): Service[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SERVICES);
      if (raw === null) {
        this.setItem(STORAGE_KEYS.SERVICES, SEED_SERVICES);
        return SEED_SERVICES;
      }
      return JSON.parse(raw) as Service[];
    } catch {
      return SEED_SERVICES;
    }
  }

  public setServices(services: Service[]): void {
    this.setItem(STORAGE_KEYS.SERVICES, services);
  }

  public async saveService(service: Service): Promise<boolean> {
    const cloudRes = await supabaseDb.upsertService(service);
    if (!cloudRes.ok) {
      console.warn('Supabase saveService warning:', cloudRes.error);
    }
    const services = this.getServices();
    const idx = services.findIndex((s) => s.id === service.id);
    if (idx >= 0) {
      services[idx] = service;
    } else {
      services.unshift(service);
    }
    this.setItem(STORAGE_KEYS.SERVICES, services);
    return cloudRes.ok;
  }

  public async deleteService(serviceId: string): Promise<boolean> {
    const cloudRes = await supabaseDb.deleteService(serviceId);
    if (!cloudRes.ok) {
      console.warn('Supabase deleteService warning:', cloudRes.error);
    }
    const services = this.getServices().filter((s) => s.id !== serviceId);
    this.setItem(STORAGE_KEYS.SERVICES, services);
    return cloudRes.ok;
  }

  // ==================== CUSTOM FIELD CONFIGS ====================
  public getCustomFieldConfigs(): CustomFieldConfig[] {
    return this.getItem<CustomFieldConfig[]>(STORAGE_KEYS.CUSTOM_FIELD_CONFIGS, []);
  }

  public setCustomFieldConfigs(configs: CustomFieldConfig[]): void {
    this.setItem(STORAGE_KEYS.CUSTOM_FIELD_CONFIGS, configs);
  }

  public async saveCustomFieldConfigs(
    configs: CustomFieldConfig[]
  ): Promise<{ ok: boolean; error?: string }> {
    const sorted = [...configs]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((c, idx) => ({ ...c, sortOrder: idx }));
    const cloudRes = await supabaseDb.saveCustomFieldConfigs(sorted, 'INVOICE');
    if (cloudRes.ok) {
      this.setItem(STORAGE_KEYS.CUSTOM_FIELD_CONFIGS, sorted);
    }
    return cloudRes;
  }

  // ==================== INVOICES ====================
  public getInvoices(): Invoice[] {
    return this.getItem<Invoice[]>(STORAGE_KEYS.INVOICES, []);
  }

  public setInvoices(invoices: Invoice[]): void {
    this.setItem(STORAGE_KEYS.INVOICES, invoices);
  }

  public async saveInvoice(
    invoice: Invoice,
    allocateNumber = false,
    expectedUpdatedAt?: string
  ): Promise<{ ok: boolean; error?: string; invoiceNumber?: string; conflict?: boolean }> {
    let result: { ok: boolean; error?: string; invoiceNumber?: string; conflict?: boolean } = {
      ok: true,
      invoiceNumber: invoice.invoiceNumber,
    };
    try {
      result = await supabaseDb.upsertInvoice(invoice, allocateNumber, expectedUpdatedAt);
    } catch (e: any) {
      result = { ok: false, error: e?.message || 'Failed to save invoice to Supabase.' };
    }

    if (result.ok || !isSupabaseConfigured) {
      const persistedInvoice: Invoice = {
        ...invoice,
        invoiceNumber: result.invoiceNumber || invoice.invoiceNumber,
      };
      const invoices = this.getInvoices();
      const idx = invoices.findIndex((inv) => inv.id === persistedInvoice.id);
      if (idx >= 0) {
        invoices[idx] = persistedInvoice;
      } else {
        invoices.unshift(persistedInvoice);
      }
      this.setItem(STORAGE_KEYS.INVOICES, invoices);
    }
    return result;
  }

  public async deleteInvoice(invoiceId: string): Promise<{ ok: boolean; error?: string }> {
    let result: { ok: boolean; error?: string } = { ok: true };
    try {
      result = await supabaseDb.deleteInvoice(invoiceId);
    } catch (e: any) {
      result = { ok: false, error: e?.message || 'Failed to delete invoice from Supabase.' };
    }
    if (result.ok || !isSupabaseConfigured) {
      const invoices = this.getInvoices().filter((inv) => inv.id !== invoiceId);
      this.setItem(STORAGE_KEYS.INVOICES, invoices);
    }
    return result;
  }

  // ==================== INVOICE PAYMENTS ====================
  public getInvoicePayments(): InvoicePayment[] {
    return this.getItem<InvoicePayment[]>(STORAGE_KEYS.INVOICE_PAYMENTS, []);
  }

  public setInvoicePayments(payments: InvoicePayment[]): void {
    this.setItem(STORAGE_KEYS.INVOICE_PAYMENTS, payments);
  }

  public async saveInvoicePayment(
    payment: InvoicePayment
  ): Promise<{ ok: boolean; error?: string }> {
    let result: { ok: boolean; error?: string } = { ok: true };
    try {
      result = await supabaseDb.upsertInvoicePayment(payment);
    } catch (e: any) {
      result = { ok: false, error: e?.message || 'Failed to save payment to Supabase.' };
    }

    if (result.ok || !isSupabaseConfigured) {
      const payments = this.getInvoicePayments();
      const idx = payments.findIndex((p) => p.id === payment.id);
      if (idx >= 0) {
        payments[idx] = payment;
      } else {
        payments.unshift(payment);
      }
      this.setItem(STORAGE_KEYS.INVOICE_PAYMENTS, payments);
    }
    return result;
  }

  public async deleteInvoicePayment(paymentId: string): Promise<{ ok: boolean; error?: string }> {
    let result: { ok: boolean; error?: string } = { ok: true };
    try {
      result = await supabaseDb.deleteInvoicePayment(paymentId);
    } catch (e: any) {
      result = { ok: false, error: e?.message || 'Failed to delete payment from Supabase.' };
    }
    if (result.ok || !isSupabaseConfigured) {
      const payments = this.getInvoicePayments().filter((p) => p.id !== paymentId);
      this.setItem(STORAGE_KEYS.INVOICE_PAYMENTS, payments);
    }
    return result;
  }

  // ==================== INVOICE FOLLOW-UPS ====================
  public getInvoiceFollowUps(): InvoiceFollowUp[] {
    return this.getItem<InvoiceFollowUp[]>(STORAGE_KEYS.INVOICE_FOLLOWUPS, []);
  }

  public setInvoiceFollowUps(followUps: InvoiceFollowUp[]): void {
    this.setItem(STORAGE_KEYS.INVOICE_FOLLOWUPS, followUps);
  }

  public async saveInvoiceFollowUp(
    followUp: InvoiceFollowUp
  ): Promise<{ ok: boolean; error?: string }> {
    let result: { ok: boolean; error?: string } = { ok: true };
    try {
      result = await supabaseDb.upsertInvoiceFollowUp(followUp);
    } catch (e: any) {
      result = { ok: false, error: e?.message || 'Failed to save follow-up to Supabase.' };
    }

    if (result.ok || !isSupabaseConfigured) {
      const followUps = this.getInvoiceFollowUps();
      const idx = followUps.findIndex((f) => f.id === followUp.id);
      if (idx >= 0) {
        followUps[idx] = followUp;
      } else {
        followUps.unshift(followUp);
      }
      this.setItem(STORAGE_KEYS.INVOICE_FOLLOWUPS, followUps);
    }
    return result;
  }

  public async deleteInvoiceFollowUp(
    followUpId: string
  ): Promise<{ ok: boolean; error?: string }> {
    let result: { ok: boolean; error?: string } = { ok: true };
    try {
      result = await supabaseDb.deleteInvoiceFollowUp(followUpId);
    } catch (e: any) {
      result = { ok: false, error: e?.message || 'Failed to delete follow-up from Supabase.' };
    }
    if (result.ok || !isSupabaseConfigured) {
      const followUps = this.getInvoiceFollowUps().filter((f) => f.id !== followUpId);
      this.setItem(STORAGE_KEYS.INVOICE_FOLLOWUPS, followUps);
    }
    return result;
  }

  // ==================== INVOICE SETTINGS ====================
  public getInvoiceSettings(): InvoiceSettings {
    const stored = this.getItem<Partial<InvoiceSettings>>(STORAGE_KEYS.INVOICE_SETTINGS, {});
    return { ...DEFAULT_INVOICE_SETTINGS, ...stored };
  }

  public setInvoiceSettings(settings: InvoiceSettings): void {
    this.setItem(STORAGE_KEYS.INVOICE_SETTINGS, settings);
  }

  public async saveInvoiceSettings(
    settings: InvoiceSettings
  ): Promise<{ ok: boolean; error?: string }> {
    let result: { ok: boolean; error?: string } = { ok: true };
    try {
      result = await supabaseDb.upsertInvoiceSettings(settings);
    } catch (e: any) {
      result = { ok: false, error: e?.message || 'Failed to save settings to Supabase.' };
    }
    if (result.ok || !isSupabaseConfigured) {
      this.setItem(STORAGE_KEYS.INVOICE_SETTINGS, settings);
    }
    return result;
  }

  // ==================== TASKS ====================
  public getTasks(): Task[] {
    return this.getItem<Task[]>(STORAGE_KEYS.TASKS, isSupabaseConfigured ? [] : (SEED_TASKS || []));
  }

  public setTasks(tasks: Task[], syncCloud = true): void {
    this.setItem(STORAGE_KEYS.TASKS, tasks);
    if (syncCloud) {
      supabaseDb.upsertTasks(tasks).catch((e) => console.warn('Supabase sync tasks error:', e));
    }
  }

  public async saveTask(task: Task): Promise<boolean> {
    // PRIMARY: Write to Supabase first (source of truth)
    let syncedToCloud = false;
    try {
      syncedToCloud = await supabaseDb.upsertTask(task);
    } catch (e) {
      console.error('[Storage] Supabase save task exception:', e);
    }

    if (!syncedToCloud) {
      console.error('[Storage] saveTask failed: Supabase rejected persistence for task', task.id);
      return false;
    }

    // CACHE: Update localStorage for instant UI reads only after successful DB persistence
    const tasks = this.getTasks();
    const idx = tasks.findIndex((t) => t.id === task.id);
    if (idx >= 0) {
      tasks[idx] = task;
    } else {
      tasks.unshift(task);
    }
    this.setItem(STORAGE_KEYS.TASKS, tasks);
    return true;
  }

  public async deleteTask(taskId: string): Promise<boolean> {
    // PRIMARY: Delete from Supabase first
    let deleted = false;
    try {
      deleted = await supabaseDb.deleteTask(taskId);
    } catch (e) {
      console.warn('Supabase delete task error (removing locally):', e);
    }
    // CACHE: Remove from localStorage
    const tasks = this.getTasks().filter((t) => t.id !== taskId);
    this.setItem(STORAGE_KEYS.TASKS, tasks);
    return deleted;
  }

  // ==================== ACTIVITIES ====================
  public getActivities(): TaskActivity[] {
    return this.getItem<TaskActivity[]>(STORAGE_KEYS.ACTIVITIES, isSupabaseConfigured ? [] : (SEED_ACTIVITIES || []));
  }

  public setActivities(activities: TaskActivity[], syncCloud = true): void {
    this.setItem(STORAGE_KEYS.ACTIVITIES, activities);
    if (syncCloud) {
      supabaseDb.upsertActivities(activities).catch((e) => console.warn('Supabase sync activities error:', e));
    }
  }

  public saveActivity(activity: TaskActivity): void {
    const activities = this.getActivities();
    activities.unshift(activity);
    this.setItem(STORAGE_KEYS.ACTIVITIES, activities.slice(0, 200));
    supabaseDb.upsertActivity(activity).catch((e) => console.warn('Supabase save activity error:', e));
  }

  // ==================== NOTIFICATIONS ====================
  public getNotifications(): Notification[] {
    return this.getItem<Notification[]>(STORAGE_KEYS.NOTIFICATIONS, isSupabaseConfigured ? [] : (SEED_NOTIFICATIONS || []));
  }

  public setNotifications(notifications: Notification[], syncCloud = true): void {
    this.setItem(STORAGE_KEYS.NOTIFICATIONS, notifications);
    if (syncCloud) {
      supabaseDb.upsertNotifications(notifications).catch((e) => console.warn('Supabase sync notifications error:', e));
    }
  }

  public saveNotification(notification: Notification): void {
    const notifs = this.getNotifications();
    notifs.unshift(notification);
    this.setItem(STORAGE_KEYS.NOTIFICATIONS, notifs.slice(0, 100));
    supabaseDb.upsertNotification(notification).catch((e) => console.warn('Supabase save notification error:', e));
  }

  // ==================== SESSION ====================
  public getSession(): { userId: string } | null {
    return this.getItem<{ userId: string } | null>(STORAGE_KEYS.SESSION, null);
  }

  public setSession(session: { userId: string } | null): void {
    if (!session) {
      localStorage.removeItem(STORAGE_KEYS.SESSION);
      this.notify();
    } else {
      this.setItem(STORAGE_KEYS.SESSION, session);
    }
  }

  // ==================== SUPABASE BIDIRECTIONAL SYNC ====================
  public async syncWithSupabase(): Promise<void> {
    const localData = {
      users: this.getUsers(),
      projects: this.getProjects(),
      teams: this.getTeams(),
      tasks: this.getTasks(),
      activities: this.getActivities(),
      notifications: this.getNotifications(),
      invoices: this.getInvoices(),
      invoicePayments: this.getInvoicePayments(),
      invoiceFollowUps: this.getInvoiceFollowUps(),
      invoiceSettings: this.getInvoiceSettings(),
      services: this.getServices(),
      customFieldConfigs: this.getCustomFieldConfigs(),
    };

    await supabaseDb.performFullSync(localData, (cloudData) => {
      this.setItem(STORAGE_KEYS.USERS, cloudData.users);
      this.setItem(STORAGE_KEYS.PROJECTS, cloudData.projects);
      this.setItem(STORAGE_KEYS.TEAMS, cloudData.teams);
      this.setItem(STORAGE_KEYS.TASKS, cloudData.tasks);
      this.setItem(STORAGE_KEYS.ACTIVITIES, cloudData.activities);
      this.setItem(STORAGE_KEYS.NOTIFICATIONS, cloudData.notifications);
      this.setItem(STORAGE_KEYS.INVOICES, cloudData.invoices);
      this.setItem(STORAGE_KEYS.INVOICE_PAYMENTS, cloudData.invoicePayments);
      this.setItem(STORAGE_KEYS.INVOICE_FOLLOWUPS, cloudData.invoiceFollowUps);
      if (cloudData.invoiceSettings) {
        this.setItem(STORAGE_KEYS.INVOICE_SETTINGS, cloudData.invoiceSettings);
      }
      if (cloudData.services && cloudData.services.length > 0) {
        this.setItem(STORAGE_KEYS.SERVICES, cloudData.services);
      }
      if (cloudData.customFieldConfigs !== null) {
        this.setItem(STORAGE_KEYS.CUSTOM_FIELD_CONFIGS, cloudData.customFieldConfigs);
      }
      this.notify();
    });
  }

  // Backup / Export / Import / Stats
  public getSystemStats(): SystemStats {
    const users = this.getUsers();
    const projects = this.getProjects();
    const tasks = this.getTasks();
    const activities = this.getActivities();
    const notifications = this.getNotifications();

    let storageBytes = 0;
    try {
      for (const k in localStorage) {
        if (Object.prototype.hasOwnProperty.call(localStorage, k) && k.startsWith('gnt_')) {
          storageBytes += (localStorage[k].length + k.length) * 2;
        }
      }
    } catch {
      storageBytes = 0;
    }

    return {
      totalUsers: users.length,
      activeUsers: users.filter((u) => u.active).length,
      totalProjects: projects.length,
      totalTasks: tasks.length,
      totalActivities: activities.length,
      totalNotifications: notifications.length,
      storageUsageBytes: storageBytes,
      lastBackupDate: new Date().toISOString(),
    };
  }

  public exportAllData(): string {
    const payload = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      data: {
        users: this.getUsers(),
        projects: this.getProjects(),
        tasks: this.getTasks(),
        activities: this.getActivities(),
        notifications: this.getNotifications(),
      },
    };
    return JSON.stringify(payload, null, 2);
  }

  public exportFullBackup(): string {
    return this.exportAllData();
  }

  public importAllData(jsonString: string): { success: boolean; message: string } {
    try {
      const parsed = JSON.parse(jsonString);
      if (!parsed || !parsed.data) {
        return { success: false, message: 'Invalid backup file format: missing root data object.' };
      }
      const { users, projects, tasks, activities, notifications } = parsed.data;
      if (!Array.isArray(users) || !Array.isArray(tasks) || !Array.isArray(projects)) {
        return { success: false, message: 'Backup file missing essential collections (users, tasks, or projects).' };
      }

      this.setUsers(users);
      this.setProjects(projects);
      this.setTasks(tasks);
      if (Array.isArray(activities)) this.setActivities(activities);
      if (Array.isArray(notifications)) this.setNotifications(notifications);

      return { success: true, message: 'Application data restored successfully.' };
    } catch (err) {
      return { success: false, message: `Failed to import data: ${err instanceof Error ? err.message : 'Syntax error'}` };
    }
  }

  public importFullBackup(jsonString: string): boolean {
    const res = this.importAllData(jsonString);
    return res.success;
  }

  // ==================== CLEARED OVERDUE REGISTRY ====================
  public getClearedOverdueKeys(): string[] {
    return this.getItem<string[]>(STORAGE_KEYS.CLEARED_OVERDUE, []);
  }

  public addClearedOverdueKey(key: string): void {
    const keys = this.getClearedOverdueKeys();
    if (!keys.includes(key)) {
      keys.push(key);
      this.setItem(STORAGE_KEYS.CLEARED_OVERDUE, keys);
    }
  }

  public clearClearedOverdueKeys(): void {
    this.setItem(STORAGE_KEYS.CLEARED_OVERDUE, []);
  }
}

export const storageService = new StorageService();
