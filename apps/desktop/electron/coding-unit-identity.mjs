// Source-named part/serial/production identifiers reviewed across the complete
// coding contracts. Select only requests already present in that exact source;
// this list never adds traffic. Status, dates and tester metadata are excluded.
const stableRequests = new Set(['22F187','22F191','22F18C','220906','1A87','1A91','1A92','1A9E']);
export const codingUnitIdentifierRequests = requests => [...new Set(requests.filter(request => stableRequests.has(request)))].sort();

/** Preserve complete positive responses, including padding and bytes after a
 * text terminator. Display decoding must not collapse two different identities.
 * These are available source identifiers, not proof of a unique physical ECU. */
export function normalizeCodingUnitIdentifiers(input, requests) {
  const expected = codingUnitIdentifierRequests(requests);
  if (!expected.length || !Array.isArray(input) || input.length !== expected.length)
    throw Error('coding-unit-identity-invalid');
  const rows = input.map(row => {
    const request = row?.requestHex;
    if (!row || Object.keys(row).sort().join(',') !== 'pduHex,requestHex' || !expected.includes(request)
      || typeof row.pduHex !== 'string' || row.pduHex.length > 8192 || !/^(?:[0-9A-F]{2})+$/.test(row.pduHex)
      || !row.pduHex.startsWith((request.startsWith('1A') ? '5A' : '62') + request.slice(2))
      || row.pduHex.length <= request.length) throw Error('coding-unit-identity-invalid');
    return {requestHex:request,pduHex:row.pduHex};
  }).sort((a,b) => a.requestHex.localeCompare(b.requestHex));
  if (JSON.stringify(rows.map(row => row.requestHex)) !== JSON.stringify(expected)) throw Error('coding-unit-identity-invalid');
  return rows;
}
