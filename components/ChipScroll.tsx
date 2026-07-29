"use client";

import {
  motion,
  useScroll,
  useTransform,
  useMotionValueEvent,
  type MotionValue,
} from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";

const FRAME_DIR = "/sequence";
const DEFAULT_BG = "#050505";
const LOAD_BATCH_SIZE = 24;

/** Decoded image cache — avoids re-fetching during preload. */
const imageCache = new Map<string, HTMLImageElement>();

/** 1-based frame number → /sequence/ezgif-frame-001.png, ezgif-frame-002.png, … */
function getFramePath(frameNumber: number): string {
  return `${FRAME_DIR}/ezgif-frame-${String(frameNumber).padStart(3, "0")}.png`;
}

async function frameExists(path: string): Promise<boolean> {
  try {
    const res = await fetch(path, { method: "HEAD" });
    return res.ok;
  } catch {
    return false;
  }
}

/** Discover frames 001, 002, … until the next file is missing. */
async function discoverFramePaths(): Promise<string[]> {
  const paths: string[] = [];
  let startFrame = 1;

  while (true) {
    const batch = Array.from({ length: LOAD_BATCH_SIZE }, (_, i) => startFrame + i);
    const checks = await Promise.all(
      batch.map(async (frame) => ({
        frame,
        path: getFramePath(frame),
        exists: await frameExists(getFramePath(frame)),
      })),
    );

    let hitMissing = false;
    for (const { path, exists } of checks) {
      if (!exists) {
        hitMissing = true;
        break;
      }
      paths.push(path);
    }

    if (hitMissing) break;
    startFrame += LOAD_BATCH_SIZE;
  }

  return paths;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(src);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      img
        .decode()
        .then(() => {
          imageCache.set(src, img);
          resolve(img);
        })
        .catch(() => {
          imageCache.set(src, img);
          resolve(img);
        });
    };
    img.onerror = () => reject(new Error(`Failed to load: ${src}`));
    img.src = src;
  });
}

/** Preload frames in parallel batches to avoid network/memory spikes. */
async function preloadImages(
  paths: string[],
  onProgress?: (loaded: number, total: number) => void,
): Promise<HTMLImageElement[]> {
  const images: HTMLImageElement[] = new Array(paths.length);
  const total = paths.length;

  for (let i = 0; i < total; i += LOAD_BATCH_SIZE) {
    const batchPaths = paths.slice(i, i + LOAD_BATCH_SIZE);
    const batchImages = await Promise.all(batchPaths.map(loadImage));
    batchImages.forEach((img, j) => {
      images[i + j] = img;
    });
    onProgress?.(Math.min(i + LOAD_BATCH_SIZE, total), total);
  }

  return images;
}

function sampleBackgroundColor(img: HTMLImageElement): string {
  const sample = document.createElement("canvas");
  sample.width = 1;
  sample.height = 1;
  const ctx = sample.getContext("2d");
  if (!ctx) return DEFAULT_BG;

  ctx.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  const hex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/** Cover-fit dimensions — fills viewport, preserves aspect ratio, crops overflow. */
function getCoverRect(
  cw: number,
  ch: number,
  iw: number,
  ih: number,
): { dx: number; dy: number; dw: number; dh: number } {
  const scale = Math.max(cw / iw, ch / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  return { dx: (cw - dw) / 2, dy: (ch - dh) / 2, dw, dh };
}

function drawFrame(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  bgColor: string,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const { width: cw, height: ch } = canvas.getBoundingClientRect();

  if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
    canvas.width = cw * dpr;
    canvas.height = ch * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, cw, ch);

  const { dx, dy, dw, dh } = getCoverRect(
    cw,
    ch,
    img.naturalWidth,
    img.naturalHeight,
  );

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, dx, dy, dw, dh);
}

