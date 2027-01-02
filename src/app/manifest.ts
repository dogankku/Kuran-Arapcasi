import type { MetadataRoute } from "next";
import { BASE_PATH } from "@/lib/asset";

export const dynamic = "force-static";

/** Ana ekrana eklenince uygulama gibi açılması için */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ayet Hafızası: Kur'an Arapçası",
    short_name: "Ayet Hafızası",
    description: "Kur'an Arapçasını harften ayete adım adım öğren.",
    lang: "tr",
    start_url: `${BASE_PATH}/dashboard/`,
    scope: `${BASE_PATH}/`,
    display: "standalone",
    background_color: "#F6EFE0",
    theme_color: "#F6EFE0",
    icons: [
      { src: `${BASE_PATH}/icons/icon-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${BASE_PATH}/icons/icon-512.png`, sizes: "512x512", type: "image/png" },
      { src: `${BASE_PATH}/icons/icon-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
