/** The file starts like a zip, as every .xlsx does (a CSV never does). */
export function looksLikeXlsx(bytes: Uint8Array): boolean {
  return (
    bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4
  );
}
