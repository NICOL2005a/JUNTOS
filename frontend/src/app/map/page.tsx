"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Bus, Car, Clock, Footprints, LocateFixed, MapPin, Navigation } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { apiRequest } from "@/lib/api";

interface EtaResult {
  origin: string;
  destination: string;
  formatted_address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  duration_text: string;
  distance_text: string;
  steps?: string[];
  mode?: string;
  map_url: string;
  route_url: string;
}

type TravelMode = "driving" | "transit" | "walking";

function MapContent() {
  const searchParams = useSearchParams();
  const initialDest = searchParams.get("destination") || "Cinépolis Plaza Jardín";

  const [origin, setOrigin] = useState("Ciudad Nezahualcóyotl, Estado de México");
  const [destination, setDestination] = useState(initialDest);
  const [mode, setMode] = useState<TravelMode>("driving");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [eta, setEta] = useState<EtaResult>({
    origin: "Ciudad Nezahualcóyotl, Estado de México",
    destination: initialDest,
    formatted_address: initialDest,
    duration_text: "Calculando...",
    distance_text: "",
    steps: [],
    mode: "driving",
    map_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(initialDest)}`,
    route_url: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(initialDest)}`
  });

  async function fetchEta(customOrigin?: string, customDest?: string, customMode?: TravelMode) {
    const o = (customOrigin ?? origin).trim();
    const d = (customDest ?? destination).trim();
    const m = customMode ?? mode;
    if (!o || !d) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<EtaResult>("/api/v1/maps/eta", {
        method: "POST",
        body: JSON.stringify({ origin: o, destination: d, mode: m })
      });
      setEta(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo calcular la ruta.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchEta(origin, initialDest, mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      setError("Tu navegador no permite geolocalización.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = `${pos.coords.latitude.toFixed(5)},${pos.coords.longitude.toFixed(5)}`;
        setOrigin(coords);
        fetchEta(coords, destination, mode);
      },
      () => setError("Activa el permiso de ubicación en tu navegador o escribe tu colonia.")
    );
  }

  const osmEmbedUrl =
    eta.latitude != null && eta.longitude != null
      ? `https://www.openstreetmap.org/export/embed.html?bbox=${eta.longitude - 0.015}%2C${
          eta.latitude - 0.012
        }%2C${eta.longitude + 0.015}%2C${eta.latitude + 0.012}&layer=mapnik&marker=${eta.latitude}%2C${
          eta.longitude
        }`
      : null;

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 space-y-3.5">
        <RetroWindow title="Mapa y cómo llegar" showBack backHref="/home">
          <div className="space-y-3">
            <div className="relative h-56 rounded-xl border-2 border-[#2D2A32] overflow-hidden bg-[#B9E8FF] retro-grid-bg flex items-center justify-center">
              {osmEmbedUrl ? (
                <iframe
                  title="Mapa del destino"
                  src={osmEmbedUrl}
                  className="w-full h-full border-0"
                />
              ) : (
                <div className="flex flex-col items-center">
                  <div className="px-2.5 py-1 rounded-lg bg-[#FFF394] border-2 border-[#2D2A32] font-pixel text-lg shadow-[2px_2px_0_#2D2A32] mb-1">
                    📍 {destination}
                  </div>
                  <MapPin className="w-9 h-9 text-[#FF4FA3] fill-[#FF66B3]" />
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-xs">
              {(
                [
                  { id: "driving", label: "Auto", Icon: Car },
                  { id: "transit", label: "Transporte", Icon: Bus },
                  { id: "walking", label: "Caminando", Icon: Footprints }
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMode(id);
                    fetchEta(origin, destination, id);
                  }}
                  className={`win9x-btn py-1.5 rounded-lg font-pixel text-base flex items-center justify-center gap-1 ${
                    mode === id ? "bg-[#7EF29D]" : "bg-[#ECE9D8]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {label}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchEta();
              }}
              className="space-y-2 text-xs"
            >
              <div className="flex gap-2">
                <input
                  type="text"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="Tu punto de salida"
                  className="win9x-inset flex-1 px-2.5 py-1.5 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleUseMyLocation}
                  title="Usar mi ubicación"
                  className="win9x-btn px-2.5 py-1.5 rounded-lg bg-[#FFF394] flex items-center gap-1"
                >
                  <LocateFixed className="w-4 h-4" />
                </button>
              </div>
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
                  disabled={loading}
                  className="win9x-btn px-3 py-1.5 rounded-lg bg-[#8BD3FF] font-pixel text-base"
                >
                  {loading ? "..." : "Calcular"}
                </button>
              </div>
            </form>

            {error && <p className="text-xs font-bold text-red-700">{error}</p>}

            <div className="win9x-inset rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-pixel text-xl text-[#0054E3] flex items-center gap-1.5">
                  <Clock className="w-4 h-4" /> Llegada estimada
                </span>
                <span className="px-2 py-0.5 rounded bg-[#7EF29D] border border-[#2D2A32] font-pixel text-base">
                  {eta.duration_text}
                </span>
              </div>
              <p className="text-xs text-[#2D2A32]/80">
                {eta.formatted_address || destination}
                {eta.distance_text ? ` • ${eta.distance_text}` : ""}
              </p>

              {eta.steps && eta.steps.length > 0 && (
                <div className="pt-1 border-t border-[#2D2A32]/15 space-y-1">
                  <p className="font-bold text-xs text-[#0054E3]">Por dónde irse:</p>
                  <ol className="list-decimal list-inside space-y-1 text-xs text-[#2D2A32]">
                    {eta.steps.map((st, idx) => (
                      <li key={idx}>{st}</li>
                    ))}
                  </ol>
                </div>
              )}

              <a
                href={eta.route_url}
                target="_blank"
                rel="noreferrer"
                className="win9x-btn w-full py-2 rounded-xl bg-[#FF66B3] text-white font-pixel text-xl flex items-center justify-center gap-1.5 mt-1"
              >
                <Navigation className="w-4 h-4" /> Ver ruta en Google Maps
              </a>
            </div>
          </div>
        </RetroWindow>
      </main>
      <BottomNav />
    </div>
  );
}

export default function MapPage() {
  return (
    <Suspense fallback={<div className="p-4 font-pixel text-xl">Cargando mapa...</div>}>
      <MapContent />
    </Suspense>
  );
}