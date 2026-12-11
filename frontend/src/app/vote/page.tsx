"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MapPin, Trophy } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { apiRequest, PlanItem } from "@/lib/api";

const DEMO_OPTIONS: PlanItem[] = [
  {
    id: "v-cine",
    title: "Cine",
    description: "Cinépolis Plaza Jardín — Estreno 19:30",
    category: "Cine",
    place_name: "Cinépolis Plaza Jardín",
    price_summary: "$150 - $260 MXN",
    status: "voting",
    target_votes: 5,
    votes_count: 2,
    user_voted: false
  },
  {
    id: "v-rest",
    title: "Restaurante",
    description: "Ramen & Arcade Retro",
    category: "Comida",
    place_name: "Roma Norte",
    price_summary: "$250 - $400 MXN",
    status: "voting",
    target_votes: 5,
    votes_count: 1,
    user_voted: false
  },
  {
    id: "v-parque",
    title: "Parque",
    description: "Picnic al atardecer + juegos",
    category: "Naturaleza",
    place_name: "Parque del Pueblo",
    price_summary: "$80 - $150 MXN",
    status: "voting",
    target_votes: 5,
    votes_count: 1,
    user_voted: false
  }
];

function VoteContent() {
  const searchParams = useSearchParams();
  const roomId = searchParams.get("room");
  const [options, setOptions] = useState<PlanItem[]>(DEMO_OPTIONS);
  const [selectedId, setSelectedId] = useState<string>(DEMO_OPTIONS[0].id);
  const [votedMsg, setVotedMsg] = useState<string | null>(null);

  useEffect(() => {
    const query = roomId ? `?room_id=${roomId}&status=voting` : "?status=voting";
    apiRequest<PlanItem[]>(`/api/v1/plans${query}`)
      .then((res) => {
        if (res.length) {
          setOptions(res);
          setSelectedId(res[0].id);
        }
      })
      .catch(() => {});
  }, [roomId]);

  const totalVotes = options.reduce((acc, o) => acc + o.votes_count, 0);
  const targetVotes = options[0]?.target_votes || 5;
  const pct = Math.min(100, Math.round((totalVotes / targetVotes) * 100));

  async function handleVote(e: React.FormEvent) {
    e.preventDefault();
    try {
      const updated = await apiRequest<PlanItem>(`/api/v1/plans/${selectedId}/vote`, {
        method: "POST"
      });
      setOptions((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setVotedMsg("¡Tu voto fue registrado!");
    } catch {
      setOptions((prev) =>
        prev.map((o) =>
          o.id === selectedId && !o.user_voted
            ? { ...o, votes_count: o.votes_count + 1, user_voted: true }
            : o
        )
      );
      setVotedMsg("¡Voto registrado!");
    }
  }

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 space-y-3.5">
        <RetroWindow title="Votación de actividad" pink showBack backHref="/rooms">
          <form onSubmit={handleVote} className="space-y-3">
            <h1 className="font-pixel text-4xl text-[#0054E3]">¿Qué hacemos?</h1>

            <div className="space-y-2">
              {options.map((opt) => (
                <label
                  key={opt.id}
                  className={`win9x-inset rounded-xl p-2.5 flex items-start gap-2.5 cursor-pointer ${
                    selectedId === opt.id ? "ring-2 ring-[#FF66B3]" : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="activity"
                    checked={selectedId === opt.id}
                    onChange={() => setSelectedId(opt.id)}
                    className="mt-1 accent-[#FF4FA3]"
                  />
                  <div className="flex-1 text-xs">
                    <div className="flex items-center justify-between">
                      <strong className="text-sm">{opt.title}</strong>
                      <span className="font-pixel text-base text-[#0054E3]">
                        {opt.votes_count} votos
                      </span>
                    </div>
                    <p className="text-[#2D2A32]/80">{opt.description}</p>
                    {opt.price_summary && (
                      <p className="text-[11px] text-[#FF4FA3] font-semibold mt-0.5">
                        {opt.price_summary}
                      </p>
                    )}
                  </div>
                </label>
              ))}
            </div>

            <div className="space-y-1">
              <div className="flex justify-between font-pixel text-lg">
                <span>Progreso del grupo</span>
                <span>
                  {totalVotes} / {targetVotes} votos
                </span>
              </div>
              <div className="win9x-inset h-5 rounded-lg overflow-hidden p-0.5">
                <div
                  className="h-full bg-gradient-to-r from-[#FF66B3] to-[#7EF29D] transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            <button
              type="submit"
              className="win9x-btn w-full py-2.5 rounded-xl bg-[#7EF29D] font-pixel text-2xl"
            >
              Votar
            </button>

            {votedMsg && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#0A6E31]">{votedMsg}</p>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/map"
                    className="win9x-btn py-1.5 rounded-lg bg-[#8BD3FF] font-pixel text-base flex items-center justify-center gap-1"
                  >
                    <MapPin className="w-3.5 h-3.5" /> Ver mapa
                  </Link>
                  <Link
                    href="/thanks"
                    className="win9x-btn py-1.5 rounded-lg bg-[#FFF394] font-pixel text-base flex items-center justify-center gap-1"
                  >
                    <Trophy className="w-3.5 h-3.5" /> Cerrar salida
                  </Link>
                </div>
              </div>
            )}
          </form>
        </RetroWindow>
      </main>
      <BottomNav />
    </div>
  );
}

export default function VotePage() {
  return (
    <Suspense fallback={<div className="p-4 font-pixel text-xl">Cargando votación...</div>}>
      <VoteContent />
    </Suspense>
  );
}
