import React, { useState, useEffect } from 'react';
import {
  FileText,
  Download,
  DollarSign,
  FlaskConical,
  ShoppingCart,
  RotateCw
} from 'lucide-react';
import { getAdminStatsApi, getInvoicesApi, getLabOrdersApi, getMedicinesApi } from '../services/api';
import { IAdminStats, IInvoice, ILaboratoryOrder, IMedicine } from '../types';

export const ReportsPage: React.FC = () => {
  const [stats, setStats] = useState<IAdminStats | null>(null);
  const [invoices, setInvoices] = useState<IInvoice[]>([]);
  const [labOrders, setLabOrders] = useState<ILaboratoryOrder[]>([]);
  const [medicines, setMedicines] = useState<IMedicine[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'financial' | 'clinical' | 'inventory'>('financial');

  const loadReportData = async () => {
    try {
      setLoading(true);
      const [sRes, iRes, lRes, mRes] = await Promise.all([
        getAdminStatsApi(),
        getInvoicesApi(),
        getLabOrdersApi(),
        getMedicinesApi()
      ]);
      setStats(sRes.data);
      setInvoices(iRes.data);
      setLabOrders(lRes.data);
      setMedicines(mRes.data);
    } catch (err) {
      console.error('Failed to load report data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReportData();
  }, []);

  const downloadCSV = (filename: string, rows: any[]) => {
    if (!rows || rows.length === 0) {
      alert('No data available to export');
      return;
    }
    const keys = Object.keys(rows[0]);
    const csvContent = [
      keys.join(','),
      ...rows.map(row => keys.map(k => `"${String(row[k] || '').replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${filename}_${new Date().toISOString().substring(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportFinancialReport = () => {
    const data = invoices.map(i => ({
      InvoiceID: i.invoiceId,
      ReceiptID: i.receiptId || 'N/A',
      PatientName: i.patientName,
      Subtotal: i.subtotal,
      InsuranceCoverage: `${i.insuranceCoveragePercent}%`,
      InsuranceAmount: i.insuranceAmount,
      PatientAmount: i.patientAmount,
      PaidAmount: i.paidAmount,
      PaymentStatus: i.paymentStatus,
      PaymentMethod: i.paymentMethod || 'N/A',
      Date: new Date(i.createdAt).toLocaleDateString()
    }));
    downloadCSV('MediCare_Financial_Report', data);
  };

  const exportClinicalReport = () => {
    const data = labOrders.map(l => ({
      OrderID: l.orderId,
      VisitID: l.visitId,
      PatientName: l.patientName,
      DoctorName: l.doctorName,
      TestsCount: l.tests.length,
      Priority: l.priority,
      OrderStatus: l.orderStatus,
      PaymentStatus: l.paymentStatus,
      TotalPrice: l.totalPrice,
      Date: new Date(l.createdAt).toLocaleDateString()
    }));
    downloadCSV('MediCare_Clinical_Lab_Report', data);
  };

  const exportInventoryReport = () => {
    const data = medicines.map(m => ({
      MedicineName: m.name,
      Category: m.category,
      DosageForm: m.dosageForm,
      Strength: m.strength,
      StockQuantity: m.stockQuantity,
      MinStockLevel: m.minStockLevel,
      UnitPrice: m.sellingPrice,
      TotalValuation: m.stockQuantity * m.sellingPrice,
      Supplier: m.supplier
    }));
    downloadCSV('MediCare_Pharmacy_Inventory_Report', data);
  };

  return (
    <div className="p-6 space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-border-gray">
        <div>
          <h1 className="text-2xl font-bold text-deep-navy">Advanced Hospital Reports & Export</h1>
          <p className="text-muted-navy text-sm mt-1">
            Generate, filter, and export detailed financial revenue, clinical laboratory metrics, and pharmacy inventory valuations.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={loadReportData}
            className="p-2.5 rounded-xl border border-border-gray hover:bg-soft-gray text-deep-navy transition-all"
            title="Refresh Data"
          >
            <RotateCw className="w-5 h-5" />
          </button>
          <button
            onClick={() => {
              if (activeTab === 'financial') exportFinancialReport();
              else if (activeTab === 'clinical') exportClinicalReport();
              else exportInventoryReport();
            }}
            className="flex items-center gap-2 px-5 py-2.5 bg-deep-navy hover:bg-deep-navy/90 text-white font-medium rounded-xl shadow-md transition-all"
          >
            <Download className="w-5 h-5 text-soft-aqua" />
            <span>Export Active Table to CSV</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-border-gray gap-6 bg-white px-6 rounded-2xl shadow-sm">
        <button
          onClick={() => setActiveTab('financial')}
          className={`py-4 font-bold text-sm border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'financial'
              ? 'border-deep-navy text-deep-navy'
              : 'border-transparent text-muted-navy hover:text-deep-navy'
          }`}
        >
          <DollarSign className="w-5 h-5" />
          <span>Financial Revenue Report</span>
        </button>
        <button
          onClick={() => setActiveTab('clinical')}
          className={`py-4 font-bold text-sm border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'clinical'
              ? 'border-deep-navy text-deep-navy'
              : 'border-transparent text-muted-navy hover:text-deep-navy'
          }`}
        >
          <FlaskConical className="w-5 h-5" />
          <span>Clinical & Laboratory Volume</span>
        </button>
        <button
          onClick={() => setActiveTab('inventory')}
          className={`py-4 font-bold text-sm border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'inventory'
              ? 'border-deep-navy text-deep-navy'
              : 'border-transparent text-muted-navy hover:text-deep-navy'
          }`}
        >
          <ShoppingCart className="w-5 h-5" />
          <span>Pharmacy Inventory Valuation</span>
        </button>
      </div>

      {/* Tab Contents */}
      {loading ? (
        <div className="bg-white p-12 text-center text-muted-navy rounded-2xl border border-border-gray shadow-sm">
          Generating detailed hospital reports...
        </div>
      ) : activeTab === 'financial' ? (
        <div className="bg-white rounded-2xl border border-border-gray shadow-sm p-6 space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-deep-navy">Invoice & Revenue Breakdown</h2>
            <button
              onClick={exportFinancialReport}
              className="px-4 py-2 text-xs bg-soft-aqua/20 border border-soft-aqua text-deep-navy font-semibold rounded-xl hover:bg-soft-aqua/40 transition-all flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" /> Download CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-soft-gray text-muted-navy font-semibold text-xs border-b border-border-gray">
                  <th className="p-3">Invoice ID</th>
                  <th className="p-3">Receipt ID</th>
                  <th className="p-3">Patient Name</th>
                  <th className="p-3">Subtotal</th>
                  <th className="p-3">Insurance Co-pay</th>
                  <th className="p-3">Patient Amount</th>
                  <th className="p-3">Paid Status</th>
                  <th className="p-3">Payment Method</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-gray">
                {invoices.map(inv => (
                  <tr key={inv._id} className="hover:bg-aqua-mist/50 transition-colors">
                    <td className="p-3 font-semibold text-deep-navy">{inv.invoiceId}</td>
                    <td className="p-3 font-mono text-xs text-muted-navy">{inv.receiptId || 'N/A'}</td>
                    <td className="p-3 text-deep-navy">{inv.patientName}</td>
                    <td className="p-3 text-deep-navy font-medium">{inv.subtotal} ETB</td>
                    <td className="p-3 text-muted-navy">
                      {inv.insuranceCoveragePercent}% ({inv.insuranceAmount} ETB)
                    </td>
                    <td className="p-3 text-deep-navy font-bold">{inv.patientAmount} ETB</td>
                    <td className="p-3">
                      <span
                        className={`px-2.5 py-1 text-xs rounded-full font-semibold ${
                          inv.paymentStatus === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {inv.paymentStatus}
                      </span>
                    </td>
                    <td className="p-3 text-xs text-deep-navy">{inv.paymentMethod || 'Unpaid'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'clinical' ? (
        <div className="bg-white rounded-2xl border border-border-gray shadow-sm p-6 space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-deep-navy">Laboratory Order Performance</h2>
            <button
              onClick={exportClinicalReport}
              className="px-4 py-2 text-xs bg-soft-aqua/20 border border-soft-aqua text-deep-navy font-semibold rounded-xl hover:bg-soft-aqua/40 transition-all flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" /> Download CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-soft-gray text-muted-navy font-semibold text-xs border-b border-border-gray">
                  <th className="p-3">Order ID</th>
                  <th className="p-3">Patient Name</th>
                  <th className="p-3">Doctor</th>
                  <th className="p-3">Tests Count</th>
                  <th className="p-3">Priority</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-gray">
                {labOrders.map(lab => (
                  <tr key={lab._id} className="hover:bg-aqua-mist/50 transition-colors">
                    <td className="p-3 font-semibold text-deep-navy">{lab.orderId}</td>
                    <td className="p-3 text-deep-navy">{lab.patientName}</td>
                    <td className="p-3 text-muted-navy">{lab.doctorName}</td>
                    <td className="p-3 text-deep-navy font-medium">{lab.tests.length} tests</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 text-xs bg-soft-gray text-deep-navy rounded font-medium">
                        {lab.priority}
                      </span>
                    </td>
                    <td className="p-3 font-semibold text-xs text-deep-navy">{lab.orderStatus}</td>
                    <td className="p-3 font-bold text-deep-navy">{lab.totalPrice} ETB</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-border-gray shadow-sm p-6 space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-deep-navy">Pharmacy Inventory Valuation</h2>
            <button
              onClick={exportInventoryReport}
              className="px-4 py-2 text-xs bg-soft-aqua/20 border border-soft-aqua text-deep-navy font-semibold rounded-xl hover:bg-soft-aqua/40 transition-all flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" /> Download CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-soft-gray text-muted-navy font-semibold text-xs border-b border-border-gray">
                  <th className="p-3">Medicine Name</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Form & Strength</th>
                  <th className="p-3">Stock Qty</th>
                  <th className="p-3">Unit Price</th>
                  <th className="p-3">Total Valuation</th>
                  <th className="p-3">Supplier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-gray">
                {medicines.map(med => (
                  <tr key={med._id} className="hover:bg-aqua-mist/50 transition-colors">
                    <td className="p-3 font-semibold text-deep-navy">{med.name}</td>
                    <td className="p-3 text-muted-navy">{med.category}</td>
                    <td className="p-3 text-xs text-deep-navy">{med.dosageForm} ({med.strength})</td>
                    <td className="p-3">
                      <span
                        className={`font-bold ${
                          med.stockQuantity <= med.minStockLevel ? 'text-red-600' : 'text-deep-navy'
                        }`}
                      >
                        {med.stockQuantity} units
                      </span>
                    </td>
                    <td className="p-3 text-deep-navy">{med.sellingPrice} ETB</td>
                    <td className="p-3 font-bold text-deep-navy">{med.stockQuantity * med.sellingPrice} ETB</td>
                    <td className="p-3 text-xs text-muted-navy">{med.supplier}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
