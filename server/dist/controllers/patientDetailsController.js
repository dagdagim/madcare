"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.savePatientDetails = void 0;
const patientDetails_1 = require("../services/patientDetails");
const clinicalControllers_1 = require("./clinicalControllers");
exports.savePatientDetails = (0, clinicalControllers_1.handler)(async (req, res) => res.json(await (0, patientDetails_1.saveDetails)(req, req.params.id, req.body)));
