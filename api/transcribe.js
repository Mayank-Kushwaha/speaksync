// Vercel Function (web handler signature): https://vercel.com/docs/functions/functions-api-reference
import { handleTranscribe } from '../lib/transcribe-handler.js';

export default {
  fetch(request) {
    return handleTranscribe(request);
  },
};
