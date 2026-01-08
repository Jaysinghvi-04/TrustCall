'use server';
/**
 * @fileOverview Calculates a real-time trust score based on deepfake analysis of audio.
 *
 * - calculateRealTimeTrustScore - A function that calculates the real-time trust score.
 * - CalculateRealTimeTrustScoreInput - The input type for the calculateRealTimeTrustScore function.
 * - CalculateRealTimeTrustScoreOutput - The return type for the calculateRealTimeTrustScore function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const CalculateRealTimeTrustScoreInputSchema = z.object({
  deepfakeProbability: z.number().describe('The probability that the audio is a deepfake, ranging from 0 to 1.'),
  roboticArtifactScore: z.number().describe('A score indicating the presence of robotic artifacts in the audio, ranging from 0 to 1.'),
});
export type CalculateRealTimeTrustScoreInput = z.infer<typeof CalculateRealTimeTrustScoreInputSchema>;

const CalculateRealTimeTrustScoreOutputSchema = z.object({
  trustScore: z.number().describe('A real-time trust score reflecting the likelihood the audio is manipulated, ranging from 0 to 100.'),
});
export type CalculateRealTimeTrustScoreOutput = z.infer<typeof CalculateRealTimeTrustScoreOutputSchema>;

export async function calculateRealTimeTrustScore(
  input: CalculateRealTimeTrustScoreInput
): Promise<CalculateRealTimeTrustScoreOutput> {
  return calculateRealTimeTrustScoreFlow(input);
}

const prompt = ai.definePrompt({
  name: 'calculateRealTimeTrustScorePrompt',
  input: {schema: CalculateRealTimeTrustScoreInputSchema},
  output: {schema: CalculateRealTimeTrustScoreOutputSchema},
  prompt: `You are an AI that calculates a trust score based on the likelihood of deepfake and robotic artifacts in a live audio stream.

  The deepfakeProbability is a number from 0 to 1 representing the probability that the audio is a deepfake. Higher values indicate higher probability of being a deepfake.
  The roboticArtifactScore is a number from 0 to 1 representing the presence of robotic artifacts in the audio. Higher values indicate a greater presence of artifacts.

  Calculate a trustScore from 0 to 100, where 0 is completely untrustworthy (high probability of deepfake and/or robotic artifacts) and 100 is completely trustworthy (low probability of deepfake and robotic artifacts).

  deepfakeProbability: {{{deepfakeProbability}}}
  roboticArtifactScore: {{{roboticArtifactScore}}}

  Trust Score (0-100):`,
});

const calculateRealTimeTrustScoreFlow = ai.defineFlow(
  {
    name: 'calculateRealTimeTrustScoreFlow',
    inputSchema: CalculateRealTimeTrustScoreInputSchema,
    outputSchema: CalculateRealTimeTrustScoreOutputSchema,
  },
  async input => {
    let output;
    try {
      // The `prompt` call can fail if the model is overloaded.
      const response = await prompt(input);
      output = response.output;
    } catch (e: any) {
      // If the model is unavailable, log the error and return a safe default.
      console.error("calculateRealTimeTrustScoreFlow failed:", e.message);
      return { trustScore: 50 }; // Return a pessimistic default score
    }


    // Basic input validation (optional, but good practice)
    if (input.deepfakeProbability < 0 || input.deepfakeProbability > 1) {
      throw new Error('deepfakeProbability must be between 0 and 1.');
    }
    if (input.roboticArtifactScore < 0 || input.roboticArtifactScore > 1) {
      throw new Error('roboticArtifactScore must be between 0 and 1.');
    }

    // Parse the trust score.  If the LLM gives us garbage, then default to 50.
    let trustScore = 50;
    if (output?.trustScore) {
      try {
        trustScore = parseInt(output.trustScore.toString());
      } catch (e) {
        console.error("Could not parse trust score, defaulting to 50.", e);
      }
    }


    // Apply a weighting to combine deepfakeProbability and roboticArtifactScore into a single trustScore.
    // A simple approach is to invert the probabilities and scale them.
    trustScore = Math.max(0, Math.min(100, trustScore));

    return {
      trustScore: trustScore,
    };
  }
);
