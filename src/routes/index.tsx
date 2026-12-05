import { createFileRoute } from "@tanstack/react-router";
import { GameCanvas } from "@/game/World";
import { Hud } from "@/game/Hud";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Speedrun · Classic Escape & The Backrooms" },
      { name: "description", content: "Play Speedrun's Classic maze escape or survive an eight-level Backrooms horror campaign." },
      { property: "og:title", content: "Speedrun · Classic Escape & The Backrooms" },
      { property: "og:description", content: "Estimate, solve and escape in Classic, or survive eight liminal Backrooms levels." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Game,
});

function Game() {
  return (
    <div id="game-root" className="fixed inset-0 h-dvh w-dvw overflow-hidden bg-background">
      <GameCanvas />
      <Hud />
    </div>
  );
}
