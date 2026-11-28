"use client";

import { useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ArrowUpRight } from "lucide-react";
import { HOMEPAGE_EDITORIAL } from "@/config/home-page";

const TILE_LAYOUTS = [
  {
    position: "left-[4%] md:left-[6%] top-[12%] w-36 sm:w-44 md:w-56",
    depth: -36,
    zIndex: "z-[2]",
  },
  {
    position:
      "left-[25%] md:left-[28%] top-[7%] w-40 sm:w-48 md:w-64 hidden sm:block",
    depth: -18,
    zIndex: "z-[1]",
  },
  {
    position: "right-[5%] md:right-[7%] top-[11%] w-40 sm:w-52 md:w-64",
    depth: -44,
    zIndex: "z-[2]",
  },
  {
    position: "left-[7%] md:left-[12%] bottom-[10%] w-40 sm:w-52 md:w-60",
    depth: 28,
    zIndex: "z-[3]",
  },
  {
    position: "right-[6%] md:right-[11%] bottom-[9%] w-36 sm:w-48 md:w-60",
    depth: 38,
    zIndex: "z-[3]",
  },
] as const;

export function ManifestoCollage() {
  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // 1. Staggered entrance for the surrounding editorial tiles
        gsap.fromTo(
          ".cascade-tile",
          { y: 64, opacity: 0, scale: 0.92 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            stagger: 0.08,
            duration: 0.9,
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

        // 3. Multi-plane scroll parallax on inner image frames
        const tiles = gsap.utils.toArray<HTMLElement>(".cascade-tile");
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

  return (
    <section
      ref={sectionRef}
      className="relative min-h-[92vh] w-full bg-[#080808] bg-noise flex items-center justify-center px-6 py-32 overflow-hidden border-t border-white/10"
    >
      {/* Subtle radial stage glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_45%_at_50%_50%,rgba(200,30,30,0.08),transparent_70%)]"
      />

      {/* Cascading Depth Tiles Framing the Headline */}
      <div className="absolute inset-0 max-w-7xl mx-auto pointer-events-none md:pointer-events-auto">
        {manifesto.tiles.map((tile, idx) => {
          const layout = TILE_LAYOUTS[idx] ?? TILE_LAYOUTS[0];
          const indexLabel = String(idx + 1).padStart(2, "0");

          return (
            <Link
              key={tile.label}
              href={`/shop?category=${tile.slug}`}
              data-depth={layout.depth}
              className={`cascade-tile group absolute aspect-[4/3] overflow-hidden border border-white/12 bg-[#0D0D0F] shadow-[0_24px_60px_rgba(0,0,0,0.85)] transition-colors duration-500 hover:border-[#C81E1E]/60 ${layout.position} ${layout.zIndex}`}
            >
              <img
                src={tile.image}
                alt={tile.label}
                className="w-full h-full object-cover brightness-[0.68] saturate-[0.9] group-hover:scale-105 group-hover:brightness-95 group-hover:saturate-100 transition-all duration-700 ease-out"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-2.5 flex items-center justify-between gap-2">
                <span className="text-[9px] tracking-[0.22em] uppercase text-zinc-200 group-hover:text-white transition-colors">
                  <span className="text-[#C81E1E] mr-1.5 tabular-nums">
                    {indexLabel}
                  </span>
                  {tile.label}
                </span>
                <ArrowUpRight className="w-3 h-3 text-zinc-400 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-hover:text-white transition-all duration-300 shrink-0" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Soft center vignette for crisp headline contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative z-[4] flex items-center justify-center"
      />

      {/* Centered Editorial Manifesto */}
      <div className="relative z-10 text-center max-w-4xl mx-auto px-4 py-8 pointer-events-none">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 rounded-full bg-[#080808]/65 blur-2xl"
        />
        <p className="manifesto-overline text-[10px] tracking-[0.3em] uppercase text-[#C81E1E] mb-5">
          The Atelier Ethos
        </p>
        <h2 className="font-serif text-4xl sm:text-6xl md:text-7xl font-light leading-[1.06] tracking-tight text-[#F5F5F3] drop-shadow-[0_12px_32px_rgba(0,0,0,0.95)]">
          <span className="block overflow-hidden py-[0.06em] -my-[0.06em]">
            <span className="manifesto-line block">{manifesto.line1}</span>
          </span>
          <span className="block overflow-hidden py-[0.06em] -my-[0.06em]">
            <span className="manifesto-line block">{manifesto.line2}</span>
          </span>
        </h2>
        <div
          aria-hidden="true"
          className="manifesto-rule mx-auto mt-7 h-px w-24 bg-gradient-to-r from-transparent via-[#C81E1E] to-transparent origin-center"
        />
      </div>
    </section>
  );
}
