"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, Compass, MapPin, Sparkles, Tag, Video } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { apiRequest, PlanItem } from "@/lib/api";

const DEMO_RECS: PlanItem[] = [
  {
    id: "demo-1",
    title: "Noche de Ramen & Arcade Y2K",
    description: "Ramen artesanal, maquinitas retro y bebidas de temporada.",
    category: "Comida",
    place_name: "Zona Rosa, CDMX",
    price_summary: "$250 - $400 MXN p/p",
    match_percentage: 94,
    status: "catalog",
    target_votes: 5,
    votes_count: 3,
    user_voted: false
  },
  {
    id: "demo-2",
    title: "Tarde de Cine + Crepas",
    description: "Estreno en sala tradicional y café cercano para comentar la peli.",
    category: "Cultura",
    place_name: "Cinépolis Plaza Jardín",
    price_summary: "$180 - $320 MXN p/p",
    match_percentage: 89,
    status: "catalog",
    target_votes: 5,
    votes_count: 2,
    user_voted: false
  }
];

export default function HomePage() {
  const [name, setName] = useState("Claudia");
  const [recs, setRecs] = useState<PlanItem[]>(DEMO_RECS);

  useEffect(() => {
    apiRequest<{ full_name: string }>("/api/v1/profile")
      .then((p) => {
        if (p.full_name) setName(p.full_name.split(" ")[0]);
      })
      .catch(() => {});

    apiRequest<PlanItem[]>("/api/v1/recommendations")
      .then((items) => {
        if (items.length) setRecs(items);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 space-y-3.5">
        <div className="flex items-center justify-between pt-1">
          <div>
            <p className="font-pixel text-lg text-[#2D2A32]/80">★ Bienvenida de vuelta</p>
            <h1 className="font-pixel text-4xl text-[#0054E3] leading-none">
              Hola, {name}!
            </h1>
          </div>
          <Link
            href="/assistant"
            className="win9x-btn px-3 py-1.5 rounded-xl bg-[#C5B4FF] font-pixel text-lg flex items-center gap-1"
          >
            <Sparkles className="w-4 h-4" /> IA
          </Link>
        </div>

        <RetroWindow title="Próxima salida" pink>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-base">Cine + Tacos con Amigos del cole</span>
              <span className="px-2 py-0.5 rounded bg-[#FFF394] border border-[#2D2A32] font-pixel text-sm">
                Viernes 19:30
              </span>
            </div>
            <p className="text-xs flex items-center gap-1 text-[#2D2A32]">
              <MapPin className="w-3.5 h-3.5 text-[#FF4FA3]" /> Cinépolis Plaza Jardín • 4 confirmados
            </p>
            <div className="flex gap-2 pt-1">
              <Link
                href="/map"
                className="win9x-btn px-3 py-1 rounded-lg bg-[#8BD3FF] font-pixel text-base flex items-center gap-1"
              >
                <MapPin className="w-3.5 h-3.5" /> Ver mapa / ETA
              </Link>
              <Link
                href="/vote"
                className="win9x-btn px-3 py-1 rounded-lg bg-[#ECE9D8] font-pixel text-base flex items-center gap-1"
              >
                <CalendarClock className="w-3.5 h-3.5" /> Votación
              </Link>
            </div>
          </div>
        </RetroWindow>

        <RetroWindow title="Recomendaciones para ti">
          <div className="space-y-2.5">
            <Link
              href="/explore"
              className="win9x-btn w-full py-2 px-3 rounded-xl bg-[#FFF394] flex items-center justify-between text-xs font-bold"
            >
              <span className="flex items-center gap-1.5">
                <Video className="w-4 h-4 text-[#FF4FA3]" />
                ¿Viste un TikTok o Reel? Extrae lugar y precio con Gemini
              </span>
              <span className="font-pixel text-base">Ir →</span>
            </Link>

            {recs.slice(0, 3).map((plan) => (
              <div key={plan.id} className="win9x-inset rounded-xl p-2.5 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-sm leading-snug">{plan.title}</h3>
                  {typeof plan.match_percentage === "number" && (
                    <span className="px-2 py-0.5 rounded-full bg-[#7EF29D] border border-[#2D2A32] font-pixel text-sm shrink-0">
                      {plan.match_percentage}%
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#2D2A32]/85">{plan.description}</p>
                <div className="flex flex-wrap gap-2 text-[11px] pt-0.5">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#FF4FA3]" /> {plan.place_name || "Por definir"}
                  </span>
                  <span className="flex items-center gap-1">
                    <Tag className="w-3 h-3 text-[#0054E3]" /> {plan.price_summary || "Variable"}
                  </span>
                </div>
              </div>
            ))}

            <Link
              href="/explore"
              className="win9x-btn w-full py-2 rounded-xl bg-[#FF66B3] text-white font-pixel text-xl flex items-center justify-center gap-1.5"
            >
              <Compass className="w-4 h-4" /> Explorar más
            </Link>
          </div>
        </RetroWindow>
      </main>
      <BottomNav />
    </div>
  );
}
