"use client";

import * as React from "react";
import Radar from "@/components/reactbits/Radar";

/**
 * The auth backdrop only exists at lg+. Mounting the WebGL scope only then
 * avoids creating a GPU context on phones where the aside is display:none.
 */
export function AuthRadar() {
  const [enabled, setEnabled] = React.useState(false);

  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setEnabled(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  if (!enabled) return null;

  return (
    <Radar
      color="#FF7A4D"
      backgroundColor="transparent"
      speed={0.5}
      trail={0.45}
      scale={1.1}
      ringCount={6}
      spokeCount={12}
      ticks
      targets={5}
      clutter={0.3}
      glow={0.9}
      brightness={0.9}
      gridOpacity={0.5}
      lineWidth={0.7}
      mouseInteraction={false}
      intro
      grain={0.015}
      opacity={0.55}
      dpr={1}
    />
  );
}
