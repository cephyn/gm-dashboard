use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const SCHEMA_VERSION: u32 = 2;
const DEFAULT_WORKSPACE_ID: &str = "default";
const DEFAULT_WORKSPACE_NAME: &str = "Default";

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppDocument {
    pub schema_version: u32,
    pub library: Library,
    pub workspaces: Vec<Workspace>,
    pub active_workspace_id: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Workspace {
    pub id: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub theme: Option<WorkspaceTheme>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color_mode: Option<WorkspaceColorMode>,
    pub session: Session,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub enum WorkspaceTheme {
    #[serde(rename = "default")]
    Default,
    #[serde(rename = "fantasy")]
    Fantasy,
    #[serde(rename = "sci-fi")]
    SciFi,
    #[serde(rename = "modern")]
    Modern,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub enum WorkspaceColorMode {
    #[serde(rename = "light")]
    Light,
    #[serde(rename = "dark")]
    Dark,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct V1AppDocument {
    schema_version: u32,
    library: Library,
    session: Session,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Library {
    pub tables: Vec<RandomTable>,
    pub creatures: Vec<Creature>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub timers: Vec<Timer>,
    #[serde(default)]
    pub timer_groups: Vec<TimerGroup>,
    #[serde(default)]
    pub panel_sizes: PanelSizes,
    pub active_table_ids: Vec<String>,
    pub table_results: HashMap<String, RollResult>,
    pub trackers: Vec<HealthTracker>,
    pub open_creature_ids: Vec<String>,
    #[serde(default)]
    pub active_creature_tab_id: Option<String>,
    pub stat_block_drawer_expanded: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RandomTable {
    pub id: String,
    pub name: String,
    pub description: String,
    pub tags: Vec<String>,
    pub entries: Vec<RandomTableEntry>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RandomTableEntry {
    pub id: String,
    pub text: String,
    pub weight: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Creature {
    pub id: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub library: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub system: Option<String>,
    pub tags: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_hp: Option<f64>,
    pub fields: Vec<CreatureField>,
    pub notes: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatureField {
    pub id: String,
    pub label: String,
    pub value: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthTracker {
    pub id: String,
    pub name: String,
    pub pool_label: String,
    pub current: f64,
    pub max: f64,
    pub step: f64,
    pub note: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub creature_id: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Timer {
    pub id: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub r#type: Option<TimerType>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub initial_value: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub group_id: Option<String>,
    pub duration_ms: u64,
    pub remaining_ms: u64,
    pub status: TimerStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ends_at: Option<u64>,
    pub muted: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TimerType {
    Clock,
    Incremental,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimerGroup {
    pub id: String,
    pub name: String,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PanelSizes {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sidebar_width: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub top_height: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub right_width: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub drawer_height: Option<u32>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TimerStatus {
    Idle,
    Running,
    Paused,
    Finished,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RollResult {
    pub entry_id: String,
    pub text: String,
    pub rolled_at: u64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "status")]
pub enum LoadOutcome {
    #[serde(rename = "ok")]
    Ok { document: AppDocument },
    #[serde(rename = "empty")]
    Empty,
    #[serde(rename = "error")]
    Error { message: String },
}

pub fn load_from_path(path: &Path) -> LoadOutcome {
    let bytes = match std::fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == ErrorKind::NotFound => return LoadOutcome::Empty,
        Err(error) => {
            return LoadOutcome::Error {
                message: format!("Failed to read {}: {}", path.display(), error),
            };
        }
    };

    let value: serde_json::Value = match serde_json::from_slice(&bytes) {
        Ok(value) => value,
        Err(error) => return backup_and_error(path, format!("Invalid app data: {error}.")),
    };
    let version = match value
        .get("schemaVersion")
        .and_then(serde_json::Value::as_u64)
    {
        Some(version) => version,
        None => {
            return backup_and_error(
                path,
                "Invalid app data: invalid or missing schemaVersion.".to_string(),
            );
        }
    };
    match version {
        1 => match serde_json::from_value::<V1AppDocument>(value) {
            Ok(v1) => LoadOutcome::Ok {
                document: migrate_v1(v1),
            },
            Err(error) => backup_and_error(path, format!("Invalid app data: {error}.")),
        },
        version if version == u64::from(SCHEMA_VERSION) => {
            match serde_json::from_value::<AppDocument>(value) {
                Ok(document) => match validate_document(&document) {
                    Ok(()) => LoadOutcome::Ok { document },
                    Err(reason) => backup_and_error(path, format!("Invalid app data: {reason}.")),
                },
                Err(error) => backup_and_error(path, format!("Invalid app data: {error}.")),
            }
        }
        version => backup_and_error(path, format!("Unsupported schema version {version}.")),
    }
}

fn migrate_v1(document: V1AppDocument) -> AppDocument {
    debug_assert_eq!(document.schema_version, 1);
    AppDocument {
        schema_version: SCHEMA_VERSION,
        library: document.library,
        workspaces: vec![Workspace {
            id: DEFAULT_WORKSPACE_ID.to_string(),
            name: DEFAULT_WORKSPACE_NAME.to_string(),
            theme: None,
            color_mode: None,
            session: document.session,
        }],
        active_workspace_id: DEFAULT_WORKSPACE_ID.to_string(),
    }
}

fn validate_document(document: &AppDocument) -> Result<(), String> {
    if document.workspaces.is_empty() {
        return Err("workspaces must not be empty".to_string());
    }
    if !document
        .workspaces
        .iter()
        .any(|workspace| workspace.id == document.active_workspace_id)
    {
        return Err(format!(
            "active workspace '{}' was not found",
            document.active_workspace_id
        ));
    }
    Ok(())
}

fn backup_and_error(path: &Path, reason: String) -> LoadOutcome {
    match backup_file(path) {
        Ok(backup_path) => {
            let backup_name = backup_path
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or("backup file");
            LoadOutcome::Error {
                message: format!("{reason} Backed up to {backup_name}."),
            }
        }
        Err(error) => LoadOutcome::Error {
            message: format!("{reason} {error}"),
        },
    }
}

fn backup_file(path: &Path) -> Result<PathBuf, String> {
    let parent = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis();
    let mut attempt = 0u32;
    loop {
        let file_name = if attempt == 0 {
            format!("app-data.backup-{millis}.json")
        } else {
            format!("app-data.backup-{millis}-{attempt}.json")
        };
        let candidate = parent.join(file_name);
        if candidate.exists() {
            attempt += 1;
            continue;
        }
        std::fs::rename(path, &candidate)
            .map_err(|error| format!("Failed to back up {}: {}", path.display(), error))?;
        return Ok(candidate);
    }
}

pub fn save_to_path(path: &Path, document: &AppDocument) -> Result<(), String> {
    let parent = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    std::fs::create_dir_all(parent)
        .map_err(|error| format!("Failed to create {}: {}", parent.display(), error))?;
    let bytes = serde_json::to_vec_pretty(document)
        .map_err(|error| format!("Failed to serialize app data: {}", error))?;
    let tmp_path = parent.join("app-data.json.tmp");
    if let Err(error) = std::fs::write(&tmp_path, bytes) {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(format!("Failed to write {}: {}", tmp_path.display(), error));
    }
    if let Err(error) = std::fs::rename(&tmp_path, path) {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(format!("Failed to replace {}: {}", path.display(), error));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;
    use std::ops::Deref;
    use std::path::{Path, PathBuf};
    use std::time::{SystemTime, UNIX_EPOCH};

    struct TestDir(PathBuf);

    impl Deref for TestDir {
        type Target = PathBuf;

        fn deref(&self) -> &Self::Target {
            &self.0
        }
    }

    impl AsRef<Path> for TestDir {
        fn as_ref(&self) -> &Path {
            self.0.as_path()
        }
    }

    impl Drop for TestDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn test_dir(name: &str) -> TestDir {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system time is after unix epoch")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!(
            "gm-dashboard-storage-{}-{}-{}",
            std::process::id(),
            name,
            nanos
        ));
        std::fs::create_dir_all(&dir).expect("create test directory");
        TestDir(dir)
    }

    fn sample_document() -> AppDocument {
        AppDocument {
            schema_version: 2,
            library: Library {
                tables: vec![RandomTable {
                    id: "table-1".to_string(),
                    name: "Loot".to_string(),
                    description: "Loot table".to_string(),
                    tags: vec!["loot".to_string()],
                    entries: vec![RandomTableEntry {
                        id: "entry-1".to_string(),
                        text: "Gold".to_string(),
                        weight: 2.0,
                    }],
                }],
                creatures: vec![Creature {
                    id: "creature-1".to_string(),
                    name: "Goblin".to_string(),
                    library: Some("Monsters".to_string()),
                    system: Some("D&D".to_string()),
                    tags: vec!["humanoid".to_string()],
                    max_hp: Some(7.0),
                    fields: vec![CreatureField {
                        id: "field-1".to_string(),
                        label: "AC".to_string(),
                        value: "15".to_string(),
                    }],
                    notes: "Sneaky".to_string(),
                }],
            },
            workspaces: vec![Workspace {
                id: "default".to_string(),
                name: "Default".to_string(),
                theme: None,
                color_mode: None,
                session: Session {
                    timers: vec![Timer {
                        id: "timer-1".to_string(),
                        name: "Round".to_string(),
                        r#type: None,
                        initial_value: None,
                        value: None,
                        group_id: None,
                        duration_ms: 60_000,
                        remaining_ms: 45_000,
                        status: TimerStatus::Running,
                        ends_at: Some(1_700_000_000_000),
                        muted: true,
                    }],
                    timer_groups: vec![],
                    active_table_ids: vec!["table-1".to_string()],
                    table_results: HashMap::from([(
                        "table-1".to_string(),
                        RollResult {
                            entry_id: "entry-1".to_string(),
                            text: "Gold".to_string(),
                            rolled_at: 1_700_000_000_000,
                        },
                    )]),
                    trackers: vec![HealthTracker {
                        id: "tracker-1".to_string(),
                        name: "Goblin HP".to_string(),
                        pool_label: "HP".to_string(),
                        current: 5.0,
                        max: 7.0,
                        step: 1.0,
                        note: "poisoned".to_string(),
                        creature_id: Some("creature-1".to_string()),
                    }],
                    panel_sizes: PanelSizes {
                        sidebar_width: Some(280),
                        top_height: Some(140),
                        right_width: Some(320),
                        drawer_height: Some(220),
                    },
                    open_creature_ids: vec!["creature-1".to_string()],
                    active_creature_tab_id: Some("creature-1".to_string()),
                    stat_block_drawer_expanded: true,
                },
            }],
            active_workspace_id: "default".to_string(),
        }
    }

    #[test]
    fn missing_file_is_empty() {
        let dir = test_dir("missing");
        assert_eq!(
            load_from_path(&dir.join("app-data.json")),
            LoadOutcome::Empty
        );
    }

    #[test]
    fn saves_and_loads_round_trip() {
        let dir = test_dir("roundtrip");
        let path = dir.join("app-data.json");
        let doc = sample_document();
        save_to_path(&path, &doc).unwrap();
        assert_eq!(load_from_path(&path), LoadOutcome::Ok { document: doc });
    }

    #[test]
    fn creature_library_round_trips_and_omits_none() {
        let dir = test_dir("creature-library");
        let path = dir.join("app-data.json");
        let doc = sample_document();
        save_to_path(&path, &doc).unwrap();
        assert_eq!(load_from_path(&path), LoadOutcome::Ok { document: doc });

        let mut json = serde_json::to_value(sample_document()).unwrap();
        json["library"]["creatures"][0]
            .as_object_mut()
            .unwrap()
            .remove("library");
        let no_library: AppDocument = serde_json::from_value(json).unwrap();
        assert_eq!(no_library.library.creatures[0].library, None);
        let value = serde_json::to_value(&no_library).unwrap();
        assert!(value["library"]["creatures"][0].get("library").is_none());
    }

    #[test]
    fn incremental_timer_values_survive_storage_round_trip() {
        let dir = test_dir("incremental");
        let path = dir.join("app-data.json");
        let mut json = serde_json::to_value(sample_document()).unwrap();
        json["workspaces"][0]["session"]["timerGroups"] =
            serde_json::json!([{ "id": "group-1", "name": "Initiative" }]);
        json["workspaces"][0]["session"]["timers"][0]["type"] = serde_json::json!("incremental");
        json["workspaces"][0]["session"]["timers"][0]["initialValue"] = serde_json::json!(4);
        json["workspaces"][0]["session"]["timers"][0]["value"] = serde_json::json!(2);
        json["workspaces"][0]["session"]["timers"][0]["groupId"] = serde_json::json!("group-1");
        let document: AppDocument = serde_json::from_value(json).unwrap();
        save_to_path(&path, &document).unwrap();
        assert_eq!(load_from_path(&path), LoadOutcome::Ok { document });
        let saved: serde_json::Value =
            serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
        assert_eq!(
            saved["workspaces"][0]["session"]["timerGroups"][0]["id"],
            "group-1"
        );
        assert_eq!(
            saved["workspaces"][0]["session"]["timerGroups"][0]["name"],
            "Initiative"
        );
        assert_eq!(
            saved["workspaces"][0]["session"]["timers"][0]["type"],
            "incremental"
        );
        assert_eq!(
            saved["workspaces"][0]["session"]["timers"][0]["initialValue"],
            4
        );
        assert_eq!(saved["workspaces"][0]["session"]["timers"][0]["value"], 2);
        assert_eq!(
            saved["workspaces"][0]["session"]["timers"][0]["groupId"],
            "group-1"
        );
    }

    #[test]
    fn panel_sizes_survive_storage_round_trip_in_typescript_shape() {
        let dir = test_dir("panel-sizes");
        let path = dir.join("app-data.json");
        let document = sample_document();
        save_to_path(&path, &document).unwrap();
        assert_eq!(load_from_path(&path), LoadOutcome::Ok { document });
        let saved: serde_json::Value =
            serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
        assert_eq!(
            saved["workspaces"][0]["session"]["panelSizes"]["sidebarWidth"],
            280
        );
        assert_eq!(
            saved["workspaces"][0]["session"]["panelSizes"]["topHeight"],
            140
        );
        assert_eq!(
            saved["workspaces"][0]["session"]["panelSizes"]["rightWidth"],
            320
        );
        assert_eq!(
            saved["workspaces"][0]["session"]["panelSizes"]["drawerHeight"],
            220
        );
    }

    #[test]
    fn malformed_json_is_backed_up_and_errors() {
        let dir = test_dir("malformed");
        let path = dir.join("app-data.json");
        std::fs::write(&path, b"{not valid json").unwrap();
        let outcome = load_from_path(&path);
        assert!(matches!(outcome, LoadOutcome::Error { .. }));
        assert!(!path.exists());
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
    }

    #[test]
    fn unsupported_schema_version_is_backed_up_and_errors() {
        let dir = test_dir("version");
        let path = dir.join("app-data.json");
        let mut value = serde_json::to_value(sample_document()).unwrap();
        value["schemaVersion"] = serde_json::json!(3);
        std::fs::write(&path, serde_json::to_vec(&value).unwrap()).unwrap();
        let outcome = load_from_path(&path);
        assert!(matches!(outcome, LoadOutcome::Error { .. }));
        assert!(!path.exists());
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
    }

    #[test]
    fn invalid_schema_version_is_backed_up_and_errors() {
        for (name, schema_version) in [
            ("negative", serde_json::json!(-1)),
            ("fractional", serde_json::json!(1.5)),
            ("string", serde_json::json!("2")),
            ("null", serde_json::json!(null)),
        ] {
            let dir = test_dir(&format!("invalid-version-{name}"));
            let path = dir.join("app-data.json");
            let mut value = serde_json::to_value(sample_document()).unwrap();
            value["schemaVersion"] = schema_version;
            std::fs::write(&path, serde_json::to_vec(&value).unwrap()).unwrap();
            match load_from_path(&path) {
                LoadOutcome::Error { message } => assert!(
                    message.contains("invalid or missing schemaVersion"),
                    "unexpected message: {message}"
                ),
                other => panic!("expected error outcome, got {other:?}"),
            }
            assert!(!path.exists());
            assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
        }
    }

    #[test]
    fn save_replaces_existing_document() {
        let dir = test_dir("replace");
        let path = dir.join("app-data.json");
        save_to_path(&path, &sample_document()).unwrap();
        let mut changed = sample_document();
        changed.workspaces[0].session.trackers[0].current = -3.0;
        save_to_path(&path, &changed).unwrap();
        assert_eq!(load_from_path(&path), LoadOutcome::Ok { document: changed });
    }

    #[test]
    fn omitted_optional_fields_deserialize_as_none() {
        let dir = test_dir("optional");
        let path = dir.join("app-data.json");
        let json = serde_json::json!({
            "schemaVersion": 2,
            "library": {
                "tables": [],
                "creatures": [{
                    "id": "creature-1",
                    "name": "Cat",
                    "tags": [],
                    "fields": [],
                    "notes": ""
                }]
            },
            "workspaces": [{
                "id": "default",
                "name": "Default",
                "session": {
                    "timers": [{
                        "id": "timer-1",
                        "name": "Timer",
                        "durationMs": 1000,
                        "remainingMs": 1000,
                        "status": "idle",
                        "muted": false
                    }],
                    "activeTableIds": [],
                    "tableResults": {},
                    "trackers": [{
                        "id": "tracker-1",
                        "name": "HP",
                        "poolLabel": "HP",
                        "current": 0,
                        "max": 0,
                        "step": 1,
                        "note": ""
                    }],
                    "openCreatureIds": [],
                    "statBlockDrawerExpanded": false
                }
            }],
            "activeWorkspaceId": "default"
        });
        std::fs::write(&path, serde_json::to_vec(&json).unwrap()).unwrap();
        match load_from_path(&path) {
            LoadOutcome::Ok { document } => {
                assert_eq!(document.active_workspace_id, "default");
                assert_eq!(document.workspaces.len(), 1);
                assert_eq!(document.workspaces[0].id, "default");
                assert_eq!(document.workspaces[0].name, "Default");
                assert_eq!(document.workspaces[0].theme, None);
                assert_eq!(document.workspaces[0].color_mode, None);
                let session = &document.workspaces[0].session;
                assert_eq!(document.library.creatures[0].system, None);
                assert_eq!(document.library.creatures[0].max_hp, None);
                assert_eq!(session.timers[0].ends_at, None);
                assert_eq!(session.timers[0].group_id, None);
                assert!(session.timer_groups.is_empty());
                assert_eq!(session.panel_sizes, PanelSizes::default());
                assert_eq!(session.trackers[0].creature_id, None);
                assert_eq!(session.active_creature_tab_id, None);
            }
            other => panic!("expected ok outcome, got {other:?}"),
        }
    }

    #[test]
    fn load_outcome_serializes_to_typescript_shape() {
        let ok = serde_json::to_value(LoadOutcome::Ok {
            document: sample_document(),
        })
        .unwrap();
        assert_eq!(ok["status"], "ok");
        assert_eq!(ok["document"]["schemaVersion"], 2);
        assert_eq!(ok["document"]["activeWorkspaceId"], "default");
        assert_eq!(ok["document"]["workspaces"][0]["id"], "default");
        assert_eq!(ok["document"]["workspaces"][0]["name"], "Default");
        assert_eq!(
            ok["document"]["workspaces"][0]["session"]["timers"][0]["id"],
            "timer-1"
        );
        assert_eq!(
            serde_json::to_value(LoadOutcome::Empty).unwrap(),
            serde_json::json!({ "status": "empty" })
        );
        assert_eq!(
            serde_json::to_value(LoadOutcome::Error {
                message: "bad".to_string()
            })
            .unwrap(),
            serde_json::json!({ "status": "error", "message": "bad" })
        );
    }

    #[test]
    fn v1_document_migrates_to_default_workspace() {
        let dir = test_dir("v1-migration");
        let path = dir.join("app-data.json");
        let json = serde_json::json!({
            "schemaVersion": 1,
            "library": {
                "tables": [{
                    "id": "table-1",
                    "name": "Loot",
                    "description": "Loot table",
                    "tags": ["loot"],
                    "entries": [{
                        "id": "entry-1",
                        "text": "Gold",
                        "weight": 2
                    }]
                }],
                "creatures": [{
                    "id": "creature-1",
                    "name": "Goblin",
                    "system": "D&D",
                    "tags": ["humanoid"],
                    "maxHp": 7,
                    "fields": [{
                        "id": "field-1",
                        "label": "AC",
                        "value": "15"
                    }],
                    "notes": "Sneaky"
                }]
            },
            "session": {
                "timers": [{
                    "id": "timer-1",
                    "name": "Round",
                    "durationMs": 60000,
                    "remainingMs": 45000,
                    "status": "running",
                    "endsAt": 1_700_000_000_000u64,
                    "muted": true
                }],
                "panelSizes": {
                    "sidebarWidth": 280,
                    "topHeight": 140,
                    "rightWidth": 320,
                    "drawerHeight": 220
                },
                "activeTableIds": ["table-1"],
                "tableResults": {
                    "table-1": {
                        "entryId": "entry-1",
                        "text": "Gold",
                        "rolledAt": 1_700_000_000_000u64
                    }
                },
                "trackers": [{
                    "id": "tracker-1",
                    "name": "Goblin HP",
                    "poolLabel": "HP",
                    "current": 5,
                    "max": 7,
                    "step": 1,
                    "note": "poisoned",
                    "creatureId": "creature-1"
                }],
                "openCreatureIds": ["creature-1"],
                "activeCreatureTabId": "creature-1",
                "statBlockDrawerExpanded": true
            }
        });
        std::fs::write(&path, serde_json::to_vec(&json).unwrap()).unwrap();
        let v1: V1AppDocument = serde_json::from_value(json).unwrap();
        let document = match load_from_path(&path) {
            LoadOutcome::Ok { document } => document,
            other => panic!("expected ok outcome, got {other:?}"),
        };
        assert_eq!(document.schema_version, 2);
        assert_eq!(document.library, v1.library);
        assert_eq!(document.workspaces.len(), 1);
        assert_eq!(document.workspaces[0].id, "default");
        assert_eq!(document.workspaces[0].name, "Default");
        assert_eq!(document.workspaces[0].theme, None);
        assert_eq!(document.workspaces[0].color_mode, None);
        assert_eq!(
            document.workspaces[0].session,
            Session {
                timers: vec![Timer {
                    id: "timer-1".to_string(),
                    name: "Round".to_string(),
                    r#type: None,
                    initial_value: None,
                    value: None,
                    group_id: None,
                    duration_ms: 60_000,
                    remaining_ms: 45_000,
                    status: TimerStatus::Running,
                    ends_at: Some(1_700_000_000_000),
                    muted: true,
                }],
                timer_groups: vec![],
                panel_sizes: PanelSizes {
                    sidebar_width: Some(280),
                    top_height: Some(140),
                    right_width: Some(320),
                    drawer_height: Some(220),
                },
                active_table_ids: vec!["table-1".to_string()],
                table_results: HashMap::from([(
                    "table-1".to_string(),
                    RollResult {
                        entry_id: "entry-1".to_string(),
                        text: "Gold".to_string(),
                        rolled_at: 1_700_000_000_000,
                    },
                )]),
                trackers: vec![HealthTracker {
                    id: "tracker-1".to_string(),
                    name: "Goblin HP".to_string(),
                    pool_label: "HP".to_string(),
                    current: 5.0,
                    max: 7.0,
                    step: 1.0,
                    note: "poisoned".to_string(),
                    creature_id: Some("creature-1".to_string()),
                }],
                open_creature_ids: vec!["creature-1".to_string()],
                active_creature_tab_id: Some("creature-1".to_string()),
                stat_block_drawer_expanded: true,
            }
        );
        assert_eq!(document.active_workspace_id, "default");
        let session = &document.workspaces[0].session;
        assert_eq!(session.timers[0].status, TimerStatus::Running);
        assert_eq!(session.timers[0].ends_at, Some(1_700_000_000_000));
        assert_eq!(session.active_table_ids, vec!["table-1".to_string()]);
        assert_eq!(session.table_results["table-1"].entry_id, "entry-1");
        assert_eq!(session.trackers[0].current, 5.0);
        assert_eq!(session.open_creature_ids, vec!["creature-1".to_string()]);
        assert_eq!(
            session.active_creature_tab_id,
            Some("creature-1".to_string())
        );
        assert_eq!(session.panel_sizes.sidebar_width, Some(280));
        assert_eq!(session.panel_sizes.drawer_height, Some(220));

        save_to_path(&path, &document).unwrap();
        let saved: serde_json::Value =
            serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(saved["schemaVersion"], 2);
        assert_eq!(saved["activeWorkspaceId"], "default");
        assert_eq!(saved["workspaces"][0]["id"], "default");
        assert_eq!(saved["workspaces"][0]["name"], "Default");
        assert_eq!(
            saved["workspaces"][0]["session"]["timers"][0]["status"],
            "running"
        );
        assert_eq!(
            saved["workspaces"][0]["session"]["activeTableIds"][0],
            "table-1"
        );
        assert_eq!(
            saved["workspaces"][0]["session"]["tableResults"]["table-1"]["entryId"],
            "entry-1"
        );
        assert_eq!(
            saved["workspaces"][0]["session"]["trackers"][0]["current"],
            5.0
        );
        assert_eq!(
            saved["workspaces"][0]["session"]["openCreatureIds"][0],
            "creature-1"
        );
        assert_eq!(
            saved["workspaces"][0]["session"]["activeCreatureTabId"],
            "creature-1"
        );
        assert_eq!(
            saved["workspaces"][0]["session"]["panelSizes"]["sidebarWidth"],
            280
        );
        assert_eq!(
            saved["workspaces"][0]["session"]["panelSizes"]["drawerHeight"],
            220
        );
        assert!(saved.get("session").is_none());
    }

    #[test]
    fn v2_with_unknown_active_workspace_is_backed_up_and_errors() {
        let dir = test_dir("bad-active-workspace");
        let path = dir.join("app-data.json");
        let mut value = serde_json::to_value(sample_document()).unwrap();
        value["activeWorkspaceId"] = serde_json::json!("missing");
        std::fs::write(&path, serde_json::to_vec(&value).unwrap()).unwrap();
        let outcome = load_from_path(&path);
        assert!(matches!(outcome, LoadOutcome::Error { .. }));
        assert!(!path.exists());
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
    }

    #[test]
    fn v2_with_no_workspaces_is_backed_up_and_errors() {
        let dir = test_dir("no-workspaces");
        let path = dir.join("app-data.json");
        let mut value = serde_json::to_value(sample_document()).unwrap();
        value["workspaces"] = serde_json::json!([]);
        std::fs::write(&path, serde_json::to_vec(&value).unwrap()).unwrap();
        let outcome = load_from_path(&path);
        assert!(matches!(outcome, LoadOutcome::Error { .. }));
        assert!(!path.exists());
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
    }

    #[test]
    fn workspace_theme_round_trips_and_is_omitted_when_none() {
        let mut doc = sample_document();
        doc.workspaces[0].theme = Some(WorkspaceTheme::SciFi);
        let value = serde_json::to_value(&doc).unwrap();
        assert_eq!(value["workspaces"][0]["theme"], "sci-fi");
        let round_trip: AppDocument = serde_json::from_value(value).unwrap();
        assert_eq!(round_trip.workspaces[0].theme, Some(WorkspaceTheme::SciFi));

        doc.workspaces[0].theme = None;
        let value = serde_json::to_value(&doc).unwrap();
        assert!(value["workspaces"][0].get("theme").is_none());
        let round_trip: AppDocument = serde_json::from_value(value).unwrap();
        assert_eq!(round_trip.workspaces[0].theme, None);
    }

    #[test]
    fn workspace_theme_deserializes_all_known_values() {
        for (label, theme) in [
            ("default", WorkspaceTheme::Default),
            ("fantasy", WorkspaceTheme::Fantasy),
            ("sci-fi", WorkspaceTheme::SciFi),
            ("modern", WorkspaceTheme::Modern),
        ] {
            let mut value = serde_json::to_value(sample_document()).unwrap();
            value["workspaces"][0]["theme"] = serde_json::json!(label);
            let doc: AppDocument = serde_json::from_value(value).unwrap();
            assert_eq!(doc.workspaces[0].theme, Some(theme));
        }
    }

    #[test]
    fn invalid_workspace_theme_is_backed_up_and_errors() {
        let dir = test_dir("invalid-theme");
        let path = dir.join("app-data.json");
        let mut value = serde_json::to_value(sample_document()).unwrap();
        value["workspaces"][0]["theme"] = serde_json::json!("horror");
        std::fs::write(&path, serde_json::to_vec(&value).unwrap()).unwrap();
        let outcome = load_from_path(&path);
        assert!(matches!(outcome, LoadOutcome::Error { .. }));
        assert!(!path.exists());
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
    }

    #[test]
    fn workspace_color_mode_round_trips_and_is_omitted_when_none() {
        let mut doc = sample_document();
        doc.workspaces[0].color_mode = Some(WorkspaceColorMode::Dark);
        let value = serde_json::to_value(&doc).unwrap();
        assert_eq!(value["workspaces"][0]["colorMode"], "dark");
        let round_trip: AppDocument = serde_json::from_value(value).unwrap();
        assert_eq!(
            round_trip.workspaces[0].color_mode,
            Some(WorkspaceColorMode::Dark)
        );

        doc.workspaces[0].color_mode = None;
        let value = serde_json::to_value(&doc).unwrap();
        assert!(value["workspaces"][0].get("colorMode").is_none());
        let round_trip: AppDocument = serde_json::from_value(value).unwrap();
        assert_eq!(round_trip.workspaces[0].color_mode, None);
    }

    #[test]
    fn workspace_color_mode_deserializes_all_known_values() {
        for (label, mode) in [
            ("light", WorkspaceColorMode::Light),
            ("dark", WorkspaceColorMode::Dark),
        ] {
            let mut value = serde_json::to_value(sample_document()).unwrap();
            value["workspaces"][0]["colorMode"] = serde_json::json!(label);
            let doc: AppDocument = serde_json::from_value(value).unwrap();
            assert_eq!(doc.workspaces[0].color_mode, Some(mode));
        }
    }

    #[test]
    fn invalid_workspace_color_mode_is_backed_up_and_errors() {
        let dir = test_dir("invalid-color-mode");
        let path = dir.join("app-data.json");
        let mut value = serde_json::to_value(sample_document()).unwrap();
        value["workspaces"][0]["colorMode"] = serde_json::json!("sepia");
        std::fs::write(&path, serde_json::to_vec(&value).unwrap()).unwrap();
        let outcome = load_from_path(&path);
        assert!(matches!(outcome, LoadOutcome::Error { .. }));
        assert!(!path.exists());
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
    }
}
