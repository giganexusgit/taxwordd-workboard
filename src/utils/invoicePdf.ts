import { Invoice, InvoiceSettings } from '../types';
import { formatINR } from '../components/invoices/invoiceUtils';

function escapeHtml(str: string | undefined): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function openInvoicePrintWindow(
  invoice: Invoice,
  settings: InvoiceSettings,
  mode: 'print' | 'pdf' = 'pdf'
): boolean {
  const win = window.open('', '_blank', 'width=900,height=720');
  if (!win) return false;

  const hasLlpLineItems = invoice.items.some(
    (it) =>
      it.subServiceId === 'sub-llp-1' ||
      (it.subServiceName || '').toLowerCase().includes('form 11')
  );

  const defaultIncludedHtml = !hasLlpLineItems
    ? `<div style="font-size:10px;font-weight:700;color:#1d4ed8;text-transform:uppercase;letter-spacing:0.04em;margin-top:8px;">INCLUDED SUB-SERVICES</div>
       <ul style="margin:4px 0 0 16px;padding:0;font-size:11px;color:#334155;">
         <li><strong>Form 11</strong> (Annual Return of LLP)</li>
         <li><strong>Form 8</strong> (Statement of Account &amp; Solvency)</li>
         <li><strong>Director/Designated Partner KYC</strong> (DIR-3 KYC)</li>
       </ul>`
    : '';

  const itemRows = invoice.items
    .map(
      (item, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>
          <strong>${escapeHtml(item.serviceName)}</strong>
          ${item.subServiceName ? `<div style="font-size:11px;color:#475569;">${escapeHtml(item.subServiceName)}</div>` : ''}
          ${item.description ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">${escapeHtml(item.description)}</div>` : ''}
          ${idx === 0 ? defaultIncludedHtml : ''}
        </td>
        <td style="text-align:center;">${item.quantity} ${escapeHtml(item.unit)}</td>
        <td style="text-align:right;">${formatINR(item.rate)}</td>
        <td style="text-align:right;">${item.discount > 0 ? formatINR(item.discount) : '—'}</td>
        <td style="text-align:center;">${item.taxRate}%</td>
        <td style="text-align:right;font-weight:600;">${formatINR(item.total)}</td>
      </tr>
    `
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(invoice.invoiceNumber)} - ${escapeHtml(invoice.clientName)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 24px;
      font-size: 12px;
      line-height: 1.5;
      background: #fff;
      text-transform: uppercase;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .firm-name { font-size: 20px; font-weight: 800; color: #0f172a; margin: 0; }
    .firm-sub { font-size: 11px; color: #64748b; margin-top: 2px; }
    .inv-title { font-size: 22px; font-weight: 800; color: #1d4ed8; text-align: right; margin: 0; }
    .inv-meta { text-align: right; font-size: 11px; color: #475569; margin-top: 6px; }
    .grid-2 { display: flex; justify-content: space-between; gap: 24px; margin-bottom: 20px; }
    .box { flex: 1; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; }
    .box-title { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; margin: 0 0 6px 0; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
    th {
      background: #f1f5f9;
      color: #334155;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      padding: 8px 10px;
      border: 1px solid #e2e8f0;
      text-align: left;
    }
    td { padding: 8px 10px; border: 1px solid #e2e8f0; vertical-align: top; }
    .totals-wrap { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; }
    .notes-box { flex: 1; font-size: 11px; color: #475569; }
    .totals { width: 280px; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; }
    .totals-row { display: flex; justify-content: space-between; padding: 7px 12px; border-bottom: 1px solid #f1f5f9; }
    .totals-row.grand { background: #eff6ff; font-weight: 800; font-size: 13px; color: #1e3a8a; border-bottom: none; }
    .footer { margin-top: 32px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 10px; color: #64748b; text-align: center; }
    @media print {
      body { padding: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="firm-name">${escapeHtml(settings.firmName || 'TAXWORLDD')}</h1>
      ${settings.firmTagline ? `<div class="firm-sub">${escapeHtml(settings.firmTagline)}</div>` : ''}
      <div class="firm-sub">${escapeHtml(settings.firmAddress)}</div>
      ${settings.firmGstin ? `<div class="firm-sub"><strong>GSTIN:</strong> ${escapeHtml(settings.firmGstin)}</div>` : ''}
      ${settings.firmEmail || settings.firmPhone ? `<div class="firm-sub">${escapeHtml(settings.firmEmail)} ${settings.firmPhone ? '• ' + escapeHtml(settings.firmPhone) : ''}</div>` : ''}
    </div>
    <div>
      <div class="inv-title">${mode === 'pdf' ? 'TAX INVOICE' : 'INVOICE'}</div>
      <div class="inv-meta">
        <div><strong>Invoice #:</strong> ${escapeHtml(invoice.invoiceNumber)}</div>
        <div><strong>Date:</strong> ${escapeHtml(invoice.invoiceDate)}</div>
        <div><strong>Due Date:</strong> ${escapeHtml(invoice.dueDate)}</div>
        ${invoice.referenceNumber ? `<div><strong>Ref #:</strong> ${escapeHtml(invoice.referenceNumber)}</div>` : ''}
      </div>
    </div>
  </div>

  <div class="grid-2">
    <div class="box">
      <div class="box-title">Bill To</div>
      <div style="font-weight:700;font-size:13px;">${escapeHtml(invoice.companyName || invoice.clientName)}</div>
      ${invoice.clientName && invoice.companyName !== invoice.clientName ? `<div>Attn: ${escapeHtml(invoice.clientName)}</div>` : ''}
      ${invoice.billingAddress ? `<div>${escapeHtml(invoice.billingAddress)}</div>` : ''}
      ${invoice.state ? `<div>State: ${escapeHtml(invoice.state)}</div>` : ''}
      ${invoice.gstin ? `<div><strong>GSTIN:</strong> ${escapeHtml(invoice.gstin)}</div>` : ''}
      ${invoice.contactNumber || invoice.email ? `<div>${escapeHtml(invoice.contactNumber)} ${invoice.email ? '• ' + escapeHtml(invoice.email) : ''}</div>` : ''}
    </div>
    <div class="box">
      <div class="box-title">Invoice Details</div>
      <div><strong>Payment Terms:</strong> ${escapeHtml(invoice.paymentTerms || '—')}</div>
      <div><strong>Place of Supply:</strong> ${escapeHtml(invoice.placeOfSupply || invoice.state || '—')}</div>
      <div><strong>Status:</strong> ${escapeHtml(invoice.status)}</div>
      <div><strong>Paid:</strong> ${formatINR(invoice.paidAmount)}</div>
      <div><strong>Outstanding:</strong> ${formatINR(invoice.outstandingAmount)}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:36px;text-align:center;">#</th>
        <th>Service &amp; Description</th>
        <th style="width:90px;text-align:center;">Qty / Unit</th>
        <th style="width:95px;text-align:right;">Rate</th>
        <th style="width:85px;text-align:right;">Discount</th>
        <th style="width:65px;text-align:center;">Tax</th>
        <th style="width:105px;text-align:right;">Total</th>
      </tr>
    </thead>
    <tbody>
      ${itemRows}
    </tbody>
  </table>

  <div class="totals-wrap">
    <div class="notes-box">
      ${
        settings.bankName || settings.bankAccountNumber || settings.upiId
          ? `<div style="margin-bottom:10px;">
               <strong>Bank / Payment Details:</strong><br/>
               ${settings.bankName ? `Bank: ${escapeHtml(settings.bankName)}<br/>` : ''}
               ${settings.bankAccountNumber ? `A/C: ${escapeHtml(settings.bankAccountNumber)} ` : ''}
               ${settings.bankIfsc ? `| IFSC: ${escapeHtml(settings.bankIfsc)}<br/>` : ''}
               ${settings.upiId ? `UPI ID: ${escapeHtml(settings.upiId)}` : ''}
             </div>`
          : ''
      }
      ${invoice.notes ? `<div style="margin-bottom:8px;"><strong>Notes:</strong><br/>${escapeHtml(invoice.notes)}</div>` : ''}
      ${invoice.termsAndConditions ? `<div><strong>Terms &amp; Conditions:</strong><br/>${escapeHtml(invoice.termsAndConditions).replace(/\n/g, '<br/>')}</div>` : ''}
    </div>
    <div class="totals">
      <div class="totals-row"><span>Subtotal</span><span>${formatINR(invoice.subtotal)}</span></div>
      <div class="totals-row"><span>Discount</span><span>-${formatINR(invoice.totalDiscount)}</span></div>
      <div class="totals-row"><span>Total Tax (GST)</span><span>${formatINR(invoice.totalTax)}</span></div>
      <div class="totals-row grand"><span>Total Amount</span><span>${formatINR(invoice.totalAmount)}</span></div>
      <div class="totals-row"><span>Amount Paid</span><span>${formatINR(invoice.paidAmount)}</span></div>
      <div class="totals-row"><strong>Balance Due</strong><strong>${formatINR(invoice.outstandingAmount)}</strong></div>
    </div>
  </div>

  <div class="footer">
    Computer-generated invoice from ${escapeHtml(settings.firmName || 'TAXWORLDD')}
  </div>

  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}

