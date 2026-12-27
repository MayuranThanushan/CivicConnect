import { lazy, Suspense } from "react";
import { rpc, type Storm as Info } from "../api.ts";
import { useLoad } from "../ui.tsx";
import type { Page } from "./Site.tsx";

export const EMERGENCY = [["119", "em_police"], ["1990", "em_ambulance"], ["110", "em_fire"], ["117", "em_disaster"]] as const;
const Storm = lazy(() => import("./Storm.tsx"));
/** Shows nothing, and fetches nothing more, unless storm mode is on somewhere. */
export function StormWatch(page: Page & { card?: boolean }) {
  const { data } = useLoad(() => rpc<Info[]>("storm_now"), "storm");
  return data?.length ? <Suspense><Storm {...page} storms={data} /></Suspense> : null;
}
