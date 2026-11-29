// Builds the onboarding prototype as one self-contained page, for sharing as an
// artifact or any static host: every screen on app.html, switched by the URL
// hash, with assets under assets/ and every path relative.
//
//   node scripts/build-share.mjs [out-dir]   (default: share/dashboard-versions)
//
// index.html in the out folder is kept if it is already there, so a hand-written
// landing page survives a rebuild.
import { execSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

const root = path.resolve(import.meta.dirname, "..")
const ds = path.join(root, "design-systems/shift")
const out = path.resolve(root, process.argv[2] ?? "share/dashboard-versions")
const built = path.join(ds, ".next-static")

execSync("npx next build", {
  cwd: ds,
  stdio: "inherit",
  env: { ...process.env, STATIC_EXPORT: "1", NEXT_PUBLIC_PROTOTYPE_SINGLE: "1" },
})

// start clean, but keep a landing page someone wrote by hand
const landing = path.join(out, "index.html")
const keep = fs.existsSync(landing) ? fs.readFileSync(landing) : null
fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(path.join(out, "assets"), { recursive: true })
if (keep) fs.writeFileSync(landing, keep)

fs.cpSync(path.join(built, "_next/static"), path.join(out, "assets/static"), { recursive: true })
fs.copyFileSync(path.join(built, "app/index.html"), path.join(out, "app.html"))
fs.copyFileSync(path.join(built, "favicon.ico"), path.join(out, "favicon.ico"))

// absolute /_next/ paths become relative assets/ ones, and a literal U+FFFD
// (inside string literals in a polyfill) becomes its escape, which some hosts
// refuse to carry as text
for (const file of walk(out)) {
  if (!/\.(html|js|css)$/.test(file) || file === landing) continue
  const text = fs.readFileSync(file, "utf8")
  const next = text
    .replace(/(["'(])\/_next\//g, "$1assets/")
    .replace(/"\/favicon\.ico/g, '"favicon.ico')
    .split("�")
    .join("\\uFFFD")
  if (next !== text) fs.writeFileSync(file, next)
}

console.log(`\nWrote ${walk(out).length} files to ${path.relative(root, out)}`)

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name)
    return d.isDirectory() ? walk(p) : [p]
  })
}
