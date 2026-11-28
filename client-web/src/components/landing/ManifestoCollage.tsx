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

const ORBIT_CX = 50;
const ORBIT_CY = 53;
const ORBIT_RX = 41;
const ORBIT_RY = 34.5;

function getOrbitPosition(index: number, total: number): OrbitPosition {
  const angleDeg = -90 + (360 / total) * index;
  const rad = (angleDeg * Math.PI) / 180;
  const x = ORBIT_CX + ORBIT_RX * Math.cos(rad);
  const y = ORBIT_CY + ORBIT_RY * Math.sin(rad);

  return {
    left: `${x.toFixed(2)}%`,
    top: `${y.toFixed(2)}%`,
  };
}

export function ManifestoCollage() {
  const sectionRef = useRef<HTMLElement>(null);
  const spotlightRef = useRef<HTMLDivElement>(null);
  const tileWrapRefs = useRef<(HTMLDivElement | null)[]>([]);
  const isHoveringTileRef = useRef(false);
  const rafSpotlightRef = useRef<number | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      // Desktop: Text reveals first, pinned scroll sweeps 16 cars in circular motion,
      // and continuous gentle orbit runs ONLY while visible & pauses smoothly on hover.
      mm.add("(min-width: 768px) and (prefers-reduced-motion: no-preference)", () => {
        const tiles = tileWrapRefs.current.filter(
          (el): el is HTMLDivElement => el !== null,
        );
        const total = tiles.length;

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
            { y: 0, opacity: 1, duration: 0.55, ease: "power2.out" },
            0,
          )
          .fromTo(
            ".manifesto-line",
            { yPercent: 108, opacity: 0 },
            {
              yPercent: 0,
              opacity: 1,
              stagger: 0.14,
              duration: 0.9,
              ease: "power3.out",
            },
            0.1,
          )
          .fromTo(
            ".manifesto-rule",
            { scaleX: 0 },
            { scaleX: 1, duration: 0.75, ease: "power3.inOut" },
            0.35,
          );

        const tileProgress = new Array<number>(total).fill(0);
        let scrollSpinDeg = 0;
        let idleSpinDeg = 0;
        let speedFactor = 1;
        let isSectionVisible = false;

        // GPU-only transform positioning (zero layout thrashing)
        const renderOrbit = () => {
          const totalSpin = scrollSpinDeg + idleSpinDeg;
          for (let idx = 0; idx < total; idx++) {
            const el = tiles[idx];
            const p = tileProgress[idx];
            const targetAngle = -90 + (360 / total) * idx;
            const startAngle = targetAngle - 75;
            const currentAngle =
              startAngle + (targetAngle - startAngle) * p + totalSpin;
            const rad = (currentAngle * Math.PI) / 180;

            const radiusFactor = 0.34 + 0.66 * p;
            const x = ORBIT_CX + ORBIT_RX * radiusFactor * Math.cos(rad);
            const y = ORBIT_CY + ORBIT_RY * radiusFactor * Math.sin(rad);
            const scale = 0.48 + 0.52 * p;
            const opacity = Math.min(1, p * 1.5);

            el.style.opacity = opacity.toFixed(3);
            el.style.transform = `translate3d(${x.toFixed(2)}cqw, ${y.toFixed(2)}cqh, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
          }
        };

        // Anchor left/top at 0 so transform handles 100% of orbital placement
        tiles.forEach((el) => {
          el.style.left = "0px";
          el.style.top = "0px";
        });
        renderOrbit();
        gsap.set(".orbit-guide-ring", { opacity: 0, scale: 0.72 });

        // 2. Pinned ScrollTrigger timeline with explicit refreshPriority so downstream pins stay aligned
        const scrollState = { progress: 0 };

        const orbitTl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: "+=145%",
            pin: true,
            scrub: 1.1,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            refreshPriority: 3,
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
              duration: 0.45,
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
                  master > 0.72 ? ((master - 0.72) / 0.28) * 12 : 0;

                for (let idx = 0; idx < total; idx++) {
                  const delay = (idx / Math.max(1, total - 1)) * 0.28;
                  const span = 0.52;
                  const raw = Math.max(0, Math.min(1, (master - delay) / span));
                  tileProgress[idx] = 1 - Math.pow(1 - raw, 3);
                }
                renderOrbit();
              },
            },
            0.05,
          )
          .to(
            ".manifesto-centerpiece",
            {
              scale: 1.03,
              duration: 0.4,
              ease: "power1.out",
            },
            0.65,
          );

        // Ensure downstream ScrollTriggers (PillarsPinned, CategorySplitShowcase) measure after this pin spacer
        const refreshRaf = requestAnimationFrame(() => {
          ScrollTrigger.sort();
          ScrollTrigger.refresh();
        });

        // 3. Continuous circular motion ONLY while section is in viewport; pauses smoothly on hover
        const onTick = (_time: number, deltaTime: number) => {
          if (!isSectionVisible || scrollState.progress < 0.25) return;
          const targetSpeed = isHoveringTileRef.current ? 0 : 1;
          speedFactor += (targetSpeed - speedFactor) * 0.08;
          if (speedFactor < 0.002) return;

          const dt = Math.min(deltaTime, 50) / 1000;
          idleSpinDeg = (idleSpinDeg + dt * 2.2 * speedFactor) % 360;
          renderOrbit();
        };

        gsap.ticker.add(onTick);
        return () => {
          cancelAnimationFrame(refreshRaf);
          gsap.ticker.remove(onTick);
        };
      });

      // Mobile / Tablet: Text reveals first, then 2-column grid fades up
      mm.add("(max-width: 767px) and (prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          ".manifesto-overline, .manifesto-line",
          { y: 20, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            stagger: 0.1,
            duration: 0.7,
            ease: "power3.out",
            scrollTrigger: {
              trigger: sectionRef.current,
              start: "top 78%",
              once: true,
            },
          },
        );

        gsap.fromTo(
          ".mobile-orbit-tile",
          { y: 24, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            stagger: 0.04,
            duration: 0.6,
            ease: "power2.out",
            scrollTrigger: {
              trigger: ".mobile-orbit-grid",
              start: "top 85%",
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
      spotlightRef.current.style.background = `radial-gradient(380px circle at ${x.toFixed(1)}% ${y.toFixed(1)}%, rgba(200, 30, 30, 0.16), transparent 70%)`;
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
      className="relative isolate min-h-[90vh] md:h-screen md:min-h-[700px] w-full bg-[#080808] bg-noise flex flex-col items-center justify-center px-6 py-20 md:py-0 overflow-hidden border-t border-white/10"
    >
      {/* Subtle radial stage glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_44%_at_50%_53%,rgba(200,30,30,0.08),transparent_72%)]"
      />

      {/* Interactive mouse-tracking spotlight */}
      <div
        ref={spotlightRef}
        aria-hidden="true"
        className="pointer-events-none hidden md:block absolute inset-0 transition-opacity duration-500"
      />

      {/* Desktop 16-Car Orbital Stage */}
      <div className="hidden md:block absolute inset-0 max-w-7xl mx-auto pointer-events-none [container-type:size]">
        {/* Precision orbital guide rings centered at (50%, 53%) */}
        <div
          aria-hidden="true"
          style={{ left: `${ORBIT_CX}%`, top: `${ORBIT_CY}%` }}
          className="orbit-guide-ring absolute -translate-x-1/2 -translate-y-1/2 w-[82%] h-[69%] rounded-full border border-white/[0.06]"
        />
        <div
          aria-hidden="true"
          style={{ left: `${ORBIT_CX}%`, top: `${ORBIT_CY}%` }}
          className="orbit-guide-ring absolute -translate-x-1/2 -translate-y-1/2 w-[88%] h-[75%] rounded-full border border-dashed border-white/[0.04]"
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
              className={`pointer-events-auto absolute w-24 lg:w-28 xl:w-32 aspect-[4/3] will-change-transform transition-[z-index] ${
                isHovered ? "z-40" : "z-[2]"
              }`}
            >
              <Link
                href={`/shop?category=${tile.slug}`}
                className={`group relative block w-full h-full overflow-hidden border bg-[#0D0D0F] transition-all duration-300 ease-out ${
                  isHovered
                    ? "scale-[1.28] border-[#C81E1E] shadow-[0_0_48px_rgba(200,30,30,0.42),0_28px_70px_rgba(0,0,0,0.95)] opacity-100"
                    : isDimmed
                      ? "scale-[0.95] border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.8)] opacity-35"
                      : "border-white/12 shadow-[0_20px_50px_rgba(0,0,0,0.85)] opacity-100"
                }`}
              >
                <img
                  src={tile.image}
                  alt={tile.label}
                  loading="eager"
                  decoding="async"
                  className={`w-full h-full object-cover transition-all duration-500 ease-out ${
                    isHovered
                      ? "scale-105 brightness-110 saturate-110 contrast-105"
                      : "brightness-[0.48] saturate-[0.75]"
                  }`}
                />
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent transition-opacity duration-300 ${
                    isHovered ? "opacity-35" : "opacity-100"
                  }`}
                />
                <div className="absolute inset-x-0 bottom-0 p-1.5 lg:p-2 flex items-center justify-between gap-1">
                  <span
                    className={`text-[7.5px] lg:text-[8.5px] tracking-[0.16em] uppercase transition-colors truncate ${
                      isHovered ? "text-white font-medium" : "text-zinc-300"
                    }`}
                  >
                    <span className="text-[#C81E1E] mr-1 tabular-nums">
                      {indexLabel}
                    </span>
                    {tile.label}
                  </span>
                  <ArrowUpRight
                    className={`w-2.5 h-2.5 text-white shrink-0 transition-all duration-300 ${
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

      {/* Centered Editorial Manifesto (Appears First, Sits Cleanly Inside the 16-Car Halo) */}
      <div className="manifesto-centerpiece relative z-10 md:translate-y-[3%] text-center max-w-3xl mx-auto px-4 py-6 pointer-events-none">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 rounded-full bg-[#080808]/80 blur-2xl"
        />
        <p className="manifesto-overline text-[10px] tracking-[0.3em] uppercase text-[#C81E1E] mb-4">
          The Atelier Ethos
        </p>
        <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl xl:text-[3.25rem] font-light leading-[1.12] tracking-tight text-[#F5F5F3] drop-shadow-[0_12px_32px_rgba(0,0,0,0.95)]">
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

      {/* Mobile & Tablet Grid Fallback (16 Vehicles in 2-Column Grid) */}
      <div className="mobile-orbit-grid md:hidden relative z-10 mt-10 w-full max-w-md grid grid-cols-2 gap-3">
        {manifesto.tiles.map((tile, idx) => {
          const indexLabel = String(idx + 1).padStart(2, "0");

          return (
            <Link
              key={tile.label}
              href={`/shop?category=${tile.slug}`}
              className="mobile-orbit-tile group relative aspect-[4/3] overflow-hidden border border-white/12 bg-[#0D0D0F] shadow-[0_16px_40px_rgba(0,0,0,0.8)] active:border-[#C81E1E]"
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
