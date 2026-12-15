import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SkillSwap — Exchange Knowledge. Learn Together.",
    short_name: "SkillSwap",
    description:
      "A peer-to-peer skill exchange platform where students teach, learn and exchange time credits instead of money.",
    start_url: "/",
    display: "standalone",
    background_color: "#F5FAF9",
    theme_color: "#247BA0",
    icons: [
      {
        src: "/brand/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
      {
        src: "/brand/skillswap-symbol.webp",
        sizes: "512x512",
        type: "image/webp",
      },
    ],
  };
}
