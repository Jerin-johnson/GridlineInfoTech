"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { HOMEPAGE_EDITORIAL } from "@/config/home-page";

interface OrbitParams {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

function getOrbitParams(width: number): OrbitParams {
  if (width < 768) {
    return { cx: 0.5, cy: 0.54, rx: 0.37, ry: 0.29 };
  }
  return { cx: 0.5, cy: 0.52, rx: 0.34, ry: 0.29 };
}

function getRestOrbitStyle(index: number, total: number) {
  const angleDeg = -90 + (360 / total) * index;
  const rad = (angleDeg * Math.PI) / 180;
  const x = (0.5 + 0.34 * Math.cos(rad)) * 100;
  const y = (0.52 + 0.29 * Math.sin(rad)) * 100;
  return { left: `${x.toFixed(2)}%`, top: `${y.toFixed(2)}%` };
}

export function ManifestoCollage() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const spotlightRef = useRef<HTMLDivElement>(null);
  const tileWrapRefs = useRef<(HTMLDivElement | null)[]>([]);
  const isHoveringTileRef = useRef(false);
  const rafSpotlightRef = useRef<number | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      // Unified responsive circular orbit for both mobile & desktop
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const stageEl = stageRef.current;
        const tiles = tileWrapRefs.current.filter(
          (el): el is HTMLDivElement => el !== null,
        );
        const total = tiles.length;
        if (!stageEl || total === 0) return;

        const isMobile = () => window.innerWidth < 768;