function fadeRange(
  progress: number,
  enterStart: number,
  enterEnd: number,
  exitStart: number,
  exitEnd: number,
): number {
  if (progress < enterStart || progress > exitEnd) return 0;
  if (progress < enterEnd) {
    const t = (progress - enterStart) / (enterEnd - enterStart);
    return easeOutCubic(t);
  }
  if (progress <= exitStart) return 1;
  const t = (progress - exitStart) / (exitEnd - exitStart);
  return 1 - easeOutCubic(t);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

interface StorySectionProps {
  scrollYProgress: MotionValue<number>;
  enterStart: number;
  enterEnd: number;
  exitStart: number;
  exitEnd: number;
  align: "left" | "center" | "right";
  children: React.ReactNode;
}

function StorySection({
  scrollYProgress,
  enterStart,
  enterEnd,
  exitStart,
  exitEnd,
  align,
  children,
}: StorySectionProps) {
  const opacity = useTransform(scrollYProgress, (p) =>
    fadeRange(p, enterStart, enterEnd, exitStart, exitEnd),
  );
  const y = useTransform(opacity, (o) => (1 - o) * 24);

  const alignClass =
    align === "left"
      ? "items-start text-left pl-6 sm:pl-12 md:pl-20"
      : align === "right"
        ? "items-end text-right pr-6 sm:pr-12 md:pr-20"
        : "items-center text-center px-6";

  return (
    <motion.div
      className={`pointer-events-none absolute inset-0 flex flex-col justify-center ${alignClass}`}
      style={{ opacity, y }}
    >
      {children}
    </motion.div>
  );
}

export default function ChipScroll() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imagesRef = useRef<HTMLImageElement[]>([]);
  const bgColorRef = useRef(DEFAULT_BG);
  const rafRef = useRef<number | null>(null);
  const latestProgressRef = useRef(0);
  const lastDrawnRef = useRef<{
    frameIndex: number;
    width: number;
    height: number;
  } | null>(null);

  const [bgColor, setBgColor] = useState(DEFAULT_BG);
  const [loading, setLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  const renderFrame = useCallback((progress: number, force = false) => {
    const canvas = canvasRef.current;
    const images = imagesRef.current;
    if (!canvas || images.length === 0) return;

    const frameFloat = progress * (images.length - 1);
    const frameIndex = Math.min(
      Math.max(Math.round(frameFloat), 0),
      images.length - 1,
    );

    const { width: cw, height: ch } = canvas.getBoundingClientRect();
    const last = lastDrawnRef.current;

    if (
      !force &&
      last &&
      last.frameIndex === frameIndex &&
      last.width === cw &&
      last.height === ch
    ) {
      return;
    }

    lastDrawnRef.current = { frameIndex, width: cw, height: ch };
    drawFrame(canvas, images[frameIndex], bgColorRef.current);
  }, []);

  useMotionValueEvent(scrollYProgress, "change", (progress) => {
    latestProgressRef.current = progress;
    if (rafRef.current !== null) return;

    rafRef.current = requestAnimationFrame(() => {
      renderFrame(latestProgressRef.current);
      rafRef.current = null;
    });
  });

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const paths = await discoverFramePaths();

        if (cancelled) return;

        if (paths.length === 0) {
          setError(
            "No frames found in /public/sequence. Expected ezgif-frame-001.png, ezgif-frame-002.png, …",
          );
          setLoading(false);
          return;
        }

        const loaded = await preloadImages(paths, (loaded, total) => {
          if (!cancelled) setLoadProgress(Math.round((loaded / total) * 100));
        });

        if (cancelled) return;

        const sampledBg = sampleBackgroundColor(loaded[0]);
        bgColorRef.current = sampledBg;
        imagesRef.current = loaded;
        setBgColor(sampledBg);
        setReady(true);
        setLoading(false);
        renderFrame(scrollYProgress.get(), true);
      } catch {
        if (!cancelled) {
          setError(
            "Failed to load image sequence. Check your /public/sequence folder.",
          );
          setLoading(false);
        }
      }
    }

    init();
    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [renderFrame, scrollYProgress]);

  useEffect(() => {
    let resizeRaf: number | null = null;

    const handleResize = () => {
      if (resizeRaf !== null) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        lastDrawnRef.current = null;
        renderFrame(latestProgressRef.current, true);
        resizeRaf = null;
      });
    };

    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      if (resizeRaf !== null) cancelAnimationFrame(resizeRaf);
    };
  }, [renderFrame]);

  const scrollHintOpacity = useTransform(
    scrollYProgress,
    [0, 0.15, 0.25],
    [1, 1, 0],
  );

  return (
    <section
      ref={containerRef}
      className="relative h-[400vh]"
      style={{ backgroundColor: bgColor }}
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
          aria-label="NeuralCore X1 chip animation"
        />

        {ready && (
          <div className="relative z-10 h-full w-full">
            <StorySection
              scrollYProgress={scrollYProgress}
              enterStart={0}
              enterEnd={0.05}
              exitStart={0.15}
              exitEnd={0.28}
              align="center"
            >
              <h1 className="text-glow max-w-4xl text-4xl font-semibold tracking-tight text-white/90 sm:text-5xl md:text-6xl lg:text-7xl">
                NeuralCore X1.
                <br />
                <span className="text-white/70">The Future of AI.</span>
              </h1>
            </StorySection>

            <StorySection
              scrollYProgress={scrollYProgress}
              enterStart={0.24}
              enterEnd={0.32}
              exitStart={0.42}
              exitEnd={0.52}
              align="left"
            >
              <p className="text-glow-subtle max-w-md text-3xl font-medium tracking-tight text-white/90 sm:text-4xl md:text-5xl">
                256 Billion
                <br />
                Parameters.
              </p>
            </StorySection>

            <StorySection
              scrollYProgress={scrollYProgress}
              enterStart={0.54}
              enterEnd={0.62}
              exitStart={0.72}
              exitEnd={0.82}
              align="right"
            >
              <p className="text-glow-subtle max-w-lg text-3xl font-medium tracking-tight text-white/90 sm:text-4xl md:text-5xl">
                Built for Speed.
                <br />
                Designed for Scale.
              </p>
            </StorySection>

            <StorySection
              scrollYProgress={scrollYProgress}
              enterStart={0.84}
              enterEnd={0.9}
              exitStart={1}
              exitEnd={1}
              align="center"
            >
              <div className="flex flex-col items-center gap-8">
                <p className="text-glow max-w-2xl text-3xl font-semibold tracking-tight text-white/90 sm:text-4xl md:text-5xl">
                  Power Your Next Breakthrough.
                </p>
                <a
                  href="#contact"
                  className="pointer-events-auto group relative overflow-hidden rounded-full border border-white/20 bg-white/5 px-8 py-3.5 text-sm font-medium tracking-wide text-white/90 backdrop-blur-sm transition-all duration-300 hover:border-white/40 hover:bg-white/10 hover:text-white sm:px-10 sm:py-4 sm:text-base"
                >
                  <span className="relative z-10">Pre-order Now</span>
                  <span className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                </a>
              </div>
            </StorySection>
          </div>
        )}

        {loading && (
          <div
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4"
            style={{ backgroundColor: bgColor }}
          >
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/10 border-t-white/70" />
            <p className="text-sm tracking-wide text-white/60">
              Loading NeuralCore X1…
              {loadProgress > 0 && (
                <span className="ml-2 tabular-nums text-white/40">
                  {loadProgress}%
                </span>
              )}
            </p>
          </div>
        )}

        {error && (
          <div
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 px-6 text-center"
            style={{ backgroundColor: bgColor }}
          >
            <p className="text-lg font-medium text-white/90">
              Sequence unavailable
            </p>
            <p className="max-w-md text-sm text-white/60">{error}</p>
          </div>
        )}

        {ready && (
          <motion.div
            className="pointer-events-none absolute bottom-8 left-1/2 z-10 -translate-x-1/2"
            style={{ opacity: scrollHintOpacity }}
          >
            <div className="flex flex-col items-center gap-2 text-white/40">
              <span className="text-xs tracking-[0.2em] uppercase">Scroll</span>
              <motion.span
                animate={{ y: [0, 6, 0] }}
                transition={{
                  repeat: Infinity,
                  duration: 1.6,
                  ease: "easeInOut",
                }}
                className="block h-6 w-px bg-white/30"
              />
            </div>
          </motion.div>
        )}
      </div>
    </section>
  );
}
