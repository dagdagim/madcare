import React, { useState, useEffect } from 'react';
import { getAppointmentsApi, createAppointmentApi, getInvoicesApi, processPaymentApi } from '../services/api';
import { Appointment, Invoice } from '../types';
import { useSocket } from '../context/SocketContext';
import { 
  Calendar, 
  Plus, 
  Clock, 
  Search, 
  CheckCircle2, 
  User, 
  Phone, 
  CreditCard, 
  DollarSign, 
  Printer, 
  Sparkles, 
  ShieldCheck, 
  Check, 
  ArrowRight,
  Stethoscope
} from 'lucide-react';

export const AppointmentsPage: React.FC = () => {
  const { socket } = useSocket();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Scheduled' | 'Checked-In' | 'Completed'>('ALL');

  // Registration Fee Payment Modal
  const [payModalApt, setPayModalApt] = useState<Appointment | null>(null);
  const [payModalInvoice, setPayModalInvoice] = useState<Invoice | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Telebirr' | 'CBE' | 'Awash'>('Telebirr');
  const [processingPay, setProcessingPay] = useState(false);
  const [receiptInvoice, setReceiptInvoice] = useState<Invoice | null>(null);
  const [showReceipt, setShowReceipt] = useState(false);

  const [form, setForm] = useState({
    patientName: 'Helen Vance',
    doctorName: 'Dr. Samuel Miller, MD',
    department: 'General & Internal Medicine',
    date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    timeSlot: '10:00 AM',
    reason: 'Follow-up consultation and physical checkup'
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      const [aptRes, invRes] = await Promise.all([
        getAppointmentsApi(),
        getInvoicesApi()
      ]);
      setAppointments(aptRes.data);
      setInvoices(invRes.data);
    } catch (err) {
      console.error('Fetch data error:', err);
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

    socket.on('appointment-booked', handleSync);
    socket.on('queue-update', handleSync);
    socket.on('triage-unlocked', handleSync);

    return () => {
      socket.off('appointment-booked', handleSync);
      socket.off('queue-update', handleSync);
      socket.off('triage-unlocked', handleSync);
    };
  }, [socket]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createAppointmentApi({
        patientId: 'MC-2026-000245',
        doctorId: 'doc-1',
        ...form
      });
      setShowModal(false);
      fetchData();
    } catch (err) {
      console.error('Create appointment error:', err);
    }
  };

  // Open Payment Modal for an Appointment
  const handleOpenPayModal = (apt: Appointment) => {
    // Find matching unpaid registration invoice for this patient
    const inv = invoices.find(i => 
      i.patientId === apt.patientId && 
      (i.paymentStatus === 'UNPAID' || i.paymentStatus === 'PARTIAL') &&
      i.items?.some(it => it.category === 'Registration' || it.description?.toLowerCase().includes('registration') || it.description?.toLowerCase().includes('card fee'))
    ) || invoices.find(i => i.patientId === apt.patientId && i.paymentStatus !== 'PAID');

    setPayModalApt(apt);
    setPayModalInvoice(inv || null);
  };

  // Process Registration Payment
  const handleProcessPayment = async () => {
    if (!payModalApt) return;
    try {
      setProcessingPay(true);
      const targetInvoiceId = payModalInvoice?.invoiceId || `INV-${payModalApt.patientId}`;
      const amountToPay = payModalInvoice ? (payModalInvoice.patientAmount - (payModalInvoice.paidAmount || 0)) : 100;

      const res = await processPaymentApi(targetInvoiceId, {
        paymentMethod,
        paidAmount: amountToPay > 0 ? amountToPay : 100
      });

      setReceiptInvoice(res.data);
      setPayModalApt(null);
      setPayModalInvoice(null);
      setShowReceipt(true);
      fetchData();
    } catch (err: any) {
      console.error('Payment error:', err);
      alert(err.response?.data?.message || 'Failed to process payment. Please verify invoice.');
    } finally {
      setProcessingPay(false);
    }
  };

  const filteredAppointments = appointments.filter(apt => {
    if (statusFilter !== 'ALL' && apt.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        apt.patientName.toLowerCase().includes(q) ||
        apt.appointmentId.toLowerCase().includes(q) ||
        apt.department.toLowerCase().includes(q) ||
        apt.doctorName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="p-6 space-y-6">
      {/* Top Banner */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-border-gray flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-deep-navy flex items-center gap-2">
              <Calendar className="w-6 h-6 text-soft-aqua" />
              <span>Reception & Appointments Desk</span>
            </h1>
            <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-emerald-300">
              Live Synchronized
            </span>
          </div>
          <p className="text-xs text-muted-navy mt-1">
            Manage online & outpatient bookings. Collect registration card fees to automatically unlock patient triage & doctor examination.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 bg-deep-navy text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow-md hover:bg-deep-navy/90 transition-all"
          >
            <Plus className="w-4 h-4 text-soft-aqua" />
            <span>Schedule New Appointment</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-border-gray shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-muted-navy" />
          <input
            type="text"
            placeholder="Search appointments by Patient Name, ID, Department, or Doctor..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs font-medium text-deep-navy outline-none focus:ring-2 focus:ring-deep-navy"
          />
        </div>

        <div className="flex items-center gap-1.5 bg-soft-gray p-1 rounded-xl border border-border-gray text-xs font-bold">
          {(['ALL', 'Scheduled', 'Checked-In', 'Completed'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                statusFilter === tab ? 'bg-deep-navy text-white shadow-sm' : 'text-muted-navy hover:text-deep-navy'
              }`}
            >
              {tab === 'ALL' ? 'All Bookings' : tab}
            </button>
          ))}
        </div>
      </div>

      {/* Appointments Grid */}
      {loading ? (
        <div className="bg-white p-12 text-center text-muted-navy rounded-2xl border border-border-gray shadow-sm">
          Loading appointments...
        </div>
      ) : filteredAppointments.length === 0 ? (
        <div className="bg-white p-12 text-center text-muted-navy rounded-2xl border border-border-gray shadow-sm">
          No appointments found matching your filter criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredAppointments.map((apt) => {
            // Find linked invoice
            const inv = invoices.find(i => i.patientId === apt.patientId);
            const isRegistrationPaid = inv ? inv.paymentStatus === 'PAID' : apt.status === 'Checked-In';

            return (
              <div
                key={apt._id || apt.appointmentId}
                className="bg-white p-5 rounded-2xl shadow-sm border border-border-gray hover:shadow-md transition-all space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex justify-between items-center border-b border-border-gray pb-2">
                    <span className="font-mono text-xs font-bold text-deep-navy">{apt.appointmentId}</span>
                    <span
                      className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                        apt.status === 'Checked-In'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : 'bg-amber-100 text-amber-900 border-amber-300'
                      }`}
                    >
                      {apt.status === 'Checked-In' ? '✓ Checked-In (Triage Active)' : '⏳ Scheduled (Pending Fee)'}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-extrabold text-base text-deep-navy">{apt.patientName}</h3>
                    <p className="text-xs text-muted-navy font-semibold">{apt.department}</p>
                    <p className="text-[11px] text-emerald-700 font-bold mt-0.5">Doctor: {apt.doctorName}</p>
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

                  {/* Fee Status Badge */}
                  <div className="p-2.5 rounded-xl border flex items-center justify-between text-xs font-semibold bg-slate-50 border-border-gray">
                    <span className="text-muted-navy">Registration Card Fee:</span>
                    {isRegistrationPaid ? (
                      <span className="text-emerald-700 font-extrabold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> 100 ETB Paid
                      </span>
                    ) : (
                      <span className="text-rose-700 font-extrabold">100 ETB Due</span>
                    )}
                  </div>
                </div>

                {/* Check-In / Payment Action Button */}
                <div>
                  {!isRegistrationPaid && apt.status !== 'Checked-In' ? (
                    <button
                      onClick={() => handleOpenPayModal(apt)}
                      className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow transition-all flex items-center justify-center gap-1.5"
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>Pay Card Fee (100 ETB) & Check-In</span>
                    </button>
                  ) : (
                    <div className="p-2.5 bg-emerald-50 text-emerald-900 rounded-xl border border-emerald-200 text-xs font-bold text-center flex items-center justify-center gap-1.5">
                      <Stethoscope className="w-4 h-4 text-emerald-700" />
                      <span>Patient Queued to Nurse Triage</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: REGISTRATION FEE PAYMENT & TRIAGE CHECK-IN MODAL                 */}
      {/* ========================================================================= */}
      {payModalApt && (
        <div className="fixed inset-0 bg-deep-navy/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-border-gray space-y-5">
            <div className="flex justify-between items-center border-b border-border-gray pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-100 text-emerald-900 rounded-xl">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-deep-navy">Collect Registration Fee</h3>
                  <p className="text-[11px] text-muted-navy font-semibold">Hospital Outpatient Card & Doctor Booking</p>
                </div>
              </div>
              <button onClick={() => setPayModalApt(null)} className="text-muted-navy font-bold">✕</button>
            </div>

            <div className="bg-soft-gray p-3.5 rounded-xl space-y-1.5 text-xs text-deep-navy border border-border-gray">
              <div className="flex justify-between">
                <span className="text-muted-navy">Patient Name:</span>
                <strong className="font-bold">{payModalApt.patientName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-navy">Department:</span>
                <span className="font-semibold">{payModalApt.department}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-navy">Assigned Doctor:</span>
                <span className="font-semibold">{payModalApt.doctorName}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-border-gray/60">
                <span className="text-muted-navy">Registration Amount:</span>
                <strong className="text-emerald-700 font-extrabold text-sm">100 ETB</strong>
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
                    onClick={() => setPaymentMethod(method)}
                    className={`p-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-between ${
                      paymentMethod === method
                        ? 'bg-deep-navy text-soft-aqua border-deep-navy shadow-sm'
                        : 'bg-white text-deep-navy border-border-gray hover:bg-soft-gray'
                    }`}
                  >
                    <span>{method === 'CBE' ? 'CBE Bank Transfer' : method === 'Telebirr' ? '📱 Telebirr' : method}</span>
                    {paymentMethod === method && <Check className="w-3.5 h-3.5" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-950 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>Payment automatically checks in patient and sends them to <strong>Nurse Triage Station</strong> for vitals & examination!</span>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPayModalApt(null)}
                className="px-4 py-2 border border-border-gray rounded-xl text-xs font-semibold text-deep-navy hover:bg-soft-gray"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processingPay}
                onClick={handleProcessPayment}
                className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow transition-all flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{processingPay ? 'Processing...' : 'Confirm 100 ETB & Unlock Triage'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: OFFICIAL PAYMENT RECEIPT MODAL                                   */}
      {/* ========================================================================= */}
      {showReceipt && receiptInvoice && (
        <div className="fixed inset-0 bg-deep-navy/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-border-gray space-y-4">
            <div className="text-center border-b-2 border-deep-navy pb-3 space-y-1">
              <h3 className="font-black text-deep-navy text-base">MEDICARE GENERAL HOSPITAL</h3>
              <p className="text-xs text-muted-navy font-semibold">Official Registration Payment Receipt</p>
              <span className="inline-block bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full">
                Receipt: {receiptInvoice.receiptId || receiptInvoice.invoiceId}
              </span>
            </div>

            <div className="bg-soft-gray p-3.5 rounded-xl space-y-1 text-xs text-deep-navy border border-border-gray">
              <div className="flex justify-between">
                <span className="text-muted-navy">Patient Name:</span>
                <strong className="font-bold">{receiptInvoice.patientName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-navy">Payment Method:</span>
                <span className="font-semibold">{receiptInvoice.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-navy">Payment Status:</span>
                <strong className="text-emerald-700 font-extrabold">PAID IN FULL (100 ETB)</strong>
              </div>
              <div className="flex justify-between pt-1 border-t border-border-gray/60">
                <span className="text-muted-navy">Patient Queue Status:</span>
                <strong className="text-deep-navy font-bold">Queued to Nurse Triage</strong>
              </div>
            </div>

            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-950">
              <p className="leading-relaxed">
                Patient has been verified and registered. Please direct them to the <strong>Nurse Triage Station</strong> to have vitals recorded before seeing the physician.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowReceipt(false)}
                className="px-4 py-2 border border-border-gray rounded-xl text-xs font-semibold text-deep-navy hover:bg-soft-gray"
              >
                Done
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

      {/* ========================================================================= */}
      {/* MODAL 3: SCHEDULE APPOINTMENT FORM                                        */}
      {/* ========================================================================= */}
      {showModal && (
        <div className="fixed inset-0 bg-deep-navy/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-xl border border-border-gray">
            <div className="p-4 bg-soft-gray border-b border-border-gray flex justify-between items-center">
              <h3 className="font-bold text-deep-navy text-sm">Schedule Outpatient Appointment</h3>
              <button onClick={() => setShowModal(false)} className="text-muted-navy font-bold">✕</button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-deep-navy mb-1">Patient Full Name</label>
                <input
                  type="text"
                  required
                  value={form.patientName}
                  onChange={(e) => setForm({ ...form, patientName: e.target.value })}
                  className="w-full px-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-deep-navy mb-1">Clinical Department</label>
                <select
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="w-full px-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none"
                >
                  <option value="General & Internal Medicine">General & Internal Medicine</option>
                  <option value="Pediatrics & Child Health">Pediatrics & Child Health</option>
                  <option value="Radiology & Imaging Center">Radiology & Imaging Center</option>
                  <option value="Obstetrics & Maternal Care">Obstetrics & Maternal Care</option>
                  <option value="Orthopedics & Trauma Center">Orthopedics & Trauma Center</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-deep-navy mb-1">Consulting Physician</label>
                <select
                  value={form.doctorName}
                  onChange={(e) => setForm({ ...form, doctorName: e.target.value })}
                  className="w-full px-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none"
                >
                  <option value="Dr. Samuel Miller, MD">Dr. Samuel Miller, MD</option>
                  <option value="Dr. Elizabeth Hayes, MD">Dr. Elizabeth Hayes, MD</option>
                  <option value="Dr. Marcus Thorne, MD">Dr. Marcus Thorne, MD</option>
                  <option value="Dr. Hanna Tadesse, MD">Dr. Hanna Tadesse, MD</option>
                  <option value="Dr. Abel Bekele, MD">Dr. Abel Bekele, MD</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-deep-navy mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full px-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-deep-navy mb-1">Time Slot</label>
                  <select
                    value={form.timeSlot}
                    onChange={(e) => setForm({ ...form, timeSlot: e.target.value })}
                    className="w-full px-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none"
                  >
                    <option value="08:30 AM">08:30 AM</option>
                    <option value="10:00 AM">10:00 AM</option>
                    <option value="11:30 AM">11:30 AM</option>
                    <option value="02:00 PM">02:00 PM</option>
                    <option value="03:30 PM">03:30 PM</option>
                    <option value="05:00 PM">05:00 PM</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-deep-navy mb-1">Reason / Symptoms</label>
                <textarea
                  rows={2}
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  className="w-full px-3 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs font-medium text-deep-navy outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-border-gray rounded-xl text-xs font-semibold text-deep-navy hover:bg-soft-gray"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-deep-navy text-white font-bold text-xs rounded-xl shadow hover:bg-deep-navy/90"
                >
                  Create Appointment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AppointmentsPage;
