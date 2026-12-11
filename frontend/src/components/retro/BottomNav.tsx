"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calendar, Home, User, Users } from "lucide-react";

const NAV_ITEMS = [
  { href: "/home", label: "Inicio", icon: Home },
  { href: "/rooms", label: "Rooms", icon: Users },
  { href: "/calendar", label: "Calendario", icon: Calendar },
  { href: "/profile", label: "Perfil", icon: User }
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="sticky bottom-0 z-30 mt-auto bg-[#ECE9D8] border-t-[3px] border-[#2D2A32] px-2 py-2 flex items-center justify-around shadow-[inset_0_2px_0_#FFFFFF]">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname?.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg border-2 transition-all ${
              active
                ? "bg-[#FF66B3] text-white border-[#2D2A32] shadow-[0_2px_0_#2D2A32]"
                : "bg-white/70 text-[#2D2A32] border-transparent hover:border-[#2D2A32]"
            }`}
          >
            <Icon className="w-4 h-4" strokeWidth={2.5} />
            <span className="font-pixel text-base leading-none">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
