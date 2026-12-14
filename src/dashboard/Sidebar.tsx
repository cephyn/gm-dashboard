import { useEffect, useRef, useState } from "react";
import { useDashboard } from "./DashboardContext";
import { activeSession } from "./document";
import { FEATURE_REGISTRY, type FeatureId } from "./featureRegistry";
import { WorkspaceBar } from "./WorkspaceBar";
import {
  parseSearchQuery,
  rankSearchResults,
  type SearchResult,
} from "./search";

const FLASH_DURATION_MS = 1000;

export function Sidebar() {
  const { document, dispatch } = useDashboard();
  const [query, setQuery] = useState("");
  const [openFeatureId, setOpenFeatureId] = useState<FeatureId | null>(null);
  const flashTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const flashTimers = flashTimersRef.current;
    return () => {
      flashTimers.forEach((timeoutId) => clearTimeout(timeoutId));
      flashTimers.clear();
    };
  }, []);

  const parsed = parseSearchQuery(query);
  const hasQuery = parsed.tokens.length > 0;
  const groups = hasQuery
    ? FEATURE_REGISTRY.map((feature) => ({
        feature,
        results: rankSearchResults(feature.search(document, parsed)),
      })).filter((group) => group.results.length > 0)
    : [];

  const revealItem = (id: string) => {
    const element = window.document.getElementById(`item-${id}`);
    if (element === null) return;
    element.scrollIntoView();
    element.classList.add("flash");
    const existing = flashTimersRef.current.get(id);
    if (existing !== undefined) {
      clearTimeout(existing);
    }
    const timeoutId = setTimeout(() => {
      element.classList.remove("flash");
      flashTimersRef.current.delete(id);
    }, FLASH_DURATION_MS);
    flashTimersRef.current.set(id, timeoutId);
  };

  const handleResultClick = (result: SearchResult) => {
    if (result.kind === "table") {
      if (activeSession(document).activeTableIds.includes(result.id)) {
        revealItem(result.id);
      } else {
        dispatch({ type: "ADD_ACTIVE_TABLE", tableId: result.id });
      }
    } else if (result.kind === "creature") {
      dispatch({ type: "OPEN_CREATURE_TAB", creatureId: result.id });
    } else {
      revealItem(result.id);
    }
  };

  const openFeature = FEATURE_REGISTRY.find(
    (feature) => feature.id === openFeatureId,
  );
  const ActivePanel =
    openFeature === undefined ? null : openFeature.SidebarPanel;

  return (
    <aside aria-label="Dashboard sidebar" className="sidebar">
      <WorkspaceBar />
      <div className="sidebar__search">
        <input
          type="text"
          className="sidebar__search-input"
          aria-label="Search tables, creatures, and active items"
          placeholder="Search..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setQuery("");
            }
          }}
        />
      </div>
      {hasQuery && (
        <div className="search-results">
          {groups.length === 0 ? (
            <p className="empty-hint search-results__empty">No matches.</p>
          ) : (
            groups.map(({ feature, results }) => (
              <section
                key={feature.id}
                className="search-group"
                aria-label={feature.label}
              >
                <h3 className="search-group__label">{feature.label}</h3>
                <ul className="search-group__list">
                  {results.map((result) => (
                    <li key={`${result.kind}-${result.id}`}>
                      <button
                        type="button"
                        className="search-result"
                        onClick={() => handleResultClick(result)}
                      >
                        <span className="search-result__title">
                          {result.title}
                        </span>
                        <span className="search-result__subtitle">
                          {result.subtitle}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      )}
      <nav className="sidebar__menu" aria-label="Add to dashboard">
        <h2 className="sidebar__heading">Add to dashboard</h2>
        <div className="sidebar__feature-list">
          {FEATURE_REGISTRY.map((feature) => (
            <button
              key={feature.id}
              type="button"
              className="sidebar__feature-button"
              aria-label={feature.label}
              aria-pressed={openFeatureId === feature.id}
              onClick={() =>
                setOpenFeatureId((current) =>
                  current === feature.id ? null : feature.id,
                )
              }
            >
              <span className="sidebar__feature-label">{feature.label}</span>
              <span className="sidebar__feature-description">
                {feature.description}
              </span>
            </button>
          ))}
        </div>
      </nav>
      {ActivePanel !== null ? (
        <ActivePanel onClose={() => setOpenFeatureId(null)} />
      ) : (
        <p className="empty-hint sidebar__empty">
          Select a feature to add tools.
        </p>
      )}
    </aside>
  );
}
