import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  getPatientsApi, 
  getPatientByIdApi, 
  createPatientApi, 
  createVisitApi, 
  createInvoiceApi, 
  getInvoicesApi, 
  processPaymentApi,
  getAppointmentsApi
} from '../services/api';
import { Patient, Visit, Invoice, Appointment } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { PatientCardModal } from '../components/PatientCardModal';
import { useSocket } from '../context/SocketContext';
import { 
  UserSearch, 
  UserPlus, 
  AlertTriangle, 
  Phone, 
  CreditCard, 
  DollarSign, 
  CheckCircle2, 
  RotateCw, 
  Printer, 
  TestTube, 
  Receipt, 
  Radio, 
  Pill, 
  UserCheck, 
  Search,
  Calendar,
  Clock,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Check,
  Stethoscope
} from 'lucide-react';

export const ReceptionPage: React.FC = () => {
  const { socket } = useSocket();
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('search') || '';

  // Tab State: 'registry' = Patient File & Cards, 'appointments' = Online Bookings Check-In, 'billing' = Bills & Fee Collection
  const [activeTab, setActiveTab] = useState<'registry' | 'appointments' | 'billing'>('registry');

  const [query, setQuery] = useState(initialQuery);
  const [searchResults, setSearchResults] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<{ patient: Patient; visits: Visit[] } | null>(null);

  // Appointments State
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [appointmentSearch, setAppointmentSearch] = useState('');

  // Invoices & Billing Desk State
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [invoiceSearchQuery, setInvoiceSearchQuery] = useState('');
  const [invoiceCategoryFilter, setInvoiceCategoryFilter] = useState<'ALL' | 'Laboratory' | 'Radiology' | 'Pharmacy' | 'Registration'>('ALL');
  const [payModalInvoice, setPayModalInvoice] = useState<Invoice | null>(null);
  const [collectPaymentMethod, setCollectPaymentMethod] = useState<string>('Telebirr');
  const [collectAmount, setCollectAmount] = useState<number>(0);
  const [processingPayment, setProcessingPayment] = useState<boolean>(false);
  const [showReceiptModal, setShowReceiptModal] = useState<boolean>(false);
  const [lastPaidInvoice, setLastPaidInvoice] = useState<Invoice | null>(null);

  // Modals
  const [showNewPatientModal, setShowNewPatientModal] = useState(false);
  const [showVisitModal, setShowVisitModal] = useState(false);
  const [showCardModal, setShowCardModal] = useState(false);
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);

  // New Patient Form State
  const [newPatientForm, setNewPatientForm] = useState<{
    fullName: string;
    dob: string;
    age: number;
    gender: 'Male' | 'Female' | 'Other';
    phone: string;
    email: string;
    address: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
    nationalId: string;
    bloodGroup: string;
    allergies: string;
    chronicConditions: string;
    insuranceProvider: string;
    insurancePolicyNumber: string;
    insuranceCoveragePercent: number;
    cardFee: number;
    cardPaymentOption: 'PAID' | 'UNPAID' | 'EXEMPT';
    cardPaymentMethod: string;
  }>({
    fullName: '',
    dob: '1995-01-01',
    age: 31,
    gender: 'Female',
    phone: '',
    email: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    nationalId: '',
    bloodGroup: 'Pending Triage',
    allergies: 'Penicillin',
    chronicConditions: 'Gastritis',
    insuranceProvider: 'Ethiopian Insurance Corp',
    insurancePolicyNumber: 'EIC-9012',
    insuranceCoveragePercent: 80,
    cardFee: 100,
    cardPaymentOption: 'PAID',
    cardPaymentMethod: 'Telebirr'
  });

  // Visit Form State
  const [visitForm, setVisitForm] = useState({
    visitType: 'Outpatient',
    department: 'General Medicine',
    reasonForVisit: 'High fever and headache'
  });

  // Emergency Form State
  const [emergencyForm, setEmergencyForm] = useState<{
    fullName: string;
    age: number;
    gender: 'Male' | 'Female' | 'Other';
    phone: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
    reasonForVisit: string;
  }>({
    fullName: 'Emergency Patient',
    age: 30,
    gender: 'Female',
    phone: '+251 911 000 999',
    emergencyContactName: 'Bystander',
    emergencyContactPhone: '+251 922 000 111',
    reasonForVisit: 'Severe chest pain and difficulty breathing'
  });

  const fetchInvoices = async () => {
    try {
      setInvoiceLoading(true);
      const res = await getInvoicesApi();
      setInvoices(res.data);
    } catch (err) {
      console.error('Fetch invoices error:', err);
    } finally {
      setInvoiceLoading(false);
    }
  };

  const fetchAppointments = async () => {
    try {
      const res = await getAppointmentsApi();
      setAppointments(res.data);
    } catch (err) {
      console.error('Fetch appointments error:', err);
    }
  };

  const handleSearch = async (searchOverride?: string) => {
    const q = searchOverride !== undefined ? searchOverride : query;
    setLoading(true);
    try {
      const res = await getPatientsApi(q);
      setSearchResults(res.data);
      if (res.data.length > 0) {
        loadPatientFile(res.data[0].patientId);
      }
    } catch (err) {
      console.error('Search error:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadPatientFile = async (patientId: string) => {
    try {
      const res = await getPatientByIdApi(patientId);
      setSelectedPatient(res.data);
    } catch (err) {
      console.error('Load patient file error:', err);
    }
  };

  useEffect(() => {
    handleSearch(initialQuery);
    fetchInvoices();
    fetchAppointments();

    if (!socket) return;
    const handleSync = () => {
      fetchInvoices();
      fetchAppointments();
      if (selectedPatient) {
        loadPatientFile(selectedPatient.patient.patientId);
      }
    };

    socket.on('queue-update', handleSync);
    socket.on('appointment-booked', handleSync);
    socket.on('triage-unlocked', handleSync);
    socket.on('lab-order-new', handleSync);
    socket.on('lab-payment-confirmed', handleSync);
    socket.on('radiology-order-new', handleSync);
    socket.on('pharmacy-rx-new', handleSync);
    socket.on('pharmacy-rx-paid', handleSync);

    return () => {
      socket.off('queue-update', handleSync);
      socket.off('appointment-booked', handleSync);
      socket.off('triage-unlocked', handleSync);
      socket.off('lab-order-new', handleSync);
      socket.off('lab-payment-confirmed', handleSync);
      socket.off('radiology-order-new', handleSync);
      socket.off('pharmacy-rx-new', handleSync);
      socket.off('pharmacy-rx-paid', handleSync);
    };
  }, [initialQuery, socket]);

  const openCollectPaymentModal = (inv: Invoice) => {
    setPayModalInvoice(inv);
    setCollectAmount(inv.patientAmount - (inv.paidAmount || 0));
    setCollectPaymentMethod('Telebirr');
  };

  const handleProcessBillPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalInvoice) return;
    try {
      setProcessingPayment(true);
      const res = await processPaymentApi(payModalInvoice.invoiceId, {
        paymentMethod: collectPaymentMethod,
        paidAmount: Number(collectAmount)
      });
      setLastPaidInvoice(res.data);
      const patientId = payModalInvoice.patientId;
      setPayModalInvoice(null);
      setShowReceiptModal(true);
      await fetchInvoices();
      await fetchAppointments();
      if (patientId) {
        await loadPatientFile(patientId);
      }
    } catch (err: any) {
      console.error('Payment process error:', err);
      alert(err.response?.data?.message || 'Payment processing failed');
    } finally {
      setProcessingPayment(false);
    }
  };

  // Check-In & Pay for Online Appointment
  const handleCheckInAppointment = async (apt: Appointment) => {
    // Find matching registration invoice
    let regInv = invoices.find(i => 
      i.patientId === apt.patientId && 
      i.paymentStatus !== 'PAID' &&
      i.items?.some(it => it.category === 'Registration' || it.description?.toLowerCase().includes('registration') || it.description?.toLowerCase().includes('card fee'))
    ) || invoices.find(i => i.patientId === apt.patientId && i.paymentStatus !== 'PAID');

    if (!regInv) {
      try {
        const invRes = await createInvoiceApi({
          patientId: apt.patientId,
          patientName: apt.patientName,
          items: [{
            description: `Patient Registration & Outpatient Card Fee (${apt.department})`,
            category: 'Registration',
            quantity: 1,
            unitPrice: 100,
            totalPrice: 100
          }],
          subtotal: 100,
          insuranceCoveragePercent: 0,
          insuranceAmount: 0,
          patientAmount: 100,
          paidAmount: 0,
          paymentStatus: 'UNPAID'
        });
        regInv = invRes.data;
        await fetchInvoices();
      } catch (e) {
        console.error('Auto create invoice error:', e);
      }
    }

    if (regInv) {
      openCollectPaymentModal(regInv);
    }
  };

  const unpaidInvoices = invoices.filter(inv => inv.paymentStatus === 'UNPAID' || inv.paymentStatus === 'PARTIAL');
  const patientUnpaidInvoices = selectedPatient 
    ? unpaidInvoices.filter(inv => inv.patientId === selectedPatient.patient.patientId) 
    : [];

  const pendingAppointments = appointments.filter(apt => apt.status === 'Scheduled');

  const handleCreatePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...newPatientForm,
        allergies: newPatientForm.allergies.split(',').map(s => s.trim()).filter(Boolean),
        chronicConditions: newPatientForm.chronicConditions.split(',').map(s => s.trim()).filter(Boolean)
      };
      const res = await createPatientApi(payload);

      // Create Registration Card Fee Invoice
      if (newPatientForm.cardFee > 0) {
        const isPaid = newPatientForm.cardPaymentOption === 'PAID';
        const isExempt = newPatientForm.cardPaymentOption === 'EXEMPT';
        await createInvoiceApi({
          patientId: res.data.patientId,
          patientName: res.data.fullName,
          items: [{
            description: `Patient Registration & Outpatient Card Fee (${newPatientForm.cardPaymentMethod})`,
            category: 'Registration',
            quantity: 1,
            unitPrice: newPatientForm.cardFee,
            totalPrice: newPatientForm.cardFee
          }],
          subtotal: newPatientForm.cardFee,
          insuranceCoveragePercent: isExempt ? 100 : 0,
          insuranceAmount: isExempt ? newPatientForm.cardFee : 0,
          patientAmount: isExempt ? 0 : newPatientForm.cardFee,
          paidAmount: isPaid ? newPatientForm.cardFee : 0,
          paymentStatus: isPaid || isExempt ? 'PAID' : 'UNPAID',
          paymentMethod: isPaid ? newPatientForm.cardPaymentMethod : undefined
        });
      }

      setShowNewPatientModal(false);
      handleSearch(res.data.patientId);
      alert(`Patient ${res.data.fullName} registered successfully! Registration card fee invoice created.`);
    } catch (err) {
      console.error('Create patient error:', err);
    }
  };

  const handleRegisterVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) return;
    try {
      await createVisitApi({
        patientId: selectedPatient.patient.patientId,
        ...visitForm
      });
      setShowVisitModal(false);
      loadPatientFile(selectedPatient.patient.patientId);
      alert(`Visit registered for ${selectedPatient.patient.fullName}! Sent to Nurse Triage.`);
    } catch (err) {
      console.error('Register visit error:', err);
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* Top Banner */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-border-gray flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-deep-navy flex items-center gap-2">
              <UserSearch className="w-6 h-6 text-soft-aqua" />
              <span>Card Room & Central Reception Workstation</span>
            </h1>
            <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-emerald-300">
              Station Active
            </span>
          </div>
          <p className="text-xs text-muted-navy mt-1">
            Central Patient Registry, Outpatient ID Card Issuance, Online Appointment Check-In, and Departmental Fee Collection Desk.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setShowEmergencyModal(true)}
            className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow transition-all animate-pulse"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Emergency 1-Click Reg</span>
          </button>

          <button
            onClick={() => setShowNewPatientModal(true)}
            className="flex items-center gap-2 bg-deep-navy text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-sm hover:bg-deep-navy/90 transition-all"
          >
            <UserPlus className="w-4 h-4 text-soft-aqua" />
            <span>Register Walk-In Patient</span>
          </button>
        </div>
      </div>

      {/* Page Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border-gray pb-2">
        <button
          onClick={() => setActiveTab('registry')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'registry'
              ? 'bg-deep-navy text-white shadow-sm'
              : 'bg-white text-muted-navy hover:bg-soft-gray border border-border-gray'
          }`}
        >
          <UserSearch className="w-4 h-4" />
          <span>Patient Registry & Card Room Files</span>
        </button>

        <button
          onClick={() => setActiveTab('appointments')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all relative ${
            activeTab === 'appointments'
              ? 'bg-emerald-800 text-white shadow-sm'
              : 'bg-white text-muted-navy hover:bg-soft-gray border border-border-gray'
          }`}
        >
          <Calendar className="w-4 h-4 text-emerald-400" />
          <span>Online Appointments & Check-In Desk</span>
          {pendingAppointments.length > 0 && (
            <span className="ml-1 bg-amber-400 text-deep-navy text-[10px] px-2 py-0.5 rounded-full font-extrabold animate-pulse">
              {pendingAppointments.length} Arriving
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('billing')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all relative ${
            activeTab === 'billing'
              ? 'bg-purple-700 text-white shadow-sm'
              : 'bg-white text-muted-navy hover:bg-soft-gray border border-border-gray'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>Patient Bills & Lab Fee Collection</span>
          {unpaidInvoices.length > 0 && (
            <span className="ml-1 bg-amber-400 text-deep-navy text-[10px] px-2 py-0.5 rounded-full font-extrabold">
              {unpaidInvoices.length} Pending
            </span>
          )}
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: PATIENT REGISTRY & CARD ROOM FILES                                 */}
      {/* ========================================================================= */}
      {activeTab === 'registry' && (
        <>
          {/* Search Input Bar */}
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-border-gray">
            <label className="block text-xs font-semibold text-deep-navy uppercase tracking-wider mb-2">
              Search Patient Record / Card File
            </label>
            <div className="flex gap-3">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                placeholder="Enter Patient ID (e.g. MC-2026-000245), Phone (+251...), National ID, or Full Name..."
                className="flex-1 px-4 py-2.5 bg-soft-gray border border-border-gray rounded-xl text-sm text-deep-navy outline-none"
              />
              <button
                onClick={() => handleSearch()}
                className="bg-deep-navy text-white font-semibold text-xs px-6 py-2.5 rounded-xl hover:bg-deep-navy/90 transition-colors shadow-sm"
              >
                {loading ? 'Searching...' : 'Search File'}
              </button>
            </div>
          </div>

          {/* Content Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Column: Search Results List */}
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-border-gray space-y-4">
              <h2 className="text-sm font-bold text-deep-navy uppercase tracking-wider border-b border-border-gray pb-2 flex justify-between items-center">
                <span>Found Patients</span>
                <span className="text-xs text-muted-navy font-normal">({searchResults.length})</span>
              </h2>

              <div className="space-y-2.5 max-h-[500px] overflow-y-auto">
                {searchResults.length === 0 ? (
                  <div className="text-center py-8 text-xs text-muted-navy">
                    No records found. Click "Register Walk-In Patient" to open a new file.
                  </div>
                ) : (
                  searchResults.map((p) => {
                    const isSelected = selectedPatient?.patient.patientId === p.patientId;
                    return (
                      <div
                        key={p.patientId}
                        onClick={() => loadPatientFile(p.patientId)}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'border-soft-aqua bg-soft-aqua/10 shadow-sm'
                            : 'border-border-gray bg-white hover:bg-soft-gray/60'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-bold text-deep-navy">{p.patientId}</span>
                          <span className="text-[11px] font-semibold text-muted-navy">{p.gender} • {p.age} Yrs</span>
                        </div>
                        <p className="font-bold text-sm text-deep-navy mt-1">{p.fullName}</p>
                        <p className="text-xs text-muted-navy flex items-center gap-1 mt-1">
                          <Phone className="w-3 h-3" />
                          <span>{p.phone}</span>
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Column: Selected Medical File Summary */}
            <div className="lg:col-span-2 space-y-6">
              {selectedPatient ? (
                <div className="bg-white rounded-2xl p-6 shadow-sm border border-border-gray space-y-6">
                  {/* Header Banner */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-border-gray gap-4">
                    <div>
                      <div className="flex items-center gap-3">
                        <span className="bg-deep-navy text-soft-aqua font-mono text-xs px-2.5 py-1 rounded-lg font-bold">
                          {selectedPatient.patient.patientId}
                        </span>
                        <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                          Active File
                        </span>
                      </div>
                      <h2 className="text-2xl font-bold text-deep-navy mt-1">{selectedPatient.patient.fullName}</h2>
                      <p className="text-xs text-muted-navy mt-0.5">
                        {selectedPatient.patient.age} Years • {selectedPatient.patient.gender} • Blood Group: <strong className="text-red-600">{selectedPatient.patient.bloodGroup}</strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setShowCardModal(true)}
                        className="px-3 py-2 bg-soft-gray hover:bg-border-gray text-deep-navy text-xs font-semibold rounded-xl border border-border-gray transition-colors flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print Official Card</span>
                      </button>
                      <button
                        onClick={() => setShowVisitModal(true)}
                        className="px-4 py-2 bg-soft-aqua text-deep-navy hover:bg-soft-aqua/80 text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-1"
                      >
                        <span>+ Queue Visit to Triage</span>
                      </button>
                    </div>
                  </div>

                  {/* UNPAID LAB / RADIOLOGY / BILL ALERT BANNER */}
                  {patientUnpaidInvoices.length > 0 && (
                    <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-200 text-amber-900 flex items-center justify-center shrink-0">
                          <CreditCard className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-amber-900 uppercase">
                            Pending Doctor Lab / Radiology Charges Awaiting Payment ({patientUnpaidInvoices.length})
                          </h4>
                          <p className="text-xs text-amber-800 mt-0.5">
                            Charges totaling{' '}
                            <strong>
                              {patientUnpaidInvoices.reduce((a, b) => a + (b.patientAmount - (b.paidAmount || 0)), 0)} ETB
                            </strong>{' '}
                            must be settled before Laboratory or Radiology examination can begin.
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => openCollectPaymentModal(patientUnpaidInvoices[0])}
                        className="px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5 shrink-0"
                      >
                        <DollarSign className="w-4 h-4" />
                        <span>Collect Payment at Reception</span>
                      </button>
                    </div>
                  )}

                  {/* Patient Profile Highlights */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-soft-gray p-3.5 rounded-xl border border-border-gray">
                      <p className="text-[10px] uppercase font-bold text-muted-navy">Known Allergies</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {selectedPatient.patient.allergies.length > 0 ? (
                          selectedPatient.patient.allergies.map((a, i) => (
                            <span key={i} className="bg-rose-100 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded border border-rose-200">
                              {a}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-muted-navy">None recorded</span>
                        )}
                      </div>
                    </div>

                    <div className="bg-soft-gray p-3.5 rounded-xl border border-border-gray">
                      <p className="text-[10px] uppercase font-bold text-muted-navy">Chronic Conditions</p>
                      <p className="text-xs font-semibold text-deep-navy mt-1">
                        {selectedPatient.patient.chronicConditions.join(', ') || 'None'}
                      </p>
                    </div>

                    <div className="bg-soft-gray p-3.5 rounded-xl border border-border-gray">
                      <p className="text-[10px] uppercase font-bold text-muted-navy">Insurance Provider</p>
                      <p className="text-xs font-semibold text-deep-navy mt-1">
                        {selectedPatient.patient.insuranceProvider || 'Direct Cash'} ({selectedPatient.patient.insuranceCoveragePercent || 0}% Coverage)
                      </p>
                    </div>
                  </div>

                  {/* Visit History List */}
                  <div>
                    <h3 className="text-sm font-bold text-deep-navy uppercase tracking-wider mb-3 flex items-center justify-between">
                      <span>Medical Visit History Timeline</span>
                      <span className="text-xs text-muted-navy font-normal">{selectedPatient.visits.length} Total Visits</span>
                    </h3>

                    <div className="space-y-3">
                      {selectedPatient.visits.length === 0 ? (
                        <div className="text-center py-6 text-xs text-muted-navy bg-soft-gray rounded-xl">
                          No previous visits recorded for this patient. Click "+ Queue Visit to Triage" above.
                        </div>
                      ) : (
                        selectedPatient.visits.map((v) => (
                          <div key={v.visitId} className="p-4 rounded-xl border border-border-gray bg-white shadow-sm flex items-center justify-between">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-deep-navy">{v.visitId}</span>
                                <span className="bg-soft-aqua/20 text-deep-navy text-[10px] font-bold px-2 py-0.5 rounded">
                                  Token: {v.queueToken}
                                </span>
                                <StatusBadge status={v.status} />
                              </div>
                              <p className="text-xs font-semibold text-deep-navy mt-1.5">{v.department} • {v.reasonForVisit}</p>
                              <p className="text-[11px] text-muted-navy mt-0.5">
                                Registered: {new Date(v.registrationDate).toLocaleString()}
                              </p>
                            </div>

                            <div className="text-right">
                              <span className="text-xs text-muted-navy font-medium block">
                                Doctor: {v.attendingDoctorName || 'Pending Assignment'}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-2xl p-12 text-center shadow-sm border border-border-gray space-y-3">
                  <UserSearch className="w-12 h-12 text-soft-aqua mx-auto" />
                  <h3 className="text-lg font-bold text-deep-navy">No Patient File Selected</h3>
                  <p className="text-xs text-muted-navy max-w-sm mx-auto">
                    Search an existing patient by ID/Name/Phone on the left, or check in an arriving online appointment from the "Online Appointments" tab.
                  </p>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: ONLINE APPOINTMENTS & CARD ROOM CHECK-IN DESK                      */}
      {/* ========================================================================= */}
      {activeTab === 'appointments' && (
        <div className="space-y-6">
          {/* Top Info Banner */}
          <div className="bg-emerald-900 text-white p-6 rounded-3xl shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 bg-emerald-800 text-emerald-200 text-xs font-bold px-3 py-1 rounded-full border border-emerald-700">
                <Calendar className="w-3.5 h-3.5" />
                <span>Online Appointment Reception Queue</span>
              </div>
              <h2 className="text-xl font-black">Patients Arriving for Scheduled Consultations</h2>
              <p className="text-xs text-emerald-200 font-medium">
                When the patient arrives at Reception, collect the 100 ETB Registration Card Fee. This immediately checks them in, removes them from the appointment list, opens their Card Room file, and routes them to Nurse Triage for examination.
              </p>
            </div>

            <div className="bg-emerald-800/80 border border-emerald-700 p-3.5 rounded-2xl text-center shrink-0">
              <span className="text-[10px] font-bold text-emerald-200 uppercase tracking-wider block">Pending Card Room Arrival</span>
              <span className="text-3xl font-black text-white">{pendingAppointments.length}</span>
            </div>
          </div>

          {/* Search appointments */}
          <div className="bg-white p-4 rounded-2xl border border-border-gray shadow-sm">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-muted-navy" />
              <input
                type="text"
                placeholder="Search arriving appointments by Patient Name, Phone, Doctor, or Department..."
                value={appointmentSearch}
                onChange={(e) => setAppointmentSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs font-medium text-deep-navy outline-none focus:ring-2 focus:ring-deep-navy"
              />
            </div>
          </div>

          {/* Arriving Appointments Grid */}
          {pendingAppointments.length === 0 ? (
            <div className="bg-white p-12 text-center rounded-3xl border border-border-gray shadow-sm space-y-2">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h3 className="text-base font-bold text-deep-navy">No Pending Appointments Awaiting Check-In</h3>
              <p className="text-xs text-muted-navy">All online appointments have paid registration fees and been routed to Card Room / Triage.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {pendingAppointments
                .filter(apt => {
                  if (!appointmentSearch.trim()) return true;
                  const q = appointmentSearch.toLowerCase();
                  return (
                    apt.patientName.toLowerCase().includes(q) ||
                    apt.appointmentId.toLowerCase().includes(q) ||
                    apt.department.toLowerCase().includes(q) ||
                    apt.doctorName.toLowerCase().includes(q)
                  );
                })
                .map(apt => (
                  <div
                    key={apt._id || apt.appointmentId}
                    className="bg-white rounded-3xl p-5 border border-border-gray hover:border-emerald-500 shadow-sm hover:shadow-lg transition-all space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex justify-between items-center border-b border-border-gray pb-2.5">
                        <span className="font-mono text-xs font-bold text-deep-navy">{apt.appointmentId}</span>
                        <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                          ⏳ Awaiting 100 ETB Card Fee
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base font-extrabold text-deep-navy">{apt.patientName}</h3>
                        <p className="text-xs text-emerald-700 font-bold">{apt.department}</p>
                        <p className="text-[11px] text-muted-navy font-medium mt-0.5">Assigned: {apt.doctorName}</p>
                      </div>

                      <div className="p-2.5 bg-soft-gray rounded-xl flex items-center justify-between text-xs font-bold text-deep-navy">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-deep-navy" />
                          <span>{apt.date}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-deep-navy" />
                          <span>{apt.timeSlot}</span>
                        </span>
                      </div>

                      <p className="text-[11px] text-muted-navy italic line-clamp-2">“{apt.reason}”</p>
                    </div>

                    {/* Check-In Action Button */}
                    <button
                      onClick={() => handleCheckInAppointment(apt)}
                      className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5"
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>Collect 100 ETB & Issue Card File</span>
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: BILLING & CENTRAL FEE COLLECTION DESK VIEW                        */}
      {/* ========================================================================= */}
      {activeTab === 'billing' && (
        <div className="space-y-6">
          {/* Cashier Summary Banner */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-border-gray shadow-sm">
              <span className="text-[10px] uppercase font-bold text-muted-navy">Total Invoices Logged</span>
              <p className="text-2xl font-extrabold text-deep-navy mt-1">{invoices.length}</p>
            </div>
            <div className="bg-amber-50 p-4 rounded-2xl border border-amber-200 shadow-sm">
              <span className="text-[10px] uppercase font-bold text-amber-800">Pending Receivables at Reception</span>
              <p className="text-2xl font-extrabold text-amber-900 mt-1">
                {unpaidInvoices.reduce((a, b) => a + (b.patientAmount - (b.paidAmount || 0)), 0).toLocaleString()} <span className="text-xs font-normal">ETB</span>
              </p>
            </div>
            <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-200 shadow-sm">
              <span className="text-[10px] uppercase font-bold text-emerald-800">Total Collected Today</span>
              <p className="text-2xl font-extrabold text-emerald-900 mt-1">
                {invoices.filter(i => i.paymentStatus === 'PAID').reduce((a, b) => a + (b.paidAmount || b.patientAmount), 0).toLocaleString()} <span className="text-xs font-normal">ETB</span>
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-border-gray shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-muted-navy" />
              <input
                type="text"
                placeholder="Search invoices by Invoice #, Patient ID, Patient Name..."
                value={invoiceSearchQuery}
                onChange={(e) => setInvoiceSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs font-medium text-deep-navy outline-none focus:ring-2 focus:ring-deep-navy"
              />
            </div>

            {/* Department Category Pills */}
            <div className="flex flex-wrap items-center gap-1.5 bg-soft-gray p-1 rounded-xl border border-border-gray text-xs font-bold">
              {(['ALL', 'Registration', 'Laboratory', 'Radiology', 'Pharmacy'] as const).map(cat => (
                <button
                  key={cat}
                  onClick={() => setInvoiceCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    invoiceCategoryFilter === cat ? 'bg-deep-navy text-white shadow-sm' : 'text-muted-navy hover:text-deep-navy'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Invoices Table */}
          <div className="bg-white rounded-2xl border border-border-gray shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-soft-gray border-b border-border-gray text-muted-navy uppercase tracking-wider text-[10px] font-bold">
                  <tr>
                    <th className="p-3.5">Invoice ID</th>
                    <th className="p-3.5">Patient Details</th>
                    <th className="p-3.5">Fee Category & Items</th>
                    <th className="p-3.5">Total Bill</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-gray">
                  {invoices
                    .filter(inv => {
                      if (invoiceCategoryFilter !== 'ALL') {
                        const hasCat = inv.items?.some(it => it.category === invoiceCategoryFilter);
                        if (!hasCat) return false;
                      }
                      if (invoiceSearchQuery.trim()) {
                        const q = invoiceSearchQuery.toLowerCase();
                        return (
                          inv.invoiceId.toLowerCase().includes(q) ||
                          inv.patientName.toLowerCase().includes(q) ||
                          inv.patientId.toLowerCase().includes(q)
                        );
                      }
                      return true;
                    })
                    .map(inv => {
                      const due = inv.patientAmount - (inv.paidAmount || 0);
                      const isPaid = inv.paymentStatus === 'PAID';

                      return (
                        <tr key={inv.invoiceId} className="hover:bg-soft-gray/40 transition-colors">
                          <td className="p-3.5 font-mono font-bold text-deep-navy">
                            {inv.invoiceId}
                            <span className="block text-[10px] text-muted-navy font-normal font-sans">
                              {new Date(inv.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </td>
                          <td className="p-3.5">
                            <span className="font-bold text-deep-navy block">{inv.patientName}</span>
                            <span className="text-[11px] text-muted-navy font-mono">{inv.patientId}</span>
                          </td>
                          <td className="p-3.5">
                            <div className="space-y-0.5">
                              {inv.items?.map((it, idx) => (
                                <div key={idx} className="flex items-center gap-1.5">
                                  <span className="bg-slate-100 text-slate-800 text-[10px] font-bold px-1.5 py-0.2 rounded">
                                    {it.category || 'Service'}
                                  </span>
                                  <span className="text-muted-navy">{it.description}</span>
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="p-3.5">
                            <span className="font-bold text-deep-navy block">{inv.patientAmount} ETB</span>
                            {!isPaid && due > 0 && (
                              <span className="text-[10px] text-rose-600 font-bold">Due: {due} ETB</span>
                            )}
                          </td>
                          <td className="p-3.5">
                            <span
                              className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                                isPaid
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : 'bg-amber-100 text-amber-900 border-amber-300'
                              }`}
                            >
                              {isPaid ? 'PAID' : 'UNPAID'}
                            </span>
                          </td>
                          <td className="p-3.5 text-right">
                            {!isPaid ? (
                              <button
                                onClick={() => openCollectPaymentModal(inv)}
                                className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow transition-all flex items-center gap-1 ml-auto"
                              >
                                <DollarSign className="w-3.5 h-3.5" />
                                <span>Collect {due} ETB</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => {
                                  setLastPaidInvoice(inv);
                                  setShowReceiptModal(true);
                                }}
                                className="px-3 py-1 bg-soft-gray text-deep-navy font-semibold text-xs rounded-lg hover:bg-border-gray transition-colors ml-auto"
                              >
                                View Receipt
                              </button>
                            )}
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

      {/* ========================================================================= */}
      {/* MODAL 1: RECEPTION FEE COLLECTION & TELEBIRR / CASH DESK                  */}
      {/* ========================================================================= */}
      {payModalInvoice && (
        <div className="fixed inset-0 bg-deep-navy/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-border-gray space-y-5">
            <div className="flex justify-between items-center border-b border-border-gray pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-100 text-emerald-900 rounded-xl">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-deep-navy">Reception Fee Collection Desk</h3>
                  <p className="text-[11px] text-muted-navy font-semibold">Hospital Outpatient Card & Services Settlement</p>
                </div>
              </div>
              <button onClick={() => setPayModalInvoice(null)} className="text-muted-navy font-bold">✕</button>
            </div>

            <div className="bg-soft-gray p-3.5 rounded-xl space-y-1.5 text-xs text-deep-navy border border-border-gray">
              <div className="flex justify-between">
                <span className="text-muted-navy">Invoice Number:</span>
                <strong className="font-mono font-bold">{payModalInvoice.invoiceId}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-navy">Patient Name:</span>
                <strong className="font-bold">{payModalInvoice.patientName}</strong>
              </div>
              <div className="flex justify-between pt-1 border-t border-border-gray/60">
                <span className="text-muted-navy">Amount to Collect:</span>
                <strong className="text-emerald-700 font-extrabold text-sm">{collectAmount} ETB</strong>
              </div>
            </div>

            {/* Payment Method Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-deep-navy">Select Payment Method</label>
              <div className="grid grid-cols-2 gap-2">
                {(['Telebirr', 'Cash', 'CBE', 'Awash'] as const).map(method => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setCollectPaymentMethod(method)}
                    className={`p-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-between ${
                      collectPaymentMethod === method
                        ? 'bg-deep-navy text-soft-aqua border-deep-navy shadow-sm'
                        : 'bg-white text-deep-navy border-border-gray hover:bg-soft-gray'
                    }`}
                  >
                    <span>{method === 'CBE' ? 'CBE Bank Transfer' : method === 'Telebirr' ? '📱 Telebirr' : method}</span>
                    {collectPaymentMethod === method && <Check className="w-3.5 h-3.5" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-950 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>Once collected, patient is checked in, card file is opened, and patient queues to <strong>Nurse Triage</strong> for examination!</span>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPayModalInvoice(null)}
                className="px-4 py-2 border border-border-gray rounded-xl text-xs font-semibold text-deep-navy hover:bg-soft-gray"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processingPayment}
                onClick={handleProcessBillPayment}
                className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow transition-all flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{processingPayment ? 'Processing...' : `Confirm ${collectAmount} ETB Payment`}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: OFFICIAL PAYMENT RECEIPT MODAL                                   */}
      {/* ========================================================================= */}
      {showReceiptModal && lastPaidInvoice && (
        <div className="fixed inset-0 bg-deep-navy/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-border-gray space-y-4">
            <div className="text-center border-b-2 border-deep-navy pb-3 space-y-1">
              <h3 className="font-black text-deep-navy text-base">MEDICARE GENERAL HOSPITAL</h3>
              <p className="text-xs text-muted-navy font-semibold">Official Reception Payment Receipt</p>
              <span className="inline-block bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full">
                Receipt: {lastPaidInvoice.receiptId || lastPaidInvoice.invoiceId}
              </span>
            </div>

            <div className="bg-soft-gray p-3.5 rounded-xl space-y-1 text-xs text-deep-navy border border-border-gray">
              <div className="flex justify-between">
                <span className="text-muted-navy">Patient Name:</span>
                <strong className="font-bold">{lastPaidInvoice.patientName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-navy">Payment Method:</span>
                <span className="font-semibold">{lastPaidInvoice.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-navy">Payment Status:</span>
                <strong className="text-emerald-700 font-extrabold">PAID IN FULL ({lastPaidInvoice.paidAmount || lastPaidInvoice.patientAmount} ETB)</strong>
              </div>
            </div>

            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-950">
              <p className="leading-relaxed">
                Payment verified at Reception. Patient card is active and patient has been routed to <strong>Nurse Triage Station</strong> for vital signs and examination.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="px-4 py-2 border border-border-gray rounded-xl text-xs font-semibold text-deep-navy hover:bg-soft-gray"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2 bg-deep-navy text-soft-aqua font-bold text-xs rounded-xl shadow hover:bg-deep-navy/90 flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Patient Card Modal */}
      {showCardModal && selectedPatient && (
        <PatientCardModal
          onClose={() => setShowCardModal(false)}
          patient={selectedPatient.patient}
        />
      )}

      {/* New Patient Modal */}
      {showNewPatientModal && (
        <div className="fixed inset-0 bg-deep-navy/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-xl border border-border-gray max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-border-gray pb-3">
              <h3 className="font-bold text-deep-navy text-base">Register Walk-In Patient File</h3>
              <button onClick={() => setShowNewPatientModal(false)} className="text-muted-navy font-bold">✕</button>
            </div>
            <form onSubmit={handleCreatePatient} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-deep-navy mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Almaz Ayana"
                  value={newPatientForm.fullName}
                  onChange={(e) => setNewPatientForm({ ...newPatientForm, fullName: e.target.value })}
                  className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    placeholder="+251 911 000 000"
                    value={newPatientForm.phone}
                    onChange={(e) => setNewPatientForm({ ...newPatientForm, phone: e.target.value })}
                    className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Age</label>
                  <input
                    type="number"
                    value={newPatientForm.age}
                    onChange={(e) => setNewPatientForm({ ...newPatientForm, age: Number(e.target.value) })}
                    className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Gender</label>
                  <select
                    value={newPatientForm.gender}
                    onChange={(e) => setNewPatientForm({ ...newPatientForm, gender: e.target.value as any })}
                    className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-bold"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-deep-navy mb-1">Card Fee Amount (ETB)</label>
                  <input
                    type="number"
                    value={newPatientForm.cardFee}
                    onChange={(e) => setNewPatientForm({ ...newPatientForm, cardFee: Number(e.target.value) })}
                    className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border-gray">
                <button
                  type="button"
                  onClick={() => setShowNewPatientModal(false)}
                  className="px-4 py-2 border border-border-gray rounded-xl text-deep-navy font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-deep-navy text-soft-aqua font-bold rounded-xl shadow"
                >
                  Register Patient & Issue Card
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Visit Modal */}
      {showVisitModal && selectedPatient && (
        <div className="fixed inset-0 bg-deep-navy/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-border-gray">
            <div className="flex justify-between items-center border-b border-border-gray pb-3">
              <h3 className="font-bold text-deep-navy text-base">Queue Visit for {selectedPatient.patient.fullName}</h3>
              <button onClick={() => setShowVisitModal(false)} className="text-muted-navy font-bold">✕</button>
            </div>
            <form onSubmit={handleRegisterVisit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-deep-navy mb-1">Clinical Department</label>
                <select
                  value={visitForm.department}
                  onChange={(e) => setVisitForm({ ...visitForm, department: e.target.value })}
                  className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-bold"
                >
                  <option value="General Medicine">General Medicine</option>
                  <option value="Pediatrics & Child Health">Pediatrics & Child Health</option>
                  <option value="Radiology & Imaging">Radiology & Imaging</option>
                  <option value="Obstetrics & Maternal Care">Obstetrics & Maternal Care</option>
                  <option value="Orthopedics & Trauma">Orthopedics & Trauma</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-deep-navy mb-1">Reason for Visit / Symptoms</label>
                <textarea
                  rows={2}
                  value={visitForm.reasonForVisit}
                  onChange={(e) => setVisitForm({ ...visitForm, reasonForVisit: e.target.value })}
                  className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-medium"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border-gray">
                <button
                  type="button"
                  onClick={() => setShowVisitModal(false)}
                  className="px-4 py-2 border border-border-gray rounded-xl text-deep-navy font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-deep-navy text-white font-bold rounded-xl shadow"
                >
                  Queue to Nurse Triage
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReceptionPage;
