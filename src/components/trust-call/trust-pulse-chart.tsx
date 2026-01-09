
'use client';

import React from 'react';
import { LineChart, Line, XAxis, YAxis, ResponsiveContainer, ReferenceLine, Tooltip } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../ui/card';

type ScoreHistory = {
  time: number;
  score: number;
}

type TrustPulseChartProps = {
  data: ScoreHistory[];
  isMonitoring: boolean;
};

export const TrustPulseChart = ({ data, isMonitoring }: TrustPulseChartProps) => {

  const latestScore = data.length > 0 ? data[data.length - 1].score : 100;
  const strokeColor = latestScore < 50 ? "hsl(var(--destructive))" : latestScore < 80 ? "hsl(38, 92%, 50%)" : "hsl(142, 71%, 45%)";

  const renderContent = () => {
    if (!isMonitoring && data.length === 0) {
        return (
            <div className="flex h-48 items-center justify-center text-center">
                <p className="text-sm text-muted-foreground">
                    Start monitoring a call to see the live trust score analysis.
                </p>
            </div>
        )
    }

    return (
        <ResponsiveContainer width="100%" height={200}>
            <LineChart data={data}>
                <Tooltip
                    contentStyle={{
                        backgroundColor: 'hsl(var(--background))',
                        borderColor: 'hsl(var(--border))',
                        fontSize: '12px'
                    }}
                    labelFormatter={(label) => new Date(label).toLocaleTimeString()}
                    formatter={(value) => [Math.round(Number(value)), "Trust Score"]}
                />
                <XAxis dataKey="time" hide domain={['dataMin', 'dataMax']} />
                <YAxis domain={[0, 100]} hide />
                <ReferenceLine y={80} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                <ReferenceLine y={50} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                <Line 
                    type="monotone" 
                    dataKey="score" 
                    stroke={strokeColor}
                    strokeWidth={2.5} 
                    dot={false}
                    isAnimationActive={false} // CRITICAL for real-time performance
                />
            </LineChart>
        </ResponsiveContainer>
    );
  }

  return (
    <Card className="w-full">
        <CardHeader>
            <CardTitle>Live Trust Pulse</CardTitle>
            <CardDescription>
                Real-time visualization of the caller's trust score over the last 60 seconds.
            </CardDescription>
        </CardHeader>
        <CardContent>
            {renderContent()}
        </CardContent>
    </Card>
  );
};

    