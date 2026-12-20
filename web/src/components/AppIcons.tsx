import { createLucideIcon } from "lucide-react";

/**
 * homeN's own icon for listings and ads: a property sign hanging from its post, with a roof on the board
 * and a small spark. Drawn on lucide's 24-unit grid so it sits with the other icons (same stroke, sizing, colour).
 */
export const ListingSign = createLucideIcon("ListingSign", [
  ["path", { d: "M4 22V3", key: "post" }],
  ["path", { d: "M4 4.5h13", key: "arm" }],
  ["path", { d: "M8 4.5V8", key: "chain-a" }],
  ["path", { d: "M15 4.5V8", key: "chain-b" }],
  ["rect", { x: "6", y: "8", width: "11.5", height: "9", rx: "2", key: "board" }],
  ["path", { d: "m9 14 2.75-2.25L14.5 14", key: "roof" }],
  ["path", { d: "M20.5 6.5l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z", key: "spark" }],
]);
