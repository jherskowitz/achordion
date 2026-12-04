"use client";

import { useEffect, useRef } from "react";
import type { FingerprintSegment } from "@/lib/rewound-fingerprint-core";

/**
 * The listener fingerprint — a radial burst where each wedge is one of
 * the year's top artists: the wedge's HEIGHT is how much they were
 * played, its COLOUR is their main genre (see `FingerprintSegment`).
 *
 * Drawn on a <canvas> because it's a dense, purely decorative mark; the
 * accessible description (what the wedges mean) lives in the slide copy
 * and the canvas `aria-label`. Re-draws on data change; sized once on
 * mount at the current devicePixelRatio for a crisp render on phones
 * (the canvas is a fixed size, so no resize listener is needed).
 */
export function RewoundFingerprintCanvas({
  segments,
  label,
}: {
  segments: FingerprintSegment[];
  label: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const S = 260;
    const dpr =
      typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 3) : 1;
    canvas.width = S * dpr;
    canvas.height = S * dpr;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(dpr, dpr);

    const cx = S / 2;
    const cy = S / 2;
    const r0 = 40;
    const r1 = 118;

    const n = segments.length;
    if (n > 0) {
      const start = -Math.PI / 2 + 0.34;
      const total = Math.PI * 2 * (322 / 360);
      const step = total / n;
      const gap = step * 0.16;

      segments.forEach((seg, idx) => {
        const a0 = start + idx * step + gap / 2;
        const a1 = start + (idx + 1) * step - gap / 2;
        // `radius` is already 0..1 (sqrt-scaled, largest = 1).
        const rr = r0 + 7 + seg.radius * (r1 - r0 - 7);
        ctx.beginPath();
        ctx.arc(cx, cy, r0, a0, a1);
        ctx.arc(cx, cy, rr, a1, a0, true);
        ctx.closePath();
        ctx.fillStyle = seg.color;
        ctx.fill();
        if (idx === 0) {
          // Outline the biggest wedge so the eye lands on the #1 artist.
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#ffffff";
          ctx.stroke();
        }
      });
    }
    ctx.restore();
  }, [segments]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      className="h-[248px] w-[248px] max-w-[72vw]"
      style={{ aspectRatio: "1 / 1" }}
    />
  );
}
