import type { Metadata } from "next";
import HatimModule from "@/components/hatim/HatimModule";

export const metadata: Metadata = {
  title: "Kur'an Oku · Ayet Hafızası",
  description: "114 sure: hafız sesini kelime kelime takip et, dokunduğun kelimenin anlamını ve çözümlemesini gör.",
};

export default function HatimPage() {
  return <HatimModule />;
}
