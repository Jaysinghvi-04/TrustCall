# **App Name**: TrustCall

## Core Features:

- Real-time Audio Streaming: Capture live audio during phone calls using native mobile APIs (AudioRecord on Android, CallKit and AudioUnit on iOS) and stream to the backend via WebSockets.
- Deepfake Detection: Analyze incoming audio using a pre-trained Wav2Vec2-XLSR model with a sliding window approach, detecting robotic artifacts with spectral centroid and MFCC analysis.
- Trust Score Calculation: Calculate a real-time Trust Score based on deepfake detection results and artifact analysis, stored in TimescaleDB for historical tracking.
- Real-time Trust Meter: Display a gauge that updates in real-time to indicate the current Trust Score, providing immediate feedback to the user.
- Artifact Visualization: Show a dynamic wave animation (Spectral Visualizer) to reassure the user that the app is actively listening and analyzing audio.
- Critical Alert System: Display a critical alert overlay when the Trust Score drops below a predefined threshold, notifying the user of potential deepfake activity.
- Call History: Maintain a history of calls and their final Trust Scores

## Style Guidelines:

- Primary color: Deep blue (#2962FF) to convey trust, security, and authority.
- Background color: Light blue-gray (#E8F0FE), a desaturated version of the primary to provide a calming, neutral backdrop.
- Accent color: Electric purple (#B349FF) to highlight critical alerts and interactive elements.
- Body and headline font: 'Inter' sans-serif, providing a modern, neutral, and objective feel. 
- Code font: 'Source Code Pro' for displaying debugging messages or technical details (if any).
- Use clean, minimalist icons to represent call status, settings, and alert types.
- Implement subtle animations for the Trust Meter and Spectral Visualizer to provide real-time feedback without being distracting.