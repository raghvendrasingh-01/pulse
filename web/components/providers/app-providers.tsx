"use client";

import dynamic from "next/dynamic";
import { MotionProvider } from "./motion-provider";

// Clerk is a large client SDK and is only needed when keys are configured.
// Keeping it behind a dynamic boundary keeps it out of the demo bundle.
const ClerkRoot = dynamic(() => import("./clerk-root").then((m) => m.ClerkRoot));

export function AppProviders({
  clerk,
  children,
}: {
  clerk: boolean;
  children: React.ReactNode;
}) {
  const content = <MotionProvider>{children}</MotionProvider>;
  return clerk ? <ClerkRoot>{content}</ClerkRoot> : content;
}
