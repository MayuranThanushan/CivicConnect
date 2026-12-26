import { Bell, Building2, Bug, Camera, Check, ChevronLeft, CircleGauge, CircleQuestionMark, CircleUserRound, Construction, Droplets, Fence, Footprints, House, LayoutDashboard, LifeBuoy, LightbulbOff, List, LocateFixed, LogOut, Mail, Map as MapIcon, MapPin, Megaphone, Moon, PackageOpen, PawPrint, Phone, Plus, RefreshCw, Search, Settings2, Share2, Star, Sun, Toilet, Trash2, Trees, Users, Waves, X, SquareKanban, Download } from "lucide-react";
import type { Category, Department } from "./api.ts";

const ICONS = {
  garbage_missed: Trash2, garbage_dumped: PackageOpen, road_damage: Construction, street_light: LightbulbOff, drain_blocked: Droplets, road_flooded: Waves, footpath: Footprints, tree_danger: Trees, mosquito: Bug, public_toilet: Toilet, animals: PawPrint, park_damage: Fence, building: Building2, other: CircleQuestionMark,
  bell: Bell, camera: Camera, check: Check, left: ChevronLeft, user: CircleUserRound, home: House, chart: LayoutDashboard, results: CircleGauge, help: LifeBuoy, list: List, locate: LocateFixed, out: LogOut, mail: Mail, map: MapIcon, pin: MapPin, notice: Megaphone, moon: Moon, sun: Sun, phone: Phone, plus: Plus, refresh: RefreshCw, search: Search, gear: Settings2, share: Share2, star: Star, people: Users, x: X, board: SquareKanban, download: Download,
} satisfies Record<Category, unknown> & Record<string, unknown>;
export type IconName = keyof typeof ICONS;
export function Icon({ name }: { name: IconName }) { const Shape = ICONS[name]; return <Shape className="icon" aria-hidden="true" />; }

// Only for the colour of the picture. The database decides which department gets the work.
const TINT: Record<Category, Department> = { garbage_missed: "waste", garbage_dumped: "waste", road_damage: "roads", street_light: "lights", drain_blocked: "roads", road_flooded: "roads", footpath: "roads", tree_danger: "parks", mosquito: "health", public_toilet: "health", animals: "health", park_damage: "parks", building: "planning", other: "general" };
export const Tile = ({ c, small }: { c: Category; small?: boolean }) => <span className={`tile ${TINT[c]}${small ? " sm" : ""}`}><Icon name={c} /></span>;
export const Logo = () => <svg className="logo" viewBox="0 0 32 32" aria-hidden="true"><path className="logo-pin" d="M16 31S4 21 4 12.500a12 12 0 0 1 24 0C28 21 16 31 16 31z" /><path className="logo-tick" d="m10.500 13 4 4 7.500-8" /></svg>;
