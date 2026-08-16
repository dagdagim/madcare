import React from 'react';
import { Patient } from '../types';
import { X, Printer, HeartPulse, Shield, Phone, UserCheck } from 'lucide-react';

interface Props {
  patient: Patient;
  onClose: () => void;
}

export const PatientCardModal: React.FC<Props> = ({ patient, onClose }) => {
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-modal overflow-hidden border border-border-gray">
        {/* Modal Header */}
        <div className="p-4 bg-soft-gray border-b border-border-gray flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <UserCheck className="w-5 h-5 text-deep-navy" />
            <span className="font-semibold text-deep-navy text-sm">Official Patient Identification Card</span>
          </div>
          <button onClick={onClose} className="p-1 text-muted-navy hover:text-deep-navy">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Printable Card Container */}
        <div className="p-6">
          <div className="border-2 border-deep-navy/20 rounded-xl p-5 bg-gradient-to-br from-white via-aqua-mist/20 to-soft-aqua/10 shadow-sm relative overflow-hidden">
            {/* Background Watermark */}
            <HeartPulse className="w-48 h-48 absolute -right-12 -bottom-12 text-soft-aqua/20 pointer-events-none" />

            {/* Card Header */}
            <div className="flex items-center justify-between border-b border-deep-navy/10 pb-3 mb-4">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-deep-navy text-soft-aqua flex items-center justify-center font-bold">
                  <HeartPulse className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-deep-navy leading-none">MEDICARE HIMS</h3>
                  <p className="text-[10px] text-muted-navy">Centralized Medical File System</p>
                </div>
              </div>
              <span className="bg-deep-navy text-white text-[10px] font-mono px-2 py-0.5 rounded font-semibold tracking-wider">
                ID CARD
              </span>
            </div>

            {/* Patient Info */}
            <div className="grid grid-cols-3 gap-3 mb-4">
              <div className="col-span-2">
                <p className="text-[10px] uppercase font-semibold text-muted-navy">Patient Name</p>
                <p className="font-bold text-base text-deep-navy leading-tight">{patient.fullName}</p>
                
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <div>
                    <p className="text-[10px] uppercase font-semibold text-muted-navy">Age / Gender</p>
                    <p className="text-xs font-semibold text-deep-navy">{patient.age} Yrs • {patient.gender}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-semibold text-muted-navy">Blood Group</p>
                    <p className="text-xs font-bold text-clinical-danger">{patient.bloodGroup || 'O+'}</p>
                  </div>
                </div>
              </div>

              {/* Patient ID Code */}
              <div className="bg-white p-2.5 rounded-lg border border-border-gray text-center flex flex-col justify-center items-center">
                <div className="w-12 h-12 bg-deep-navy/10 rounded flex items-center justify-center mb-1">
                  <Shield className="w-7 h-7 text-deep-navy" />
                </div>
                <p className="text-[9px] font-mono text-muted-navy">SCAN ID</p>
              </div>
            </div>

            {/* Details */}
            <div className="space-y-1.5 text-xs border-t border-deep-navy/10 pt-3">
              <div className="flex justify-between">
                <span className="text-muted-navy">Patient ID:</span>
                <span className="font-mono font-bold text-deep-navy">{patient.patientId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-navy">Phone:</span>
                <span className="font-medium text-deep-navy">{patient.phone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-navy">Emergency Contact:</span>
                <span className="font-medium text-deep-navy truncate max-w-[180px]">{patient.emergencyContactName} ({patient.emergencyContactPhone})</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-soft-gray border-t border-border-gray flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-muted-navy hover:text-deep-navy transition-colors"
          >
            Close
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center space-x-1.5 bg-deep-navy text-white text-xs font-semibold px-4 py-2 rounded-lg hover:bg-gray-800 transition-colors shadow-sm"
          >
            <Printer className="w-4 h-4" />
            <span>Print Patient Card</span>
          </button>
        </div>
      </div>
    </div>
  );
};
