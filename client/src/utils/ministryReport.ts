import { Cells, IDiagnosisCount, IMinistryReport } from '../types';

export interface Facility { name: string; region: string; preparedBy: string; checkedBy: string }
export type ReportTable = { title: string; note?: string; head: string[]; rows: Array<Array<string | number>>; empty: string; strong?: boolean };

const SEXES = ['Male', 'Female'];
const sum = (cells: Cells) => Object.values(cells).reduce((a, b) => a + b, 0);
const show = (n: number | null, unit = '') => (n === null ? 'Not available' : `${n}${unit}`);

/** The page, the PDF and the Excel file are all made from these tables, so they can never disagree. */
export const tablesOf = (r: IMinistryReport, limit = 10): ReportTable[] => {
  const all = [r.visits.new, r.visits.repeat, r.inpatients.admittedCells, r.inpatients.deathCells, ...[...r.outpatientDiagnoses, ...r.inpatientDiagnoses, ...r.causesOfDeath].map(d => d.cells)];
  // People whose sex is not recorded as male or female get their own column only when there are some.
  const other = all.some(c => Object.keys(c).some(k => k.startsWith('Other')));
  const columns = SEXES.flatMap(s => r.ageGroups.map(a => `${s} ${a}`));
  const spread = (c: Cells) => [...columns.map(k => c[k] || 0), ...(other ? [sum(c) - columns.reduce((n, k) => n + (c[k] || 0), 0)] : []), sum(c)];
  const head = [...columns, ...(other ? ['Sex not stated'] : []), 'Total'];
  const both: Cells = {};
  [r.visits.new, r.visits.repeat].forEach(c => Object.entries(c).forEach(([k, n]) => { both[k] = (both[k] || 0) + n; }));
  const diagnoses = (list: IDiagnosisCount[]) => list.slice(0, limit).map((d, i) => [i + 1, d.code || '', d.name, ...spread(d.cells)]);
  const i = r.inpatients;

  return [
    { title: 'Outpatient and emergency visits', head: ['Visits', ...head], rows: [['New', ...spread(r.visits.new)], ['Repeat', ...spread(r.visits.repeat)], ['All visits', ...spread(both)]], empty: '', strong: true, note: `Emergency visits among these: ${r.visits.emergency}. “Repeat” means the person had visited this hospital before.` },
    { title: `Top ${limit} outpatient diagnoses`, head: ['No.', 'Code', 'Diagnosis', ...head], rows: diagnoses(r.outpatientDiagnoses), empty: 'No signed visit in this period has a diagnosis.', note: r.visits.unsigned ? `Visits without a signed note: ${r.visits.unsigned}. Their diagnoses are not counted yet.` : undefined },
    { title: 'Admissions', head: ['Inpatients', ...head], rows: [['Admitted', ...spread(i.admittedCells)], ['Died in the ward', ...spread(i.deathCells)]], empty: '' },
    { title: 'How stays ended', head: ['Outcome', 'Patients'], rows: [...Object.entries(i.outcomes).sort((a, b) => b[1] - a[1]), ...(i.discharged ? [['All who left the ward', i.discharged] as [string, number]] : [])], empty: 'No one left the ward in this period.' },
    { title: 'Bed use', head: ['Measure', 'Value'], rows: [['Beds', i.beds], ['Patients still in the ward at the end', i.stillIn], ['Bed days used', i.bedDays], ['Beds in use, average', show(i.occupancy, '%')], ['Average stay, in days', show(i.averageStay, '')], ['Patients per bed', i.turnover]], empty: '' },
    { title: `Top ${limit} inpatient diagnoses`, head: ['No.', 'Code', 'Diagnosis', ...head], rows: diagnoses(r.inpatientDiagnoses), empty: 'No one left the ward in this period.' },
    { title: 'Causes of death in the ward', head: ['No.', 'Code', 'Cause', ...head], rows: diagnoses(r.causesOfDeath), empty: 'No deaths were recorded in the wards.' },
    { title: 'Laboratory tests', head: ['Test', 'Done', 'Not normal'], rows: [...r.laboratory.map(t => [t.name, t.done, t.abnormal]), ...(r.laboratory.length > 1 ? [['All tests', r.laboratory.reduce((n, t) => n + t.done, 0), r.laboratory.reduce((n, t) => n + t.abnormal, 0)]] : [])], empty: 'No lab tests were finished.' },
    { title: 'Scans and ECG', head: ['Type', 'Done'], rows: r.imaging.map(t => [t.name, t.done]), empty: 'No scans were finished.' }
  ];
};

