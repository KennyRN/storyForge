import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { startApp } from "./app";

// The window's only routes to the outside: this app's own commands and events (src-tauri/capabilities/main.json).
void startApp({ invoke: (cmd, args) => invoke(cmd, args), listen: (event, handler) => listen(event, (e) => handler(e.payload)) }, document.getElementById("app") as HTMLElement);
