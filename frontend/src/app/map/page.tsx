"use client";

import React, { useEffect, useState } from "react";
import { Clock, MapPin, Minus, Navigation, Plus } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { apiRequest } from "@/lib/api";

interface EtaResult {
  origin: string;
  destination: string;
  formatted_address?: string;
  duration_text: string;
  distance_text: string;
  map_url: string;
  route_url: string;
}

export default function MapPage() {
  const [origin, setOrigin] = useState("Ciudad Nezahualcóyotl, Estado de México");
  const [destination, setDestination] = useState("Cinépolis Plaza Jardín");
  const [zoom, setZoom] = useState(14);
  const [eta, setEta] = useState<EtaResult>({
    origin: "Ciudad Nezahualcóyotl, Estado de México",
    destination: "Cinépolis Plaza Jardín",
    formatted_address: "Av. Bordo de Xochiaca, Cd. Nezahualcóyotl",
    duration_text: "18 min en auto",
    distance_text: "5.4 km",
    map_url: "https://www.google.com/maps/search/?api=1&query=Cinepolis+Plaza+Jardin",
    route_url: "https://www.google.com/maps/dir/?api=1&destination=Cinepolis+Plaza+Jardin"
  });

  async function fetchEta(e?: React.FormEvent) {
    e?.preventDefault();
    try {
      const res = await apiRequest<EtaResult>("/api/v1/maps/eta", {
        method: "POST",
        body: JSON.stringify({ origin, destination, mode: "driving" })
      });
      setEta(res);
    } catch {
      // Keep preview estimate
    }
  }

  useEffect(() => {
    fetchEta();
  }, []);

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 space-y-3.5">
        <RetroWindow title="Mapa del evento" showBack backHref="/home">
          <div className="space-y-3">
            <div className="relative h-56 rounded-xl border-2 border-[#2D2A32] overflow-hidden bg-[#B9E8FF] retro-grid-bg flex items-center justify-center">
              <div
                className="transition-transform duration-150 flex flex-col items-center"
                style={{ transform: `scale(${1 + (zoom - 14) * 0.08})` }}
              >
                <div className="px-2.5 py-1 rounded-lg bg-[#FFF394] border-2 border-[#2D2A32] font-pixel text-lg shadow-[2px_2px_0_#2D2A32] mb-1">
                  📍 {destination}
                </div>
                <MapPin className="w-9 h-9 text-[#FF4FA3] fill-[#FF66B3]" />
              </div>

              <div className="absolute right-2.5 bottom-2.5 flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(18, z + 1))}
                  className="win9x-btn w-8 h-8 rounded bg-[#ECE9D8] flex items-center justify-center"
                  aria-label="Acercar"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(10, z - 1))}
                  className="win9x-btn w-8 h-8 rounded bg-[#ECE9D8] flex items-center justify-center"
                  aria-label="Alejar"
                >
                  <Minus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form onSubmit={fetchEta} className="space-y-2 text-xs">
              <input
                type="text"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder="Tu punto de salida"
                className="win9x-inset w-full px-2.5 py-1.5 rounded-lg"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Lugar del evento"
                  className="win9x-inset flex-1 px-2.5 py-1.5 rounded-lg"
                />
                <button
                  type="submit"
                  className="win9x-btn px-3 py-1.5 rounded-lg bg-[#8BD3FF] font-pixel text-base"
                >
                  Calcular
                </button>
              </div>
            </form>

            <div className="win9x-inset rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-pixel text-xl text-[#0054E3] flex items-center gap-1.5">
                  <Clock className="w-4 h-4" /> Llegada estimada
                </span>
                <span className="px-2 py-0.5 rounded bg-[#7EF29D] border border-[#2D2A32] font-pixel text-base">
                  {eta.duration_text}
                </span>
              </div>
              <p className="text-xs text-[#2D2A32]/80">
                {eta.formatted_address || destination} • {eta.distance_text}
              </p>
              <a
                href={eta.route_url}
                target="_blank"
                rel="noreferrer"
                className="win9x-btn w-full py-2 rounded-xl bg-[#FF66B3] text-white font-pixel text-xl flex items-center justify-center gap-1.5 mt-1"
              >
                <Navigation className="w-4 h-4" /> Ver ruta
              </a>
            </div>
          </div>
        </RetroWindow>
      </main>
      <BottomNav />
    </div>
  );
}
