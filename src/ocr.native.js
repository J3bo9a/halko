// Read an ingredient list from a photo, on the phone itself (Google ML Kit on Android, Apple Vision on iPhone).
// Works offline. Returns { text } or { error: 'cancelled' | 'permission' | 'unsupported' | 'empty' | 'failed' }.
import * as ImagePicker from 'expo-image-picker';
import { isSupported, extractTextFromImage } from 'expo-text-extractor';

export const OCR_AVAILABLE = true;

export async function photoToText(source = 'camera') {
  if (!isSupported) return { error: 'unsupported' };
  try {
    let res;
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return { error: 'permission' };
      res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
    } else {
      res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    }
    if (res.canceled || !res.assets || !res.assets[0]) return { error: 'cancelled' };
    const lines = await extractTextFromImage(res.assets[0].uri);
    const text = cleanup(lines);
    return text ? { text } : { error: 'empty' };
  } catch (e) { return { error: 'failed' }; }
}

// Join OCR lines into one list: undo hyphenated line breaks, keep from the word "ingredients" on if present.
export function cleanup(lines) {
  let t = (lines || []).join('\n').replace(/-\n(?=\p{Ll})/gu, '').replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
  const m = t.match(/(ingr[eé]dients?|ingredienti|ingredientes|zutaten|ingredi[eë]nten|sk[lł]adniki|i̇çindekiler|المكونات)\s*[:：]?\s*/i);
  if (m && m.index < t.length - 10) t = t.slice(m.index + m[0].length);
  return t;
}
