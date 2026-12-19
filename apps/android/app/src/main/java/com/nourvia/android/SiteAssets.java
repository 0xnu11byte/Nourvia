package com.nourvia.android;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Serve the Next.js static export from an isolated HTTPS virtual origin. */
final class SiteAssets {
    static final String HOST = "appassets.androidplatform.net";
    static final String ORIGIN = "https://" + HOST;
    private final AssetManager assets;
    SiteAssets(AssetManager assets) { this.assets = assets; }

    static boolean isLocal(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost())
                && (uri.getPort() == -1 || uri.getPort() == 443)
                && uri.getUserInfo() == null;
    }

    WebResourceResponse get(Uri uri) {
        String path = uri.getPath();
        if (path == null || !path.startsWith("/") || path.contains("\\") ||
                path.indexOf(0) >= 0) return error(400, "Bad Request");
        for (String part : path.split("/")) {
            if ("..".equals(part) || ".".equals(part)) return error(400, "Bad Request");
        }
        String name = path.substring(1);
        if (name.isEmpty() || name.endsWith("/")) name += "index.html";
        String resolved = name;
        InputStream stream;
        try { stream = assets.open("site/" + resolved, AssetManager.ACCESS_STREAMING); }
        catch (IOException missing) {
            if (resolved.contains(".") || resolved.endsWith("/index.html")) return error(404, "Not Found");
            resolved += "/index.html";
            try { stream = assets.open("site/" + resolved, AssetManager.ACCESS_STREAMING); }
            catch (IOException e) { return error(404, "Not Found"); }
        }
        String mime = mime(resolved);
        Map<String, String> headers = headers();
        headers.put("Cache-Control", resolved.startsWith("_next/static/") ?
                "public, max-age=31536000, immutable" : "no-store");
        return new WebResourceResponse(mime, textEncoding(mime), 200, "OK", headers, stream);
    }

    private static String textEncoding(String mime) {
        return mime.startsWith("text/") || mime.equals("application/javascript") ||
                mime.equals("application/json") || mime.endsWith("+xml") ? "UTF-8" : null;
    }

    private static Map<String,String> headers() {
        Map<String,String> h = new HashMap<>();
        h.put("X-Content-Type-Options", "nosniff");
        h.put("Referrer-Policy", "no-referrer");
        h.put("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' https: blob:; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'self'");
        return h;
    }

    private static WebResourceResponse error(int status, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", status, reason, headers(),
                new ByteArrayInputStream(reason.getBytes(StandardCharsets.UTF_8)));
    }

    private static String mime(String name) {
        String n=name.toLowerCase(Locale.ROOT);
        if(n.endsWith(".html"))return "text/html";
        if(n.endsWith(".js")||n.endsWith(".mjs"))return "application/javascript";
        if(n.endsWith(".css"))return "text/css";
        if(n.endsWith(".json")||n.endsWith(".map"))return "application/json";
        if(n.endsWith(".webmanifest"))return "application/manifest+json";
        if(n.endsWith(".txt"))return "text/plain";
        if(n.endsWith(".svg"))return "image/svg+xml";
        if(n.endsWith(".webp"))return "image/webp";
        if(n.endsWith(".png"))return "image/png";
        if(n.endsWith(".jpg")||n.endsWith(".jpeg"))return "image/jpeg";
        if(n.endsWith(".ico"))return "image/x-icon";
        if(n.endsWith(".woff2"))return "font/woff2";
        if(n.endsWith(".woff"))return "font/woff";
        if(n.endsWith(".ttf"))return "font/ttf";
        if(n.endsWith(".wasm"))return "application/wasm";
        return "application/octet-stream";
    }
}
