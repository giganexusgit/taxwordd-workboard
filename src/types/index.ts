export type UserRole = 'ADMIN' | 'MANAGER' | 'EMPLOYEE';

export type TaskStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'REVIEW' | 'BLOCKED' | 'DONE';

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type ProjectStatus = 'ACTIVE' | 'COMPLETED' | 'ON_HOLD' | 'ARCHIVED';

export type QuickFilterType = 'all' | 'active' | 'today' | 'upcoming' | 'overdue' | 'blocked' | 'completed';

export type NotificationType =
  | 'NEW_TASK_ASSIGNED'
  | 'DUE_TODAY'
  | 'OVERDUE'
  | 'BLOCKED'
  | 'RETURNED_FOR_REVIEW'
  | 'COMPLETED'
  | 'STATUS_CHANGE'
  | 'MONTHLY_REPORT_AVAILABLE'
  | 'PERIOD_CLOSING';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  pin: string; // 6 digits
  active: boolean;
  avatar?: string;
  initials: string;
  department?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  projectName: string;
  clientName: string;
  status: ProjectStatus;
  description?: string;
  companyName?: string;
  billingAddress?: string;
  gstin?: string;
  state?: string;
  contactNumber?: string;
  whatsappNumber?: string;
  email?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Team {
  id: string;
  name: string;
  description?: string;
  department?: string;
  leadId?: string;
  leadName?: string;
  memberIds: string[];
  color?: string; // 'blue' | 'emerald' | 'violet' | 'amber' | 'rose' | 'indigo' | 'cyan'
  createdAt: string;
  updatedAt: string;
}

export type DocumentCategory = 'PRD' | 'FRD' | 'TECH_SPEC' | 'DESIGN' | 'OTHER';

export interface TaskAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  category: DocumentCategory;
  dataUrl?: string;
  uploadedAt: string;
  uploadedByName?: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  projectId: string;
  projectName: string;
  clientName: string;
  assignedEmployeeId?: string;
  assignedEmployeeName?: string;
  createdById: string;
  createdByName: string;
  priority: TaskPriority;
  dueDate?: string; // YYYY-MM-DD
  status: TaskStatus;
  progress: number; // 0 - 100
  blocker?: string; // Required if status is BLOCKED
  nextAction: string; // Core principle: exactly one clear next action
  notes?: string;
  referenceLink?: string;
  estimatedEffort?: string; // e.g. "4h", "2 days"
  expectedCompletionDate?: string; // YYYY-MM-DD
  attachments?: TaskAttachment[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  completedBy?: string;
  carriedForward?: boolean;
  wasOverdue?: boolean;
}

export interface TaskActivity {
  id: string;
  taskId: string;
  taskTitle?: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  action: string;
  previousValue?: string;
  newValue?: string;
  timestamp: string;
}

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  taskId?: string;
  read: boolean;
  createdAt: string;
}

export interface MonthlyReportFilter {
  month: string; // YYYY-MM
  employeeId?: string;
  projectId?: string;
  status?: TaskStatus | 'ALL';
  priority?: TaskPriority | 'ALL';
  dueDateFrom?: string;
  dueDateTo?: string;
}

export interface MonthlySummaryMetrics {
  totalTasks: number;
  completed: number;
  active: number;
  overdue: number;
  blocked: number;
  dueSoon: number;
  onTimeCompletion: number;
  completionRate: number; // percentage 0-100
  delayedOrCarriedForward: number;
}

export interface EmployeePerformanceSummary {
  employeeId: string;
  employeeName: string;
  role: UserRole;
  department?: string;
  assigned: number;
  completed: number;
  active: number;
  overdue: number;
  blocked: number;
  completionRate: number; // percentage
  onTimeCompletionRate: number; // percentage
}

export interface ProjectSummaryMetrics {
  projectId: string;
  projectName: string;
  clientName: string;
  status: ProjectStatus;
  totalTasks: number;
  completed: number;
  active: number;
  overdue: number;
  blocked: number;
  completionRate: number;
}

export interface DetailedTaskReportRow {
  taskId: string;
  title: string;
  ownerName: string;
  projectName: string;
  clientName: string;
  createdAt: string;
  dueDate: string;
  completedAt?: string;
  status: TaskStatus;
  priority: TaskPriority;
  isOnTime: boolean;
  isOverdue: boolean;
  wasCompletedLate: boolean;
  delayDays: number;
  isCarriedForward: boolean;
  nextAction: string;
}

export interface SystemStats {
  totalUsers: number;
  activeUsers: number;
  totalProjects: number;
  totalTasks: number;
  totalActivities: number;
  totalNotifications: number;
  storageUsageBytes: number;
  lastBackupDate?: string;
}

export type ServiceStatus = 'ACTIVE' | 'INACTIVE';

export interface SubService {
  id: string;
  name: string;
}

export interface Service {
  id: string;
  name: string;
  description: string;
  category: string;
  icon?: string;
  subServices: SubService[];
  sku?: string;
  hsnSac?: string;
  gstRate?: number;
  unit?: string;
  rate?: number;
  status: ServiceStatus;
  createdAt: string;
  updatedAt: string;
}

export type CustomFieldType = 'text' | 'number' | 'date' | 'dropdown' | 'checkbox' | 'textarea';

export interface CustomFieldConfig {
  id: string;
  entityType: 'INVOICE';
  fieldKey: string;
  label: string;
  fieldType: CustomFieldType;
  required: boolean;
  enabled: boolean;
  options?: string[];
  placeholder?: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export type InvoiceStatus = 'DRAFT' | 'SENT' | 'PARTIAL' | 'PAID' | 'OVERDUE' | 'CANCELLED';

export type PaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID';

export type PaymentMethod = 'BANK_TRANSFER' | 'UPI' | 'CASH' | 'CHEQUE' | 'CARD' | 'OTHER';

export type FollowUpStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED';

export interface InvoiceLineItem {
  id: string;
  serviceId?: string;
  serviceName: string;
  subServiceId?: string;
  subServiceName?: string;
  sku?: string;
  hsnSac?: string;
  description: string;
  quantity: number;
  unit: string;
  rate: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  projectId: string;
  clientName: string;
  companyName: string;
  billingAddress?: string;
  gstin?: string;
  state?: string;
  contactNumber?: string;
  whatsappNumber?: string;
  email?: string;
  invoiceDate: string;
  dueDate: string;
  referenceNumber?: string;
  paymentTerms?: string;
  placeOfSupply?: string;
  items: InvoiceLineItem[];
  subtotal: number;
  totalDiscount: number;
  totalTax: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  status: InvoiceStatus;
  paymentStatus: PaymentStatus;
  notes?: string;
  termsAndConditions?: string;
  customFields?: Record<string, string | number | boolean>;
  createdById?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoicePayment {
  id: string;
  paymentNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  projectId: string;
  clientName: string;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  referenceId?: string;
  notes?: string;
  recordedByName?: string;
  createdAt: string;
}

export interface InvoiceFollowUp {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  projectId: string;
  clientName: string;
  outstandingAmount: number;
  followUpDate: string;
  channel: 'CALL' | 'EMAIL' | 'WHATSAPP' | 'MEETING';
  notes: string;
  status: FollowUpStatus;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceSettings {
  firmName: string;
  firmTagline?: string;
  firmAddress: string;
  firmState: string;
  firmGstin: string;
  firmPhone: string;
  firmEmail: string;
  invoicePrefix: string;
  nextSequenceNumber: number;
  defaultPaymentTerms: string;
  defaultTaxRate: number;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  upiId?: string;
  defaultNotes?: string;
  defaultTerms?: string;
}
