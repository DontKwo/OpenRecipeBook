"""Cross-platform local HTTP loopback host for OpenRecipeBook macOS and Linux bundles."""

from __future__ import annotations

import argparse
import base64
from functools import partial
from http import HTTPStatus
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import json
import mimetypes
import os
from pathlib import Path
import re
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
from typing import Any
from urllib.parse import unquote, urljoin, urlparse
import urllib.error
import urllib.request
import webbrowser

STABLE_PORT_BASE: int = 47815
STABLE_PORT_COUNT: int = 5


def is_trusted_request(host_header: str, origin_header: str, port: int) -> bool:
    """Accept only requests addressed to this loopback server from its own pages."""
    allowed_hosts = (f"127.0.0.1:{port}", f"localhost:{port}")
    if host_header.strip().lower() not in allowed_hosts:
        return False
    if not origin_header:
        return True
    allowed_origins = (f"http://127.0.0.1:{port}", f"http://localhost:{port}")  # noqa: 26
    return origin_header.strip().lower() in allowed_origins


def is_own_instance(port: int) -> bool:
    """Report whether an OpenRecipeBook host already answers on the port."""
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/native/storage-info", timeout=2) as resp:  # noqa: 26
            body = resp.read().decode("utf-8", "replace")
    except OSError:
        return False
    return '"platform"' in body and "desktop" in body


def start_stable_server(handler_cls: Any) -> ThreadingHTTPServer | None:
    """Bind the first free stable port, or return None when another instance owns it."""
    for offset in range(STABLE_PORT_COUNT):
        port = STABLE_PORT_BASE + offset
        try:
            return ThreadingHTTPServer(("127.0.0.1", port), handler_cls)
        except OSError:
            if offset == 0 and is_own_instance(port):
                return None
    return ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)


APP_TITLE: str = "OpenRecipeBook"
USER_AGENT: str = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)
ALLOWED_EXTENSIONS: tuple[str, ...] = (".json", ".zip", ".paprikarecipes", ".txt", ".md", ".jsonld")


def resolve_dist_dir() -> Path:
    """Resolve embedded or workspace Vite dist directory."""
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        frozen_dist = Path(getattr(sys, "_MEIPASS")) / "dist"
        if frozen_dist.exists():
            return frozen_dist
    repo_dist = Path(__file__).resolve().parent.parent / "dist"
    if repo_dist.exists():
        return repo_dist
    raise FileNotFoundError("Compiled dist directory not found.")


def ensure_data_dir(override: str | None) -> Path:
    """Ensure local application config directory exists."""
    target = Path(override) if override else Path.home() / ".local" / "share" / APP_TITLE
    target.mkdir(parents=True, exist_ok=True)
    return target


def get_config_path(data_dir: Path) -> Path:
    """Return path to desktop storage configuration JSON."""
    return data_dir / "storage-config.json"


