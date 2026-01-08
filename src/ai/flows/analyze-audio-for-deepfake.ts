'use server';
/**
 * @fileOverview Analyzes incoming audio stream for deepfake audio in real-time.
 *
 * - analyzeAudioForDeepfake - A function that handles the analysis of audio for deepfake signs.
 * - AnalyzeAudioForDeepfakeInput - The input type for the analyzeAudioForDeepfake function.
 * - AnalyzeAudioForDeepfakeOutput - The return type for the analyzeAudioForDeepfake function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const AnalyzeAudioForDeepfakeInputSchema = z.object({
  audioDataUri: z
    .string()
    .describe(
      "The audio data as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
});
export type AnalyzeAudioForDeepfakeInput = z.infer<typeof AnalyzeAudioForDeepfakeInputSchema>;

const AnalyzeAudioForDeepfakeOutputSchema = z.object({
  trustScore: z.number().describe('A real-time trust score between 0 and 1, indicating the likelihood of deepfake audio, where 0 is definitely a deepfake and 1 is definitely not a deepfake.'),
  artifactType: z.string().describe('The type of artifact detected in the audio, if any.  Examples: spectral centroid, MFCC.'),
});
export type AnalyzeAudioForDeepfakeOutput = z.infer<typeof AnalyzeAudioForDeepfakeOutputSchema>;

export async function analyzeAudioForDeepfake(input: AnalyzeAudioForDeepfakeInput): Promise<AnalyzeAudioForDeepfakeOutput> {
  return analyzeAudioForDeepfakeFlow(input);
}

const analyzeAudioForDeepfakePrompt = ai.definePrompt({
  name: 'analyzeAudioForDeepfakePrompt',
  input: {schema: AnalyzeAudioForDeepfakeInputSchema},
  output: {schema: AnalyzeAudioForDeepfakeOutputSchema},
  prompt: `You are an AI model that analyzes audio data to detect deepfakes.  You will receive audio data as input.  Analyze the audio and return a trust score between 0 and 1, where 0 means it is definitely a deepfake and 1 means it is definitely not a deepfake.  Also, return the type of artifact detected, if any.\n\nAudio data: {{media url=audioDataUri}}`,
});

const analyzeAudioForDeepfakeFlow = ai.defineFlow(
  {
    name: 'analyzeAudioForDeepfakeFlow',
    inputSchema: AnalyzeAudioForDeepfakeInputSchema,
    outputSchema: AnalyzeAudioForDeepfakeOutputSchema,
  },
  async input => {
    const {output} = await analyzeAudioForDeepfakePrompt(input);
    return output!;
  }
);
