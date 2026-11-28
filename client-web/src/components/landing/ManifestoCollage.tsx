"use client";

import { useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ArrowUpRight } from "lucide-react";
import { HOMEPAGE_EDITORIAL } from "@/config/home-page";

gsap.registerPlugin(ScrollTrigger);

interface OrbitPosition {
  angleDeg: number;
  left: string;
  top: string;
}

const ORBIT_RX = 38.5;
const ORBIT_RY = 37.5;

function getOrbitPosition(index: number, total: number): OrbitPosition {
  const angleDeg = -90 + (360 / total) * index;
  const rad = (angleDeg * Math.PI) / 180;
  const x = 50 + ORBIT_RX * Math.cos(rad);
  const y = 50 + ORBIT_RY * Math.sin(rad);

  return {
    angleDeg,
    left: `${x.toFixed(2)}%`,
    top: `${y.toFixed(2)}%`,
  };
}

export function ManifestoCollage() {
  const sectionRef = useRef<HTMLElement>(null);
  const tileWrapRefs = useRef<(HTMLDivElement | null)[]>([]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      // Desktop: Text reveals first, then pinned scroll drives smooth circular orbital motion
      mm.add("(min-width: 768px) and (prefers-reduced-motion: no-preference)", () => {
        const tiles = tileWrapRefs.current.filter(
          (el): el is HTMLDivElement => el !== null,
        );
        const total = tiles.length;

        // 1. Headline reveals FIRST as the section enters the viewport (clean dark stage)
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

        // Helper to place a tile along the elliptical orbit at progress p in [0, 1]
        const applyCircularState = (
          el: HTMLDivElement,
          idx: number,
          p: number,
          globalSpinDeg: number,
        ) => {
          const targetAngle = -90 + (360 / total) * idx;
          const startAngle = targetAngle - 68;
          const currentAngle =
            startAngle + (targetAngle - startAngle) * p + globalSpinDeg;
          const rad = (currentAngle * Math.PI) / 180;

          const radiusFactor = 0.36 + 0.64 * p;
          const x = 50 + ORBIT_RX * radiusFactor * Math.cos(rad);
          const y = 50 + ORBIT_RY * radiusFactor * Math.sin(rad);
          const scale = 0.52 + 0.48 * p;
          const opacity = Math.min(1, p * 1.45);

          el.style.left = `${x.toFixed(2)}%`;
          el.style.top = `${y.toFixed(2)}%`;
          el.style.opacity = opacity.toFixed(3);
          el.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(3)})`;
        };

        // Initialize tiles tucked behind center (invisible until scroll sweeps them out)
        tiles.forEach((el, idx) => applyCircularState(el, idx, 0, 0));

        gsap.set(".orbit-guide-ring", { opacity: 0, scale: 0.72 });

        // 2. Pinned ScrollTrigger timeline: guides expand + cards sweep smoothly in circular motion
        const scrollState = { progress: 0 };

        const orbitTl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: "+=145%",
            pin: true,
            scrub: 1.15,
            anticipatePin: 1,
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
                // Gentle continuous clockwise orbital drift during final third
                const globalSpin =
                  master > 0.72 ? ((master - 0.72) / 0.28) * 14 : 0;

                tiles.forEach((el, idx) => {
                  // Stagger each tile's circular sweep across [0, 0.78]
                  const delay = (idx / Math.max(1, total - 1)) * 0.24;
                  const span = 0.56;
                  const raw = Math.max(0, Math.min(1, (master - delay) / span));
                  // Smooth cubic ease-out per tile
                  const eased = 1 - Math.pow(1 - raw, 3);
                  applyCircularState(el, idx, eased, globalSpin);
                });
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
      });

      // Mobile / Tablet: Text reveals first, then 2-column grid fades up cleanly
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
            stagger: 0.06,
            duration: 0.65,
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

  const { manifesto } = HOMEPAGE_EDITORIAL;
  const totalTiles = manifesto.tiles.length;

  return (
    <section
      ref={sectionRef}
      className="relative min-h-[90vh] md:h-screen md:min-h-[680px] w-full bg-[#080808] bg-noise flex flex-col items-center justify-center px-6 py-20 md:py-0 overflow-hidden border-t border-white/10"
    >
      {/* Subtle radial stage glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(52%_46%_at_50%_50%,rgba(200,30,30,0.09),transparent_72%)]"
      />

      {/* Desktop Orbital Stage */}
      <div className="hidden md:block absolute inset-0 max-w-7xl mx-auto pointer-events-none">
        {/* Precision orbital guide rings */}
        <div
          aria-hidden="true"
          className="orbit-guide-ring absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[77%] h-[75%] rounded-full border border-white/[0.06]"
        />
        <div
          aria-hidden="true"
          className="orbit-guide-ring absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[83%] h-[81%] rounded-full border border-dashed border-white/[0.04]"
        />

        {manifesto.tiles.map((tile, idx) => {
          const restPos = getOrbitPosition(idx, totalTiles);
          const indexLabel = String(idx + 1).padStart(2, "0");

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
              className="pointer-events-auto absolute w-36 lg:w-44 xl:w-48 aspect-[4/3] z-[2] hover:z-30 will-change-transform"
            >
              <Link
                href={`/shop?category=${tile.slug}`}
                className="group relative block w-full h-full overflow-hidden border border-white/12 bg-[#0D0D0F] shadow-[0_24px_60px_rgba(0,0,0,0.85)] transition-all duration-500 hover:scale-[1.06] hover:border-[#C81E1E]/70 hover:shadow-[0_24px_70px_rgba(200,30,30,0.22)]"
              >
                <img
                  src={tile.image}
                  alt={tile.label}
                  className="w-full h-full object-cover brightness-[0.72] saturate-[0.9] group-hover:scale-105 group-hover:brightness-100 group-hover:saturate-100 transition-all duration-700 ease-out"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 p-2.5 flex items-center justify-between gap-2">
                  <span className="text-[9px] tracking-[0.2em] uppercase text-zinc-200 group-hover:text-white transition-colors truncate">
                    <span className="text-[#C81E1E] mr-1.5 tabular-nums">
                      {indexLabel}
                    </span>
                    {tile.label}
                  </span>
                  <ArrowUpRight className="w-3 h-3 text-zinc-400 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-hover:text-white transition-all duration-300 shrink-0" />
                </div>
              </Link>
            </div>
          );
        })}
      </div>

      {/* Centered Editorial Manifesto (Appears First) */}
      <div className="manifesto-centerpiece relative z-10 text-center max-w-xl lg:max-w-2xl mx-auto px-4 py-6 pointer-events-none">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 rounded-full bg-[#080808]/75 blur-2xl"
        />
        <p className="manifesto-overline text-[10px] tracking-[0.3em] uppercase text-[#C81E1E] mb-4">
          The Atelier Ethos
        </p>
        <h2 className="font-serif text-3xl sm:text-5xl lg:text-6xl font-light leading-[1.08] tracking-tight text-[#F5F5F3] drop-shadow-[0_12px_32px_rgba(0,0,0,0.95)]">
          <span className="block overflow-hidden py-[0.06em] -my-[0.06em]">
            <span className="manifesto-line block">{manifesto.line1}</span>
          </span>
          <span className="block overflow-hidden py-[0.06em] -my-[0.06em]">
            <span className="manifesto-line block">{manifesto.line2}</span>
          </span>
        </h2>
        <div
          aria-hidden="true"
          className="manifesto-rule mx-auto mt-6 h-px w-24 bg-gradient-to-r from-transparent via-[#C81E1E] to-transparent origin-center"
        />
      </div>

      {/* Mobile & Tablet Grid Fallback */}
      <div className="mobile-orbit-grid md:hidden relative z-10 mt-10 w-full max-w-md grid grid-cols-2 gap-3">
        {manifesto.tiles.map((tile, idx) => {
          const indexLabel = String(idx + 1).padStart(2, "0");

          return (
            <Link
              key={tile.label}
              href={`/shop?category=${tile.slug}`}
              className="mobile-orbit-tile group relative aspect-[4/3] overflow-hidden border border-white/12 bg-[#0D0D0F] shadow-[0_16px_40px_rgba(0,0,0,0.8)]"
            >
              <img
                src={tile.image}
                alt={tile.label}
                className="w-full h-full object-cover brightness-[0.75]"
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