        // 1. Headline reveals FIRST on a clean dark stage
        const headlineTl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 76%",
            once: true,
          },
        });

        headlineTl
          .fromTo(
            ".manifesto-overline",
            { y: 12, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.45, ease: "power2.out", force3D: true },
            0,
          )
          .fromTo(
            ".manifesto-line",
            { yPercent: 105, opacity: 0 },
            {
              yPercent: 0,
              opacity: 1,
              stagger: 0.12,
              duration: 0.8,
              ease: "power3.out",
              force3D: true,
            },
            0.08,
          )
          .fromTo(
            ".manifesto-rule",
            { scaleX: 0 },
            { scaleX: 1, duration: 0.65, ease: "power3.inOut" },
            0.28,
          );

        // Cache stage & card pixel dimensions so scroll frames do zero DOM reads
        let stageW = stageEl.clientWidth;
        let stageH = stageEl.clientHeight;
        let halfCardW = (tiles[0]?.offsetWidth ?? 120) * 0.5;
        let halfCardH = (tiles[0]?.offsetHeight ?? 90) * 0.5;
        let orbit = getOrbitParams(window.innerWidth);

        const measureStage = () => {
          stageW = stageEl.clientWidth;
          stageH = stageEl.clientHeight;
          halfCardW = (tiles[0]?.offsetWidth ?? 120) * 0.5;
          halfCardH = (tiles[0]?.offsetHeight ?? 90) * 0.5;
          orbit = getOrbitParams(window.innerWidth);
        };

        const tileProgress = new Array<number>(total).fill(0);
        let scrollSpinDeg = 0;
        let idleSpinDeg = 0;
        let speedFactor = 1;
        let isSectionVisible = false;

        const targetAngles = tiles.map((_, i) => -90 + (360 / total) * i);
        const startAngles = targetAngles.map((a) => a - 70);

        const renderOrbit = () => {
          const totalSpin = scrollSpinDeg + idleSpinDeg;
          const cx = stageW * orbit.cx - halfCardW;
          const cy = stageH * orbit.cy - halfCardH;
          const rx = stageW * orbit.rx;
          const ry = stageH * orbit.ry;

          for (let idx = 0; idx < total; idx++) {
            const el = tiles[idx];
            const p = tileProgress[idx];
            const angleDeg =
              startAngles[idx] +
              (targetAngles[idx] - startAngles[idx]) * p +
              totalSpin;
            const rad = (angleDeg * Math.PI) / 180;

            const radiusFactor = 0.34 + 0.66 * p;
            const x = cx + rx * radiusFactor * Math.cos(rad);
            const y = cy + ry * radiusFactor * Math.sin(rad);
            const scale = 0.5 + 0.5 * p;
            const opacity = p > 0.66 ? 1 : p * 1.5;

            el.style.opacity = opacity.toFixed(2);
            el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
          }
        };

        tiles.forEach((el) => {
          el.style.left = "0px";
          el.style.top = "0px";
        });
        renderOrbit();
        gsap.set(".orbit-guide-ring", { opacity: 0, scale: 0.76 });

        // 2. Pinned ScrollTrigger circular sweep on both mobile & desktop
        const scrollState = { progress: 0 };

        const orbitTl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: () => (isMobile() ? "+=100%" : "+=120%"),
            pin: true,
            scrub: 0.5,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            refreshPriority: 3,
            onRefresh: () => {
              measureStage();
              renderOrbit();
            },
            onEnter: () => {
              isSectionVisible = true;
            },
            onLeave: () => {
              isSectionVisible = false;
            },
            onEnterBack: () => {
              isSectionVisible = true;
            },
            onLeaveBack: () => {
              isSectionVisible = false;
            },
          },
        });

        orbitTl
          .to(
            ".orbit-guide-ring",
            {
              opacity: 1,
              scale: 1,
              duration: 0.4,
              ease: "power2.out",
            },
            0,
          )
          .to(
            scrollState,
            {
              progress: 1,
              duration: 1,
              ease: "none",
              onUpdate: () => {
                const master = scrollState.progress;
                scrollSpinDeg =
                  master > 0.72 ? ((master - 0.72) / 0.28) * 10 : 0;

                for (let idx = 0; idx < total; idx++) {
                  const delay = (idx / Math.max(1, total - 1)) * 0.26;
                  const span = 0.54;
                  const raw = Math.max(0, Math.min(1, (master - delay) / span));
                  tileProgress[idx] = 1 - Math.pow(1 - raw, 3);
                }
                renderOrbit();
              },
            },
            0.04,
          );

        const refreshRaf = requestAnimationFrame(() => {
          measureStage();
          ScrollTrigger.sort();
          ScrollTrigger.refresh();
        });

        // 3. Gentle continuous orbit when visible & idle; pauses during scroll or hover
        const onTick = (_time: number, deltaTime: number) => {
          if (
            !isSectionVisible ||
            scrollState.progress < 0.3 ||
            ScrollTrigger.isScrolling()
          ) {
            return;
          }
          const targetSpeed = isHoveringTileRef.current ? 0 : 1;
          speedFactor += (targetSpeed - speedFactor) * 0.08;
          if (speedFactor < 0.004) return;

          const dt = Math.min(deltaTime, 50) / 1000;
          idleSpinDeg = (idleSpinDeg + dt * 2.0 * speedFactor) % 360;
          renderOrbit();
        };

        gsap.ticker.add(onTick);
        return () => {
          cancelAnimationFrame(refreshRaf);
          gsap.ticker.remove(onTick);
        };
      });
    },
    { scope: sectionRef },
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (!sectionRef.current || !spotlightRef.current) return;
    if (window.innerWidth < 768) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafSpotlightRef.current !== null) return;
    rafSpotlightRef.current = requestAnimationFrame(() => {
      rafSpotlightRef.current = null;
      if (!sectionRef.current || !spotlightRef.current) return;
      const rect = sectionRef.current.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * 100;
      const y = ((clientY - rect.top) / rect.height) * 100;
      spotlightRef.current.style.background = `radial-gradient(360px circle at ${x.toFixed(1)}% ${y.toFixed(1)}%, rgba(200, 30, 30, 0.15), transparent 70%)`;
    });
  };

  const { manifesto } = HOMEPAGE_EDITORIAL;
  const totalTiles = manifesto.tiles.length;

  return (
    <section
      ref={sectionRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => {
        isHoveringTileRef.current = false;
        setHoveredIdx(null);
      }}
      className="relative isolate h-svh min-h-[620px] md:h-screen md:min-h-[700px] w-full bg-[#080808] bg-noise flex flex-col items-center justify-center px-4 sm:px-6 overflow-hidden border-t border-white/10"
    >
      {/* Subtle radial stage glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_45%_at_50%_53%,rgba(200,30,30,0.08),transparent_72%)]"
      />

      {/* Interactive mouse-tracking spotlight (desktop) */}
      <div
        ref={spotlightRef}
        aria-hidden="true"
        className="pointer-events-none hidden md:block absolute inset-0"
      />

      {/* Responsive 12-Car Overlapping Orbital Stage (Mobile + Desktop) */}
      <div
        ref={stageRef}
        className="absolute inset-0 max-w-7xl mx-auto pointer-events-none"
      >
        {/* Precision orbital guide rings */}
        <div
          aria-hidden="true"
          className="orbit-guide-ring absolute left-1/2 top-[54%] md:top-[52%] -translate-x-1/2 -translate-y-1/2 w-[74%] md:w-[68%] h-[58%] rounded-full border border-white/[0.06]"
        />
        <div
          aria-hidden="true"
          className="orbit-guide-ring absolute left-1/2 top-[54%] md:top-[52%] -translate-x-1/2 -translate-y-1/2 w-[82%] md:w-[75%] h-[65%] rounded-full border border-dashed border-white/[0.04]"
        />

        {manifesto.tiles.map((tile, idx) => {
          const restPos = getRestOrbitStyle(idx, totalTiles);
          const indexLabel = String(idx + 1).padStart(2, "0");
          const isHovered = hoveredIdx === idx;
          const isDimmed = hoveredIdx !== null && !isHovered;

          return (
            <div
              key={tile.label}
              ref={(el) => {
                tileWrapRefs.current[idx] = el;
              }}
              style={{
                left: restPos.left,
                top: restPos.top,
                transform: "translate(-50%, -50%)",
              }}
              onMouseEnter={() => {
                isHoveringTileRef.current = true;
                setHoveredIdx(idx);
              }}
              onMouseLeave={() => {
                isHoveringTileRef.current = false;
                setHoveredIdx(null);
              }}
              className={`pointer-events-auto absolute w-[4.75rem] sm:w-28 md:w-36 lg:w-44 xl:w-52 aspect-[4/3] ${
                isHovered ? "z-40" : idx % 2 === 0 ? "z-[3]" : "z-[2]"
              }`}
            >
              <Link
                href={`/shop?category=${tile.slug}`}
                className={`group relative block w-full h-full overflow-hidden border bg-[#0D0D0F] transition-[transform,border-color,opacity,box-shadow] duration-300 ease-out ${
                  isHovered
                    ? "scale-[1.18] border-[#C81E1E] shadow-[0_0_36px_rgba(200,30,30,0.4),0_20px_50px_rgba(0,0,0,0.9)] opacity-100"
                    : isDimmed
                      ? "scale-[0.96] border-white/10 shadow-lg opacity-35"
                      : "border-white/12 shadow-xl opacity-100 active:scale-[1.08] active:border-[#C81E1E]"
                }`}
              >
                <img
                  src={tile.image}
                  alt={tile.label}
                  loading="eager"
                  decoding="async"
                  className={`w-full h-full object-cover transition-[transform,filter] duration-300 ease-out ${
                    isHovered
                      ? "scale-105 brightness-110 saturate-110 contrast-105"
                      : "brightness-[0.52] md:brightness-[0.46] saturate-[0.75]"
                  }`}
                />
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent transition-opacity duration-300 ${
                    isHovered ? "opacity-30" : "opacity-100"
                  }`}
                />
                <div className="absolute inset-x-0 bottom-0 p-1 sm:p-1.5 lg:p-2.5 flex items-center justify-between gap-1">
                  <span
                    className={`text-[6px] sm:text-[7.5px] md:text-[8px] lg:text-[9px] tracking-[0.12em] sm:tracking-[0.18em] uppercase transition-colors truncate ${
                      isHovered ? "text-white font-medium" : "text-zinc-300"
                    }`}
                  >
                    <span className="text-[#C81E1E] mr-0.5 sm:mr-1 tabular-nums">
                      {indexLabel}
                    </span>
                    <span className="hidden sm:inline">{tile.label}</span>
                  </span>
                  <ArrowUpRight
                    className={`hidden sm:block w-3 h-3 text-white shrink-0 transition-[opacity,transform] duration-300 ${
                      isHovered
                        ? "opacity-100 translate-x-0"
                        : "opacity-0 -translate-x-1"
                    }`}
                  />
                </div>
              </Link>
            </div>
          );
        })}
      </div>

      {/* Centered Editorial Manifesto (Appears First, Inside the Circular Halo on All Screens) */}
      <div className="manifesto-centerpiece relative z-20 translate-y-[4%] md:translate-y-[2%] text-center max-w-[230px] sm:max-w-md md:max-w-3xl mx-auto px-3 sm:px-6 py-4 sm:py-8 pointer-events-none">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(closest-side,rgba(8,8,8,0.9)_48%,transparent_100%)]"
        />
        <p className="manifesto-overline text-[8px] sm:text-[10px] tracking-[0.26em] sm:tracking-[0.3em] uppercase text-[#C81E1E] mb-2 sm:mb-4">
          The Atelier Ethos
        </p>
        <h2 className="font-serif text-[1.45rem] sm:text-4xl lg:text-5xl xl:text-[3.25rem] font-light leading-[1.14] md:leading-[1.12] tracking-tight text-[#F5F5F3] drop-shadow-[0_10px_28px_rgba(0,0,0,0.98)]">
          <span className="block overflow-hidden py-[0.06em] -my-[0.06em]">
            <span className="manifesto-line block md:whitespace-nowrap">
              {manifesto.line1}
            </span>
          </span>
          <span className="block overflow-hidden py-[0.06em] -my-[0.06em]">
            <span className="manifesto-line block md:whitespace-nowrap">
              {manifesto.line2}
            </span>
          </span>
        </h2>
        <div
          aria-hidden="true"
          className="manifesto-rule mx-auto mt-3 sm:mt-6 h-px w-16 sm:w-24 bg-gradient-to-r from-transparent via-[#C81E1E] to-transparent origin-center"
        />
      </div>
    </section>
  );
}
