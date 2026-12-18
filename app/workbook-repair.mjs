// Repair real-world xlsx buffers that break exceljs on dangling drawing parts.
//
// Enrollment only needs cell data, so drawings are stripped and the zip is
// rebuilt. The zip library is injected (JSZip in Node and in the browser) and
// the SOURCE file is never modified - only the in-memory buffer.

/**
 * @param {object} JSZip an JSZip-compatible constructor (loadAsync / file / remove / generateAsync)
 * @returns {(buffer: Uint8Array|Buffer) => Promise<Buffer>}
 */
export function makeDrawingStripper(JSZip, { outputType = 'nodebuffer' } = {}) {
  if (!JSZip || typeof JSZip.loadAsync !== 'function') throw new Error('invalid-argument: a JSZip-compatible library is required');
  return async function stripDrawings(buffer) {
    const zip = await JSZip.loadAsync(buffer);
    for (const name of Object.keys(zip.files)) {
      if (name.startsWith('xl/drawings/')) { zip.remove(name); continue; }
      if (/^xl\/worksheets\/_rels\//.test(name)) {
        const xml = await zip.file(name).async('string');
        zip.file(name, xml.replace(/<Relationship [^>]*Type="[^"]*\/drawing"[^>]*\/>/g, ''));
      } else if (/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) {
        const xml = await zip.file(name).async('string');
        const cleaned = xml.replace(/<drawing [^>]*\/>/g, '');
        if (cleaned !== xml) zip.file(name, cleaned);
      }
    }
    return zip.generateAsync({ type: outputType, compression: 'DEFLATE' });
  };
}
