import { createFileRoute } from "@tanstack/react-router";
import { BackroomsGame } from "@/backrooms/Game";

export const Route = createFileRoute("/backrooms")({
  ssr:false,
  head:()=>({meta:[
    {title:"Speedrun · The Backrooms"},
    {name:"description",content:"Escape eight liminal Backrooms levels, survive the hunt, repair the Level 0 ladder and slip through reality."},
    {property:"og:title",content:"Speedrun · The Backrooms"},
    {property:"og:description",content:"An original first-person horror campaign through Levels 0, 1, 2, 3, 4.2, 37, 94 and !."},
    {property:"og:type",content:"website"},{name:"twitter:card",content:"summary_large_image"},
  ]}),
  component:BackroomsGame,
});