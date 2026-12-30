import { saveDetails } from '../services/patientDetails';
import { handler } from './clinicalControllers';

export const savePatientDetails = handler(async (req, res) => res.json(await saveDetails(req, req.params.id, req.body)));
