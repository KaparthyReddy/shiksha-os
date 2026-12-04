"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export default function VideoPlayer({
  lessonId,
  src,
  startAt = 0,
  track = true,
}: {
  lessonId: string;
  src: string;
  startAt?: number;
  /** false for staff previews: nothing is reported. */
  track?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const lastSent = useRef(-1);
  const [status, setStatus] = useState<string | null>(null);

  const report = useCallback(
    (keepalive = false) => {
      const v = ref.current;
      if (!track || !v || !Number.isFinite(v.duration) || v.duration <= 0) return;
      const positionSeconds = Math.floor(v.currentTime);
      if (positionSeconds === lastSent.current) return;
      lastSent.current = positionSeconds;
      fetch(`/api/lesson-progress/${lessonId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ positionSeconds, durationSeconds: Math.floor(v.duration) }),
        keepalive,
      })
        .then((r) => setStatus(r.ok ? "Progress saved" : "Couldn't save progress"))
        .catch(() => setStatus("Couldn't save progress"));
    },
    [lessonId, track],
  );

  useEffect(() => {
    if (!track) return;
    const timer = setInterval(() => {
      const v = ref.current;
      if (v && !v.paused && !v.ended) report();
    }, 10_000);
    const onHide = () => {
      if (document.visibilityState === "hidden") report(true);
    };
    const onLeave = () => report(true);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onLeave);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onLeave);
      report(true);
    };
  }, [report, track]);

  return (
    <div>
      <video
        ref={ref}
        src={src}
        controls
        preload="metadata"
        playsInline
        className="w-full rounded-xl bg-black"
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          // Resume where the student stopped, unless they were practically at the end.
          if (startAt > 0 && v.duration - startAt > 10) v.currentTime = startAt;
        }}
        onPause={() => report()}
        onEnded={() => report()}
      />
      {track && <p className="mt-1 text-xs text-slate-500">{status ?? "Your progress is saved as you watch."}</p>}
    </div>
  );
}
