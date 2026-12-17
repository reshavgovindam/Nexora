
"use client";

import { useEffect, useRef } from "react";

type ParticleFieldProps = {
  mode: number;
};

export default function ParticleField({
  mode,
}: ParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modeRef = useRef(mode);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let frame = 0;
    let angle = 0;
    let width = 0;
    let height = 0;

    const mouse = { x: 0, y: 0 };
    const count = 1600;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    // Generate mathematical sphere
    const particles = Array.from(
      { length: count },
      (_, i) => {
        const y = 1 - (2 * (i + 0.5)) / count;
        const radius = Math.sqrt(1 - y * y);
        const theta = goldenAngle * i;

        return {
          x: Math.cos(theta) * radius,
          y,
          z: Math.sin(theta) * radius,
        };
      }
    );

    // Responsive canvas
    function resize() {
      if (!canvas || !ctx) return;

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      width = rect.width;
      height = rect.height;

      canvas.width = width * dpr;
      canvas.height = height * dpr;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // Track cursor movement
    function handlePointer(event: PointerEvent) {
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();

      mouse.x = (event.clientX - rect.left) / rect.width - 0.5;
      mouse.y = (event.clientY - rect.top) / rect.height - 0.5;
    }

    function resetPointer() {
      mouse.x = 0;
      mouse.y = 0;
    }

    // Animation engine
    function draw() {
      if (!ctx) return;

      ctx.clearRect(0, 0, width, height);

      angle += 0.004;

      const cx = width / 2;
      const cy = height / 2;
      const radius = Math.min(width, height) * 0.32;

      const rotation = angle + mouse.x * 1.5;
      const tilt = mouse.y * 0.8;

      // Draw orbital rings
      ctx.strokeStyle = "rgba(24, 26, 23, 0.18)";
      ctx.lineWidth = 0.7;

      for (let i = 0; i < 3; i++) {
        ctx.beginPath();

        ctx.ellipse(
          cx,
          cy,
          radius * 1.4,
          radius * 0.45,
          angle * 0.2 + i * Math.PI / 3,
          0,
          Math.PI * 2
        );

        ctx.stroke();
      }

      // Draw individual particles
      particles.forEach((particle, i) => {
        const x =
          particle.x * Math.cos(rotation) -
          particle.z * Math.sin(rotation);

        const z =
          particle.x * Math.sin(rotation) +
          particle.z * Math.cos(rotation);

        const y =
          particle.y * Math.cos(tilt) -
          z * Math.sin(tilt);

        const depth =
          particle.y * Math.sin(tilt) +
          z * Math.cos(tilt);

        const wave =
          1 +
          0.07 *
            Math.sin(
              particle.y * 12 +
              angle * 5 +
              modeRef.current * 2
            );

        const px = cx + x * radius * wave;
        const py = cy + y * radius * wave;

        ctx.globalAlpha = 0.2 + (depth + 1) * 0.38;

        const highlighted =
          modeRef.current === 1
            ? i % 4 === 0
            : i % 13 === 0;

        ctx.fillStyle = highlighted
          ? modeRef.current === 2
            ? "#ff6433"
            : "#789900"
          : "#181a17";

        ctx.beginPath();

        ctx.arc(
          px,
          py,
          0.7 + Math.max(0, depth) * 1.3,
          0,
          Math.PI * 2
        );

        ctx.fill();
      });

      ctx.globalAlpha = 1;

      frame = requestAnimationFrame(draw);
    }

    const observer = new ResizeObserver(resize);

    observer.observe(canvas);

    canvas.addEventListener("pointermove", handlePointer);
    canvas.addEventListener("pointerleave", resetPointer);

    resize();
    draw();

    // Release resources when component unmounts
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();

      canvas.removeEventListener("pointermove", handlePointer);
      canvas.removeEventListener("pointerleave", resetPointer);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full"
      aria-hidden="true"
    />
  );
}
