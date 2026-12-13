// The web preview can't read text from photos; the installed app does it on the phone.
export const OCR_AVAILABLE = false;
export async function photoToText() { return { error: 'unsupported' }; }
export function cleanup(lines) { return (lines || []).join(' '); }
