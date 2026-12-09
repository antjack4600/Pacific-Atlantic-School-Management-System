// CSV escaping plus spreadsheet formula neutralization for untrusted text cells.
// Quoting alone does not stop Excel/Sheets from evaluating formula prefixes.
export function csvEscape(value) {
  const wasText = typeof value === 'string';
  let text = value == null ? '' : String(value);

  // Prefix formula-like text (including leading whitespace) with an apostrophe.
  // Keep numeric negatives numeric; values are text only when supplied as strings.
  if (wasText && (/^[\u0000-\u0020\uFEFF]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text))) {
    text = `'${text}`;
  }

  return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}
