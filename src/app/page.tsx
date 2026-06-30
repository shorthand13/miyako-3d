"use client";

import dynamic from "next/dynamic";

const MiyakoViewer = dynamic(() => import("@/components/MiyakoViewer"), {
  ssr: false,
  loading: () => (
    <div className="h-screen w-screen bg-black flex items-center justify-center">
      <p className="text-white text-lg">Loading 3D viewer...</p>
    </div>
  ),
});

export default function Home() {
  return <MiyakoViewer />;
}
