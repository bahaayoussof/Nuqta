// Jest stub for @solar-icons/react-native/bold/* (ESM-only package; see specs/009-solar-icons R3).
// Every export renders as a host element named "bold/<ExportName>".
module.exports = new Proxy(
  {},
  { get: (_t, name) => (name === '__esModule' ? true : `bold/${String(name)}`) },
);
