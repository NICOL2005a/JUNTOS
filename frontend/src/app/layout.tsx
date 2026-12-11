import type { Metadata } from "next";
import { Plus_Jakarta_Sans, VT323 } from "next/font/google";
import "./globals.css";

const vt323 = VT323({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-vt323"
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans"
});

export const metadata: Metadata = {
  title: "Juntos — Citas para to2",
  description: "Organiza salidas y citas en grupos de 2 a 20 personas con IA, votaciones, calendario, chat y mapas."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${vt323.variable} ${plusJakarta.variable}`}>
      <body className="font-sans antialiased retro-grid-bg min-h-screen flex items-center justify-center p-0 sm:p-4">
        <div className="w-full max-w-[430px] min-h-screen sm:min-h-[820px] sm:max-h-[900px] sm:rounded-[28px] sm:border-[3px] sm:border-[#2D2A32] sm:shadow-[8px_8px_0_#2D2A32] bg-gradient-to-b from-[#9ED8FF] via-[#D8F1FF] to-[#C8F7C5] relative overflow-x-hidden overflow-y-auto flex flex-col">
          {children}
        </div>
      </body>
    </html>
  );
}
