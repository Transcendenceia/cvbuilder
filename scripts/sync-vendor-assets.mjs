import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function copyFile(source, target) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
}

copyFile(
    path.join(rootDir, "node_modules", "html2pdf.js", "dist", "html2pdf.bundle.min.js"),
    path.join(rootDir, "public", "vendor", "html2pdf", "html2pdf.bundle.min.js")
);
copyFile(
    path.join(rootDir, "node_modules", "html2pdf.js", "dist", "html2pdf.bundle.min.js.LICENSE.txt"),
    path.join(rootDir, "public", "vendor", "html2pdf", "html2pdf.bundle.min.js.LICENSE.txt")
);
copyFile(
    path.join(rootDir, "node_modules", "@fortawesome", "fontawesome-free", "css", "all.min.css"),
    path.join(rootDir, "public", "vendor", "fontawesome", "css", "all.min.css")
);

for (const fontFile of [
    "fa-brands-400.woff2",
    "fa-regular-400.woff2",
    "fa-solid-900.woff2",
    "fa-v4compatibility.woff2"
]) {
    copyFile(
        path.join(rootDir, "node_modules", "@fortawesome", "fontawesome-free", "webfonts", fontFile),
        path.join(rootDir, "public", "vendor", "fontawesome", "webfonts", fontFile)
    );
}

console.log("Vendor assets synced.");
