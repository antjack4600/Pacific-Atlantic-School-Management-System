/** Decode a captured image or video of a printed Skorz bubble sheet in the browser (local only). */
import { readBubbleSheetRaster } from './scantron.mjs';
import { extractVideoFrameTimes } from './video-frame.mjs';

function readSource(source, width, height, questionIds) {
  const scale = Math.min(1, 1600 / width, 1800 / height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Could not prepare the captured sheet for local reading.');
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return readBubbleSheetRaster(context.getImageData(0, 0, canvas.width, canvas.height), questionIds);
}

function scoreReadings(readings) {
  let score = 0;
  for (const reading of Object.values(readings)) {
    if (reading.status === 'marked') score += 1;
    else if (reading.status === 'uncertain') score -= 2;
    else if (reading.status === 'multiple') score -= 2;
  }
  return score;
}

function once(element, eventName) {
  return new Promise((resolve, reject) => {
    const onEvent = () => { cleanup(); resolve(); };
    const onError = () => { cleanup(); reject(new Error(`Video ${eventName} failed.`)); };
    const cleanup = () => {
      element.removeEventListener(eventName, onEvent);
      element.removeEventListener('error', onError);
    };
    element.addEventListener(eventName, onEvent, { once: true });
    element.addEventListener('error', onError, { once: true });
  });
}

async function readBubbleSheetVideo(videoBlob, questionIds) {
  if (typeof document === 'undefined') throw new Error('Video frame extraction requires a browser environment.');
  const url = URL.createObjectURL(videoBlob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  try {
    await once(video, 'loadedmetadata');
    if (!video.videoWidth || !video.videoHeight) throw new Error('The captured video has no readable frames.');
    const times = extractVideoFrameTimes(video.duration, 5);
    let best = null;
    let lastError = null;
    for (const time of times) {
      try {
        if (Math.abs(video.currentTime - time) > 0.05) {
          video.currentTime = Math.min(time, Math.max(0, video.duration || 0));
          await once(video, 'seeked');
        }
        const readings = readSource(video, video.videoWidth, video.videoHeight, questionIds);
        const score = scoreReadings(readings);
        if (!best || score > best.score) best = { readings, score };
      } catch (err) { lastError = err; }
    }
    if (!best) throw lastError || new Error('Could not read any frame from the video. Retake with the full Skorz sheet visible.');
    return best.readings;
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

export async function readBubbleSheetMedia(mediaBlob, questionIds) {
  if (mediaBlob?.type?.startsWith('video/')) return readBubbleSheetVideo(mediaBlob, questionIds);
  if (!globalThis.createImageBitmap) throw new Error('This browser cannot decode the captured image. Enter the bubbles manually.');
  const bitmap = await createImageBitmap(mediaBlob);
  try { return readSource(bitmap, bitmap.width, bitmap.height, questionIds); }
  finally { bitmap.close(); }
}

export async function readBubbleSheetImage(imageBlob, questionIds) {
  return readBubbleSheetMedia(imageBlob, questionIds);
}