def read_storage_config(data_dir: Path) -> dict[str, Any]:
    """Read desktop storage configuration JSON."""
    cfg_path = get_config_path(data_dir)
    if cfg_path.exists():
        try:
            loaded = json.loads(cfg_path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                return loaded
        except (OSError, ValueError):
            sys.stderr.write("Ignoring unreadable storage-config.json\n")
    return {}


def save_storage_config(data_dir: Path, next_dir: Path, prev_dir: Path | None) -> None:
    """Persist updated active and previous storage paths."""
    next_dir.mkdir(parents=True, exist_ok=True)
    payload: dict[str, Any] = {"storagePath": str(next_dir)}
    if prev_dir is not None and prev_dir.resolve() != next_dir.resolve():
        payload["previousStoragePath"] = str(prev_dir)
    get_config_path(data_dir).write_text(json.dumps(payload, indent=2), encoding="utf-8")


def get_previous_recipes_dir(data_dir: Path, active_dir: Path) -> Path | None:
    """Return valid previous recipes directory if different from active."""
    raw_prev = str(read_storage_config(data_dir).get("previousStoragePath", "")).strip()
    if not raw_prev:
        return None
    prev = Path(raw_prev)
    if not prev.is_dir() or prev.resolve() == active_dir.resolve():
        return None
    return prev


def ensure_recipes_dir(data_dir: Path, storage_override: str | None) -> Path:
    """Resolve and create the active on-disk recipe directory."""
    if storage_override:
        target = Path(storage_override)
        target.mkdir(parents=True, exist_ok=True)
        return target
    raw_path = str(read_storage_config(data_dir).get("storagePath", "")).strip()
    if raw_path:
        chosen = Path(raw_path)
        chosen.mkdir(parents=True, exist_ok=True)
        return chosen
    default_dir = Path.home() / "Documents" / APP_TITLE / "recipes"
    default_dir.mkdir(parents=True, exist_ok=True)
    return default_dir


def sanitize_filename(raw_name: str) -> str:
    """Strip directory traversal tokens and forbidden path separators."""
    cleaned = raw_name.replace("/", "_").replace("\\", "_").replace("..", "").strip()
    return "" if cleaned in ("", ".") else cleaned


def classify_file(filename: str) -> str:
    """Classify recipe directory entry kind."""
    lower = filename.lower()
    if lower == "library-metadata.json":
        return "metadata"
    if lower.endswith((".recipe.json", ".json", ".jsonld")):
        return "recipe"
    if lower.endswith((".zip", ".paprikarecipes")):
        return "archive"
    if lower.endswith((".txt", ".md")):
        return "text"
    return "other"


def open_folder_in_os(target: Path) -> None:
    """Open recipe folder in the native file manager."""
    if sys.platform == "darwin":
        subprocess.Popen(["open", str(target)])
        return
    if sys.platform.startswith("win"):
        subprocess.Popen(["explorer.exe", str(target)])
        return
    opener = shutil.which("xdg-open")
    if opener:
        subprocess.Popen([opener, str(target)])


def build_storage_info(recipes_dir: Path, data_dir: Path | None = None) -> dict[str, Any]:
    """Enumerate files and metadata inside the active recipe folder."""
    entries: list[dict[str, Any]] = []
    paths = sorted(
        (p for p in recipes_dir.iterdir() if p.is_file()),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    for item in paths:
        kind = classify_file(item.name)
        record: dict[str, Any] = {
            "name": item.name,
            "path": str(item),
            "sizeBytes": item.stat().st_size,
            "updatedAt": str(item.stat().st_mtime),
            "kind": kind,
        }
        if kind == "recipe" and item.stat().st_size < 2 * 1024 * 1024:
            try:
                parsed = json.loads(item.read_text(encoding="utf-8"))
                if parsed.get("format") == "openrecipebook-recipe" and isinstance(parsed.get("recipe"), dict):
                    rec = parsed["recipe"]
                    if rec.get("id"):
                        record["recipeId"] = str(rec["id"])
                    if rec.get("title"):
                        record["recipeTitle"] = str(rec["title"])
                elif parsed.get("title"):
                    if parsed.get("id"):
                        record["recipeId"] = str(parsed["id"])
                    record["recipeTitle"] = str(parsed["title"])
            except (OSError, ValueError):
                record["readError"] = True
        entries.append(record)
    payload: dict[str, Any] = {
        "ok": True,
        "platform": "desktop",
        "storagePath": str(recipes_dir),
        "canOpenSystemFolder": True,
        "canChooseFolder": True,
        "files": entries,
    }
    if data_dir is not None:
        prev_dir = get_previous_recipes_dir(data_dir, recipes_dir)
        if prev_dir is not None:
            payload["previousStoragePath"] = str(prev_dir)
            payload["previousFileCount"] = sum(1 for p in prev_dir.iterdir() if p.is_file())
    return payload


def build_native_bridge_script() -> str:
    """Build inline native bridge injected into index.html."""
    return (
        "<script>(function(){"
        "async function apiPost(path,body){const r=await fetch(path,{method:'POST',"
        "headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})});return await r.json();}"
        "async function apiGet(path){const r=await fetch(path);return await r.json();}"
        "window.nativeApi={"
        "isDesktop:true,isElectron:false,isAndroid:false,"
        "fetchPage:function(url){return apiPost('/api/native/fetch-page',{url:url});},"
        "getStorageInfo:function(){return apiGet('/api/native/storage-info');},"
        "openStorageFolder:function(){return apiPost('/api/native/open-folder',{});},"
        "chooseStorageFolder:function(opts){return apiPost('/api/native/choose-folder',opts||{});},"
        "transferStorageFiles:function(opts){return apiPost('/api/native/transfer-storage-files',opts||{});},"
        "writeStorageFile:function(filename,content){return apiPost('/api/native/write-file',{filename:filename,content:content});},"
        "writeStorageFileBase64:function(filename,base64Data){return apiPost('/api/native/write-file-base64',{filename:filename,base64Data:base64Data});},"
        "readStorageFile:function(filename){return apiPost('/api/native/read-file',{filename:filename});},"
        "deleteStorageFile:function(filename){return apiPost('/api/native/delete-file',{filename:filename});},"
        "pickAndAddFiles:function(){return apiPost('/api/native/pick-files',{});},"
        "saveExportFile:function(opts){return apiPost('/api/native/save-export-file',opts||{});},"
        "quitApp:function(){return apiPost('/api/native/quit',{});},"
        "saveFileDialog:async function(){return null;}"
        "};"
        "})();</script>"
    )


class AppHandler(BaseHTTPRequestHandler):
    """HTTP handler serving Vite assets and /api/native endpoints."""

    def __init__(self, dist_dir: Path, data_dir: Path, storage_override: str | None, *args: Any, **kwargs: Any) -> None:
        self.dist_dir = dist_dir
        self.data_dir = data_dir
        self.storage_override = storage_override
        super().__init__(*args, **kwargs)

    def log_message(self, format: str, *args: Any) -> None:
        """Suppress HTTP access logs in GUI mode."""
        return None

    def _send_bytes(self, status: int, content_type: str, data: bytes) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _send_json(self, payload: dict[str, Any]) -> None:
        self._send_bytes(HTTPStatus.OK, "application/json; charset=utf-8", json.dumps(payload).encode("utf-8"))

    def do_GET(self) -> None:
        """Serve /api/native/storage-info or static dist files."""
        if not is_trusted_request(self.headers.get("Host", ""), self.headers.get("Origin", ""), int(self.server.server_address[1])):
            self.send_error(HTTPStatus.FORBIDDEN, "Forbidden")
            return
        req_path = urlparse(self.path).path
        if req_path == "/api/native/storage-info":
            recipes_dir = ensure_recipes_dir(self.data_dir, self.storage_override)
            self._send_json(build_storage_info(recipes_dir, self.data_dir))
            return
        rel = unquote(req_path.lstrip("/")) or "index.html"
        target = (self.dist_dir / rel).resolve()
        if not str(target).startswith(str(self.dist_dir.resolve())) or not target.is_file():
            target = self.dist_dir / "index.html"
            rel = "index.html"
        data = target.read_bytes()
        if rel == "index.html":
            html = data.decode("utf-8")
            bridge = build_native_bridge_script()
            idx = html.lower().find("</head>")
            html = f"{html[:idx]}{bridge}{html[idx:]}" if idx >= 0 else f"{bridge}{html}"
            data = html.encode("utf-8")
        mime, _ = mimetypes.guess_type(target.name)
        self._send_bytes(HTTPStatus.OK, mime or "application/octet-stream", data)

    def do_POST(self) -> None:
        """Handle /api/native/* mutation and HTTP fetch requests."""
        if not is_trusted_request(self.headers.get("Host", ""), self.headers.get("Origin", ""), int(self.server.server_address[1])):
            self.send_error(HTTPStatus.FORBIDDEN, "Forbidden")
            return
        req_path = urlparse(self.path).path
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(min(length, 64 * 1024 * 1024)) if length > 0 else b"{}"
        try:
            body: dict[str, Any] = json.loads(raw.decode("utf-8")) if raw.strip() else {}
        except ValueError:
            body = {}
        recipes_dir = ensure_recipes_dir(self.data_dir, self.storage_override)
        if req_path == "/api/native/quit":
            self._send_json({"ok": True})
            threading.Thread(target=self.server.shutdown, daemon=True).start()
            return
        self._send_json(handle_native_post(req_path, body, recipes_dir, self.data_dir))


def _sanitize_dialog_filename(raw_name: str) -> str:
    """Restrict dialog default filename to safe ASCII tokens without quotes or slashes."""
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "-", str(raw_name or "")).strip(".-")
    return cleaned or "export.dat"


def _resolve_safe_recipe_child(recipes_dir: Path, raw_filename: str) -> Path | None:
    """Resolve raw_filename strictly inside recipes_dir using normpath containment."""
    safe_name = sanitize_filename(raw_filename)
    if not safe_name:
        return None
    root_norm = os.path.normpath(os.path.realpath(str(recipes_dir)))
    candidate_norm = os.path.normpath(os.path.join(root_norm, safe_name))
    if not candidate_norm.startswith(root_norm + os.sep):
        return None
    return Path(root_norm) / os.path.basename(candidate_norm)


def _resolve_safe_user_dir(raw_dir: str) -> Path | None:
    """Validate user-selected directory against home or temp roots."""
    cleaned = str(raw_dir or "").strip()
    if not cleaned:
        return None
    candidate_norm = os.path.normpath(os.path.realpath(os.path.expanduser(cleaned)))
    allowed_roots = (
        os.path.normpath(os.path.realpath(str(Path.home()))),
        os.path.normpath(os.path.realpath(tempfile.gettempdir())),
    )
    for root_norm in allowed_roots:
        if candidate_norm == root_norm or candidate_norm.startswith(root_norm + os.sep):
            rel = os.path.relpath(candidate_norm, root_norm)
            parts = [part for part in Path(rel).parts if part and part != "."]
            if all(part != ".." for part in parts):
                out_dir = Path(root_norm)
                for part in parts:
                    out_dir = out_dir / part
                return out_dir
    return None


def _run_dialog_command(
    tool_kind: str,
    *,
    cwd: str | None = None,
    dialog_arg: str | None = None,
) -> str | None:
    """Execute native OS file-dialog CLI command from fixed command vectors."""
    if sys.platform == "win32":
        return None
    commands: dict[str, list[str]] = {
        "osascript_dir": [
            "osascript",
            "-e", 'return POSIX path of (choose folder with prompt "Choose Recipe Save Location" default location POSIX file (system attribute "ORB_DIALOG_ARG"))',
        ],
        "osascript_save": [
            "osascript",
            "-e", 'return POSIX path of (choose file name with prompt "Save Export File" default name (system attribute "ORB_DIALOG_ARG"))',
        ],
        "zenity_dir": ["zenity", "--file-selection", "--directory", "--title=Choose Recipe Save Location"],
        "zenity_save": ["zenity", "--file-selection", "--save", "--confirm-overwrite", "--title=Save Export File"],
        "kdialog_dir": ["kdialog", "--getexistingdirectory", ".", "--title", "Choose Recipe Save Location"],
        "kdialog_save": ["kdialog", "--getsavefilename", ".", "--title", "Save Export File"],
    }
    cmd = commands.get(tool_kind)
    if cmd is None:
        return None
    env = dict(os.environ)
    if dialog_arg is not None:
        env["ORB_DIALOG_ARG"] = dialog_arg
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False, timeout=120, cwd=cwd, env=env)
        if proc.returncode == 0:
            selected = proc.stdout.strip()
            return selected or None
    except (OSError, subprocess.SubprocessError):
        return None
    return None


