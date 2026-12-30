import React, { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { getInvoicesApi, getLabOrdersApi, getMedicinesApi } from '../services/api';
import { IInvoice, ILaboratoryOrder, IMedicine } from '../types';
import { DataTable, Figures } from '../components/DataTable';
import { Loading } from '../components/Loading';
import { StatusBadge, statusLabel } from '../components/StatusBadge';
import { hospitalDate, shiftDay } from '../clinical/hospitalDay';
import { downloadCsv } from '../utils/csv';
import { errorText } from '../utils/notify';

type Tab = 'income' | 'lab' | 'stock';
const etb = (n: number) => `${Math.round(n || 0).toLocaleString()} ETB`;
const sum = <T,>(list: T[], of: (x: T) => number) => list.reduce((t, x) => t + (of(x) || 0), 0);
const shortDay = (d: string) => new Date(`${hospitalDate(d)}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const ReportsPage: React.FC = () => {
  const [data, setData] = useState<{ invoices: IInvoice[]; orders: ILaboratoryOrder[]; medicines: IMedicine[] } | null>(null);
  const [tab, setTab] = useState<Tab>('income');
  const [from, setFrom] = useState(shiftDay(hospitalDate(), -29));
  const [to, setTo] = useState(hospitalDate());
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const [i, l, m] = await Promise.all([getInvoicesApi(), getLabOrdersApi(), getMedicinesApi()]);
      setData({ invoices: i.data, orders: l.data, medicines: m.data });
      setError('');
    } catch (err) {
      setError(errorText(err, 'The reports could not be loaded.'));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const inRange = (d: string) => { const day = hospitalDate(d); return day >= from && day <= to; };
  const invoices = (data?.invoices || []).filter(i => inRange(i.createdAt));
  const billed = invoices.filter(i => i.paymentStatus !== 'CANCELLED');
  const orders = (data?.orders || []).filter(o => inRange(o.createdAt));
  const medicines = data?.medicines || [];
  const low = medicines.filter(m => m.stockQuantity <= m.minStockLevel);

  const save = () => {
    if (tab === 'income') downloadCsv('bills', invoices.map(i => ({ Date: hospitalDate(i.createdAt), Bill: i.invoiceId, Receipt: i.receiptId || '', Patient: i.patientName, Total: i.subtotal, Insurance: i.insuranceAmount, 'Patient pays': i.patientAmount, Paid: i.paidAmount, Status: statusLabel(i.paymentStatus), 'Paid with': i.paymentMethod || '' })));
    else if (tab === 'lab') downloadCsv('lab-orders', orders.map(o => ({ Date: hospitalDate(o.createdAt), Order: o.orderId, Patient: o.patientName, Doctor: o.doctorName, Tests: o.tests.map(t => t.testName).join('; '), Priority: o.priority, Status: statusLabel(o.orderStatus), Payment: statusLabel(o.paymentStatus), Price: o.totalPrice })));
    else downloadCsv('pharmacy-stock', medicines.map(m => ({ Medicine: m.name, Category: m.category, Form: m.dosageForm, Strength: m.strength, 'In stock': m.stockQuantity, Minimum: m.minStockLevel, Price: m.sellingPrice, Value: m.stockQuantity * m.sellingPrice, Supplier: m.supplier })));
  };
  const count = tab === 'income' ? invoices.length : tab === 'lab' ? orders.length : medicines.length;

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-bold">Reports</h1><p className="hint">Bills, lab orders and pharmacy stock.</p></div>
        <button className="btn btn-primary" disabled={!count} onClick={save}><Download className="w-4 h-4" />Download for Excel</button>
      </div>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <div className="flex flex-wrap gap-2">{([['income', 'Bills'], ['lab', 'Lab orders'], ['stock', 'Pharmacy stock']] as const).map(([id, label]) => <button key={id} aria-pressed={tab === id} className={`btn ${tab === id ? 'btn-primary' : 'btn-quiet'}`} onClick={() => setTab(id)}>{label}</button>)}</div>
        {tab !== 'stock' && <div className="flex items-center gap-2 text-sm"><input type="date" aria-label="From" className="field !w-auto" max={to} value={from} onChange={e => e.target.value && setFrom(e.target.value)} />to<input type="date" aria-label="To" className="field !w-auto" min={from} value={to} onChange={e => e.target.value && setTo(e.target.value)} /></div>}
      </div>
      {error && <p role="alert" className="card p-4 text-sm text-rose-800">{error} <button className="underline font-semibold" onClick={load}>Try again</button></p>}
      {!data ? !error && <Loading figures rows={6} /> : tab === 'income' ? <>
        <Figures label="Bills in this period" items={[{ name: 'Bills', value: billed.length }, { name: 'Billed to patients', value: sum(billed, i => i.patientAmount).toLocaleString(), unit: 'ETB' }, { name: 'Paid', value: sum(billed, i => i.paidAmount).toLocaleString(), unit: 'ETB' }, { name: 'Covered by insurance', value: sum(billed, i => i.insuranceAmount).toLocaleString(), unit: 'ETB' }]} />
        <section className="card overflow-hidden"><DataTable empty="No bills were made in this period." columns={[{ label: 'Patient' }, { label: 'Date' }, { label: 'Bill' }, { label: 'Total', right: true }, { label: 'Insurance', right: true }, { label: 'Patient pays', right: true }, { label: 'Paid with' }, { label: 'Status' }]}
          rows={invoices.map(i => ({ key: i.invoiceId, cells: [i.patientName, <span className="whitespace-nowrap">{shortDay(i.createdAt)}</span>, <span className="whitespace-nowrap">{i.invoiceId}</span>, etb(i.subtotal), i.insuranceAmount ? etb(i.insuranceAmount) : 'None', <strong>{etb(i.patientAmount)}</strong>, i.paymentMethod && i.paidAmount ? i.paymentMethod : '', <StatusBadge status={i.paymentStatus} />] }))} /></section>
      </> : tab === 'lab' ? <>
        <Figures label="Lab orders in this period" items={[{ name: 'Orders', value: orders.length }, { name: 'Tests ordered', value: sum(orders, o => o.tests.length) }, { name: 'Finished orders', value: orders.filter(o => o.orderStatus === 'COMPLETED').length }, { name: 'Not paid', value: orders.filter(o => o.paymentStatus === 'UNPAID').length }]} />
        <section className="card overflow-hidden"><DataTable empty="No tests were ordered in this period." columns={[{ label: 'Patient' }, { label: 'Date' }, { label: 'Tests' }, { label: 'Doctor' }, { label: 'Priority' }, { label: 'Status' }, { label: 'Price', right: true }]}
          rows={orders.map(o => ({ key: o.orderId, cells: [o.patientName, <span className="whitespace-nowrap">{shortDay(o.createdAt)}</span>, o.tests.map(t => t.testName).join(', '), o.doctorName, statusLabel(o.priority), <StatusBadge status={o.orderStatus} />, etb(o.totalPrice)] }))} /></section>
      </> : <>
        <Figures label="Stock now" items={[{ name: 'Medicines', value: medicines.length }, { name: 'Below the minimum', value: low.length, warn: low.length > 0 }, { name: 'Out of stock', value: medicines.filter(m => m.stockQuantity <= 0).length }, { name: 'Value at selling price', value: Math.round(sum(medicines, m => m.stockQuantity * m.sellingPrice)).toLocaleString(), unit: 'ETB' }]} />
        <section className="card overflow-hidden"><DataTable empty="No medicines are in the stock list." columns={[{ label: 'Medicine' }, { label: 'Form' }, { label: 'In stock', right: true }, { label: 'Minimum', right: true }, { label: 'Price', right: true }, { label: 'Value', right: true }, { label: 'Supplier' }]}
          rows={[...medicines].sort((a, b) => a.stockQuantity / (a.minStockLevel || 1) - b.stockQuantity / (b.minStockLevel || 1)).map(m => ({ key: m._id, cells: [<>{m.name}<span className="block hint font-normal">{m.category}</span></>, `${m.dosageForm}, ${m.strength}`, <strong className={m.stockQuantity <= m.minStockLevel ? 'text-rose-800' : ''}>{m.stockQuantity.toLocaleString()}{m.stockQuantity <= m.minStockLevel ? ', low' : ''}</strong>, m.minStockLevel, etb(m.sellingPrice), etb(m.stockQuantity * m.sellingPrice), m.supplier] }))} /></section>
      </>}
    </div>
  );
};

export default ReportsPage;
