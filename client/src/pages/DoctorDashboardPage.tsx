import React, { useState, useEffect } from 'react';
import {
  getQueueApi,
  getPatientByIdApi,
  getVitalsByVisitApi,
  createConsultationApi,
  createLabOrderApi,
  createRadiologyOrderApi,
  createPrescriptionApi,
  getLabOrdersApi,
  getRadiologyOrdersApi
} from '../services/api';
import { Visit, Patient, VitalSigns, PrescriptionItem, LaboratoryOrder, RadiologyOrder } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { ExternalPrescriptionModal } from '../components/ExternalPrescriptionModal';
import { useSocket } from '../context/SocketContext';
import { 
  Stethoscope, AlertCircle, FileText, TestTube, Disc, 
  Pill, Trash2, CheckCircle2, RotateCw, DollarSign, Send, Plus, ArrowRight, ArrowLeft, ZoomIn, Printer, FileDown, Sparkles, Check 
} from 'lucide-react';

export const DoctorDashboardPage: React.FC = () => {
  const { socket } = useSocket();
  const [queue, setQueue] = useState<Visit[]>([]);
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null);
  const [patientDetails, setPatientDetails] = useState<{ patient: Patient; visits: Visit[] } | null>(null);
  const [vitals, setVitals] = useState<VitalSigns | null>(null);
  const [visitLabOrders, setVisitLabOrders] = useState<LaboratoryOrder[]>([]);
  const [visitRadiologyOrders, setVisitRadiologyOrders] = useState<RadiologyOrder[]>([]);
  const [loading, setLoading] = useState(true);

  // Active Tab: 'consultation' | 'lab-review' | 'history' | 'lab' | 'radiology' | 'prescription' | 'discharge'
  const [activeTab, setActiveTab] = useState<'consultation' | 'lab-review' | 'history' | 'lab' | 'radiology' | 'prescription' | 'discharge'>('consultation');
  const [showAnotherExamView, setShowAnotherExamView] = useState<'NONE' | 'LAB' | 'RADIOLOGY'>('NONE');

  // Consultation Form
  const [consultForm, setConsultForm] = useState({
    chiefComplaint: 'High fever (38.7°C) and throat pain for 2 days',
    historyOfPresentIllness: 'Sudden onset fever with rigors. Has severe migraine headache. No dyspnea or cough.',
    physicalExam: 'Pharyngeal erythema with Grade 2 tonsillar swelling. Anterior cervical lymph nodes tender.',
    primaryDiagnosis: 'Acute Pharyngitis / Upper Respiratory Infection',
    secondaryDiagnosisInput: 'Fever of unknown origin',
    secondaryDiagnoses: ['Fever of unknown origin', 'Gastritis flare'],
    followUpDate: '2026-08-20'
  });

  // Lab Builder Form
  const [labSampleType, setLabSampleType] = useState<string>('Blood');
  const [labSuspectedDisease, setLabSuspectedDisease] = useState<string>('Malaria & Acute Febrile Illness');
  const [labCustomNotes, setLabCustomNotes] = useState<string>('');
  const [selectedLabTests, setSelectedLabTests] = useState<Array<{ testName: string; price: number }>>([
    { testName: 'Blood Film for Malaria (Microscopy)', price: 150 },
    { testName: 'Complete Blood Count (CBC)', price: 250 }
  ]);
  const [labPriority, setLabPriority] = useState<'Normal' | 'Urgent' | 'STAT'>('Normal');
  const [labSearchFilter, setLabSearchFilter] = useState<string>('');

  // Radiology Builder Form
  const [radModality, setRadModality] = useState<'X-Ray' | 'Ultrasound' | 'CT Scan' | 'MRI' | 'ECG'>('X-Ray');
  const [radBodyPart, setRadBodyPart] = useState('Chest PA View');
  const [radIndication, setRadIndication] = useState('Evaluate chest / respiratory symptoms and rule out acute consolidation');
  const [radPrice, setRadPrice] = useState(450);

  // Prescription Builder Form
  const [rxMode, setRxMode] = useState<'single' | 'multiple'>('multiple');
  const [rxSearchFilter, setRxSearchFilter] = useState('');
  const [showExternalSlipModal, setShowExternalSlipModal] = useState(false);
  const [rxItems, setRxItems] = useState<PrescriptionItem[]>([
    { medicineName: 'Artemether-Lumefantrine 20/120mg (Coartem)', dose: '4 tablets', frequency: 'Twice daily', durationDays: 3, quantity: 24, unitPrice: 120, instructions: 'Take with full fatty meal or milk' },
    { medicineName: 'Paracetamol 500mg', dose: '1 tablet', frequency: '3 times/day', durationDays: 5, quantity: 15, unitPrice: 20, instructions: 'Take after meals for fever' },
    { medicineName: 'Oral Rehydration Salts (ORS)', dose: '1 sachet', frequency: 'As needed', durationDays: 3, quantity: 3, unitPrice: 15, instructions: 'Dissolve in 1 liter clean water' }
  ]);

  const [newRx, setNewRx] = useState<PrescriptionItem>({
    medicineName: 'Amoxicillin 500mg',
    dose: '1 capsule',
    frequency: '3 times/day',
    durationDays: 7,
    quantity: 21,
    unitPrice: 45,
    instructions: 'Take with food'
  });

  const fetchDoctorQueue = async (preferredVisitId?: string) => {
    try {
      const res = await getQueueApi();
      // Filter for active doctor statuses
      const doctorQueue = res.data.filter((v: Visit) => 
        ['WAITING_DOCTOR', 'IN_CONSULTATION', 'LAB_REQUESTED', 'LAB_COMPLETED', 'RADIOLOGY_REQUESTED', 'RADIOLOGY_COMPLETED', 'DOCTOR_REVIEW'].includes(v.status)
      );
      setQueue(doctorQueue);

      if (preferredVisitId) {
        const found = doctorQueue.find((v: Visit) => v.visitId === preferredVisitId);
        if (found) {
          selectVisit(found);
          return;
        }
      }

      if (doctorQueue.length > 0 && !selectedVisit) {
        selectVisit(doctorQueue[0]);
      } else if (selectedVisit) {
        const current = doctorQueue.find((v: Visit) => v.visitId === selectedVisit.visitId);
        if (current) setSelectedVisit(current);
      }
    } catch (err) {
      console.error('Fetch queue error:', err);
    } finally {
      setLoading(false);
    }
  };

  const selectVisit = async (visit: Visit) => {
    setSelectedVisit(visit);
    try {
      const [pRes, vRes, lRes, rRes] = await Promise.all([
        getPatientByIdApi(visit.patientId),
        getVitalsByVisitApi(visit.visitId),
        getLabOrdersApi(),
        getRadiologyOrdersApi()
      ]);
      setPatientDetails(pRes.data);
      setVitals(vRes.data);

      const labs = lRes.data.filter((l: LaboratoryOrder) => l.visitId === visit.visitId || l.patientId === visit.patientId);
      setVisitLabOrders(labs);

      const rads = rRes.data.filter((r: RadiologyOrder) => r.visitId === visit.visitId || r.patientId === visit.patientId);
      setVisitRadiologyOrders(rads);

      // Auto-switch to lab review tab if completed results exist
      const hasCompletedLab = labs.some((l: LaboratoryOrder) => l.orderStatus === 'COMPLETED');
      const hasCompletedRad = rads.some((r: RadiologyOrder) => r.orderStatus === 'COMPLETED');
      if (hasCompletedLab || hasCompletedRad || visit.status === 'DOCTOR_REVIEW' || visit.status === 'LAB_COMPLETED' || visit.status === 'RADIOLOGY_COMPLETED') {
        setActiveTab('lab-review');
      }
    } catch (err) {
      console.error('Error loading patient details:', err);
    }
  };

  useEffect(() => {
    fetchDoctorQueue();

    if (!socket) return;
    const handleSync = () => {
      fetchDoctorQueue();
      if (selectedVisit) {
        selectVisit(selectedVisit);
      }
    };

    socket.on('queue-update', handleSync);
    socket.on('lab-result-ready', handleSync);
    socket.on('radiology-result-ready', handleSync);

    return () => {
      socket.off('queue-update', handleSync);
      socket.off('lab-result-ready', handleSync);
      socket.off('radiology-result-ready', handleSync);
    };
  }, [socket, selectedVisit?.visitId]);

  const handleSaveConsultation = async (planFlags: any) => {
    if (!selectedVisit) return;
    try {
      await createConsultationApi({
        visitId: selectedVisit.visitId,
        patientId: selectedVisit.patientId,
        ...consultForm,
        planFlags
      });

      // Submit Lab order if requested
      if (planFlags.requestLab && selectedLabTests.length > 0) {
        await createLabOrderApi({
          visitId: selectedVisit.visitId,
          patientId: selectedVisit.patientId,
          patientName: selectedVisit.patientName,
          sampleType: labSampleType,
          suspectedDisease: labSuspectedDisease,
          comments: labCustomNotes,
          tests: selectedLabTests.map(t => ({ testName: t.testName, price: t.price, status: 'PENDING' })),
          priority: labPriority
        });
      }

      // Submit Radiology order if requested
      if (planFlags.requestRadiology) {
        await createRadiologyOrderApi({
          visitId: selectedVisit.visitId,
          patientId: selectedVisit.patientId,
          patientName: selectedVisit.patientName,
          modality: radModality,
          bodyPart: radBodyPart,
          price: radPrice
        });
      }

      // Submit Prescription if requested
      if (planFlags.prescribeMedicine && rxItems.length > 0) {
        await createPrescriptionApi({
          visitId: selectedVisit.visitId,
          patientId: selectedVisit.patientId,
          patientName: selectedVisit.patientName,
          items: rxItems
        });
      }

      fetchDoctorQueue();
      alert('Consultation saved successfully and orders dispatched to respective departments!');
    } catch (err) {
      console.error('Save consultation error:', err);
    }
  };

  const handleSendPrescriptionDirect = async () => {
    if (!selectedVisit) return;
    if (rxItems.length === 0) {
      alert('Please add at least one medication to the prescription.');
      return;
    }
    try {
      await createPrescriptionApi({
        visitId: selectedVisit.visitId,
        patientId: selectedVisit.patientId,
        patientName: selectedVisit.patientName,
        items: rxItems
      });
      const totalCost = rxItems.reduce((a, b) => a + (b.quantity * b.unitPrice), 0);
      alert(`✅ Prescription for ${selectedVisit.patientName} (${rxItems.length} medications, ${totalCost} ETB) dispatched to Pharmacy!\n\nMedication bill has been sent to Reception for payment, and patient is routed to Pharmacy.`);
      await fetchDoctorQueue();
    } catch (err: any) {
      console.error('Send prescription error:', err);
      alert(err.response?.data?.message || 'Failed to dispatch prescription to pharmacy');
    }
  };

  const handleOrderAnotherExamination = () => {
    setSelectedLabTests([]);
    setActiveTab('lab');
  };

  const addRxItem = () => {
    if (!newRx.medicineName) return;
    setRxItems([...rxItems, { ...newRx }]);
  };

  const removeRxItem = (index: number) => {
    setRxItems(rxItems.filter((_, i) => i !== index));
  };

  return (
    <div className="p-6 space-y-6">
      {/* Top Header */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-border-gray flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-deep-navy flex items-center gap-2">
            <Stethoscope className="w-6 h-6 text-soft-aqua" />
            <span>Doctor Clinical Workspace</span>
          </h1>
          <p className="text-xs text-muted-navy mt-1">
            Review vitals, enter diagnoses, request lab & radiology orders, write prescriptions, and record medical decisions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-deep-navy bg-soft-aqua/20 px-3.5 py-1.5 rounded-xl border border-soft-aqua">
            Today's Patients: {queue.length}
          </span>
        </div>
      </div>

      {loading ? (
        <div className="bg-white p-12 text-center text-muted-navy rounded-2xl border border-border-gray shadow-sm">
          Loading clinical workspace...
        </div>
      ) : (
        /* Workspace Grid Layout */
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Left Column: Clinical Patient Queue */}
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-border-gray space-y-3 lg:col-span-1">
            <h2 className="text-xs font-bold text-deep-navy uppercase tracking-wider border-b border-border-gray pb-2 flex justify-between items-center">
              <span>Doctor Queue</span>
              <span className="bg-soft-aqua text-deep-navy text-[11px] px-2 py-0.5 rounded-full font-bold">
                {queue.length}
              </span>
            </h2>

            <div className="space-y-2.5 max-h-[600px] overflow-y-auto">
              {queue.length === 0 ? (
                <div className="text-center py-10 text-xs text-muted-navy">
                  No patients waiting in queue.
                </div>
              ) : (
                queue.map((v) => {
                  const isSelected = selectedVisit?.visitId === v.visitId;
                  return (
                    <div
                      key={v.visitId}
                      onClick={() => selectVisit(v)}
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-soft-aqua bg-soft-aqua/10 shadow-sm'
                          : 'border-border-gray bg-white hover:bg-soft-gray/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="bg-deep-navy text-soft-aqua text-[10px] font-mono font-bold px-2 py-0.5 rounded">
                          Token: {v.queueToken}
                        </span>
                        <StatusBadge status={v.status} />
                      </div>
                      <p className="font-bold text-xs text-deep-navy mt-2">{v.patientName}</p>
                      <p className="text-[11px] text-muted-navy truncate mt-0.5">{v.reasonForVisit}</p>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Patient Clinical Overview & Tabbed Workspace */}
          <div className="lg:col-span-3 space-y-6">
            {selectedVisit && patientDetails ? (
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-border-gray space-y-6">
                {/* Patient Summary Card */}
                <div className="p-4 bg-soft-gray rounded-xl border border-border-gray space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-gray">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-deep-navy bg-white px-2 py-0.5 rounded border border-border-gray">
                          {patientDetails.patient.patientId}
                        </span>
                        <span className="text-xs font-bold text-deep-navy bg-soft-aqua px-2.5 py-0.5 rounded-full">
                          Visit: {selectedVisit.visitId} ({selectedVisit.queueToken})
                        </span>
                        <StatusBadge status={selectedVisit.status} />
                      </div>
                      <h2 className="text-xl font-bold text-deep-navy mt-1">{patientDetails.patient.fullName}</h2>
                      <p className="text-xs text-muted-navy">
                        {patientDetails.patient.age} Yrs • {patientDetails.patient.gender} • Blood Group: <strong className="text-red-600">{patientDetails.patient.bloodGroup}</strong>
                      </p>
                    </div>
                  </div>

                  {/* Allergy Alert Banner */}
                  {patientDetails.patient.allergies.length > 0 && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-rose-800 text-xs font-semibold">
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                      <div>
                        <strong>DRUG ALLERGY WARNING:</strong> {patientDetails.patient.allergies.join(', ')}
                      </div>
                    </div>
                  )}

                  {/* Vitals Summary Strip */}
                  {vitals ? (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-white p-3 rounded-xl border border-border-gray text-center text-xs">
                      <div>
                        <span className="text-[10px] text-muted-navy font-semibold uppercase block">Temp</span>
                        <span className="font-bold text-deep-navy">{vitals.temperature}°C</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-navy font-semibold uppercase block">Blood Pressure</span>
                        <span className="font-bold text-deep-navy">{vitals.bpSystolic}/{vitals.bpDiastolic}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-navy font-semibold uppercase block">Pulse</span>
                        <span className="font-bold text-deep-navy">{vitals.pulse} bpm</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-navy font-semibold uppercase block">SpO₂</span>
                        <span className="font-bold text-deep-navy">{vitals.spO2}%</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-navy font-semibold uppercase block">BMI</span>
                        <span className="font-bold text-deep-navy">{vitals.bmi}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-muted-navy italic">No vitals recorded yet.</div>
                  )}
                </div>

                {/* ========================================================================= */}
                {/* 1. DOCTOR REVIEW MODE: SHOW LAB & RADIOLOGY REPORTS, RX, AND RE-EXAM VIEWS */}
                {/* ========================================================================= */}
                {(
                  selectedVisit.status === 'DOCTOR_REVIEW' ||
                  selectedVisit.status === 'LAB_COMPLETED' ||
                  selectedVisit.status === 'RADIOLOGY_COMPLETED' ||
                  visitLabOrders.some(l => l.orderStatus === 'COMPLETED') ||
                  visitRadiologyOrders.some(r => r.orderStatus === 'COMPLETED')
                ) ? (
                  <div className="space-y-6">
                    {/* Header Banner */}
                    <div className="p-4 bg-purple-50 border-2 border-purple-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-purple-200 text-purple-900 flex items-center justify-center shrink-0">
                          <Stethoscope className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-purple-950 uppercase flex flex-wrap items-center gap-1.5">
                            <span>🔬 Laboratory & 🩻 Radiology Diagnostic Reports Ready for Doctor Review</span>
                            {visitLabOrders.filter(l => l.orderStatus === 'COMPLETED').length > 0 && (
                              <span className="bg-purple-200 text-purple-900 text-[10px] px-2 py-0.2 rounded-full font-extrabold">
                                {visitLabOrders.filter(l => l.orderStatus === 'COMPLETED').length} Lab Done
                              </span>
                            )}
                            {visitRadiologyOrders.filter(r => r.orderStatus === 'COMPLETED').length > 0 && (
                              <span className="bg-indigo-200 text-indigo-900 text-[10px] px-2 py-0.2 rounded-full font-extrabold">
                                {visitRadiologyOrders.filter(r => r.orderStatus === 'COMPLETED').length} Imaging Done
                              </span>
                            )}
                          </h4>
                          <p className="text-xs text-purple-900 mt-0.5">
                            Diagnostic findings have been validated. Review reports below to formulate the definitive treatment prescription or request additional examinations.
                          </p>
                        </div>
                      </div>
                    </div>

                    {showAnotherExamView === 'LAB' ? (
                      /* Sub-view: Order Another / Additional Lab Examination */
                      <div className="bg-white p-5 rounded-2xl border border-border-gray space-y-6 shadow-sm">
                        <div className="flex items-center justify-between pb-3 border-b border-border-gray">
                          <div>
                            <h3 className="text-sm font-bold text-deep-navy flex items-center gap-2">
                              <TestTube className="w-4 h-4 text-purple-600" />
                              <span>Order Another / Additional Laboratory Examination</span>
                            </h3>
                            <p className="text-xs text-muted-navy">
                              Select specimen type and required diagnostic panels for patient {selectedVisit.patientName}.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowAnotherExamView('NONE')}
                            className="px-3.5 py-2 bg-soft-gray hover:bg-gray-200 text-deep-navy text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all shadow-sm"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back to Reports & Prescription</span>
                          </button>
                        </div>

                        {/* Step 1: Specimen Type */}
                        <div className="space-y-3">
                          <label className="block text-xs font-bold text-deep-navy uppercase tracking-wider">
                            1. Select Sample Specimen:
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                            {[
                              { id: 'Blood', label: 'Blood (Whole/Serum)', icon: '🩸' },
                              { id: 'Urine', label: 'Urine (Midstream)', icon: '🧪' },
                              { id: 'Stool', label: 'Stool / Feces', icon: '🔬' },
                              { id: 'Throat Swab', label: 'Throat / Nasal Swab', icon: '🧫' },
                              { id: 'Sputum', label: 'Sputum (Respiratory)', icon: '🫁' },
                              { id: 'Fluid / CSF', label: 'Body Fluid / CSF', icon: '💧' }
                            ].map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => setLabSampleType(s.id)}
                                className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-all ${
                                  labSampleType === s.id
                                    ? 'bg-deep-navy text-soft-aqua border-deep-navy shadow-sm'
                                    : 'bg-white text-deep-navy border-border-gray hover:bg-gray-50'
                                }`}
                              >
                                <span className="text-base">{s.icon}</span>
                                <span className="font-bold">{s.id}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Step 2: Clinical Target Presets */}
                        <div className="p-4 bg-soft-gray rounded-2xl border border-border-gray space-y-3">
                          <label className="block text-xs font-bold text-deep-navy uppercase tracking-wider">
                            2. Quick Clinical Disease Presets:
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            {[
                              { disease: 'Malaria & Febrile Illness', sample: 'Blood', icon: '🦟', tests: [{ testName: 'Blood Film for Malaria (Microscopy)', price: 150 }, { testName: 'Complete Blood Count (CBC) with Diff', price: 250 }] },
                              { disease: 'Typhoid / Enteric Fever', sample: 'Blood', icon: '🌡️', tests: [{ testName: 'Widal Agglutination Test (Typhoid)', price: 180 }, { testName: 'Complete Blood Count (CBC) with Diff', price: 250 }] },
                              { disease: 'Urinary Tract Infection', sample: 'Urine', icon: '🚽', tests: [{ testName: 'Routine Urinalysis (Microscopy & Dipstick)', price: 150 }, { testName: 'Urine Culture & Sensitivity', price: 400 }] },
                              { disease: 'Gastrointestinal & Parasites', sample: 'Stool', icon: '🪱', tests: [{ testName: 'Routine Stool Examination (Ova & Parasites)', price: 140 }, { testName: 'H. Pylori Stool Antigen Test', price: 350 }] },
                              { disease: 'Diabetes & Glycemic Check', sample: 'Blood', icon: '🩸', tests: [{ testName: 'Fasting Blood Glucose (FBG)', price: 100 }, { testName: 'HbA1c (Glycated Hemoglobin)', price: 350 }] },
                              { disease: 'Liver / Hepatic Function', sample: 'Blood', icon: '🧪', tests: [{ testName: 'Liver Function Test (LFT)', price: 350 }, { testName: 'Hepatitis B Surface Antigen (HBsAg)', price: 150 }] },
                              { disease: 'Renal / Kidney Impairment', sample: 'Blood', icon: '🫘', tests: [{ testName: 'Renal Function Test (RFT - Creatinine/Urea)', price: 320 }, { testName: 'Serum Electrolytes (Na, K, Cl)', price: 280 }] },
                              { disease: 'Lipid & Cardiovascular', sample: 'Blood', icon: '🫀', tests: [{ testName: 'Lipid Panel (Cholesterol/Triglycerides)', price: 300 }, { testName: 'Fasting Blood Glucose (FBG)', price: 100 }] },
                              { disease: 'Tuberculosis & Respiratory', sample: 'Sputum', icon: '🫁', tests: [{ testName: 'Sputum AFB for Tuberculosis', price: 200 }, { testName: 'Complete Blood Count (CBC) with Diff', price: 250 }] },
                              { disease: 'Antenatal Screen Panel', sample: 'Blood', icon: '🤰', tests: [{ testName: 'Urine Pregnancy Test (hCG)', price: 100 }, { testName: 'Blood Group & Rh Factor', price: 120 }, { testName: 'HIV 1/2 Antibody Rapid Screen', price: 100 }, { testName: 'VDRL / Syphilis Rapid Test (RPR)', price: 120 }] }
                            ].map((d) => (
                              <button
                                key={d.disease}
                                type="button"
                                onClick={() => {
                                  setLabSuspectedDisease(d.disease);
                                  setLabSampleType(d.sample);
                                  setSelectedLabTests(d.tests);
                                }}
                                className={`p-2.5 rounded-xl border text-left text-xs transition-all flex flex-col justify-between ${
                                  labSuspectedDisease === d.disease
                                    ? 'bg-purple-700 text-white border-purple-800 shadow-sm font-bold'
                                    : 'bg-white text-deep-navy border-border-gray hover:bg-purple-50'
                                }`}
                              >
                                <span className="text-sm mb-1">{d.icon}</span>
                                <span className="font-semibold leading-tight line-clamp-2">{d.disease}</span>
                                <span className={`text-[10px] mt-1 font-mono ${labSuspectedDisease === d.disease ? 'text-purple-200' : 'text-muted-navy'}`}>
                                  {d.tests.length} tests ({d.tests.reduce((a, b) => a + b.price, 0)} ETB)
                                </span>
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            placeholder="Or enter custom suspected condition..."
                            value={labSuspectedDisease}
                            onChange={(e) => setLabSuspectedDisease(e.target.value)}
                            className="w-full p-2.5 bg-white border border-border-gray rounded-xl text-xs font-semibold text-deep-navy outline-none"
                          />
                        </div>

                        {/* Step 3: Test Selection */}
                        <div className="space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <label className="block text-xs font-bold text-deep-navy uppercase tracking-wider">
                              3. Select Tests to Examine ({selectedLabTests.length} selected):
                            </label>
                            <input
                              type="text"
                              placeholder="Filter tests..."
                              value={labSearchFilter}
                              onChange={(e) => setLabSearchFilter(e.target.value)}
                              className="px-3.5 py-1.5 bg-soft-gray border border-border-gray rounded-xl text-xs outline-none w-64"
                            />
                          </div>

                          {selectedLabTests.length > 0 && (
                            <div className="p-2.5 bg-purple-50 border border-purple-200 rounded-xl flex flex-wrap gap-1.5">
                              {selectedLabTests.map((t, idx) => (
                                <span key={idx} className="inline-flex items-center gap-1 bg-white text-purple-950 border border-purple-300 text-xs font-bold px-2 py-0.5 rounded-lg shadow-sm">
                                  <span>{t.testName}</span>
                                  <span className="text-purple-700 text-[10px]">({t.price} ETB)</span>
                                  <button type="button" onClick={() => setSelectedLabTests(selectedLabTests.filter((_, i) => i !== idx))} className="text-red-500 hover:text-red-700 ml-1">✕</button>
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-60 overflow-y-auto p-1 border rounded-xl bg-slate-50/50">
                            {[
                              { testName: 'Complete Blood Count (CBC) with Diff', price: 250, sample: 'Blood', category: 'Hematology' },
                              { testName: 'Blood Film for Malaria (Microscopy)', price: 150, sample: 'Blood', category: 'Parasitology' },
                              { testName: 'Rapid Malaria Antigen (RDT)', price: 120, sample: 'Blood', category: 'Parasitology' },
                              { testName: 'Widal Agglutination Test (Typhoid)', price: 180, sample: 'Blood', category: 'Serology' },
                              { testName: 'Blood Group & Rh Factor', price: 120, sample: 'Blood', category: 'Hematology' },
                              { testName: 'Fasting Blood Glucose (FBG)', price: 100, sample: 'Blood', category: 'Chemistry' },
                              { testName: 'HbA1c (Glycated Hemoglobin)', price: 350, sample: 'Blood', category: 'Chemistry' },
                              { testName: 'Lipid Panel (Cholesterol/Triglycerides)', price: 300, sample: 'Blood', category: 'Chemistry' },
                              { testName: 'Liver Function Test (LFT)', price: 350, sample: 'Blood', category: 'Chemistry' },
                              { testName: 'Renal Function Test (RFT - Creatinine/Urea)', price: 320, sample: 'Blood', category: 'Chemistry' },
                              { testName: 'Serum Electrolytes (Na, K, Cl)', price: 280, sample: 'Blood', category: 'Chemistry' },
                              { testName: 'Routine Urinalysis (Microscopy & Dipstick)', price: 150, sample: 'Urine', category: 'Urinalysis' },
                              { testName: 'Urine Culture & Sensitivity', price: 400, sample: 'Urine', category: 'Microbiology' },
                              { testName: 'Urine Pregnancy Test (hCG)', price: 100, sample: 'Urine', category: 'Reproductive' },
                              { testName: 'Routine Stool Examination (Ova & Parasites)', price: 140, sample: 'Stool', category: 'Parasitology' },
                              { testName: 'H. Pylori Stool Antigen Test', price: 350, sample: 'Stool', category: 'Gastrointestinal' },
                              { testName: 'Hepatitis B Surface Antigen (HBsAg)', price: 150, sample: 'Blood', category: 'Serology' },
                              { testName: 'HIV 1/2 Antibody Rapid Screen', price: 100, sample: 'Blood', category: 'Serology' },
                              { testName: 'VDRL / Syphilis Rapid Test (RPR)', price: 120, sample: 'Blood', category: 'Serology' },
                              { testName: 'Sputum AFB for Tuberculosis', price: 200, sample: 'Sputum', category: 'Microbiology' }
                            ]
                              .filter(t => !labSearchFilter || t.testName.toLowerCase().includes(labSearchFilter.toLowerCase()))
                              .map((test) => {
                                const isAdded = selectedLabTests.some(t => t.testName === test.testName);
                                return (
                                  <div
                                    key={test.testName}
                                    onClick={() => {
                                      if (isAdded) {
                                        setSelectedLabTests(selectedLabTests.filter(t => t.testName !== test.testName));
                                      } else {
                                        setSelectedLabTests([...selectedLabTests, { testName: test.testName, price: test.price }]);
                                      }
                                    }}
                                    className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                                      isAdded
                                        ? 'bg-purple-100/70 border-purple-400 shadow-sm'
                                        : 'bg-white border-border-gray hover:bg-purple-50/50'
                                    }`}
                                  >
                                    <div className="space-y-0.5">
                                      <div className="flex items-center gap-2">
                                        <input
                                          type="checkbox"
                                          checked={isAdded}
                                          onChange={() => {}}
                                          className="rounded text-purple-700 accent-purple-700"
                                        />
                                        <p className="text-xs font-bold text-deep-navy">{test.testName}</p>
                                      </div>
                                      <p className="text-[11px] text-muted-navy ml-5">{test.sample} • {test.category}</p>
                                    </div>
                                    <span className="text-xs font-extrabold text-deep-navy">{test.price} ETB</span>
                                  </div>
                                );
                              })}
                          </div>
                        </div>

                        {/* Dispatch Bar */}
                        <div className="p-4 bg-purple-50 rounded-xl border border-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                          <div>
                            <div className="text-xs font-bold text-deep-navy">
                              Target: <span className="text-purple-700 font-extrabold">{labSuspectedDisease || 'Laboratory Examination'}</span> ({labSampleType})
                            </div>
                            <div className="text-[11px] text-muted-navy mt-0.5">
                              {selectedLabTests.length} tests selected • Examination Fee:{' '}
                              <strong className="text-deep-navy font-bold text-xs">
                                {selectedLabTests.reduce((a, b) => a + b.price, 0)} ETB
                              </strong> (Bill will be sent to Reception Desk)
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setShowAnotherExamView('NONE')}
                              className="px-4 py-2.5 bg-white hover:bg-gray-100 text-deep-navy text-xs font-bold rounded-xl border border-border-gray transition-all"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await handleSaveConsultation({ requestLab: true, requestRadiology: false, prescribeMedicine: false, discharge: false });
                                setShowAnotherExamView('NONE');
                              }}
                              disabled={selectedLabTests.length === 0}
                              className="px-5 py-2.5 bg-purple-700 hover:bg-purple-800 disabled:bg-gray-300 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-2"
                            >
                              <TestTube className="w-4 h-4" />
                              <span>Dispatch Order to Laboratory Station</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : showAnotherExamView === 'RADIOLOGY' ? (
                      /* Sub-view: Order Another / Additional Radiology Examination */
                      <div className="bg-white p-5 rounded-2xl border border-border-gray space-y-6 shadow-sm">
                        <div className="flex items-center justify-between pb-3 border-b border-border-gray">
                          <div>
                            <h3 className="text-sm font-bold text-deep-navy flex items-center gap-2">
                              <Disc className="w-4 h-4 text-indigo-600" />
                              <span>Order Another / Additional Radiology & Imaging Scan</span>
                            </h3>
                            <p className="text-xs text-muted-navy">
                              Select imaging modality and anatomical region for patient {selectedVisit.patientName}.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowAnotherExamView('NONE')}
                            className="px-3.5 py-2 bg-soft-gray hover:bg-gray-200 text-deep-navy text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all shadow-sm"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back to Reports & Prescription</span>
                          </button>
                        </div>

                        {/* Step 1: Modality */}
                        <div className="space-y-3">
                          <label className="block text-xs font-bold text-deep-navy uppercase tracking-wider">
                            1. Select Imaging Modality:
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            {[
                              { id: 'X-Ray', label: 'X-Ray (Radiography)', icon: '🩻', defaultPart: 'Chest PA View', defaultPrice: 450 },
                              { id: 'Ultrasound', label: 'Ultrasound (Sonography)', icon: '📡', defaultPart: 'Abdominal & Pelvic US', defaultPrice: 600 },
                              { id: 'CT Scan', label: 'CT Scan (Tomography)', icon: '🧠', defaultPart: 'Brain CT (Non-contrast)', defaultPrice: 2500 },
                              { id: 'MRI', label: 'MRI (Magnetic Resonance)', icon: '🧲', defaultPart: 'Brain / Spine MRI', defaultPrice: 4500 },
                              { id: 'ECG', label: 'ECG (Electrocardiogram)', icon: '📈', defaultPart: '12-Lead Resting ECG', defaultPrice: 300 }
                            ].map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setRadModality(m.id as any);
                                  setRadBodyPart(m.defaultPart);
                                  setRadPrice(m.defaultPrice);
                                }}
                                className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-all ${
                                  radModality === m.id
                                    ? 'bg-deep-navy text-soft-aqua border-deep-navy shadow-sm'
                                    : 'bg-white text-deep-navy border-border-gray hover:bg-gray-50'
                                }`}
                              >
                                <span className="text-base">{m.icon}</span>
                                <span className="font-bold">{m.id}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Step 2: Quick Scan Presets */}
                        <div className="p-4 bg-soft-gray rounded-2xl border border-border-gray space-y-3">
                          <label className="block text-xs font-bold text-deep-navy uppercase tracking-wider">
                            2. Common Scan Presets for {radModality}:
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {[
                              // X-Ray
                              { modality: 'X-Ray', name: 'Chest PA View (Lungs & Heart)', price: 450 },
                              { modality: 'X-Ray', name: 'Plain Abdomen (Erect & Supine)', price: 480 },
                              { modality: 'X-Ray', name: 'Lumbar Spine (AP & Lateral)', price: 550 },
                              { modality: 'X-Ray', name: 'Pelvis & Hip AP View', price: 450 },
                              { modality: 'X-Ray', name: 'Knee Joint (AP & Lateral)', price: 420 },
                              { modality: 'X-Ray', name: 'Skull (AP & Lateral)', price: 500 },
                              // Ultrasound
                              { modality: 'Ultrasound', name: 'Abdominal & Pelvic Ultrasound', price: 600 },
                              { modality: 'Ultrasound', name: 'Obstetric / Fetal Ultrasound', price: 500 },
                              { modality: 'Ultrasound', name: 'Thyroid Ultrasound Scan', price: 550 },
                              { modality: 'Ultrasound', name: 'Renal & Urinary Bladder US', price: 520 },
                              // CT Scan
                              { modality: 'CT Scan', name: 'Brain CT (Non-Contrast)', price: 2500 },
                              { modality: 'CT Scan', name: 'High-Resolution Chest CT (HRCT)', price: 3200 },
                              { modality: 'CT Scan', name: 'Abdomen & Pelvis CT with Contrast', price: 3800 },
                              // MRI
                              { modality: 'MRI', name: 'Brain MRI (With & Without Contrast)', price: 4500 },
                              { modality: 'MRI', name: 'Lumbar Spine MRI', price: 4800 },
                              { modality: 'MRI', name: 'Knee Joint MRI', price: 4200 },
                              // ECG
                              { modality: 'ECG', name: '12-Lead Resting Electrocardiogram', price: 300 },
                              { modality: 'ECG', name: 'Cardiac Rhythm Strip Analysis', price: 250 }
                            ]
                              .filter(p => p.modality === radModality)
                              .map((preset) => (
                                <button
                                  key={preset.name}
                                  type="button"
                                  onClick={() => {
                                    setRadBodyPart(preset.name);
                                    setRadPrice(preset.price);
                                  }}
                                  className={`p-2.5 rounded-xl border text-left text-xs transition-all flex justify-between items-center ${
                                    radBodyPart === preset.name
                                      ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm font-bold'
                                      : 'bg-white text-deep-navy border-border-gray hover:bg-indigo-50'
                                  }`}
                                >
                                  <span className="truncate pr-2">{preset.name}</span>
                                  <span className="shrink-0 font-mono text-[11px] font-bold">{preset.price} ETB</span>
                                </button>
                              ))}
                          </div>
                        </div>

                        {/* Step 3: Body Part & Clinical Indication */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-deep-navy mb-1">Target Anatomical Region / View *</label>
                            <input
                              type="text"
                              value={radBodyPart}
                              onChange={(e) => setRadBodyPart(e.target.value)}
                              className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy outline-none font-bold"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-deep-navy mb-1">Clinical Indication & Suspected Pathology</label>
                            <input
                              type="text"
                              value={radIndication}
                              onChange={(e) => setRadIndication(e.target.value)}
                              placeholder="e.g. Evaluate consolidation, rule out fracture / effusion..."
                              className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy outline-none"
                            />
                          </div>
                        </div>

                        {/* Dispatch Bar */}
                        <div className="p-4 bg-indigo-50 rounded-xl border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <div className="text-xs font-bold text-deep-navy">
                              Modality: <span className="text-indigo-800">{radModality}</span> ({radBodyPart})
                            </div>
                            <div className="text-[11px] text-muted-navy mt-0.5">
                              Estimated Imaging Examination Fee:{' '}
                              <strong className="text-deep-navy font-bold text-xs">{radPrice} ETB</strong>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setShowAnotherExamView('NONE')}
                              className="px-4 py-2.5 bg-white hover:bg-gray-100 text-deep-navy text-xs font-bold rounded-xl border border-border-gray transition-all"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await handleSaveConsultation({ requestRadiology: true, requestLab: false, prescribeMedicine: false, discharge: false });
                                setShowAnotherExamView('NONE');
                              }}
                              className="px-5 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-2"
                            >
                              <Disc className="w-4 h-4" />
                              <span>Dispatch Order to Radiology Station</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Main View: Lab Findings + Radiology Reports + Follow-up Prescription */
                      <>
                        {/* Part A1: Laboratory Diagnostic Report (if present) */}
                        {visitLabOrders.filter(l => l.orderStatus === 'COMPLETED').length > 0 && (
                          <div className="bg-gradient-to-br from-purple-50/50 via-white to-white p-5 rounded-2xl border-2 border-purple-200 shadow-sm space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-purple-100 gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="bg-purple-700 text-white text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase">
                                    Official Laboratory Report
                                  </span>
                                  <span className="text-xs font-bold text-deep-navy">
                                    Patient: {selectedVisit.patientName} ({selectedVisit.patientId})
                                  </span>
                                </div>
                                <h3 className="text-base font-extrabold text-deep-navy mt-1">
                                  🔬 Diagnostic Pathology Findings
                                </h3>
                              </div>
                              <div className="text-right text-xs">
                                <span className="text-muted-navy block text-[11px]">Attending Lab Technologist</span>
                                <span className="font-bold text-deep-navy">
                                  {visitLabOrders.find(l => l.orderStatus === 'COMPLETED')?.labTechnicianName || 'Laboratory Station'}
                                </span>
                              </div>
                            </div>

                            {visitLabOrders
                              .filter(l => l.orderStatus === 'COMPLETED')
                              .map((ord) => (
                                <div key={ord.orderId} className="bg-white p-4 rounded-xl border border-purple-200 space-y-3 shadow-sm">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <div className="flex items-center gap-2">
                                      <span className="font-mono font-bold text-deep-navy">{ord.orderId}</span>
                                      <span className="bg-purple-100 text-purple-800 text-[10px] font-bold px-2 py-0.5 rounded">
                                        Specimen: {ord.sampleType || 'Blood'}
                                      </span>
                                      {ord.suspectedDisease && (
                                        <span className="bg-blue-100 text-blue-800 text-[10px] font-semibold px-2 py-0.5 rounded">
                                          Target: {ord.suspectedDisease}
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[11px] text-muted-navy">
                                      Completed: {ord.completedAt ? new Date(ord.completedAt).toLocaleString() : 'Just now'}
                                    </span>
                                  </div>

                                  {/* Tests Table */}
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs border-collapse">
                                      <thead>
                                        <tr className="bg-soft-gray text-muted-navy font-bold text-[11px] uppercase border-b border-border-gray">
                                          <th className="p-2.5">Test Name</th>
                                          <th className="p-2.5">Measured Clinical Finding</th>
                                          <th className="p-2.5">Reference Range</th>
                                          <th className="p-2.5">Diagnostic Status</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-border-gray">
                                        {ord.tests.map((t, idx) => {
                                          const isAbnormal = 
                                            t.resultValue?.toLowerCase().includes('positive') ||
                                            t.resultValue?.toLowerCase().includes('reactive') ||
                                            t.resultValue?.toLowerCase().includes('high') ||
                                            t.resultValue?.toLowerCase().includes('abnormal');
                                          return (
                                            <tr key={idx} className="hover:bg-soft-gray/50">
                                              <td className="p-2.5 font-bold text-deep-navy">{t.testName}</td>
                                              <td className="p-2.5 font-extrabold">
                                                <span
                                                  className={`px-2.5 py-1 rounded-lg inline-block ${
                                                    isAbnormal
                                                      ? 'bg-rose-100 text-rose-900 border border-rose-300 font-extrabold'
                                                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                                  }`}
                                                >
                                                  {t.resultValue || 'Normal'}
                                                </span>
                                              </td>
                                              <td className="p-2.5 text-muted-navy font-mono text-[11px]">
                                                {t.referenceRange || 'Negative / Normal range'}
                                              </td>
                                              <td className="p-2.5">
                                                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                  VERIFIED COMPLETED
                                                </span>
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  </div>

                                  {ord.comments && (
                                    <div className="p-3 bg-soft-gray rounded-xl text-xs">
                                      <span className="font-bold text-deep-navy block mb-0.5">Technologist Remarks:</span>
                                      <p className="text-muted-navy italic">"{ord.comments}"</p>
                                    </div>
                                  )}
                                </div>
                              ))}
                          </div>
                        )}

                        {/* Part A2: Radiology Diagnostic Imaging Report (if present) */}
                        {visitRadiologyOrders.filter(r => r.orderStatus === 'COMPLETED').length > 0 && (
                          <div className="bg-gradient-to-br from-indigo-50/50 via-white to-white p-5 rounded-2xl border-2 border-indigo-200 shadow-sm space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-indigo-100 gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="bg-indigo-700 text-white text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase">
                                    Official Radiology Report
                                  </span>
                                  <span className="text-xs font-bold text-deep-navy">
                                    Patient: {selectedVisit.patientName} ({selectedVisit.patientId})
                                  </span>
                                </div>
                                <h3 className="text-base font-extrabold text-deep-navy mt-1">
                                  🩻 Diagnostic Imaging Findings & Impression
                                </h3>
                              </div>
                              <div className="text-right text-xs">
                                <span className="text-muted-navy block text-[11px]">Reporting Radiologist</span>
                                <span className="font-bold text-deep-navy">
                                  {visitRadiologyOrders.find(r => r.orderStatus === 'COMPLETED')?.radiologistName || 'Dr. Marcus Radiology'}
                                </span>
                              </div>
                            </div>

                            {visitRadiologyOrders
                              .filter(r => r.orderStatus === 'COMPLETED')
                              .map((rad) => (
                                <div key={rad.orderId} className="bg-white p-5 rounded-xl border border-indigo-200 space-y-4 shadow-sm">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs pb-2 border-b border-border-gray">
                                    <div className="flex items-center gap-2">
                                      <span className="font-mono font-bold text-deep-navy bg-soft-gray px-2 py-0.5 rounded border">
                                        {rad.orderId}
                                      </span>
                                      <span className="bg-indigo-100 text-indigo-800 text-xs font-bold px-2.5 py-0.5 rounded-full">
                                        {rad.modality} — {rad.bodyPart}
                                      </span>
                                      <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                        REPORT PUBLISHED
                                      </span>
                                    </div>
                                    <span className="text-xs text-muted-navy">
                                      Completed: {rad.completedAt ? new Date(rad.completedAt).toLocaleString() : 'Just now'}
                                    </span>
                                  </div>

                                  {/* Scan Preview & Findings Grid */}
                                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    {/* Scan Frame */}
                                    <div className="bg-slate-950 rounded-xl p-2 flex flex-col items-center justify-center border border-slate-800 text-white relative">
                                      <img
                                        src={rad.imageUrl || 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=800&q=80'}
                                        alt="Radiology Scan Frame"
                                        className="max-h-44 object-contain rounded filter contrast-125"
                                      />
                                      <div className="mt-1 text-[10px] font-mono text-soft-aqua flex items-center gap-1">
                                        <ZoomIn className="w-3 h-3" />
                                        <span>DICOM 1.0 FRAME PREVIEW</span>
                                      </div>
                                    </div>

                                    {/* Findings and Impression */}
                                    <div className="md:col-span-2 space-y-3 text-xs">
                                      <div className="p-3 bg-soft-gray rounded-xl">
                                        <span className="font-bold text-deep-navy uppercase text-[10px] block mb-1">
                                          Detailed Anatomical Observations & Findings:
                                        </span>
                                        <p className="text-deep-navy font-medium leading-relaxed">
                                          {rad.findings || 'Lungs show clear lung fields without focal consolidation, pneumothorax, or pleural effusion. Heart size and mediastinal contours normal.'}
                                        </p>
                                      </div>

                                      <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl">
                                        <span className="font-bold text-indigo-900 uppercase text-[10px] block mb-1">
                                          Diagnostic Impression:
                                        </span>
                                        <p className="text-indigo-950 font-bold leading-relaxed">
                                          {rad.impression || 'Normal chest PA view. No acute cardiopulmonary disease.'}
                                        </p>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}

                        {/* Part B: Prescription Builder & Follow-up Actions */}
                        <div className="bg-white p-5 rounded-2xl border border-border-gray space-y-4 shadow-sm">
                          <div className="flex justify-between items-center pb-2 border-b border-border-gray">
                            <div>
                              <h4 className="text-sm font-bold text-deep-navy flex items-center gap-1.5">
                                <Pill className="w-4 h-4 text-soft-aqua" />
                                <span>Prescription for Treatment & Pharmacy Dispensing</span>
                              </h4>
                              <p className="text-xs text-muted-navy">
                                Specify drug dosage, frequency, and instructions based on the laboratory and imaging report findings.
                              </p>
                            </div>
                            <span className="text-xs font-bold text-purple-800 bg-purple-50 px-3 py-1 rounded-lg border border-purple-200">
                              {rxItems.length} Medications Added
                            </span>
                          </div>

                          {/* Prescribed list */}
                          <div className="space-y-2 max-h-52 overflow-y-auto">
                            {rxItems.length === 0 ? (
                              <div className="p-4 text-center text-xs text-muted-navy bg-soft-gray rounded-xl">
                                No medications added yet. Add drugs below or select from presets.
                              </div>
                            ) : (
                              rxItems.map((item, idx) => (
                                <div key={idx} className="p-3 bg-soft-gray border border-border-gray rounded-xl flex items-center justify-between text-xs">
                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-2">
                                      <span className="font-bold text-deep-navy text-sm">{item.medicineName}</span>
                                      <span className="bg-white text-deep-navy text-[10px] font-bold px-2 py-0.5 rounded border">
                                        Qty: {item.quantity}
                                      </span>
                                    </div>
                                    <p className="text-muted-navy">
                                      {item.dose} • {item.frequency} for {item.durationDays} days @ {item.unitPrice} ETB/unit
                                    </p>
                                    <p className="text-[11px] text-deep-navy italic font-medium">Instructions: {item.instructions}</p>
                                  </div>

                                  <div className="flex items-center gap-3">
                                    <span className="font-bold text-deep-navy text-xs">
                                      {item.quantity * item.unitPrice} ETB
                                    </span>
                                    <button
                                      onClick={() => removeRxItem(idx)}
                                      className="text-red-600 hover:text-red-800 p-1 hover:bg-red-50 rounded-lg transition-colors"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>

                          {/* Quick Add Medicine */}
                          <div className="p-4 bg-soft-gray rounded-xl space-y-3">
                            <p className="text-xs font-bold text-deep-navy">+ Add Medication Item</p>
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                              <input
                                type="text"
                                placeholder="Drug Name (e.g. Coartem 20/120mg)"
                                value={newRx.medicineName}
                                onChange={(e) => setNewRx({ ...newRx, medicineName: e.target.value })}
                                className="p-2.5 bg-white border border-border-gray rounded-xl outline-none"
                              />
                              <input
                                type="text"
                                placeholder="Dose (e.g. 4 tablets)"
                                value={newRx.dose}
                                onChange={(e) => setNewRx({ ...newRx, dose: e.target.value })}
                                className="p-2.5 bg-white border border-border-gray rounded-xl outline-none"
                              />
                              <input
                                type="text"
                                placeholder="Frequency (Twice daily)"
                                value={newRx.frequency}
                                onChange={(e) => setNewRx({ ...newRx, frequency: e.target.value })}
                                className="p-2.5 bg-white border border-border-gray rounded-xl outline-none"
                              />
                              <div className="flex gap-2">
                                <input
                                  type="number"
                                  placeholder="Qty"
                                  value={newRx.quantity}
                                  onChange={(e) => setNewRx({ ...newRx, quantity: Number(e.target.value) })}
                                  className="w-16 p-2.5 bg-white border border-border-gray rounded-xl outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={addRxItem}
                                  className="flex-1 bg-deep-navy hover:bg-deep-navy/90 text-white text-xs font-bold px-3 py-2.5 rounded-xl shadow transition-all flex items-center justify-center gap-1"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add</span>
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Total and Action Buttons Bar */}
                          <div className="p-4 bg-purple-50 rounded-xl border border-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                              <span className="text-[10px] uppercase font-bold text-purple-900 block">Total Prescription Medication Cost:</span>
                              <span className="text-xl font-extrabold text-deep-navy">
                                {rxItems.reduce((a, b) => a + (b.quantity * b.unitPrice), 0)} ETB
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setShowAnotherExamView('LAB')}
                                className="px-4 py-2.5 bg-white hover:bg-purple-100 text-purple-900 border border-purple-300 text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-1.5"
                              >
                                <TestTube className="w-4 h-4 text-purple-700" />
                                <span>🧪 Order Another Lab Exam</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setShowAnotherExamView('RADIOLOGY')}
                                className="px-4 py-2.5 bg-white hover:bg-indigo-100 text-indigo-900 border border-indigo-300 text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-1.5"
                              >
                                <Disc className="w-4 h-4 text-indigo-700" />
                                <span>🩻 Order Another Radiology Exam</span>
                              </button>

                              <button
                                type="button"
                                onClick={handleSendPrescriptionDirect}
                                disabled={rxItems.length === 0}
                                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-gray-300 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-2"
                              >
                                <Send className="w-4 h-4" />
                                <span>💊 Send Prescription to Pharmacy & Bill Patient</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  /* ========================================================================= */
                  /* 2. INITIAL CONSULTATION MODE: SHOW STANDARD WORKSPACE TABS                */
                  /* ========================================================================= */
                  <div className="space-y-6">
                    {/* Workspace Tabs Navigation */}
                    <div className="flex gap-1 border-b border-border-gray overflow-x-auto pb-1">
                      {[
                        { id: 'consultation', label: 'Consultation & Diagnosis', icon: Stethoscope },
                        { id: 'history', label: 'Medical History', icon: FileText },
                        { id: 'lab', label: 'Order Laboratory', icon: TestTube },
                        { id: 'radiology', label: 'Order Radiology', icon: Disc },
                        { id: 'prescription', label: 'Write Prescription', icon: Pill },
                      ].map((tab: any) => (
                        <button
                          key={tab.id}
                          onClick={() => setActiveTab(tab.id as any)}
                          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-t-xl transition-all ${
                            activeTab === tab.id
                              ? 'bg-deep-navy text-white shadow-sm'
                              : 'bg-soft-gray text-muted-navy hover:text-deep-navy'
                          }`}
                        >
                          <tab.icon className="w-3.5 h-3.5" />
                          <span>{tab.label}</span>
                        </button>
                      ))}
                    </div>

                {/* TAB 1: CONSULTATION & DIAGNOSIS */}
                {activeTab === 'consultation' && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-deep-navy mb-1">Chief Complaint *</label>
                      <input
                        type="text"
                        value={consultForm.chiefComplaint}
                        onChange={(e) => setConsultForm({ ...consultForm, chiefComplaint: e.target.value })}
                        className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-deep-navy mb-1">History of Present Illness (HPI)</label>
                      <textarea
                        rows={3}
                        value={consultForm.historyOfPresentIllness}
                        onChange={(e) => setConsultForm({ ...consultForm, historyOfPresentIllness: e.target.value })}
                        className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-deep-navy mb-1">Physical Examination Findings</label>
                      <textarea
                        rows={3}
                        value={consultForm.physicalExam}
                        onChange={(e) => setConsultForm({ ...consultForm, physicalExam: e.target.value })}
                        className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-deep-navy mb-1">Primary Diagnosis *</label>
                        <input
                          type="text"
                          required
                          value={consultForm.primaryDiagnosis}
                          onChange={(e) => setConsultForm({ ...consultForm, primaryDiagnosis: e.target.value })}
                          className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy font-bold outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-deep-navy mb-1">Secondary Diagnoses</label>
                        <input
                          type="text"
                          value={consultForm.secondaryDiagnoses.join(', ')}
                          onChange={(e) => setConsultForm({ ...consultForm, secondaryDiagnoses: e.target.value.split(',').map(s => s.trim()) })}
                          className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy outline-none"
                        />
                      </div>
                    </div>

                    {/* Decision Action Buttons */}
                    <div className="p-4 bg-soft-gray rounded-xl border border-border-gray space-y-3">
                      <p className="text-xs font-bold text-deep-navy uppercase">Save Consultation & Execute Plan:</p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => handleSaveConsultation({ requestLab: true, requestRadiology: false, prescribeMedicine: false, discharge: false })}
                          className="px-4 py-2 bg-purple-600 text-white text-xs font-bold rounded-xl shadow-sm hover:bg-purple-700 transition-colors"
                        >
                          Dispatch Laboratory Order
                        </button>
                        <button
                          onClick={() => handleSaveConsultation({ requestLab: false, requestRadiology: true, prescribeMedicine: false, discharge: false })}
                          className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-xl shadow-sm hover:bg-indigo-700 transition-colors"
                        >
                          Dispatch Radiology Order
                        </button>
                        <button
                          onClick={() => handleSaveConsultation({ requestLab: false, requestRadiology: false, prescribeMedicine: true, discharge: false })}
                          className="px-4 py-2 bg-teal-600 text-white text-xs font-bold rounded-xl shadow-sm hover:bg-teal-700 transition-colors"
                        >
                          Send Prescription to Pharmacy
                        </button>
                        <button
                          onClick={() => handleSaveConsultation({ requestLab: false, requestRadiology: false, prescribeMedicine: false, discharge: true })}
                          className="px-4 py-2 bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm hover:bg-emerald-800 transition-colors"
                        >
                          Complete & Discharge Patient
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: MEDICAL HISTORY */}
                {activeTab === 'history' && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold text-deep-navy uppercase tracking-wider">Previous Patient Visits & Diagnoses</h3>
                    {patientDetails.visits.map((v) => (
                      <div key={v.visitId} className="p-3.5 rounded-xl border border-border-gray bg-soft-gray space-y-1">
                        <div className="flex justify-between items-center text-xs">
                          <span className="font-bold text-deep-navy">{v.visitId} ({v.department})</span>
                          <span className="text-muted-navy">{new Date(v.registrationDate).toLocaleDateString()}</span>
                        </div>
                        <p className="text-xs text-deep-navy font-semibold">Reason: {v.reasonForVisit}</p>
                        <p className="text-[11px] text-muted-navy">Doctor: {v.attendingDoctorName || 'N/A'}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* TAB 3: LABORATORY ORDER BUILDER */}
                {activeTab === 'lab' && (
                  <div className="space-y-6">
                    {/* Header Banner */}
                    <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-deep-navy flex items-center gap-2">
                          <TestTube className="w-4 h-4 text-purple-700" />
                          <span>Clinical Pathology & Diagnostic Laboratory Request</span>
                        </h3>
                        <p className="text-xs text-muted-navy mt-0.5">
                          Select specimen sample, choose from clinical pathology presets or custom tests, specify urgency, and dispatch to Laboratory. An unpaid invoice will be automatically generated at Reception Desk.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-bold text-purple-900 bg-purple-100 px-3 py-1.5 rounded-xl border border-purple-200">
                          {selectedLabTests.length} Tests Selected
                        </span>
                      </div>
                    </div>

                    {/* Step 1: Specimen Type Selection */}
                    <div className="space-y-3">
                      <label className="block text-xs font-bold text-deep-navy uppercase tracking-wider">
                        1. Select Sample Specimen:
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                        {[
                          { id: 'Blood', label: 'Blood (Whole/Serum)', icon: '🩸' },
                          { id: 'Urine', label: 'Urine (Midstream)', icon: '🧪' },
                          { id: 'Stool', label: 'Stool / Feces', icon: '🔬' },
                          { id: 'Throat Swab', label: 'Throat / Nasal Swab', icon: '🧫' },
                          { id: 'Sputum', label: 'Sputum (Respiratory)', icon: '🫁' },
                          { id: 'Fluid / CSF', label: 'Body Fluid / CSF', icon: '💧' }
                        ].map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setLabSampleType(s.id)}
                            className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-all ${
                              labSampleType === s.id
                                ? 'bg-deep-navy text-soft-aqua border-deep-navy shadow-sm'
                                : 'bg-white text-deep-navy border-border-gray hover:bg-gray-50'
                            }`}
                          >
                            <span className="text-base">{s.icon}</span>
                            <span className="font-bold">{s.id}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Step 2: Clinical Target Presets */}
                    <div className="p-4 bg-soft-gray rounded-2xl border border-border-gray space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-deep-navy uppercase tracking-wider">
                          2. Quick Clinical Disease & Pathology Presets:
                        </label>
                        <span className="text-[11px] text-muted-navy">Clicking auto-selects specimen and recommended tests</span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {[
                          {
                            disease: 'Malaria & Acute Febrile Illness',
                            sample: 'Blood',
                            icon: '🦟',
                            tests: [
                              { testName: 'Blood Film for Malaria (Microscopy)', price: 150 },
                              { testName: 'Rapid Malaria Antigen (RDT)', price: 120 },
                              { testName: 'Complete Blood Count (CBC)', price: 250 }
                            ]
                          },
                          {
                            disease: 'Typhoid / Enteric Fever',
                            sample: 'Blood',
                            icon: '🌡️',
                            tests: [
                              { testName: 'Widal Agglutination Test (Typhoid)', price: 180 },
                              { testName: 'Complete Blood Count (CBC)', price: 250 }
                            ]
                          },
                          {
                            disease: 'Urinary Tract Infection (UTI)',
                            sample: 'Urine',
                            icon: '🚽',
                            tests: [
                              { testName: 'Routine Urinalysis (Microscopy & Dipstick)', price: 150 },
                              { testName: 'Urine Culture & Sensitivity', price: 400 }
                            ]
                          },
                          {
                            disease: 'Gastrointestinal & Parasitic',
                            sample: 'Stool',
                            icon: '🪱',
                            tests: [
                              { testName: 'Routine Stool Examination (Ova & Parasites)', price: 140 },
                              { testName: 'H. Pylori Stool Antigen Test', price: 350 }
                            ]
                          },
                          {
                            disease: 'Diabetes & Glycemic Check',
                            sample: 'Blood',
                            icon: '🩸',
                            tests: [
                              { testName: 'Fasting Blood Glucose (FBG)', price: 100 },
                              { testName: 'HbA1c (Glycated Hemoglobin)', price: 350 }
                            ]
                          },
                          {
                            disease: 'Hepatic / Liver Dysfunction',
                            sample: 'Blood',
                            icon: '🧪',
                            tests: [
                              { testName: 'Liver Function Test (LFT)', price: 350 },
                              { testName: 'Hepatitis B Surface Antigen (HBsAg)', price: 150 }
                            ]
                          },
                          {
                            disease: 'Renal / Kidney Impairment',
                            sample: 'Blood',
                            icon: '🫘',
                            tests: [
                              { testName: 'Renal Function Test (RFT - Creatinine/Urea)', price: 320 },
                              { testName: 'Serum Electrolytes (Na, K, Cl)', price: 280 }
                            ]
                          },
                          {
                            disease: 'Lipid & Cardiovascular Risk',
                            sample: 'Blood',
                            icon: '🫀',
                            tests: [
                              { testName: 'Lipid Panel (Cholesterol/Triglycerides)', price: 300 },
                              { testName: 'Fasting Blood Glucose (FBG)', price: 100 }
                            ]
                          },
                          {
                            disease: 'Tuberculosis & Respiratory',
                            sample: 'Sputum',
                            icon: '🫁',
                            tests: [
                              { testName: 'Sputum AFB for Tuberculosis', price: 200 },
                              { testName: 'Complete Blood Count (CBC)', price: 250 }
                            ]
                          },
                          {
                            disease: 'Antenatal / Prenatal Screen',
                            sample: 'Blood',
                            icon: '🤰',
                            tests: [
                              { testName: 'Urine Pregnancy Test (hCG)', price: 100 },
                              { testName: 'Blood Group & Rh Factor', price: 120 },
                              { testName: 'HIV 1/2 Antibody Rapid Screen', price: 100 },
                              { testName: 'VDRL / Syphilis Rapid Test', price: 120 }
                            ]
                          }
                        ].map((d) => (
                          <button
                            key={d.disease}
                            type="button"
                            onClick={() => {
                              setLabSuspectedDisease(d.disease);
                              setLabSampleType(d.sample);
                              setSelectedLabTests(d.tests);
                            }}
                            className={`p-2.5 rounded-xl border text-left text-xs transition-all flex flex-col justify-between ${
                              labSuspectedDisease === d.disease
                                ? 'bg-purple-700 text-white border-purple-800 shadow-sm font-bold'
                                : 'bg-white text-deep-navy border-border-gray hover:bg-purple-50'
                            }`}
                          >
                            <span className="text-sm mb-1">{d.icon}</span>
                            <span className="font-semibold leading-tight line-clamp-2">{d.disease}</span>
                            <span className={`text-[10px] mt-1.5 font-mono ${labSuspectedDisease === d.disease ? 'text-purple-200' : 'text-muted-navy'}`}>
                              {d.tests.length} tests ({d.tests.reduce((a, b) => a + b.price, 0)} ETB)
                            </span>
                          </button>
                        ))}
                      </div>

                      <div className="pt-2">
                        <label className="block text-[11px] font-bold text-deep-navy mb-1">Diagnostic Target / Suspected Condition:</label>
                        <input
                          type="text"
                          placeholder="Enter custom suspected pathology or clinical indication..."
                          value={labSuspectedDisease}
                          onChange={(e) => setLabSuspectedDisease(e.target.value)}
                          className="w-full p-2.5 bg-white border border-border-gray rounded-xl text-xs font-semibold text-deep-navy outline-none"
                        />
                      </div>
                    </div>

                    {/* Step 3: Test Selection Catalog */}
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <label className="block text-xs font-bold text-deep-navy uppercase tracking-wider">
                            3. Select Specific Tests to Examine ({selectedLabTests.length} selected):
                          </label>
                          <span className="text-[11px] text-muted-navy">Click any test item to toggle selection</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            placeholder="Search tests (e.g. CBC, Widal, LFT, Sugar)..."
                            value={labSearchFilter}
                            onChange={(e) => setLabSearchFilter(e.target.value)}
                            className="px-3.5 py-2 bg-soft-gray border border-border-gray rounded-xl text-xs outline-none w-72 text-deep-navy font-medium"
                          />
                          {selectedLabTests.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedLabTests([])}
                              className="px-3 py-2 bg-soft-gray hover:bg-red-50 hover:text-red-700 text-muted-navy text-xs font-bold rounded-xl transition-all border border-border-gray"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Selected Tests Tag Chips */}
                      {selectedLabTests.length > 0 && (
                        <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl space-y-1.5">
                          <span className="text-[10px] font-bold text-purple-900 uppercase block">Selected Tests Breakdown:</span>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedLabTests.map((t, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1.5 bg-white text-purple-950 border border-purple-300 text-xs font-bold px-2.5 py-1 rounded-lg shadow-sm"
                              >
                                <span>{t.testName}</span>
                                <span className="font-mono text-purple-700 text-[11px]">({t.price} ETB)</span>
                                <button
                                  type="button"
                                  onClick={() => setSelectedLabTests(selectedLabTests.filter((_, i) => i !== idx))}
                                  className="text-red-500 hover:text-red-700 ml-1"
                                >
                                  ✕
                                </button>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Test Grid Catalog */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-72 overflow-y-auto p-1 border border-border-gray/70 rounded-2xl bg-slate-50/50">
                        {[
                          // Hematology & Coagulation
                          { testName: 'Complete Blood Count (CBC) with Diff', price: 250, sample: 'Blood', category: 'Hematology' },
                          { testName: 'Blood Film for Malaria (Microscopy)', price: 150, sample: 'Blood', category: 'Parasitology' },
                          { testName: 'Rapid Malaria Antigen (RDT)', price: 120, sample: 'Blood', category: 'Parasitology' },
                          { testName: 'Widal Agglutination Test (Typhoid)', price: 180, sample: 'Blood', category: 'Serology' },
                          { testName: 'Blood Group & Rh Factor', price: 120, sample: 'Blood', category: 'Hematology' },
                          { testName: 'ESR (Erythrocyte Sedimentation Rate)', price: 100, sample: 'Blood', category: 'Hematology' },
                          { testName: 'Peripheral Blood Film (PBF)', price: 160, sample: 'Blood', category: 'Hematology' },
                          { testName: 'Prothrombin Time / INR (PT/INR)', price: 280, sample: 'Blood', category: 'Hematology' },

                          // Clinical Chemistry & Metabolism
                          { testName: 'Fasting Blood Glucose (FBG)', price: 100, sample: 'Blood', category: 'Chemistry' },
                          { testName: 'Random Blood Sugar (RBS)', price: 90, sample: 'Blood', category: 'Chemistry' },
                          { testName: 'HbA1c (Glycated Hemoglobin)', price: 350, sample: 'Blood', category: 'Chemistry' },
                          { testName: 'Lipid Panel (Cholesterol/Triglycerides)', price: 300, sample: 'Blood', category: 'Chemistry' },
                          { testName: 'Liver Function Test (LFT)', price: 350, sample: 'Blood', category: 'Chemistry' },
                          { testName: 'Renal Function Test (RFT - Creatinine/Urea)', price: 320, sample: 'Blood', category: 'Chemistry' },
                          { testName: 'Serum Electrolytes (Na, K, Cl)', price: 280, sample: 'Blood', category: 'Chemistry' },
                          { testName: 'Serum Uric Acid', price: 140, sample: 'Blood', category: 'Chemistry' },
                          { testName: 'Serum Calcium (Total / Ionized)', price: 180, sample: 'Blood', category: 'Chemistry' },

                          // Urinalysis & Stool
                          { testName: 'Routine Urinalysis (Microscopy & Dipstick)', price: 150, sample: 'Urine', category: 'Urinalysis' },
                          { testName: 'Urine Culture & Sensitivity', price: 400, sample: 'Urine', category: 'Microbiology' },
                          { testName: 'Urine Pregnancy Test (hCG)', price: 100, sample: 'Urine', category: 'Reproductive' },
                          { testName: 'Routine Stool Examination (Ova & Parasites)', price: 140, sample: 'Stool', category: 'Parasitology' },
                          { testName: 'H. Pylori Stool Antigen Test', price: 350, sample: 'Stool', category: 'Gastrointestinal' },
                          { testName: 'Stool Occult Blood Test (FOBT)', price: 180, sample: 'Stool', category: 'Gastrointestinal' },

                          // Serology, Virology & Immunology
                          { testName: 'Hepatitis B Surface Antigen (HBsAg)', price: 150, sample: 'Blood', category: 'Serology' },
                          { testName: 'Hepatitis C Antibody (Anti-HCV)', price: 180, sample: 'Blood', category: 'Serology' },
                          { testName: 'HIV 1/2 Antibody Rapid Screen', price: 100, sample: 'Blood', category: 'Serology' },
                          { testName: 'VDRL / Syphilis Rapid Test (RPR)', price: 120, sample: 'Blood', category: 'Serology' },
                          { testName: 'C-Reactive Protein (CRP Quantitative)', price: 220, sample: 'Blood', category: 'Immunology' },
                          { testName: 'Rheumatoid Factor (RF)', price: 200, sample: 'Blood', category: 'Immunology' },

                          // Respiratory & Swabs
                          { testName: 'Rapid Strep A Swab Test', price: 220, sample: 'Throat Swab', category: 'Microbiology' },
                          { testName: 'Throat Swab Culture & Sensitivity', price: 380, sample: 'Throat Swab', category: 'Microbiology' },
                          { testName: 'Sputum AFB for Tuberculosis', price: 200, sample: 'Sputum', category: 'Microbiology' },
                          { testName: 'Gram Stain Examination', price: 150, sample: 'Fluid / CSF', category: 'Microbiology' }
                        ]
                          .filter(t => !labSearchFilter || t.testName.toLowerCase().includes(labSearchFilter.toLowerCase()) || t.category.toLowerCase().includes(labSearchFilter.toLowerCase()))
                          .map((test) => {
                            const isAdded = selectedLabTests.some(t => t.testName === test.testName);
                            return (
                              <div
                                key={test.testName}
                                onClick={() => {
                                  if (isAdded) {
                                    setSelectedLabTests(selectedLabTests.filter(t => t.testName !== test.testName));
                                  } else {
                                    setSelectedLabTests([...selectedLabTests, { testName: test.testName, price: test.price }]);
                                  }
                                }}
                                className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                                  isAdded
                                    ? 'bg-purple-100/70 border-purple-400 shadow-sm'
                                    : 'bg-white border-border-gray hover:bg-purple-50/50'
                                }`}
                              >
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={isAdded}
                                      onChange={() => {}}
                                      className="rounded text-purple-700 accent-purple-700"
                                    />
                                    <p className="text-xs font-bold text-deep-navy">{test.testName}</p>
                                  </div>
                                  <div className="flex items-center gap-2 ml-5 text-[11px] text-muted-navy">
                                    <span className="bg-slate-100 px-1.5 py-0.2 rounded font-medium">{test.sample}</span>
                                    <span>•</span>
                                    <span>{test.category}</span>
                                  </div>
                                </div>
                                <span className="text-xs font-extrabold text-deep-navy shrink-0">{test.price} ETB</span>
                              </div>
                            );
                          })}
                      </div>
                    </div>

                    {/* Step 4: Urgency & Clinical Instructions */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-deep-navy mb-1">Laboratory Urgency / Priority *</label>
                        <select
                          value={labPriority}
                          onChange={(e) => setLabPriority(e.target.value as any)}
                          className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl text-xs font-bold text-deep-navy outline-none"
                        >
                          <option value="Normal">🟢 Routine (Standard Turnaround)</option>
                          <option value="Urgent">🟡 Urgent (Priority Processing)</option>
                          <option value="STAT">🔴 STAT / Emergency (Immediate Run)</option>
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-xs font-bold text-deep-navy mb-1">Clinical Instructions & Notes for Lab Technologist</label>
                        <input
                          type="text"
                          placeholder="e.g. Check intra-erythrocytic ring trophozoites, fasting 8 hours confirmed, urgent fever workup..."
                          value={labCustomNotes}
                          onChange={(e) => setLabCustomNotes(e.target.value)}
                          className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy outline-none"
                        />
                      </div>
                    </div>

                    {/* Step 5: Summary and Dispatch Bar */}
                    <div className="p-4 bg-purple-50 rounded-2xl border border-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                      <div>
                        <div className="text-xs font-bold text-deep-navy">
                          Specimen: <span className="text-purple-800 font-extrabold">{labSampleType}</span> • Target: <span className="text-purple-800 font-extrabold">{labSuspectedDisease || 'General Diagnostics'}</span>
                        </div>
                        <div className="text-xs text-muted-navy mt-1">
                          {selectedLabTests.length} tests selected • Total Examination Fee:{' '}
                          <strong className="text-deep-navy font-extrabold text-sm">
                            {selectedLabTests.reduce((a, b) => a + b.price, 0)} ETB
                          </strong>{' '}
                          (Bill will be sent to Reception Desk for payment)
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSaveConsultation({ requestLab: true, requestRadiology: false, prescribeMedicine: false, discharge: false })}
                        disabled={selectedLabTests.length === 0}
                        className="px-6 py-3 bg-purple-700 hover:bg-purple-800 disabled:bg-gray-300 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
                      >
                        <TestTube className="w-4 h-4" />
                        <span>🧪 Dispatch Order to Laboratory & Route Patient to Cashier</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 4: RADIOLOGY ORDER BUILDER */}
                {activeTab === 'radiology' && (
                  <div className="space-y-6">
                    {/* Header */}
                    <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-2xl">
                      <h3 className="text-sm font-bold text-deep-navy flex items-center gap-2">
                        <Disc className="w-4 h-4 text-indigo-700" />
                        <span>Clinical Radiology & Diagnostic Imaging Request</span>
                      </h3>
                      <p className="text-xs text-muted-navy mt-0.5">
                        Select imaging modality, choose from clinical presets or custom anatomies, and dispatch the scan order. An unpaid invoice will be automatically generated at Reception Desk.
                      </p>
                    </div>

                    {/* Step 1: Modality Selection */}
                    <div className="space-y-3">
                      <label className="block text-xs font-bold text-deep-navy uppercase tracking-wider">
                        1. Select Imaging Modality:
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {[
                          { id: 'X-Ray', label: 'X-Ray (Radiography)', icon: '🩻', defaultPart: 'Chest PA View (Lungs & Heart)', defaultPrice: 450 },
                          { id: 'Ultrasound', label: 'Ultrasound (Sonography)', icon: '📡', defaultPart: 'Abdominal & Pelvic Ultrasound', defaultPrice: 600 },
                          { id: 'CT Scan', label: 'CT Scan (Tomography)', icon: '🧠', defaultPart: 'Brain CT (Non-Contrast)', defaultPrice: 2500 },
                          { id: 'MRI', label: 'MRI (Magnetic Resonance)', icon: '🧲', defaultPart: 'Brain MRI (With & Without Contrast)', defaultPrice: 4500 },
                          { id: 'ECG', label: 'ECG (Electrocardiogram)', icon: '📈', defaultPart: '12-Lead Resting Electrocardiogram', defaultPrice: 300 }
                        ].map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setRadModality(m.id as any);
                              setRadBodyPart(m.defaultPart);
                              setRadPrice(m.defaultPrice);
                            }}
                            className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-all ${
                              radModality === m.id
                                ? 'bg-deep-navy text-soft-aqua border-deep-navy shadow-sm'
                                : 'bg-white text-deep-navy border-border-gray hover:bg-gray-50'
                            }`}
                          >
                            <span className="text-base">{m.icon}</span>
                            <span className="font-bold">{m.id}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Step 2: Presets */}
                    <div className="p-4 bg-soft-gray rounded-2xl border border-border-gray space-y-3">
                      <label className="block text-xs font-bold text-deep-navy uppercase tracking-wider">
                        2. Common Scan Presets for {radModality}:
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {[
                          // X-Ray
                          { modality: 'X-Ray', name: 'Chest PA View (Lungs & Heart)', price: 450 },
                          { modality: 'X-Ray', name: 'Plain Abdomen (Erect & Supine)', price: 480 },
                          { modality: 'X-Ray', name: 'Lumbar Spine (AP & Lateral)', price: 550 },
                          { modality: 'X-Ray', name: 'Pelvis & Hip AP View', price: 450 },
                          { modality: 'X-Ray', name: 'Knee Joint (AP & Lateral)', price: 420 },
                          { modality: 'X-Ray', name: 'Skull (AP & Lateral)', price: 500 },
                          // Ultrasound
                          { modality: 'Ultrasound', name: 'Abdominal & Pelvic Ultrasound', price: 600 },
                          { modality: 'Ultrasound', name: 'Obstetric / Fetal Ultrasound', price: 500 },
                          { modality: 'Ultrasound', name: 'Thyroid Ultrasound Scan', price: 550 },
                          { modality: 'Ultrasound', name: 'Renal & Urinary Bladder US', price: 520 },
                          // CT Scan
                          { modality: 'CT Scan', name: 'Brain CT (Non-Contrast)', price: 2500 },
                          { modality: 'CT Scan', name: 'High-Resolution Chest CT (HRCT)', price: 3200 },
                          { modality: 'CT Scan', name: 'Abdomen & Pelvis CT with Contrast', price: 3800 },
                          // MRI
                          { modality: 'MRI', name: 'Brain MRI (With & Without Contrast)', price: 4500 },
                          { modality: 'MRI', name: 'Lumbar Spine MRI', price: 4800 },
                          { modality: 'MRI', name: 'Knee Joint MRI', price: 4200 },
                          // ECG
                          { modality: 'ECG', name: '12-Lead Resting Electrocardiogram', price: 300 },
                          { modality: 'ECG', name: 'Cardiac Rhythm Strip Analysis', price: 250 }
                        ]
                          .filter(p => p.modality === radModality)
                          .map((preset) => (
                            <button
                              key={preset.name}
                              type="button"
                              onClick={() => {
                                setRadBodyPart(preset.name);
                                setRadPrice(preset.price);
                              }}
                              className={`p-2.5 rounded-xl border text-left text-xs transition-all flex justify-between items-center ${
                                radBodyPart === preset.name
                                  ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm font-bold'
                                  : 'bg-white text-deep-navy border-border-gray hover:bg-indigo-50'
                              }`}
                            >
                              <span className="truncate pr-2">{preset.name}</span>
                              <span className="shrink-0 font-mono text-[11px] font-bold">{preset.price} ETB</span>
                            </button>
                          ))}
                      </div>
                    </div>

                    {/* Step 3: Anatomical Region & Clinical Indication */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-deep-navy mb-1">Target Anatomical Region / View *</label>
                        <input
                          type="text"
                          value={radBodyPart}
                          onChange={(e) => setRadBodyPart(e.target.value)}
                          className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy outline-none font-bold"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-deep-navy mb-1">Clinical Indication & Instructions for Radiologist</label>
                        <input
                          type="text"
                          value={radIndication}
                          onChange={(e) => setRadIndication(e.target.value)}
                          placeholder="e.g. Evaluate consolidation, rule out fracture / effusion..."
                          className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl text-xs text-deep-navy outline-none"
                        />
                      </div>
                    </div>

                    {/* Step 4: Dispatch Summary Bar */}
                    <div className="p-4 bg-indigo-50 rounded-2xl border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-deep-navy">
                          Modality: <span className="text-indigo-800">{radModality}</span> ({radBodyPart})
                        </div>
                        <div className="text-[11px] text-muted-navy mt-0.5">
                          Estimated Imaging Examination Fee:{' '}
                          <strong className="text-deep-navy font-bold text-xs">{radPrice} ETB</strong> (Bill will be sent to Reception)
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSaveConsultation({ requestRadiology: true, requestLab: false, prescribeMedicine: false, discharge: false })}
                        className="px-5 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
                      >
                        <Disc className="w-4 h-4" />
                        <span>🩻 Dispatch Radiology Order & Route Patient to Cashier</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 5: PRESCRIPTION BUILDER & PHARMACY DISPATCH */}
                {activeTab === 'prescription' && (
                  <div className="space-y-6">
                    {/* Top Mode Selector & Presets Banner */}
                    <div className="bg-emerald-950 text-white p-5 rounded-3xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="inline-flex items-center gap-1.5 bg-emerald-800 text-emerald-200 text-xs font-bold px-3 py-0.5 rounded-full border border-emerald-700">
                          <Pill className="w-3.5 h-3.5" />
                          <span>Clinical Prescription & Pharmacy Routing</span>
                        </div>
                        <h3 className="text-lg font-black">
                          {rxMode === 'single' ? 'Single Medication Quick Prescribe' : 'Multi-Medication Regimen Batch Prescribe'}
                        </h3>
                        <p className="text-xs text-emerald-200">
                          {rxMode === 'single'
                            ? 'Quickly prescribe one targeted medication and dispatch directly to the pharmacy desk.'
                            : 'Prescribe multiple drugs simultaneously (e.g. Antibiotic + Analgesic + Antacid) in one comprehensive regimen.'}
                        </p>
                      </div>

                      {/* Mode Toggle Switch */}
                      <div className="bg-emerald-900/90 p-1.5 rounded-2xl border border-emerald-700 flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRxMode('single');
                            if (rxItems.length > 1) {
                              setRxItems([rxItems[0]]);
                            }
                          }}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                            rxMode === 'single'
                              ? 'bg-soft-aqua text-deep-navy shadow-sm'
                              : 'text-emerald-200 hover:text-white'
                          }`}
                        >
                          Single Drug
                        </button>
                        <button
                          type="button"
                          onClick={() => setRxMode('multiple')}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                            rxMode === 'multiple'
                              ? 'bg-soft-aqua text-deep-navy shadow-sm'
                              : 'text-emerald-200 hover:text-white'
                          }`}
                        >
                          Multi-Drug Batch ({rxItems.length})
                        </button>
                      </div>
                    </div>

                    {/* Quick 1-Click Clinical Disease Regimens */}
                    <div className="p-4 bg-soft-gray rounded-2xl border border-border-gray space-y-3">
                      <div className="flex justify-between items-center">
                        <label className="block text-xs font-bold text-deep-navy uppercase tracking-wider">
                          1-Click Clinical Prescribing Presets:
                        </label>
                        <span className="text-[11px] text-muted-navy">Click any regimen to populate prescription items</span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                        {[
                          {
                            title: 'Malaria Treatment',
                            icon: '🦟',
                            items: [
                              { medicineName: 'Artemether-Lumefantrine 20/120mg (Coartem)', dose: '4 tablets', frequency: 'Twice daily', durationDays: 3, quantity: 24, unitPrice: 120, instructions: 'Take with full fatty meal or milk' },
                              { medicineName: 'Paracetamol 500mg', dose: '1 tablet', frequency: '3 times/day', durationDays: 5, quantity: 15, unitPrice: 20, instructions: 'Take after meals for fever' },
                              { medicineName: 'Oral Rehydration Salts (ORS)', dose: '1 sachet', frequency: 'As needed', durationDays: 3, quantity: 3, unitPrice: 15, instructions: 'Dissolve in 1 liter clean water' }
                            ]
                          },
                          {
                            title: 'Upper Respiratory & Tonsillitis',
                            icon: '🫁',
                            items: [
                              { medicineName: 'Amoxicillin-Clavulanate 625mg (Augmentin)', dose: '1 tablet', frequency: 'Twice daily', durationDays: 7, quantity: 14, unitPrice: 85, instructions: 'Take with meals' },
                              { medicineName: 'Ibuprofen 400mg', dose: '1 tablet', frequency: '3 times/day', durationDays: 5, quantity: 15, unitPrice: 25, instructions: 'Take strictly after food' },
                              { medicineName: 'Vitamin C 500mg Chewable', dose: '1 tablet', frequency: 'Daily', durationDays: 10, quantity: 10, unitPrice: 15, instructions: 'Chew in the morning' }
                            ]
                          },
                          {
                            title: 'Gastritis & PUD Quadruple',
                            icon: '🫄',
                            items: [
                              { medicineName: 'Omeprazole 20mg Capsules', dose: '1 capsule', frequency: 'Twice daily', durationDays: 14, quantity: 28, unitPrice: 35, instructions: 'Take 30 mins before meals' },
                              { medicineName: 'Amoxicillin 1000mg', dose: '1 tablet', frequency: 'Twice daily', durationDays: 14, quantity: 28, unitPrice: 45, instructions: 'Take with food' },
                              { medicineName: 'Clarithromycin 500mg', dose: '1 tablet', frequency: 'Twice daily', durationDays: 14, quantity: 28, unitPrice: 90, instructions: 'Complete full course' },
                              { medicineName: 'Magnesium-Aluminum Antacid Suspension', dose: '15 ml', frequency: '3 times/day', durationDays: 7, quantity: 1, unitPrice: 60, instructions: 'Take 1 hour after meals' }
                            ]
                          },
                          {
                            title: 'Typhoid Fever Regimen',
                            icon: '🌡️',
                            items: [
                              { medicineName: 'Ciprofloxacin 500mg Tablets', dose: '1 tablet', frequency: 'Twice daily', durationDays: 10, quantity: 20, unitPrice: 50, instructions: 'Drink plenty of water' },
                              { medicineName: 'Paracetamol 500mg', dose: '1 tablet', frequency: '3 times/day', durationDays: 5, quantity: 15, unitPrice: 20, instructions: 'Take for fever / body aches' },
                              { medicineName: 'B-Complex Multivitamin Tablets', dose: '1 tablet', frequency: 'Daily', durationDays: 15, quantity: 15, unitPrice: 20, instructions: 'Take with breakfast' }
                            ]
                          },
                          {
                            title: 'Pediatric Infection',
                            icon: '👶',
                            items: [
                              { medicineName: 'Amoxicillin Oral Suspension 250mg/5ml', dose: '5 ml', frequency: '3 times/day', durationDays: 7, quantity: 1, unitPrice: 55, instructions: 'Shake well before use' },
                              { medicineName: 'Paracetamol Pediatric Syrup 120mg/5ml', dose: '5 ml', frequency: 'Every 6-8 hrs', durationDays: 4, quantity: 1, unitPrice: 40, instructions: 'Give for fever above 38°C' },
                              { medicineName: 'Zinc Sulfate Tablets 20mg', dose: '1 tablet', frequency: 'Daily', durationDays: 10, quantity: 10, unitPrice: 15, instructions: 'Dissolve in clean water' }
                            ]
                          },
                          {
                            title: 'Hypertension & Cardiac',
                            icon: '🫀',
                            items: [
                              { medicineName: 'Amlodipine 5mg Tablets', dose: '1 tablet', frequency: 'Once daily', durationDays: 30, quantity: 30, unitPrice: 40, instructions: 'Take in the morning' },
                              { medicineName: 'Enalapril Maleate 10mg', dose: '1 tablet', frequency: 'Once daily', durationDays: 30, quantity: 30, unitPrice: 35, instructions: 'Monitor blood pressure' },
                              { medicineName: 'Low-Dose Aspirin 81mg (Cardio)', dose: '1 tablet', frequency: 'Once daily', durationDays: 30, quantity: 30, unitPrice: 25, instructions: 'Take after dinner' }
                            ]
                          }
                        ].map((preset) => (
                          <button
                            key={preset.title}
                            type="button"
                            onClick={() => {
                              if (rxMode === 'single') {
                                setRxItems([preset.items[0]]);
                              } else {
                                setRxItems(preset.items);
                              }
                            }}
                            className="p-3 rounded-2xl border border-border-gray bg-white hover:bg-emerald-50 hover:border-emerald-400 text-left transition-all flex flex-col justify-between shadow-sm"
                          >
                            <span className="text-lg">{preset.icon}</span>
                            <span className="text-xs font-bold text-deep-navy mt-1 leading-tight line-clamp-2">{preset.title}</span>
                            <span className="text-[10px] text-emerald-800 font-semibold mt-1">
                              {rxMode === 'single' ? '1 drug' : `${preset.items.length} drugs`}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Prescribed Items Table / List */}
                    <div className="bg-white p-5 rounded-2xl border border-border-gray shadow-sm space-y-4">
                      <div className="flex justify-between items-center border-b border-border-gray pb-3">
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-deep-navy uppercase tracking-wider">
                            Active Prescriptions ({rxItems.length} Medication{rxItems.length > 1 ? 's' : ''})
                          </h4>
                          <span className="bg-emerald-100 text-emerald-800 text-[10px] font-mono font-bold px-2 py-0.5 rounded">
                            Total: {rxItems.reduce((a, b) => a + (b.quantity * b.unitPrice), 0)} ETB
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {rxItems.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setRxItems([])}
                              className="text-xs text-rose-600 hover:text-rose-800 font-bold px-2 py-1"
                            >
                              Clear All
                            </button>
                          )}
                        </div>
                      </div>

                      {rxItems.length === 0 ? (
                        <div className="text-center py-8 bg-soft-gray rounded-2xl text-xs text-muted-navy space-y-1">
                          <Pill className="w-8 h-8 mx-auto text-gray-300" />
                          <p className="font-bold text-deep-navy">No medications added yet.</p>
                          <p>Select a clinical preset above or add individual medications from the drug catalog below.</p>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {rxItems.map((item, index) => (
                            <div
                              key={index}
                              className="p-4 bg-soft-gray border border-border-gray rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="w-5 h-5 rounded-full bg-deep-navy text-soft-aqua font-bold text-[10px] flex items-center justify-center">
                                    {index + 1}
                                  </span>
                                  <span className="font-bold text-sm text-deep-navy">{item.medicineName}</span>
                                  <span className="bg-white border px-2 py-0.5 rounded text-[11px] font-mono text-deep-navy font-bold">
                                    Qty: {item.quantity}
                                  </span>
                                </div>
                                <p className="text-muted-navy pl-7">
                                  Dose: <strong className="text-deep-navy">{item.dose}</strong> • Frequency: <strong className="text-deep-navy">{item.frequency}</strong> • Duration: <strong className="text-deep-navy">{item.durationDays} days</strong>
                                </p>
                                {item.instructions && (
                                  <p className="text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-medium inline-block pl-2 ml-7 text-[11px]">
                                    Instructions: {item.instructions}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center justify-between sm:justify-end gap-4 pl-7 sm:pl-0">
                                <span className="font-mono font-extrabold text-deep-navy text-sm">
                                  {item.quantity * item.unitPrice} ETB
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removeRxItem(index)}
                                  className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                                  title="Remove item"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Drug Catalog & Add Custom Drug Form */}
                    <div className="p-5 bg-white rounded-2xl border border-border-gray shadow-sm space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <label className="block text-xs font-bold text-deep-navy uppercase tracking-wider">
                          + Add Specific Medication Item:
                        </label>
                        <input
                          type="text"
                          placeholder="Search drug catalog (e.g. Amoxicillin, Paracetamol, Cipro, Omeprazole)..."
                          value={rxSearchFilter}
                          onChange={(e) => setRxSearchFilter(e.target.value)}
                          className="px-3.5 py-1.5 bg-soft-gray border border-border-gray rounded-xl text-xs outline-none w-72 text-deep-navy font-medium"
                        />
                      </div>

                      {/* Quick Drug Catalog Chips */}
                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1 bg-slate-50 rounded-xl border border-border-gray/60">
                        {[
                          { name: 'Amoxicillin 500mg Capsules', dose: '1 capsule', freq: '3 times/day', days: 7, qty: 21, price: 45, inst: 'Take with food' },
                          { name: 'Amoxicillin-Clavulanate 625mg (Augmentin)', dose: '1 tablet', freq: 'Twice daily', days: 7, qty: 14, price: 85, inst: 'Take at start of meals' },
                          { name: 'Azithromycin 500mg Tablets', dose: '1 tablet', freq: 'Once daily', days: 3, qty: 3, price: 90, inst: 'Take 1 hr before or 2 hrs after meals' },
                          { name: 'Ciprofloxacin 500mg Tablets', dose: '1 tablet', freq: 'Twice daily', days: 10, qty: 20, price: 50, inst: 'Take with full glass of water' },
                          { name: 'Cefrtiaxone 1g IV/IM Vial', dose: '1g IV/IM', freq: 'Once daily', days: 3, qty: 3, price: 180, inst: 'Administer under nursing supervision' },
                          { name: 'Metronidazole 400mg (Flagyl)', dose: '1 tablet', freq: '3 times/day', days: 7, qty: 21, price: 35, inst: 'Avoid alcohol completely' },
                          { name: 'Doxycycline 100mg Capsules', dose: '1 capsule', freq: 'Twice daily', days: 7, qty: 14, price: 40, inst: 'Take with plenty of fluids' },
                          { name: 'Paracetamol 500mg Tablets', dose: '1-2 tablets', freq: '3-4 times/day', days: 5, qty: 20, price: 20, inst: 'Take for fever / pain' },
                          { name: 'Ibuprofen 400mg Tablets', dose: '1 tablet', freq: '3 times/day', days: 5, qty: 15, price: 25, inst: 'Take strictly after full meal' },
                          { name: 'Tramadol 50mg Capsules', dose: '1 capsule', freq: 'Every 8 hrs', days: 3, qty: 9, price: 65, inst: 'Take for moderate to severe pain' },
                          { name: 'Omeprazole 20mg Capsules', dose: '1 capsule', freq: 'Twice daily', days: 14, qty: 28, price: 35, inst: 'Take 30 mins before breakfast' },
                          { name: 'Cetirizine 10mg (Zyrtec)', dose: '1 tablet', freq: 'Once daily (Night)', days: 10, qty: 10, price: 30, inst: 'May cause mild drowsiness' },
                          { name: 'Salbutamol Inhaler 100mcg', dose: '2 puffs', freq: 'Every 4-6 hrs PRN', days: 30, qty: 1, price: 160, inst: 'Inhale when wheezing or SOB' }
                        ]
                          .filter(d => !rxSearchFilter || d.name.toLowerCase().includes(rxSearchFilter.toLowerCase()))
                          .map((drug, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => {
                                const item: PrescriptionItem = {
                                  medicineName: drug.name,
                                  dose: drug.dose,
                                  frequency: drug.freq,
                                  durationDays: drug.days,
                                  quantity: drug.qty,
                                  unitPrice: drug.price,
                                  instructions: drug.inst
                                };
                                if (rxMode === 'single') {
                                  setRxItems([item]);
                                } else {
                                  setRxItems([...rxItems, item]);
                                }
                              }}
                              className="px-2.5 py-1.5 bg-white border border-border-gray hover:border-emerald-500 hover:bg-emerald-50 rounded-lg text-xs font-semibold text-deep-navy transition-all flex items-center gap-1.5 shadow-sm"
                            >
                              <span>+ {drug.name}</span>
                              <span className="font-mono text-[10px] text-muted-navy">({drug.price} ETB)</span>
                            </button>
                          ))}
                      </div>

                      {/* Custom Input Fields */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
                        <div>
                          <label className="block font-semibold text-deep-navy mb-1">Medication Name & Strength *</label>
                          <input
                            type="text"
                            placeholder="e.g. Amoxicillin 500mg"
                            value={newRx.medicineName}
                            onChange={(e) => setNewRx({ ...newRx, medicineName: e.target.value })}
                            className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-bold text-deep-navy"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-deep-navy mb-1">Dosage & Unit</label>
                          <input
                            type="text"
                            placeholder="e.g. 1 tablet / 5 ml"
                            value={newRx.dose}
                            onChange={(e) => setNewRx({ ...newRx, dose: e.target.value })}
                            className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-deep-navy mb-1">Frequency</label>
                          <input
                            type="text"
                            placeholder="e.g. 3 times/day"
                            value={newRx.frequency}
                            onChange={(e) => setNewRx({ ...newRx, frequency: e.target.value })}
                            className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-deep-navy mb-1">Duration (Days)</label>
                          <input
                            type="number"
                            value={newRx.durationDays}
                            onChange={(e) => setNewRx({ ...newRx, durationDays: Number(e.target.value) })}
                            className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-mono"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-deep-navy mb-1">Total Quantity to Dispense</label>
                          <input
                            type="number"
                            value={newRx.quantity}
                            onChange={(e) => setNewRx({ ...newRx, quantity: Number(e.target.value) })}
                            className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-mono"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-deep-navy mb-1">Unit Price (ETB)</label>
                          <input
                            type="number"
                            value={newRx.unitPrice}
                            onChange={(e) => setNewRx({ ...newRx, unitPrice: Number(e.target.value) })}
                            className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none font-mono"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-deep-navy mb-1">Patient Directions / Instructions</label>
                          <input
                            type="text"
                            placeholder="e.g. Take after meals with full glass of water"
                            value={newRx.instructions}
                            onChange={(e) => setNewRx({ ...newRx, instructions: e.target.value })}
                            className="w-full p-2.5 bg-soft-gray border border-border-gray rounded-xl outline-none"
                          />
                        </div>

                        <div className="flex items-end">
                          <button
                            type="button"
                            onClick={() => {
                              if (!newRx.medicineName.trim()) return;
                              if (rxMode === 'single') {
                                setRxItems([{ ...newRx }]);
                              } else {
                                setRxItems([...rxItems, { ...newRx }]);
                              }
                            }}
                            className="w-full py-2.5 bg-deep-navy hover:bg-deep-navy/90 text-soft-aqua font-bold text-xs rounded-xl shadow transition-all flex items-center justify-center gap-1.5"
                          >
                            <Plus className="w-4 h-4" />
                            <span>{rxMode === 'single' ? 'Set as Single Prescription' : '+ Add Medication to List'}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Dispatch Action Bar */}
                    <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-deep-navy">
                          Prescription Mode: <span className="text-emerald-800 font-extrabold uppercase">{rxMode} Prescribing</span> ({rxItems.length} items)
                        </div>
                        <div className="text-[11px] text-muted-navy">
                          Total Estimated Pharmacy Charge:{' '}
                          <strong className="text-deep-navy font-bold text-xs">
                            {rxItems.reduce((a, b) => a + (b.quantity * b.unitPrice), 0)} ETB
                          </strong>{' '}
                          (Bill automatically queued to Reception for settlement)
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {rxItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowExternalSlipModal(true)}
                            className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-300 text-xs font-extrabold rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5"
                            title="Download/Print prescription slip for patient to purchase at an outside community pharmacy"
                          >
                            <FileDown className="w-4 h-4 text-rose-700" />
                            <span>📄 External Pharmacy Slip</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={handleSendPrescriptionDirect}
                          disabled={rxItems.length === 0}
                          className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-gray-300 disabled:cursor-not-allowed text-white text-xs font-extrabold rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
                        >
                          <Pill className="w-4 h-4 text-emerald-200" />
                          <span>
                            {rxMode === 'single'
                              ? '💊 Send 1 Prescription to Pharmacy'
                              : `💊 Send All (${rxItems.length}) Prescriptions to Pharmacy`}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
              <div className="bg-white rounded-2xl p-12 text-center shadow-sm border border-border-gray space-y-3">
                <Stethoscope className="w-12 h-12 text-soft-aqua mx-auto" />
                <h3 className="text-lg font-bold text-deep-navy">No Active Consultation Selected</h3>
                <p className="text-xs text-muted-navy max-w-sm mx-auto">
                  Select a patient from the Doctor Queue on the left to start consultation and diagnosis.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* External Prescription Slip Modal */}
      {selectedVisit && (
        <ExternalPrescriptionModal
          isOpen={showExternalSlipModal}
          onClose={() => setShowExternalSlipModal(false)}
          prescription={{
            _id: `rx-ext-${selectedVisit.patientId}`,
            prescriptionId: `RX-EXT-${selectedVisit.patientId}`,
            visitId: selectedVisit.visitId,
            patientId: selectedVisit.patientId,
            patientName: selectedVisit.patientName,
            doctorId: 'u-4',
            doctorName: 'Dr. Samuel Miller, MD',
            items: rxItems,
            totalPrice: rxItems.reduce((a, b) => a + (b.quantity * b.unitPrice), 0),
            status: 'PENDING',
            paymentStatus: 'UNPAID',
            createdAt: new Date().toISOString()
          }}
          patient={patientDetails?.patient}
        />
      )}
    </div>
  );
};

export default DoctorDashboardPage;