def _prompt_unix_directory(initial_dir: Path) -> str | None:
    """Open native macOS or Linux folder picker."""
    init_norm = os.path.normpath(os.path.realpath(str(initial_dir)))
    if sys.platform == "darwin" and shutil.which("osascript"):
        return _run_dialog_command("osascript_dir", dialog_arg=init_norm)
    safe_cwd = init_norm if os.path.isdir(init_norm) else None
    if shutil.which("zenity"):
        return _run_dialog_command("zenity_dir", cwd=safe_cwd)
    if shutil.which("kdialog"):
        return _run_dialog_command("kdialog_dir", cwd=safe_cwd)
    return None


def _prompt_unix_save_file(default_name: str) -> str | None:
    """Open native macOS or Linux save-file dialog."""
    safe_name = _sanitize_dialog_filename(default_name)
    if sys.platform == "darwin" and shutil.which("osascript"):
        return _run_dialog_command("osascript_save", dialog_arg=safe_name)
    if shutil.which("zenity"):
        return _run_dialog_command("zenity_save")
    if shutil.which("kdialog"):
        return _run_dialog_command("kdialog_save")
    return None


def _resolve_public_ip(hostname: str, port: int) -> str:
    """Resolve hostname and require all addresses to be globally routable public IPs."""
    infos = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
    if not infos:
        raise ValueError("Unable to resolve host")
    verified_ip = ""
    for info in infos:
        ip_str = str(info[4][0])
        ip_obj = ipaddress.ip_address(ip_str)
        if not ip_obj.is_global or ip_obj.is_multicast:
            raise ValueError("Blocked non-public IP address")
        if not verified_ip:
            verified_ip = ip_str
    return verified_ip


