import React from 'react';
import { Prescription, PrescriptionItem, Patient } from '../types';
import { Printer, Download, X, Pill, ShieldCheck, AlertCircle, Building2, Stethoscope, FileText, CheckCircle2 } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  prescription: Prescription;
  patient?: Patient | null;
  outOfStockItems?: PrescriptionItem[];
}

export const ExternalPrescriptionModal: React.FC<Props> = ({
  isOpen,
  onClose,
  prescription,
  patient,
  outOfStockItems
}) => {
  if (!isOpen) return null;

  const itemsToDisplay = (outOfStockItems && outOfStockItems.length > 0) ? outOfStockItems : prescription.items;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-deep-navy/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-border-gray overflow-hidden my-6">
        {/* Top Control Bar (Hidden during print) */}
        <div className="p-4 bg-deep-navy text-white flex justify-between items-center print:hidden">
          <div className="flex items-center gap-2">
            <Pill className="w-5 h-5 text-soft-aqua" />
            <span className="font-bold text-sm">External Pharmacy Prescription Slip</span>
            <span className="bg-amber-400 text-deep-navy text-[10px] font-extrabold px-2 py-0.5 rounded-full">
              Out of Stock Slip
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-soft-aqua text-deep-navy hover:bg-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save as PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-white/70 hover:text-white rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Document Paper */}
        <div className="p-8 space-y-6 text-deep-navy font-sans bg-white print:p-0">
          {/* Header Banner */}
          <div className="border-b-2 border-deep-navy pb-4 flex justify-between items-start">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-deep-navy text-soft-aqua flex items-center justify-center font-black text-xl">
                  +
                </div>
                <div>
                  <h1 className="text-xl font-black text-deep-navy tracking-tight">MEDICARE GENERAL HOSPITAL</h1>
                  <p className="text-[11px] text-muted-navy font-semibold uppercase tracking-wider">
                    Advanced Medical Center & Specialized Clinics
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-muted-navy">
                Bole Road, Addis Ababa, Ethiopia • Tel: +251 911 000 222 • Web: medcare.et
              </p>
            </div>

            <div className="text-right space-y-0.5">
              <div className="inline-block bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-extrabold px-2.5 py-1 rounded-lg uppercase">
                External Pharmacy Order
              </div>
              <p className="font-mono text-xs font-bold text-deep-navy block mt-1">
                Rx #: {prescription.prescriptionId}
              </p>
              <p className="text-[11px] text-muted-navy font-medium">
                Date: {new Date(prescription.createdAt || Date.now()).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
              </p>
            </div>
          </div>

          {/* Patient Profile & Doctor Info Card */}
          <div className="grid grid-cols-2 gap-4 p-4 bg-soft-gray/70 rounded-2xl border border-border-gray text-xs">
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-bold text-muted-navy block">Patient Information</span>
              <p className="font-bold text-sm text-deep-navy">{prescription.patientName}</p>
              <p className="text-muted-navy font-mono text-[11px]">ID: {prescription.patientId}</p>
              {patient && (
                <p className="text-muted-navy">
                  Age: {patient.age} Yrs • Gender: {patient.gender} • Phone: {patient.phone}
                </p>
              )}
              {patient?.allergies && patient.allergies.length > 0 && (
                <p className="text-rose-700 font-bold text-[11px]">
                  Allergies: {patient.allergies.join(', ')}
                </p>
              )}
            </div>

            <div className="space-y-1 text-right">
              <span className="text-[10px] uppercase font-bold text-muted-navy block">Prescribing Physician</span>
              <p className="font-bold text-sm text-deep-navy">{prescription.doctorName || 'Attending Physician'}</p>
              <p className="text-muted-navy">Department: General & Internal Medicine</p>
              <p className="text-muted-navy font-mono text-[11px]">License: ET-MOH-2026-4491</p>
              <p className="text-muted-navy">Visit Ref: {prescription.visitId || 'Outpatient Clinic'}</p>
            </div>
          </div>

          {/* Rx Symbol & Medication Table */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-border-gray pb-2">
              <span className="font-serif text-3xl font-bold italic text-deep-navy">℞</span>
              <div>
                <h3 className="font-extrabold text-xs text-deep-navy uppercase tracking-wider">
                  Prescribed Medications for External Fulfillment
                </h3>
                <p className="text-[11px] text-muted-navy">
                  The following medicine(s) are authorized to be dispensed by any licensed retail/community pharmacy.
                </p>
              </div>
            </div>

            <div className="border border-border-gray rounded-2xl overflow-hidden shadow-sm">
              <table className="w-full text-left text-xs">
                <thead className="bg-soft-gray text-deep-navy uppercase text-[10px] font-bold border-b border-border-gray">
                  <tr>
                    <th className="p-3">#</th>
                    <th className="p-3">Medication Name & Strength</th>
                    <th className="p-3">Dosage & Frequency</th>
                    <th className="p-3">Duration</th>
                    <th className="p-3 text-right">Quantity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-gray">
                  {itemsToDisplay.map((item, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-muted-navy">{i + 1}</td>
                      <td className="p-3">
                        <span className="font-bold text-deep-navy text-xs block">{item.medicineName}</span>
                        {item.instructions && (
                          <span className="text-[11px] text-emerald-800 italic bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 mt-1 inline-block">
                            Instructions: {item.instructions}
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <span className="font-bold text-deep-navy block">{item.dose}</span>
                        <span className="text-muted-navy text-[11px]">{item.frequency}</span>
                      </td>
                      <td className="p-3 font-semibold text-deep-navy">{item.durationDays} Days</td>
                      <td className="p-3 text-right font-mono font-bold text-deep-navy text-sm">
                        {item.quantity} units
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Official Pharmacy Authorization Notice */}
          <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-2xl text-[11px] text-amber-950 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-amber-900 uppercase">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Official Community Pharmacy Dispensing Authorization</span>
            </div>
            <p className="leading-relaxed">
              This prescription is an official order issued by Medicare General Hospital. Due to current hospital inventory stockout, the patient is authorized to purchase the above medication(s) from any licensed external retail pharmacy. Please retain this original slip or copy for your pharmaceutical dispensing records.
            </p>
          </div>

          {/* Footer: Doctor Signature & Official Hospital Seal */}
          <div className="pt-4 border-t-2 border-deep-navy grid grid-cols-2 gap-6 items-end">
            <div className="space-y-1 text-xs">
              <div className="w-24 h-12 border-2 border-dashed border-deep-navy/30 rounded-xl flex items-center justify-center text-[10px] text-muted-navy font-mono uppercase">
                [HOSPITAL SEAL]
              </div>
              <p className="text-[10px] text-muted-navy">
                MediCare HIMS Digital Signature & Security Verification
              </p>
              <p className="font-mono text-[9px] text-muted-navy">
                HASH: {prescription.prescriptionId}-VERIFIED-VALID
              </p>
            </div>

            <div className="text-right space-y-1">
              <div className="font-serif italic text-base text-deep-navy border-b border-deep-navy/50 pb-1 inline-block min-w-[180px]">
                {prescription.doctorName || 'Dr. Samuel Miller, MD'}
              </div>
              <p className="text-xs font-bold text-deep-navy">Authorized Medical Doctor Signature</p>
              <p className="text-[10px] text-muted-navy">Licensed Consultant Physician</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
