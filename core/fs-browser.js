import fs from "node:fs";
import path from "node:path";
import os from "node:os";

// Windows-Explorer-style quick-access shortcuts. Desktop/Downloads/Documents
// aren't guaranteed to exist (a redirected profile, a non-English Windows
// install with different folder names, a stripped-down account) - each is
// only offered if it's actually there, rather than assuming a fixed layout.
export function quickAccessFolders() {
  const home = os.homedir();
  const candidates = [
    { name: "Desktop", path: path.join(home, "Desktop") },
    { name: "Downloads", path: path.join(home, "Downloads") },
    { name: "Documents", path: path.join(home, "Documents") },
    { name: "Home", path: home }
  ];
  return candidates.filter((c) => fs.existsSync(c.path));
}

// A plain browser <input type=file> never exposes the real OS path (browsers
// deliberately hide it), so "choose the .mpr file" has to be a server-side
// directory listing the frontend renders as a click-through browser instead.
export function browse(dirPath) {
  if (dirPath && !fs.existsSync(dirPath)) {
    throw new Error(`No such file or folder: ${dirPath}`);
  }
  const target = dirPath || os.homedir();
  const stat = fs.statSync(target);
  const isMprFile = stat.isFile() && target.toLowerCase().endsWith(".mpr");
  const resolved = stat.isDirectory() ? target : path.dirname(target);

  const entries = fs.readdirSync(resolved, { withFileTypes: true })
    .filter((e) => e.isDirectory() || e.name.toLowerCase().endsWith(".mpr"))
    .map((e) => ({
      name: e.name,
      isDir: e.isDirectory(),
      path: path.join(resolved, e.name)
    }))
    .sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1));

  return {
    path: resolved,
    parent: path.dirname(resolved) !== resolved ? path.dirname(resolved) : null,
    entries,
    // Set when the typed/pasted path itself points straight at a .mpr file
    // (a full Windows-Explorer-style path paste), so the UI can select it
    // immediately instead of making the user find and click it in the list.
    selectedFile: isMprFile ? target : null
  };
}
