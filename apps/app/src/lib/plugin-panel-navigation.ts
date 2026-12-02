import type { NavigateFunction } from "react-router-dom";
import { getPluginSlotSnapshot } from "@/lib/plugin-slots";
import { getPluginPanelRoutePath } from "@/lib/route-paths";

interface PluginPanelTarget {
  pluginId: string;
  path: string;
  subPath?: string;
  replace?: boolean;
}

export function navigateToPluginPanel(
  navigate: NavigateFunction,
  { pluginId, path, subPath, replace }: PluginPanelTarget,
): void {
  const route = getPluginPanelRoutePath({
    pluginId,
    path,
    ...(subPath !== undefined ? { subPath } : {}),
  });
  void navigate(route, replace ? { replace: true } : undefined);
}

export function navigateToOtherPluginPanel(
  navigate: NavigateFunction,
  target: PluginPanelTarget,
): boolean {
  if (typeof target.pluginId !== "string" || typeof target.path !== "string") {
    return false;
  }
  if (target.subPath !== undefined && typeof target.subPath !== "string") {
    return false;
  }
  const isRegistered = getPluginSlotSnapshot().navPanels.some(
    (panel) => panel.pluginId === target.pluginId && panel.path === target.path,
  );
  if (!isRegistered) return false;
  navigateToPluginPanel(navigate, target);
  return true;
}
