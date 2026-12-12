"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { apiRequest } from "@/lib/api";

const ICONS = [
  { key: "heart", label: "💖 Pareja" },
  { key: "sparkles", label: "✨ Amigos" },
  { key: "home", label: "🏡 Familia" },
  { key: "music", label: "🎵 Concierto" },
  { key: "food", label: "🌮 Foodies" },
  { key: "film", label: "🎬 Cine" }
];

export default function CreateRoomPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [iconKey, setIconKey] = useState("sparkles");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    setError("");
    try {
      await apiRequest("/api/v1/rooms", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          icon_key: iconKey
        })
      });
      router.push("/rooms");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear la Room.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex-1 p-4 flex flex-col justify-center">
      <RetroWindow title="Crear Room (2 a 20 personas)" pink showBack backHref="/rooms">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold mb-1">Nombre del grupo</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Amigos del cole"
              className="win9x-inset w-full px-3 py-2 rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">Descripción (opcional)</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="¿Qué tipo de salidas van a organizar?"
              className="win9x-inset w-full px-3 py-2 rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5">Ícono de la sala</label>
            <div className="grid grid-cols-3 gap-2">
              {ICONS.map((ic) => (
                <button
                  key={ic.key}
                  type="button"
                  onClick={() => setIconKey(ic.key)}
                  className={`py-2 px-2 rounded-xl border-2 border-[#2D2A32] font-pixel text-base ${
                    iconKey === ic.key ? "bg-[#FFF394]" : "bg-white"
                  }`}
                >
                  {ic.label}
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-xs font-bold text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="win9x-btn w-full py-2.5 rounded-xl bg-[#7EF29D] font-pixel text-2xl"
          >
            {loading ? "Creando..." : "Crear Room"}
          </button>
        </form>
      </RetroWindow>
    </main>
  );
}