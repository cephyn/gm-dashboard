import { useDashboard } from "./DashboardContext";
import { FEATURE_REGISTRY, type ZoneId } from "./featureRegistry";
import { Sidebar } from "./Sidebar";

function Zone({ zone }: { zone: ZoneId }) {
  const features = FEATURE_REGISTRY.filter((feature) => feature.zone === zone);
  return (
    <div className={`zone zone--${zone}`}>
      {features.map(({ id, ZonePanel }) => (
        <ZonePanel key={id} />
      ))}
    </div>
  );
}

export function DashboardShell() {
  const { loaded, loadError } = useDashboard();

  if (!loaded) {
    return <div className="app-loading">Loading...</div>;
  }

  return (
    <div className="shell">
      <Sidebar />
      <main className="workspace">
        {loadError !== null && (
          <div className="load-error" role="alert">
            {loadError}
          </div>
        )}
        <Zone zone="top" />
        <div className="workspace__middle">
          <Zone zone="main" />
          <Zone zone="right" />
        </div>
        <Zone zone="drawer" />
      </main>
    </div>
  );
}
