export const HOMEPAGE_EDITORIAL = {
  brandName: "APEX ATELIER",
  hero: {
    titleLine1: "For Those Who",
    titleLine2: "Refuse Ordinary",
    subtitle:
      "A curated automotive hardware studio built for precision fitment, performance engineering, and verified on-chain checkout.",
    image: "/images/landing/hero.jpg",
  },
  manifesto: {
    line1: "We Don't Modify Vehicles",
    line2: "We Engineer Them For You",
    tiles: [
      {
        label: "Forged Carbon",
        slug: "bodystyling",
        image: "/images/landing/tile-01-carbon.jpg",
      },
      {
        label: "Monoblock Alloys",
        slug: "wheels",
        image: "/images/landing/tile-02-wheels.jpg",
      },
      {
        label: "Titanium Exhaust",
        slug: "exhaust",
        image: "/images/landing/tile-03-exhaust.jpg",
      },
      {
        label: "Alcantara Cockpit",
        slug: "interior",
        image: "/images/landing/tile-04-cockpit.jpg",
      },
      {
        label: "Matrix Lighting",
        slug: "lighting",
        image: "/images/landing/tile-05-lighting.jpg",
      },
      {
        label: "Aero & Downforce",
        slug: "bodystyling",
        image: "/images/landing/tile-06-aero.jpg",
      },
      {
        label: "Track Suspension",
        slug: "suspension",
        image: "/images/landing/tile-07-suspension.jpg",
      },
      {
        label: "Carbon Ceramic",
        slug: "brakes",
        image: "/images/landing/tile-08-ceramic.jpg",
      },
      {
        label: "GT3 Telemetry",
        slug: "interior",
        image: "/images/landing/tile-09-telemetry.jpg",
      },
      {
        label: "Bespoke Diffusers",
        slug: "bodystyling",
        image: "/images/landing/tile-10-diffusers.jpg",
      },
      {
        label: "Forged Magnesium",
        slug: "wheels",
        image: "/images/landing/tile-11-magnesium.jpg",
      },
      {
        label: "Twin-Turbo Intake",
        slug: "exhaust",
        image: "/images/landing/tile-12-intake.jpg",
      },
      {
        label: "Active Rear Wing",
        slug: "bodystyling",
        image: "/images/landing/tile-13-wing.jpg",
      },
      {
        label: "Coilover Dynamics",
        slug: "suspension",
        image: "/images/landing/tile-14-coilover.jpg",
      },
      {
        label: "Dry-Carbon Hood",
        slug: "bodystyling",
        image: "/images/landing/tile-15-hood.jpg",
      },
      {
        label: "Billet Calipers",
        slug: "brakes",
        image: "/images/landing/tile-16-calipers.jpg",
      },
    ],
  },
  approach: {
    heading: "Our Approach\nTo Every Build",
    copy: "Every component is authenticated, fitment-verified, and sourced directly from tier-one motorsport manufacturers.",
    backgroundImage: "/images/landing/approach.jpg",
  },
  pillars: [
    {
      index: "01 / 03",
      title: "Identity",
      description:
        "Every component begins with chassis-specific engineering—precision offsets, OEM mounting tolerances, and zero compromise.",
      ctaLabel: "Verify Fitment",
      ctaHref: "/shop",
      image: "/images/landing/pillar-01.jpg",
    },
    {
      index: "02 / 03",
      title: "Insight",
      description:
        "Aero, acoustics, and unsprung mass are balanced through real telemetry data and wind-tunnel validated aftermarket hardware.",
      ctaLabel: "Explore Engineering",
      ctaHref: "/shop?sort=featured",
      image: "/images/landing/pillar-02.jpg",
    },
    {
      index: "03 / 03",
      title: "Cohesion",
      description:
        "From catalogue discovery to server-verified crypto checkout and live fulfillment tracking, every touchpoint operates in lockstep.",
      ctaLabel: "Start Your Build",
      ctaHref: "/shop",
      image: "/images/landing/pillar-03.jpg",
    },
  ],
  interlude: {
    topWord: "Ordinary",
    bottomWord: "Ends Here",
    subcopy:
      "Complete expressions of craft, intent, and individuality—engineered down to the millimeter.",
    wipeImage: "/images/landing/interlude.jpg",
  },
  footer: {
    overline: "Are You Ready To",
    titleLine1: "Refuse",
    titleLine2: "Ordinary",
    image: "/images/landing/footer.jpg",
  },
} as const;
