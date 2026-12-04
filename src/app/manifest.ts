import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SmashLab · Shot Atlas",
    short_name: "SmashLab",
    description: "Local badminton video analysis and frame-by-frame shot review.",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f1ec",
    theme_color: "#f3f1ec",
    orientation: "any",
    icons: [
      {
        src: "/smashlab-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
