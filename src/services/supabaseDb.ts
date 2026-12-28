import { supabase, isSupabaseConfigured } from './supabaseClient';
import { invoiceApi } from './invoiceApi';
import {
  User,
  Project,
  Team,
  Task,
  TaskActivity,
  Notification,
  Invoice,
  InvoicePayment,
  InvoiceFollowUp,
  InvoiceSettings,
  Service,
  CustomFieldConfig,
} from '../types';
import { DEFAULT_INVOICE_SETTINGS } from '../data/seedInvoices';

// ==================== ROW MAPPERS FOR REALTIME & QUERIES ====================
export function mapUserRowToUser(row: any): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    pin: row.pin,
    active: row.active ?? true,
    avatar: row.avatar || undefined,
    initials: row.initials,
    department: row.department || 'Operations',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapProjectRowToProject(row: any): Project {
  return {
    id: row.id,
    projectName: row.project_name,
    clientName: row.client_name,
    status: row.status,
    description: row.description || '',
    companyName: row.company_name || undefined,
    billingAddress: row.billing_address || undefined,
    gstin: row.gstin || undefined,
    state: row.state || undefined,
    whatsappNumber: row.whatsapp_number || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapTeamRowToTeam(row: any): Team {
  return {
    id: row.id,
    name: row.name,
    department: row.department || '',
    description: row.description || '',
    leadId: row.lead_id || undefined,
    leadName: row.lead_name || undefined,
    memberIds: Array.isArray(row.member_ids) ? row.member_ids : [],
    color: row.color || 'blue',
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

export function mapTaskRowToTask(row: any): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    projectId: row.project_id || '',
    projectName: row.project_name || '',
    clientName: row.client_name || '',
    assignedEmployeeId: row.assigned_employee_id || '',
    assignedEmployeeName: row.assigned_employee_name || 'Unassigned',
    createdById: row.created_by_id || '',
    createdByName: row.created_by_name || 'Admin',
    priority: row.priority,
    dueDate: row.due_date || '',
    status: row.status,
    progress: row.progress ?? 0,
    blocker: row.blocker || undefined,
    nextAction: row.next_action || '',
    notes: row.notes || '',
    referenceLink: row.reference_link || '',
    estimatedEffort: row.estimated_effort || '',
    expectedCompletionDate: row.expected_completion_date || undefined,
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    completedAt: row.completed_at || undefined,
    completedBy: row.completed_by || undefined,
    wasOverdue: row.was_overdue || false,
    carriedForward: row.carried_forward || false,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapNotificationRowToNotification(row: any): Notification {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    title: row.title,
    message: row.message,
    taskId: row.task_id || undefined,
    read: row.read ?? false,
    createdAt: row.created_at,
  };
}

export function mapActivityRowToActivity(row: any): TaskActivity {
  return {
    id: row.id,
    taskId: row.task_id,
    taskTitle: row.task_title || '',
    userId: row.user_id || '',
    userName: row.user_name,
    userRole: row.user_role,
    action: row.action,
    previousValue: row.previous_value || undefined,
    newValue: row.new_value || undefined,
    timestamp: row.timestamp || row.created_at,
  };
}

export function mapInvoiceRowToInvoice(row: any): Invoice {
  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
    projectId: row.project_id || '',
    clientName: row.client_name,
    companyName: row.company_name || row.client_name || '',
    billingAddress: row.billing_address || '',
    gstin: row.gstin || '',
    state: row.state || '',
    contactNumber: row.contact_number || '',
    email: row.email || '',
    invoiceDate: row.invoice_date,
    dueDate: row.due_date,
    referenceNumber: row.reference_number || '',
    paymentTerms: row.payment_terms || '',
    placeOfSupply: row.place_of_supply || '',
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal ?? 0),
    totalDiscount: Number(row.total_discount ?? 0),
    totalTax: Number(row.total_tax ?? 0),
    totalAmount: Number(row.total_amount ?? 0),
    paidAmount: Number(row.paid_amount ?? 0),
    outstandingAmount: Number(row.outstanding_amount ?? 0),
    status: row.status,
    paymentStatus: row.payment_status,
    notes: row.notes || '',
    termsAndConditions: row.terms_and_conditions || '',
    customFields: row.custom_fields && typeof row.custom_fields === 'object' ? row.custom_fields : {},
    createdById: row.created_by_id || undefined,
    createdByName: row.created_by_name || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapInvoicePaymentRowToPayment(row: any): InvoicePayment {
  return {
    id: row.id,
    paymentNumber: row.payment_number,
    invoiceId: row.invoice_id,
    invoiceNumber: row.invoice_number,
    projectId: row.project_id || '',
    clientName: row.client_name,
    amount: Number(row.amount ?? 0),
    paymentDate: row.payment_date,
    paymentMethod: row.payment_method,
    referenceId: row.reference_id || '',
    notes: row.notes || '',
    recordedByName: row.recorded_by_name || undefined,
    createdAt: row.created_at,
  };
}

export function mapInvoiceFollowUpRowToFollowUp(row: any): InvoiceFollowUp {
  return {
    id: row.id,
    invoiceId: row.invoice_id,
    invoiceNumber: row.invoice_number,
    projectId: row.project_id || '',
    clientName: row.client_name,
    outstandingAmount: Number(row.outstanding_amount ?? 0),
    followUpDate: row.follow_up_date,
    channel: row.channel,
    notes: row.notes || '',
    status: row.status,
    completedAt: row.completed_at || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapInvoiceSettingsRowToSettings(row: any): InvoiceSettings {
  return {
    ...DEFAULT_INVOICE_SETTINGS,
    firmName: row.firm_name ?? DEFAULT_INVOICE_SETTINGS.firmName,
    firmTagline: row.firm_tagline ?? DEFAULT_INVOICE_SETTINGS.firmTagline,
    firmAddress: row.firm_address ?? DEFAULT_INVOICE_SETTINGS.firmAddress,
    firmState: row.firm_state ?? DEFAULT_INVOICE_SETTINGS.firmState,
    firmGstin: row.firm_gstin ?? DEFAULT_INVOICE_SETTINGS.firmGstin,
    firmPhone: row.firm_phone ?? DEFAULT_INVOICE_SETTINGS.firmPhone,
    firmEmail: row.firm_email ?? DEFAULT_INVOICE_SETTINGS.firmEmail,
    invoicePrefix: row.invoice_prefix ?? DEFAULT_INVOICE_SETTINGS.invoicePrefix,
    nextSequenceNumber: Number(row.next_sequence_number ?? DEFAULT_INVOICE_SETTINGS.nextSequenceNumber),
    defaultPaymentTerms: row.default_payment_terms ?? DEFAULT_INVOICE_SETTINGS.defaultPaymentTerms,
    defaultTaxRate: Number(row.default_tax_rate ?? DEFAULT_INVOICE_SETTINGS.defaultTaxRate),
    bankName: row.bank_name ?? DEFAULT_INVOICE_SETTINGS.bankName,
    bankAccountNumber: row.bank_account_number ?? DEFAULT_INVOICE_SETTINGS.bankAccountNumber,
    bankIfsc: row.bank_ifsc ?? DEFAULT_INVOICE_SETTINGS.bankIfsc,
    upiId: row.upi_id ?? DEFAULT_INVOICE_SETTINGS.upiId,
    defaultNotes: row.default_notes ?? DEFAULT_INVOICE_SETTINGS.defaultNotes,
    defaultTerms: row.default_terms ?? DEFAULT_INVOICE_SETTINGS.defaultTerms,
  };
}

export class SupabaseDbService {
  private isSyncing = false;
  public dbStatus: 'CONNECTED' | 'SCHEMA_PENDING' | 'DISCONNECTED' | 'CHECKING' = 'CHECKING';

  public checkSchemaError(error: any) {
    if (!error) return;
    if (
      error.code === '42P01' ||
      error.code === 'PGRST205' ||
      error.message?.includes('relation') ||
      error.message?.includes('does not exist') ||
      error.message?.includes('schema cache')
    ) {
      this.dbStatus = 'SCHEMA_PENDING';
    } else {
      this.dbStatus = 'DISCONNECTED';
    }
  }

  // ==================== USERS ====================
  public async fetchUsers(): Promise<User[] | null> {
    if (!isSupabaseConfigured) return null;
    try {
      const { data, error } = await supabase.from('users').select('*').order('created_at', { ascending: true });
      if (error) {
        console.warn('Supabase fetchUsers warning:', error.message);
        this.checkSchemaError(error);
        return null;
      }
      this.dbStatus = 'CONNECTED';
      if (!data) return [];
      return data.map(mapUserRowToUser);
    } catch (e) {
      console.warn('Supabase fetchUsers exception:', e);
      return null;
    }
  }

  public async upsertUser(user: User): Promise<boolean> {
    if (!isSupabaseConfigured) return true;
    try {
      const payload = {
        id: user.id,
        name: user.name,
        email: user.email.toLowerCase().trim(),
        role: user.role,
        pin: user.pin,
        active: user.active ?? true,
        avatar: user.avatar || null,
        initials: user.initials,
        department: user.department || 'Operations',
        created_at: user.createdAt,
        updated_at: user.updatedAt,
      };
      const { error } = await supabase.from('users').upsert(payload, { onConflict: 'id' });
      if (error) {
        console.error('Supabase upsertUser error:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Supabase upsertUser exception:', e);
      return false;
    }
  }

  public async upsertUsers(users: User[]): Promise<boolean> {
    if (!isSupabaseConfigured || users.length === 0) return true;
    try {
      const payloads = users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email.toLowerCase().trim(),
        role: u.role,
        pin: u.pin,
        active: u.active ?? true,
        avatar: u.avatar || null,
        initials: u.initials,
        department: u.department || 'Operations',
        created_at: u.createdAt,
        updated_at: u.updatedAt,
      }));
      const { error } = await supabase.from('users').upsert(payloads, { onConflict: 'id' });
      if (error) {
        console.error('Supabase upsertUsers error:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Supabase upsertUsers exception:', e);
      return false;
    }
  }

  public async deleteUser(userId: string): Promise<boolean> {
    if (!isSupabaseConfigured) return true;
    try {
      // 1. Unassign user from tasks to avoid FK conflicts
      await supabase
        .from('tasks')
        .update({ assigned_employee_id: null, assigned_employee_name: 'Unassigned' })
        .eq('assigned_employee_id', userId);

      await supabase
        .from('tasks')
        .update({ created_by_id: null, created_by_name: 'Former Staff' })
        .eq('created_by_id', userId);

      // 2. Clean up notifications for user
      await supabase.from('notifications').delete().eq('user_id', userId);

      // 3. Delete user row
      const { data, error } = await supabase.from('users').delete().eq('id', userId).select();
      if (error) {
        console.error('Supabase deleteUser error:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Supabase deleteUser exception:', e);
      return false;
    }
  }

  // ==================== PROJECTS ====================
  public async fetchProjects(): Promise<Project[] | null> {
    if (!isSupabaseConfigured) return null;
    try {
      const { data, error } = await supabase.from('projects').select('*').order('created_at', { ascending: true });
      if (error) {
        console.warn('Supabase fetchProjects warning:', error.message);
        this.checkSchemaError(error);
        return null;
      }
      this.dbStatus = 'CONNECTED';
      if (!data) return [];
      return data.map(mapProjectRowToProject);
    } catch (e) {
      console.warn('Supabase fetchProjects exception:', e);
      return null;
    }
  }

  public async upsertProject(project: Project): Promise<boolean> {
    if (!isSupabaseConfigured) return true;
    try {
      const basePayload = {
        id: project.id,
        project_name: project.projectName,
        client_name: project.clientName,
        status: project.status,
        description: project.description || '',
        created_at: project.createdAt,
        updated_at: project.updatedAt,
      };
      const payload = {
        ...basePayload,
        whatsapp_number: project.whatsappNumber || null,
        company_name: project.companyName || null,
        billing_address: project.billingAddress || null,
        gstin: project.gstin || null,
        state: project.state || null,
      };
      let { error } = await supabase.from('projects').upsert(payload, { onConflict: 'id' });
      if (
        error &&
        (error.code === 'PGRST204' ||
          error.message?.includes('whatsapp_number') ||
          error.message?.includes('gstin') ||
          error.message?.includes('company_name') ||
          error.message?.includes('billing_address') ||
          error.message?.includes('state'))
      ) {
        const retry = await supabase.from('projects').upsert(basePayload, { onConflict: 'id' });
        error = retry.error;
      }
      if (error) {
        console.error('Supabase upsertProject error:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Supabase upsertProject exception:', e);
      return false;
    }
  }

  public async upsertProjects(projects: Project[]): Promise<boolean> {
    if (!isSupabaseConfigured || projects.length === 0) return true;
    try {
      const basePayloads = projects.map((p) => ({
        id: p.id,
        project_name: p.projectName,
        client_name: p.clientName,
        status: p.status,
        description: p.description || '',
        created_at: p.createdAt,
        updated_at: p.updatedAt,
      }));
      const payloads = projects.map((p, idx) => ({
        ...basePayloads[idx],
        whatsapp_number: p.whatsappNumber || null,
      }));
      let { error } = await supabase.from('projects').upsert(payloads, { onConflict: 'id' });
      if (error && (error.code === 'PGRST204' || error.message?.includes('whatsapp_number'))) {
        const retry = await supabase.from('projects').upsert(basePayloads, { onConflict: 'id' });
        error = retry.error;
      }
      if (error) {
        console.error('Supabase upsertProjects error:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Supabase upsertProjects exception:', e);
      return false;
    }
  }

  public async deleteProject(projectId: string): Promise<boolean> {
    if (!isSupabaseConfigured) return true;
    try {
      const { error } = await supabase.from('projects').delete().eq('id', projectId);
      if (error) {
        console.error('Supabase deleteProject error:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Supabase deleteProject exception:', e);
      return false;
    }
  }

  // ==================== TEAMS ====================
  public async fetchTeams(): Promise<Team[] | null> {
    if (!isSupabaseConfigured) return null;
    try {
      const { data, error } = await supabase.from('teams').select('*').order('created_at', { ascending: true });
      if (error) {
        console.warn('Supabase fetchTeams warning:', error.message);
        this.checkSchemaError(error);
        return null;
      }
      if (!data) return [];
      return data.map(mapTeamRowToTeam);
    } catch (e) {
      console.warn('Supabase fetchTeams exception:', e);
      return null;
    }
  }

  public async upsertTeam(team: Team): Promise<boolean> {
    if (!isSupabaseConfigured) return true;
    try {
      const payload = {
        id: team.id,
        name: team.name,
        department: team.department || '',
        description: team.description || '',
        lead_id: team.leadId || null,
        lead_name: team.leadName || null,
        member_ids: team.memberIds || [],
        color: team.color || 'blue',
        created_at: team.createdAt,
        updated_at: team.updatedAt,
      };
      const { error } = await supabase.from('teams').upsert(payload, { onConflict: 'id' });
      if (error) {
        console.error('Supabase upsertTeam error:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Supabase upsertTeam exception:', e);
      return false;
    }
  }

  public async upsertTeams(teams: Team[]): Promise<boolean> {
    if (!isSupabaseConfigured || teams.length === 0) return true;
    try {
      const payloads = teams.map((t) => ({
        id: t.id,
        name: t.name,
        department: t.department || '',
        description: t.description || '',
        lead_id: t.leadId || null,
        lead_name: t.leadName || null,
        member_ids: t.memberIds || [],
        color: t.color || 'blue',
        created_at: t.createdAt,
        updated_at: t.updatedAt,
      }));
      const { error } = await supabase.from('teams').upsert(payloads, { onConflict: 'id' });
      return !error;
    } catch {
      return false;
    }
  }

  public async deleteTeam(teamId: string): Promise<boolean> {
    if (!isSupabaseConfigured) return true;
    try {
      const { error } = await supabase.from('teams').delete().eq('id', teamId);
      return !error;
    } catch {
      return false;
    }
  }

  // ==================== TASKS ====================
  public async fetchTasks(): Promise<Task[] | null> {
    if (!isSupabaseConfigured) return null;
    try {
      const { data, error } = await supabase.from('tasks').select('*').order('created_at', { ascending: false });
      if (error) {
        console.warn('Supabase fetchTasks warning:', error.message);
        this.checkSchemaError(error);
        return null;
      }
      this.dbStatus = 'CONNECTED';
      if (!data) return [];
      return data.map(mapTaskRowToTask);
    } catch (e) {
      console.warn('Supabase fetchTasks exception:', e);
      return null;
    }
  }

  public async upsertTask(task: Task): Promise<boolean> {
    if (!isSupabaseConfigured) return true;
    try {
      const payload: any = {
        id: task.id,
        title: task.title,
        description: task.description || '',
        project_id: task.projectId || null,
        project_name: task.projectName,
        client_name: task.clientName,
        assigned_employee_id: task.assignedEmployeeId || null,
        assigned_employee_name: task.assignedEmployeeName,
        created_by_id: task.createdById || null,
        created_by_name: task.createdByName,
        priority: task.priority,
        due_date: task.dueDate || null,
        status: task.status,
        progress: task.progress ?? 0,
        blocker: task.blocker || null,
        next_action: task.nextAction || '',
        notes: task.notes || '',
        reference_link: task.referenceLink || '',
        estimated_effort: task.estimatedEffort || '',
        expected_completion_date: task.expectedCompletionDate || null,
        attachments: task.attachments || [],
        completed_at: task.completedAt || null,
        completed_by: task.completedBy || null,
        was_overdue: task.wasOverdue ?? false,
        carried_forward: task.carriedForward ?? false,
        created_at: task.createdAt || new Date().toISOString(),
        updated_at: task.updatedAt || new Date().toISOString(),
      };

      let currentPayload = { ...payload };
      let { error } = await supabase.from('tasks').upsert(currentPayload, { onConflict: 'id' });

      // If Postgres schema cache / missing column error (PGRST204), dynamically strip missing column and retry
      while (error && error.code === 'PGRST204') {
        const match = error.message?.match(/Could not find the '([^']+)' column/i);
        const missingColumn = match ? match[1] : null;
        if (missingColumn && missingColumn in currentPayload) {
          console.warn(`[Supabase] Table 'tasks' missing optional column '${missingColumn}'. Retrying without it.`);
          delete currentPayload[missingColumn];
          const retryRes = await supabase.from('tasks').upsert(currentPayload, { onConflict: 'id' });
          error = retryRes.error;
        } else {
          break;
        }
      }

      if (error) {
        console.error('[Supabase] upsertTask failed:', {
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
          taskId: task.id,
          assignedEmployeeId: task.assignedEmployeeId,
          projectId: task.projectId,
          createdById: task.createdById,
        });
        return false;
      }
      return true;
    } catch (error) {
      console.error('[Supabase] upsertTask exception:', error);
      return false;
    }
  }

  public async upsertTasks(tasks: Task[]): Promise<boolean> {
    if (!isSupabaseConfigured || tasks.length === 0) return true;
    try {
      const payloads = tasks.map((task) => ({
        id: task.id,
        title: task.title,
        description: task.description || '',
        project_id: task.projectId || null,
        project_name: task.projectName,
        client_name: task.clientName,
        assigned_employee_id: task.assignedEmployeeId || null,
        assigned_employee_name: task.assignedEmployeeName,
        created_by_id: task.createdById || null,
        created_by_name: task.createdByName,
        priority: task.priority,
        due_date: task.dueDate || null,
        status: task.status,
        progress: task.progress ?? 0,
        blocker: task.blocker || null,
        next_action: task.nextAction || '',
        notes: task.notes || '',
        reference_link: task.referenceLink || '',
        estimated_effort: task.estimatedEffort || '',
        expected_completion_date: task.expectedCompletionDate || null,
        attachments: task.attachments || [],
        completed_at: task.completedAt || null,
        completed_by: task.completedBy || null,
        was_overdue: task.wasOverdue ?? false,
        carried_forward: task.carriedForward ?? false,
        created_at: task.createdAt || new Date().toISOString(),
        updated_at: task.updatedAt || new Date().toISOString(),
      }));
      const { error } = await supabase.from('tasks').upsert(payloads, { onConflict: 'id' });
      if (error) {
        console.warn('Supabase upsertTasks batch failed, falling back to individual upserts:', error.message);
        let allSuccess = true;
        for (const task of tasks) {
          const ok = await this.upsertTask(task);
          if (!ok) allSuccess = false;
        }
        return allSuccess;
      }
      return true;
    } catch (e) {
      console.error('Supabase upsertTasks exception:', e);
      let allSuccess = true;
      for (const task of tasks) {
        const ok = await this.upsertTask(task);
        if (!ok) allSuccess = false;
      }
      return allSuccess;
    }
  }

  public async deleteTask(taskId: string): Promise<boolean> {
    if (!isSupabaseConfigured) return true;
    try {
      // 1. Delete task from tasks table
      const { error } = await supabase.from('tasks').delete().eq('id', taskId);
      if (error) {
        console.error('Supabase deleteTask error:', error);
        return false;
      }
      // 2. Cascade delete related notifications from notifications table
      await supabase.from('notifications').delete().eq('task_id', taskId);
      // 3. Cascade delete related activities from activities table
      await supabase.from('activities').delete().eq('task_id', taskId);

      return true;
    } catch (e) {
      console.error('Supabase deleteTask exception:', e);
      return false;
    }
  }

  // ==================== ACTIVITIES ====================
  public async fetchActivities(): Promise<TaskActivity[] | null> {
    if (!isSupabaseConfigured) return null;
    try {
      const { data, error } = await supabase.from('activities').select('*').order('timestamp', { ascending: false }).limit(100);
      if (error) {
        console.warn('Supabase fetchActivities warning:', error.message);
        return null;
      }
      if (!data) return [];
      return data.map(mapActivityRowToActivity);
    } catch (e) {
      console.warn('Supabase fetchActivities exception:', e);
      return null;
    }
  }

  public async upsertActivity(activity: TaskActivity): Promise<boolean> {
    if (!isSupabaseConfigured) return true;
    try {
      const payload = {
        id: activity.id,
        task_id: activity.taskId,
        task_title: activity.taskTitle || '',
        user_id: activity.userId || null,
        user_name: activity.userName,
        user_role: activity.userRole,
        action: activity.action,
        previous_value: activity.previousValue || null,
        new_value: activity.newValue || null,
        timestamp: activity.timestamp,
      };
      const { error } = await supabase.from('activities').upsert(payload, { onConflict: 'id' });
      if (error) {
        console.error('Supabase upsertActivity error:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Supabase upsertActivity exception:', e);
      return false;
    }
  }

  public async upsertActivities(activities: TaskActivity[]): Promise<boolean> {
    if (!isSupabaseConfigured || activities.length === 0) return true;
    try {
      const payloads = activities.map((a) => ({
        id: a.id,
        task_id: a.taskId,
        task_title: a.taskTitle || '',
        user_id: a.userId || null,
        user_name: a.userName,
        user_role: a.userRole,
        action: a.action,
        previous_value: a.previousValue || null,
        new_value: a.newValue || null,
        timestamp: a.timestamp,
      }));
      const { error } = await supabase.from('activities').upsert(payloads, { onConflict: 'id' });
      if (error) {
        console.error('Supabase upsertActivities error:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Supabase upsertActivities exception:', e);
      return false;
    }
  }

  // ==================== NOTIFICATIONS ====================
  public async fetchNotifications(): Promise<Notification[] | null> {
    if (!isSupabaseConfigured) return null;
    try {
      const { data, error } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100);
      if (error) {
        console.warn('Supabase fetchNotifications warning:', error.message);
        return null;
      }
      if (!data) return [];
      return data.map(mapNotificationRowToNotification);
    } catch (e) {
      console.warn('Supabase fetchNotifications exception:', e);
      return null;
    }
  }

  public async upsertNotification(notification: Notification): Promise<boolean> {
    if (!isSupabaseConfigured) return true;
    try {
      const payload = {
        id: notification.id,
        user_id: notification.userId,
        type: notification.type,
        title: notification.title,
        message: notification.message,
        task_id: notification.taskId || null,
        read: notification.read || false,
        created_at: notification.createdAt,
      };
      const { error } = await supabase.from('notifications').upsert(payload, { onConflict: 'id' });
      if (error) {
        console.error('Supabase upsertNotification error:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Supabase upsertNotification exception:', e);
      return false;
    }
  }

  public async upsertNotifications(notifications: Notification[]): Promise<boolean> {
    if (!isSupabaseConfigured || notifications.length === 0) return true;
    try {
      const payloads = notifications.map((n) => ({
        id: n.id,
        user_id: n.userId,
        type: n.type,
        title: n.title,
        message: n.message,
        task_id: n.taskId || null,
        read: n.read || false,
        created_at: n.createdAt,
      }));
      const { error } = await supabase.from('notifications').upsert(payloads, { onConflict: 'id' });
      if (error) {
        console.error('Supabase upsertNotifications error:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Supabase upsertNotifications exception:', e);
      return false;
    }
  }

  public async deleteNotification(notificationId: string): Promise<boolean> {
    if (!isSupabaseConfigured) return true;
    try {
      const { error } = await supabase.from('notifications').delete().eq('id', notificationId);
      if (error) {
        console.error('Supabase deleteNotification error:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Supabase deleteNotification exception:', e);
      return false;
    }
  }

  public async deleteNotificationsForUser(userId: string, readOnly = false): Promise<boolean> {
    if (!isSupabaseConfigured) return true;
    try {
      let query = supabase.from('notifications').delete().eq('user_id', userId);
      if (readOnly) {
        query = query.eq('read', true);
      }
      const { error } = await query;
      if (error) {
        console.error('Supabase deleteNotificationsForUser error:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Supabase deleteNotificationsForUser exception:', e);
      return false;
    }
  }

  // ==================== INVOICES ====================
  private toInvoiceRow(inv: Invoice) {
    return {
      id: inv.id,
      invoice_number: inv.invoiceNumber,
      project_id: inv.projectId || null,
      client_name: inv.clientName,
      company_name: inv.companyName || '',
      billing_address: inv.billingAddress || '',
      gstin: inv.gstin || '',
      state: inv.state || '',
      contact_number: inv.contactNumber || '',
      email: inv.email || '',
      invoice_date: inv.invoiceDate,
      due_date: inv.dueDate,
      reference_number: inv.referenceNumber || '',
      payment_terms: inv.paymentTerms || '',
      place_of_supply: inv.placeOfSupply || '',
      items: inv.items || [],
      subtotal: inv.subtotal ?? 0,
      total_discount: inv.totalDiscount ?? 0,
      total_tax: inv.totalTax ?? 0,
      total_amount: inv.totalAmount ?? 0,
      paid_amount: inv.paidAmount ?? 0,
      outstanding_amount: inv.outstandingAmount ?? 0,
      status: inv.status,
      payment_status: inv.paymentStatus,
      notes: inv.notes || '',
      terms_and_conditions: inv.termsAndConditions || '',
      ...(inv.customFields && Object.keys(inv.customFields).length > 0
        ? { custom_fields: inv.customFields }
        : {}),
      created_by_id: inv.createdById || null,
      created_by_name: inv.createdByName || null,
      created_at: inv.createdAt,
      updated_at: inv.updatedAt,
    };
  }

  public async fetchInvoices(): Promise<Invoice[] | null> {
    if (!isSupabaseConfigured || !invoiceApi.hasValidToken()) return null;
    const res = await invoiceApi.invoke('sync_all');
    if (!res.ok || !Array.isArray(res.invoices)) return null;
    return res.invoices
      .map(mapInvoiceRowToInvoice)
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  public async upsertInvoice(
    invoice: Invoice,
    allocateNumber = false,
    expectedUpdatedAt?: string
  ): Promise<{ ok: boolean; error?: string; invoiceNumber?: string; conflict?: boolean }> {
    if (!isSupabaseConfigured) return { ok: true, invoiceNumber: invoice.invoiceNumber };
    const res = await invoiceApi.invoke('upsert_invoice', {
      row: this.toInvoiceRow(invoice),
      allocateNumber,
      ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}),
    });
    return {
      ok: Boolean(res.ok),
      error: res.error,
      invoiceNumber: res.invoiceNumber || invoice.invoiceNumber,
      conflict: res.conflict,
    };
  }

  public async upsertInvoices(invoices: Invoice[]): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured || invoices.length === 0) return { ok: true };
    const res = await invoiceApi.invoke('upsert_invoices', {
      rows: invoices.map((i) => this.toInvoiceRow(i)),
    });
    return { ok: Boolean(res.ok), error: res.error };
  }

  public async deleteInvoice(invoiceId: string): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured) return { ok: true };
    const res = await invoiceApi.invoke('delete_invoice', { id: invoiceId });
    return { ok: Boolean(res.ok), error: res.error };
  }

  // ==================== INVOICE PAYMENTS ====================
  private toInvoicePaymentRow(p: InvoicePayment) {
    return {
      id: p.id,
      payment_number: p.paymentNumber,
      invoice_id: p.invoiceId,
      invoice_number: p.invoiceNumber,
      project_id: p.projectId || null,
      client_name: p.clientName,
      amount: p.amount,
      payment_date: p.paymentDate,
      payment_method: p.paymentMethod,
      reference_id: p.referenceId || '',
      notes: p.notes || '',
      recorded_by_name: p.recordedByName || null,
      created_at: p.createdAt,
    };
  }

  public async fetchInvoicePayments(): Promise<InvoicePayment[] | null> {
    if (!isSupabaseConfigured || !invoiceApi.hasValidToken()) return null;
    const res = await invoiceApi.invoke('sync_all');
    if (!res.ok || !Array.isArray(res.payments)) return null;
    return res.payments.map(mapInvoicePaymentRowToPayment);
  }

  public async upsertInvoicePayment(
    payment: InvoicePayment
  ): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured) return { ok: true };
    const res = await invoiceApi.invoke('upsert_payment', {
      row: this.toInvoicePaymentRow(payment),
    });
    return { ok: Boolean(res.ok), error: res.error };
  }

  public async upsertInvoicePayments(
    payments: InvoicePayment[]
  ): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured || payments.length === 0) return { ok: true };
    const res = await invoiceApi.invoke('upsert_payments', {
      rows: payments.map((p) => this.toInvoicePaymentRow(p)),
    });
    return { ok: Boolean(res.ok), error: res.error };
  }

  public async deleteInvoicePayment(paymentId: string): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured) return { ok: true };
    const res = await invoiceApi.invoke('delete_payment', { id: paymentId });
    return { ok: Boolean(res.ok), error: res.error };
  }

  // ==================== INVOICE FOLLOW-UPS ====================
  private toInvoiceFollowUpRow(f: InvoiceFollowUp) {
    return {
      id: f.id,
      invoice_id: f.invoiceId,
      invoice_number: f.invoiceNumber,
      project_id: f.projectId || null,
      client_name: f.clientName,
      outstanding_amount: f.outstandingAmount ?? 0,
      follow_up_date: f.followUpDate,
      channel: f.channel,
      notes: f.notes || '',
      status: f.status,
      completed_at: f.completedAt || null,
      created_at: f.createdAt,
      updated_at: f.updatedAt,
    };
  }

  public async fetchInvoiceFollowUps(): Promise<InvoiceFollowUp[] | null> {
    if (!isSupabaseConfigured || !invoiceApi.hasValidToken()) return null;
    const res = await invoiceApi.invoke('sync_all');
    if (!res.ok || !Array.isArray(res.followUps)) return null;
    return res.followUps.map(mapInvoiceFollowUpRowToFollowUp);
  }

  public async upsertInvoiceFollowUp(
    followUp: InvoiceFollowUp
  ): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured) return { ok: true };
    const res = await invoiceApi.invoke('upsert_followup', {
      row: this.toInvoiceFollowUpRow(followUp),
    });
    return { ok: Boolean(res.ok), error: res.error };
  }

  public async upsertInvoiceFollowUps(
    followUps: InvoiceFollowUp[]
  ): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured || followUps.length === 0) return { ok: true };
    const res = await invoiceApi.invoke('upsert_followups', {
      rows: followUps.map((f) => this.toInvoiceFollowUpRow(f)),
    });
    return { ok: Boolean(res.ok), error: res.error };
  }

  public async deleteInvoiceFollowUp(followUpId: string): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured) return { ok: true };
    const res = await invoiceApi.invoke('delete_followup', { id: followUpId });
    return { ok: Boolean(res.ok), error: res.error };
  }

  // ==================== INVOICE SETTINGS ====================
  public async fetchInvoiceSettings(): Promise<InvoiceSettings | null> {
    if (!isSupabaseConfigured || !invoiceApi.hasValidToken()) return null;
    const res = await invoiceApi.invoke('sync_all');
    return res.ok && res.settings ? mapInvoiceSettingsRowToSettings(res.settings) : null;
  }

  public async upsertInvoiceSettings(
    settings: InvoiceSettings
  ): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured) return { ok: true };
    const payload = {
      id: 'default',
      firm_name: settings.firmName,
      firm_tagline: settings.firmTagline || '',
      firm_address: settings.firmAddress,
      firm_state: settings.firmState,
      firm_gstin: settings.firmGstin,
      firm_phone: settings.firmPhone,
      firm_email: settings.firmEmail,
      invoice_prefix: settings.invoicePrefix,
      next_sequence_number: settings.nextSequenceNumber,
      default_payment_terms: settings.defaultPaymentTerms,
      default_tax_rate: settings.defaultTaxRate,
      bank_name: settings.bankName || '',
      bank_account_number: settings.bankAccountNumber || '',
      bank_ifsc: settings.bankIfsc || '',
      upi_id: settings.upiId || '',
      default_notes: settings.defaultNotes || '',
      default_terms: settings.defaultTerms || '',
      updated_at: new Date().toISOString(),
    };
    const res = await invoiceApi.invoke('save_settings', { row: payload });
    return { ok: Boolean(res.ok), error: res.error };
  }

  // ==================== SERVICES / PRODUCTS ====================
  public mapServiceRowToService(row: any): Service {
    return {
      id: row.id,
      name: row.name,
      description: row.description || '',
      category: row.category || 'Other',
      icon: row.icon || 'layers',
      subServices: Array.isArray(row.sub_services) ? row.sub_services : [],
      sku: row.sku || '',
      hsnSac: row.hsn_sac || '',
      gstRate: row.gst_rate !== undefined && row.gst_rate !== null ? Number(row.gst_rate) : 18,
      unit: row.unit || 'Service',
      rate: row.rate !== undefined && row.rate !== null ? Number(row.rate) : 0,
      status: row.status || 'ACTIVE',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  public async upsertService(service: Service): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured || !invoiceApi.hasValidToken()) return { ok: true };
    const payload = {
      id: service.id,
      name: service.name,
      description: service.description || '',
      category: service.category || 'Other',
      icon: service.icon || 'layers',
      sub_services: service.subServices || [],
      sku: service.sku || '',
      hsn_sac: service.hsnSac || '',
      gst_rate: service.gstRate ?? 18,
      unit: service.unit || 'Service',
      rate: service.rate ?? 0,
      status: service.status || 'ACTIVE',
      created_at: service.createdAt,
      updated_at: service.updatedAt,
    };
    const res = await invoiceApi.invoke('upsert_service', { row: payload });
    return { ok: Boolean(res.ok), error: res.error };
  }

  public async deleteService(serviceId: string): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured || !invoiceApi.hasValidToken()) return { ok: true };
    const res = await invoiceApi.invoke('delete_service', { id: serviceId });
    return { ok: Boolean(res.ok), error: res.error };
  }

  // ==================== CUSTOM FIELD CONFIGS ====================
  public mapCustomFieldRowToConfig(row: any): CustomFieldConfig {
    return {
      id: row.id,
      entityType: row.entity_type || 'INVOICE',
      fieldKey: row.field_key,
      label: row.label,
      fieldType: row.field_type,
      required: Boolean(row.required),
      enabled: row.enabled !== false,
      options: Array.isArray(row.options) ? row.options : [],
      placeholder: row.placeholder || '',
      sortOrder: Number(row.sort_order ?? 0),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  public async saveCustomFieldConfigs(
    configs: CustomFieldConfig[],
    entityType: 'INVOICE' = 'INVOICE'
  ): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured || !invoiceApi.hasValidToken()) return { ok: true };
    const rows = configs.map((c, idx) => ({
      id: c.id,
      entity_type: entityType,
      field_key: c.fieldKey,
      label: c.label,
      field_type: c.fieldType,
      required: Boolean(c.required),
      enabled: Boolean(c.enabled),
      options: c.options || [],
      placeholder: c.placeholder || '',
      sort_order: c.sortOrder ?? idx,
      created_at: c.createdAt,
      updated_at: c.updatedAt,
    }));
    const res = await invoiceApi.invoke('save_custom_fields', { entityType, rows });
    return { ok: Boolean(res.ok), error: res.error };
  }

  // ==================== FULL INITIAL SYNC ====================
  public async performFullSync(
    localData: {
      users: User[];
      projects: Project[];
      teams?: Team[];
      tasks: Task[];
      activities: TaskActivity[];
      notifications: Notification[];
      invoices?: Invoice[];
      invoicePayments?: InvoicePayment[];
      invoiceFollowUps?: InvoiceFollowUp[];
      invoiceSettings?: InvoiceSettings;
      services?: Service[];
      customFieldConfigs?: CustomFieldConfig[];
    },
    onSynced: (cloudData: {
      users: User[];
      projects: Project[];
      teams: Team[];
      tasks: Task[];
      activities: TaskActivity[];
      notifications: Notification[];
      invoices: Invoice[];
      invoicePayments: InvoicePayment[];
      invoiceFollowUps: InvoiceFollowUp[];
      invoiceSettings?: InvoiceSettings;
      services: Service[] | null;
      customFieldConfigs: CustomFieldConfig[] | null;
    }) => void
  ): Promise<void> {
    if (!isSupabaseConfigured) return;
    if (this.isSyncing) return;
    this.isSyncing = true;

    try {
      const [
        remoteUsers,
        remoteProjects,
        remoteTeams,
        remoteTasks,
        remoteActivities,
        remoteNotifs,
        invoiceBundle,
      ] = await Promise.all([
        this.fetchUsers(),
        this.fetchProjects(),
        this.fetchTeams(),
        this.fetchTasks(),
        this.fetchActivities(),
        this.fetchNotifications(),
        invoiceApi.hasValidToken() ? invoiceApi.invoke('sync_all') : Promise.resolve(null),
      ]);

      const remoteInvoices =
        invoiceBundle && invoiceBundle.ok && Array.isArray(invoiceBundle.invoices)
          ? invoiceBundle.invoices.map(mapInvoiceRowToInvoice)
          : null;
      const remotePayments =
        invoiceBundle && invoiceBundle.ok && Array.isArray(invoiceBundle.payments)
          ? invoiceBundle.payments.map(mapInvoicePaymentRowToPayment)
          : null;
      const remoteFollowUps =
        invoiceBundle && invoiceBundle.ok && Array.isArray(invoiceBundle.followUps)
          ? invoiceBundle.followUps.map(mapInvoiceFollowUpRowToFollowUp)
          : null;
      const remoteInvSettings =
        invoiceBundle && invoiceBundle.ok && invoiceBundle.settings
          ? mapInvoiceSettingsRowToSettings(invoiceBundle.settings)
          : null;
      const remoteServices =
        invoiceBundle && invoiceBundle.ok && Array.isArray(invoiceBundle.services)
          ? invoiceBundle.services.map((r: any) => this.mapServiceRowToService(r))
          : null;
      const remoteCustomFieldConfigs =
        invoiceBundle && invoiceBundle.ok && Array.isArray(invoiceBundle.customFieldConfigs)
          ? invoiceBundle.customFieldConfigs.map((r: any) => this.mapCustomFieldRowToConfig(r))
          : null;

      // STRICT DATABASE-FIRST DATA:
      // When Supabase is configured, all data comes exclusively from the database.
      // If tables don't exist yet (null), collections are strictly empty [] (0 records).
      const finalUsers: User[] = remoteUsers !== null ? remoteUsers : [];
      const finalProjects: Project[] = remoteProjects !== null ? remoteProjects : [];
      const finalTeams: Team[] = remoteTeams !== null ? remoteTeams : [];
      const finalTasks: Task[] = remoteTasks !== null ? remoteTasks : [];
      const finalActivities: TaskActivity[] = remoteActivities !== null ? remoteActivities : [];
      const finalNotifs: Notification[] = remoteNotifs !== null ? remoteNotifs : [];

      // Global server-side one-time migration for pre-existing localStorage invoices:
      // Uses public.invoice_settings.local_migration_status ('NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED')
      // + transactional RPC migrate_local_invoice_data. Empty cloud lists after completion NEVER re-upload stale local data.
      let finalInvoices: Invoice[] = remoteInvoices !== null ? remoteInvoices : (localData.invoices || []);
      let finalPayments: InvoicePayment[] = remotePayments !== null ? remotePayments : (localData.invoicePayments || []);
      let finalFollowUps: InvoiceFollowUp[] = remoteFollowUps !== null ? remoteFollowUps : (localData.invoiceFollowUps || []);

      const serverMigrationCompleted = Boolean(invoiceBundle?.migrationCompleted);
      const serverMigrationStatus = invoiceBundle?.migrationStatus || 'NOT_STARTED';
      if (
        remoteInvoices !== null &&
        !serverMigrationCompleted &&
        serverMigrationStatus !== 'COMPLETED' &&
        remoteInvoices.length === 0 &&
        (localData.invoices?.length || 0) > 0
      ) {
        const migRes = await invoiceApi.invoke('migrate_local_data', {
          invoices: (localData.invoices || []).map((i) => this.toInvoiceRow(i)),
          payments: (localData.invoicePayments || []).map((p) => this.toInvoicePaymentRow(p)),
          followUps: (localData.invoiceFollowUps || []).map((f) => this.toInvoiceFollowUpRow(f)),
        });
        if (migRes.ok && migRes.migrated) {
          finalInvoices = localData.invoices || [];
          finalPayments = localData.invoicePayments || [];
          finalFollowUps = localData.invoiceFollowUps || [];
        }
      }

      onSynced({
        users: finalUsers,
        projects: finalProjects,
        teams: finalTeams,
        tasks: finalTasks,
        activities: finalActivities,
        notifications: finalNotifs,
        invoices: finalInvoices,
        invoicePayments: finalPayments,
        invoiceFollowUps: finalFollowUps,
        invoiceSettings: remoteInvSettings || localData.invoiceSettings,
        services: remoteServices,
        customFieldConfigs: remoteCustomFieldConfigs,
      });
    } catch (e) {
      console.warn('Full Supabase sync exception:', e);
    } finally {
      this.isSyncing = false;
    }
  }
}

export const supabaseDb = new SupabaseDbService();
