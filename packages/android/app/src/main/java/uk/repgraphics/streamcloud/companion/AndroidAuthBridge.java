package uk.repgraphics.streamcloud.companion;

import android.net.Uri;
import android.webkit.WebView;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.security.GeneralSecurityException;
import java.util.Collections;

final class AndroidAuthBridge implements AutoCloseable {
    private static final String NAME = "streamcloudAuth";
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final int MAX_MESSAGE = AndroidAuthStore.MAX_TOKEN_LENGTH + 256;
    private final WebView web;
    private final AndroidAuthStore store;

    AndroidAuthBridge(WebView web, AndroidAuthStore store) {
        this.web = web;
        this.store = store;
        WebViewCompat.addWebMessageListener(web, NAME, Collections.singleton(ORIGIN),
            (view, message, source, mainFrame, reply) -> {
                if (view == web && mainFrame && trustedOrigin(source)
                    && message.getType() == WebMessageCompat.TYPE_STRING) {
                    receive(message.getData(), reply);
                }
            });
    }

    private static boolean trustedOrigin(Uri source) {
        return "https".equals(source.getScheme()) && "appassets.androidplatform.net".equals(source.getAuthority());
    }

    private void receive(String raw, JavaScriptReplyProxy reply) {
        if (raw == null || raw.length() > MAX_MESSAGE) return;
        try {
            JSONObject message = new JSONObject(raw);
            long id = message.getLong("id");
            if (id < 1) return;
            String operation = message.getString("operation");
            switch (operation) {
                case "read":
                    respond(reply, id, 200, store.read());
                    return;
                case "save":
                    store.save(message.getString("token"));
                    respond(reply, id, 204, null);
                    return;
                case "clear":
                    store.clear();
                    respond(reply, id, 204, null);
                    return;
                default:
                    respond(reply, id, 400, null);
            }
        } catch (JSONException error) {
            // Invalid messages have no reliable reply identifier.
        } catch (GeneralSecurityException | IOException | RuntimeException error) {
            try {
                JSONObject message = new JSONObject(raw);
                long id = message.optLong("id", 0);
                if (id > 0) respond(reply, id, 500, null);
            } catch (JSONException ignored) {
                // Invalid messages have no reliable reply identifier.
            }
        }
    }

    private static void respond(JavaScriptReplyProxy reply, long id, int status, String token) {
        try {
            JSONObject response = new JSONObject().put("id", id).put("status", status);
            if (token != null) response.put("token", token);
            reply.postMessage(response.toString());
        } catch (JSONException | IllegalStateException ignored) {
            // The renderer may have been replaced before the reply was sent.
        }
    }

    @Override public void close() {
        try { WebViewCompat.removeWebMessageListener(web, NAME); }
        catch (IllegalStateException ignored) { /* The renderer may already be gone. */ }
    }
}
