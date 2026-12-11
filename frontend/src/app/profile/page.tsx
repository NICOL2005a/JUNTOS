"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Heart, History, KeyRound, LogOut, Plus } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { apiRequest } from "@/lib/api";
import { supabase } from "@/lib/supabase";

const DEFAULT_TASTES = ["Viajes", "Música", "Comida", "Deportes", "Arte"];

export default function ProfilePage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [tastes, setTastes] = useState<string[]>([]);
  const [customTaste, setCustomTaste] = useState("");
  const [showAddTaste, setShowAddTaste] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ full_name: string; bio: string; avatar_url?: string; tastes: string[] }>(
      "/api/v1/profile"
    )
      .then((p) => {
        setFullName(p.full_name || "");
        setBio(p.bio || "");
        setAvatarUrl(p.avatar_url || null);
        setTastes(p.tastes || []);
      })
      .catch((err: unknown) => {
        setStatusMsg(
          err instanceof Error
            ? `Inicia sesión para cargar tu perfil (${err.message}).`
            : "Inicia sesión para cargar tu perfil."
        );
      });
  }, []);

  function toggleTaste(tag: string) {
    setTastes((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  function handleAddTaste() {
    const clean = customTaste.trim();
    if (clean && !tastes.includes(clean)) {
      setTastes((prev) => [...prev, clean]);
    }
    setCustomTaste("");
    setShowAddTaste(false);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/api/v1/profile", {
        method: "PUT",
        body: JSON.stringify({ full_name: fullName, bio, tastes })
      });
      setStatusMsg("¡Perfil guardado correctamente!");
    } catch (err: unknown) {
      setStatusMsg(
        err instanceof Error ? err.message : "No se pudo guardar el perfil."
      );
    }
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    try {
      const updated = await apiRequest<{ avatar_url?: string }>("/api/v1/profile/avatar", {
        method: "POST",
        body: form
      });
      if (updated.avatar_url) setAvatarUrl(updated.avatar_url);
      setStatusMsg("Avatar actualizado en Supabase Storage.");
    } catch (err: unknown) {
      setStatusMsg(
        err instanceof Error ? err.message : "No se pudo subir el avatar."
      );
    }
  }

  async function handleJoinRoom() {
    if (!inviteCode.trim()) return;
    try {
      await apiRequest("/api/v1/rooms/join", {
        method: "POST",
        body: JSON.stringify({ invite_code: inviteCode.trim() })
      });
      setStatusMsg(`Te uniste a la Room (${inviteCode.trim()}).`);
      setInviteCode("");
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : "No se pudo unir a la Room.");
    }
  }

  async function handleLogout() {
    window.localStorage.removeItem("juntos_access_token");
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push("/login");
  }

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 space-y-3.5">
        <RetroWindow title="Tu perfil" pink>
          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <div className="flex flex-col items-center gap-2">
              <div className="relative">
                <div className="w-20 h-20 rounded-full border-2 border-[#2D2A32] bg-[#FFF394] overflow-hidden flex items-center justify-center shadow-[3px_3px_0_#2D2A32]">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={fullName || "Avatar"} className="w-full h-full object-cover" />
                  ) : (
                    <span className="font-pixel text-4xl text-[#2D2A32]">
                      {(fullName || "U").charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <label className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#8BD3FF] border-2 border-[#2D2A32] flex items-center justify-center cursor-pointer shadow-[1px_2px_0_#2D2A32]">
                  <Camera className="w-4 h-4 text-[#2D2A32]" />
                  <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Nombre</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Tu nombre"
                className="win9x-inset w-full px-3 py-1.5 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Sobre ti...</label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Cuéntale a tu grupo qué planes te gustan..."
                className="win9x-inset w-full px-3 py-1.5 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5">Tus gustos</label>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([...DEFAULT_TASTES, ...tastes])).map((tag) => {
                  const active = tastes.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTaste(tag)}
                      className={`px-2.5 py-1 rounded-full border-2 border-[#2D2A32] font-pixel text-base transition ${
                        active ? "bg-[#FF66B3] text-white" : "bg-white text-[#2D2A32]"
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowAddTaste((s) => !s)}
                  className="px-2.5 py-1 rounded-full border-2 border-[#2D2A32] bg-[#FFF394] font-pixel text-base flex items-center gap-0.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              {showAddTaste && (
                <div className="flex gap-2 mt-2">
                  <input
                    type="text"
                    value={customTaste}
                    onChange={(e) => setCustomTaste(e.target.value)}
                    placeholder="Nuevo gusto (ej. Cine)"
                    className="win9x-inset flex-1 px-2.5 py-1 rounded text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddTaste}
                    className="win9x-btn px-3 py-1 rounded bg-[#7EF29D] font-pixel text-base"
                  >
                    Agregar
                  </button>
                </div>
              )}
            </div>

            <button
              type="submit"
              className="win9x-btn w-full py-2 rounded-xl bg-[#7EF29D] font-pixel text-2xl"
            >
              Guardar
            </button>
          </form>
        </RetroWindow>

        <RetroWindow title="Actividad y Rooms">
          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div className="win9x-inset rounded-lg p-2 flex items-center gap-2">
                <History className="w-4 h-4 text-[#0054E3]" />
                <span><strong>Historial:</strong> 6 salidas</span>
              </div>
              <div className="win9x-inset rounded-lg p-2 flex items-center gap-2">
                <Heart className="w-4 h-4 text-[#FF4FA3]" />
                <span><strong>Favoritos:</strong> 4 lugares</span>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <div className="relative flex-1">
                <KeyRound className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[#2D2A32]/60" />
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="Unirse a Room por código"
                  className="win9x-inset w-full pl-8 pr-2.5 py-1.5 rounded-lg text-xs"
                />
              </div>
              <button
                type="button"
                onClick={handleJoinRoom}
                className="win9x-btn px-3 py-1.5 rounded-lg bg-[#8BD3FF] font-pixel text-base"
              >
                Unirse
              </button>
            </div>

            {statusMsg && (
              <p className="text-xs font-semibold text-[#0054E3]">{statusMsg}</p>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="win9x-btn w-full py-2 rounded-xl bg-[#FF8A8A] text-[#2D2A32] font-pixel text-xl flex items-center justify-center gap-1.5 mt-2"
            >
              <LogOut className="w-4 h-4" /> Cerrar sesión
            </button>
          </div>
        </RetroWindow>
      </main>
      <BottomNav />
    </div>
  );
}