def _fetch_public_http_page(url: str) -> dict[str, Any]:
    """Fetch public HTTP/HTTPS recipe URL using verified public IP connections."""
    current_url = url
    for _hop in range(5):
        parsed = urlparse(current_url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            return {"ok": False, "error": "Only public http and https URLs can be imported."}
        port = parsed.port or (443 if parsed.scheme == "https" else 80)
        verified_ip = _resolve_public_ip(parsed.hostname, port)
        req_path = parsed.path or "/"
        if parsed.query:
            req_path = f"{req_path}?{parsed.query}"
        headers = {
            "Host": parsed.netloc,
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "Connection": "close",
        }
        conn: http.client.HTTPConnection = http.client.HTTPConnection(verified_ip, port, timeout=15)
        if parsed.scheme == "https":
            ssl_ctx = ssl.create_default_context()
            ssl_ctx.minimum_version = ssl.TLSVersion.TLSv1_2
            raw_sock = socket.create_connection((verified_ip, port), timeout=15)
            conn.sock = ssl_ctx.wrap_socket(raw_sock, server_hostname=parsed.hostname)
        try:
            conn.request("GET", req_path, headers=headers)
            resp = conn.getresponse()
            body_bytes = resp.read(10 * 1024 * 1024)
            status = int(resp.status)
            location = resp.getheader("Location")
        finally:
            conn.close()
        if status in (301, 302, 303, 307, 308) and location:
            current_url = urljoin(current_url, location)
            continue
        html = body_bytes.decode("utf-8", "replace")
        ok = 200 <= status < 300
        payload: dict[str, Any] = {"ok": ok, "status": status, "html": html}
        if not ok:
            payload["error"] = f"HTTP {status}"
        return payload
    return {"ok": False, "error": "Too many redirects"}


def handle_native_post(
    req_path: str,
    body: dict[str, Any],
    recipes_dir: Path,
    data_dir: Path | None = None,
) -> dict[str, Any]:
    """Dispatch POST /api/native/* commands against local storage."""
    if req_path == "/api/native/open-folder":
        open_folder_in_os(recipes_dir)
        return {"ok": True, "storagePath": str(recipes_dir), "message": f"Opened {recipes_dir}"}
    if req_path == "/api/native/choose-folder":
        requested = str(body.get("targetPath", "")).strip()
        chosen_raw = requested or _prompt_unix_directory(recipes_dir)
        if not chosen_raw:
            return {"ok": False, "canceled": True}
        next_dir = _resolve_safe_user_dir(chosen_raw)
        if next_dir is None:
            return {"ok": False, "error": "Chosen directory must reside within home or temp folders"}
        if data_dir is not None:
            save_storage_config(data_dir, next_dir, recipes_dir)
        prev_count = sum(1 for p in recipes_dir.iterdir() if p.is_file())
        resp: dict[str, Any] = {"ok": True, "storagePath": str(next_dir)}
        if next_dir.resolve() != recipes_dir.resolve():
            resp["previousStoragePath"] = str(recipes_dir)
            resp["previousFileCount"] = prev_count
        return resp
    if req_path == "/api/native/transfer-storage-files":
        raw_from = str(body.get("fromPath", "")).strip()
        from_dir = _resolve_safe_user_dir(raw_from) if raw_from else (get_previous_recipes_dir(data_dir, recipes_dir) if data_dir else None)
        remove_source = bool(body.get("removeSource", False))
        if from_dir is None or not from_dir.is_dir() or from_dir.resolve() == recipes_dir.resolve():
            if data_dir is not None:
                save_storage_config(data_dir, recipes_dir, None)
            return {"ok": True, "transferredCount": 0, "skippedCount": 0, "fromPath": str(from_dir or ""), "toPath": str(recipes_dir)}
        transferred = 0
        skipped = 0
        for item in from_dir.iterdir():
            if not item.is_file():
                skipped += 1
                continue
            dest = _resolve_safe_recipe_child(recipes_dir, item.name)
            if dest is None:
                skipped += 1
                continue
            shutil.copy2(item, dest)
            transferred += 1
            if remove_source:
                item.unlink()
        if data_dir is not None:
            save_storage_config(data_dir, recipes_dir, None)
        return {"ok": True, "transferredCount": transferred, "skippedCount": skipped, "fromPath": str(from_dir), "toPath": str(recipes_dir)}
    if req_path == "/api/native/save-export-file":
        default_name = _sanitize_dialog_filename(str(body.get("defaultName", "export.dat") or "export.dat"))
        target_raw = _prompt_unix_save_file(default_name)
        if not target_raw:
            return {"ok": False, "canceled": True}
        safe_save_dir = _resolve_safe_user_dir(str(Path(target_raw).parent))
        if safe_save_dir is None:
            return {"ok": False, "error": "Save location must reside inside user home or temp directories"}
        safe_save_dir.mkdir(parents=True, exist_ok=True)
        safe_target = safe_save_dir / _sanitize_dialog_filename(Path(target_raw).name)
        safe_target.write_bytes(base64.b64decode(str(body.get("base64Data", ""))))
        return {"ok": True, "savedPath": str(safe_target)}
    if req_path == "/api/native/pick-files":
        return {"ok": False, "canceled": True}
    if req_path == "/api/native/write-file":
        target = _resolve_safe_recipe_child(recipes_dir, str(body.get("filename", "")))
        if target is None:
            return {"ok": False, "error": "Invalid filename"}
        target.write_text(str(body.get("content", "")), encoding="utf-8")
        return {"ok": True, "path": str(target)}
    if req_path == "/api/native/write-file-base64":
        target = _resolve_safe_recipe_child(recipes_dir, str(body.get("filename", "")))
        if target is None:
            return {"ok": False, "error": "Invalid filename"}
        target.write_bytes(base64.b64decode(str(body.get("base64Data", ""))))
        return {"ok": True, "path": str(target)}
    if req_path == "/api/native/read-file":
        target = _resolve_safe_recipe_child(recipes_dir, str(body.get("filename", "")))
        if target is None or not target.is_file():
            return {"ok": False, "error": "File not found"}
        return {"ok": True, "content": target.read_text(encoding="utf-8")}
    if req_path == "/api/native/delete-file":
        target = _resolve_safe_recipe_child(recipes_dir, str(body.get("filename", "")))
        if target is not None and target.is_file():
            target.unlink()
        return {"ok": True}
    if req_path == "/api/native/fetch-page":
        url = str(body.get("url", ""))
        try:
            return _fetch_public_http_page(url)
        except Exception as exc:  # noqa: 10
            return {"ok": False, "error": str(exc)}
    return {"ok": False, "error": f"Unknown endpoint: {req_path}"}


def run_self_test(base_url: str) -> None:
    """Verify embedded frontend HTML and native storage API over loopback HTTP."""
    with urllib.request.urlopen(base_url, timeout=5) as resp:
        html = resp.read().decode("utf-8")
        if "window.nativeApi" not in html:
            raise RuntimeError("Self-test failed: bridge script missing.")
    with urllib.request.urlopen(f"{base_url}api/native/storage-info", timeout=5) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
        if not payload.get("ok"):
            raise RuntimeError("Self-test failed: storage-info returned error.")
    for header_name, header_value in (("Origin", "https://evil.example"), ("Host", "evil.example")):  # noqa: 26
        probe = urllib.request.Request(f"{base_url}api/native/storage-info", headers={header_name: header_value})
        try:
            urllib.request.urlopen(probe, timeout=5)
        except urllib.error.HTTPError as exc:
            if exc.code != HTTPStatus.FORBIDDEN:
                raise RuntimeError(f"Self-test failed: expected 403 for foreign {header_name}, got {exc.code}") from exc
        else:
            raise RuntimeError(f"Self-test failed: foreign {header_name} was accepted")
    file_probe = urllib.request.Request(
        f"{base_url}api/native/fetch-page",
        data=json.dumps({"url": "file:///etc/hosts"}).encode("utf-8"),  # noqa: 26
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(file_probe, timeout=5) as resp:
        if json.loads(resp.read().decode("utf-8")).get("ok"):
            raise RuntimeError("Self-test failed: file URL was fetched")
    print(f"SELF_TEST_OK {base_url}", flush=True)


def capture_screenshot(base_url: str, output_png: Path) -> None:
    """Capture headless Chromium/Chrome/Edge screenshot using an isolated user-data-dir."""
    output_png.parent.mkdir(parents=True, exist_ok=True)
    candidates = ["google-chrome", "chromium", "chromium-browser", "microsoft-edge", "msedge"]
    browser = next((shutil.which(name) for name in candidates if shutil.which(name)), None)
    if not browser and sys.platform == "darwin":
        mac_app = Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
        browser = str(mac_app) if mac_app.is_file() else None
    if not browser:
        raise RuntimeError("No Chromium-family browser found for screenshot capture.")
    with tempfile.TemporaryDirectory() as profile_dir:
        subprocess.run(
            [
                browser,
                "--headless",
                "--disable-gpu",
                f"--user-data-dir={profile_dir}",
                "--window-size=1280,820",
                f"--screenshot={output_png}",
                base_url,
            ],
            check=True,
            timeout=30,
        )


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    """Parse OpenRecipeBook Unix desktop CLI flags."""
    parser = argparse.ArgumentParser(description="OpenRecipeBook Unix desktop host")
    parser.add_argument("--self-test", action="store_true", help="Run loopback verification and exit")
    parser.add_argument("--headless-server", type=int, default=None, help="Run HTTP server without launching a browser")
    parser.add_argument("--screenshot", default=None, help="Capture a screenshot to PNG path and exit")
    parser.add_argument("--data-dir", default=None, help="Override config directory")
    parser.add_argument("--storage-dir", default=None, help="Override recipe storage directory")
    return parser.parse_args(argv)


def _find_app_browser() -> str | None:
    """Locate Chrome, Chromium, or Edge binary on macOS or Linux for app window mode."""
    candidates = ["google-chrome", "chromium", "chromium-browser", "microsoft-edge", "msedge"]
    browser = next((shutil.which(name) for name in candidates if shutil.which(name)), None)
    if not browser and sys.platform == "darwin":
        for app_path in (
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
            "/Applications/Chromium.app/Contents/MacOS/Chromium",
        ):
            if Path(app_path).is_file():
                return app_path
    return browser


def launch_desktop_window(base_url: str) -> subprocess.Popen[bytes] | None:
    """Open URL in dedicated Chromium app window if present, otherwise default browser."""
    browser = _find_app_browser()
    if browser:
        profile_dir = ensure_data_dir(None) / "browser-profile"
        profile_dir.mkdir(parents=True, exist_ok=True)
        return subprocess.Popen([
            browser,
            f"--app={base_url}",
            f"--user-data-dir={profile_dir}",
            "--no-first-run",
            "--no-default-browser-check",
        ])
    webbrowser.open(base_url)
    return None


def main(argv: list[str] | None = None) -> int:
    """Start local OpenRecipeBook loopback HTTP server and optional GUI shell."""
    args = parse_args(argv)
    dist_dir = resolve_dist_dir()
    data_dir = ensure_data_dir(args.data_dir)
    ensure_recipes_dir(data_dir, args.storage_dir)

    handler_cls = partial(AppHandler, dist_dir, data_dir, args.storage_dir)
    use_stable_port = args.headless_server is None and not args.self_test and not args.screenshot
    if use_stable_port:
        stable_server = start_stable_server(handler_cls)
        if stable_server is None:
            launch_desktop_window(f"http://127.0.0.1:{STABLE_PORT_BASE}/")  # noqa: 26
            return 0
        server = stable_server
    else:
        port = int(args.headless_server) if args.headless_server is not None else 0
        server = ThreadingHTTPServer(("127.0.0.1", port), handler_cls)
    actual_port = server.server_address[1]
    base_url = f"http://127.0.0.1:{actual_port}/"

    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        if args.self_test:
            run_self_test(base_url)
            return 0
        if args.screenshot:
            capture_screenshot(base_url, Path(args.screenshot))
            return 0
        if args.headless_server is not None:
            print(f"READY {base_url}", flush=True)
            thread.join()
            return 0
        app_proc = launch_desktop_window(base_url)
        print(f"OpenRecipeBook running at {base_url} (use Quit App or Ctrl+C)", flush=True)
        if app_proc is not None:
            while thread.is_alive():
                if app_proc.poll() is not None:
                    break
                thread.join(timeout=0.5)
        else:
            thread.join()
    except KeyboardInterrupt:
        sys.stderr.write("Shutting down OpenRecipeBook host.\n")
    finally:
        server.shutdown()
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
