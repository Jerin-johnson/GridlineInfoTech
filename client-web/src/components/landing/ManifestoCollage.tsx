"use client";

import { useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ArrowUpRight } from "lucide-react";
import { HOMEPAGE_EDITORIAL } from "@/config/home-page";

interface OrbitCoords {
  left: string;
  top: string;
  depth: number;
}

function getOrbitCoords(index: number, total: number): OrbitCoords {
  // Start at 12 o'clock (-90deg) and distribute evenly clockwise around an ellipse
  const angleDeg = -90 + (360 / total) * index;
  const rad = (angleDeg * Math.PI) / 180;
  const rx = 38.5;
  const ry = 37.5;

  const x = 50 + rx * Math.cos(rad);
  const y = 50 + ry * Math.sin(rad);
  const depth = Math.round(Math.sin(rad) * 24);

  return {
    left: `${x.toFixed(2)}%`,
    top: `${y.toFixed(2)}%`,
    depth,
  };
}

export function ManifestoCollage() {
  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // 1. Circular staggered entrance for the orbital vehicle tiles
        gsap.fromTo(
          ".orbit-tile",
          { y: 28, opacity: 0, scale: 0.82 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            stagger: 0.06,
            duration: 0.85,
            ease: "power3.out",
            scrollTrigger: {
              trigger: sectionRef.current,
              start: "top 72%",
              once: true,
            },
          },
        );

        // 2. Crisp masked headline reveal + crimson hairline
        const headlineTl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 68%",
            once: true,
          },
        });

        headlineTl
          .fromTo(
            ".manifesto-overline",
            { y: 12, opacity: 0 },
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
            { scaleX: 1, duration: 0.75, ease: "power3.inOut" },
            0.28,
          );

        // 3. Slow architectural rotation on the outer telemetry ring
        gsap.to(".orbit-ring-slow", {
          rotation: 360,
          duration: 110,
          repeat: -1,
          ease: "none",
        });

        // 4. Multi-plane scroll parallax on orbital tiles
        const tiles = gsap.utils.toArray<HTMLElement>(".orbit-tile");
        tiles.forEach((tile) => {
          const depth = Number(tile.dataset.depth ?? 0);
          if (!depth) return;
          gsap.fromTo(
            tile,
            { yPercent: depth * -0.45 },
            {
              yPercent: depth * 0.45,
              ease: "none",
              scrollTrigger: {
                trigger: sectionRef.current,
                start: "top bottom",
                end: "bottom top",
                scrub: 0.9,
              },
            },
          );
        });
      });
    },
    { scope: sectionRef },
  );

  const { manifesto } = HOMEPAGE_EDITORIAL;
  const totalTiles = manifesto.tiles.length;

  return (
    <section
      ref={sectionRef}
      className="relative min-h-[96vh] w-full bg-[#080808] bg-noise flex flex-col items-center justify-center px-6 py-24 md:py-32 overflow-hidden border-t border-white/10"
    >
      {/* Subtle radial stage glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(52%_46%_at_50%_50%,rgba(200,30,30,0.09),transparent_72%)]"
      />

      {/* Desktop Orbital Stage (Circular / Elliptical Halo Around the Manifesto) */}
      <div className="hidden md:block absolute inset-0 max-w-7xl mx-auto pointer-events-none">
        {/* Precision orbital guide rings */}
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[77%] h-[75%] rounded-full border border-white/[0.05]"
        />
        <div
          aria-hidden="true"
          className="orbit-ring-slow absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[82%] h-[80%] rounded-full border border-dashed border-white/[0.04]"
        />

        {manifesto.tiles.map((tile, idx) => {
          const coords = getOrbitCoords(idx, totalTiles);
          const indexLabel = String(idx + 1).padStart(2, "0");

          return (
            <div
              key={tile.label}
              style={{ left: coords.left, top: coords.top }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 w-36 lg:w-44 xl:w-48 aspect-[4/3] z-[2] hover:z-30"
            >
              <div
                data-depth={coords.depth}
                className="orbit-tile w-full h-full"
              >
                <Link
                  href={`/shop?category=${tile.slug}`}
                  className="group relative block w-full h-full overflow-hidden border border-white/12 bg-[#0D0D0F] shadow-[0_24px_60px_rgba(0,0,0,0.85)] transition-all duration-500 hover:scale-[1.06] hover:border-[#C81E1E]/70 hover:shadow-[0_24px_70px_rgba(200,30,30,0.22)]"
                >
                  <img
                    src={tile.image}
                    alt={tile.label}
                    className="w-full h-full object-cover brightness-[0.7] saturate-[0.9] group-hover:scale-105 group-hover:brightness-100 group-hover:saturate-100 transition-all duration-700 ease-out"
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
            </div>
          );
        })}
      </div>

      {/* Centered Editorial Manifesto */}
      <div className="relative z-10 text-center max-w-xl lg:max-w-2xl mx-auto px-4 py-6 pointer-events-none">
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
      <div className="md:hidden relative z-10 mt-10 w-full max-w-md grid grid-cols-2 gap-3">
        {manifesto.tiles.map((tile, idx) => {
          const indexLabel = String(idx + 1).padStart(2, "0");

          return (
            <Link
              key={tile.label}
              href={`/shop?category=${tile.slug}`}
              className="group relative aspect-[4/3] overflow-hidden border border-white/12 bg-[#0D0D0F] shadow-[0_16px_40px_rgba(0,0,0,0.8)]"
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
