"use client";

import Link from "next/link";
import { Sparkles, Trophy } from "lucide-react";
import { RetroWindow } from "@/components/retro/RetroWindow";

export default function ThanksPage() {
  return (
    <main className="flex-1 p-4 flex flex-col justify-center">
      <RetroWindow title="¡Salida completada! — Juntos" pink>
        <div className="text-center space-y-4 py-4">
          <div className="mx-auto w-24 h-24 rounded-2xl bg-[#FFF394] border-2 border-[#2D2A32] shadow-[4px_4px_0_#2D2A32] flex items-center justify-center">
            <Trophy className="w-14 h-14 text-[#FF8C00]" strokeWidth={2.2} />
          </div>

          <div className="space-y-1">
            <h1 className="font-pixel text-5xl text-[#FF4FA3] leading-none">
              ¡Gracias!
            </h1>
            <p className="font-pixel text-xl text-[#0054E3] flex items-center justify-center gap-1">
              <Sparkles className="w-4 h-4" /> Por ser parte de Juntos
            </p>
          </div>

          <p className="text-sm text-[#2D2A32] leading-relaxed px-2">
            ¡Esperamos que hayan disfrutado su salida! Sube tus fotos favoritas a
            la galería de tu Room y empieza a planear la próxima aventura.
          </p>

          <div className="space-y-2 pt-2">
            <Link
              href="/home"
              className="win9x-btn block w-full py-2.5 rounded-xl bg-[#7EF29D] font-pixel text-2xl text-[#2D2A32]"
            >
              Volver al inicio
            </Link>
            <Link
              href="/gallery"
              className="win9x-btn block w-full py-2 rounded-xl bg-[#C5B4FF] font-pixel text-xl text-[#2D2A32]"
            >
              Subir recuerdos a la Galería
            </Link>
          </div>
        </div>
      </RetroWindow>
    </main>
  );
}
