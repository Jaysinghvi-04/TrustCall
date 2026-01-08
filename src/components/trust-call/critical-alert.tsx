"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AlertTriangle } from "lucide-react";

type CriticalAlertProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  score: number;
};

export function CriticalAlert({ open, onOpenChange, score }: CriticalAlertProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent/20">
            <AlertTriangle className="h-6 w-6 text-accent" />
          </div>
          <AlertDialogTitle className="text-center text-xl font-bold text-accent">
            Critical Alert: Potential Deepfake
          </AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogDescription className="text-center">
          Our system has detected strong indicators of a manipulated voice. The current trust score is dangerously low.
        </AlertDialogDescription>
        <div className="my-4 text-center text-4xl font-bold text-accent">{Math.round(score)}</div>
        <AlertDialogDescription className="text-center -mt-4">
          We strongly advise caution. Do not share personal information. Consider ending the call.
        </AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogAction onClick={() => onOpenChange(false)} className="w-full bg-accent hover:bg-accent/90">
            Acknowledge & Continue Monitoring
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
