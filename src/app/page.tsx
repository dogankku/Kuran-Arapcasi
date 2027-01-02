"use client";
import { useEffect } from "react";
import { BASE_PATH } from "@/lib/asset";

/** Kök adres ders ekranına yönlendirir; JavaScript gecikirse bağlantı görünür kalır. */
export default function Home() {
  const target = `${BASE_PATH}/dashboard/`;
  useEffect(() => { window.location.replace(target + window.location.hash); }, [target]);
  return (
    <main className="min-h-dvh flex items-center justify-center p-6">
      <a href={target} className="btn btn-primary btn-big">Derslere geç</a>
    </main>
  );
}
