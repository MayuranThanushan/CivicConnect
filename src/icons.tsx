import { Bell, Building2, ArrowRight, Bug, Camera, Check, ChevronLeft, CircleGauge, CircleQuestionMark, CircleUserRound, Construction, Droplets, Eye, EyeOff, Fence, Footprints, House, LayoutDashboard, LifeBuoy, LightbulbOff, List, LocateFixed, LogOut, Mail, Map as MapIcon, MapPin, Megaphone, Moon, PackageOpen, PawPrint, Phone, Plus, RefreshCw, Search, Settings2, Share2, SlidersHorizontal, Star, Sun, Toilet, Trash2, Trees, Users, Waves, X, SquareKanban, Download, Biohazard, BusFront, CarFront, CircleDot, Droplet, Flame, Flower2, Heart, Lightbulb, MessageCircleQuestionMark, MessagesSquare, Pause, Play, Signpost, Sprout, StickyNote, Store, Trash, UtensilsCrossed, Volume2, Mic, Truck } from "lucide-react";
import type { Category, Department } from "./api.ts";

const ICONS = {
  garbage_missed: Trash2, garbage_dumped: PackageOpen, road_damage: Construction, street_light: LightbulbOff, drain_blocked: Droplets, road_flooded: Waves, footpath: Footprints, tree_danger: Trees, mosquito: Bug, public_toilet: Toilet, animals: PawPrint, park_damage: Fence, building: Building2, other: CircleQuestionMark,
  road_sign: Signpost, manhole: CircleDot, water_leak: Droplet, vehicle: CarFront, bus_stop: BusFront, bins: Trash, burning: Flame, sewage: Biohazard, food: UtensilsCrossed, market: Store, land: Sprout, noise: Volume2, posters: StickyNote, cemetery: Flower2,
  question: MessageCircleQuestionMark, idea: Lightbulb, thanks: Heart, talk: MessagesSquare, pause: Pause, play: Play,
  bell: Bell, eye: Eye, eyeOff: EyeOff, camera: Camera, check: Check, left: ChevronLeft, user: CircleUserRound, home: House, chart: LayoutDashboard, results: CircleGauge, help: LifeBuoy, list: List, locate: LocateFixed, out: LogOut, mail: Mail, map: MapIcon, pin: MapPin, notice: Megaphone, moon: Moon, sun: Sun, phone: Phone, plus: Plus, refresh: RefreshCw, search: Search, gear: Settings2, share: Share2, star: Star, right: ArrowRight, filter: SlidersHorizontal, people: Users, x: X, board: SquareKanban, download: Download, mic: Mic, truck: Truck,
} satisfies Record<Category, unknown> & Record<string, unknown>;
export type IconName = keyof typeof ICONS;
export function Icon({ name }: { name: IconName }) { const Shape = ICONS[name]; return <Shape className="icon" aria-hidden="true" />; }

// Only for the colour of the picture. The database decides which department gets the work.
const TINT: Record<Category, Department> = { garbage_missed: "waste", garbage_dumped: "waste", road_damage: "roads", street_light: "lights", drain_blocked: "roads", road_flooded: "roads", footpath: "roads", tree_danger: "parks", mosquito: "health", public_toilet: "health", animals: "health", park_damage: "parks", building: "planning", other: "general",
  road_sign: "roads", manhole: "roads", water_leak: "roads", vehicle: "roads", bus_stop: "roads", bins: "waste", burning: "health", sewage: "health", food: "health", market: "health", land: "health", noise: "health", posters: "planning", cemetery: "parks" };
export const Tile = ({ c, small }: { c: Category; small?: boolean }) => <span className={`tile ${TINT[c]}${small ? " sm" : ""}`}><Icon name={c} /></span>;
/** The letter C as a road, with its centre line. */
export const Logo = () => <svg className="logo" viewBox="0 0 32 32" aria-hidden="true"><rect className="logo-plate" width="32" height="32" rx="7" /><path className="logo-road" d="M24.200 10.400A9.500 9.500 0 1 0 24.200 21.600" /><path className="logo-line" d="M24.200 10.400A9.500 9.500 0 1 0 24.200 21.600" /></svg>;
