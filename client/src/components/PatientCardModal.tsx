import React from 'react';
import { Printer } from 'lucide-react';
import { Patient } from '../types';
import { Modal } from './Modal';
import { known } from '../clinical/pathway';

export const PatientCardModal: React.FC<{ patient: Patient; onClose: () => void }> = ({ patient, onClose }) => (
  <Modal title="Patient card" onClose={onClose} footer={<><button className="btn btn-quiet" onClick={onClose}>Close</button><button className="btn btn-primary" onClick={() => window.print()}><Printer className="w-4 h-4" />Print card</button></>}>
    <div data-print>
      <div className="max-w-sm mx-auto border-2 border-deep-navy rounded-2xl overflow-hidden">
        <p className="bg-deep-navy text-white px-4 py-2.5 font-bold">MediCare General Hospital</p>
        <div className="p-4 space-y-3 text-sm">
          <div><p className="text-lg font-bold leading-tight">{patient.fullName}</p><p className="text-xl font-bold tabular text-brand-700">{patient.patientId}</p></div>
          <p>{patient.age} years, {patient.gender}. Blood group: <strong>{patient.bloodGroup && !/pending|unknown/i.test(patient.bloodGroup) ? patient.bloodGroup : 'not tested'}</strong></p>
          {known(patient.allergies).length > 0 && <p className="font-bold text-rose-800">Allergic to {known(patient.allergies).join(', ')}</p>}
          <p>Phone: {patient.phone}</p>
          {patient.emergencyContactName && patient.emergencyContactName !== 'N/A' && <p>In an emergency: {patient.emergencyContactName}, {patient.emergencyContactPhone}</p>}
        </div>
      </div>
    </div>
  </Modal>
);
