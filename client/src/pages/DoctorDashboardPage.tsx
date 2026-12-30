import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Worklist } from './doctor/Worklist';
import { Chart } from './doctor/Chart';

/** The doctor picks a patient from the worklist, then works in that patient's chart. */
export const DoctorDashboardPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const visitId = params.get('visit');
  return visitId
    ? <Chart key={visitId} visitId={visitId} onBack={() => setParams({})} />
    : <Worklist onOpen={id => setParams({ visit: id })} />;
};

export default DoctorDashboardPage;
