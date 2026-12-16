import { useLayoutEffect, useRef, type CSSProperties, type RefObject } from "react";
import { useDashboard } from "./DashboardContext";
import { useSystemColorMode, workspaceColorMode } from "./colorMode";
import { activeSession, activeWorkspace } from "./document";
import { FEATURE_REGISTRY, type ZoneId } from "./featureRegistry";
import { PanelResizer } from "./PanelResizer";
import { DEFAULT_PANEL_SIZES, panelSizeBounds } from "./panelLayout";
import { Sidebar } from "./Sidebar";
import { workspaceTheme } from "./themes";
import type { PanelSizeKey } from "./types";

type ShellStyle = CSSProperties & {
  "--sidebar-width"?: string;
  "--right-width"?: string;
};

function Zone({
  zone,
  style,
  zoneRef,
}: {
  zone: ZoneId;
  style?: CSSProperties;
  zoneRef?: RefObject<HTMLDivElement | null>;
}) {
  const features = FEATURE_REGISTRY.filter((feature) => feature.zone === zone);
  return (
    <div ref={zoneRef} className={`zone zone--${zone}`} style={style}>
      {features.map(({ id, ZonePanel }) => (
        <ZonePanel key={id} />
      ))}
    </div>
  );
}

export function DashboardShell() {
  const { document, dispatch, loaded, loadError } = useDashboard();
  const shellRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLElement>(null);
  const middleRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const previousLayoutRef = useRef<{
    workspaceId: string;
    theme: string;
    topHeight: number;
    drawerHeight: number;
  } | null>(null);

  const systemColorMode = useSystemColorMode();
  const session = activeSession(document);
  const workspace = activeWorkspace(document);
  const theme = workspaceTheme(workspace);
  const colorMode = workspaceColorMode(workspace, systemColorMode);
  const panelSizes = session.panelSizes ?? {};
  const hasOpenCreature = session.openCreatureIds.some((creatureId) =>
    document.library.creatures.some((creature) => creature.id === creatureId),
  );
  const drawerExpanded = hasOpenCreature && session.statBlockDrawerExpanded;

  useLayoutEffect(() => {
    if (!loaded) return;
    const topHeight = topRef.current?.getBoundingClientRect().height ?? 0;
    const drawerHeight = drawerRef.current?.getBoundingClientRect().height ?? 0;
    const previous = previousLayoutRef.current;
    if (
      previous !== null &&
      previous.workspaceId === document.activeWorkspaceId &&
      previous.theme !== theme
    ) {
      if (panelSizes.topHeight === undefined && previous.topHeight > 0) {
        dispatch({
          type: "SET_PANEL_SIZE",
          panel: "topHeight",
          size: Math.round(previous.topHeight),
        });
      }
      if (
        drawerExpanded &&
        panelSizes.drawerHeight === undefined &&
        previous.drawerHeight > 0
      ) {
        dispatch({
          type: "SET_PANEL_SIZE",
          panel: "drawerHeight",
          size: Math.round(previous.drawerHeight),
        });
      }
    }
    previousLayoutRef.current = {
      workspaceId: document.activeWorkspaceId,
      theme,
      topHeight,
      drawerHeight,
    };
  });

  if (!loaded) {
    return <div className="app-loading">Loading...</div>;
  }

  const containerSizeFor = (panel: PanelSizeKey): number => {
    if (panel === "sidebarWidth") {
      return shellRef.current?.getBoundingClientRect().width || window.innerWidth;
    }
    if (panel === "rightWidth") {
      return middleRef.current?.getBoundingClientRect().width || window.innerWidth;
    }
    if (panel === "drawerHeight") {
      return (
        middleRef.current?.getBoundingClientRect().height ||
        workspaceRef.current?.getBoundingClientRect().height ||
        window.innerHeight
      );
    }
    return workspaceRef.current?.getBoundingClientRect().height || window.innerHeight;
  };

  const boundsFor = (panel: PanelSizeKey) =>
    panelSizeBounds(panel, containerSizeFor(panel));

  const sizeFor = (panel: PanelSizeKey): number => {
    const stored = panelSizes[panel];
    if (stored !== undefined) return stored;
    if (panel === "sidebarWidth") return DEFAULT_PANEL_SIZES.sidebarWidth;
    if (panel === "rightWidth") return DEFAULT_PANEL_SIZES.rightWidth;
    const zone = panel === "topHeight" ? topRef.current : drawerRef.current;
    const measured = zone?.getBoundingClientRect().height ?? 0;
    return measured > 0 ? measured : 120;
  };

  const resizePanel = (panel: PanelSizeKey) => (size: number) => {
    dispatch({ type: "SET_PANEL_SIZE", panel, size });
  };

  const shellStyle: ShellStyle = {
    ...(panelSizes.sidebarWidth === undefined
      ? {}
      : { "--sidebar-width": `${panelSizes.sidebarWidth}px` }),
    ...(panelSizes.rightWidth === undefined
      ? {}
      : { "--right-width": `${panelSizes.rightWidth}px` }),
  };
  const topStyle: CSSProperties | undefined =
    panelSizes.topHeight === undefined
      ? undefined
      : { height: `${panelSizes.topHeight}px`, maxHeight: "40%" };
  const drawerStyle: CSSProperties | undefined =
    drawerExpanded && panelSizes.drawerHeight !== undefined
      ? { height: `${panelSizes.drawerHeight}px`, maxHeight: "40%" }
      : undefined;

  return (
    <div
      className="shell"
      data-theme={theme}
      data-color-mode={colorMode}
      style={shellStyle}
      ref={shellRef}
    >
      <Sidebar />
      <PanelResizer
        label="Resize sidebar"
        orientation="vertical"
        growDirection={1}
        getSize={() => sizeFor("sidebarWidth")}
        getBounds={() => boundsFor("sidebarWidth")}
        onResize={resizePanel("sidebarWidth")}
      />
      <main className="workspace" ref={workspaceRef}>
        {loadError !== null && (
          <div className="load-error" role="alert">
            {loadError}
          </div>
        )}
        <Zone zone="top" style={topStyle} zoneRef={topRef} />
        <PanelResizer
          label="Resize top panel"
          orientation="horizontal"
          growDirection={1}
          getSize={() => sizeFor("topHeight")}
          getBounds={() => boundsFor("topHeight")}
          onResize={resizePanel("topHeight")}
        />
        <div className="workspace__middle" ref={middleRef}>
          <Zone zone="main" />
          <PanelResizer
            label="Resize right panel"
            orientation="vertical"
            growDirection={-1}
            getSize={() => sizeFor("rightWidth")}
            getBounds={() => boundsFor("rightWidth")}
            onResize={resizePanel("rightWidth")}
          />
          <Zone zone="right" />
          {drawerExpanded && (
            <PanelResizer
              label="Resize creature drawer"
              orientation="horizontal"
              growDirection={-1}
              getSize={() => sizeFor("drawerHeight")}
              getBounds={() => boundsFor("drawerHeight")}
              onResize={resizePanel("drawerHeight")}
            />
          )}
          <Zone zone="drawer" style={drawerStyle} zoneRef={drawerRef} />
        </div>
      </main>
    </div>
  );
}
