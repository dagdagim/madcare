import React, { useState, useEffect, useMemo } from 'react';
import {
  getPrescriptionsApi,
  dispensePrescriptionApi,
  getMedicinesApi,
  createMedicineApi,
  restockMedicineApi
} from '../services/api';
import { Prescription, Medicine } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { ExternalPrescriptionModal } from '../components/ExternalPrescriptionModal';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import {
  Pill,
  AlertTriangle,
  CheckCircle2,
  Plus,
  CreditCard,
  Printer,
  Search,
  CheckCircle,
  Package,
  Clock,
  UserCheck,
  Building2,
  FileText,
  AlertCircle,
  RefreshCw,
  Layers,
  Sparkles,
  Download,
  FileDown
} from 'lucide-react';

export const PharmacyPage: React.FC = () => {
  const { socket } = useSocket();
  const { user } = useAuth();
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [selectedRx, setSelectedRx] = useState<Prescription | null>(null);
  const [activeTab, setActiveTab] = useState<'active_prescriptions' | 'dispensed_history' | 'inventory'>('active_prescriptions');
  const [loading, setLoading] = useState(true);
  const [dispensing, setDispensing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [inventoryCategoryFilter, setInventoryCategoryFilter] = useState('ALL');

  // Add Medicine Modal
  const [showAddMedModal, setShowAddMedModal] = useState(false);
  const [newMedForm, setNewMedForm] = useState({
    name: '',
    category: 'Antibiotics',
    dosageForm: 'Tablet',
    strength: '500mg',
    stockQuantity: 100,
    minStockLevel: 20,
    purchasePrice: 20,
    sellingPrice: 45,
    location: 'Shelf A-01',
    supplier: 'EPHARM Ethiopia',
    batchNo: 'B-2026-01',
    expiryDate: '2027-12-31'
  });

  // Restock Modal
  const [showRestockModal, setShowRestockModal] = useState(false);
  const [medToRestock, setMedToRestock] = useState<Medicine | null>(null);
  const [restockQty, setRestockQty] = useState<number>(50);
  const [restockBatch, setRestockBatch] = useState<string>('B-2026-RESTOCK');
  const [restockExpiry, setRestockExpiry] = useState<string>('2028-06-30');

  // Printable Medication Label Modal
  const [showLabelModal, setShowLabelModal] = useState(false);

  // External Prescription Modal for Out of Stock
  const [showExternalSlipModal, setShowExternalSlipModal] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [rxRes, medRes] = await Promise.all([
        getPrescriptionsApi(),
        getMedicinesApi()
      ]);
      setPrescriptions(rxRes.data);
      if (rxRes.data.length > 0 && !selectedRx) {
        setSelectedRx(rxRes.data[0]);
      } else if (selectedRx) {
        const current = rxRes.data.find((r: Prescription) => r.prescriptionId === selectedRx.prescriptionId);
        if (current) setSelectedRx(current);
      }
      setMedicines(medRes.data);
    } catch (err) {
      console.error('Fetch pharmacy data error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();

    if (!socket) return;
    const handleSync = () => {
      fetchData();
    };

    socket.on('pharmacy-rx-new', handleSync);
    socket.on('pharmacy-rx-paid', handleSync);
    socket.on('queue-update', handleSync);

    return () => {
      socket.off('pharmacy-rx-new', handleSync);
      socket.off('pharmacy-rx-paid', handleSync);
      socket.off('queue-update', handleSync);
    };
  }, [socket]);

  // Active vs Dispensed lists
  const activePrescriptions = useMemo(() => {
    return prescriptions.filter(rx => rx.status === 'PENDING');
  }, [prescriptions]);

  const dispensedPrescriptions = useMemo(() => {
    return prescriptions.filter(rx => rx.status === 'DISPENSED');
  }, [prescriptions]);

  // Filtered prescription list based on active subtab & search query
  const displayedPrescriptions = useMemo(() => {
    const list = activeTab === 'dispensed_history' ? dispensedPrescriptions : activePrescriptions;
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(rx =>
      rx.patientName.toLowerCase().includes(q) ||
      rx.prescriptionId.toLowerCase().includes(q) ||
      rx.doctorName.toLowerCase().includes(q) ||
      rx.items.some(i => i.medicineName.toLowerCase().includes(q))
    );
  }, [activeTab, activePrescriptions, dispensedPrescriptions, searchQuery]);

  // Inventory Filtering & Metrics
  const filteredMedicines = useMemo(() => {
    return medicines.filter(m => {
      if (inventoryCategoryFilter !== 'ALL' && m.category?.toLowerCase() !== inventoryCategoryFilter.toLowerCase()) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = m.name.toLowerCase().includes(q);
        const matchesCat = (m.category || '').toLowerCase().includes(q);
        const matchesLoc = (m.location || '').toLowerCase().includes(q);
        if (!matchesName && !matchesCat && !matchesLoc) return false;
      }
      return true;
    });
  }, [medicines, inventoryCategoryFilter, searchQuery]);

  const lowStockCount = medicines.filter(m => m.stockQuantity <= m.minStockLevel).length;
  const outOfStockCount = medicines.filter(m => m.stockQuantity <= 0).length;

  // Identify out-of-stock items in selected prescription
  const outOfStockItems = useMemo(() => {
    if (!selectedRx) return [];
    return selectedRx.items.filter(item => {
      const matched = medicines.find(m => m.name.toLowerCase() === item.medicineName.toLowerCase());
      return !matched || matched.stockQuantity < item.quantity;
    });
  }, [selectedRx, medicines]);

  const handleDispense = async () => {
    if (!selectedRx) return;
    try {
      setDispensing(true);
      await dispensePrescriptionApi(selectedRx.prescriptionId);
      await fetchData();
      setShowLabelModal(true);
    } catch (err: any) {
      console.error('Dispense error:', err);
      alert(err.response?.data?.message || 'Failed to dispense prescription');
    } finally {
      setDispensing(false);
    }
  };

  const handleAddMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createMedicineApi({
        ...newMedForm,
        batches: [{ batchNo: newMedForm.batchNo, expiryDate: newMedForm.expiryDate, quantity: newMedForm.stockQuantity }]
      });
      setShowAddMedModal(false);
      setNewMedForm({
        name: '',
        category: 'Antibiotics',
        dosageForm: 'Tablet',
        strength: '500mg',
        stockQuantity: 100,
        minStockLevel: 20,
        purchasePrice: 20,
        sellingPrice: 45,
        location: 'Shelf A-01',
        supplier: 'EPHARM Ethiopia',
        batchNo: 'B-2026-01',
        expiryDate: '2027-12-31'
      });
      fetchData();
    } catch (err) {
      console.error('Add medicine error:', err);
    }
  };

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medToRestock) return;
    try {
      await restockMedicineApi(medToRestock._id, {
        quantityToAdd: restockQty,
        batchNo: restockBatch,
        expiryDate: restockExpiry
      });
      setShowRestockModal(false);
      fetchData();
      alert(`✅ Successfully added +${restockQty} units to ${medToRestock.name}!`);
    } catch (err: any) {
      console.error('Restock error:', err);
      alert(err.response?.data?.message || 'Failed to restock medicine');
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-border-gray flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-deep-navy flex items-center gap-2">
            <Pill className="w-7 h-7 text-emerald-600" />
            <span>Pharmacy Dispensing & Drug Inventory Workspace</span>
          </h1>
          <p className="text-xs text-muted-navy mt-1">
            Clinical prescription verification, Reception payment validation, automated stock deduction, and real-time inventory management.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveTab('active_prescriptions')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
              activeTab === 'active_prescriptions'
                ? 'bg-deep-navy text-soft-aqua shadow-sm'
                : 'bg-soft-gray text-muted-navy hover:text-deep-navy'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Active Queue ({activePrescriptions.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('dispensed_history')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
              activeTab === 'dispensed_history'
                ? 'bg-deep-navy text-soft-aqua shadow-sm'
                : 'bg-soft-gray text-muted-navy hover:text-deep-navy'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Dispensed History ({dispensedPrescriptions.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('inventory')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
              activeTab === 'inventory'
                ? 'bg-deep-navy text-soft-aqua shadow-sm'
                : 'bg-soft-gray text-muted-navy hover:text-deep-navy'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Drug Inventory ({medicines.length})</span>
          </button>
        </div>
      </div>

      {/* Low Stock & Out of Stock Warning Banner */}
      {lowStockCount > 0 && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3 text-amber-900 text-xs font-bold">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              PHARMACY INVENTORY ALERT: {lowStockCount} medicines are below minimum threshold {outOfStockCount > 0 && `(${outOfStockCount} Out of Stock)`}!
            </span>
          </div>
          <button
            onClick={() => setActiveTab('inventory')}
            className="text-xs font-extrabold text-amber-900 underline hover:text-black"
          >
            Manage Stock & Restock Now →
          </button>
        </div>
      )}

      {loading ? (
        <div className="bg-white p-12 text-center text-muted-navy rounded-2xl border border-border-gray shadow-sm">
          Loading pharmacy workspace...
        </div>
      ) : (
        <>
          {/* TAB 1 & 2: PRESCRIPTIONS WORKSPACE (ACTIVE OR DISPENSED) */}
          {(activeTab === 'active_prescriptions' || activeTab === 'dispensed_history') && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column: Prescriptions Queue List */}
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-border-gray space-y-4">
                <div className="flex justify-between items-center border-b border-border-gray pb-2">
                  <h2 className="text-xs font-bold text-deep-navy uppercase tracking-wider">
                    {activeTab === 'active_prescriptions' ? 'Prescriptions Awaiting Dispensing' : 'Dispensed Prescriptions History'}
                  </h2>
                  <span className="bg-emerald-100 text-emerald-800 text-xs px-2.5 py-0.5 rounded-full font-bold">
                    {displayedPrescriptions.length}
                  </span>
                </div>

                {/* Search Filter */}
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-navy" />
                  <input
                    type="text"
                    placeholder="Search patient, Rx ID, or medicine..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs outline-none text-deep-navy font-medium"
                  />
                </div>

                {/* Prescriptions List */}
                <div className="space-y-3 max-h-[550px] overflow-y-auto pr-1">
                  {displayedPrescriptions.length === 0 ? (
                    <div className="text-center py-12 text-xs text-muted-navy space-y-2">
                      <Pill className="w-8 h-8 mx-auto text-gray-300" />
                      <p>
                        {activeTab === 'active_prescriptions'
                          ? 'No active prescriptions waiting in queue.'
                          : 'No dispensed prescription history records found.'}
                      </p>
                    </div>
                  ) : (
                    displayedPrescriptions.map((rx) => {
                      const isSelected = selectedRx?.prescriptionId === rx.prescriptionId;
                      return (
                        <div
                          key={rx.prescriptionId}
                          onClick={() => setSelectedRx(rx)}
                          className={`p-4 rounded-xl border transition-all cursor-pointer ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-50/40 shadow-sm'
                              : 'border-border-gray bg-white hover:bg-soft-gray/60'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs font-bold text-deep-navy">{rx.prescriptionId}</span>
                            <div className="flex items-center gap-1.5">
                              <StatusBadge status={rx.status} />
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  rx.paymentStatus === 'PAID'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {rx.paymentStatus === 'PAID' ? 'PAID' : 'UNPAID'}
                              </span>
                            </div>
                          </div>
                          <p className="font-bold text-xs text-deep-navy mt-2">{rx.patientName}</p>
                          <p className="text-[11px] text-muted-navy mt-0.5 line-clamp-1">
                            {rx.items.map(i => `${i.medicineName} (${i.quantity}x)`).join(', ')}
                          </p>
                          <div className="flex justify-between items-center mt-2 pt-2 border-t border-border-gray/60 text-[11px]">
                            <span className="text-muted-navy">Dr: {rx.doctorName || 'Doctor'}</span>
                            <span className="font-bold text-deep-navy">{rx.totalPrice} ETB</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right Column: Dispensing Workspace & Drug Inspection */}
              <div className="lg:col-span-2">
                {selectedRx ? (
                  <div className="bg-white rounded-2xl p-6 shadow-sm border border-border-gray space-y-6">
                    {/* Header Banner */}
                    <div className="p-4 bg-soft-gray rounded-xl border border-border-gray flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-deep-navy bg-white px-2 py-0.5 rounded border">
                            {selectedRx.prescriptionId}
                          </span>
                          <StatusBadge status={selectedRx.status} />
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              selectedRx.paymentStatus === 'PAID'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : 'bg-amber-100 text-amber-800 border border-amber-300'
                            }`}
                          >
                            {selectedRx.paymentStatus === 'PAID' ? '✅ FEE SETTLED AT RECEPTION' : '⚠️ PAYMENT PENDING AT RECEPTION'}
                          </span>
                        </div>
                        <h2 className="text-xl font-bold text-deep-navy mt-1">{selectedRx.patientName}</h2>
                        <p className="text-xs text-muted-navy">
                          Prescribed by <strong className="text-deep-navy">{selectedRx.doctorName}</strong> • Visit Ref: {selectedRx.visitId}
                        </p>
                      </div>

                      <div className="text-right flex flex-col items-end gap-1.5">
                        <span className="text-xs text-muted-navy font-semibold">Prescription Total Fee</span>
                        <span className="text-xl font-extrabold text-deep-navy">{selectedRx.totalPrice} ETB</span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setShowExternalSlipModal(true)}
                            className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm"
                            title="Download/Print prescription for external retail pharmacy purchase"
                          >
                            <FileDown className="w-3.5 h-3.5 text-rose-700" />
                            <span>External Slip</span>
                          </button>
                          {selectedRx.status === 'DISPENSED' && (
                            <button
                              onClick={() => setShowLabelModal(true)}
                              className="px-3 py-1.5 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Print Dosage Slip</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* OUT OF STOCK ALERT & EXTERNAL PRESCRIPTION DOWNLOAD BANNER */}
                    {outOfStockItems.length > 0 && (
                      <div className="p-4 bg-rose-50 border-2 border-rose-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                        <div className="flex items-start gap-3">
                          <div className="p-2 bg-rose-100 text-rose-800 rounded-xl shrink-0 mt-0.5">
                            <AlertTriangle className="w-5 h-5 text-rose-700" />
                          </div>
                          <div>
                            <h4 className="text-xs font-extrabold text-rose-950 uppercase tracking-wide">
                              ⚠️ Out of Stock Medication Detected ({outOfStockItems.length} item{outOfStockItems.length > 1 ? 's' : ''})
                            </h4>
                            <p className="text-xs text-rose-900 mt-0.5 leading-relaxed">
                              Hospital pharmacy is out of stock for: <strong>{outOfStockItems.map(i => i.medicineName).join(', ')}</strong>. You can download and print an official stamped prescription slip for the patient to buy at another licensed community pharmacy.
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => setShowExternalSlipModal(true)}
                          className="px-4 py-2.5 bg-rose-700 hover:bg-rose-800 text-white text-xs font-extrabold rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 shrink-0"
                        >
                          <FileDown className="w-4 h-4" />
                          <span>📄 Download / Print External Slip</span>
                        </button>
                      </div>
                    )}

                    {/* RECEPTION-ONLY PAYMENT LOCK WARNING BANNER */}
                    {selectedRx.paymentStatus !== 'PAID' ? (
                      <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                        <div className="flex items-center gap-3">
                          <CreditCard className="w-6 h-6 text-amber-700 shrink-0" />
                          <div>
                            <h4 className="text-xs font-bold text-amber-900 uppercase">
                              💳 Prescription Medication Fee Pending at Reception Desk ({selectedRx.totalPrice} ETB Due)
                            </h4>
                            <p className="text-xs text-amber-800 mt-0.5">
                              Please advise the patient to settle the pharmacy bill at the Reception / Cashier Desk. Once paid, the dispensing station unlocks in real time.
                            </p>
                          </div>
                        </div>
                        <span className="px-3.5 py-2 bg-amber-200/80 text-amber-950 text-xs font-bold rounded-xl shrink-0 border border-amber-400">
                          Pay Bill At: Reception Desk
                        </span>
                      </div>
                    ) : (
                      <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between text-xs text-emerald-900 font-bold">
                        <span className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                          <span>Payment verified by Central Cashier Desk ({selectedRx.totalPrice} ETB). You may dispense medications.</span>
                        </span>
                        <span className="bg-emerald-200/70 px-2 py-0.5 rounded text-[11px] font-mono">UNLOCKED</span>
                      </div>
                    )}

                    {/* Prescribed Items & Live Stock Check */}
                    <div className="space-y-3">
                      <div className="flex justify-between items-center">
                        <h3 className="text-xs font-bold text-deep-navy uppercase tracking-wider">
                          Prescribed Medication Items & Live Stock Levels
                        </h3>
                        <span className="text-[11px] text-muted-navy font-semibold">{selectedRx.items.length} Medications</span>
                      </div>

                      <div className="space-y-2.5">
                        {selectedRx.items.map((item, idx) => {
                          const matchedMed = medicines.find(m => m.name.toLowerCase() === item.medicineName.toLowerCase());
                          const stockQty = matchedMed ? matchedMed.stockQuantity : 0;
                          const isSufficient = matchedMed ? stockQty >= item.quantity : true;

                          return (
                            <div key={idx} className="p-4 bg-soft-gray border border-border-gray rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-sm text-deep-navy">{item.medicineName}</span>
                                  <span className="bg-white px-2 py-0.5 rounded text-[11px] text-deep-navy font-bold border">
                                    Qty: {item.quantity}
                                  </span>
                                </div>
                                <p className="text-muted-navy">
                                  Dosage: <strong className="text-deep-navy">{item.dose}</strong> • Frequency: <strong className="text-deep-navy">{item.frequency}</strong> • Duration: <strong className="text-deep-navy">{item.durationDays} days</strong>
                                </p>
                                <p className="text-emerald-900 bg-emerald-50/80 px-2.5 py-1 rounded-lg border border-emerald-200 font-medium inline-block mt-1">
                                  Clinical Instructions: <em>{item.instructions || 'Take as directed by doctor'}</em>
                                </p>
                              </div>

                              <div className="text-right sm:text-right space-y-1.5 shrink-0">
                                <div className="text-xs font-extrabold text-deep-navy">
                                  {item.quantity * item.unitPrice} ETB
                                  <span className="text-[10px] text-muted-navy font-normal ml-1">({item.unitPrice} ETB/unit)</span>
                                </div>

                                <div>
                                  {isSufficient ? (
                                    <span className="bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2.5 py-1 rounded-lg border border-emerald-300 inline-flex items-center gap-1">
                                      <CheckCircle className="w-3 h-3" />
                                      <span>In Stock ({stockQty} avail)</span>
                                    </span>
                                  ) : (
                                    <span className="bg-rose-100 text-rose-800 text-[11px] font-bold px-2.5 py-1 rounded-lg border border-rose-300 inline-flex items-center gap-1">
                                      <AlertCircle className="w-3 h-3" />
                                      <span>Low/Insufficient ({stockQty} avail)</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Dispense Action Bar */}
                    <div className="p-4 bg-soft-gray rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-border-gray">
                      <span className="text-xs text-muted-navy">
                        Dispensing automatically deducts inventory quantities, records dispensing timestamp, and completes patient discharge.
                      </span>

                      {selectedRx.status === 'PENDING' ? (
                        <button
                          onClick={handleDispense}
                          disabled={dispensing || selectedRx.paymentStatus !== 'PAID'}
                          className="bg-emerald-700 text-white hover:bg-emerald-800 disabled:bg-gray-300 disabled:cursor-not-allowed font-bold text-xs px-6 py-3 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 shrink-0"
                        >
                          <Pill className="w-4 h-4 text-emerald-200" />
                          <span>{dispensing ? 'Dispensing...' : '💊 Confirm Dispense & Hand Medications'}</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-3">
                          <span className="bg-emerald-100 text-emerald-800 font-bold text-xs px-4 py-2 rounded-xl border border-emerald-300 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                            <span>DISPENSED ON {new Date(selectedRx.dispensedAt || Date.now()).toLocaleDateString()}</span>
                          </span>
                          <button
                            onClick={() => setShowLabelModal(true)}
                            className="bg-deep-navy text-white text-xs font-bold px-4 py-2 rounded-xl hover:bg-deep-navy/90 flex items-center gap-1.5 shadow-sm"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Print Label</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="bg-white rounded-2xl p-12 text-center shadow-sm border border-border-gray space-y-3">
                    <Pill className="w-12 h-12 text-soft-aqua mx-auto" />
                    <h3 className="text-lg font-bold text-deep-navy">No Prescription Selected</h3>
                    <p className="text-xs text-muted-navy max-w-sm mx-auto">
                      Select a prescription from the queue to verify drug availability and process dispensing.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: DRUG INVENTORY & STOCK MANAGEMENT */}
          {activeTab === 'inventory' && (
            <div className="space-y-6">
              {/* Inventory KPI Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm space-y-2">
                  <div className="flex justify-between items-center text-xs font-bold text-deep-navy uppercase">
                    <span>Total Medicines</span>
                    <Package className="w-4 h-4 text-deep-navy" />
                  </div>
                  <div className="text-2xl font-extrabold text-deep-navy">{medicines.length}</div>
                  <div className="text-[11px] text-muted-navy">Tracked pharmacy stock items</div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm space-y-2">
                  <div className="flex justify-between items-center text-xs font-bold text-emerald-800 uppercase">
                    <span>Healthy Stock</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-emerald-700">
                    {medicines.filter(m => m.stockQuantity > m.minStockLevel).length}
                  </div>
                  <div className="text-[11px] text-muted-navy">Adequate inventory buffer</div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm space-y-2">
                  <div className="flex justify-between items-center text-xs font-bold text-amber-700 uppercase">
                    <span>Low Stock Warning</span>
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-amber-600">{lowStockCount}</div>
                  <div className="text-[11px] text-muted-navy">Below reorder threshold</div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm space-y-2">
                  <div className="flex justify-between items-center text-xs font-bold text-rose-800 uppercase">
                    <span>Out of Stock</span>
                    <AlertCircle className="w-4 h-4 text-rose-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-rose-700">{outOfStockCount}</div>
                  <div className="text-[11px] text-muted-navy">Urgent replenishment required</div>
                </div>
              </div>

              {/* Inventory Table Container */}
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-border-gray space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-gray pb-4">
                  <div>
                    <h2 className="text-sm font-bold text-deep-navy uppercase tracking-wider">
                      Pharmaceutical Inventory Catalog ({filteredMedicines.length} items)
                    </h2>
                    <p className="text-xs text-muted-navy mt-0.5">Real-time stock quantities, safety thresholds, and shelf locations.</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowAddMedModal(true)}
                      className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-4 py-2 rounded-xl transition-all shadow-sm"
                    >
                      <Plus className="w-4 h-4 text-emerald-200" />
                      <span>Add New Drug to Stock</span>
                    </button>
                  </div>
                </div>

                {/* Search & Category Filter Chips */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative w-full sm:w-80">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-navy" />
                    <input
                      type="text"
                      placeholder="Search drug name, category, shelf..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs outline-none text-deep-navy font-medium"
                    />
                  </div>

                  <div className="flex gap-1.5 overflow-x-auto pb-1 text-[11px]">
                    {[
                      'ALL',
                      'Antibiotics',
                      'Analgesics',
                      'Antimalarial',
                      'Antidiabetic',
                      'Antihypertensive',
                      'Gastrointestinal',
                      'Respiratory'
                    ].map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setInventoryCategoryFilter(cat)}
                        className={`px-3 py-1 rounded-lg font-bold transition-all ${
                          inventoryCategoryFilter === cat
                            ? 'bg-deep-navy text-white shadow-sm'
                            : 'bg-soft-gray text-muted-navy hover:bg-gray-200'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto border border-border-gray rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-soft-gray text-deep-navy font-bold uppercase border-b border-border-gray">
                        <th className="p-3">Medicine Name</th>
                        <th className="p-3">Category</th>
                        <th className="p-3">Form & Strength</th>
                        <th className="p-3">Stock Units</th>
                        <th className="p-3">Min Safe Level</th>
                        <th className="p-3">Selling Price</th>
                        <th className="p-3">Shelf Location</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-gray">
                      {filteredMedicines.map((med) => {
                        const isLow = med.stockQuantity <= med.minStockLevel && med.stockQuantity > 0;
                        const isOut = med.stockQuantity <= 0;
                        return (
                          <tr key={med._id} className="hover:bg-soft-gray/50 transition-colors">
                            <td className="p-3 font-bold text-deep-navy">{med.name}</td>
                            <td className="p-3 text-muted-navy">{med.category}</td>
                            <td className="p-3 text-deep-navy">{med.dosageForm} ({med.strength})</td>
                            <td className="p-3 font-extrabold text-deep-navy font-mono text-sm">{med.stockQuantity}</td>
                            <td className="p-3 text-muted-navy font-mono">{med.minStockLevel}</td>
                            <td className="p-3 font-bold text-deep-navy">{med.sellingPrice} ETB</td>
                            <td className="p-3 text-muted-navy bg-slate-50 font-medium">{med.location || 'Shelf A-01'}</td>
                            <td className="p-3">
                              {isOut ? (
                                <span className="bg-rose-100 text-rose-800 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-rose-300">
                                  OUT OF STOCK
                                </span>
                              ) : isLow ? (
                                <span className="bg-amber-100 text-amber-800 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-amber-300">
                                  LOW STOCK
                                </span>
                              ) : (
                                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-emerald-300">
                                  IN STOCK
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-right">
                              <button
                                onClick={() => {
                                  setMedToRestock(med);
                                  setShowRestockModal(true);
                                }}
                                className="px-3 py-1 bg-deep-navy hover:bg-deep-navy/90 text-soft-aqua text-[11px] font-bold rounded-lg transition-all shadow-sm"
                              >
                                Restock (+)
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* MODAL: ADD NEW MEDICINE */}
      {showAddMedModal && (
        <div className="fixed inset-0 bg-deep-navy/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-xl border border-border-gray overflow-hidden">
            <div className="p-4 bg-soft-gray border-b border-border-gray flex justify-between items-center">
              <h3 className="font-bold text-deep-navy text-sm flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-600" />
                <span>Add New Medicine to Stock</span>
              </h3>
              <button onClick={() => setShowAddMedModal(false)} className="text-muted-navy font-bold">✕</button>
            </div>
            <form onSubmit={handleAddMedicine} className="p-6 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-deep-navy mb-1">Medicine Name & Strength *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Amoxicillin 500mg"
                  value={newMedForm.name}
                  onChange={(e) => setNewMedForm({ ...newMedForm, name: e.target.value })}
                  className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-bold text-deep-navy"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Therapeutic Category</label>
                  <select
                    value={newMedForm.category}
                    onChange={(e) => setNewMedForm({ ...newMedForm, category: e.target.value })}
                    className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-medium text-deep-navy"
                  >
                    <option value="Antibiotics">Antibiotics</option>
                    <option value="Analgesics">Analgesics & Antipyretics</option>
                    <option value="Antimalarial">Antimalarial</option>
                    <option value="Antidiabetic">Antidiabetic</option>
                    <option value="Antihypertensive">Antihypertensive</option>
                    <option value="Gastrointestinal">Gastrointestinal</option>
                    <option value="Respiratory">Respiratory</option>
                    <option value="Vitamins">Vitamins & Supplements</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Dosage Form</label>
                  <select
                    value={newMedForm.dosageForm}
                    onChange={(e) => setNewMedForm({ ...newMedForm, dosageForm: e.target.value })}
                    className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-medium text-deep-navy"
                  >
                    <option value="Tablet">Tablet</option>
                    <option value="Capsule">Capsule</option>
                    <option value="Syrup">Syrup / Suspension</option>
                    <option value="Injectable">Injectable (Vial / Ampoule)</option>
                    <option value="Ointment">Topical Ointment / Cream</option>
                    <option value="Inhaler">Inhaler / Respule</option>
                    <option value="Drops">Eye / Ear Drops</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Initial Stock Units</label>
                  <input
                    type="number"
                    value={newMedForm.stockQuantity}
                    onChange={(e) => setNewMedForm({ ...newMedForm, stockQuantity: Number(e.target.value) })}
                    className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-bold text-deep-navy"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Min Safety Level</label>
                  <input
                    type="number"
                    value={newMedForm.minStockLevel}
                    onChange={(e) => setNewMedForm({ ...newMedForm, minStockLevel: Number(e.target.value) })}
                    className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-medium text-deep-navy"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Purchase Price (ETB)</label>
                  <input
                    type="number"
                    value={newMedForm.purchasePrice}
                    onChange={(e) => setNewMedForm({ ...newMedForm, purchasePrice: Number(e.target.value) })}
                    className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-medium text-deep-navy"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Selling Price (ETB) *</label>
                  <input
                    type="number"
                    value={newMedForm.sellingPrice}
                    onChange={(e) => setNewMedForm({ ...newMedForm, sellingPrice: Number(e.target.value) })}
                    className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-bold text-deep-navy"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Shelf / Bin Location</label>
                  <input
                    type="text"
                    value={newMedForm.location}
                    onChange={(e) => setNewMedForm({ ...newMedForm, location: e.target.value })}
                    className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-medium text-deep-navy"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Batch Number</label>
                  <input
                    type="text"
                    value={newMedForm.batchNo}
                    onChange={(e) => setNewMedForm({ ...newMedForm, batchNo: e.target.value })}
                    className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-medium text-deep-navy"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-border-gray">
                <button type="button" onClick={() => setShowAddMedModal(false)} className="text-xs text-muted-navy font-semibold px-4 py-2 border border-border-gray rounded-xl hover:bg-soft-gray">Cancel</button>
                <button type="submit" className="bg-emerald-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow-md hover:bg-emerald-800 transition-all">Save Medicine to Stock</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: QUICK RESTOCK */}
      {showRestockModal && medToRestock && (
        <div className="fixed inset-0 bg-deep-navy/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-xl border border-border-gray overflow-hidden">
            <div className="p-4 bg-deep-navy text-white flex justify-between items-center">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Package className="w-4 h-4 text-soft-aqua" />
                <span>Restock Inventory: {medToRestock.name}</span>
              </h3>
              <button onClick={() => setShowRestockModal(false)} className="text-gray-300 font-bold">✕</button>
            </div>
            <form onSubmit={handleRestockSubmit} className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-soft-gray rounded-xl space-y-1">
                <div className="flex justify-between text-muted-navy">
                  <span>Current Stock:</span>
                  <strong className="text-deep-navy font-mono text-sm">{medToRestock.stockQuantity} units</strong>
                </div>
                <div className="flex justify-between text-muted-navy">
                  <span>Category:</span>
                  <span>{medToRestock.category}</span>
                </div>
                <div className="flex justify-between text-muted-navy">
                  <span>Shelf Location:</span>
                  <span>{medToRestock.location}</span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-deep-navy mb-1">Quantity to Add (Units) *</label>
                <div className="flex gap-2 mb-2">
                  {[25, 50, 100, 200].map(q => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setRestockQty(q)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all ${
                        restockQty === q
                          ? 'bg-deep-navy text-soft-aqua border-deep-navy'
                          : 'bg-soft-gray text-deep-navy border-border-gray'
                      }`}
                    >
                      +{q}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  required
                  min={1}
                  value={restockQty}
                  onChange={(e) => setRestockQty(Number(e.target.value))}
                  className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-bold text-deep-navy text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Batch / Lot No.</label>
                  <input
                    type="text"
                    value={restockBatch}
                    onChange={(e) => setRestockBatch(e.target.value)}
                    className="w-full p-2 bg-soft-gray border border-border-gray rounded-xl outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={restockExpiry}
                    onChange={(e) => setRestockExpiry(e.target.value)}
                    className="w-full p-2 bg-soft-gray border border-border-gray rounded-xl outline-none font-bold"
                  />
                </div>
              </div>

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 font-bold flex justify-between">
                <span>New Total Stock:</span>
                <span className="font-mono text-sm">{medToRestock.stockQuantity + restockQty} units</span>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-border-gray">
                <button type="button" onClick={() => setShowRestockModal(false)} className="text-xs text-muted-navy font-semibold px-4 py-2 border border-border-gray rounded-xl hover:bg-soft-gray">Cancel</button>
                <button type="submit" className="bg-deep-navy text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow-md hover:bg-deep-navy/90 transition-all">Confirm Stock Replenishment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINTABLE MEDICATION DISPENSING LABEL & DOSAGE SLIP */}
      {showLabelModal && selectedRx && (
        <div className="fixed inset-0 bg-deep-navy/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-xl border border-border-gray overflow-hidden">
            <div className="p-4 bg-emerald-900 text-white flex justify-between items-center">
              <span className="font-bold text-sm flex items-center gap-2">
                <Pill className="w-4 h-4 text-emerald-300" />
                <span>Medication Dispensing Label & Patient Dosage Schedule</span>
              </span>
              <button onClick={() => setShowLabelModal(false)} className="text-emerald-200 font-bold">✕</button>
            </div>

            <div className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
              <div className="text-center border-b border-border-gray pb-3 space-y-0.5">
                <h2 className="font-extrabold text-base text-deep-navy">MEDICARE HOSPITAL PHARMACY</h2>
                <p className="text-muted-navy text-[11px]">Official Prescription Dispensing Slip & Patient Instructions</p>
                <p className="font-mono font-bold text-deep-navy text-xs mt-1 bg-slate-100 inline-block px-3 py-0.5 rounded border">
                  {selectedRx.prescriptionId}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 bg-soft-gray p-3 rounded-xl">
                <div><span className="text-muted-navy">Patient:</span> <strong className="text-deep-navy">{selectedRx.patientName}</strong></div>
                <div><span className="text-muted-navy">Prescribing Doctor:</span> <strong className="text-deep-navy">{selectedRx.doctorName}</strong></div>
                <div><span className="text-muted-navy">Dispensed By:</span> <strong className="text-deep-navy">{selectedRx.pharmacistName || user?.name || 'Staff Pharmacist'}</strong></div>
                <div><span className="text-muted-navy">Date & Time:</span> <span className="font-mono text-deep-navy">{new Date().toLocaleString()}</span></div>
              </div>

              {/* Prescribed Drugs Schedule */}
              <div className="space-y-2">
                <h4 className="font-bold text-deep-navy uppercase text-[10px] tracking-wider">Prescribed Medications & Directions:</h4>
                <div className="space-y-2">
                  {selectedRx.items.map((item, idx) => (
                    <div key={idx} className="p-3 border border-emerald-200 rounded-xl bg-emerald-50/50 space-y-1">
                      <div className="flex justify-between items-center font-bold text-deep-navy">
                        <span>{idx + 1}. {item.medicineName}</span>
                        <span className="bg-white px-2 py-0.5 rounded border text-[11px]">Qty: {item.quantity}</span>
                      </div>
                      <p className="text-deep-navy text-[11px]">
                        <strong>Dose:</strong> {item.dose} • <strong>Frequency:</strong> {item.frequency} • <strong>Duration:</strong> {item.durationDays} days
                      </p>
                      <p className="text-emerald-950 font-semibold italic text-[11px]">
                        <strong>Instructions:</strong> {item.instructions}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Cautionary Advice */}
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11px] space-y-1">
                <p className="font-bold">⚠️ Important Patient Safety Instructions:</p>
                <ul className="list-disc list-inside space-y-0.5 text-[10px]">
                  <li>Take all medicines exactly as scheduled and complete the full antibiotic course.</li>
                  <li>Store medications in a cool, dry place away from direct sunlight and out of children's reach.</li>
                  <li>In case of allergic reaction or severe side effects, contact the hospital immediately.</li>
                </ul>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border-gray">
                <button
                  onClick={() => window.print()}
                  className="bg-emerald-800 text-white hover:bg-emerald-900 font-bold px-5 py-2.5 rounded-xl text-xs flex items-center gap-1.5 shadow-md transition-all"
                >
                  <Printer className="w-4 h-4 text-emerald-200" />
                  <span>Print Medication Label & Instructions</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* External Prescription Order Modal for Out-of-Stock */}
      {selectedRx && (
        <ExternalPrescriptionModal
          isOpen={showExternalSlipModal}
          onClose={() => setShowExternalSlipModal(false)}
          prescription={selectedRx}
          outOfStockItems={outOfStockItems.length > 0 ? outOfStockItems : selectedRx.items}
        />
      )}
    </div>
  );
};

export default PharmacyPage;

