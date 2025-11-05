// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{Manager, State};
use std::sync::Mutex;

#[derive(Debug, Serialize, Deserialize, Clone)]
struct Message {
    role: String,
    content: Vec<ContentBlock>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(untagged)]
enum ContentBlock {
    Text {
        #[serde(rename = "type")]
        content_type: String,
        text: String
    },
    Image {
        #[serde(rename = "type")]
        content_type: String,
        source: ImageSource
    },
    Document {
        #[serde(rename = "type")]
        content_type: String,
        source: DocumentSource
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
struct ImageSource {
    #[serde(rename = "type")]
    source_type: String,
    media_type: String,
    data: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
struct DocumentSource {
    #[serde(rename = "type")]
    source_type: String,
    media_type: String,
    data: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct ApiRequest {
    model: String,
    max_tokens: u32,
    messages: Vec<Message>,
}

#[derive(Debug, Serialize, Deserialize)]
struct ApiResponse {
    id: String,
    content: Vec<ApiContentBlock>,
    role: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(untagged)]
enum ApiContentBlock {
    Text {
        #[serde(rename = "type")]
        content_type: String,
        text: String
    },
}

#[derive(Debug, Serialize, Deserialize, Clone)]
struct Conversation {
    id: String,
    title: String,
    messages: Vec<Message>,
    created_at: i64,
    updated_at: i64,
}

#[derive(Debug, Serialize, Deserialize)]
struct FileAttachment {
    name: String,
    mime_type: String,
    data: String,
    size: usize,
}

struct AppState {
    api_key: Mutex<Option<String>>,
}

#[tauri::command]
async fn send_message(
    api_key: String,
    messages: Vec<Message>,
) -> Result<String, String> {
    let client = reqwest::Client::new();

    let request = ApiRequest {
        model: "claude-sonnet-4-5-20250929".to_string(),
        max_tokens: 8096,
        messages,
    };

    let response = client
        .post("https://api.anthropic.com/v1/messages")
        .header("x-api-key", api_key)
        .header("anthropic-version", "2023-06-01")
        .header("content-type", "application/json")
        .json(&request)
        .send()
        .await
        .map_err(|e| format!("Network error: {}", e))?;

    if !response.status().is_success() {
        let status = response.status();
        let error_text = response.text().await.unwrap_or_else(|_| "Unknown error".to_string());
        return Err(format!("API error ({}): {}", status, error_text));
    }

    let api_response: ApiResponse = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse response: {}", e))?;

    // Extract text from response
    let text = api_response.content.iter()
        .filter_map(|block| match block {
            ApiContentBlock::Text { text, .. } => Some(text.clone()),
        })
        .collect::<Vec<_>>()
        .join("\n");

    Ok(text)
}

#[tauri::command]
async fn save_api_key(api_key: String) -> Result<(), String> {
    let entry = keyring::Entry::new("prism", "anthropic_api_key")
        .map_err(|e| format!("Failed to access keyring: {}", e))?;

    entry
        .set_password(&api_key)
        .map_err(|e| format!("Failed to save API key: {}", e))?;

    Ok(())
}

#[tauri::command]
async fn load_api_key() -> Result<String, String> {
    let entry = keyring::Entry::new("prism", "anthropic_api_key")
        .map_err(|e| format!("Failed to access keyring: {}", e))?;

    let password = entry
        .get_password()
        .map_err(|e| format!("No API key found: {}", e))?;

    Ok(password)
}

#[tauri::command]
async fn save_conversation(
    app_handle: tauri::AppHandle,
    conversation: Conversation,
) -> Result<(), String> {
    let app_dir = app_handle
        .path_resolver()
        .app_data_dir()
        .ok_or("Failed to get app data directory")?;

    let conversations_dir = app_dir.join("conversations");
    fs::create_dir_all(&conversations_dir)
        .map_err(|e| format!("Failed to create conversations directory: {}", e))?;

    let file_path = conversations_dir.join(format!("{}.json", conversation.id));
    let json = serde_json::to_string_pretty(&conversation)
        .map_err(|e| format!("Failed to serialize conversation: {}", e))?;

    fs::write(file_path, json)
        .map_err(|e| format!("Failed to write conversation: {}", e))?;

    Ok(())
}

#[tauri::command]
async fn load_conversations(app_handle: tauri::AppHandle) -> Result<Vec<Conversation>, String> {
    let app_dir = app_handle
        .path_resolver()
        .app_data_dir()
        .ok_or("Failed to get app data directory")?;

    let conversations_dir = app_dir.join("conversations");

    if !conversations_dir.exists() {
        return Ok(Vec::new());
    }

    let entries = fs::read_dir(conversations_dir)
        .map_err(|e| format!("Failed to read conversations directory: {}", e))?;

    let mut conversations = Vec::new();

    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read entry: {}", e))?;
        let path = entry.path();

        if path.extension().and_then(|s| s.to_str()) == Some("json") {
            let content = fs::read_to_string(&path)
                .map_err(|e| format!("Failed to read file: {}", e))?;

            let conversation: Conversation = serde_json::from_str(&content)
                .map_err(|e| format!("Failed to parse conversation: {}", e))?;

            conversations.push(conversation);
        }
    }

    // Sort by updated_at descending
    conversations.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));

    Ok(conversations)
}

#[tauri::command]
async fn delete_conversation(
    app_handle: tauri::AppHandle,
    conversation_id: String,
) -> Result<(), String> {
    let app_dir = app_handle
        .path_resolver()
        .app_data_dir()
        .ok_or("Failed to get app data directory")?;

    let file_path = app_dir.join("conversations").join(format!("{}.json", conversation_id));

    if file_path.exists() {
        fs::remove_file(file_path)
            .map_err(|e| format!("Failed to delete conversation: {}", e))?;
    }

    Ok(())
}

#[tauri::command]
async fn read_file_as_base64(file_path: String) -> Result<FileAttachment, String> {
    let path = PathBuf::from(&file_path);

    let data = fs::read(&path)
        .map_err(|e| format!("Failed to read file: {}", e))?;

    let base64_data = base64::Engine::encode(&base64::engine::general_purpose::STANDARD, &data);

    let mime_type = match path.extension().and_then(|s| s.to_str()) {
        Some("png") => "image/png",
        Some("jpg") | Some("jpeg") => "image/jpeg",
        Some("gif") => "image/gif",
        Some("webp") => "image/webp",
        Some("pdf") => "application/pdf",
        Some("txt") => "text/plain",
        Some("md") => "text/markdown",
        Some("json") => "application/json",
        Some("xml") => "application/xml",
        Some("csv") => "text/csv",
        Some("html") | Some("htm") => "text/html",
        Some("js") => "text/javascript",
        Some("ts") => "text/typescript",
        Some("py") => "text/x-python",
        Some("rs") => "text/x-rust",
        Some("java") => "text/x-java",
        Some("c") => "text/x-c",
        Some("cpp") | Some("cc") | Some("cxx") => "text/x-c++",
        Some("go") => "text/x-go",
        Some("rb") => "text/x-ruby",
        Some("php") => "text/x-php",
        Some("swift") => "text/x-swift",
        Some("kt") | Some("kts") => "text/x-kotlin",
        _ => "application/octet-stream",
    }.to_string();

    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("unknown")
        .to_string();

    Ok(FileAttachment {
        name: file_name,
        mime_type,
        data: base64_data,
        size: data.len(),
    })
}

fn main() {
    tauri::Builder::default()
        .manage(AppState {
            api_key: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![
            send_message,
            save_api_key,
            load_api_key,
            save_conversation,
            load_conversations,
            delete_conversation,
            read_file_as_base64,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
