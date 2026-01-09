
"use client";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "../ui/button";
import { ShieldAlert } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

type CriticalAlertProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  score: number;
  artifacts?: string[];
};

export function CriticalAlert({ open, onOpenChange, score, artifacts = [] }: CriticalAlertProps) {

  const handleTerminate = () => {
    // In a real app, this would trigger a session termination API call.
    console.log("Session Terminated & Reported.");
    onOpenChange(false);
  }

  const handleIgnore = () => {
    console.log("Risk Acknowledged. Continuing session.");
    onOpenChange(false);
  }

  return (
    <AnimatePresence>
      {open && (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
          <AlertDialogContent asChild>
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 300, damping: 25 }}
              className="border-destructive/50 bg-background/80 shadow-[0_0_20px_rgba(239,68,68,0.2)] backdrop-blur-md"
            >
              <AlertDialogHeader className="items-center">
                <motion.div
                  animate={{ scale: [1, 1.1, 1] }}
                  transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
                  className="text-destructive mb-2"
                >
                  <ShieldAlert size={48} />
                </motion.div>
                <AlertDialogTitle className="text-xl">
                  Critical Security Threat
                </AlertDialogTitle>
                <AlertDialogDescription className="text-center">
                  Deepfake signatures detected in real-time stream. The current trust score is dangerously low.
                </AlertDialogDescription>
              </AlertDialogHeader>
              
              <div className="my-4 text-center">
                <p className="text-sm font-medium text-muted-foreground">Trust Score</p>
                <p className="text-5xl font-bold text-destructive">{Math.round(score)}</p>
              </div>

              {artifacts.length > 0 && (
                <div className="bg-muted/50 p-3 rounded-md border text-sm">
                  <h4 className="font-semibold mb-2">Technical Findings:</h4>
                  <ul className="space-y-1.5 text-muted-foreground">
                    {artifacts.map((artifact, i) => (
                       <li key={i} className="flex items-start gap-2">
                         <span className="text-destructive mt-1">&bull;</span>
                         <span>{artifact.replace(/_/g, ' ')}</span>
                       </li>
                    ))}
                  </ul>
                </div>
              )}

              <AlertDialogFooter className="mt-4 sm:justify-center gap-2">
                <Button onClick={handleTerminate} variant="destructive" className="w-full sm:w-auto">
                  Terminate Session & Report
                </Button>
                <Button onClick={handleIgnore} variant="ghost" className="w-full sm:w-auto">
                  Ignore (Risk Acknowledged)
                </Button>
              </AlertDialogFooter>
            </motion.div>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </AnimatePresence>
  );
}

