import { config } from 'dotenv';
config();

import '@/ai/flows/analyze-audio-for-deepfake.ts';
import '@/ai/flows/calculate-real-time-trust-score.ts';