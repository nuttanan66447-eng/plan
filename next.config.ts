import type { NextConfig } from "next";

const supabaseHost = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  // the FBX → GLB studio is a self-contained page in /public
  rewrites: async () => [{ source: "/studio", destination: "/studio-app.html" }],
  images: {
    formats: ["image/avif", "image/webp"],
    // plan photos uploaded from /admin live in the public "plan-images" Storage bucket
    remotePatterns: supabaseHost ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }] : [],
  },
};

export default nextConfig;
