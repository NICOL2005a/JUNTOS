"use client";

import Link from "next/link";
import { Heart, Sparkles, Star } from "lucide-react";
import { RetroWindow } from "@/components/retro/RetroWindow";

export default function WelcomePage() {
  return (
    <main className="flex-1 p-4 flex flex-col justify-between gap-4">
      <div className="flex items-center justify-between px-1 pt-2">
        <span className="px-2.5 py-1 rounded-full bg-white/85 border-2 border-[#2D2A32] font-pixel text-base flex items-center gap-1">
          <Sparkles className="w-3.5 h-3.5 text-[#FF4FA3]" /> Y2K Edition v1.0
        </span>
        <div className="flex gap-1.5 text-[#FF4FA3]">
          <Star className="w-5 h-5 fill-[#FFF394] text-[#2D2A32] pixel-sparkle" />
          <Heart className="w-5 h-5 fill-[#FF66B3] text-[#2D2A32] pixel-sparkle" />
        </div>
      </div>

      <RetroWindow title="Juntos.exe — Citas para to2" pink>
        <div className="text-center space-y-4 py-3">
          <div className="mx-auto w-24 h-24 rounded-2xl bg-gradient-to-br from-[#FF8BC8] via-[#FFF394] to-[#8BD3FF] border-2 border-[#2D2A32] shadow-[4px_4px_0_#2D2A32] flex items-center justify-center">
            <span className="font-pixel text-5xl text-[#2D2A32] leading-none">J2</span>
          </div>

          <div className="space-y-1">
            <h1 className="font-pixel text-5xl text-[#0054E3] leading-none drop-shadow-[2px_2px_0_#FFF394]">
              Juntos
            </h1>
            <p className="font-pixel text-2xl text-[#FF4FA3] tracking-wide">
              Citas para to2
            </p>
          </div>

          <p className="text-sm text-[#2D2A32] leading-relaxed px-2">
            Organiza salidas inolvidables en pareja, con amigos o en familia (de{" "}
            <strong>2 a 20 personas</strong>). Pega links de TikTok, Reels o
            YouTube, vota en grupo, coordina el calendario y guarda tus mejores
            recuerdos.
          </p>

          <div className="grid grid-cols-3 gap-2 pt-1 text-xs font-pixel">
            <div className="win9x-inset rounded-lg py-1.5 px-1">🎬 Videos IA</div>
            <div className="win9x-inset rounded-lg py-1.5 px-1">🗳️ Votaciones</div>
            <div className="win9x-inset rounded-lg py-1.5 px-1">📍 Mapa & ETA</div>
          </div>

          <div className="pt-2 space-y-2.5">
            <Link
              href="/login"
              className="win9x-btn block w-full py-2.5 rounded-xl bg-gradient-to-r from-[#FF66B3] to-[#FF8BC8] text-white font-pixel text-2xl tracking-wide"
            >
              Comenzar →
            </Link>
            <Link
              href="/home"
              className="win9x-btn block w-full py-2 rounded-xl bg-[#ECE9D8] text-[#2D2A32] font-pixel text-xl"
            >
              Explorar demo rápida
            </Link>
          </div>
        </div>
      </RetroWindow>

      <div className="text-center pb-2">
        <p className="font-pixel text-lg text-[#2D2A32]/80">
          ★ Pareja • Amigos • Familia ★
        </p>
      </div>
    </main>
  );
}
