use crate::storage::get_app_data_dir;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::fs::OpenOptions;
use std::io::Write;
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticEntry {
    pub timestamp: String,
    pub level: String, // "info" | "success" | "warning" | "error"
    pub event: String,
    pub account: Option<String>,
    pub detail: String,
}

pub struct DiagnosticLogger {
    entries: Mutex<Vec<DiagnosticEntry>>,
}

impl DiagnosticLogger {
    pub fn new() -> Self {
        Self {
            entries: Mutex::new(Vec::new()),
        }
    }

    pub fn log(
        &self,
        level: &str,
        event: &str,
        account: Option<&str>,
        detail: impl Into<String>,
    ) {
        let mut text = detail.into();
        // Never allow accidental session cookies or tickets into diagnostic logs
        if text.contains("WARNING:-DO-NOT-SHARE-THIS") || text.contains(".ROBLOSECURITY") {
            text = "[REDACTED SENSITIVE AUTH DATA]".to_string();
        }

        let entry = DiagnosticEntry {
            timestamp: Utc::now().to_rfc3339(),
            level: level.to_string(),
            event: event.to_string(),
            account: account.map(|s| s.to_string()),
            detail: text.clone(),
        };

        if let Ok(mut list) = self.entries.lock() {
            list.insert(0, entry.clone());
            if list.len() > 200 {
                list.truncate(200);
            }
        }

        let log_path = get_app_data_dir().join("diagnostics.log");
        if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(log_path) {
            let acc_str = account.unwrap_or("-");
            let _ = writeln!(
                f,
                "[{}] [{}] [{}] [{}] {}",
                entry.timestamp,
                entry.level.to_uppercase(),
                entry.event,
                acc_str,
                text
            );
        }
    }

    pub fn recent(&self) -> Vec<DiagnosticEntry> {
        self.entries
            .lock()
            .map(|l| l.clone())
            .unwrap_or_default()
    }

    pub fn clear(&self) {
        if let Ok(mut list) = self.entries.lock() {
            list.clear();
        }
        let log_path = get_app_data_dir().join("diagnostics.log");
        let _ = std::fs::write(log_path, "");
    }

    pub fn log_file_path() -> String {
        get_app_data_dir()
            .join("diagnostics.log")
            .to_string_lossy()
            .to_string()
    }
}
