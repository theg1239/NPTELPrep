/**
 * The short names students type for a course. Each one is in Google's own suggestions for "nptel
 * dbms" and the like, and its letters stand for these words and for nothing else at NPTEL.
 */
const shortNames: [words: RegExp, short: string][] = [
  [/data ?base management systems?$/i, 'DBMS'],
  [/^design and analysis of algorithms$/i, 'DAA'],
  [/theory of computation$/i, 'TOC'],
  [/industrial internet of things$/i, 'IIoT'],
  [/internet of things$/i, 'IoT'],
  [/natural language processing$/i, 'NLP'],
  [/computational fluid dynamics$/i, 'CFD'],
  [/computer organi[sz]ation and architecture$/i, 'COA'],
  [/digital signal processing$/i, 'DSP'],
  [/finite element method$/i, 'FEM'],
  [/human resource management$/i, 'HRM'],
  [/human[- ]computer interaction$/i, 'HCI'],
  [/geographic information systems?$/i, 'GIS'],
  [/management information systems?$/i, 'MIS'],
  [/^(?:introduction to )?operating systems?$/i, 'OS'],
  [/^introduction to machine learning$/i, 'ML'],
];

/** The short name to put after the full one, as in "Theory of Computation (TOC)". */
export function shortName(name: string) {
  return shortNames.find(([words]) => words.test(name))?.[1] ?? '';
}
