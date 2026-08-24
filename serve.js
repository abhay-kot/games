// ============================================================
//  🎮 serve.js — tiny web server for the games folder!
//
//  How to use:
//      node serve.js          (starts on port 4242)
//      node serve.js 8080     (or pick any other free port)
//
//  Then open the URL it prints in your browser. On this machine
//  (code-server remote), use:
//
//      http://<machine-ip>:<port>
//
//  e.g.  http://192.168.1.42:4242
//
//  The root URL (/) shows the game selector page (index.html).
//  Each game lives in its own subfolder:
//      /tetris/  /flappydragon/  /cedarwooddefence/
//
//  Stop the server with Ctrl+C.
// ============================================================

const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

const PORT = Number(process.argv[2]) || 4242;
const ROOT = __dirname; // this folder (games)

// File type → what the browser should do with it
const MIME = {
    ".html": "text/html; charset=utf-8",
    ".css":  "text/css; charset=utf-8",
    ".js":   "text/javascript; charset=utf-8",
    ".png":  "image/png",
    ".jpg":  "image/jpeg",
    ".svg":  "image/svg+xml",
    ".ico":  "image/x-icon",
    ".txt":  "text/plain; charset=utf-8"
};

// Find this machine's real (non-loopback) IPv4 address
function getLanIp() {
    const ifaces = os.networkInterfaces();
    for (const name of Object.keys(ifaces)) {
        for (const info of ifaces[name]) {
            if (info.family === "IPv4" && !info.internal) return info.address;
        }
    }
    return "127.0.0.1";
}

const server = http.createServer((req, res) => {
    // Clean up the requested path (and stop sneaky ../ tricks)
    let urlPath;
    try {
        urlPath = decodeURIComponent(req.url.split("?")[0]);
    } catch (e) {
        res.writeHead(400); res.end("Bad request 🤔"); return;
    }
    const filePath = path.normalize(path.join(ROOT, urlPath));

    // Safety: only serve files INSIDE this folder
    if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
        res.writeHead(403); res.end("Nope! That file is not in this folder. 🚫"); return;
    }

    // A folder URL (like /tetris/) -> its index.html, like a real web host does.
    fs.stat(filePath, (err, st) => {
        if (!err && st.isDirectory()) {
            const target = urlPath.endsWith("/") ? urlPath + "index.html" : urlPath + "/index.html";
            res.writeHead(302, { Location: target });
            res.end();
            return;
        }
        serveFile(filePath);
    });

    function serveFile(p) {
        fs.readFile(p, (err, data) => {
            if (err) {
                res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
                res.end("<h1>😢 404 — page not found</h1><p><a href=\"/\">← Back to the games</a></p>");
                return;
            }
            const ext = path.extname(p).toLowerCase();
            res.writeHead(200, {
                "Content-Type": MIME[ext] || "application/octet-stream",
                "Cache-Control": "no-store" // always show the FRESH page after edits!
            });
            res.end(data);
        });
    }
});

server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
        console.log(`Port ${PORT} is already busy! Try: node serve.js 4243`);
    } else {
        console.error(err);
    }
    process.exit(1);
});

server.listen(PORT, "0.0.0.0", () => {
    const ip = getLanIp();
    console.log("==============================================");
    console.log("  🎮 Games server is RUNNING!");
    console.log(`  Open this in your browser:  http://${ip}:${PORT}`);
    if (ip !== "127.0.0.1") {
        console.log(`  (on this computer:         http://localhost:${PORT})`);
    }
    console.log("  Stop it with Ctrl+C");
    console.log("==============================================");
});
