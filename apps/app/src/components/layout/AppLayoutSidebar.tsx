import { useState, type MouseEvent as ReactMouseEvent } from "react";
import {
  AppNavRail,
  NavRailSettingsButton,
} from "@/components/sidebar/AppNavRail";
import { AppSidebar } from "@/components/sidebar/AppSidebar";
import { SettingsSidebar } from "@/components/settings/SettingsSidebar";
import { ResourceSidebar } from "@/components/tools/ResourceSidebar";
import { useSidebar } from "@/components/ui/sidebar.js";
import { useMobileRecentsThreadReveal } from "@/views/useMobileRecentsThreadReveal";

export type AppLayoutSidebarMode = "app" | "settings" | "plugins" | "skills";

interface AppLayoutSidebarProps {
  mode: AppLayoutSidebarMode;
  onResizeMouseDown: (event: ReactMouseEvent<HTMLDivElement>) => void;
  isResizing: boolean;
  settingsRoutePath: string;
  /** Number of sidebar threads that are unread or wait for user input. */
  attentionThreadCount?: number;
}

export function AppLayoutSidebar({
  mode,
  onResizeMouseDown,
  isResizing,
  settingsRoutePath,
  attentionThreadCount = 0,
}: AppLayoutSidebarProps) {
  useMobileRecentsThreadReveal();
  const { isCompactViewport, isMobileSidebarClosing } = useSidebar();
  const holdCurrentMode = isCompactViewport && isMobileSidebarClosing;
  const [lastVisibleMode, setLastVisibleMode] = useState(mode);
  if (!holdCurrentMode && lastVisibleMode !== mode) {
    setLastVisibleMode(mode);
  }
  const renderedMode = holdCurrentMode ? lastVisibleMode : mode;

  return (
    <AppSidebar
      onResizeMouseDown={onResizeMouseDown}
      isResizing={isResizing}
      isBodyHidden={renderedMode !== "app"}
      renderRail={(customize) => (
        <AppNavRail
          isAppMode={mode === "app"}
          customize={customize}
          attentionThreadCount={attentionThreadCount}
        />
      )}
      railFooter={
        <NavRailSettingsButton
          isSettingsActive={mode === "settings"}
          settingsRoutePath={settingsRoutePath}
        />
      }
      alternateBody={
        renderedMode === "settings" ? (
          <SettingsSidebar
            onResizeMouseDown={onResizeMouseDown}
            isResizing={isResizing}
          />
        ) : renderedMode === "plugins" || renderedMode === "skills" ? (
          <ResourceSidebar
            key={renderedMode}
            workspace={renderedMode}
            onResizeMouseDown={onResizeMouseDown}
            isResizing={isResizing}
          />
        ) : null
      }
    />
  );
}
