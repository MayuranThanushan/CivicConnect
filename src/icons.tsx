import type { Category } from "./api.ts";

// Drawn on a 24 by 24 grid, with lines only.
const SHAPES = {
  garbage_missed: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5",
  garbage_dumped: "M9 8c-3 2-5 5-5 8 0 3 2 4 5 4h6c3 0 5-1 5-4 0-3-2-6-5-8M9 8l-1-4 4 2 4-2-1 4zM9 13l6 4M15 13l-6 4",
  road_damage: "M8 3 4 21M16 3l4 18M12 3v3M12 18v3M9 12c0-2 1.500-2.500 3-2.500s3 1 3 2.500-1.500 2.500-3 2.500-3-.5-3-2.500z",
  street_light: "M7 21V6c0-2 1-3 3-3h5M5 21h4M13 3h6l1 4h-8zM13 11l-1 3M16 11v3M19 11l1 3",
  drain_blocked: "M4 5h16v14H4zM8 5v14M12 5v14M16 5v14M4 12h16",
  road_flooded: "M3 15c1.500-1.500 3-1.500 4.500 0s3 1.500 4.500 0 3-1.500 4.500 0 3 1.500 4.500 0M3 20c1.500-1.500 3-1.500 4.500 0s3 1.500 4.500 0 3-1.500 4.500 0 3 1.500 4.500 0M6 11l1.500-5h9L18 11M5 11h14",
  footpath: "M4 20h16M6 20l2-8M18 20l-2-8M8 12h8M12 4a1.500 1.500 0 1 0 0 .01M12 7v5M9.500 9h5",
  tree_danger: "M12 21v-9M12 16l4-3M12 14 9 12M12 3c-4 0-6 3-5.500 5.500C4 9 4 14 8 14h8c4 0 4-5 1.500-5.500C18 6 16 3 12 3z",
  mosquito: "M12 9v8M12 6a1.500 1.500 0 1 0 0 .01M12 10C9 5 5 5 4 7s3 4 8 4M12 10c3-5 7-5 8-3s-3 4-8 4M12 13l-5 6M12 13l5 6M12 17v4",
  public_toilet: "M6 4h4v8H6zM6 12h12c0 4-2 6-5 6H9c-2 0-3-2-3-6zM9 18v3h5v-3",
  animals: "M5 20v-6c0-3 2-4 5-4h4l3-4v3l3 2-1 3h-3l-1 6M9 20v-4h4v4M5 14l-2-3",
  park_damage: "M4 21 8 4M20 21 16 4M7 4h10M10 4v10M14 4v10M9 14h6",
  building: "M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3M16.500 13h0M16.500 17h0",
  other: "M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12.500h5",
  pin: "M12 21s-7-6-7-11a7 7 0 1 1 14 0c0 5-7 11-7 11zM12 10h0", check: "M5 12.500 10 17 19 7", menu: "M4 7h16M4 12h16M4 17h16",
  chart: "M5 20V11M12 20V4M19 20v-6", list: "M9 6h11M9 12h11M9 18h11M4 6h0M4 12h0M4 18h0", plus: "M12 5v14M5 12h14", people: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-4 2-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 .5 3 2.500 3 6",
  gear: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4", phone: "M6 3h3l2 5-2 1c1 3 3 5 6 6l1-2 5 2v3c0 2-1 3-3 3C10 21 3 14 3 6c0-2 1-3 3-3z",
} satisfies Record<Category, string> & Record<string, string>;
export const Icon = ({ name }: { name: keyof typeof SHAPES }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={SHAPES[name]} /></svg>;
export const Logo = () => <svg className="logo" viewBox="0 0 32 32" aria-hidden="true"><path className="logo-pin" d="M16 31S4 21 4 12.500a12 12 0 0 1 24 0C28 21 16 31 16 31z" /><path className="logo-tick" d="m10.500 13 4 4 7.500-8" /></svg>;
