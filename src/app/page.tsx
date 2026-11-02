"use client";

import dynamic from "next/dynamic";

const CanvasApp = dynamic(() => import("@/components/CanvasApp"), {
  ssr: false,
  loading: () => (
    <div className="boot">
      <div className="boot__mark">M</div>
      <div className="boot__text">正在准备画布…</div>
    </div>
  ),
});

export default function Page() {
  return <CanvasApp />;
}