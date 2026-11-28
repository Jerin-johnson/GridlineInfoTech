"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { HOMEPAGE_EDITORIAL } from "@/config/home-page";

interface OrbitPosition {
  left: string;
  top: string;
}

const ORBIT_CX = 0.5;
const ORBIT_CY = 0.52;
const ORBIT_RX = 0.34;
const ORBIT_RY = 0.29;

function getOrbitPosition(index: number, total: number): OrbitPosition {
  const angleDeg = -90 + (360 / total) * index;
  const rad = (angleDeg * Math.PI) / 180;
  const x = (ORBIT_CX + ORBIT_RX * Math.cos(rad)) * 100;
  const y = (ORBIT_CY + ORBIT_RY * Math.sin(rad)) * 100;

  return {
    left: `${x.toFixed(2)}%`,
    top: `${y.toFixed(2)}%`,
  };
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

      // Desktop: Text reveals first, pinned scroll sweeps 12 larger overlapping cars
      // in pure GPU translate3d circular motion with zero layout thrashing.
      mm.add("(min-width: 768px) and (prefers-reduced-motion: no-preference)", () => {
        const stageEl = stageRef.current;
        const tiles = tileWrapRefs.current.filter(
          (el): el is HTMLDivElement => el !== null,
        );
        const total = tiles.length;
        if (!stageEl || total === 0) return;

        // 1. Headline reveals FIRST on a clean dark stage
        const headlineTl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 72%",
            once: true,
          },
        });

        headlineTl
          .fromTo(
            ".manifesto-overline",
            { y: 14, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.5, ease: "power2.out" },
            0,
          )
          .fromTo(
            ".manifesto-line",
            { yPercent: 108, opacity: 0 },
            {
              yPercent: 0,
              opacity: 1,
              stagger: 0.12,
              duration: 0.85,
              ease: "power3.out",
            },
            0.08,
          )
          .fromTo(
            ".manifesto-rule",
            { scaleX: 0 },
            { scaleX: 1, duration: 0.7, ease: "power3.inOut" },
            0.3,
          );

        // Cache stage & card pixel dimensions so scroll frames do zero DOM reads
        let stageW = stageEl.clientWidth;
        let stageH = stageEl.clientHeight;
        let halfCardW = (tiles[0]?.offsetWidth ?? 160) * 0.5;
        let halfCardH = (tiles[0]?.offsetHeight ?? 120) * 0.5;

        const measureStage = () => {
          stageW = stageEl.clientWidth;
          stageH = stageEl.clientHeight;
          halfCardW = (tiles[0]?.offsetWidth ?? 160) * 0.5;
          halfCardH = (tiles[0]?.offsetHeight ?? 120) * 0.5;
        };

        const tileProgress = new Array<number>(total).fill(0);
        let scrollSpinDeg = 0;
        let idleSpinDeg = 0;
        let speedFactor = 1;
        let isSectionVisible = false;

        // Precompute constants per tile
        const targetAngles = tiles.map((_, i) => -90 + (360 / total) * i);
        const startAngles = targetAngles.map((a) => a - 70);

        const renderOrbit = () => {
          const totalSpin = scrollSpinDeg + idleSpinDeg;
          const cx = stageW * ORBIT_CX - halfCardW;
          const cy = stageH * ORBIT_CY - halfCardH;
          const rx = stageW * ORBIT_RX;
          const ry = stageH * ORBIT_RY;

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

        // 2. Snappy Pinned ScrollTrigger timeline
        const scrollState = { progress: 0 };

        const orbitTl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: "+=120%",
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

      // Mobile / Tablet: Text reveals first, then 2-column / 3-column grid animates smoothly
      mm.add("(max-width: 767px) and (prefers-reduced-motion: no-preference)", () => {
        const mobileTl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 80%",
            once: true,
          },
        });

        mobileTl
          .fromTo(
            ".manifesto-overline",
            { y: 12, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.45,
              ease: "power2.out",
              force3D: true,
            },
            0,
          )
          .fromTo(
            ".manifesto-line",
            { yPercent: 100, opacity: 0 },
            {
              yPercent: 0,
              opacity: 1,
              stagger: 0.1,
              duration: 0.65,
              ease: "power3.out",
              force3D: true,
              clearProps: "transform",
            },
            0.06,
          )
          .fromTo(
            ".manifesto-rule",
            { scaleX: 0 },
            { scaleX: 1, duration: 0.55, ease: "power2.inOut" },
            0.22,
          );

        gsap.fromTo(
          ".mobile-orbit-tile",
          { y: 18, scale: 0.94, opacity: 0 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            stagger: 0.045,
            duration: 0.55,
            ease: "power2.out",
            force3D: true,
            clearProps: "transform",
            scrollTrigger: {
              trigger: ".mobile-orbit-grid",
              start: "top 88%",
              once: true,
            },
          },
        );
      });
    },
    { scope: sectionRef },
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (!sectionRef.current || !spotlightRef.current) return;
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
      className="relative isolate min-h-fit md:h-screen md:min-h-[700px] w-full bg-[#080808] bg-noise flex flex-col items-center justify-center px-4 sm:px-6 py-16 md:py-0 overflow-hidden border-t border-white/10"
    >
      {/* Subtle radial stage glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_44%_at_50%_52%,rgba(200,30,30,0.08),transparent_72%)]"
      />

      {/* Interactive mouse-tracking spotlight */}
      <div
        ref={spotlightRef}
        aria-hidden="true"
        className="pointer-events-none hidden md:block absolute inset-0"
      />

      {/* Desktop 12-Car Overlapping Orbital Stage */}
      <div
        ref={stageRef}
        className="hidden md:block absolute inset-0 max-w-7xl mx-auto pointer-events-none"
      >
        {/* Precision orbital guide rings centered at (50%, 52%) */}
        <div
          aria-hidden="true"
          style={{ left: "50%", top: "52%" }}
          className="orbit-guide-ring absolute -translate-x-1/2 -translate-y-1/2 w-[68%] h-[58%] rounded-full border border-white/[0.06]"
        />
        <div
          aria-hidden="true"
          style={{ left: "50%", top: "52%" }}
          className="orbit-guide-ring absolute -translate-x-1/2 -translate-y-1/2 w-[75%] h-[65%] rounded-full border border-dashed border-white/[0.04]"
        />

        {manifesto.tiles.map((tile, idx) => {
          const restPos = getOrbitPosition(idx, totalTiles);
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
              className={`pointer-events-auto absolute w-36 lg:w-44 xl:w-52 aspect-[4/3] ${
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
                      : "border-white/12 shadow-xl opacity-100"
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
                      : "brightness-[0.46] saturate-[0.75]"
                  }`}
                />
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent transition-opacity duration-300 ${
                    isHovered ? "opacity-30" : "opacity-100"
                  }`}
                />
                <div className="absolute inset-x-0 bottom-0 p-2 lg:p-2.5 flex items-center justify-between gap-1.5">
                  <span
                    className={`text-[8px] lg:text-[9px] tracking-[0.18em] uppercase transition-colors truncate ${
                      isHovered ? "text-white font-medium" : "text-zinc-300"
                    }`}
                  >
                    <span className="text-[#C81E1E] mr-1 tabular-nums">
                      {indexLabel}
                    </span>
                    {tile.label}
                  </span>
                  <ArrowUpRight
                    className={`w-3 h-3 text-white shrink-0 transition-[opacity,transform] duration-300 ${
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

      {/* Centered Editorial Manifesto (Appears First, In Front of Overlapping Halo) */}
      <div className="manifesto-centerpiece relative z-20 md:translate-y-[2%] text-center max-w-3xl mx-auto px-6 py-8 pointer-events-none">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(closest-side,rgba(8,8,8,0.88)_45%,transparent_100%)]"
        />
        <p className="manifesto-overline text-[10px] tracking-[0.3em] uppercase text-[#C81E1E] mb-4">
          The Atelier Ethos
        </p>
        <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl xl:text-[3.25rem] font-light leading-[1.12] tracking-tight text-[#F5F5F3] drop-shadow-[0_10px_28px_rgba(0,0,0,0.98)]">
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
          className="manifesto-rule mx-auto mt-6 h-px w-24 bg-gradient-to-r from-transparent via-[#C81E1E] to-transparent origin-center"
        />
      </div>

      {/* Mobile & Tablet Grid Fallback (12 Vehicles in Responsive 2/3-Column Grid) */}
      <div className="mobile-orbit-grid md:hidden relative z-10 mt-8 w-full max-w-lg grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
        {manifesto.tiles.map((tile, idx) => {
          const indexLabel = String(idx + 1).padStart(2, "0");

          return (
            <Link
              key={tile.label}
              href={`/shop?category=${tile.slug}`}
              className="mobile-orbit-tile group relative aspect-[4/3] overflow-hidden border border-white/12 bg-[#0D0D0F] shadow-lg active:scale-[0.98] active:border-[#C81E1E] transition-transform duration-200"
            >
              <img
                src={tile.image}
                alt={tile.label}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover brightness-[0.75] group-hover:brightness-110 transition-all duration-300"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-2 flex items-center justify-between gap-1.5">
                <span className="text-[8px] tracking-[0.18em] uppercase text-zinc-200 truncate">
                  <span className="text-[#C81E1E] mr-1 tabular-nums">
                    {indexLabel}
                  </span>
                  {tile.label}
                </span>
                <ArrowUpRight className="w-2.5 h-2.5 text-zinc-400 shrink-0" />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
