"use client";

import React, { createContext, useContext, useState } from "react";

export type Stage = "upload" | "processing" | "results";

interface StageContextType {
  stage: Stage;
  setStage: (stage: Stage) => void;
}

const StageContext = createContext<StageContextType | undefined>(undefined);

export function StageProvider({ children }: { children: React.ReactNode }) {
  const [stage, setStage] = useState<Stage>("upload");

  return (
    <StageContext.Provider value={{ stage, setStage }}>
      {children}
    </StageContext.Provider>
  );
}

export function useStage() {
  const context = useContext(StageContext);
  if (!context) {
    throw new Error("useStage must be used within a StageProvider");
  }
  return context;
}
