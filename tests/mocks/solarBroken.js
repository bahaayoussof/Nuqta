// Jest stub for @solar-icons/react-native/broken/* (ESM-only package; see specs/009-solar-icons R3).
// Every export renders as a host element named "broken/<ExportName>".
module.exports = new Proxy(
  {},
  { get: (_t, name) => (name === '__esModule' ? true : `broken/${String(name)}`) },
);
