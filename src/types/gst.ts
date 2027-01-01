export type GSTReturnStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'FILED'
  | 'NOT_APPLICABLE'
  | 'AMENDED';

export interface GSTMonthlySummaryRecord {
  id: string;
  clientId?: string;
  clientName: string;
  gstin: string;
  tradeName?: string;
  state?: string;
  reportingMonth: string; // YYYY-MM
  reportingYear: number;
  monthNumber: number; // 1 - 12

  // Return tracking
  gstr1Status: GSTReturnStatus;
  gstr1Amount?: number;
  gstr1FiledDate?: string;
  gstr1Arn?: string;
  gstr1UpdatedById?: string;
  gstr1UpdatedByName?: string;
  gstr1UpdatedAt?: string;

  gstr2bStatus: GSTReturnStatus;
  gstr2bAmount?: number;
  gstr2bReconciledDate?: string;
  gstr2bItcAmount: number;
  gstr2bUpdatedById?: string;
  gstr2bUpdatedByName?: string;
  gstr2bUpdatedAt?: string;

  gstr2aStatus: GSTReturnStatus;
  gstr2aAmount?: number;
  gstr2aReviewedDate?: string;
  gstr2aUpdatedById?: string;
  gstr2aUpdatedByName?: string;
  gstr2aUpdatedAt?: string;

  gstr3bStatus: GSTReturnStatus;
  gstr3bAmount?: number;
  gstr3bFiledDate?: string;
  gstr3bArn?: string;
  gstr3bUpdatedById?: string;
  gstr3bUpdatedByName?: string;
  gstr3bUpdatedAt?: string;

  gstr3bSummary?: {
    salesTaxable: number;
    purchaseTaxable: number;
    totalTaxPayable: number;
  };

  // GSTR-3B Taxable Summary & Tax Liability
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  lateFees: number;
  interest: number;
  itcClaimed: number;
  netTaxPayable: number;

  // TDS / F7 Applicability
  tdsApplicable: boolean;
  tdsAmount: number;
  f7Applicable: boolean;
  f7Remarks?: string;

  // Employee Attribution
  assignedEmployeeId?: string;
  assignedEmployeeName: string;
  lastUpdatedById?: string;
  lastUpdatedByName: string;

  currentRemark?: string;
  version: number;
  isArchived?: boolean;
  archivedAt?: string;
  archivedById?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GSTAmendmentRecord {
  id: string;
  summaryId: string;
  version: number;
  returnType: 'GSTR-1' | 'GSTR-2B' | 'GSTR-2A' | 'GSTR-3B' | 'GENERAL';
  fieldChanged: string;
  previousValue: string;
  newValue: string;
  reason: string;
  amendedById?: string;
  amendedByName: string;
  createdAt: string;
}

export interface GSTRemarkRecord {
  id: string;
  summaryId: string;
  version: number;
  remark: string;
  category: 'FILING' | 'RECONCILIATION' | 'CLIENT_FOLLOWUP' | 'TDS_F7' | 'GENERAL';
  createdById?: string;
  createdByName: string;
  createdAt: string;
}

export interface GSTAuditLogRecord {
  id: string;
  summaryId?: string;
  clientName?: string;
  gstin?: string;
  action:
    | 'CREATED'
    | 'UPDATED'
    | 'AMENDMENT_ADDED'
    | 'REMARK_ADDED'
    | 'CREDENTIAL_ADDED'
    | 'CREDENTIAL_UPDATED'
    | 'CREDENTIAL_VIEWED'
    | 'CREDENTIAL_DELETED'
    | 'DELETED';
  fieldChanged?: string;
  oldValue?: string;
  newValue?: string;
  details: string;
  performedById?: string;
  performedByName: string;
  performedByRole?: string;
  createdAt: string;
}

export interface GSTPortalCredential {
  id: string;
  clientId?: string;
  clientName: string;
  gstin: string;
  username: string;
  passwordEncoded?: string; // Never returned by credentials-list; decrypted server-side only on reveal
  encryptionIv?: string;
  encryptionAlg?: string;
  keyVersion?: number;
  registeredMobile?: string;
  registeredEmail?: string;
  notes?: string;
  lastVerifiedAt?: string;
  updatedById?: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface GSTMonthlySummaryFilter {
  search: string;
  gstr1Status: GSTReturnStatus | 'ALL';
  gstr2bStatus: GSTReturnStatus | 'ALL';
  gstr2aStatus: GSTReturnStatus | 'ALL';
  gstr3bStatus: GSTReturnStatus | 'ALL';
  employeeId: string;
  tdsOrF7: 'ALL' | 'TDS' | 'F7' | 'BOTH' | 'NONE';
}