const fileName = (r: IMinistryReport, type: string) => `ministry-report-${r.from}-to-${r.to}.${type}`;
const facts = (r: IMinistryReport, f: Facility, label: string) => [
  ['Hospital', f.name], ['Region and woreda', f.region], ['Period', `${label ? `${label} (${r.from} to ${r.to})` : `${r.from} to ${r.to}`}`], ['Prepared by', f.preparedBy], ['Checked by', f.checkedBy]
];

/** The PDF fonts have Latin letters only. */
export const fitsPdf = (r: IMinistryReport, f: Facility) => !/[^\u0000-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/.test(JSON.stringify([f, tablesOf(r, 1000)]));

export const downloadPdf = async (r: IMinistryReport, f: Facility, label: string) => {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const left = 14, bottom = 196;
  pdf.setTextColor(23, 50, 77).setFont('helvetica', 'bold').setFontSize(17).text('Monthly health service report', left, 18);
  autoTable(pdf, { body: facts(r, f, label), startY: 23, theme: 'plain', styles: { fontSize: 10, cellPadding: 0.9, textColor: [23, 50, 77] }, columnStyles: { 0: { cellWidth: 42, fontStyle: 'bold' } }, margin: { left } });
  let y = (pdf as any).lastAutoTable.finalY + 9;
  for (const t of tablesOf(r)) {
    if (y > bottom - 34) { pdf.addPage(); y = 18; }
    pdf.setFont('helvetica', 'bold').setFontSize(12).text(t.title, left, y);
    y += 3;
    if (!t.rows.length) {
      pdf.setFont('helvetica', 'normal').setFontSize(9.5).text(t.empty, left, y + 3);
      y += 12;
      continue;
    }
    const names = t.head.indexOf('Diagnosis') > 0 || t.head.indexOf('Cause') > 0 ? 2 : 0;
    autoTable(pdf, {
      head: [t.head], body: t.rows, startY: y, theme: 'grid', margin: { left, right: left, bottom: 16 }, rowPageBreak: 'avoid', tableWidth: t.head.length <= 3 ? 130 : 'auto',
      styles: { fontSize: 9, cellPadding: 1.7, textColor: [23, 50, 77], lineColor: [215, 226, 228], lineWidth: 0.2 }, headStyles: { fillColor: [17, 112, 108], textColor: 255, fontSize: 8.5 },
      columnStyles: Object.fromEntries(t.head.map((_, i) => [i, i > names ? { halign: 'right' as const } : {}])),
      didParseCell: c => { if (c.section === 'head' && c.column.index > names) c.cell.styles.halign = 'right'; if (c.section === 'body' && /^All /.test(String((c.row.raw as any[])[0]))) c.cell.styles.fontStyle = 'bold'; }
    });
    y = (pdf as any).lastAutoTable.finalY + 5;
    if (t.note) { pdf.setFont('helvetica', 'normal').setFontSize(8.5).text(t.note, left, y); y += 4; }
    y += 6;
  }
  if (y > bottom - 14) { pdf.addPage(); y = 24; }
  pdf.setFont('helvetica', 'normal').setFontSize(10).text('Signature: ______________________________        Date: ____________________        Stamp:', left, y + 8);
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) pdf.setPage(p).setFontSize(8.5).text(`${f.name}, ${r.from} to ${r.to}. Page ${p} of ${pages}`, left, 204);
  pdf.save(fileName(r, 'pdf'));
};

export const downloadExcel = async (r: IMinistryReport, f: Facility, label: string) => {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const bold = (value: string | number) => ({ value, fontWeight: 'bold' as const });
  const header = (value: string) => ({ value, fontWeight: 'bold' as const, backgroundColor: '#11706C', textColor: '#FFFFFF', wrap: true });
  // Excel limits sheet names to 31 letters. Every diagnosis is listed here, not only the top ten.
  const sheets = tablesOf(r, 1000).map(t => ({
    sheet: t.title.replace('Top 1000 ', '').replace(/^./, c => c.toUpperCase()).slice(0, 31),
    data: [[bold(t.title.replace('Top 1000 ', 'All '))], ...(t.note ? [[{ value: t.note }]] : []), [], t.head.map(header), ...(t.rows.length ? t.rows.map(row => row.map(value => (/^All /.test(String(row[0])) ? bold(value) : { value }))) : [[{ value: t.empty }]])],
    columns: t.head.map(h => ({ width: h === 'Diagnosis' || h === 'Cause' ? 42 : h === t.head[0] && h !== 'No.' ? 38 : h === 'No.' ? 6 : 13 }))
  }));
  const cover = { sheet: 'Report', data: [[bold('Monthly health service report')], [], ...facts(r, f, label).map(([k, v]) => [bold(k), { value: v }]), [], [{ value: 'Check this against the current Ministry of Health form before you send it.' }]], columns: [{ width: 26 }, { width: 60 }] };
  await writeExcelFile([cover, ...sheets] as any).toFile(fileName(r, 'xlsx'));
};
