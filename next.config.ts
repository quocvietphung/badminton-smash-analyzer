import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  redirects() {
    return [{ source: "/redesign/:path*", destination: "/", permanent: true }];
  },
};

export default nextConfig;
